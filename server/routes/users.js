const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/users — list all users
router.get('/', (req, res) => {
  const users = db.prepare(`
    SELECT id, name, role, email, title, photo, division_id, created_at
    FROM users
    ORDER BY CASE role WHEN 'ceo' THEN 0 WHEN 'client_manager' THEN 1 WHEN 'manager' THEN 2 ELSE 3 END, name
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

module.exports = router;
