const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/users — list all users
router.get('/', (req, res) => {
  const users = db.prepare(`
    SELECT id, name, role, email, phone, title, photo, division_id, created_at
    FROM users
    ORDER BY CASE role WHEN 'ceo' THEN 0 WHEN 'business_developer' THEN 1 WHEN 'client_manager' THEN 2 WHEN 'manager' THEN 3 ELSE 4 END, name
  `).all();
  res.json(users);
});

// GET /api/users/divisions — list all divisions
router.get('/divisions', (req, res) => {
  const divisions = db.prepare(`
    SELECT * FROM divisions ORDER BY sort_order, name
  `).all();
  res.json(divisions);
});

// PATCH /api/users/:id { phone }: lets a rep link their mobile number for texting recaps
router.patch('/:id', (req, res) => {
  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if ('phone' in (req.body || {})) {
    const phone = String(req.body.phone || '').trim() || null;
    if (phone && String(phone).replace(/\D/g, '').length < 10) {
      return res.status(400).json({ error: 'Enter a full phone number, including area code.' });
    }
    db.prepare('UPDATE users SET phone = ? WHERE id = ?').run(phone, req.params.id);
  }
  res.json(db.prepare('SELECT id, name, role, email, phone, title, photo, division_id FROM users WHERE id = ?').get(req.params.id));
});

module.exports = router;
