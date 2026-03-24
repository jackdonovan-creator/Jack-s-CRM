const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/users — list all users
router.get('/', (req, res) => {
  const users = db.prepare(`
    SELECT id, name, role, email, title, photo, created_at
    FROM users
    ORDER BY CASE role WHEN 'manager' THEN 0 ELSE 1 END, name
  `).all();
  res.json(users);
});

module.exports = router;
