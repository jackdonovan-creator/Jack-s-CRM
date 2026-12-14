const express = require('express');
const router = express.Router();
const db = require('../db');

// GET all trade shows
router.get('/', (req, res) => {
  const { distributor_id } = req.query;
  let query = `
    SELECT ts.*,
      d.name as distributor_name,
      COUNT(DISTINCT tsa.id) as attendee_count,
      COUNT(DISTINCT tsp.id) as product_count
    FROM trade_shows ts
    LEFT JOIN distributors d ON d.id = ts.distributor_id
    LEFT JOIN trade_show_attendees tsa ON tsa.trade_show_id = ts.id
    LEFT JOIN trade_show_products tsp ON tsp.trade_show_id = ts.id
    WHERE 1=1
  `;
  const params = [];

  if (distributor_id) { query += ` AND ts.distributor_id = ?`; params.push(distributor_id); }

  query += ` GROUP BY ts.id ORDER BY ts.show_date DESC`;
  res.json(db.prepare(query).all(...params));
});

// GET single trade show with full details
router.get('/:id', (req, res) => {
  const show = db.prepare(`
    SELECT ts.*, d.name as distributor_name
    FROM trade_shows ts
    LEFT JOIN distributors d ON d.id = ts.distributor_id
    WHERE ts.id = ?
  `).get(req.params.id);
  if (!show) return res.status(404).json({ error: 'Trade show not found' });

  const attendees = db.prepare(`
    SELECT tsa.*, a.name as account_name, a.type as account_type,
      c.first_name || ' ' || c.last_name as contact_name, c.title as contact_title
    FROM trade_show_attendees tsa
    LEFT JOIN accounts a ON a.id = tsa.account_id
    LEFT JOIN contacts c ON c.id = tsa.contact_id
    WHERE tsa.trade_show_id = ?
    ORDER BY a.name
  `).all(req.params.id);

  const products = db.prepare(`
    SELECT tsp.*, p.name as product_name, p.category, p.sku,
      m.name as manufacturer_name
    FROM trade_show_products tsp
    LEFT JOIN products p ON p.id = tsp.product_id
    LEFT JOIN manufacturers m ON m.id = COALESCE(tsp.manufacturer_id, p.manufacturer_id)
    WHERE tsp.trade_show_id = ?
    ORDER BY m.name, p.name
  `).all(req.params.id);

  res.json({ ...show, attendees, products });
});

// POST create trade show
router.post('/', (req, res) => {
  const { name, distributor_id, location, show_date, description, notes } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });

  const result = db.prepare(`
    INSERT INTO trade_shows (name, distributor_id, location, show_date, description, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(name, distributor_id || null, location || null, show_date || null,
         description || null, notes || null);

  res.status(201).json(db.prepare(`
    SELECT ts.*, d.name as distributor_name FROM trade_shows ts
    LEFT JOIN distributors d ON d.id = ts.distributor_id WHERE ts.id = ?
  `).get(result.lastInsertRowid));
});

// PUT update trade show
router.put('/:id', (req, res) => {
  const show = db.prepare('SELECT * FROM trade_shows WHERE id = ?').get(req.params.id);
  if (!show) return res.status(404).json({ error: 'Trade show not found' });

  const { name, distributor_id, location, show_date, description, notes } = req.body;

  db.prepare(`
    UPDATE trade_shows SET
      name = ?, distributor_id = ?, location = ?, show_date = ?,
      description = ?, notes = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name || show.name,
    distributor_id !== undefined ? distributor_id : show.distributor_id,
    location !== undefined ? location : show.location,
    show_date !== undefined ? show_date : show.show_date,
    description !== undefined ? description : show.description,
    notes !== undefined ? notes : show.notes,
    req.params.id
  );

  res.json(db.prepare('SELECT * FROM trade_shows WHERE id = ?').get(req.params.id));
});

