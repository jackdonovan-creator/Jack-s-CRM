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
  const { manufacturer_id, user_id, week_of, date_from, date_to, period_label } = req.body;
  if (!manufacturer_id) return res.status(400).json({ error: 'manufacturer_id is required' });

  const mfr = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(manufacturer_id);
  if (!mfr) return res.status(404).json({ error: 'Manufacturer not found' });

  const user = user_id ? db.prepare('SELECT * FROM users WHERE id = ?').get(user_id) : null;
  const salespersonName = user ? user.name : 'Your Sales Representative';

  // Support explicit date range (period picker) or legacy week_of
  const weekStart = date_from || getWeekStart(week_of);
  const weekEnd   = date_to   || getWeekEnd(weekStart);
  const periodDisplay = period_label || `Week of ${weekStart}`;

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
    `PERIOD: ${periodDisplay} (${weekStart} through ${weekEnd})`,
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
    // No API key — generate a realistic sample so the UI shows what output looks like
    const recipientFirst = (mfr.contact_name || mfr.name).split(' ')[0];
    const wonOpps = opportunities.filter(o => o.stage === 'won');
    const activeOpps = opportunities.filter(o => o.stage !== 'won' && o.stage !== 'lost');
    const topAccount = wonOpps[0] || opportunities[0];
    const totalCases = wonOpps.reduce((s, o) => s + (Number(o.annual_cases) || 0), 0);

    const sampleSubject = activities.length > 0
      ? `${periodDisplay} — field notes + a few things to flag`
      : `${periodDisplay} check-in — ${mfr.name}`;

    const activityPara = activities.length > 0
      ? `${activities[0].account_name || 'one of our key accounts'} was the standout visit this period. ${activities[0].outcome || 'The conversation was productive and they are showing real interest in the line'}. I followed up with pricing and will know more early next week.`
      : `It was a lighter week on the call front, but I spent the time doing some account planning and setting up visits for the coming weeks.`;

    const pipelinePara = topAccount
      ? `On the pipeline side, ${topAccount.account_name} remains our anchor — sitting at ${Number(topAccount.annual_cases || 0).toLocaleString()} cases a year${topAccount.notes ? ' (' + topAccount.notes + ')' : ''}. Across the board we're at roughly ${totalCases.toLocaleString()} cases of committed annual volume on the ${mfr.name} line, which is solid. ${activeOpps.length > 0 ? `I have ${activeOpps.length} active opportunit${activeOpps.length === 1 ? 'y' : 'ies'} in progress — ${activeOpps[0].account_name} is the one I'm most focused on closing.` : 'The focus now is protecting and growing what we have.'}`
      : `The pipeline is building. I want to make sure we have the right tools in front of the right accounts as I push into Q2.`;

    const tradeShowPara = tradeShows.length > 0
      ? `The ${tradeShows[0].name} was worth the day — good operator traffic and real conversations, not just badge scans. The ${mfr.name} products got solid attention and I came away with a couple of follow-ups worth pursuing.`
      : '';

    const sampleBody = `Hey ${recipientFirst},

${periodDisplay} — wanted to get you a quick read on where things stand before the week closes.

${activityPara}

${pipelinePara}

${tradeShowPara ? tradeShowPara + '\n\n' : ''}Next week I'm planning to push further into accounts I haven't touched yet this quarter. If you have anything new on the innovation side — seasonals, LTOs, updated sell sheets — I'd love to have something fresh to work with. Makes a difference when I'm walking into a meeting cold.

Talk soon,
${salespersonName}

---
⚠️  SAMPLE EMAIL — Add ANTHROPIC_API_KEY to server/.env to generate real AI-written emails from your CRM data.`;

    const placeholder = db.prepare(`
      INSERT INTO email_drafts (manufacturer_id, user_id, salesperson_name, to_email, to_name, subject, body, week_of)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      manufacturer_id, user_id || null, salespersonName,
      mfr.contact_email || '', mfr.contact_name || mfr.name,
      sampleSubject, sampleBody, weekStart,
    );
    return res.status(201).json(draftWithMfr(placeholder.lastInsertRowid));
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  try {
    const response = await anthropic.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 1500,
      thinking: { type: 'adaptive' },
      system: `You are a seasoned foodservice sales rep writing a weekly personal email to your manufacturer's rep — someone you have worked alongside for years. You are NOT writing a report. You are writing a real email.

The CRM data you receive is just raw material — dates, account names, stages, outcomes. Your job is to transform that data into a story: what actually happened out in the field this week, what it means, and where things are headed. The recipient does not want to read back the data they already have access to. They want your read on it.

Here is an example of the WRONG way to write this email:

---
Hi Mike,

I wanted to share a quick update on this week's activity. On Monday I visited Noodle House and presented the Angus Beef Patty line. On Wednesday I called on Chicago Grille regarding chicken breast products. The opportunity at Noodle House is currently in process with an estimated close date of April 15. Chicago Grille is in the planning stage.

I look forward to continued collaboration.

Best,
Ashley
---

That email is useless. It is a database printout with a greeting attached. Here is what the email should actually sound like:

---
Hey Mike,

Good week overall — a couple things worth flagging.

The Noodle House visit Monday was probably the most encouraging conversation I've had in months on that account. Chef Rodriguez has been running your Angus Beef Patty through three different prep applications since I dropped off samples, and he's genuinely excited about it. He's not a guy who gets excited easily, so I'm taking that as a real signal. He mentioned wanting to lock in pricing before his summer menu goes to print, which puts us on a late-April timeline. I'd love to loop you in on that next conversation — he had some questions about the extended shelf life SKU that I didn't have a solid answer for.

Chicago Grille is moving, just slowly. Carla (the buyer) is interested in the 6oz chicken breast but she's got a kitchen renovation happening and keeps pushing the decision to Q2. I'm not worried about losing the business — she's clearly engaged — but don't expect a PO before June. Worth noting she asked about pack size flexibility, which made me wonder if there's a 10lb option we should be showing her.

One setback this week: we lost Riverside. They went to a regional supplier on price. Honestly not a surprise — that account has been price-shopping us for two quarters. Might be worth a quick call on whether there's a value-tier play for accounts in that margin bracket, or if we just move on.

Next week I'm hitting the West Loop cluster and I want to get back to Lake View on the summer seasonal items. If you've got updated sell sheets on the new line, can you send those over? Would make a real difference to have those in hand.

Talk soon,
Ashley
---

Notice the difference: the good email has the rep's actual voice, their read on what accounts are thinking, honest assessment of wins and losses, and a specific ask at the end. Write every email like the good example — warm, specific, opinionated, and genuinely useful to the person reading it.

FORMAT: Start with "SUBJECT: " on the first line (write a subject line that sounds like a real email someone would actually send, not a report title). Then a blank line. Then the email body. No bullet points. No lists. No headers. Just paragraphs.`,
      messages: [{
        role: 'user',
        content: `Here is this week's CRM data. Use it as anchors for the story — don't repeat it back, tell me what happened:\n\n${context}`,
      }],
    });

    const fullText = response.content.find(b => b.type === 'text')?.text || '';
    const subjectMatch = fullText.match(/^SUBJECT:\s*(.+?)(?:\n|$)/im);
    const subject = subjectMatch
      ? subjectMatch[1].trim()
      : `${periodDisplay} — ${mfr.name}`;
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
