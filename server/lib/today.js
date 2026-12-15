// "What should I do today?" — builds a rep's home screen from their calendar,
// open deals and initiatives. Pure data access + ranking; no metric math is
// shared with the dashboard scoreboard (cases sold etc. live in routes/dashboard.js).

const { callIdeas } = require('./callIdeas');
const { makeEstimator } = require('./caseEstimate');
const DAY_MS = 86400000;
const DUE_SOON_DAYS = 14;      // a due date this close counts as "due soon"
const STALE_DEAL_DAYS = 21;    // an open deal untouched this long needs a follow-up
const RECENT_TOUCH_DAYS = 14;  // accounts touched this recently aren't suggested
const MISSED_CALL_DAYS = 14;   // how far back unlogged planned calls are surfaced
const LIST_LIMIT = 6;

function toDate(s) {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
}

// Whole days from a to b (b - a). Null if either is missing.
function daysBetween(a, b) {
  const da = toDate(a), db = toDate(b);
  if (da === null || db === null) return null;
  return Math.round((db - da) / DAY_MS);
}

function addDays(iso, n) {
  return new Date(toDate(iso) + n * DAY_MS).toISOString().slice(0, 10);
}

function quarterOf(iso) {
  const month = Number(iso.slice(5, 7));
  return { year: Number(iso.slice(0, 4)), quarter: Math.ceil(month / 3) };
}

function quarterBounds(year, quarter) {
  const startMonth = (quarter - 1) * 3 + 1;
  const start = `${year}-${String(startMonth).padStart(2, '0')}-01`;
  const nextStart = quarter === 4
    ? `${year + 1}-01-01`
    : `${year}-${String(startMonth + 3).padStart(2, '0')}-01`;
  return { start, end: addDays(nextStart, -1) };
}

// Classifies an unresolved initiative. Returns null when it's on track.
function initiativeStatus({ dueDate, year, quarter, lastCallDate }, today) {
  if (dueDate) {
    const daysLeft = daysBetween(today, dueDate);
    if (daysLeft < 0) return { status: 'overdue', days: -daysLeft };
    if (daysLeft <= DUE_SOON_DAYS) return { status: 'due_soon', days: daysLeft };
  }
  // No date pressure: behind if over half the quarter is gone and nobody has called on it.
  const { start, end } = quarterBounds(year, quarter);
  if (today > end) return dueDate ? null : { status: 'overdue', days: daysBetween(end, today) };
  if (today >= start) {
    const elapsed = daysBetween(start, today) / (daysBetween(start, end) + 1);
    if (elapsed > 0.5 && !lastCallDate) return { status: 'not_started', days: null };
  }
  return null;
}

const STATUS_ORDER = { overdue: 0, due_soon: 1, not_started: 2 };
const TIER_ORDER = { KH: 0, '1': 1, '2': 2, '3': 3 };

// Monday..Friday of the week that contains `iso` (a weekend date counts toward
// the week just ending).
function weekBounds(iso) {
  const dow = (new Date(toDate(iso)).getUTCDay() + 6) % 7; // Monday = 0
  const start = addDays(iso, -dow);
  return { start, end: addDays(start, 4) };
}

// The weekdays of this week and next: what My Week can scroll across.
function weekdays(weekStart, weeks = 2) {
  const days = [];
  for (let w = 0; w < weeks; w++) for (let d = 0; d < 5; d++) days.push(addDays(weekStart, w * 7 + d));
  return days;
}

