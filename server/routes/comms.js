const express = require('express');
const router = express.Router();
const db = require('../db');
const { getAnthropic } = require('../lib/anthropicClient');
const { sendMail } = require('../lib/mailer');
const comms = require('../lib/comms');
const followups = require('../lib/followups');

// GET /api/comms/summary?user_id=  counts for the hub's header
router.get('/summary', (req, res) => {
  const userId = Number(req.query.user_id);
  if (!userId) return res.status(400).json({ error: 'user_id is required' });
  res.json(comms.hubSummary(db, userId));
});

// GET /api/comms/replies?user_id=&status=open|handled|archived
router.get('/replies', (req, res) => {
  res.json(comms.listReplies(db, { userId: Number(req.query.user_id) || null, status: req.query.status || null }));
});

// PUT /api/comms/replies/:id  { status }
router.put('/replies/:id', (req, res) => {
  const { status } = req.body || {};
  if (!['new', 'handled', 'archived'].includes(status)) return res.status(400).json({ error: 'status must be new, handled or archived' });
  const r = db.prepare('UPDATE email_replies SET status = ? WHERE id = ?').run(status, req.params.id);
  if (!r.changes) return res.status(404).json({ error: 'Response not found' });
  res.json(comms.getReply(db, req.params.id));
});

// POST /api/comms/replies/:id/draft  { user_id }  Claude drafts an answer (not sent)
router.post('/replies/:id/draft', async (req, res) => {
  try {
    const rep = req.body?.user_id ? db.prepare('SELECT name FROM users WHERE id = ?').get(req.body.user_id) : null;
    res.json(await comms.draftReply(db, getAnthropic(), req.params.id, { repName: rep?.name }));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// POST /api/comms/replies/:id/send  { subject, body }  the rep pressed Send
router.post('/replies/:id/send', async (req, res) => {
  try {
    res.json(await comms.sendReply(db, req.params.id, req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/comms/campaign-responses  { [campaign_id]: { sent, opened, responses, positive } }
router.get('/campaign-responses', (req, res) => {
  res.json(comms.campaignResponses(db));
});

// GET /api/comms/my-report?user_id=&period=week|month|quarter|year
router.get('/my-report', (req, res) => {
  try {
    res.json(comms.myReport(db, Number(req.query.user_id), { period: req.query.period || 'week' }));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/comms/my-report/email  { user_id, period }  emails the report to the rep themself
router.post('/my-report/email', async (req, res) => {
  try {
    const report = comms.myReport(db, Number(req.body?.user_id), { period: req.body?.period || 'week' });
    if (!report.user.email) return res.status(400).json({ error: 'Add your email address to your user profile first' });
    const result = await sendMail({ to: report.user.email, subject: `My report: ${report.label}`, text: comms.reportText(report) });
    res.json({ sent_to: report.user.email, simulated: result.simulated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ── Follow-ups (every role) ──────────────────────────────────────────────────

// GET /api/comms/followups?user_id=  { due, upcoming, waiting_on_you, newsletters }
router.get('/followups', (req, res) => {
  const userId = Number(req.query.user_id);
  if (!userId) return res.status(400).json({ error: 'user_id is required' });
  res.json(followups.listFollowUps(db, { userId }));
});

// POST /api/comms/followups/draft  { key, user_id }  Claude drafts the follow-up (not sent)
router.post('/followups/draft', async (req, res) => {
  try {
    res.json(await followups.draftFollowUp(db, getAnthropic(), req.body?.key, { userId: Number(req.body?.user_id) || null }));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// POST /api/comms/followups/send  { key, user_id, subject, body }  the person pressed Send
router.post('/followups/send', async (req, res) => {
  try {
    const { key, user_id, subject, body } = req.body || {};
    res.json(await followups.sendFollowUp(db, key, { userId: Number(user_id) || null, subject, body }));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/comms/followups/mark  { key, user_id, status: done|snoozed|open, days }
router.post('/followups/mark', (req, res) => {
  try {
    const { key, user_id, status, days } = req.body || {};
    res.json(followups.markFollowUp(db, key, { userId: Number(user_id) || null, status, days }));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/comms/team?user_id=  managers see their reps, the CEO sees everyone
router.get('/team', (req, res) => {
  res.json(followups.teamFollowUps(db, Number(req.query.user_id)));
});

// GET /api/comms/recipients?q=  contacts, client contacts and prospects with an email
router.get('/recipients', (req, res) => {
  res.json(followups.searchRecipients(db, req.query.q || ''));
});

// POST /api/comms/compose  { user_id, to_email, to_name, subject, body, account_id, contact_id, manufacturer_id, prospect_id, follow_up_days }
router.post('/compose', async (req, res) => {
  try {
    const b = req.body || {};
    res.json(await followups.composeEmail(db, { ...b, userId: Number(b.user_id) || null }));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
