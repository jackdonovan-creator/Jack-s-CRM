const express = require('express');
const router = express.Router();
const { callIdeas } = require('../lib/callIdeas');
const { makeEstimator } = require('../lib/caseEstimate');
const db = require('../db');

const VALID_STAGES = ['planning', 'in_process', 'won', 'lost'];
const VALID_YEARS = ['2024', '2025', '2026', '2027'];
const Q_MONTHS = { 1: ['01','03'], 2: ['04','06'], 3: ['07','09'], 4: ['10','12'] };

// "Annual cases" on a deal is the sum of its SKU lines' annual volumes.
// A deal with no SKU lines keeps the total typed on the deal itself.
// Keeping this in sync is what makes the Pipeline and the dashboards agree.
function syncAnnualCases(oppId) {
  const row = db.prepare('SELECT COUNT(*) as n, COALESCE(SUM(quantity),0) as total FROM opportunity_products WHERE opportunity_id = ?').get(oppId);
  if (row.n > 0) {
    db.prepare(`UPDATE opportunities SET annual_cases = ?, updated_at = datetime('now') WHERE id = ?`).run(row.total, oppId);
    return row.total;
  }
  return null;
}

// GET all opportunities
router.get('/', (req, res) => {
  const { stage, account_id, year, quarter } = req.query;
  let query = `
    SELECT o.*,
      a.name as account_name,
      d.name as distributor_name,
      c.first_name || ' ' || c.last_name as contact_name,
      di.distributor_name as initiative_distributor_name,
      di.year as initiative_year,
      di.quarter as initiative_quarter,
      (
        SELECT GROUP_CONCAT(c2.client_name, '||')
        FROM (
          SELECT client_name FROM opportunity_clients
          WHERE opportunity_id = o.id
          ORDER BY sort_order, id LIMIT 3
        ) c2
      ) as client_names,
      (
        SELECT COUNT(*) FROM operator_call_target_clients octc
        WHERE octc.account_id = o.account_id
      ) as has_initiative,
      (SELECT COUNT(*) FROM opportunity_products opx WHERE opx.opportunity_id = o.id) as sku_count
    FROM opportunities o
    LEFT JOIN accounts a ON a.id = o.account_id
    LEFT JOIN distributors d ON d.id = a.distributor_id
    LEFT JOIN contacts c ON c.id = o.contact_id
    LEFT JOIN distributor_initiatives di ON di.id = o.initiative_id
    WHERE 1=1
  `;
  const params = [];

  if (stage && VALID_STAGES.includes(stage)) {
    query += ` AND o.stage = ?`;
    params.push(stage);
  }
  if (account_id) {
    query += ` AND o.account_id = ?`;
    params.push(account_id);
  }
  if (year && VALID_YEARS.includes(year)) {
    // Planning stage items always show regardless of date; other stages filter by year
    query += ` AND (o.stage = 'planning' OR strftime('%Y', o.expected_close_date) = ?)`;
    params.push(year);
  }
  const qInt = parseInt(quarter);
  if ([1,2,3,4].includes(qInt) && Q_MONTHS[qInt]) {
    query += ` AND (o.stage = 'planning' OR strftime('%m', o.expected_close_date) BETWEEN ? AND ?)`;
    params.push(Q_MONTHS[qInt][0], Q_MONTHS[qInt][1]);
  }

  query += ` ORDER BY o.created_at DESC, o.annual_cases DESC`;

  const opportunities = db.prepare(query).all(...params);
  res.json(opportunities);
});

// GET pipeline summary
router.get('/pipeline', (req, res) => {
  const { year, quarter } = req.query;
  const VALID_YEARS_LOCAL = ['2024', '2025', '2026', '2027'];

  let dateFrag = '';
  const params = [];
  if (year && VALID_YEARS_LOCAL.includes(year)) {
    dateFrag += ` AND strftime('%Y', expected_close_date) = ?`;
    params.push(year);
    const qInt = parseInt(quarter);
    if ([1,2,3,4].includes(qInt) && Q_MONTHS[qInt]) {
      dateFrag += ` AND strftime('%m', expected_close_date) BETWEEN ? AND ?`;
      params.push(Q_MONTHS[qInt][0], Q_MONTHS[qInt][1]);
    }
  }

  const stages = db.prepare(`
    SELECT
      stage,
      COUNT(*) as count,
      COALESCE(SUM(annual_cases), 0) as total_annual_cases,
      COALESCE(AVG(annual_cases), 0) as avg_annual_cases
    FROM opportunities
    WHERE 1=1 ${dateFrag}
    GROUP BY stage
    ORDER BY CASE stage
      WHEN 'planning'   THEN 1
      WHEN 'in_process' THEN 2
      WHEN 'won'        THEN 3
      WHEN 'lost'       THEN 4
    END
  `).all(...params);

  res.json({ stages });
});

