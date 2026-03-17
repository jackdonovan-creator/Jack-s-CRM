const express = require('express');
const router = express.Router();
const db = require('../db');

// GET operator targets
// ?manufacturer_id=X&user_id=Y&year=Z&quarter=W
router.get('/', (req, res) => {
  const { manufacturer_id, user_id, year, quarter } = req.query;
  let query = `
    SELECT oct.*,
      a.name as account_name,
      u.name as rep_name,
      cu.name as created_by_name
    FROM operator_call_targets oct
    LEFT JOIN accounts a ON a.id = oct.account_id
    LEFT JOIN users u ON u.id = oct.user_id
    LEFT JOIN users cu ON cu.id = oct.created_by
    WHERE 1=1
  `;
  const params = [];

  if (manufacturer_id) { query += ` AND oct.manufacturer_id = ?`; params.push(parseInt(manufacturer_id)); }
  if (user_id) { query += ` AND oct.user_id = ?`; params.push(parseInt(user_id)); }
  if (year) { query += ` AND oct.year = ?`; params.push(parseInt(year)); }
  if (quarter) { query += ` AND oct.quarter = ?`; params.push(parseInt(quarter)); }

  query += ` ORDER BY oct.due_date ASC, oct.created_at DESC`;

  const targets = db.prepare(query).all(...params);

  const getProducts = db.prepare(`
    SELECT octp.*, p.name as product_name, p.category, p.sku
    FROM operator_call_target_products octp
    JOIN products p ON p.id = octp.product_id
    WHERE octp.target_id = ?
  `);
  targets.forEach(t => { t.products = getProducts.all(t.id); });

  res.json(targets);
});

// POST create operator target — auto-creates a linked planning-stage opportunity
router.post('/', (req, res) => {
  const { user_id, manufacturer_id, year, quarter, account_id, potential_volume, due_date, notes, created_by, product_ids } = req.body;

  if (!user_id || !manufacturer_id || !year || !quarter || !account_id) {
    return res.status(400).json({ error: 'user_id, manufacturer_id, year, quarter, account_id are required' });
  }

  const mfr = db.prepare(`SELECT name FROM manufacturers WHERE id = ?`).get(manufacturer_id);
  const acct = db.prepare(`SELECT name FROM accounts WHERE id = ?`).get(account_id);
  if (!mfr || !acct) return res.status(400).json({ error: 'Invalid manufacturer or account' });

  // Auto-create linked opportunity in planning stage
  const oppTitle = `${mfr.name} — ${acct.name}`;
  const oppResult = db.prepare(`
    INSERT INTO opportunities (account_id, title, stage, annual_cases, expected_close_date, notes)
    VALUES (?, ?, 'planning', ?, ?, ?)
  `).run(account_id, oppTitle, potential_volume || null, due_date || null, notes || null);
  const opportunity_id = oppResult.lastInsertRowid;

  // Add products to opportunity
  if (product_ids && product_ids.length > 0) {
    const insertOppProd = db.prepare(`
      INSERT OR IGNORE INTO opportunity_products (opportunity_id, product_id, quantity, unit_price)
      VALUES (?, ?, 1, 0)
    `);
    product_ids.forEach(pid => insertOppProd.run(opportunity_id, pid));
  }

  // Create the operator call target
  const result = db.prepare(`
    INSERT INTO operator_call_targets
      (user_id, manufacturer_id, year, quarter, account_id, potential_volume, due_date, notes, created_by, opportunity_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    user_id, manufacturer_id, parseInt(year), parseInt(quarter),
    account_id, potential_volume || null, due_date || null, notes || null,
    created_by || null, opportunity_id
  );
  const targetId = result.lastInsertRowid;

  // Add target products
  if (product_ids && product_ids.length > 0) {
    const insertProd = db.prepare(`INSERT OR IGNORE INTO operator_call_target_products (target_id, product_id) VALUES (?, ?)`);
    product_ids.forEach(pid => insertProd.run(targetId, pid));
  }

  const target = db.prepare(`
    SELECT oct.*, a.name as account_name, u.name as rep_name
    FROM operator_call_targets oct
    LEFT JOIN accounts a ON a.id = oct.account_id
    LEFT JOIN users u ON u.id = oct.user_id
    WHERE oct.id = ?
  `).get(targetId);

  target.products = db.prepare(`
    SELECT octp.*, p.name as product_name, p.category, p.sku
    FROM operator_call_target_products octp
    JOIN products p ON p.id = octp.product_id
    WHERE octp.target_id = ?
  `).all(targetId);

  res.status(201).json(target);
});

// PUT update operator target
router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM operator_call_targets WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Target not found' });

  const { account_id, potential_volume, due_date, notes, product_ids } = req.body;

  db.prepare(`
    UPDATE operator_call_targets SET
      account_id = ?, potential_volume = ?, due_date = ?, notes = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    account_id || existing.account_id,
    potential_volume !== undefined ? potential_volume : existing.potential_volume,
    due_date !== undefined ? due_date : existing.due_date,
    notes !== undefined ? notes : existing.notes,
    req.params.id
  );

  // Keep linked opportunity in sync
  if (existing.opportunity_id) {
    db.prepare(`
      UPDATE opportunities SET
        account_id = ?, annual_cases = ?, expected_close_date = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      account_id || existing.account_id,
      potential_volume !== undefined ? potential_volume : existing.potential_volume,
      due_date !== undefined ? due_date : existing.due_date,
      notes !== undefined ? notes : existing.notes,
      existing.opportunity_id
    );
  }

  // Replace products if provided
  if (product_ids !== undefined) {
    db.prepare('DELETE FROM operator_call_target_products WHERE target_id = ?').run(req.params.id);
    if (product_ids.length > 0) {
      const insertProd = db.prepare(`INSERT OR IGNORE INTO operator_call_target_products (target_id, product_id) VALUES (?, ?)`);
      product_ids.forEach(pid => insertProd.run(req.params.id, pid));
    }
    if (existing.opportunity_id) {
      db.prepare('DELETE FROM opportunity_products WHERE opportunity_id = ?').run(existing.opportunity_id);
      if (product_ids.length > 0) {
        const insertOppProd = db.prepare(`INSERT OR IGNORE INTO opportunity_products (opportunity_id, product_id, quantity, unit_price) VALUES (?, ?, 1, 0)`);
        product_ids.forEach(pid => insertOppProd.run(existing.opportunity_id, pid));
      }
    }
  }

  const updated = db.prepare(`
    SELECT oct.*, a.name as account_name, u.name as rep_name
    FROM operator_call_targets oct
    LEFT JOIN accounts a ON a.id = oct.account_id
    LEFT JOIN users u ON u.id = oct.user_id
    WHERE oct.id = ?
  `).get(req.params.id);

  updated.products = db.prepare(`
    SELECT octp.*, p.name as product_name, p.category, p.sku
    FROM operator_call_target_products octp
    JOIN products p ON p.id = octp.product_id
    WHERE octp.target_id = ?
  `).all(req.params.id);

  res.json(updated);
});

// DELETE operator target — also removes linked planning-stage opportunity
router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM operator_call_targets WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Target not found' });

  if (existing.opportunity_id) {
    const opp = db.prepare('SELECT stage FROM opportunities WHERE id = ?').get(existing.opportunity_id);
    if (opp && opp.stage === 'planning') {
      db.prepare('DELETE FROM opportunities WHERE id = ?').run(existing.opportunity_id);
    }
  }

  db.prepare('DELETE FROM operator_call_targets WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
