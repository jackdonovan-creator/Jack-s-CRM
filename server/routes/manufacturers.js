const express = require('express');
const router = express.Router();
const db = require('../db');

// GET all manufacturers
router.get('/', (req, res) => {
  const { search, active } = req.query;
  let query = `
    SELECT m.*,
      COUNT(DISTINCT p.id) as product_count
    FROM manufacturers m
    LEFT JOIN products p ON p.manufacturer_id = m.id AND p.active = 1
    WHERE 1=1
  `;
  const params = [];

  if (search) {
    query += ` AND (m.name LIKE ? OR m.contact_name LIKE ? OR m.contact_email LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (active !== undefined) {
    query += ` AND m.active = ?`;
    params.push(active === 'true' ? 1 : 0);
  }

  query += ` GROUP BY m.id ORDER BY m.name`;

  res.json(db.prepare(query).all(...params));
});

// GET single manufacturer with products and activity summary
router.get('/:id', (req, res) => {
  const mfr = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(req.params.id);
  if (!mfr) return res.status(404).json({ error: 'Manufacturer not found' });

  const products = db.prepare(`
    SELECT * FROM products WHERE manufacturer_id = ? ORDER BY category, name
  `).all(req.params.id);

  const activitySummary = db.prepare(`
    SELECT COUNT(*) as total_presentations
    FROM activity_products ap
    JOIN products p ON p.id = ap.product_id
    WHERE p.manufacturer_id = ?
  `).get(req.params.id);

  const campaignCount = db.prepare(`
    SELECT COUNT(*) as total FROM campaigns WHERE manufacturer_id = ?
  `).get(req.params.id);

  res.json({ ...mfr, products, activitySummary, campaignCount: campaignCount.total });
});

// POST create manufacturer
router.post('/', (req, res) => {
  const { name, contact_name, contact_email, contact_phone, website, notes, active } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });

  const result = db.prepare(`
    INSERT INTO manufacturers (name, contact_name, contact_email, contact_phone, website, notes, active)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(name, contact_name || null, contact_email || null, contact_phone || null,
         website || null, notes || null, active !== false ? 1 : 0);

  res.status(201).json(db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(result.lastInsertRowid));
});

// PUT update manufacturer
router.put('/:id', (req, res) => {
  const mfr = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(req.params.id);
  if (!mfr) return res.status(404).json({ error: 'Manufacturer not found' });

  const { name, contact_name, contact_email, contact_phone, website, notes, active } = req.body;

  db.prepare(`
    UPDATE manufacturers SET
      name = ?, contact_name = ?, contact_email = ?, contact_phone = ?,
      website = ?, notes = ?, active = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name || mfr.name,
    contact_name !== undefined ? contact_name : mfr.contact_name,
    contact_email !== undefined ? contact_email : mfr.contact_email,
    contact_phone !== undefined ? contact_phone : mfr.contact_phone,
    website !== undefined ? website : mfr.website,
    notes !== undefined ? notes : mfr.notes,
    active !== undefined ? (active ? 1 : 0) : mfr.active,
    req.params.id
  );

  res.json(db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(req.params.id));
});

// DELETE manufacturer
router.delete('/:id', (req, res) => {
  const mfr = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(req.params.id);
  if (!mfr) return res.status(404).json({ error: 'Manufacturer not found' });
  db.prepare('DELETE FROM manufacturers WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