function buildToday(db, { userId, today }) {
  const user = db.prepare('SELECT id, name, role FROM users WHERE id = ?').get(userId);
  if (!user) return null;
  const week = weekBounds(today);

  const days = weekdays(week.start);
  const lastDay = days[days.length - 1];

  // ── Calendar, this week and next (Mon–Fri): calls booked, plus ones logged ──
  const scheduled = db.prepare(`
    SELECT sl.id, sl.type, sl.activity_date, sl.notes, sl.stage,
      COALESCE(sl.operator_name, sl.distributor_name) AS name,
      m.name AS manufacturer_name, a.id AS account_id, a.city AS account_city,
      (SELECT GROUP_CONCAT(client_name, ' + ') FROM (
         SELECT client_name FROM sales_log_clients WHERE sales_log_id = sl.id ORDER BY client_number)) AS clients
    FROM sales_logs sl
    LEFT JOIN manufacturers m ON m.id = sl.manufacturer_id
    LEFT JOIN accounts a ON LOWER(a.name) = LOWER(sl.operator_name)
    WHERE sl.user_id = ? AND sl.activity_date BETWEEN ? AND ?
      AND ((sl.stage = 'planning' AND sl.activity_date >= ?)      -- still to do
        OR (sl.stage = 'complete' AND sl.activity_date <= ?))     -- already done this week
    ORDER BY sl.activity_date, sl.id
  `).all(userId, week.start, lastDay, today, today);

  // Leads the rep generated for a particular day.
  let dayLeads = [];
  try {
    dayLeads = db.prepare(`
      SELECT id, account_id, account_name, title, pitch, status, opportunity_id, planned_date, est_annual_cases, lines_json
      FROM leads WHERE user_id = ? AND planned_date BETWEEN ? AND ? AND status != 'dismissed'
      ORDER BY planned_date, id
    `).all(userId, week.start, lastDay);
  } catch (e) { /* no leads table yet */ }

  // Rough annual cases at stake on each call and lead, so a day reads as big or small fish.
  const est = makeEstimator(db);
  for (const c of scheduled) {
    const cases = callCases(db, est, c.id, c.name);
    c.est_cases = cases.total;
    c.bag = cases.bag;
    // Two more clients worth bringing on calls still to come, so the day card can offer them.
    c.ideas = [];
    if (c.stage === 'planning' && c.type === 'operator_call' && cases.account?.menu_text) {
      try {
        c.ideas = callIdeas(db, { operatorName: c.name, menu: cases.account.menu_text, showingNames: cases.bag.map(b => b.client_name), limit: 2, perManufacturer: 2 })
          .ideas.map(i => ({ ...i, est_cases: i.products.reduce((s2, p) => s2 + est.line({ product_id: p.product_id }, cases.account), 0) }));
      } catch (e) { /* no catalog tables (tests) */ }
    }
  }
  for (const l of dayLeads) {
    const lines = JSON.parse(l.lines_json || '[]');
    const account = accountSize(db, l.account_id);
    l.est_cases = l.est_annual_cases
      || lines.reduce((s, ln) => s + (ln.est_annual_cases || (ln.products || []).reduce((t, p) => t + est.line(p, account), 0)), 0);
    delete l.lines_json;
  }


  // ── Initiatives that are behind ───────────────────────────────────────────
  const behind = [];
  const coveredDeals = new Set(); // deals already shown through a behind initiative
  const oppIdsForTarget = db.prepare('SELECT opportunity_id FROM operator_call_target_clients WHERE target_id = ? AND opportunity_id IS NOT NULL');
  const opTargets = db.prepare(`
    SELECT oct.id, oct.operator_name, oct.year, oct.quarter, oct.due_date, oct.manufacturer_id,
      m.name AS manufacturer_name, m.tier,
      (SELECT MIN(octc.account_id) FROM operator_call_target_clients octc WHERE octc.target_id = oct.id) AS account_id,
      EXISTS (SELECT 1 FROM operator_call_target_clients octc JOIN opportunities o ON o.id = octc.opportunity_id
              WHERE octc.target_id = oct.id AND o.stage IN ('won','lost')) AS resolved,
      (SELECT MAX(activity_date) FROM sales_logs sl WHERE sl.user_id = oct.user_id AND sl.stage = 'complete'
         AND LOWER(sl.operator_name) = LOWER(oct.operator_name) AND sl.manufacturer_id = oct.manufacturer_id) AS last_call
    FROM operator_call_targets oct
    JOIN manufacturers m ON m.id = oct.manufacturer_id
    WHERE oct.user_id = ?
  `).all(userId);
  for (const t of opTargets) {
    if (t.resolved) continue;
    const s = initiativeStatus({ dueDate: t.due_date, year: t.year, quarter: t.quarter, lastCallDate: t.last_call }, today);
    if (!s) continue;
    for (const id of oppIdsForTarget.all(t.id)) coveredDeals.add(id.opportunity_id);
    behind.push({
      kind: 'operator',
      title: `${t.manufacturer_name} at ${t.operator_name}`,
      manufacturer_name: t.manufacturer_name,
      tier: t.tier,
      due_date: t.due_date,
      ...s,
      last_call: t.last_call,
      account_id: t.account_id,
      link: `/operator-targets/${t.manufacturer_id}?year=${t.year}&quarter=${t.quarter}&user_id=${userId}`,
    });
  }

  const distInits = db.prepare(`
    SELECT di.id, di.distributor_name, di.year, di.quarter, di.due_date, di.manufacturer_id,
      m.name AS manufacturer_name, m.tier,
      (SELECT COUNT(*) FROM distributor_initiative_products p WHERE p.initiative_id = di.id) AS products,
      (SELECT COUNT(*) FROM distributor_initiative_products p WHERE p.initiative_id = di.id AND p.stage IN ('won','lost')) AS products_resolved,
      (SELECT MAX(activity_date) FROM sales_logs sl WHERE sl.user_id = di.user_id AND sl.stage = 'complete'
         AND sl.type = 'distributor_call' AND sl.manufacturer_id = di.manufacturer_id
         AND (sl.distributor_id = di.distributor_id OR LOWER(sl.distributor_name) = LOWER(di.distributor_name))) AS last_call
    FROM distributor_initiatives di
    JOIN manufacturers m ON m.id = di.manufacturer_id
    WHERE di.user_id = ?
  `).all(userId);
  for (const t of distInits) {
    if (t.products > 0 && t.products_resolved === t.products) continue;
    const s = initiativeStatus({ dueDate: t.due_date, year: t.year, quarter: t.quarter, lastCallDate: t.last_call }, today);
    if (!s) continue;
    behind.push({
      kind: 'distributor',
      title: `${t.manufacturer_name} at ${t.distributor_name}`,
      manufacturer_name: t.manufacturer_name,
      tier: t.tier,
      due_date: t.due_date,
      ...s,
      last_call: t.last_call,
      progress: t.products ? `${t.products_resolved} of ${t.products} products decided` : null,
      link: '/distributor-initiatives',
    });
  }
  behind.sort((a, b) =>
    (STATUS_ORDER[a.status] - STATUS_ORDER[b.status])
    || ((TIER_ORDER[a.tier] ?? 9) - (TIER_ORDER[b.tier] ?? 9))
    // overdue: most recently due first (still recoverable); due soon: soonest first
    || (a.status === 'overdue' ? (a.days ?? 0) - (b.days ?? 0) : (a.days ?? 0) - (b.days ?? 0)));

  // ── Follow-ups ────────────────────────────────────────────────────────────
  const followUps = [];

  // Planned calls in the last two weeks that never got logged.
  const missed = db.prepare(`
    SELECT sl.id, sl.type, sl.activity_date,
      COALESCE(sl.operator_name, sl.distributor_name) AS name,
      m.name AS manufacturer_name, a.id AS account_id
    FROM sales_logs sl
    LEFT JOIN manufacturers m ON m.id = sl.manufacturer_id
    LEFT JOIN accounts a ON LOWER(a.name) = LOWER(sl.operator_name)
    WHERE sl.user_id = ? AND sl.stage IN ('planning','in_process')
      AND sl.activity_date < ? AND sl.activity_date >= ?
    ORDER BY sl.activity_date DESC
  `).all(userId, today, addDays(today, -MISSED_CALL_DAYS));
  for (const c of missed) {
    followUps.push({
      kind: 'unlogged_call',
      title: `Log your call at ${c.name || 'account'}`,
      detail: `Planned ${c.activity_date}${c.manufacturer_name ? ` · ${c.manufacturer_name}` : ''} — not logged yet`,
      date: c.activity_date,
      days_overdue: daysBetween(c.activity_date, today),
      account_id: c.account_id,
      link: '/calendar',
    });
  }

  // Open deals tied to this rep (through their initiatives) that are past or near
  // their close date, or that nobody has touched in a while. Deals whose initiative
  // is already listed as behind are left out so the same item doesn't show twice.
  const deals = db.prepare(`
    SELECT o.id, o.title, o.stage, o.expected_close_date, o.account_id,
      acc.name AS account_name,
      (SELECT MAX(activity_date) FROM activities WHERE opportunity_id = o.id OR account_id = o.account_id) AS last_touch
    FROM opportunities o
    JOIN accounts acc ON acc.id = o.account_id
    WHERE o.stage IN ('planning','in_process')
      AND (
        o.id IN (SELECT octc.opportunity_id FROM operator_call_target_clients octc
                 JOIN operator_call_targets oct ON oct.id = octc.target_id
                 WHERE oct.user_id = ? AND octc.opportunity_id IS NOT NULL)
        OR o.initiative_id IN (SELECT id FROM distributor_initiatives WHERE user_id = ?)
      )
  `).all(userId, userId);
  for (const d of deals) {
    if (coveredDeals.has(d.id)) continue;
    const toClose = daysBetween(today, d.expected_close_date);
    const sinceTouch = daysBetween(d.last_touch, today);
    let reason = null;
    if (toClose !== null && toClose < 0) reason = `Close date passed ${-toClose} days ago`;
    else if (toClose !== null && toClose <= DUE_SOON_DAYS) reason = `Closes in ${toClose} day${toClose === 1 ? '' : 's'}`;
    else if (d.stage === 'in_process' && (sinceTouch === null || sinceTouch >= STALE_DEAL_DAYS)) {
      reason = sinceTouch === null ? 'In process, no activity logged' : `In process, no activity in ${sinceTouch} days`;
    }
    if (!reason) continue;
    followUps.push({
      kind: 'deal',
      title: `Follow up: ${d.title}`,
      detail: `${d.account_name} · ${reason}`,
      date: d.expected_close_date,
      days_overdue: toClose !== null && toClose < 0 ? -toClose : 0,
      account_id: d.account_id,
      opportunity_id: d.id,
      link: `/opportunities/${d.id}`,
    });
  }
  // Overdue items first (most recently slipped on top, they're still warm),
  // then upcoming ones by date.
  followUps.sort((a, b) => {
    const ao = a.days_overdue > 0, bo = b.days_overdue > 0;
    if (ao !== bo) return ao ? -1 : 1;
    if (ao) return a.days_overdue - b.days_overdue;
    return (a.date || '9999').localeCompare(b.date || '9999');
  });

  // ── Suggested accounts to visit ───────────────────────────────────────────
  // Every operator is a candidate (accounts have no owning rep yet). Rank by what's
  // at stake there, boosted when it's on this rep's initiative list, and skip anything
  // touched recently or already on the calendar this week.
  const upcomingNames = new Set(db.prepare(`
    SELECT LOWER(operator_name) AS n FROM sales_logs
    WHERE user_id = ? AND stage = 'planning' AND operator_name IS NOT NULL
      AND activity_date BETWEEN ? AND ?
  `).all(userId, today, lastDay).map(r => r.n));

  const myTargetAccounts = new Set(opTargets.filter(t => !t.resolved && t.account_id).map(t => t.account_id));
  const myTargetNames = new Set(opTargets.filter(t => !t.resolved).map(t => t.operator_name.toLowerCase()));

  const accounts = db.prepare(`
    SELECT a.id, a.name, a.city, a.status, a.purchase_potential, a.unit_count,
      (SELECT COUNT(*) FROM opportunities o WHERE o.account_id = a.id AND o.stage IN ('planning','in_process')) AS open_deals,
      (SELECT COALESCE(SUM(COALESCE(o.annual_cases,
         (SELECT SUM(op.quantity) FROM opportunity_products op WHERE op.opportunity_id = o.id), 0)), 0)
       FROM opportunities o WHERE o.account_id = a.id AND o.stage IN ('planning','in_process')) AS open_cases,
      (SELECT MAX(d) FROM (
         SELECT MAX(activity_date) AS d FROM activities WHERE account_id = a.id AND activity_date <= ?
         UNION ALL
         SELECT MAX(activity_date) FROM sales_logs WHERE LOWER(operator_name) = LOWER(a.name) AND stage = 'complete' AND activity_date <= ?
      )) AS last_touch
    FROM accounts a
  `).all(today, today);

  const maxPotential = Math.max(1, ...accounts.map(a => a.purchase_potential || 0));
  const maxCases = Math.max(1, ...accounts.map(a => a.open_cases || 0));
  const suggestions = [];
  for (const a of accounts) {
    if (upcomingNames.has(a.name.toLowerCase())) continue;
    const since = daysBetween(a.last_touch, today);
    if (since !== null && since < RECENT_TOUCH_DAYS) continue;
    const onMyList = myTargetAccounts.has(a.id) || myTargetNames.has(a.name.toLowerCase());
    if (!onMyList && !a.open_deals && !a.purchase_potential) continue;

    const stake = 0.6 * (a.open_cases / maxCases) + 0.4 * ((a.purchase_potential || 0) / maxPotential);
    const neglect = since === null ? 1 : Math.min(1, since / 90);
    const score = stake + 0.5 * neglect + (onMyList ? 0.5 : 0);

    const reasons = [];
    if (onMyList) reasons.push('On your initiative list');
    if (a.open_deals) reasons.push(`${a.open_deals} open deal${a.open_deals === 1 ? '' : 's'}${a.open_cases ? `, ${Math.round(a.open_cases).toLocaleString('en-US')} cases/yr in play` : ''}`);
    if (a.purchase_potential) reasons.push(`$${Math.round(a.purchase_potential).toLocaleString('en-US')} purchase potential`);
    reasons.push(since === null ? 'No visit on record' : `Last touch ${since} days ago`);

    suggestions.push({
      account_id: a.id, name: a.name, city: a.city, status: a.status,
      last_touch: a.last_touch, days_since_touch: since, score: Math.round(score * 100) / 100,
      reasons,
    });
  }
  suggestions.sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));

  return {
    user: { id: user.id, name: user.name, role: user.role },
    today,
    week_start: week.start,
    week_end: week.end,
    days: days.map(date => ({
      date,
      calls: scheduled.filter(s => s.activity_date === date),
      leads: dayLeads.filter(l => l.planned_date === date),
      total_cases: [...scheduled.filter(s => s.activity_date === date), ...dayLeads.filter(l => l.planned_date === date)]
        .reduce((sum, x) => sum + (x.est_cases || 0), 0),
    })),
    // This week's calls, for the phone's compact list.
    scheduled: scheduled.filter(s => s.activity_date <= week.end),
    follow_ups: { total: followUps.length, items: followUps.slice(0, LIST_LIMIT) },
    behind_initiatives: { total: behind.length, items: behind.slice(0, LIST_LIMIT) },
    suggested_accounts: { total: suggestions.length, items: suggestions.slice(0, LIST_LIMIT) },
  };
}

