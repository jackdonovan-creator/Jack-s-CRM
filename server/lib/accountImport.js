// Parsing helpers for the account spreadsheet import.
//
// Handles two shapes of file:
//  1. A flat list: one account per row (name, address, phone, ...).
//  2. A pivot-table export like chicago_accounts: the first column is
//     "Row Labels" and accounts are grouped under lowercase header rows,
//     first a cuisine row (e.g. "chicken/southern") and then a segment row
//     (e.g. "southern"). Header rows can carry subtotals, so they are found
//     by their label rather than by empty cells. "(blank)" and "Grand Total"
//     rows are dropped.

const XLSX = require('xlsx');

const ACCOUNT_TYPES = ['restaurant', 'hotel', 'school', 'healthcare', 'catering', 'other'];
const ACCOUNT_STATUSES = ['lead', 'prospect', 'customer', 'inactive'];

function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Map a raw header to an import field, or null to skip it.
function detectColumn(header) {
  const s = slug(header);
  if (/^(rowlabels|businessname|restaurantname|accountname|name|company|operator|establishment)$/.test(s)) return 'name';
  if (/^(numberofunits|units|unitcount|locations|numberoflocations|stores)$/.test(s)) return 'unit_count';
  if (/^(purchasepotential|potential)$/.test(s)) return 'purchase_potential';
  if (/^(xceedrep|rep|salesrep|accountrep|owner)$/.test(s)) return 'rep';
  if (/^(distributor|primarydistributor)$/.test(s)) return 'distributor';
  if (/^(gpo|grouppurchasing|groupproc)/.test(s)) return 'gpo';
  if (/^(pointofcontact|contact|contactname|primarycontact)$/.test(s)) return 'contact_name';
  if (/^(address|streetaddress|addr|street)/.test(s)) return 'address';
  if (/^city$/.test(s)) return 'city';
  if (/^(state|st)$/.test(s)) return 'state';
  if (/^(zip|zipcode|postalcode|postal)$/.test(s)) return 'zip';
  if (/^(phone|telephone|tel|phonenumber)$/.test(s)) return 'phone';
  if (/^(email|emailaddress)$/.test(s)) return 'email';
  if (/^(website|url|web)$/.test(s)) return 'website';
  if (/^(annualrevenue|revenue|annualsales)$/.test(s)) return 'annual_revenue';
  if (/^(employees|employeecount|empcount|numberofemployees)$/.test(s)) return 'employee_count';
  if (/^(notes|description|comments)$/.test(s)) return 'notes';
  if (/^(cuisine|category|menutype)$/.test(s)) return 'cuisine';
  if (/^(segment|subsegment)$/.test(s)) return 'segment';
  if (/^(type|accounttype)$/.test(s)) return 'type';
  if (/^status$/.test(s)) return 'status';
  return null;
}

function readSheet(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer', raw: false });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  // header:1 so we control header names (the Chicago file has "Soup Actual" twice)
  const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false, blankrows: false });
  if (!grid.length) return { headers: [], rows: [] };
  // Headers must be unique since the mapping is keyed by header ("Soup Actual" -> "Soup Actual (2)").
  const seen = {};
  const headers = grid[0].map((h, i) => {
    const base = String(h).replace(/^\uFEFF/, '').trim() || `Column ${i + 1}`;
    seen[base] = (seen[base] || 0) + 1;
    return seen[base] > 1 ? `${base} (${seen[base]})` : base;
  });
  const rows = grid.slice(1).map(r => {
    const o = {};
    headers.forEach((h, i) => { o[h] = r[i] === undefined ? '' : String(r[i]).trim(); });
    return o;
  });
  return { headers, rows };
}

function autoMapping(headers) {
  const mapping = {};
  const used = new Set();
  headers.forEach(h => {
    const col = detectColumn(h);
    if (col && !used.has(col)) { mapping[h] = col; used.add(col); }
  });
  return mapping;
}

function isPivot(headers) {
  return headers.length > 0 && slug(headers[0]) === 'rowlabels';
}

// "$1,234.50" / "1,234" / "(12)" → number, or null.
function parseNumber(v) {
  if (v === null || v === undefined) return null;
  let s = String(v).trim();
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s);
  s = s.replace(/[$,\s()]/g, '');
  if (!s || s.endsWith('%')) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

const SKIP_LABELS = new Set(['(blank)', 'blank', 'grandtotal', 'total']);

function isSkipLabel(name) {
  return SKIP_LABELS.has(name.toLowerCase()) || SKIP_LABELS.has(slug(name));
}

// Pivot group labels are lowercase field values ("bar&grill", "icecream/fro-yo").
function isGroupLabel(name) {
  return /[a-z]/.test(name) && name === name.toLowerCase();
}

// Turn sheet rows into account records using the header → field mapping.
function buildAccounts(headers, rows, mapping) {
  const headerFor = {};
  for (const [h, col] of Object.entries(mapping || {})) {
    if (col && !headerFor[col] && headers.includes(h)) headerFor[col] = h;
  }
  const get = (row, col) => (headerFor[col] ? String(row[headerFor[col]] ?? '').trim() : '');
  const pivot = isPivot(headers) && headerFor.name === headers[0];

  const accounts = [];
  let skipped = 0;
  let cuisine = '';
  let segment = '';
  let headerRun = 0;

  for (const row of rows) {
    const name = get(row, 'name');
    if (!name || isSkipLabel(name)) { skipped++; continue; }

    if (pivot && isGroupLabel(name)) {
      if (headerRun === 0) { cuisine = name; segment = ''; }
      else if (headerRun === 1) { segment = name; }
      headerRun++;
      continue;
    }
    headerRun = 0;

    const rawType = get(row, 'type').toLowerCase();
    const rawStatus = get(row, 'status').toLowerCase();
    const notesParts = [];
    const rep = get(row, 'rep');
    const gpo = get(row, 'gpo');
    if (rep) notesParts.push(`Rep: ${rep}`);
    if (gpo) notesParts.push(`GPO: ${gpo}`);
    const notes = get(row, 'notes');
    if (notes) notesParts.push(notes);

    const unitCount = parseNumber(get(row, 'unit_count'));
    const employees = parseNumber(get(row, 'employee_count'));

    accounts.push({
      name,
      type: ACCOUNT_TYPES.includes(rawType) ? rawType : 'restaurant',
      cuisine: get(row, 'cuisine') || cuisine || null,
      segment: get(row, 'segment') || segment || null,
      unit_count: unitCount === null ? null : Math.round(unitCount),
      purchase_potential: parseNumber(get(row, 'purchase_potential')),
      address: get(row, 'address') || null,
      city: get(row, 'city') || null,
      state: get(row, 'state') || null,
      zip: get(row, 'zip') || null,
      phone: get(row, 'phone') || null,
      email: get(row, 'email') || null,
      website: get(row, 'website') || null,
      annual_revenue: parseNumber(get(row, 'annual_revenue')),
      employee_count: employees === null ? null : Math.round(employees),
      notes: notesParts.join('\n') || null,
      status: ACCOUNT_STATUSES.includes(rawStatus) ? rawStatus : 'prospect',
      distributor: get(row, 'distributor') || null,
      contact_name: get(row, 'contact_name') || null,
    });
  }

  return { accounts, skipped, pivot };
}

module.exports = { ACCOUNT_TYPES, ACCOUNT_STATUSES, detectColumn, readSheet, autoMapping, isPivot, parseNumber, buildAccounts };
