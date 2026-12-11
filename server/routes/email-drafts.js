const express = require('express');
const router = express.Router();
const db = require('../db');
const nodemailer = require('nodemailer');
const {
  createRecapDraft, draftWeeklyRecaps, defaultSenderName, formatShortDate, localParts,
} = require('../lib/manufacturerRecap');
const { scheduleConfig } = require('../lib/recapScheduler');

// Roles allowed to approve and send a recap to a manufacturer.
const APPROVER_ROLES = ['manager', 'ceo', 'client_manager'];

// ── Helpers ────────────────────────────────────────────────────────────────

function getWeekStart(dateStr) {
  const d = dateStr ? new Date(dateStr + 'T12:00:00Z') : new Date();
  const day = d.getUTCDay(); // 0=Sun
  const diff = day === 0 ? -6 : 1 - day; // shift to Monday
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() + diff);
  return monday.toISOString().slice(0, 10);
}

function getWeekEnd(weekStartStr) {
  const d = new Date(weekStartStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 6);
  return d.toISOString().slice(0, 10);
}

function draftWithMfr(id) {
  return db.prepare(`
    SELECT ed.*, m.name as manufacturer_name, u.name as user_name
    FROM email_drafts ed
    JOIN manufacturers m ON m.id = ed.manufacturer_id
    LEFT JOIN users u ON u.id = ed.user_id
    WHERE ed.id = ?
  `).get(id);
}

// ── GET list drafts ────────────────────────────────────────────────────────
router.get('/', (req, res) => {
  const { status, manufacturer_id, user_id } = req.query;
  let q = `
    SELECT ed.*, m.name as manufacturer_name, u.name as user_name
    FROM email_drafts ed
    JOIN manufacturers m ON m.id = ed.manufacturer_id
    LEFT JOIN users u ON u.id = ed.user_id
    WHERE 1=1
  `;
  const params = [];
  if (status) { q += ' AND ed.status = ?'; params.push(status); }
  if (manufacturer_id) { q += ' AND ed.manufacturer_id = ?'; params.push(manufacturer_id); }
  if (user_id) { q += ' AND ed.user_id = ?'; params.push(user_id); }
  q += ' ORDER BY ed.generated_at DESC';
  res.json(db.prepare(q).all(...params));
});

// ── POST generate a draft using Claude API ─────────────────────────────────
router.post('/generate', async (req, res) => {
  const { manufacturer_id, user_id, week_of, date_from, date_to, period_label } = req.body;
  if (!manufacturer_id) return res.status(400).json({ error: 'manufacturer_id is required' });

  const user = user_id ? db.prepare('SELECT * FROM users WHERE id = ?').get(user_id) : null;

  // Support explicit date range (period picker) or legacy week_of
  const dateFrom = date_from || getWeekStart(week_of);
  const dateTo   = date_to   || getWeekEnd(dateFrom);

  try {
    const id = await createRecapDraft(db, {
      manufacturerId: Number(manufacturer_id),
      userId: user ? user.id : null,
      senderName: user ? user.name : defaultSenderName(db),
      dateFrom, dateTo,
      periodLabel: period_label,
      source: 'manual',
    });
    res.status(201).json(draftWithMfr(id));
  } catch (err) {
    console.error('Claude API error:', err.message);
    res.status(err.status || 500).json({ error: `Email generation failed: ${err.message}` });
  }
});

// ── GET recap status: drafts waiting for approval, schedule, last run ──────
router.get('/recap-status', (req, res) => {
  const config = scheduleConfig();
  const pending = db.prepare(`SELECT COUNT(*) AS n FROM email_drafts WHERE status = 'draft'`).get().n;
  const lastRun = db.prepare(`SELECT * FROM recap_runs ORDER BY week_of DESC LIMIT 1`).get() || null;
  res.json({ pending, schedule: config, last_run: lastRun });
});

// ── POST draft this week's recaps for every manufacturer now ───────────────
router.post('/run-weekly', async (req, res) => {
  const { date_from, date_to, period_label, user_id } = req.body || {};
  const today = localParts(new Date(), scheduleConfig().timeZone).date;
  const dateFrom = date_from || getWeekStart(today);
  const dateTo = date_to || today;
  try {
    const result = await draftWeeklyRecaps(db, {
      dateFrom, dateTo,
      periodLabel: period_label || `Week of ${formatShortDate(dateFrom)}`,
      userId: user_id ? Number(user_id) : null,
    });
    res.json({ ...result, drafts: result.created.map(draftWithMfr) });
  } catch (err) {
    console.error('Weekly recap run failed:', err.message);
    res.status(500).json({ error: `Weekly recap run failed: ${err.message}` });
  }
});

