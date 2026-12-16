const express = require('express');
const router = express.Router();
const db = require('../db');
const { KEY_LIMIT, keyAccountIds, setKeyAccount } = require('../lib/keyAccounts');
const { operatorSegment } = require('../lib/segmentInitiatives');

// GET all accounts. With ?user_id= for a rep, that rep's Key 50 come first and
// carry is_key; ?key=1 returns only the Key 50. Every row lists key_reps (names
// of reps who have the operator on their Key 50) so managers can see relationships.
router.get('/', (req, res) => {
  const { search, type, status } = req.query;
  const userId = parseInt(req.query.user_id) || null;
  const mine = keyAccountIds(db, userId);
  let query = `
    SELECT a.*,
      d.name as distributor_name,
      COUNT(DISTINCT c.id) as contact_count,
      COUNT(DISTINCT o.id) as opportunity_count,
      COALESCE(SUM(CASE WHEN o.stage != 'lost' THEN o.annual_cases ELSE 0 END), 0) as pipeline_value
    FROM accounts a
    LEFT JOIN distributors d ON d.id = a.distributor_id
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

  let accounts = db.prepare(query).all(...params);
  const keyReps = new Map();
  try {
    for (const r of db.prepare(`SELECT k.account_id, u.name FROM rep_key_accounts k JOIN users u ON u.id = k.user_id ORDER BY u.name`).all()) {
      (keyReps.get(r.account_id) || keyReps.set(r.account_id, []).get(r.account_id)).push(r.name);
    }
  } catch (_) { /* no table yet */ }
  // Primary contact (or first one) so the list can offer call / text / email links.
  const firstContact = new Map();
  for (const c of db.prepare(`SELECT id, account_id, first_name, last_name, phone, mobile, email FROM contacts
    WHERE account_id IS NOT NULL ORDER BY is_primary DESC, id`).all()) {
    if (!firstContact.has(c.account_id)) firstContact.set(c.account_id, c);
  }
  accounts = accounts.map(a => {
    const c = firstContact.get(a.id);
    const { menu_text, ...rest } = a; // menus are long; the list doesn't show them
    return {
      ...rest,
      is_key: mine.has(a.id),
      key_reps: keyReps.get(a.id) || [],
      segment_label: operatorSegment(a),
      contact_name: c ? `${c.first_name} ${c.last_name}`.trim() : null,
      contact_mobile: c?.mobile || null,
      contact_phone: c?.mobile || c?.phone || a.phone || null,
      contact_email: c?.email || a.email || null,
    };
  });
  if (req.query.segment) accounts = accounts.filter(a => a.segment_label === req.query.segment);
  if (req.query.key === '1') accounts = accounts.filter(a => a.is_key);
  // Key 50 first; the sort is stable so each group stays alphabetical.
  accounts.sort((x, y) => (y.is_key - x.is_key));
  res.json(accounts);
});

// GET /api/accounts/key-summary?user_id= — how full the rep's Key 50 is
router.get('/key-summary', (req, res) => {
  const userId = parseInt(req.query.user_id);
  if (!userId) return res.status(400).json({ error: 'user_id is required' });
  res.json({ count: keyAccountIds(db, userId).size, limit: KEY_LIMIT });
});

// GET single account with full details (?user_id= adds is_key for that rep)
router.get('/:id', (req, res) => {
  const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });
  account.is_key = keyAccountIds(db, parseInt(req.query.user_id) || null).has(account.id);
  try {
    account.key_reps = db.prepare(`SELECT u.name FROM rep_key_accounts k JOIN users u ON u.id = k.user_id WHERE k.account_id = ? ORDER BY u.name`)
      .all(account.id).map(r => r.name);
  } catch (_) { account.key_reps = []; }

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
  const distributorId = parseInt(req.body.distributor_id) || null;

  const result = db.prepare(`
    INSERT INTO accounts (name, type, address, city, state, zip, phone, email, website, annual_revenue, employee_count, notes, status, distributor_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name, type || 'restaurant', address, city, state, zip, phone, email, website, annual_revenue, employee_count, notes, status || 'prospect', distributorId);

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
  // Only touch the distributor when the form sent one ('' clears it).
  if ('distributor_id' in req.body) {
    db.prepare('UPDATE accounts SET distributor_id = ? WHERE id = ?').run(parseInt(req.body.distributor_id) || null, req.params.id);
  }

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

// PUT /api/accounts/:id/key { user_id, key: true|false } — add to or remove from the rep's Key 50
router.put('/:id/key', (req, res) => {
  const userId = parseInt(req.body?.user_id);
  if (!userId) return res.status(400).json({ error: 'user_id is required' });
  try {
    res.json(setKeyAccount(db, { userId, accountId: parseInt(req.params.id), key: !!req.body?.key }));
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
});

// DELETE account
router.delete('/:id', (req, res) => {
  const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  db.prepare('DELETE FROM accounts WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