// GET single opportunity
router.get('/:id', (req, res) => {
  const opp = db.prepare(`
    SELECT o.*,
      a.name as account_name,
      c.first_name || ' ' || c.last_name as contact_name
    FROM opportunities o
    LEFT JOIN accounts a ON a.id = o.account_id
    LEFT JOIN contacts c ON c.id = o.contact_id
    WHERE o.id = ?
  `).get(req.params.id);

  if (!opp) return res.status(404).json({ error: 'Opportunity not found' });

  opp.products = db.prepare(`
    SELECT op.*, p.name as product_name, p.sku, p.category, p.unit, p.pack_size,
      p.manufacturer_id, m.name as manufacturer_name
    FROM opportunity_products op
    JOIN products p ON p.id = op.product_id
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE op.opportunity_id = ?
    ORDER BY m.name, p.name
  `).all(req.params.id);

  // Attach clients from the associated operator call target (so edit modal can show products-by-client)
  const targetLink = db.prepare(
    `SELECT target_id FROM operator_call_target_clients WHERE opportunity_id = ? LIMIT 1`
  ).get(req.params.id);
  opp.clients = targetLink
    ? db.prepare(`
        SELECT id, client_name, client_order
        FROM operator_call_target_clients
        WHERE target_id = ?
        ORDER BY client_order
      `).all(targetLink.target_id)
    : [];

  opp.activities = db.prepare(`
    SELECT a.*, c.first_name || ' ' || c.last_name as contact_name
    FROM activities a
    LEFT JOIN contacts c ON c.id = a.contact_id
    WHERE a.opportunity_id = ?
    ORDER BY a.activity_date DESC
  `).all(req.params.id);

  // Fetch direct opportunity clients
  opp.opportunity_clients = db.prepare(`
    SELECT id, client_name, sort_order
    FROM opportunity_clients
    WHERE opportunity_id = ?
    ORDER BY sort_order, id
  `).all(req.params.id);

  res.json(opp);
});

// GET /api/opportunities/:id/recommendations — products worth adding to this deal:
// they match a dish on the operator's menu and have never been shown there.
router.get('/:id/recommendations', (req, res) => {
  const opp = db.prepare(`
    SELECT o.id, a.name AS account_name, a.menu_text, a.annual_revenue
    FROM opportunities o JOIN accounts a ON a.id = o.account_id WHERE o.id = ?
  `).get(req.params.id);
  if (!opp) return res.status(404).json({ error: 'Opportunity not found' });
  const onDeal = db.prepare('SELECT product_id FROM opportunity_products WHERE opportunity_id = ?').all(opp.id).map(r => r.product_id);
  const { ideas, reason } = callIdeas(db, {
    operatorName: opp.account_name, menu: opp.menu_text, excludeProductIds: onDeal, limit: 4, perManufacturer: 3,
  });
  const est = makeEstimator(db);
  for (const i of ideas) for (const p of i.products) p.est_cases = est.line({ product_id: p.product_id }, opp);
  res.json({ ideas, reason, has_menu: !!opp.menu_text });
});

// POST create opportunity
router.post('/', (req, res) => {
  const { account_id, contact_id, title, stage, annual_cases, expected_close_date, notes } = req.body;
  if (!account_id || !title) return res.status(400).json({ error: 'Account and title are required' });

  const stageStr = VALID_STAGES.includes(stage) ? stage : 'planning';

  const result = db.prepare(`
    INSERT INTO opportunities (account_id, contact_id, title, stage, annual_cases, expected_close_date, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(account_id, contact_id || null, title, stageStr, annual_cases || null, expected_close_date || null, notes);

  const opp = db.prepare(`
    SELECT o.*, a.name as account_name FROM opportunities o
    LEFT JOIN accounts a ON a.id = o.account_id WHERE o.id = ?
  `).get(result.lastInsertRowid);

  res.status(201).json(opp);
});

// PUT update opportunity
router.put('/:id', (req, res) => {
  const opp = db.prepare('SELECT * FROM opportunities WHERE id = ?').get(req.params.id);
  if (!opp) return res.status(404).json({ error: 'Opportunity not found' });

  const { account_id, contact_id, title, stage, annual_cases, expected_close_date, notes, initiative_id } = req.body;
  const newStage = VALID_STAGES.includes(stage) ? stage : opp.stage;
  const newInitiativeId = initiative_id !== undefined
    ? (initiative_id === null || initiative_id === '' ? null : parseInt(initiative_id))
    : opp.initiative_id;

  db.prepare(`
    UPDATE opportunities SET
      account_id = ?, contact_id = ?, title = ?, stage = ?, annual_cases = ?,
      expected_close_date = ?, notes = ?, initiative_id = ?,
      loss_reason = CASE WHEN ? = 'lost' THEN loss_reason END, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    account_id || opp.account_id,
    contact_id !== undefined ? contact_id : opp.contact_id,
    title || opp.title,
    newStage,
    annual_cases !== undefined ? annual_cases : opp.annual_cases,
    expected_close_date !== undefined ? expected_close_date : opp.expected_close_date,
    notes !== undefined ? notes : opp.notes,
    newInitiativeId,
    newStage,
    req.params.id
  );
  // Deals with SKU lines always carry the SKU total, whatever was typed.
  syncAnnualCases(req.params.id);

  const updated = db.prepare(`
    SELECT o.*, a.name as account_name FROM opportunities o
    LEFT JOIN accounts a ON a.id = o.account_id WHERE o.id = ?
  `).get(req.params.id);
  res.json(updated);
});