// ── PUT update draft (subject / body / to_email / to_name) ─────────────────
router.put('/:id', (req, res) => {
  const draft = db.prepare('SELECT * FROM email_drafts WHERE id = ?').get(req.params.id);
  if (!draft) return res.status(404).json({ error: 'Draft not found' });
  if (draft.status === 'sent') return res.status(400).json({ error: 'Cannot edit a sent email' });

  const { subject, body, to_email, to_name } = req.body;
  db.prepare(`
    UPDATE email_drafts SET subject = ?, body = ?, to_email = ?, to_name = ? WHERE id = ?
  `).run(
    subject ?? draft.subject,
    body ?? draft.body,
    to_email ?? draft.to_email,
    to_name ?? draft.to_name,
    req.params.id,
  );
  res.json(draftWithMfr(req.params.id));
});

// ── POST send draft ────────────────────────────────────────────────────────
router.post('/:id/send', async (req, res) => {
  const draft = db.prepare('SELECT * FROM email_drafts WHERE id = ?').get(req.params.id);
  if (!draft) return res.status(404).json({ error: 'Draft not found' });
  if (draft.status === 'sent') return res.status(400).json({ error: 'Already sent' });
  if (draft.status === 'discarded') return res.status(400).json({ error: 'This draft was discarded' });
  if (!draft.to_email || !draft.to_email.includes('@')) {
    return res.status(400).json({ error: 'Add the recipient\'s email address before sending' });
  }

  // Sending is the approval: record who approved it. Agency-wide recaps that
  // were auto-drafted need a manager, CEO or client manager to approve.
  const approver = req.body && req.body.approver_id
    ? db.prepare('SELECT id, name, role FROM users WHERE id = ?').get(req.body.approver_id)
    : null;
  if (!approver) return res.status(400).json({ error: 'approver_id is required to send' });
  if (draft.source === 'auto' && !APPROVER_ROLES.includes(approver.role)) {
    return res.status(403).json({ error: 'Only a manager can approve weekly recaps' });
  }

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;

  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    try {
      const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT) || 587,
        secure: Number(SMTP_PORT) === 465,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
      });
      await transporter.sendMail({
        from: SMTP_FROM || SMTP_USER,
        to: draft.to_email,
        subject: draft.subject,
        text: draft.body,
      });
    } catch (err) {
      return res.status(500).json({ error: `SMTP send failed: ${err.message}` });
    }
  }
  // If no SMTP configured, mark sent anyway (simulated / logged only)

  db.prepare(`UPDATE email_drafts SET status = 'sent', sent_at = datetime('now'),
      approved_by = ?, approved_by_name = ? WHERE id = ?`)
    .run(approver.id, approver.name, req.params.id);
  res.json({ success: true, simulated: !SMTP_HOST, draft: draftWithMfr(req.params.id) });
});

// ── DELETE discard draft ───────────────────────────────────────────────────
router.delete('/:id', (req, res) => {
  const draft = db.prepare('SELECT * FROM email_drafts WHERE id = ?').get(req.params.id);
  if (!draft) return res.status(404).json({ error: 'Draft not found' });
  db.prepare(`UPDATE email_drafts SET status = 'discarded' WHERE id = ?`).run(req.params.id);
  res.json({ success: true });
});

// ── GET manager stats (emails sent per rep per manufacturer) ───────────────
router.get('/stats/manager', (req, res) => {
  const rows = db.prepare(`
    SELECT
      ed.salesperson_name,
      ed.user_id,
      u.name as user_name,
      m.name as manufacturer_name,
      ed.manufacturer_id,
      COUNT(*) as total_drafts,
      SUM(CASE WHEN ed.status = 'sent' THEN 1 ELSE 0 END) as emails_sent,
      MAX(ed.sent_at) as last_sent_at
    FROM email_drafts ed
    JOIN manufacturers m ON m.id = ed.manufacturer_id
    LEFT JOIN users u ON u.id = ed.user_id
    GROUP BY COALESCE(ed.user_id, ed.salesperson_name), ed.manufacturer_id
    ORDER BY u.name, m.name
  `).all();
  res.json(rows);
});

module.exports = router;
