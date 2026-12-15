const express = require('express');
const router = express.Router();
const db = require('../db');
const { buildToday, callDetail, addClientToCall } = require('../lib/today');

// GET /api/today?user_id=14&date=2026-12-11
// `date` is the rep's local date (the client sends it so evening use in Chicago
// doesn't roll over to tomorrow on a UTC server).
router.get('/', (req, res) => {
  const userId = parseInt(req.query.user_id);
  if (!userId) return res.status(400).json({ error: 'user_id is required' });
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '')
    ? req.query.date
    : new Date().toISOString().slice(0, 10);
  const data = buildToday(db, { userId, today: date });
  if (!data) return res.status(404).json({ error: 'User not found' });
  res.json(data);
});

// GET /api/today/calls/:id — the pop-up behind a call on My Week
router.get('/calls/:id', (req, res) => {
  const data = callDetail(db, parseInt(req.params.id));
  if (!data) return res.status(404).json({ error: 'Call not found' });
  res.json(data);
});

// POST /api/today/calls/:id/clients { manufacturer, products: [{ product_id, name }] }
router.post('/calls/:id/clients', (req, res) => {
  try {
    res.json(addClientToCall(db, parseInt(req.params.id), req.body || {}));
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
});

module.exports = router;