function accountSize(db, accountId) {
  try { return accountId ? db.prepare('SELECT annual_revenue FROM accounts WHERE id = ?').get(accountId) : null; }
  catch (e) { return null; }
}

/** Estimated annual cases for each product in a call's bag, and their total. */
function callCases(db, est, callId, operatorName) {
  try {
    let account = null;
    try { account = operatorName ? db.prepare('SELECT annual_revenue, menu_text FROM accounts WHERE LOWER(name) = LOWER(?) LIMIT 1').get(operatorName) : null; }
    catch (e) { account = null; }
    const products = db.prepare(`
      SELECT slp.id, slp.product_id, slp.product_name, slc.client_name, slc.client_number FROM sales_log_products slp
      JOIN sales_log_clients slc ON slc.id = slp.client_id WHERE slc.sales_log_id = ?
      ORDER BY slc.client_number, slp.id
    `).all(callId);
    const byProduct = new Map(products.map(p => [p.id, est.line(p, account)]));
    const bagMap = new Map();
    for (const p of products) {
      const b = bagMap.get(p.client_name) || { client_name: p.client_name, products: [], est_cases: 0 };
      b.products.push(p.product_name); b.est_cases += byProduct.get(p.id) || 0;
      bagMap.set(p.client_name, b);
    }
    return { byProduct, total: [...byProduct.values()].reduce((a, b) => a + b, 0), account, bag: [...bagMap.values()] };
  } catch (e) { return { byProduct: new Map(), total: 0, account: null, bag: [] }; }
}