// DELETE trade show
router.delete('/:id', (req, res) => {
  const show = db.prepare('SELECT * FROM trade_shows WHERE id = ?').get(req.params.id);
  if (!show) return res.status(404).json({ error: 'Trade show not found' });
  db.prepare('DELETE FROM trade_shows WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// POST add attendee
router.post('/:id/attendees', (req, res) => {
  const show = db.prepare('SELECT * FROM trade_shows WHERE id = ?').get(req.params.id);
  if (!show) return res.status(404).json({ error: 'Trade show not found' });

  const { account_id, contact_id, notes, interest } = req.body;
  if (!account_id) return res.status(400).json({ error: 'account_id is required' });

  const result = db.prepare(`
    INSERT INTO trade_show_attendees (trade_show_id, account_id, contact_id, notes, interest)
    VALUES (?, ?, ?, ?, ?)
  `).run(req.params.id, account_id, contact_id || null, notes || null, interest || null);

  res.status(201).json(db.prepare(`
    SELECT tsa.*, a.name as account_name, c.first_name || ' ' || c.last_name as contact_name
    FROM trade_show_attendees tsa
    LEFT JOIN accounts a ON a.id = tsa.account_id
    LEFT JOIN contacts c ON c.id = tsa.contact_id
    WHERE tsa.id = ?
  `).get(result.lastInsertRowid));
});

// PUT attendee follow-up: { followed_up: true|false, interest? }
// Unfollowed attendees feed Generate Leads.
router.put('/:id/attendees/:attendeeId', (req, res) => {
  const row = db.prepare('SELECT * FROM trade_show_attendees WHERE id = ? AND trade_show_id = ?')
    .get(req.params.attendeeId, req.params.id);
  if (!row) return res.status(404).json({ error: 'Attendee not found' });
  const { followed_up, interest } = req.body || {};
  const followedUpAt = followed_up === undefined ? row.followed_up_at
    : followed_up ? (row.followed_up_at || new Date().toISOString().slice(0, 10)) : null;
  db.prepare('UPDATE trade_show_attendees SET followed_up_at = ?, interest = ? WHERE id = ?')
    .run(followedUpAt, interest === undefined ? row.interest : (interest || null), row.id);
  res.json(db.prepare('SELECT * FROM trade_show_attendees WHERE id = ?').get(row.id));
});

// DELETE attendee
router.delete('/:id/attendees/:attendeeId', (req, res) => {
  db.prepare('DELETE FROM trade_show_attendees WHERE id = ? AND trade_show_id = ?')
    .run(req.params.attendeeId, req.params.id);
  res.json({ success: true });
});

// POST add product/manufacturer to trade show
router.post('/:id/products', (req, res) => {
  const show = db.prepare('SELECT * FROM trade_shows WHERE id = ?').get(req.params.id);
  if (!show) return res.status(404).json({ error: 'Trade show not found' });

  const { product_id, manufacturer_id, notes } = req.body;

  const result = db.prepare(`
    INSERT INTO trade_show_products (trade_show_id, product_id, manufacturer_id, notes)
    VALUES (?, ?, ?, ?)
  `).run(req.params.id, product_id || null, manufacturer_id || null, notes || null);

  res.status(201).json(db.prepare(`
    SELECT tsp.*, p.name as product_name, m.name as manufacturer_name
    FROM trade_show_products tsp
    LEFT JOIN products p ON p.id = tsp.product_id
    LEFT JOIN manufacturers m ON m.id = COALESCE(tsp.manufacturer_id, p.manufacturer_id)
    WHERE tsp.id = ?
  `).get(result.lastInsertRowid));
});

// DELETE product from trade show
router.delete('/:id/products/:productId', (req, res) => {
  db.prepare('DELETE FROM trade_show_products WHERE id = ? AND trade_show_id = ?')
    .run(req.params.productId, req.params.id);
  res.json({ success: true });
});

module.exports = router;
