/**
 * Generate Leads: turns a rep's quarterly target gaps plus four kinds of account
 * evidence (real sales, menus, past interactions, unfollowed trade show contacts),
 * weighted toward the rep's Key 50 relationship operators, into multi-manufacturer leads. Claude picks and writes them when
 * ANTHROPIC_API_KEY is set; otherwise a simple rules engine does, and the leads
 * are labelled as such. Leads are drafts: nothing becomes an opportunity until
 * the rep accepts it (acceptLead).
 */
const crypto = require('crypto');
const { keyAccountIds } = require('./keyAccounts');

const MODEL = 'claude-opus-5-5';
const MAX_CANDIDATES = 30;
const MAX_GAP_MANUFACTURERS = 8;
const DEFAULT_LEAD_COUNT = 8;
// Key 50 operators (close relationships) outrank a segment initiative (+3) or an
// unfollowed trade show contact (+2): the appointment is the hard part, and these are easy.
const KEY_OPERATOR_BOOST = 4;

const Q_START = { 1: '01-01', 2: '04-01', 3: '07-01', 4: '10-01' };
const Q_END = { 1: '03-31', 2: '06-30', 3: '09-30', 4: '12-31' };

function currentQuarter(today = new Date()) {
  return { year: today.getFullYear(), quarter: Math.floor(today.getMonth() / 3) + 1 };
}

function quarterRange(year, quarter) {
  return { start: `${year}-${Q_START[quarter]}`, end: `${year}-${Q_END[quarter]}` };
}