/**
 * Everything the rep needs before a call on My Week: the operator's address and
 * phone, its contacts, the manufacturers and products being shown, and notes.
 */
function callDetail(db, id) {
  const call = db.prepare(`
    SELECT sl.id, sl.user_id, sl.type, sl.stage, sl.outcome, sl.activity_date, sl.notes,
      sl.operator_name, sl.distributor_name, m.name AS manufacturer_name
    FROM sales_logs sl LEFT JOIN manufacturers m ON m.id = sl.manufacturer_id
    WHERE sl.id = ?
  `).get(id);
  if (!call) return null;
  const account = call.operator_name
    ? db.prepare(`
        SELECT a.id, a.name, a.type, a.address, a.city, a.state, a.zip, a.phone, a.email, a.website, a.menu_text,
          d.name AS distributor_name
        FROM accounts a LEFT JOIN distributors d ON d.id = a.distributor_id
        WHERE LOWER(a.name) = LOWER(?) ORDER BY a.id LIMIT 1
      `).get(call.operator_name) || null
    : null;
  const contacts = account
    ? db.prepare(`
        SELECT id, first_name, last_name, title, phone, mobile, email, is_primary
        FROM contacts WHERE account_id = ? ORDER BY is_primary DESC, last_name, first_name
      `).all(account.id)
    : [];
  const est = makeEstimator(db);
  const cases = callCases(db, est, id, call.operator_name);
  const products = db.prepare('SELECT id, product_name, result, weekly_volume FROM sales_log_products WHERE client_id = ? ORDER BY id');
  const showing = db.prepare('SELECT id, client_name FROM sales_log_clients WHERE sales_log_id = ? ORDER BY client_number')
    .all(id)
    .map(c => {
      const prods = products.all(c.id).map(({ id: pid, ...p }) => ({ ...p, est_cases: cases.byProduct.get(pid) || 0 }));
      return { client_name: c.client_name, products: prods, est_cases: prods.reduce((s, p) => s + p.est_cases, 0) };
    });
  const lastVisit = call.operator_name
    ? db.prepare(`
        SELECT activity_date, notes FROM sales_logs
        WHERE LOWER(operator_name) = LOWER(?) AND stage = 'complete' AND activity_date < ? AND id != ?
        ORDER BY activity_date DESC, id DESC LIMIT 1
      `).get(call.operator_name, call.activity_date, id) || null
    : null;
  // Other clients worth bringing, from the menu and what's never been shown here.
  const ideas = account && call.type === 'operator_call'
    ? callIdeas(db, { operatorName: account.name, menu: account.menu_text, showingNames: showing.map(c => c.client_name) })
    : { ideas: [], reason: null };
  for (const i of ideas.ideas) i.est_cases = i.products.reduce((s, p) => s + est.line({ product_id: p.product_id }, cases.account), 0);
  return { ...call, account, contacts, showing, est_cases: cases.total, last_visit: lastVisit, ideas: ideas.ideas, ideas_reason: ideas.reason };
}

