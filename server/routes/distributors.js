const express = require('express');
const router = express.Router();
const db = require('../db');

// GET all distributors
router.get('/', (req, res) => {
  const { search, active } = req.query;
  let query = `
    SELECT d.*,
      COUNT(DISTINCT a.id) as account_count,
      COUNT(DISTINCT ts.id) as trade_show_count
    FROM distributors d
    LEFT JOIN accounts a ON a.distributor_id = d.id
    LEFT JOIN trade_shows ts ON ts.distributor_id = d.id
    WHERE 1=1
  `;
  const params = [];

  if (search) {
    query += ` AND (d.name LIKE ? OR d.territory LIKE ? OR d.contact_name LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (active !== undefined) {
    query += ` AND d.active = ?`;
    params.push(active === 'true' ? 1 : 0);
  }

  query += ` GROUP BY d.id ORDER BY d.name`;
  res.json(db.prepare(query).all(...params));
});

// GET single distributor
router.get('/:id', (req, res) => {
  const dist = db.prepare('SELECT * FROM distributors WHERE id = ?').get(req.params.id);
  if (!dist) return res.status(404).json({ error: 'Distributor not found' });

  const accounts = db.prepare(`
    SELECT id, name, type, city, state, status FROM accounts WHERE distributor_id = ? ORDER BY name
  `).all(req.params.id);

  const tradeShows = db.prepare(`
    SELECT ts.*, COUNT(tsa.id) as attendee_count
    FROM trade_shows ts
    LEFT JOIN trade_show_attendees tsa ON tsa.trade_show_id = ts.id
    WHERE ts.distributor_id = ?
    GROUP BY ts.id
    ORDER BY ts.show_date DESC
  `).all(req.params.id);

  res.json({ ...dist, accounts, tradeShows });
});

// POST create distributor
router.post('/', (req, res) => {
  const { name, territory, contact_name, contact_email, contact_phone, address, city, state, zip, notes, active } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });

  const result = db.prepare(`
    INSERT INTO distributors (name, territory, contact_name, contact_email, contact_phone, address, city, state, zip, notes, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name, territory || null, contact_name || null, contact_email || null, contact_phone || null,
         address || null, city || null, state || null, zip || null, notes || null, active !== false ? 1 : 0);

  res.status(201).json(db.prepare('SELECT * FROM distributors WHERE id = ?').get(result.lastInsertRowid));
});

// PUT update distributor
router.put('/:id', (req, res) => {
  const dist = db.prepare('SELECT * FROM distributors WHERE id = ?').get(req.params.id);
  if (!dist) return res.status(404).json({ error: 'Distributor not found' });

  const { name, territory, contact_name, contact_email, contact_phone, address, city, state, zip, notes, active } = req.body;

  db.prepare(`
    UPDATE distributors SET
      name = ?, territory = ?, contact_name = ?, contact_email = ?, contact_phone = ?,
      address = ?, city = ?, state = ?, zip = ?, notes = ?, active = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name || dist.name,
    territory !== undefined ? territory : dist.territory,
    contact_name !== undefined ? contact_name : dist.contact_name,
    contact_email !== undefined ? contact_email : dist.contact_email,
    contact_phone !== undefined ? contact_phone : dist.contact_phone,
    address !== undefined ? address : dist.address,
    city !== undefined ? city : dist.city,
    state !== undefined ? state : dist.state,
    zip !== undefined ? zip : dist.zip,
    notes !== undefined ? notes : dist.notes,
    active !== undefined ? (active ? 1 : 0) : dist.active,
    req.params.id
  );

  res.json(db.prepare('SELECT * FROM distributors WHERE id = ?').get(req.params.id));
});

// DELETE distributor
router.delete('/:id', (req, res) => {
  const dist = db.prepare('SELECT * FROM distributors WHERE id = ?').get(req.params.id);
  if (!dist) return res.status(404).json({ error: 'Distributor not found' });
  db.prepare('DELETE FROM distributors WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
