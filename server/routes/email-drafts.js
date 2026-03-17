const express = require('express');
const router = express.Router();
const db = require('../db');
const Anthropic = require('@anthropic-ai/sdk');
const nodemailer = require('nodemailer');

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
  const { manufacturer_id, user_id, week_of } = req.body;
  if (!manufacturer_id) return res.status(400).json({ error: 'manufacturer_id is required' });

  const mfr = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(manufacturer_id);
  if (!mfr) return res.status(404).json({ error: 'Manufacturer not found' });

  const user = user_id ? db.prepare('SELECT * FROM users WHERE id = ?').get(user_id) : null;
  const salespersonName = user ? user.name : 'Your Sales Representative';

  const weekStart = getWeekStart(week_of);
  const weekEnd   = getWeekEnd(weekStart);

  // ── Gather CRM data for the week ──────────────────────────────────────────

  const activities = db.prepare(`
    SELECT DISTINCT a.*,
      acc.name as account_name,
      c.first_name || ' ' || c.last_name as contact_name,
      GROUP_CONCAT(DISTINCT p.name) as products_discussed
    FROM activities a
    LEFT JOIN accounts acc ON acc.id = a.account_id
    LEFT JOIN contacts c ON c.id = a.contact_id
    LEFT JOIN activity_products ap ON ap.activity_id = a.id
    LEFT JOIN products p ON p.id = ap.product_id AND p.manufacturer_id = ?
    WHERE a.activity_date >= ? AND a.activity_date <= ?
      AND (
        a.account_id IN (
          SELECT DISTINCT o.account_id FROM opportunities o
          JOIN opportunity_products op ON op.opportunity_id = o.id
          JOIN products p2 ON p2.id = op.product_id WHERE p2.manufacturer_id = ?
        )
        OR ap.product_id IN (SELECT id FROM products WHERE manufacturer_id = ?)
      )
    GROUP BY a.id
    ORDER BY a.activity_date
  `).all(manufacturer_id, weekStart, weekEnd, manufacturer_id, manufacturer_id);

  const opportunities = db.prepare(`
    SELECT DISTINCT o.*,
      acc.name as account_name,
      GROUP_CONCAT(DISTINCT p.name || ' [' || op.stage || ']') as products_stages
    FROM opportunities o
    JOIN accounts acc ON acc.id = o.account_id
    JOIN opportunity_products op ON op.opportunity_id = o.id
    JOIN products p ON p.id = op.product_id
    WHERE p.manufacturer_id = ?
      AND o.stage NOT IN ('lost')
    GROUP BY o.id
    ORDER BY CASE o.stage WHEN 'won' THEN 0 WHEN 'in_process' THEN 1 ELSE 2 END, o.updated_at DESC
    LIMIT 12
  `).all(manufacturer_id);

  const tradeShows = db.prepare(`
    SELECT DISTINCT ts.*, d.name as distributor_name,
      GROUP_CONCAT(DISTINCT p.name) as products_shown_names,
      COUNT(DISTINCT tsa.id) as attendee_count
    FROM trade_shows ts
    LEFT JOIN distributors d ON d.id = ts.distributor_id
    LEFT JOIN trade_show_products tsp ON tsp.trade_show_id = ts.id
    LEFT JOIN products p ON p.id = tsp.product_id AND p.manufacturer_id = ?
    LEFT JOIN trade_show_attendees tsa ON tsa.trade_show_id = ts.id
    WHERE ts.show_date >= ? AND ts.show_date <= ?
      AND tsp.manufacturer_id = ?
    GROUP BY ts.id
  `).all(manufacturer_id, weekStart, weekEnd, manufacturer_id);

  // ── Build context string ───────────────────────────────────────────────────

  const lines = [
    `SALESPERSON: ${salespersonName}`,
    `MANUFACTURER / RECIPIENT: ${mfr.name}`,
    mfr.contact_name ? `RECIPIENT NAME: ${mfr.contact_name}` : null,
    `WEEK COVERED: ${weekStart} through ${weekEnd}`,
    '',
    `--- ACTIVITIES (${activities.length}) ---`,
  ].filter(Boolean);

  if (activities.length > 0) {
    activities.forEach(a => {
      const parts = [
        a.activity_date,
        a.type?.replace(/_/g, ' '),
        a.account_name ? `@ ${a.account_name}` : null,
        a.subject,
        a.outcome ? `→ ${a.outcome}` : null,
        a.products_discussed ? `[${a.products_discussed}]` : null,
      ].filter(Boolean);
      lines.push(`• ${parts.join(' | ')}`);
    });
  } else {
    lines.push('(No activities logged this week that are directly tied to this manufacturer)');
  }

  lines.push('');
  lines.push(`--- PIPELINE OPPORTUNITIES (${opportunities.length}) ---`);
  if (opportunities.length > 0) {
    opportunities.forEach(o => {
      const parts = [
        o.account_name,
        `Stage: ${o.stage}`,
        o.products_stages || null,
        o.annual_cases ? `${Number(o.annual_cases).toLocaleString()} cs/yr` : null,
        o.expected_close_date ? `Close: ${o.expected_close_date}` : null,
        o.notes ? `Notes: ${o.notes}` : null,
      ].filter(Boolean);
      lines.push(`• ${parts.join(' | ')}`);
    });
  } else {
    lines.push('(No active opportunities)');
  }

  if (tradeShows.length > 0) {
    lines.push('');
    lines.push(`--- TRADE SHOWS (${tradeShows.length}) ---`);
    tradeShows.forEach(ts => {
      const parts = [
        ts.show_date,
        ts.name,
        ts.location || null,
        ts.distributor_name ? `via ${ts.distributor_name}` : null,
        ts.attendee_count ? `${ts.attendee_count} attendees` : null,
        ts.products_shown_names ? `Products: ${ts.products_shown_names}` : null,
      ].filter(Boolean);
      lines.push(`• ${parts.join(' | ')}`);
    });
  }

  const context = lines.join('\n');

  // ── Call Claude API ────────────────────────────────────────────────────────

  if (!process.env.ANTHROPIC_API_KEY) {
    // No API key — save a placeholder draft so the UI still works
    const placeholder = db.prepare(`
      INSERT INTO email_drafts (manufacturer_id, user_id, salesperson_name, to_email, to_name, subject, body, week_of)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      manufacturer_id, user_id || null, salespersonName,
      mfr.contact_email || '', mfr.contact_name || mfr.name,
      `[ANTHROPIC_API_KEY not set] Weekly Summary — ${mfr.name} — ${weekStart}`,
      `ANTHROPIC_API_KEY environment variable is not set.\n\nSet it to enable AI-generated emails.\n\nCRM DATA COLLECTED:\n\n${context}`,
      weekStart,
    );
    return res.status(201).json(draftWithMfr(placeholder.lastInsertRowid));
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  try {
    const response = await anthropic.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 1500,
      thinking: { type: 'adaptive' },
      system: `You are a seasoned foodservice sales rep writing a personal weekly email to your manufacturer rep — someone you've worked with for years and genuinely like. This is not a report. It is a real email between two people who are partners in growing a business together.

Your job is to take raw CRM activity data and turn it into a flowing, human story about the week. The recipient should finish reading it and feel genuinely informed and valued — not like they just read a database printout.

HOW TO WRITE IT:
- Write in flowing paragraphs. No bullet points, no lists, no headers.
- Tell the story of the week. What happened? What was interesting? What's moving, what's stuck, and why?
- Weave in specific details naturally — account names, what was said, how a meeting went, what a chef or buyer's reaction was. These details are what make the email feel real.
- Speak to wins and momentum honestly ("the Noodle House trial is really gaining traction") and to challenges without sugarcoating ("we lost the Riverside account to a lower price point — worth a conversation about positioning").
- If there's a trade show or event, describe the energy, what products got attention, who you talked to.
- Pipeline updates should feel like intel being shared between partners, not a status report ("I think we're close at Chicago Grille — they've been asking a lot of questions about pack size").
- Close with something genuine and forward-looking — what you're focused on next week, and if there's anything you need from them (samples, pricing support, a co-call).
- Tone: warm, direct, a little conversational. Like a well-written email from a trusted colleague, not a corporate memo.
- Length: 3–4 substantial paragraphs. Long enough to be genuinely useful, short enough to actually get read.
- NO placeholder text like [your name] or [date] — use the real names and details from the data.
- First line: "SUBJECT: " followed by a subject line that sounds like a real email, not a report title. Then a blank line. Then the email.`,
      messages: [{
        role: 'user',
        content: `Here is this week's CRM activity data. Use it as raw material — don't reproduce it, tell the story:\n\n${context}`,
      }],
    });

    const fullText = response.content.find(b => b.type === 'text')?.text || '';
    const subjectMatch = fullText.match(/^SUBJECT:\s*(.+?)(?:\n|$)/im);
    const subject = subjectMatch
      ? subjectMatch[1].trim()
      : `Weekly Activity Summary — ${mfr.name} — Week of ${weekStart}`;
    const body = fullText.replace(/^SUBJECT:.*\n+/im, '').trim();

    const result = db.prepare(`
      INSERT INTO email_drafts (manufacturer_id, user_id, salesperson_name, to_email, to_name, subject, body, week_of)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      manufacturer_id, user_id || null, salespersonName,
      mfr.contact_email || '', mfr.contact_name || mfr.name,
      subject, body, weekStart,
    );

    res.status(201).json(draftWithMfr(result.lastInsertRowid));
  } catch (err) {
    console.error('Claude API error:', err.message);
    res.status(500).json({ error: `Email generation failed: ${err.message}` });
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

  db.prepare(`UPDATE email_drafts SET status = 'sent', sent_at = datetime('now') WHERE id = ?`)
    .run(req.params.id);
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
