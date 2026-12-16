/**
 * Quarter planning for the client manager: which top clients (Kraft Heinz and
 * Tier 1) already have initiatives covering their case targets, and which
 * operators have openings for two or more top clients at once, so one call can
 * carry several of them.
 */
const { callIdeas } = require('./callIdeas');
const { makeEstimator } = require('./caseEstimate');

const TOP_TIERS = new Set(['KH', '1']);

function topClients(db) {
  return db.prepare("SELECT id, name, tier FROM manufacturers WHERE active = 1 AND tier IN ('KH','1')").all()
    .sort((a, b) => (a.tier === 'KH' ? -1 : b.tier === 'KH' ? 1 : a.name.localeCompare(b.name)));
}

/** Initiative clients this quarter, one row per client on an initiative, with its planned cases. */
function initiativeClients(db, { year, quarter, divisionId }) {
  const params = [year, quarter];
  let where = '';
  if (divisionId) { where = ' AND COALESCE(t.division_id, u.division_id) = ?'; params.push(divisionId); }
  return db.prepare(`
    SELECT t.id AS target_id, t.operator_name, t.user_id, c.client_name,
           COALESCE(o.annual_cases, 0) AS cases
    FROM operator_call_targets t
    JOIN operator_call_target_clients c ON c.target_id = t.id
    LEFT JOIN opportunities o ON o.id = c.opportunity_id
    LEFT JOIN users u ON u.id = t.user_id
    WHERE t.year = ? AND t.quarter = ?${where}
  `).all(...params);
}

/** Per top client: case target (step 1) against cases already planned on initiatives. */
function coverage(db, { year, quarter, divisionId }) {
  const tParams = [year, quarter];
  let tWhere = '';
  if (divisionId) { tWhere = ' AND division_id = ?'; tParams.push(divisionId); }
  const targets = new Map(db.prepare(`
    SELECT manufacturer_id, SUM(target_cases) AS cases FROM client_manager_targets
    WHERE year = ? AND quarter = ?${tWhere} GROUP BY manufacturer_id
  `).all(...tParams).map(r => [r.manufacturer_id, r.cases]));

  const rows = initiativeClients(db, { year, quarter, divisionId });
  return topClients(db).map(m => {
    const mine = rows.filter(r => (r.client_name || '').toLowerCase() === m.name.toLowerCase());
    return {
      manufacturer_id: m.id, name: m.name, tier: m.tier,
      target_cases: targets.get(m.id) || 0,
      planned_cases: Math.round(mine.reduce((s, r) => s + r.cases, 0)),
      initiatives: new Set(mine.map(r => r.target_id)).size,
    };
  });
}

function defaultDivision(db, account) {
  const divs = db.prepare('SELECT id, name, city FROM divisions ORDER BY sort_order, id').all();
  const city = String(account.city || '').toLowerCase();
  const byCity = city && divs.find(d => String(d.city || '').toLowerCase().startsWith(city));
  if (byCity) return byCity.id;
  // Suburbs and unknown cities: the division most reps work in.
  const busiest = db.prepare(`SELECT division_id FROM users WHERE role = 'rep' AND division_id IS NOT NULL
    GROUP BY division_id ORDER BY COUNT(*) DESC LIMIT 1`).get();
  return busiest?.division_id || divs[0]?.id || null;
}

/**
 * Operators where at least `minClients` top clients have an opening: a dish on
 * the menu that one of their products fits, and that product never shown there.
 * Clients already on an initiative at that operator this quarter are left out.
 */
function suggestions(db, { year, quarter, divisionId, minClients = 2, limit = 12 }) {
  const estimate = makeEstimator(db);
  const planned = initiativeClients(db, { year, quarter });
  const skipped = new Set(db.prepare(`SELECT account_id FROM initiative_plan_skips WHERE year = ? AND quarter = ?`)
    .all(year, quarter).map(r => r.account_id));
  const accounts = db.prepare(`
    SELECT a.id, a.name, a.type, a.city, a.annual_revenue, a.menu_text, d.name AS distributor_name
    FROM accounts a LEFT JOIN distributors d ON d.id = a.distributor_id
    WHERE a.menu_text IS NOT NULL AND TRIM(a.menu_text) != ''
  `).all();

  const out = [];
  for (const a of accounts) {
    if (skipped.has(a.id)) continue;
    const division_id = defaultDivision(db, a);
    if (divisionId && division_id !== divisionId) continue;
    const onIt = planned.filter(p => p.operator_name.toLowerCase() === a.name.toLowerCase()).map(p => p.client_name);
    const { ideas } = callIdeas(db, { operatorName: a.name, menu: a.menu_text, showingNames: onIt, limit: 50, perManufacturer: 2 });
    const top = ideas.filter(i => TOP_TIERS.has(String(i.tier)));
    if (top.length < minClients) continue;
    const clients = top.slice(0, 4).map(i => {
      const products = i.products.map(p => ({ ...p, est_cases: estimate.line(p, a) }));
      return {
        manufacturer_id: i.manufacturer_id, name: i.manufacturer, tier: i.tier, why: i.why,
        products, est_cases: products.reduce((s, p) => s + p.est_cases, 0),
      };
    });
    out.push({
      account_id: a.id, operator_name: a.name, type: a.type, city: a.city, distributor_name: a.distributor_name,
      division_id, already_planned: [...new Set(onIt)], clients,
      est_cases: clients.reduce((s, c) => s + c.est_cases, 0),
    });
  }
  return out
    .sort((x, y) => y.clients.length - x.clients.length || y.est_cases - x.est_cases)
    .slice(0, limit);
}

module.exports = { coverage, suggestions, topClients, defaultDivision };
