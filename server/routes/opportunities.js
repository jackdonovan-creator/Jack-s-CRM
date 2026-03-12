const express = require('express');
const router = express.Router();
const db = require('../db');

const STAGE_PROBABILITY = {
  prospecting: 10,
  discovery: 20,
  proposal: 50,
  negotiation: 75,
  closed_won: 100,
  closed_lost: 0,
};

// GET all opportunities
router.get('/', (req, res) => {
  const { stage, account_id } = req.query;
  let query = `
    SELECT o.*,
      a.name as account_name,
      c.first_name || ' ' || c.last_name as contact_name
    FROM opportunities o
    LEFT JOIN accounts a ON a.id = o.account_id
    LEFT JOIN contacts c ON c.id = o.contact_id
    WHERE 1=1
  `;
  const params = [];

  if (stage) {
    query += ` AND o.stage = ?`;
    params.push(stage);
  }
  if (account_id) {
    query += ` AND o.account_id = ?`;
    params.push(account_id);
  }

  query += ` ORDER BY o.expected_close_date ASC, o.value DESC`;

  const opportunities = db.prepare(query).all(...params);
  res.json(opportunities);
});

// GET pipeline summary
router.get('/pipeline', (req, res) => {
  const stages = db.prepare(`
    SELECT
      stage,
      COUNT(*) as count,
      COALESCE(SUM(value), 0) as total_value,
      COALESCE(AVG(value), 0) as avg_value
    FROM opportunities
    GROUP BY stage
    ORDER BY CASE stage
      WHEN 'prospecting' THEN 1
      WHEN 'discovery' THEN 2
      WHEN 'proposal' THEN 3
      WHEN 'negotiation' THEN 4
      WHEN 'closed_won' THEN 5
      WHEN 'closed_lost' THEN 6
    END
  `).all();

  const weighted = db.prepare(`
    SELECT COALESCE(SUM(value * probability / 100.0), 0) as weighted_pipeline
    FROM opportunities
    WHERE stage NOT IN ('closed_won', 'closed_lost')
  `).get();

  res.json({ stages, weighted_pipeline: weighted.weighted_pipeline });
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
    SELECT op.*, p.name as product_name, p.category, p.unit
    FROM opportunity_products op
    JOIN products p ON p.id = op.product_id
    WHERE op.opportunity_id = ?
  `).all(req.params.id);

  opp.activities = db.prepare(`
    SELECT a.*, c.first_name || ' ' || c.last_name as contact_name
    FROM activities a
    LEFT JOIN contacts c ON c.id = a.contact_id
    WHERE a.opportunity_id = ?
    ORDER BY a.activity_date DESC
  `).all(req.params.id);

  res.json(opp);
});

// POST create opportunity
router.post('/', (req, res) => {
  const { account_id, contact_id, title, stage, value, probability, expected_close_date, notes } = req.body;
  if (!account_id || !title) return res.status(400).json({ error: 'Account and title are required' });

  const stageStr = stage || 'prospecting';
  const prob = probability !== undefined ? probability : (STAGE_PROBABILITY[stageStr] || 10);

  const result = db.prepare(`
    INSERT INTO opportunities (account_id, contact_id, title, stage, value, probability, expected_close_date, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(account_id, contact_id || null, title, stageStr, value || null, prob, expected_close_date || null, notes);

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

  const { account_id, contact_id, title, stage, value, probability, expected_close_date, notes } = req.body;
  const newStage = stage || opp.stage;
  const prob = probability !== undefined ? probability : (STAGE_PROBABILITY[newStage] || opp.probability);

  db.prepare(`
    UPDATE opportunities SET
      account_id = ?, contact_id = ?, title = ?, stage = ?, value = ?,
      probability = ?, expected_close_date = ?, notes = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    account_id || opp.account_id,
    contact_id !== undefined ? contact_id : opp.contact_id,
    title || opp.title,
    newStage, value !== undefined ? value : opp.value,
    prob,
    expected_close_date !== undefined ? expected_close_date : opp.expected_close_date,
    notes !== undefined ? notes : opp.notes,
    req.params.id
  );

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
  const { product_id, quantity, unit_price } = req.body;
  if (!product_id || !unit_price) return res.status(400).json({ error: 'Product and unit price are required' });

  db.prepare(`
    INSERT INTO opportunity_products (opportunity_id, product_id, quantity, unit_price)
    VALUES (?, ?, ?, ?)
  `).run(req.params.id, product_id, quantity || 1, unit_price);

  res.json({ success: true });
});

// DELETE product from opportunity
router.delete('/:id/products/:productId', (req, res) => {
  db.prepare('DELETE FROM opportunity_products WHERE opportunity_id = ? AND id = ?').run(req.params.id, req.params.productId);
  res.json({ success: true });
});

module.exports = router;
