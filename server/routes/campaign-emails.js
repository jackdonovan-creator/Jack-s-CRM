const express = require('express');
const router = express.Router();
const db = require('../db');
const nodemailer = require('nodemailer');

function withJoins(id) {
  return db.prepare(`
    SELECT ce.*,
      c.name as campaign_name,
      c.goal as campaign_goal,
      a.name as account_name,
      co.first_name || ' ' || co.last_name as contact_name,
      d.name as distributor_name,
      u.name as user_name
    FROM campaign_emails ce
    JOIN campaigns c ON c.id = ce.campaign_id
    LEFT JOIN accounts a ON a.id = ce.account_id
    LEFT JOIN contacts co ON co.id = ce.contact_id
    LEFT JOIN distributors d ON d.id = ce.distributor_id
    LEFT JOIN users u ON u.id = ce.user_id
    WHERE ce.id = ?
  `).get(id);
}

// GET /api/campaign-emails
router.get('/', (req, res) => {
  const { campaign_id, user_id, status } = req.query;
  let q = `
    SELECT ce.*,
      c.name as campaign_name,
      a.name as account_name,
      co.first_name || ' ' || co.last_name as contact_name,
      d.name as distributor_name,
      u.name as user_name
    FROM campaign_emails ce
    JOIN campaigns c ON c.id = ce.campaign_id
    LEFT JOIN accounts a ON a.id = ce.account_id
    LEFT JOIN contacts co ON co.id = ce.contact_id
    LEFT JOIN distributors d ON d.id = ce.distributor_id
    LEFT JOIN users u ON u.id = ce.user_id
    WHERE 1=1
  `;
  const params = [];
  if (campaign_id) { q += ' AND ce.campaign_id = ?'; params.push(campaign_id); }
  if (user_id) { q += ' AND ce.user_id = ?'; params.push(user_id); }
  if (status) { q += ' AND ce.status = ?'; params.push(status); }
  q += ' ORDER BY ce.generated_at DESC';
  res.json(db.prepare(q).all(...params));
});

// GET /api/campaign-emails/stats — summary counts per campaign for manager
router.get('/stats', (req, res) => {
  const rows = db.prepare(`
    SELECT
      ce.campaign_id,
      c.name as campaign_name,
      COUNT(*) as total,
      SUM(CASE WHEN ce.status = 'draft' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN ce.status = 'sent' THEN 1 ELSE 0 END) as sent,
      SUM(CASE WHEN ce.status = 'discarded' THEN 1 ELSE 0 END) as discarded
    FROM campaign_emails ce
    JOIN campaigns c ON c.id = ce.campaign_id
    GROUP BY ce.campaign_id
    ORDER BY ce.generated_at DESC
  `).all();
  res.json(rows);
});

// PUT /api/campaign-emails/:id
router.put('/:id', (req, res) => {
  const email = db.prepare('SELECT * FROM campaign_emails WHERE id = ?').get(req.params.id);
  if (!email) return res.status(404).json({ error: 'Not found' });
  if (email.status === 'sent') return res.status(400).json({ error: 'Cannot edit a sent email' });

  const { subject, body, to_email, to_name } = req.body;
  db.prepare(`
    UPDATE campaign_emails SET subject = ?, body = ?, to_email = ?, to_name = ? WHERE id = ?
  `).run(
    subject ?? email.subject,
    body ?? email.body,
    to_email ?? email.to_email,
    to_name ?? email.to_name,
    req.params.id,
  );
  res.json(withJoins(req.params.id));
});

// POST /api/campaign-emails/:id/send
router.post('/:id/send', async (req, res) => {
  const email = db.prepare('SELECT * FROM campaign_emails WHERE id = ?').get(req.params.id);
  if (!email) return res.status(404).json({ error: 'Not found' });
  if (email.status === 'sent') return res.status(400).json({ error: 'Already sent' });

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;

  if (SMTP_HOST && SMTP_USER && SMTP_PASS && email.to_email) {
    try {
      const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT) || 587,
        secure: Number(SMTP_PORT) === 465,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
      });
      await transporter.sendMail({
        from: SMTP_FROM || SMTP_USER,
        to: email.to_email,
        subject: email.subject,
        text: email.body,
      });
    } catch (err) {
      return res.status(500).json({ error: `SMTP send failed: ${err.message}` });
    }
  }

  db.prepare(`UPDATE campaign_emails SET status = 'sent', sent_at = datetime('now') WHERE id = ?`)
    .run(req.params.id);
  res.json({ success: true, simulated: !SMTP_HOST, email: withJoins(req.params.id) });
});

// DELETE /api/campaign-emails/:id  (discard)
router.delete('/:id', (req, res) => {
  const email = db.prepare('SELECT * FROM campaign_emails WHERE id = ?').get(req.params.id);
  if (!email) return res.status(404).json({ error: 'Not found' });
  db.prepare(`UPDATE campaign_emails SET status = 'discarded' WHERE id = ?`).run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
