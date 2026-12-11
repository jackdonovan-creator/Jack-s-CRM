const express = require('express');
const router = express.Router();
const db = require('../db');
const { getAnthropic } = require('../lib/anthropicClient');
const { createRecap, reparseRecap, saveRecap, getItem, rowToItem } = require('../lib/recapInbox');

const OPEN_STATUSES = ['parsing', 'ready', 'failed'];

// GET /api/recaps/channels: where a rep can send recaps from outside the app
router.get('/channels', (req, res) => {
  const domain = process.env.RECAP_EMAIL_DOMAIN || process.env.MAILGUN_DOMAIN || null;
  res.json({
    ai_configured: !!process.env.ANTHROPIC_API_KEY,
    email: domain ? `recap@${domain}` : null,
    sms: process.env.TWILIO_PHONE_NUMBER || null,
  });
});

// GET /api/recaps?user_id=&status=open|saved|all
// A rep sees their own recaps plus any that arrived from an unknown sender.
router.get('/', (req, res) => {
  const where = [];
  const params = [];
  if (req.query.user_id) { where.push('(r.user_id = ? OR r.user_id IS NULL)'); params.push(req.query.user_id); }
  const status = req.query.status || 'open';
  if (status === 'open') where.push(`r.status IN (${OPEN_STATUSES.map(() => '?').join(',')})`), params.push(...OPEN_STATUSES);
  else if (status !== 'all') { where.push('r.status = ?'); params.push(status); }

  const rows = db.prepare(`
    SELECT r.*, u.name AS rep_name FROM recap_inbox r
    LEFT JOIN users u ON u.id = r.user_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY r.created_at DESC, r.id DESC
    LIMIT ${Math.min(Number(req.query.limit) || 50, 200)}
  `).all(...params);
  res.json(rows.map(rowToItem));
});

router.get('/:id', (req, res) => {
  const item = getItem(db, req.params.id);
  if (!item) return res.status(404).json({ error: 'Not found' });
  res.json(item);
});

// POST /api/recaps { user_id, text, source: 'app'|'voice', today }
router.post('/', async (req, res) => {
  const { user_id, text, source, today } = req.body || {};
  if (!String(text || '').trim()) return res.status(400).json({ error: 'text is required' });
  try {
    const item = await createRecap(db, getAnthropic(), {
      userId: user_id,
      source: source === 'voice' ? 'voice' : 'app',
      text,
      today,
    });
    res.status(201).json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/recaps/:id/retry: run the AI again (e.g. after a failure)
router.post('/:id/retry', async (req, res) => {
  try {
    const item = await reparseRecap(db, getAnthropic(), req.params.id, { today: req.body?.today });
    res.json(item);
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// POST /api/recaps/:id/save { logs, user_id }: the rep approved the drafts
router.post('/:id/save', (req, res) => {
  try {
    const item = saveRecap(db, req.params.id, { logs: req.body?.logs, userId: req.body?.user_id });
    res.json(item);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// POST /api/recaps/:id/dismiss
router.post('/:id/dismiss', (req, res) => {
  const r = db.prepare(`UPDATE recap_inbox SET status = 'dismissed', updated_at = datetime('now')
    WHERE id = ? AND status != 'saved'`).run(req.params.id);
  if (!r.changes) return res.status(404).json({ error: 'Not found or already saved' });
  res.json(getItem(db, req.params.id));
});

module.exports = router;
