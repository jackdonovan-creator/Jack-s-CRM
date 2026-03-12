const express = require('express');
const router = express.Router();
const db = require('../db');

// GET all contacts
router.get('/', (req, res) => {
  const { search, account_id } = req.query;
  let query = `
    SELECT c.*, a.name as account_name
    FROM contacts c
    LEFT JOIN accounts a ON a.id = c.account_id
    WHERE 1=1
  `;
  const params = [];

  if (search) {
    query += ` AND (c.first_name LIKE ? OR c.last_name LIKE ? OR c.email LIKE ? OR c.title LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (account_id) {
    query += ` AND c.account_id = ?`;
    params.push(account_id);
  }

  query += ` ORDER BY c.last_name, c.first_name`;

  const contacts = db.prepare(query).all(...params);
  res.json(contacts);
});

// GET single contact
router.get('/:id', (req, res) => {
  const contact = db.prepare(`
    SELECT c.*, a.name as account_name
    FROM contacts c
    LEFT JOIN accounts a ON a.id = c.account_id
    WHERE c.id = ?
  `).get(req.params.id);

  if (!contact) return res.status(404).json({ error: 'Contact not found' });

  contact.activities = db.prepare(`
    SELECT * FROM activities WHERE contact_id = ? ORDER BY activity_date DESC LIMIT 10
  `).all(req.params.id);

  res.json(contact);
});

// POST create contact
router.post('/', (req, res) => {
  const { account_id, first_name, last_name, title, phone, mobile, email, notes, is_primary } = req.body;
  if (!first_name || !last_name) return res.status(400).json({ error: 'First and last name are required' });

  const result = db.prepare(`
    INSERT INTO contacts (account_id, first_name, last_name, title, phone, mobile, email, notes, is_primary)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(account_id || null, first_name, last_name, title, phone, mobile, email, notes, is_primary ? 1 : 0);

  const contact = db.prepare(`
    SELECT c.*, a.name as account_name FROM contacts c
    LEFT JOIN accounts a ON a.id = c.account_id WHERE c.id = ?
  `).get(result.lastInsertRowid);

  res.status(201).json(contact);
});

// PUT update contact
router.put('/:id', (req, res) => {
  const contact = db.prepare('SELECT * FROM contacts WHERE id = ?').get(req.params.id);
  if (!contact) return res.status(404).json({ error: 'Contact not found' });

  const { account_id, first_name, last_name, title, phone, mobile, email, notes, is_primary } = req.body;

  db.prepare(`
    UPDATE contacts SET
      account_id = ?, first_name = ?, last_name = ?, title = ?,
      phone = ?, mobile = ?, email = ?, notes = ?, is_primary = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    account_id || contact.account_id,
    first_name || contact.first_name,
    last_name || contact.last_name,
    title, phone, mobile, email, notes,
    is_primary ? 1 : 0,
    req.params.id
  );

  const updated = db.prepare(`
    SELECT c.*, a.name as account_name FROM contacts c
    LEFT JOIN accounts a ON a.id = c.account_id WHERE c.id = ?
  `).get(req.params.id);
  res.json(updated);
});

// DELETE contact
router.delete('/:id', (req, res) => {
  const contact = db.prepare('SELECT * FROM contacts WHERE id = ?').get(req.params.id);
  if (!contact) return res.status(404).json({ error: 'Contact not found' });

  db.prepare('DELETE FROM contacts WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
