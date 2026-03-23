const express = require('express');
const router = express.Router();
const db = require('../db');

// ── helpers ─────────────────────────────────────────────────────────────────

function attachProducts(initiatives) {
  const getProducts = db.prepare(`
    SELECT * FROM distributor_initiative_products
    WHERE initiative_id = ?
    ORDER BY id
  `);
  initiatives.forEach(i => {
    i.products = getProducts.all(i.id);
  });
}

// ── GET /api/distributor-initiatives ────────────────────────────────────────
router.get('/', (req, res) => {
  const { manufacturer_id, user_id, year, quarter, distributor_id } = req.query;
  let q = `
    SELECT di.*, u.name as rep_name, cu.name as created_by_name,
           m.name as manufacturer_name, d.name as dist_lookup_name
    FROM distributor_initiatives di
    LEFT JOIN users u ON u.id = di.user_id
    LEFT JOIN users cu ON cu.id = di.created_by
    LEFT JOIN manufacturers m ON m.id = di.manufacturer_id
    LEFT JOIN distributors d ON d.id = di.distributor_id
    WHERE 1=1
  `;
  const params = [];
  if (manufacturer_id) { q += ` AND di.manufacturer_id = ?`; params.push(parseInt(manufacturer_id)); }
  if (user_id)         { q += ` AND di.user_id = ?`;          params.push(parseInt(user_id)); }
  if (year)            { q += ` AND di.year = ?`;              params.push(parseInt(year)); }
  if (quarter)         { q += ` AND di.quarter = ?`;           params.push(parseInt(quarter)); }
  if (distributor_id)  { q += ` AND di.distributor_id = ?`;   params.push(parseInt(distributor_id)); }
  q += ` ORDER BY di.due_date ASC, di.created_at DESC`;

  const initiatives = db.prepare(q).all(...params);
  attachProducts(initiatives);
  res.json(initiatives);
});

// ── POST /api/distributor-initiatives ───────────────────────────────────────
router.post('/', (req, res) => {
  const { user_id, manufacturer_id, distributor_id, distributor_name,
          contact_name, contact_title, year, quarter, due_date, notes,
          created_by, products } = req.body;

  if (!user_id || !manufacturer_id || !year || !quarter || !distributor_name) {
    return res.status(400).json({ error: 'user_id, manufacturer_id, year, quarter, distributor_name are required' });
  }

  const mfr = db.prepare('SELECT name FROM manufacturers WHERE id = ?').get(manufacturer_id);
  if (!mfr) return res.status(400).json({ error: 'Invalid manufacturer' });

  const result = db.prepare(`
    INSERT INTO distributor_initiatives
      (user_id, manufacturer_id, distributor_id, distributor_name, contact_name, contact_title,
       year, quarter, due_date, notes, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    user_id, manufacturer_id,
    distributor_id ? parseInt(distributor_id) : null,
    distributor_name.trim(),
    contact_name || null, contact_title || null,
    parseInt(year), parseInt(quarter),
    due_date || null, notes || null, created_by || null
  );
  const initiativeId = result.lastInsertRowid;

  const insertProduct = db.prepare(`
    INSERT INTO distributor_initiative_products (initiative_id, product_name, target_volume, stage)
    VALUES (?, ?, ?, ?)
  `);
  (products || []).forEach(p => {
    if (!p.product_name) return;
    insertProduct.run(initiativeId, p.product_name.trim(), parseInt(p.target_volume) || null, p.stage || 'planning');
  });

  const initiative = db.prepare(`
    SELECT di.*, u.name as rep_name, m.name as manufacturer_name
    FROM distributor_initiatives di
    LEFT JOIN users u ON u.id = di.user_id
    LEFT JOIN manufacturers m ON m.id = di.manufacturer_id
    WHERE di.id = ?
  `).get(initiativeId);
  attachProducts([initiative]);

  res.status(201).json(initiative);
});

// ── PATCH /api/distributor-initiatives/:id ───────────────────────────────────
router.patch('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM distributor_initiatives WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Initiative not found' });

  const { distributor_name, contact_name, contact_title, due_date, notes, user_id } = req.body;

  db.prepare(`
    UPDATE distributor_initiatives SET
      distributor_name = ?,
      contact_name     = ?,
      contact_title    = ?,
      due_date         = ?,
      notes            = ?,
      user_id          = ?,
      updated_at       = datetime('now')
    WHERE id = ?
  `).run(
    distributor_name !== undefined ? distributor_name.trim() : existing.distributor_name,
    contact_name     !== undefined ? contact_name            : existing.contact_name,
    contact_title    !== undefined ? contact_title           : existing.contact_title,
    due_date         !== undefined ? due_date                : existing.due_date,
    notes            !== undefined ? notes                   : existing.notes,
    user_id          !== undefined ? parseInt(user_id)       : existing.user_id,
    req.params.id
  );

  res.json({ success: true });
});

// ── DELETE /api/distributor-initiatives/:id ──────────────────────────────────
router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT id FROM distributor_initiatives WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Initiative not found' });
  db.prepare('DELETE FROM distributor_initiatives WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ── POST /api/distributor-initiatives/:id/products ───────────────────────────
router.post('/:id/products', (req, res) => {
  const initiative = db.prepare('SELECT id FROM distributor_initiatives WHERE id = ?').get(req.params.id);
  if (!initiative) return res.status(404).json({ error: 'Initiative not found' });

  const { product_name, target_volume, stage } = req.body;
  if (!product_name) return res.status(400).json({ error: 'product_name is required' });

  const result = db.prepare(`
    INSERT INTO distributor_initiative_products (initiative_id, product_name, target_volume, stage)
    VALUES (?, ?, ?, ?)
  `).run(req.params.id, product_name.trim(), parseInt(target_volume) || null, stage || 'planning');

  res.status(201).json({ id: result.lastInsertRowid, initiative_id: parseInt(req.params.id), product_name: product_name.trim(), target_volume: parseInt(target_volume) || null, stage: stage || 'planning' });
});

// ── PATCH /api/distributor-initiatives/products/:productId ───────────────────
router.patch('/products/:productId', (req, res) => {
  const existing = db.prepare('SELECT * FROM distributor_initiative_products WHERE id = ?').get(req.params.productId);
  if (!existing) return res.status(404).json({ error: 'Product not found' });

  const { product_name, target_volume, stage, loss_reason } = req.body;
  db.prepare(`
    UPDATE distributor_initiative_products SET
      product_name  = ?,
      target_volume = ?,
      stage         = ?,
      loss_reason   = ?
    WHERE id = ?
  `).run(
    product_name  !== undefined ? product_name.trim()        : existing.product_name,
    target_volume !== undefined ? (parseInt(target_volume) || null) : existing.target_volume,
    stage         !== undefined ? stage                      : existing.stage,
    loss_reason   !== undefined ? loss_reason                : existing.loss_reason,
    req.params.productId
  );

  res.json({ success: true });
});

// ── DELETE /api/distributor-initiatives/products/:productId ──────────────────
router.delete('/products/:productId', (req, res) => {
  const existing = db.prepare('SELECT id FROM distributor_initiative_products WHERE id = ?').get(req.params.productId);
  if (!existing) return res.status(404).json({ error: 'Product not found' });
  db.prepare('DELETE FROM distributor_initiative_products WHERE id = ?').run(req.params.productId);
  res.json({ success: true });
});

module.exports = router;