// DELETE opportunity
router.delete('/:id', (req, res) => {
  const opp = db.prepare('SELECT * FROM opportunities WHERE id = ?').get(req.params.id);
  if (!opp) return res.status(404).json({ error: 'Opportunity not found' });
  db.prepare('DELETE FROM opportunities WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// POST add product to opportunity
router.post('/:id/products', (req, res) => {
  const { product_id, quantity, unit_price, stage } = req.body;
  if (!product_id) return res.status(400).json({ error: 'Product is required' });
  const VALID_STAGES = ['planning', 'in_process', 'won', 'lost'];
  const stageVal = VALID_STAGES.includes(stage) ? stage : 'planning';
  db.prepare(`
    INSERT INTO opportunity_products (opportunity_id, product_id, quantity, unit_price, stage)
    VALUES (?, ?, ?, ?, ?)
  `).run(req.params.id, product_id, quantity || 0, unit_price || 0, stageVal);
  const annual_cases = syncAnnualCases(req.params.id);
  res.json({ success: true, annual_cases });
});

// PUT update product stage + loss_reason — recomputes the parent opportunity stage
router.put('/:id/products/:productId', (req, res) => {
  const { stage, loss_reason, quantity } = req.body;

  // Quantity-only update
  if (quantity !== undefined && stage === undefined) {
    const qty = parseInt(quantity, 10);
    if (isNaN(qty) || qty < 0) return res.status(400).json({ error: 'Invalid quantity' });
    db.prepare('UPDATE opportunity_products SET quantity = ? WHERE opportunity_id = ? AND id = ?')
      .run(qty, req.params.id, req.params.productId);
    const total = syncAnnualCases(req.params.id);
    return res.json({ success: true, annual_cases: total });
  }

  const allowed = ['planning', 'in_process', 'won', 'lost'];
  if (!allowed.includes(stage)) return res.status(400).json({ error: 'Invalid stage' });

  const LOSS_REASONS = ['price', 'quality', 'distribution', 'no_activity', 'inactivity'];
  const resolvedLossReason = stage === 'lost' && LOSS_REASONS.includes(loss_reason) ? loss_reason : null;

  db.prepare('UPDATE opportunity_products SET stage = ?, loss_reason = ? WHERE opportunity_id = ? AND id = ?')
    .run(stage, resolvedLossReason, req.params.id, req.params.productId);

  // Recompute opportunity stage from product stages
  const rows = db.prepare('SELECT stage FROM opportunity_products WHERE opportunity_id = ?').all(req.params.id);
  let derivedStage = 'planning';
  if (rows.some(r => r.stage === 'won'))            derivedStage = 'won';
  else if (rows.some(r => r.stage === 'in_process')) derivedStage = 'in_process';
  else if (rows.length > 0 && rows.every(r => r.stage === 'lost')) derivedStage = 'lost';

  db.prepare(`UPDATE opportunities SET stage = ?, loss_reason = CASE WHEN ? = 'lost' THEN loss_reason END, updated_at = datetime('now') WHERE id = ?`)
    .run(derivedStage, derivedStage, req.params.id);

  res.json({ success: true, derivedStage });
});

// DELETE product from opportunity
router.delete('/:id/products/:productId', (req, res) => {
  db.prepare('DELETE FROM opportunity_products WHERE opportunity_id = ? AND id = ?').run(req.params.id, req.params.productId);
  const annual_cases = syncAnnualCases(req.params.id);
  res.json({ success: true, annual_cases });
});

// GET clients for an opportunity
router.get('/:id/clients', (req, res) => {
  const clients = db.prepare(`
    SELECT id, client_name, sort_order FROM opportunity_clients
    WHERE opportunity_id = ? ORDER BY sort_order, id
  `).all(req.params.id);
  res.json(clients);
});

// POST add client to opportunity
router.post('/:id/clients', (req, res) => {
  const { client_name } = req.body;
  if (!client_name || !client_name.trim()) return res.status(400).json({ error: 'client_name required' });
  const maxOrder = db.prepare('SELECT MAX(sort_order) as m FROM opportunity_clients WHERE opportunity_id = ?').get(req.params.id);
  const sort_order = (maxOrder?.m ?? 0) + 1;
  const result = db.prepare('INSERT INTO opportunity_clients (opportunity_id, client_name, sort_order) VALUES (?, ?, ?)')
    .run(req.params.id, client_name.trim(), sort_order);
  res.status(201).json({ id: result.lastInsertRowid, client_name: client_name.trim(), sort_order });
});

// DELETE client from opportunity
router.delete('/:id/clients/:clientId', (req, res) => {
  db.prepare('DELETE FROM opportunity_clients WHERE opportunity_id = ? AND id = ?').run(req.params.id, req.params.clientId);
  res.json({ success: true });
});

module.exports = router;
