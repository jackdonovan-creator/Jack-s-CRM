const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/sales-logs
router.get('/', (req, res) => {
  const where = [];
  const params = [];
  if (req.query.user_id) { where.push('sl.user_id = ?'); params.push(req.query.user_id); }
  if (req.query.type)    { where.push('sl.type = ?');    params.push(req.query.type); }

  const rows = db.prepare(`
    SELECT sl.*,
      u.name  AS rep_name,
      d.name  AS distributor_ref_name,
      m.name  AS manufacturer_ref_name
    FROM sales_logs sl
    LEFT JOIN users         u ON u.id = sl.user_id
    LEFT JOIN distributors  d ON d.id = sl.distributor_id
    LEFT JOIN manufacturers m ON m.id = sl.manufacturer_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY sl.activity_date DESC, sl.created_at DESC
  `).all(...params);

  res.json(rows);
});

// GET /api/sales-logs/:id
router.get('/:id', (req, res) => {
  const log = db.prepare(`
    SELECT sl.*,
      u.name  AS rep_name,
      d.name  AS distributor_ref_name,
      m.name  AS manufacturer_ref_name
    FROM sales_logs sl
    LEFT JOIN users         u ON u.id = sl.user_id
    LEFT JOIN distributors  d ON d.id = sl.distributor_id
    LEFT JOIN manufacturers m ON m.id = sl.manufacturer_id
    WHERE sl.id = ?
  `).get(req.params.id);

  if (!log) return res.status(404).json({ error: 'Not found' });

  const clients = db.prepare(
    'SELECT * FROM sales_log_clients WHERE sales_log_id = ? ORDER BY client_number'
  ).all(log.id);

  for (const client of clients) {
    client.products = db.prepare(
      'SELECT * FROM sales_log_products WHERE client_id = ? ORDER BY id'
    ).all(client.id);
  }

  log.clients = clients;
  res.json(log);
});

// POST /api/sales-logs
router.post('/', (req, res) => {
  const {
    user_id, type, stage, outcome,
    operator_name, distributor_id, distributor_name,
    manufacturer_id, presented_to, activity_date, notes,
    clients = [],
  } = req.body;

  const save = db.transaction(() => {
    const logId = db.prepare(`
      INSERT INTO sales_logs
        (user_id, type, stage, outcome, operator_name, distributor_id, distributor_name,
         manufacturer_id, presented_to, activity_date, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      user_id || null, type, stage || 'planning', outcome || null,
      operator_name || null, distributor_id || null, distributor_name || null,
      manufacturer_id || null, presented_to || null,
      activity_date || new Date().toISOString().slice(0, 10),
      notes || null,
    ).lastInsertRowid;

    for (const client of clients) {
      if (!client.client_name?.trim()) continue;
      const clientId = db.prepare(`
        INSERT INTO sales_log_clients (sales_log_id, client_number, client_name)
        VALUES (?, ?, ?)
      `).run(logId, client.client_number, client.client_name.trim()).lastInsertRowid;

      for (const p of (client.products || [])) {
        if (!p.product_name?.trim()) continue;
        db.prepare(`
          INSERT INTO sales_log_products (client_id, product_id, product_name, result, weekly_volume, loss_reason)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          clientId,
          p.product_id || null,
          p.product_name.trim(),
          p.result || 'pending',
          p.weekly_volume !== '' && p.weekly_volume != null ? Number(p.weekly_volume) : null,
          p.result === 'no_sale' && p.loss_reason ? p.loss_reason : null,
        );
      }
    }

    return logId;
  });

  const id = save();
  res.status(201).json({ id });
});

// PUT /api/sales-logs/:id
router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const {
    stage, outcome, operator_name, distributor_id, distributor_name,
    manufacturer_id, presented_to, activity_date, notes, clients = [],
  } = req.body;

  const save = db.transaction(() => {
    db.prepare(`
      UPDATE sales_logs
      SET stage = ?, outcome = ?, operator_name = ?, distributor_id = ?, distributor_name = ?,
          manufacturer_id = ?, presented_to = ?, activity_date = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      stage, outcome || null, operator_name || null, distributor_id || null,
      distributor_name || null, manufacturer_id || null, presented_to || null, activity_date, notes || null, id,
    );

    // Replace clients + products
    const existing = db.prepare('SELECT id FROM sales_log_clients WHERE sales_log_id = ?').all(id);
    for (const c of existing) {
      db.prepare('DELETE FROM sales_log_products WHERE client_id = ?').run(c.id);
    }
    db.prepare('DELETE FROM sales_log_clients WHERE sales_log_id = ?').run(id);

    for (const client of clients) {
      if (!client.client_name?.trim()) continue;
      const clientId = db.prepare(`
        INSERT INTO sales_log_clients (sales_log_id, client_number, client_name)
        VALUES (?, ?, ?)
      `).run(id, client.client_number, client.client_name.trim()).lastInsertRowid;

      for (const p of (client.products || [])) {
        if (!p.product_name?.trim()) continue;
        db.prepare(`
          INSERT INTO sales_log_products (client_id, product_id, product_name, result, weekly_volume)
          VALUES (?, ?, ?, ?, ?)
        `).run(
          clientId, p.product_id || null, p.product_name.trim(),
          p.result || 'pending',
          p.weekly_volume !== '' && p.weekly_volume != null ? Number(p.weekly_volume) : null,
        );
      }
    }
  });

  save();
  res.json({ id });
});

// DELETE /api/sales-logs/:id
router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM sales_logs WHERE id = ?').run(req.params.id);
  res.json({ deleted: true });
});

module.exports = router;