function daysBetween(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// ── Target gaps ──────────────────────────────────────────────────────────────

/**
 * Per manufacturer, how far the rep is from this quarter's targets.
 * - Calls: the rep's sales_targets.sales_calls vs. sales logs they recorded.
 * - Cases: the division's client_manager_targets.target_cases vs. Annual Cases
 *   Won on that manufacturer's SKUs this quarter (agency-wide; deals have no owner).
 * - Initiatives: the rep's operator targets this quarter with no won/lost deal yet.
 */
function loadGaps(db, { userId, year, quarter, today }) {
  const { start, end } = quarterRange(year, quarter);
  const user = db.prepare('SELECT id, name, division_id FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('Unknown user');

  const mfrs = db.prepare(`SELECT id, name, tier FROM manufacturers WHERE active = 1`).all();
  const callTarget = db.prepare(`
    SELECT sales_calls FROM sales_targets WHERE user_id = ? AND manufacturer_id = ? AND year = ? AND quarter = ?
  `);
  const callsLogged = db.prepare(`
    SELECT COUNT(*) AS n FROM sales_logs
    WHERE user_id = ? AND manufacturer_id = ? AND activity_date BETWEEN ? AND ?
  `);
  const caseTarget = db.prepare(`
    SELECT COALESCE(SUM(target_cases), 0) AS n FROM client_manager_targets
    WHERE manufacturer_id = ? AND division_id = ? AND year = ? AND quarter = ?
  `);
  const casesWon = db.prepare(`
    SELECT COALESCE(SUM(op.quantity), 0) AS n
    FROM opportunity_products op
    JOIN products p ON p.id = op.product_id
    JOIN opportunities o ON o.id = op.opportunity_id
    WHERE p.manufacturer_id = ? AND o.stage = 'won' AND o.expected_close_date BETWEEN ? AND ?
  `);
  const openInitiatives = db.prepare(`
    SELECT oct.operator_name FROM operator_call_targets oct
    WHERE oct.user_id = ? AND oct.manufacturer_id = ? AND oct.year = ? AND oct.quarter = ?
      AND NOT EXISTS (
        SELECT 1 FROM operator_call_target_clients c
        JOIN opportunities o ON o.id = c.opportunity_id
        WHERE c.target_id = oct.id AND o.stage IN ('won','lost')
      )
  `);

  // Share of the quarter still ahead: a gap matters more when time is short.
  const day = today || new Date().toISOString().slice(0, 10);
  const qDays = daysBetween(start, end) + 1;
  const daysLeft = Math.max(0, Math.min(qDays, daysBetween(day, end) + 1));

  const gaps = mfrs.map(m => {
    const call_target = callTarget.get(userId, m.id, year, quarter)?.sales_calls || 0;
    const calls_logged = callsLogged.get(userId, m.id, start, end).n;
    const case_target = user.division_id ? caseTarget.get(m.id, user.division_id, year, quarter).n : 0;
    const cases_won = casesWon.get(m.id, start, end).n;
    const open_initiatives = openInitiatives.all(userId, m.id, year, quarter).map(r => r.operator_name);
    const calls_left = Math.max(0, call_target - calls_logged);
    const cases_left = Math.max(0, case_target - cases_won);
    const tierWeight = m.tier === 'KH' ? 1.5 : m.tier === '1' ? 1.2 : 1;
    const gap_score = tierWeight * (
      (call_target ? calls_left / call_target : 0) * 2
      + (case_target ? cases_left / case_target : 0) * 2
      + open_initiatives.length * 0.5
    );
    return {
      manufacturer_id: m.id, name: m.name, tier: m.tier,
      call_target, calls_logged, calls_left,
      case_target, cases_won, cases_left,
      open_initiatives, gap_score: Math.round(gap_score * 100) / 100,
    };
  });

  gaps.sort((a, b) => b.gap_score - a.gap_score);
  return {
    user, year, quarter, start, end, today: day, days_left: daysLeft,
    gaps,
    has_targets: gaps.some(g => g.call_target || g.case_target),
  };
}

// ── Account evidence ────────────────────────────────────────────────────────

function loadAccountSignals(db, { userId, today }) {
  const accounts = db.prepare(`
    SELECT a.id, a.name, a.type, a.status, a.city, a.cuisine, a.segment, a.unit_count,
           a.purchase_potential, a.notes, a.menu_text, d.name AS distributor_name
    FROM accounts a LEFT JOIN distributors d ON d.id = a.distributor_id
  `).all();

  // 0. Operators on this rep's segment initiatives (e.g. "Q1 Pizza") come first.
  try {
    const t = today || new Date().toISOString().slice(0, 10);
    const segRows = db.prepare(`SELECT ia.account_id, i.name FROM initiative_accounts ia JOIN initiatives i ON i.id = ia.initiative_id
      WHERE ia.user_id = ? AND ia.status = 'open' AND i.year = ? AND i.quarter = ?`)
      .all(userId, Number(t.slice(0, 4)), Math.ceil(Number(t.slice(5, 7)) / 3));
    const segBy = new Map(segRows.map(r => [r.account_id, r.name]));
    for (const a of accounts) a.segment_initiative = segBy.get(a.id) || null;
  } catch (_) { /* tables missing (tests) */ }

  // 0b. The rep's Key 50: operators they know well, so the appointment is easy to get.
  const keyIds = keyAccountIds(db, userId);
  for (const a of accounts) a.key_operator = keyIds.has(a.id);

  // 1. Real sales: what each account already buys, by manufacturer.
  const wonLines = db.prepare(`
    SELECT o.account_id, p.manufacturer_id, m.name AS manufacturer_name,
           SUM(op.quantity) AS cases, MAX(o.expected_close_date) AS last_won
    FROM opportunity_products op
    JOIN opportunities o ON o.id = op.opportunity_id
    JOIN products p ON p.id = op.product_id
    JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE o.stage = 'won'
    GROUP BY o.account_id, p.manufacturer_id
  `).all();
  const loggedSales = db.prepare(`
    SELECT sl.operator_name, sl.manufacturer_id, m.name AS manufacturer_name, MAX(sl.activity_date) AS last_sale
    FROM sales_logs sl JOIN manufacturers m ON m.id = sl.manufacturer_id
    WHERE sl.outcome = 'sale' AND sl.operator_name IS NOT NULL
    GROUP BY sl.operator_name, sl.manufacturer_id
  `).all();
  const lost = db.prepare(`
    SELECT o.account_id, o.title, o.expected_close_date,
           GROUP_CONCAT(DISTINCT op.loss_reason) AS reasons
    FROM opportunities o LEFT JOIN opportunity_products op ON op.opportunity_id = o.id
    WHERE o.stage = 'lost' GROUP BY o.id
  `).all();
  const openOpps = db.prepare(`
    SELECT o.account_id, o.title, o.stage FROM opportunities o WHERE o.stage IN ('planning','in_process')
  `).all();

  // 3. Past interactions: activities on the account and sales logs naming it.
  const activities = db.prepare(`
    SELECT account_id, type, subject, outcome, activity_date FROM activities
    WHERE account_id IS NOT NULL ORDER BY activity_date DESC
  `).all();
  const logs = db.prepare(`
    SELECT sl.operator_name, sl.user_id, sl.type, sl.outcome, sl.activity_date, sl.notes, m.name AS manufacturer_name
    FROM sales_logs sl LEFT JOIN manufacturers m ON m.id = sl.manufacturer_id
    WHERE sl.operator_name IS NOT NULL ORDER BY sl.activity_date DESC
  `).all();

  // 4. Trade show contacts nobody has followed up on.
  const attendees = db.prepare(`
    SELECT tsa.id AS attendee_id, tsa.account_id, tsa.notes, tsa.interest, tsa.followed_up_at,
           ts.id AS trade_show_id, ts.name AS show_name, ts.show_date,
           c.first_name || ' ' || c.last_name AS contact_name, c.title AS contact_title
    FROM trade_show_attendees tsa
    JOIN trade_shows ts ON ts.id = tsa.trade_show_id
    LEFT JOIN contacts c ON c.id = tsa.contact_id
    WHERE tsa.account_id IS NOT NULL AND tsa.followed_up_at IS NULL AND ts.show_date <= ?
  `).all(today);
  const showMfrs = db.prepare(`
    SELECT DISTINCT tsp.trade_show_id, m.name FROM trade_show_products tsp
    LEFT JOIN products p ON p.id = tsp.product_id
    JOIN manufacturers m ON m.id = COALESCE(tsp.manufacturer_id, p.manufacturer_id)
  `).all();
  const mfrsAtShow = {};
  for (const r of showMfrs) (mfrsAtShow[r.trade_show_id] ||= []).push(r.name);

  const contacts = db.prepare(`
    SELECT account_id, first_name || ' ' || last_name AS name, title FROM contacts
    WHERE account_id IS NOT NULL ORDER BY is_primary DESC, id
  `).all();

  const byAccount = new Map(accounts.map(a => [a.id, {
    ...a,
    buys: [], lost_deals: [], open_deals: [], interactions: [], unfollowed_shows: [],
    primary_contact: null, my_initiatives: [], last_touch: null,
  }]));
  const byName = new Map(accounts.map(a => [norm(a.name), a.id]));

  for (const w of wonLines) {
    const a = byAccount.get(w.account_id);
    if (a) a.buys.push({ manufacturer_id: w.manufacturer_id, manufacturer: w.manufacturer_name, cases: w.cases, last: w.last_won, source: 'won deal' });
  }
  for (const s of loggedSales) {
    const a = byAccount.get(byName.get(norm(s.operator_name)));
    if (a && !a.buys.some(b => b.manufacturer_id === s.manufacturer_id)) {
      a.buys.push({ manufacturer_id: s.manufacturer_id, manufacturer: s.manufacturer_name, cases: null, last: s.last_sale, source: 'logged sale' });
    }
  }
  for (const l of lost) {
    const a = byAccount.get(l.account_id);
    if (a) a.lost_deals.push({ title: l.title, date: l.expected_close_date, reasons: l.reasons || null });
  }
  for (const o of openOpps) {
    const a = byAccount.get(o.account_id);
    if (a) a.open_deals.push({ title: o.title, stage: o.stage });
  }
  const touch = (a, date) => { if (date && (!a.last_touch || date > a.last_touch)) a.last_touch = date; };
  for (const act of activities) {
    const a = byAccount.get(act.account_id);
    if (!a) continue;
    touch(a, act.activity_date);
    if (a.interactions.length < 4) a.interactions.push({ date: act.activity_date, kind: act.type, summary: [act.subject, act.outcome].filter(Boolean).join(' — ') });
  }
  for (const l of logs) {
    const a = byAccount.get(byName.get(norm(l.operator_name)));
    if (!a) continue;
    touch(a, l.activity_date);
    if (a.interactions.length < 6) {
      a.interactions.push({
        date: l.activity_date, kind: l.type.replace('_', ' '),
        summary: [l.manufacturer_name, l.outcome === 'sale' ? 'sale' : l.outcome === 'no_sale' ? 'no sale' : null, l.notes].filter(Boolean).join(' — '),
        mine: l.user_id === userId,
      });
    }
  }
  for (const t of attendees) {
    const a = byAccount.get(t.account_id);
    // Anything logged at the account after the show counts as a follow-up.
    if (!a || (a.last_touch && a.last_touch > t.show_date)) continue;
    a.unfollowed_shows.push({
      attendee_id: t.attendee_id, show: t.show_name, date: t.show_date,
      contact: t.contact_name ? `${t.contact_name}${t.contact_title ? ` (${t.contact_title})` : ''}` : null,
      interest: t.interest || t.notes || null,
      manufacturers_at_show: mfrsAtShow[t.trade_show_id] || [],
    });
  }
  for (const c of contacts) {
    const a = byAccount.get(c.account_id);
    if (a && !a.primary_contact) a.primary_contact = c.title ? `${c.name} (${c.title})` : c.name;
  }
  return { accounts: [...byAccount.values()], byName };
}

/** Rank accounts by how much they could close the rep's gaps; keep the top few for Claude. */
function pickCandidates(signals, gapInfo, { limit = MAX_CANDIDATES, excludeAccountIds = new Set() } = {}) {
  const gapMfrs = gapInfo.gaps.filter(g => g.gap_score > 0);
  const initiativeOps = new Map();
  for (const g of gapInfo.gaps) {
    for (const op of g.open_initiatives) {
      const id = signals.byName.get(norm(op));
      if (id) (initiativeOps.get(id) || initiativeOps.set(id, []).get(id)).push(g.name);
    }
  }

  const scored = signals.accounts
    .filter(a => !excludeAccountIds.has(a.id))
    .map(a => {
      a.my_initiatives = initiativeOps.get(a.id) || [];
      const bought = new Set(a.buys.map(b => b.manufacturer_id));
      const whitespace = gapMfrs.filter(g => !bought.has(g.manufacturer_id));
      let score = whitespace.slice(0, 4).reduce((s, g) => s + g.gap_score, 0);
      if (a.buys.length) score += 1.5;                 // proven buyer through the agency
      if (a.menu_text) score += 1.5;
      if (a.cuisine || a.segment) score += 0.5;
      score += a.unfollowed_shows.length * 2;
      score += a.my_initiatives.length * 2;
      if (a.segment_initiative) score += 3;
      if (a.key_operator) score += KEY_OPERATOR_BOOST; // close relationship: an easy appointment
      if (a.last_touch) {
        const idle = daysBetween(a.last_touch, gapInfo.today);
        if (idle > 45) score += Math.min(2, idle / 90);
      } else {
        score += 0.5;
      }
      if (a.unit_count) score += Math.min(2, Math.log10(a.unit_count + 1));
      score -= a.open_deals.length * 0.75;
      return { a, score, whitespace };
    })
    .filter(x => x.whitespace.length >= 2)
    .sort((x, y) => y.score - x.score)
    .slice(0, limit);
  return scored;
}

function loadCatalog(db, manufacturerIds) {
  if (!manufacturerIds.length) return [];
  return db.prepare(`
    SELECT p.id, p.name, p.category, p.pack_size, p.manufacturer_id, m.name AS manufacturer_name
    FROM products p JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE p.active = 1 AND p.manufacturer_id IN (${manufacturerIds.map(() => '?').join(',')})
    ORDER BY m.name, p.category, p.name
  `).all(...manufacturerIds);
}

/** Everything the generator looks at, in one object (also used for the "what's missing" notes). */
function buildContext(db, { userId, year, quarter, today, excludeAccountIds }) {
  const gapInfo = loadGaps(db, { userId, year, quarter, today });
  const signals = loadAccountSignals(db, { userId, today: gapInfo.today });
  const candidates = pickCandidates(signals, gapInfo, { excludeAccountIds });
  const gapMfrs = gapInfo.gaps.filter(g => g.gap_score > 0).slice(0, MAX_GAP_MANUFACTURERS);
  const catalog = loadCatalog(db, gapMfrs.map(g => g.manufacturer_id));

  const all = signals.accounts;
  const coverage = {
    accounts: all.length,
    with_sales: all.filter(a => a.buys.length).length,
    with_menu: all.filter(a => a.menu_text).length,
    with_interactions: all.filter(a => a.interactions.length).length,
    unfollowed_trade_show_contacts: all.reduce((s, a) => s + a.unfollowed_shows.length, 0),
  };
  return { gapInfo, gapMfrs, candidates, catalog, coverage };
}

/** Plain-language list of what the CRM doesn't have yet, shown above the leads. */
function missingDataNotes(ctx) {
  const notes = [];
  const c = ctx.coverage;
  if (!ctx.gapInfo.has_targets) notes.push('No quarterly targets are set for you this quarter, so leads are ranked on account evidence only.');
  if (!ctx.gapInfo.gaps.some(g => g.case_target)) notes.push('No case targets are set for your division this quarter (Set Targets), so only your call targets shape the gaps.');
  if (c.with_menu === 0) notes.push('No operator has menu information yet. Add menu items on an operator\'s page to sharpen product matches.');
  else if (c.with_menu < c.accounts / 4) notes.push(`Only ${c.with_menu} of ${c.accounts} operators have menu information.`);
  if (c.unfollowed_trade_show_contacts === 0) notes.push('No unfollowed trade show contacts were found. Add attendees on Trade Shows to include them.');
  notes.push('"Real sales" means deals marked Won and sales logged in the CRM. Distributor shipment or invoice data is not in the CRM yet.');
  notes.push('Operators have no owning rep yet, so leads can come from any operator in the CRM.');
  return notes;
}

// ── Prompt ──────────────────────────────────────────────────────────────────

function compactAccount({ a, whitespace }) {
  return {
    account_id: a.id,
    name: a.name,
    key_relationship: a.key_operator || undefined,
    type: a.type, status: a.status, city: a.city || undefined,
    cuisine: a.cuisine || undefined, segment: a.segment || undefined,
    units: a.unit_count || undefined,
    distributor: a.distributor_name || undefined,
    primary_contact: a.primary_contact || undefined,
    notes: a.notes ? a.notes.slice(0, 300) : undefined,
    menu: a.menu_text ? a.menu_text.slice(0, 800) : undefined,
    already_buys: a.buys.map(b => `${b.manufacturer}${b.cases ? ` (${Math.round(b.cases)} cases/yr)` : ''} via ${b.source}`),
    gap_manufacturers_not_bought: whitespace.map(g => g.name),
    open_deals: a.open_deals.length ? a.open_deals.map(d => `${d.title} [${d.stage}]`) : undefined,
    lost_deals: a.lost_deals.length ? a.lost_deals.slice(0, 3).map(d => `${d.title}${d.reasons ? ` (lost: ${d.reasons})` : ''}`) : undefined,
    last_touch: a.last_touch || 'never',
    recent_interactions: a.interactions.slice(0, 5),
    unfollowed_trade_shows: a.unfollowed_shows.length ? a.unfollowed_shows : undefined,
    my_open_initiatives: a.my_initiatives.length ? a.my_initiatives : undefined,
  };
}

const SYSTEM_PROMPT = `You help a sales rep at a foodservice sales agency. The agency's clients are food manufacturers; the rep sells their products to restaurant and institutional operators. A "multi-client opportunity" is one visit or pitch to one operator that sells products from two or more of the agency's manufacturers at once.

Pick the operators and product bundles that best close the rep's gaps against this quarter's targets. Use only the evidence given:
1. Real sales: what the operator already buys through the agency (a proven buyer, and a reason to cross-sell other manufacturers).
2. Menu information, cuisine and segment: which products fit what they cook.
3. Past interactions: recent calls, lost deals and their reasons, how long since anyone touched the account.
4. Trade show contacts nobody followed up on: name the show and contact.
5. Key relationships: operators with key_relationship are on the rep's "Key 50", operators the rep knows personally, so getting the appointment is easy. Weight them heavily: when a Key 50 operator fits the gaps reasonably well, prefer it over a stranger with a slightly better fit, and say in the pitch that it's an easy appointment because of the relationship.

Rules:
- In any text you write for the rep, call the manufacturers "clients" (the agency's word for them), never "manufacturers".
- Every lead must include at least two manufacturers from the gap list, and only products from the catalog (by product_id) that belong to that manufacturer.
- Prefer manufacturers with the biggest gaps, and operators where several signals line up.
- Don't pitch a manufacturer the operator already buys unless the evidence shows a new product fit.
- Don't propose an operator that already has an open deal covering the same manufacturers.
- Estimate annual cases conservatively from the operator's size and past deals; use null when there's no basis.
- Never invent facts. If a signal isn't in the data, don't mention it.
- The pitch is 2 to 3 plain sentences the rep can act on: why this operator, why these products, and the next step.

Return only JSON, no prose, in this shape:
{"leads":[{"account_id":1,"title":"short title naming the operator and the bundle","pitch":"...","lines":[{"manufacturer_id":1,"product_ids":[1,2],"est_annual_cases":120,"why":"one short clause"}],"sources":["key50","sales","menu","interactions","trade_show","initiative"]}]}`;

function buildPrompt(ctx, count) {
  const g = ctx.gapInfo;
  const gaps = ctx.gapMfrs.map(m => ({
    manufacturer_id: m.manufacturer_id, name: m.name, tier: m.tier,
    calls: `${m.calls_logged} of ${m.call_target} target`,
    calls_left: m.calls_left,
    cases: m.case_target ? `${Math.round(m.cases_won)} of ${m.case_target} division target won` : 'no case target',
    open_initiatives: m.open_initiatives.length ? m.open_initiatives : undefined,
  }));
  const catalog = ctx.catalog.map(p => ({ product_id: p.id, manufacturer_id: p.manufacturer_id, name: p.name, category: p.category }));
  return `Rep: ${g.user.name}. Today ${g.today}; Q${g.quarter} ${g.year} ends ${g.end} (${g.days_left} days left).

GAPS (largest first):
${JSON.stringify(gaps)}

CATALOG for the gap manufacturers:
${JSON.stringify(catalog)}

CANDIDATE OPERATORS (pre-filtered to those with at least two gap manufacturers they don't buy):
${JSON.stringify(ctx.candidates.map(compactAccount))}

Propose up to ${count} leads, best first.`;
}

function extractJson(text) {
  const s = String(text || '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end <= start) return {};
  try { return JSON.parse(s.slice(start, end + 1)); } catch { return {}; }
}

// ── Normalising and fallback ────────────────────────────────────────────────

const SOURCE_KEYS = ['sales', 'menu', 'interactions', 'trade_show', 'initiative', 'key50'];

/** Keep only leads that point at real candidates, gap manufacturers and their products. */
function normalizeLeads(raw, ctx) {
  const cands = new Map(ctx.candidates.map(c => [c.a.id, c]));
  const gapById = new Map(ctx.gapMfrs.map(g => [g.manufacturer_id, g]));
  const productById = new Map(ctx.catalog.map(p => [p.id, p]));
  const seen = new Set();
  const out = [];
  for (const l of Array.isArray(raw?.leads) ? raw.leads : []) {
    const cand = cands.get(Number(l?.account_id));
    if (!cand || seen.has(cand.a.id)) continue;
    const lines = [];
    for (const line of Array.isArray(l.lines) ? l.lines : []) {
      const gap = gapById.get(Number(line?.manufacturer_id));
      if (!gap || lines.some(x => x.manufacturer_id === gap.manufacturer_id)) continue;
      const products = (Array.isArray(line.product_ids) ? line.product_ids : [])
        .map(id => productById.get(Number(id)))
        .filter(p => p && p.manufacturer_id === gap.manufacturer_id)
        .slice(0, 4)
        .map(p => ({ product_id: p.id, name: p.name, category: p.category }));
      if (!products.length) continue;
      const est = Number(line.est_annual_cases);
      lines.push({
        manufacturer_id: gap.manufacturer_id, manufacturer: gap.name, tier: gap.tier,
        products,
        est_annual_cases: Number.isFinite(est) && est > 0 ? Math.round(est) : null,
        why: String(line.why || '').slice(0, 240) || null,
        gap: gapLabel(gap),
      });
    }
    if (lines.length < 2) continue;
    seen.add(cand.a.id);
    out.push(finishLead(cand.a, {
      title: String(l.title || '').slice(0, 160) || defaultTitle(cand.a, lines),
      pitch: String(l.pitch || '').slice(0, 1200),
      lines,
      sourceKeys: (Array.isArray(l.sources) ? l.sources : []).filter(s => SOURCE_KEYS.includes(s)),
    }));
  }
  return out;
}

function gapLabel(g) {
  const parts = [];
  if (g.call_target) parts.push(`${g.calls_left} of ${g.call_target} calls left`);
  if (g.case_target) parts.push(`${Math.round(g.cases_left)} of ${g.case_target} cases to go`);
  if (g.open_initiatives.length) parts.push(`${g.open_initiatives.length} open initiative${g.open_initiatives.length === 1 ? '' : 's'}`);
  return parts.join(', ') || null;
}

function defaultTitle(a, lines) {
  return `${a.name}: ${lines.map(l => l.manufacturer).join(' + ')}`;
}

/** Attach the evidence the rep sees under each lead, taken from the data rather than the model. */
function finishLead(a, { title, pitch, lines, sourceKeys }) {
  const evidence = [];
  if (a.key_operator) evidence.push({ kind: 'key50', text: 'On your Key 50: you know this operator, so the appointment should be easy' });
  if (a.segment_initiative) evidence.push({ kind: 'initiative', text: `On your ${a.segment_initiative} initiative` });
  if (a.buys.length) evidence.push({ kind: 'sales', text: `Already buys ${a.buys.map(b => b.manufacturer).join(', ')} through the agency` });
  if (a.menu_text) evidence.push({ kind: 'menu', text: `Menu: ${a.menu_text.replace(/\s+/g, ' ').slice(0, 140)}${a.menu_text.length > 140 ? '…' : ''}` });
  else if (a.cuisine || a.segment) evidence.push({ kind: 'menu', text: `Cuisine: ${[a.cuisine, a.segment].filter(Boolean).join(', ')} (no menu on file)` });
  if (a.last_touch) {
    const last = a.interactions[0];
    evidence.push({ kind: 'interactions', text: `Last touched ${a.last_touch}${last?.summary ? `: ${last.summary.slice(0, 120)}` : ''}` });
  } else {
    evidence.push({ kind: 'interactions', text: 'No calls or activities logged yet' });
  }
  if (a.lost_deals.length) {
    const d = a.lost_deals[0];
    evidence.push({ kind: 'interactions', text: `Lost before: ${d.title}${d.reasons ? ` (${d.reasons})` : ''}` });
  }
  for (const s of a.unfollowed_shows) {
    evidence.push({ kind: 'trade_show', text: `Met at ${s.show} (${s.date})${s.contact ? ` with ${s.contact}` : ''}, never followed up`, attendee_id: s.attendee_id });
  }
  if (a.my_initiatives.length) evidence.push({ kind: 'initiative', text: `On your open initiatives for ${a.my_initiatives.join(', ')}` });

  const est = lines.reduce((s, l) => s + (l.est_annual_cases || 0), 0);
  return {
    account_id: a.id, account_name: a.name, title, pitch, lines,
    sources: evidence,
    source_keys: sourceKeys.length
      ? (a.key_operator && !sourceKeys.includes('key50') ? ['key50', ...sourceKeys] : sourceKeys)
      : [...new Set(evidence.map(e => e.kind))],
    est_annual_cases: est || null,
  };
}

function menuMatches(menu, product) {
  if (!menu) return 0;
  const m = norm(menu);
  const words = norm(`${product.name} ${product.category}`).split(' ').filter(w => w.length > 3);
  return words.filter(w => m.includes(w)).length;
}

/** No API key: pick the top candidates and the two or three biggest gap manufacturers they don't buy. */
function generateWithRules(ctx, count) {
  const byMfr = {};
  for (const p of ctx.catalog) (byMfr[p.manufacturer_id] ||= []).push(p);
  const leads = [];
  for (const { a, whitespace } of ctx.candidates) {
    if (leads.length >= count) break;
    const lines = whitespace
      .filter(g => byMfr[g.manufacturer_id]?.length)
      .slice(0, 3)
      .map(g => {
        const prods = [...byMfr[g.manufacturer_id]]
          .sort((x, y) => menuMatches(a.menu_text, y) - menuMatches(a.menu_text, x))
          .slice(0, 2);
        return {
          manufacturer_id: g.manufacturer_id, manufacturer: g.name, tier: g.tier,
          products: prods.map(p => ({ product_id: p.id, name: p.name, category: p.category })),
          est_annual_cases: null,
          why: null,
          gap: gapLabel(g),
        };
      });
    if (lines.length < 2) continue;
    const reasons = [];
    if (a.key_operator) reasons.push('is on your Key 50, so it should be an easy appointment');
    if (a.unfollowed_shows.length) reasons.push(`was met at ${a.unfollowed_shows[0].show} and never followed up`);
    if (a.buys.length) reasons.push(`already buys ${a.buys[0].manufacturer} through us`);
    if (a.my_initiatives.length) reasons.push(`is on your open initiatives`);
    if (a.last_touch && daysBetween(a.last_touch, ctx.gapInfo.today) > 45) reasons.push(`hasn't been touched since ${a.last_touch}`);
    const pitch = `${a.name}${reasons.length ? ` ${reasons.join(', ')}` : ' fits your open gaps'}. Pitch ${lines.map(l => l.manufacturer).join(', ')} together to work down those targets in one visit.`;
    leads.push(finishLead(a, { title: defaultTitle(a, lines), pitch, lines, sourceKeys: [] }));
  }
  return leads;
}

async function generateWithClaude(client, ctx, count, { timeout, effort = 'medium' } = {}) {
  const message = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: { effort },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildPrompt(ctx, count) }],
  }, timeout ? { timeout, maxRetries: 0 } : undefined);
  if (message.stop_reason === 'refusal') throw new Error('Claude declined to generate leads');
  const text = (message.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
  return normalizeLeads(extractJson(text), ctx);
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Generate leads for a rep and store them as status 'new'. Earlier unreviewed
 * leads for the same rep and quarter are replaced. `client` is an Anthropic SDK
 * client or null (rules fallback).
 */
async function generateLeads(db, { userId, year, quarter, today, client, count = DEFAULT_LEAD_COUNT }) {
  // Skip accounts already reviewed, and ones already planned onto a day on My Week.
  const reviewed = db.prepare(`
    SELECT account_id FROM leads WHERE user_id = ? AND year = ? AND quarter = ? AND account_id IS NOT NULL
      AND (status IN ('accepted','dismissed') OR planned_date IS NOT NULL)
  `).all(userId, year, quarter);
  const ctx = buildContext(db, { userId, year, quarter, today, excludeAccountIds: new Set(reviewed.map(r => r.account_id)) });

  let leads = [];
  let generatedBy = 'rules';
  let warning = null;
  if (ctx.candidates.length) {
    if (client) {
      try {
        leads = await generateWithClaude(client, ctx, count);
        generatedBy = 'claude';
      } catch (e) {
        warning = `Claude couldn't generate leads (${e.message}). These were built by simple rules instead.`;
      }
    }
    if (generatedBy === 'rules') leads = generateWithRules(ctx, count);
  }

  const batchId = crypto.randomUUID();
  const insert = db.prepare(`
    INSERT INTO leads (user_id, batch_id, year, quarter, account_id, account_name, title, pitch,
                       lines_json, sources_json, est_annual_cases, generated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  db.transaction(() => {
    db.prepare(`DELETE FROM leads WHERE user_id = ? AND year = ? AND quarter = ? AND status = 'new' AND planned_date IS NULL`).run(userId, year, quarter);
    for (const l of leads) {
      insert.run(userId, batchId, year, quarter, l.account_id, l.account_name, l.title, l.pitch,
        JSON.stringify(l.lines), JSON.stringify({ evidence: l.sources, keys: l.source_keys }),
        l.est_annual_cases, generatedBy);
    }
  })();

  return { batchId, generatedBy, warning, count: leads.length, notes: missingDataNotes(ctx), coverage: ctx.coverage };
}

/**
 * Fill one day on My Week with leads: generate fresh ones, prefer operators in
 * the same cities as that day's booked calls (so the stops fit one route), and
 * keep `count` of them tagged with the day. Running it again replaces that day's
 * unreviewed leads; other days are left alone.
 */
// Claude gets this long to suggest a day's leads before the rules take over, so
// the request finishes well inside the host's time limit.
const DAY_TIMEOUT_MS = 25000;

/**
 * Suggest `count` leads for one day on My Week without saving them: the rep picks
 * the one they want and it's saved with addDayLead. Accounts already planned,
 * reviewed this quarter or booked that day are left out. Same city as the
 * day's booked calls first.
 */
async function proposeDayLeads(db, { userId, date, client, count = 5 }) {
  const [y, m] = date.split('-').map(Number);
  const year = y, quarter = Math.floor((m - 1) / 3) + 1;

  const reviewed = db.prepare(`
    SELECT account_id FROM leads WHERE user_id = ? AND year = ? AND quarter = ? AND account_id IS NOT NULL
      AND (status IN ('accepted','dismissed') OR planned_date IS NOT NULL)
  `).all(userId, year, quarter);
  // Accounts already booked on the calendar that day aren't leads.
  const bookedNames = new Set(db.prepare(`
    SELECT LOWER(operator_name) AS n FROM sales_logs WHERE user_id = ? AND activity_date = ? AND operator_name IS NOT NULL
  `).all(userId, date).map(r => r.n));
  const exclude = new Set(reviewed.map(r => r.account_id));
  for (const a of db.prepare('SELECT id, name FROM accounts').all()) if (bookedNames.has(a.name.toLowerCase())) exclude.add(a.id);

  const ctx = buildContext(db, { userId, year, quarter, excludeAccountIds: exclude });
  let leads = [];
  let generatedBy = 'rules';
  let warning = null;
  if (ctx.candidates.length) {
    const want = count + 3; // a few spare so the same-city ones can rise to the top
    if (client) {
      try { leads = await generateWithClaude(client, ctx, want, { timeout: DAY_TIMEOUT_MS, effort: 'low' }); generatedBy = 'claude'; }
      catch (e) { warning = `Claude took too long or failed (${e.message}), so these options were built by simple rules.`; }
    }
    if (generatedBy === 'rules') leads = generateWithRules(ctx, want);
  }

  const dayCities = new Set(db.prepare(`
    SELECT LOWER(a.city) AS c FROM sales_logs sl JOIN accounts a ON LOWER(a.name) = LOWER(sl.operator_name)
    WHERE sl.user_id = ? AND sl.activity_date = ? AND a.city IS NOT NULL
  `).all(userId, date).map(r => r.c));
  const acct = db.prepare('SELECT city FROM accounts WHERE id = ?');
  const seen = new Set();
  const options = leads
    .filter(l => l.account_id && !seen.has(l.account_id) && seen.add(l.account_id))
    .map((l, i) => {
      const a = acct.get(l.account_id) || {};
      const near = !!(a.city && dayCities.has(a.city.toLowerCase()));
      return { ...l, city: a.city || null, near_day_calls: near, i };
    })
    .sort((a, b) => (b.near_day_calls - a.near_day_calls) || a.i - b.i)
    .slice(0, count)
    .map(({ i, ...l }) => ({ ...l, generated_by: generatedBy }));
  return { date, generatedBy, warning, options };
}

/** Save the option the rep picked as a lead planned for that day. */
function addDayLead(db, { userId, date, lead }) {
  const accountId = parseInt(lead?.account_id);
  const account = accountId && db.prepare('SELECT id, name FROM accounts WHERE id = ?').get(accountId);
  if (!account) throw Object.assign(new Error('Pick one of the suggested operators'), { status: 400 });
  const [y, m] = date.split('-').map(Number);
  const year = y, quarter = Math.floor((m - 1) / 3) + 1;
  const dup = db.prepare(`SELECT id FROM leads WHERE user_id = ? AND account_id = ? AND planned_date = ? AND status != 'dismissed'`)
    .get(userId, accountId, date);
  if (dup) return { id: dup.id, date, duplicate: true };
  const lines = Array.isArray(lead.lines) ? lead.lines : [];
  const r = db.prepare(`
    INSERT INTO leads (user_id, batch_id, year, quarter, account_id, account_name, title, pitch,
                       lines_json, sources_json, est_annual_cases, generated_by, planned_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(userId, crypto.randomUUID(), year, quarter, accountId, account.name,
    String(lead.title || `${account.name}: new opportunity`).slice(0, 300), String(lead.pitch || '').slice(0, 2000),
    JSON.stringify(lines), JSON.stringify({ evidence: lead.sources || [], keys: lead.source_keys || [] }),
    Number(lead.est_annual_cases) || null, lead.generated_by === 'claude' ? 'claude' : 'rules', date);
  return { id: r.lastInsertRowid, date };
}

function hydrateLead(row) {
  const sources = JSON.parse(row.sources_json || '{}');
  return {
    ...row,
    lines: JSON.parse(row.lines_json || '[]'),
    evidence: sources.evidence || [],
    source_keys: sources.keys || [],
    lines_json: undefined, sources_json: undefined,
  };
}

/**
 * Turn a lead into a planning opportunity at the operator: one SKU line per product
 * (cases split evenly across a manufacturer's products), the manufacturers listed as
 * the deal's clients, and trade show contacts in the evidence marked followed up.
 * `lines` lets the rep drop manufacturers or change case estimates before saving.
 */
function acceptLead(db, leadId, { lines: editedLines, title, today } = {}) {
  const row = db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId);
  if (!row) throw Object.assign(new Error('Lead not found'), { status: 404 });
  if (row.status !== 'new') throw Object.assign(new Error(`Lead already ${row.status}`), { status: 409 });
  const lead = hydrateLead(row);
  if (!lead.account_id) throw Object.assign(new Error('Lead has no operator'), { status: 400 });

  let lines = lead.lines;
  if (Array.isArray(editedLines)) {
    const keep = new Map(editedLines.map(l => [Number(l.manufacturer_id), l]));
    lines = lines.filter(l => keep.has(l.manufacturer_id)).map(l => {
      const e = keep.get(l.manufacturer_id);
      const est = e.est_annual_cases === '' || e.est_annual_cases == null ? null : Number(e.est_annual_cases);
      return { ...l, est_annual_cases: Number.isFinite(est) && est >= 0 ? Math.round(est) : l.est_annual_cases };
    });
  }
  if (!lines.length) throw Object.assign(new Error('Keep at least one client'), { status: 400 });
  // If the rep dropped manufacturers, the generated title would name ones no longer in the deal.
  const dealTitle = title || (lines.length === lead.lines.length ? lead.title : `${lead.account_name}: ${lines.map(l => l.manufacturer).join(' + ')}`);

  const { end } = quarterRange(lead.year, lead.quarter);
  const day = today || new Date().toISOString().slice(0, 10);
  const listPrice = db.prepare('SELECT list_price FROM products WHERE id = ?');

  return db.transaction(() => {
    const notes = [lead.pitch, '', 'Generated lead, reviewed by the rep.', ...lead.evidence.map(e => `• ${e.text}`)].join('\n');
    let total = 0;
    const productRows = [];
    for (const l of lines) {
      const per = l.est_annual_cases ? Math.max(1, Math.round(l.est_annual_cases / l.products.length)) : 1;
      for (const p of l.products) {
        productRows.push({ product_id: p.product_id, quantity: per });
        total += per;
      }
    }
    const oppId = db.prepare(`
      INSERT INTO opportunities (account_id, title, stage, annual_cases, expected_close_date, notes)
      VALUES (?, ?, 'planning', ?, ?, ?)
    `).run(lead.account_id, dealTitle.slice(0, 200), total, end >= day ? end : day, notes).lastInsertRowid;

    const insProd = db.prepare(`
      INSERT INTO opportunity_products (opportunity_id, product_id, quantity, unit_price, stage) VALUES (?, ?, ?, ?, 'planning')
    `);
    for (const p of productRows) insProd.run(oppId, p.product_id, p.quantity, listPrice.get(p.product_id)?.list_price || 0);

    const insClient = db.prepare('INSERT INTO opportunity_clients (opportunity_id, client_name, sort_order) VALUES (?, ?, ?)');
    lines.forEach((l, i) => insClient.run(oppId, l.manufacturer, i));

    const markFollowed = db.prepare('UPDATE trade_show_attendees SET followed_up_at = ? WHERE id = ? AND followed_up_at IS NULL');
    for (const e of lead.evidence) if (e.attendee_id) markFollowed.run(day, e.attendee_id);

    db.prepare(`
      UPDATE leads SET status = 'accepted', opportunity_id = ?, lines_json = ?, updated_at = datetime('now') WHERE id = ?
    `).run(oppId, JSON.stringify(lines), leadId);
    return { opportunity_id: oppId, annual_cases: total };
  })();
}

module.exports = {
  MODEL, currentQuarter, quarterRange, loadGaps, loadAccountSignals, pickCandidates, buildContext,
  buildPrompt, normalizeLeads, generateWithRules, generateLeads, proposeDayLeads, addDayLead, hydrateLead, acceptLead,
  missingDataNotes, extractJson,
};
