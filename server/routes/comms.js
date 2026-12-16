const express = require('express');
const router = express.Router();
const db = require('../db');
const { getAnthropic } = require('../lib/anthropicClient');
const { sendMail } = require('../lib/mailer');
const comms = require('../lib/comms');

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

module.exports = router;