/** Put a suggested client (and its products) in the bag for a call. */
function addClientToCall(db, id, { manufacturer, products = [] }) {
  const call = db.prepare('SELECT id FROM sales_logs WHERE id = ?').get(id);
  if (!call) throw Object.assign(new Error('Call not found'), { status: 404 });
  const name = String(manufacturer || '').trim();
  if (!name) throw Object.assign(new Error('manufacturer is required'), { status: 400 });
  const existing = db.prepare('SELECT id FROM sales_log_clients WHERE sales_log_id = ? AND LOWER(client_name) = LOWER(?)').get(id, name);
  db.transaction(() => {
    const clientId = existing?.id ?? db.prepare(`
      INSERT INTO sales_log_clients (sales_log_id, client_number, client_name)
      VALUES (?, (SELECT COALESCE(MAX(client_number), 0) + 1 FROM sales_log_clients WHERE sales_log_id = ?), ?)
    `).run(id, id, name).lastInsertRowid;
    const has = db.prepare('SELECT 1 FROM sales_log_products WHERE client_id = ? AND LOWER(product_name) = LOWER(?)');
    const ins = db.prepare(`INSERT INTO sales_log_products (client_id, product_id, product_name, result) VALUES (?, ?, ?, 'pending')`);
    for (const p of products) {
      const pname = String(p?.name || '').trim();
      if (pname && !has.get(clientId, pname)) ins.run(clientId, parseInt(p.product_id) || null, pname);
    }
    db.prepare("UPDATE sales_logs SET updated_at = datetime('now') WHERE id = ?").run(id);
  })();
  return callDetail(db, id);
}

module.exports = { buildToday, callDetail, addClientToCall, initiativeStatus, daysBetween, quarterBounds, weekBounds };
