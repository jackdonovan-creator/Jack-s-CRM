const express = require('express');
const router  = express.Router();
const db      = require('../db');
const Anthropic = require('@anthropic-ai/sdk');

// ── Helpers ─────────────────────────────────────────────────────────────────

function fmt(n) { return Number(n || 0).toLocaleString(); }

function getToday() { return new Date().toISOString().slice(0, 10); }

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ── GET list team drafts ─────────────────────────────────────────────────────
router.get('/', (req, res) => {
  const { author_id } = req.query;
  let q = 'SELECT * FROM team_email_drafts WHERE 1=1';
  const params = [];
  if (author_id) { q += ' AND author_id = ?'; params.push(author_id); }
  q += ' ORDER BY generated_at DESC LIMIT 50';
  res.json(db.prepare(q).all(...params));
});

// ── POST generate a team email draft ────────────────────────────────────────
router.post('/generate', async (req, res) => {
  const { author_id, division_id, synopsis, date_from, date_to } = req.body;
  if (!synopsis || !synopsis.trim()) {
    return res.status(400).json({ error: 'synopsis is required' });
  }

  const author = author_id ? db.prepare('SELECT * FROM users WHERE id = ?').get(author_id) : null;
  const authorName = author ? author.name : 'Team Leader';
  const today   = getToday();
  const weekEnd = date_to   || today;
  const weekStart = date_from || addDays(today, -6);
  const nextWeekStart = addDays(today, 1);
  const nextWeekEnd   = addDays(today, 14);

  // ── Gather team members ───────────────────────────────────────────────────
  let repQuery = 'SELECT * FROM users WHERE role = ?';
  const repParams = ['rep'];
  if (division_id) { repQuery += ' AND division_id = ?'; repParams.push(division_id); }
  const reps = db.prepare(repQuery).all(...repParams);
  const repIds = reps.map(r => r.id);
  const idList = repIds.length > 0 ? repIds.join(',') : '0';

  // ── Past-period: sales call logs ──────────────────────────────────────────
  const salesLogs = db.prepare(`
    SELECT sl.activity_date, sl.outcome, sl.operator_name, sl.manufacturer_id,
           u.name as rep_name,
           m.name as manufacturer_name
    FROM sales_logs sl
    JOIN users u ON u.id = sl.user_id
    LEFT JOIN manufacturers m ON m.id = sl.manufacturer_id
    WHERE sl.user_id IN (${idList})
      AND sl.type = 'operator_call'
      AND sl.activity_date >= ? AND sl.activity_date <= ?
    ORDER BY sl.activity_date DESC
    LIMIT 60
  `).all(weekStart, weekEnd);

  // ── Past-period: calls per rep summary ───────────────────────────────────
  const repCallSummary = db.prepare(`
    SELECT u.name as rep_name,
           COUNT(*) as total_calls,
           SUM(CASE WHEN sl.outcome = 'sale' THEN 1 ELSE 0 END) as sales_made
    FROM sales_logs sl
    JOIN users u ON u.id = sl.user_id
    WHERE sl.user_id IN (${idList})
      AND sl.type = 'operator_call'
      AND sl.activity_date >= ? AND sl.activity_date <= ?
    GROUP BY sl.user_id
    ORDER BY total_calls DESC
  `).all(weekStart, weekEnd);

  // ── Recent wins ───────────────────────────────────────────────────────────
  const recentWins = db.prepare(`
    SELECT o.title, o.annual_cases, o.expected_close_date,
           acc.name as account_name,
           GROUP_CONCAT(DISTINCT p.name) as products,
           GROUP_CONCAT(DISTINCT m.name) as manufacturers
    FROM opportunities o
    JOIN accounts acc ON acc.id = o.account_id
    LEFT JOIN opportunity_products op ON op.opportunity_id = o.id
    LEFT JOIN products p ON p.id = op.product_id
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE o.stage = 'won'
      AND o.expected_close_date >= ? AND o.expected_close_date <= ?
    GROUP BY o.id
    ORDER BY o.expected_close_date DESC
    LIMIT 10
  `).all(weekStart, weekEnd);

  // ── Upcoming trade shows ──────────────────────────────────────────────────
  const upcomingShows = db.prepare(`
    SELECT ts.show_date, ts.name, ts.location,
           d.name as distributor_name,
           COUNT(DISTINCT tsa.id) as attendee_count,
           GROUP_CONCAT(DISTINCT m.name) as manufacturers
    FROM trade_shows ts
    LEFT JOIN distributors d ON d.id = ts.distributor_id
    LEFT JOIN trade_show_attendees tsa ON tsa.trade_show_id = ts.id
    LEFT JOIN trade_show_products tsp ON tsp.trade_show_id = ts.id
    LEFT JOIN manufacturers m ON m.id = tsp.manufacturer_id
    WHERE ts.show_date >= ? AND ts.show_date <= ?
    GROUP BY ts.id
    ORDER BY ts.show_date ASC
  `).all(nextWeekStart, nextWeekEnd);

  // ── Open pipeline ─────────────────────────────────────────────────────────
  const pipeline = db.prepare(`
    SELECT o.title, o.annual_cases, o.expected_close_date, o.stage,
           acc.name as account_name,
           GROUP_CONCAT(DISTINCT m.name) as manufacturers
    FROM opportunities o
    JOIN accounts acc ON acc.id = o.account_id
    LEFT JOIN opportunity_products op ON op.opportunity_id = o.id
    LEFT JOIN products p ON p.id = op.product_id
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE o.stage IN ('in_process', 'planning')
    GROUP BY o.id
    ORDER BY o.expected_close_date ASC
    LIMIT 10
  `).all();

  // ── Build context string ──────────────────────────────────────────────────
  const scopeLabel = division_id
    ? (reps[0] ? (db.prepare('SELECT name FROM divisions WHERE id = ?').get(division_id)?.name || 'Division') : 'Division')
    : 'All Divisions';

  const lines = [
    `AUTHOR: ${authorName}`,
    `TEAM SCOPE: ${scopeLabel} (${reps.length} reps: ${reps.map(r => r.name).join(', ')})`,
    `PAST PERIOD: ${weekStart} through ${weekEnd}`,
    `TODAY: ${today}`,
    `NEXT WEEK WINDOW: ${nextWeekStart} through ${nextWeekEnd}`,
    '',
    '--- MANAGER\'S REQUESTED FOCUS ---',
    synopsis.trim(),
    '',
    `--- TEAM CALL SUMMARY (${weekStart}–${weekEnd}) ---`,
  ];

  if (repCallSummary.length > 0) {
    repCallSummary.forEach(r => {
      lines.push(`• ${r.rep_name}: ${fmt(r.total_calls)} calls, ${fmt(r.sales_made)} sales`);
    });
  } else {
    lines.push('(No operator calls logged this period)');
  }

  lines.push('');
  lines.push(`--- INDIVIDUAL CALL LOG HIGHLIGHTS (up to 60 calls) ---`);
  if (salesLogs.length > 0) {
    salesLogs.slice(0, 20).forEach(sl => {
      const parts = [
        sl.activity_date,
        sl.rep_name,
        sl.operator_name ? `→ ${sl.operator_name}` : null,
        sl.manufacturer_name ? `[${sl.manufacturer_name}]` : null,
        sl.outcome === 'sale' ? '✓ SALE' : null,
      ].filter(Boolean);
      lines.push(`• ${parts.join(' | ')}`);
    });
    if (salesLogs.length > 20) lines.push(`  …and ${salesLogs.length - 20} more calls`);
  } else {
    lines.push('(None)');
  }

  if (recentWins.length > 0) {
    lines.push('');
    lines.push(`--- RECENT WINS (${weekStart}–${weekEnd}) ---`);
    recentWins.forEach(w => {
      const parts = [
        w.account_name,
        w.products || null,
        w.annual_cases ? `${fmt(w.annual_cases)} cs/yr` : null,
        w.manufacturers ? `[${w.manufacturers}]` : null,
      ].filter(Boolean);
      lines.push(`• ${parts.join(' | ')}`);
    });
  }

  if (upcomingShows.length > 0) {
    lines.push('');
    lines.push(`--- UPCOMING TRADE SHOWS / EVENTS (next 14 days) ---`);
    upcomingShows.forEach(ts => {
      const parts = [
        ts.show_date,
        ts.name,
        ts.location || null,
        ts.distributor_name ? `via ${ts.distributor_name}` : null,
        ts.attendee_count ? `${ts.attendee_count} attendees expected` : null,
        ts.manufacturers ? `[${ts.manufacturers}]` : null,
      ].filter(Boolean);
      lines.push(`• ${parts.join(' | ')}`);
    });
  } else {
    lines.push('');
    lines.push('--- UPCOMING TRADE SHOWS / EVENTS (next 14 days) ---');
    lines.push('(None scheduled)');
  }

  if (pipeline.length > 0) {
    lines.push('');
    lines.push('--- OPEN PIPELINE (in_process / planning) ---');
    pipeline.forEach(o => {
      const parts = [
        o.account_name,
        o.stage,
        o.annual_cases ? `${fmt(o.annual_cases)} cs/yr potential` : null,
        o.expected_close_date ? `est. close ${o.expected_close_date}` : null,
        o.manufacturers ? `[${o.manufacturers}]` : null,
      ].filter(Boolean);
      lines.push(`• ${parts.join(' | ')}`);
    });
  }

  const context = lines.join('\n');

  // ── Call Claude ───────────────────────────────────────────────────────────
  if (!process.env.ANTHROPIC_API_KEY) {
    // Fallback sample when no API key configured
    const totalCalls = repCallSummary.reduce((s, r) => s + r.total_calls, 0);
    const totalSales = repCallSummary.reduce((s, r) => s + r.sales_made, 0);
    const topRep = repCallSummary[0];
    const subject = `Team Update — Week of ${weekStart}`;
    const body = `Team,

Here's a quick wrap on the week and a look ahead.

${totalCalls > 0
  ? `The team logged ${fmt(totalCalls)} operator calls this week${totalSales > 0 ? `, converting ${fmt(totalSales)} into sales` : ''}. ${topRep ? `${topRep.rep_name} led the charge with ${fmt(topRep.total_calls)} calls.` : ''}`
  : 'It was a lighter week on the call front.'}

${recentWins.length > 0
  ? `Big news on the pipeline — we closed ${recentWins[0].account_name}${recentWins[0].annual_cases ? ` (${fmt(recentWins[0].annual_cases)} cs/yr)` : ''}. Good work to whoever pushed that one across the line.`
  : ''}

Looking ahead, ${upcomingShows.length > 0
  ? `we have ${upcomingShows[0].name} on ${upcomingShows[0].show_date}${upcomingShows[0].location ? ` in ${upcomingShows[0].location}` : ''}. Make sure you're prepped and have your sell sheets in order.`
  : 'no trade shows on the immediate calendar, so next week is all about pushing accounts and closing what\'s in the pipeline.'
}

${synopsis.trim()}

Keep the momentum going.
${authorName}

---
⚠️  SAMPLE EMAIL — Add ANTHROPIC_API_KEY to server/.env to generate real AI-written emails.`;

    const row = db.prepare(`
      INSERT INTO team_email_drafts (author_id, author_name, subject, body, synopsis, scope)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(author_id || null, authorName, subject, body, synopsis.trim(), division_id ? 'division' : 'all');

    return res.status(201).json(db.prepare('SELECT * FROM team_email_drafts WHERE id = ?').get(row.lastInsertRowid));
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  try {
    const response = await anthropic.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 1200,
      thinking: { type: 'adaptive' },
      system: `You are a foodservice sales agency manager or CEO writing an internal team email. Your audience is your own sales reps or managers — people you work with every day. This is NOT a formal report. It is a real, direct, human message from a leader who knows their team.

Your tone should be:
- Direct and energetic — you're a leader, not a memo writer
- Specific — name real numbers, real accounts, real people when the data supports it
- Forward-looking — always tie the past to what happens next
- Honest — acknowledge if the week was tough without being negative

FORMAT: Start with "SUBJECT: " on the first line. Then a blank line. Then the email body. Use short paragraphs. No bullet lists. No section headers. Write like you're sending this from your phone on a Friday afternoon.

The manager has given you a focus/synopsis — use that as your north star. The CRM data gives you the specifics to make it real and grounded.`,
      messages: [{
        role: 'user',
        content: `Here is the CRM data for this team email. Use the focus note as your guide — let the data make it specific:\n\n${context}`,
      }],
    });

    const fullText = response.content.find(b => b.type === 'text')?.text || '';
    const subjectMatch = fullText.match(/^SUBJECT:\s*(.+?)(?:\n|$)/im);
    const subject = subjectMatch ? subjectMatch[1].trim() : `Team Update — Week of ${weekStart}`;
    const body = fullText.replace(/^SUBJECT:.*\n+/im, '').trim();

    const row = db.prepare(`
      INSERT INTO team_email_drafts (author_id, author_name, subject, body, synopsis, scope)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(author_id || null, authorName, subject, body, synopsis.trim(), division_id ? 'division' : 'all');

    res.status(201).json(db.prepare('SELECT * FROM team_email_drafts WHERE id = ?').get(row.lastInsertRowid));
  } catch (err) {
    console.error('Claude API error (team email):', err.message);
    res.status(500).json({ error: `Email generation failed: ${err.message}` });
  }
});

// ── DELETE a draft ───────────────────────────────────────────────────────────
router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM team_email_drafts WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
