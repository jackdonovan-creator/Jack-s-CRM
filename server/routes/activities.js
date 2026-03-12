const express = require('express');
const router = express.Router();
const db = require('../db');

// GET all activities
router.get('/', (req, res) => {
  const { account_id, contact_id, opportunity_id, type, limit } = req.query;
  let query = `
    SELECT a.*,
      acc.name as account_name,
      c.first_name || ' ' || c.last_name as contact_name,
      o.title as opportunity_title
    FROM activities a
    LEFT JOIN accounts acc ON acc.id = a.account_id
    LEFT JOIN contacts c ON c.id = a.contact_id
    LEFT JOIN opportunities o ON o.id = a.opportunity_id
    WHERE 1=1
  `;
  const params = [];

  if (account_id) { query += ` AND a.account_id = ?`; params.push(account_id); }
  if (contact_id) { query += ` AND a.contact_id = ?`; params.push(contact_id); }
  if (opportunity_id) { query += ` AND a.opportunity_id = ?`; params.push(opportunity_id); }
  if (type) { query += ` AND a.type = ?`; params.push(type); }

  query += ` ORDER BY a.activity_date DESC, a.created_at DESC`;

  if (limit) { query += ` LIMIT ?`; params.push(parseInt(limit)); }

  const activities = db.prepare(query).all(...params);
  res.json(activities);
});

// GET single activity
router.get('/:id', (req, res) => {
  const activity = db.prepare(`
    SELECT a.*,
      acc.name as account_name,
      c.first_name || ' ' || c.last_name as contact_name,
      o.title as opportunity_title
    FROM activities a
    LEFT JOIN accounts acc ON acc.id = a.account_id
    LEFT JOIN contacts c ON c.id = a.contact_id
    LEFT JOIN opportunities o ON o.id = a.opportunity_id
    WHERE a.id = ?
  `).get(req.params.id);

  if (!activity) return res.status(404).json({ error: 'Activity not found' });
  res.json(activity);
});

// POST create activity
router.post('/', (req, res) => {
  const { account_id, contact_id, opportunity_id, type, subject, description, outcome, activity_date, duration_minutes } = req.body;
  if (!subject) return res.status(400).json({ error: 'Subject is required' });

  const result = db.prepare(`
    INSERT INTO activities (account_id, contact_id, opportunity_id, type, subject, description, outcome, activity_date, duration_minutes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    account_id || null,
    contact_id || null,
    opportunity_id || null,
    type || 'call',
    subject,
    description,
    outcome,
    activity_date || new Date().toISOString().slice(0, 10),
    duration_minutes || null
  );

  const activity = db.prepare(`
    SELECT a.*, acc.name as account_name, c.first_name || ' ' || c.last_name as contact_name
    FROM activities a
    LEFT JOIN accounts acc ON acc.id = a.account_id
    LEFT JOIN contacts c ON c.id = a.contact_id
    WHERE a.id = ?
  `).get(result.lastInsertRowid);

  res.status(201).json(activity);
});

// PUT update activity
router.put('/:id', (req, res) => {
  const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: 'Activity not found' });

  const { account_id, contact_id, opportunity_id, type, subject, description, outcome, activity_date, duration_minutes } = req.body;

  db.prepare(`
    UPDATE activities SET
      account_id = ?, contact_id = ?, opportunity_id = ?, type = ?,
      subject = ?, description = ?, outcome = ?, activity_date = ?, duration_minutes = ?
    WHERE id = ?
  `).run(
    account_id !== undefined ? account_id : activity.account_id,
    contact_id !== undefined ? contact_id : activity.contact_id,
    opportunity_id !== undefined ? opportunity_id : activity.opportunity_id,
    type || activity.type,
    subject || activity.subject,
    description !== undefined ? description : activity.description,
    outcome !== undefined ? outcome : activity.outcome,
    activity_date || activity.activity_date,
    duration_minutes !== undefined ? duration_minutes : activity.duration_minutes,
    req.params.id
  );

  res.json(db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id));
});

// DELETE activity
router.delete('/:id', (req, res) => {
  const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: 'Activity not found' });

  db.prepare('DELETE FROM activities WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
