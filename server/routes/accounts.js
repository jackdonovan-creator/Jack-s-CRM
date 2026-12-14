const express = require('express');
const router = express.Router();
const db = require('../db');

// GET all accounts
router.get('/', (req, res) => {
  const { search, type, status } = req.query;
  let query = `
    SELECT a.*,
      COUNT(DISTINCT c.id) as contact_count,
      COUNT(DISTINCT o.id) as opportunity_count,
      COALESCE(SUM(CASE WHEN o.stage != 'lost' THEN o.annual_cases ELSE 0 END), 0) as pipeline_value
    FROM accounts a
    LEFT JOIN contacts c ON c.account_id = a.id
    LEFT JOIN opportunities o ON o.account_id = a.id
    WHERE 1=1
  `;
  const params = [];

  if (search) {
    query += ` AND (a.name LIKE ? OR a.city LIKE ? OR a.email LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (type) {
    query += ` AND a.type = ?`;
    params.push(type);
  }
  if (status) {
    query += ` AND a.status = ?`;
    params.push(status);
  }

  query += ` GROUP BY a.id ORDER BY a.name`;

  const accounts = db.prepare(query).all(...params);
  res.json(accounts);
});

// GET single account with full details
router.get('/:id', (req, res) => {
  const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  account.contacts = db.prepare('SELECT * FROM contacts WHERE account_id = ? ORDER BY is_primary DESC, last_name').all(req.params.id);
  account.opportunities = db.prepare(`
    SELECT o.*, c.first_name || ' ' || c.last_name as contact_name
    FROM opportunities o
    LEFT JOIN contacts c ON c.id = o.contact_id
    WHERE o.account_id = ?
    ORDER BY o.created_at DESC
  `).all(req.params.id);
  account.activities = db.prepare(`
    SELECT a.*, c.first_name || ' ' || c.last_name as contact_name
    FROM activities a
    LEFT JOIN contacts c ON c.id = a.contact_id
    WHERE a.account_id = ?
    ORDER BY a.activity_date DESC
    LIMIT 20
  `).all(req.params.id);

  res.json(account);
});

// POST create account
router.post('/', (req, res) => {
  const { name, type, address, city, state, zip, phone, email, website, annual_revenue, employee_count, notes, status } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });

  const result = db.prepare(`
    INSERT INTO accounts (name, type, address, city, state, zip, phone, email, website, annual_revenue, employee_count, notes, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name, type || 'restaurant', address, city, state, zip, phone, email, website, annual_revenue, employee_count, notes, status || 'prospect');

  const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(account);
});

// PUT update account
router.put('/:id', (req, res) => {
  const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const { name, type, address, city, state, zip, phone, email, website, annual_revenue, employee_count, notes, status } = req.body;

  db.prepare(`
    UPDATE accounts SET
      name = ?, type = ?, address = ?, city = ?, state = ?, zip = ?,
      phone = ?, email = ?, website = ?, annual_revenue = ?, employee_count = ?,
      notes = ?, status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name || account.name, type || account.type, address, city, state, zip,
    phone, email, website, annual_revenue, employee_count,
    notes, status || account.status, req.params.id
  );

  res.json(db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id));
});

// PUT /api/accounts/:id/menu { menu_text } — menu items or a menu link, used by Generate Leads
router.put('/:id/menu', (req, res) => {
  const text = String(req.body?.menu_text ?? '').trim();
  const r = db.prepare(`
    UPDATE accounts SET menu_text = ?, menu_updated_at = CASE WHEN ? IS NULL THEN NULL ELSE datetime('now') END,
      updated_at = datetime('now') WHERE id = ?
  `).run(text || null, text || null, req.params.id);
  if (!r.changes) return res.status(404).json({ error: 'Account not found' });
  res.json(db.prepare('SELECT id, menu_text, menu_updated_at FROM accounts WHERE id = ?').get(req.params.id));
});

// DELETE account
router.delete('/:id', (req, res) => {
  const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  db.prepare('DELETE FROM accounts WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
