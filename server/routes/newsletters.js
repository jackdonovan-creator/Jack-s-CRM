const express = require('express');
const router = express.Router();
const db = require('../db');
const nl = require('../lib/newsletters');
const seg = require('../lib/segmentInitiatives');
const { getAnthropic } = require('../lib/anthropicClient');

const getUser = (id) => (id ? db.prepare('SELECT id, name, role FROM users WHERE id = ?').get(id) : null);
function editor(req, res) {
  const user = getUser(req.body?.user_id || req.query.user_id);
  if (!user) { res.status(400).json({ error: 'user_id is required' }); return null; }
  if (!nl.EDIT_ROLES.includes(user.role)) { res.status(403).json({ error: 'Only marketing, managers, the client manager or the CEO can change newsletters.' }); return null; }
  return user;
}
const fail = (res, err) => res.status(/not found/i.test(err.message) ? 404 : 400).json({ error: err.message });

// GET /api/newsletters/meta — top clients, segments with live audience size.
router.get('/meta', (req, res) => {
  const counts = new Map();
  const reps = new Map(); // sizes only; who the rep is doesn't matter here
  for (const s of seg.SEGMENTS) {
    const people = nl.audience(db, { segmentKey: s.key, reps }).filter(p => !p.opted_out);
    counts.set(s.key, { contacts: people.length, operators: new Set(people.map(p => p.account_id)).size });
  }
  res.json({
    clients: nl.topClients(db),
    top_limit: nl.TOP_LIMIT,
    segments: seg.SEGMENTS.map(s => ({ key: s.key, label: s.label, ...counts.get(s.key) })),
    edit_roles: nl.EDIT_ROLES,
    pair_window_days: nl.PAIR_WINDOW_DAYS,
    ai: !!process.env.ANTHROPIC_API_KEY,
  });
});

// GET /api/newsletters — every client × segment series and its issues.
router.get('/', (req, res) => res.json(nl.listSeries(db)));

// GET /api/newsletters/audience?manufacturer_id&segment — preview who would get it.
router.get('/audience', (req, res) => {
  try {
    res.json(nl.audience(db, { manufacturerId: Number(req.query.manufacturer_id) || null, segmentKey: req.query.segment }));
  } catch (err) { fail(res, err); }
});

router.get('/:id', (req, res) => {
  const d = nl.detail(db, req.params.id);
  if (!d) return res.status(404).json({ error: 'Newsletter not found' });
  res.json(d);
});

// GET /api/newsletters/:id/preview?contact_id — the newsletter and the rep's email, as one contact gets them.
router.get('/:id/preview', (req, res) => {
  const p = nl.preview(db, req.params.id, req.query.contact_id);
  if (!p) return res.status(404).json({ error: 'Newsletter not found' });
  res.json(p);
});

// POST /api/newsletters/:id/preview { contact_id, subject, key_message, body, product_ids } — preview with unsaved edits.
router.post('/:id/preview', (req, res) => {
  const p = nl.preview(db, req.params.id, req.body.contact_id, req.body);
  if (!p) return res.status(404).json({ error: 'Newsletter not found' });
  res.json(p);
});

// POST /api/newsletters { user_id, manufacturer_id, segment, send_date } — Claude drafts a new issue.
router.post('/', async (req, res) => {
  const user = editor(req, res); if (!user) return;
  const { manufacturer_id, segment, send_date } = req.body;
  try {
    const r = await nl.draftNewsletter(db, getAnthropic(), { manufacturerId: Number(manufacturer_id), segmentKey: segment, sendDate: send_date, userId: user.id });
    res.status(201).json({ ...nl.detail(db, r.id), drafted_by: r.source });
  } catch (err) { fail(res, err); }
});

router.put('/:id', (req, res) => {
  if (!editor(req, res)) return;
  try {
    nl.updateNewsletter(db, req.params.id, req.body);
    res.json(nl.detail(db, req.params.id));
  } catch (err) { fail(res, err); }
});

router.delete('/:id', (req, res) => {
  if (!editor(req, res)) return;
  const row = db.prepare('SELECT status FROM newsletters WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Newsletter not found' });
  if (row.status === 'sent') return res.status(400).json({ error: 'A sent issue stays on record' });
  db.prepare('DELETE FROM newsletters WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// POST /api/newsletters/:id/send — sends to the live audience now.
router.post('/:id/send', async (req, res) => {
  if (!editor(req, res)) return;
  try {
    const r = await nl.sendNewsletter(db, req.params.id);
    res.json({ ...r, newsletter: nl.detail(db, req.params.id) });
  } catch (err) { fail(res, err); }
});

// POST /api/newsletters/:id/rep-emails — drafts the matching rep follow-ups into each rep's "To send".
router.post('/:id/rep-emails', async (req, res) => {
  if (!editor(req, res)) return;
  try {
    const r = await nl.draftRepFollowUps(db, getAnthropic(), req.params.id);
    res.json({ ...r, newsletter: nl.detail(db, req.params.id) });
  } catch (err) { fail(res, err); }
});

// PUT /api/newsletters/contacts/:contactId/opt-out { user_id, opted_out }
router.put('/contacts/:contactId/opt-out', (req, res) => {
  if (!editor(req, res)) return;
  db.prepare('UPDATE contacts SET newsletter_opt_out = ? WHERE id = ?').run(req.body.opted_out ? 1 : 0, req.params.contactId);
  res.json({ success: true });
});

module.exports = router;
