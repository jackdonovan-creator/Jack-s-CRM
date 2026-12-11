// Weekly manufacturer recap: gathers what the agency did for one manufacturer
// in a date range, asks Claude to write the recap email, and stores it as a
// draft that a manager must approve before it is sent.
//
// Pure helpers (date math, schedule checks, context building) take plain data
// so they can be unit-tested without a database.

const Anthropic = require('@anthropic-ai/sdk');

const RECAP_MODEL = 'claude-opus-5-5';

// ── Date helpers ────────────────────────────────────────────────────────────

function isoDate(d) { return d.toISOString().slice(0, 10); }

// Monday of the week containing dateStr (YYYY-MM-DD). Weeks run Monday–Sunday.
function weekStartOf(dateStr) {
  const d = new Date(dateStr + 'T12:00:00Z');
  const day = d.getUTCDay(); // 0 = Sunday
  d.setUTCDate(d.getUTCDate() + (day === 0 ? -6 : 1 - day));
  return isoDate(d);
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return isoDate(d);
}

// Local date, weekday (0 = Sunday) and hour for `now` in an IANA time zone.
function localParts(now, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', hourCycle: 'h23', weekday: 'short',
    }).formatToParts(now).map(p => [p.type, p.value]),
  );
  const weekdays = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: weekdays[parts.weekday],
    hour: Number(parts.hour),
  };
}

// Which weeks should have been auto-drafted by `now`, given the schedule.
// Returns this week once its scheduled day/hour has passed, plus last week
// (in case the server was asleep at the scheduled time).
// scheduleDay uses 1 = Monday … 7 = Sunday.
function dueWeeks(now, { timeZone, scheduleDay, scheduleHour }) {
  const local = localParts(now, timeZone);
  const isoWeekday = local.weekday === 0 ? 7 : local.weekday;
  const thisWeek = weekStartOf(local.date);
  const weeks = [addDays(thisWeek, -7)];
  if (isoWeekday > scheduleDay || (isoWeekday === scheduleDay && local.hour >= scheduleHour)) {
    weeks.push(thisWeek);
  }
  return weeks;
}

// The range a week's recap covers: Monday through the scheduled day.
function recapRangeForWeek(weekStart, scheduleDay) {
  return { date_from: weekStart, date_to: addDays(weekStart, scheduleDay - 1) };
}

function formatShortDate(dateStr) {
  const d = new Date(dateStr + 'T12:00:00Z');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

// ── Data gathering ──────────────────────────────────────────────────────────

function gatherRecapData(db, manufacturerId, dateFrom, dateTo) {
  const mfrProducts = `SELECT id FROM products WHERE manufacturer_id = @mfr`;

  // Calls logged through Recap My Day and the call forms (sales_logs).
  const salesLogs = db.prepare(`
    SELECT sl.id, sl.manufacturer_id, sl.type, sl.stage, sl.outcome, sl.operator_name, sl.presented_to,
      sl.activity_date, sl.notes,
      COALESCE(d.name, sl.distributor_name) AS distributor_name,
      u.name AS rep_name
    FROM sales_logs sl
    LEFT JOIN users u ON u.id = sl.user_id
    LEFT JOIN distributors d ON d.id = sl.distributor_id
    WHERE sl.activity_date BETWEEN @from AND @to
      AND (
        sl.manufacturer_id = @mfr
        OR sl.id IN (
          SELECT slc.sales_log_id FROM sales_log_clients slc
          JOIN sales_log_products slp ON slp.client_id = slc.id
          WHERE slp.product_id IN (${mfrProducts})
        )
      )
    ORDER BY sl.activity_date, sl.id
  `).all({ mfr: manufacturerId, from: dateFrom, to: dateTo });

  const productRows = salesLogs.length ? db.prepare(`
    SELECT slc.sales_log_id, slc.client_name,
      COALESCE(p.name, slp.product_name) AS product_name,
      slp.result, slp.weekly_volume, slp.loss_reason,
      p.manufacturer_id
    FROM sales_log_clients slc
    JOIN sales_log_products slp ON slp.client_id = slc.id
    LEFT JOIN products p ON p.id = slp.product_id
    WHERE slc.sales_log_id IN (${salesLogs.map(() => '?').join(',')})
    ORDER BY slc.client_number, slp.id
  `).all(...salesLogs.map(s => s.id)) : [];

  for (const log of salesLogs) {
    // Keep only this manufacturer's products (or unmatched free-text ones when
    // the whole call was logged against this manufacturer).
    log.products = productRows.filter(r => r.sales_log_id === log.id && (
      r.manufacturer_id === manufacturerId ||
      (r.manufacturer_id == null && log.manufacturer_id === manufacturerId)
    ));
  }

  // Older-style activities tied to this manufacturer's products or deals.
  const activities = db.prepare(`
    SELECT a.id, a.type, a.subject, a.description, a.outcome, a.activity_date,
      acc.name AS account_name,
      c.first_name || ' ' || c.last_name AS contact_name,
      (SELECT GROUP_CONCAT(p.name, ', ') FROM activity_products ap
         JOIN products p ON p.id = ap.product_id
        WHERE ap.activity_id = a.id AND p.manufacturer_id = @mfr) AS products_discussed
    FROM activities a
    LEFT JOIN accounts acc ON acc.id = a.account_id
    LEFT JOIN contacts c ON c.id = a.contact_id
    WHERE a.activity_date BETWEEN @from AND @to
      AND (
        EXISTS (SELECT 1 FROM activity_products ap
                 WHERE ap.activity_id = a.id AND ap.product_id IN (${mfrProducts}))
        OR a.opportunity_id IN (
          SELECT op.opportunity_id FROM opportunity_products op
          WHERE op.product_id IN (${mfrProducts}))
      )
    ORDER BY a.activity_date, a.id
  `).all({ mfr: manufacturerId, from: dateFrom, to: dateTo });

  // Deals on this manufacturer's products. Cases are this manufacturer's SKU
  // lines only, so a multi-line deal doesn't overstate their volume.
  const dealSelect = `
    SELECT o.id, o.title, o.stage, o.expected_close_date, o.notes, o.created_at, o.updated_at,
      acc.name AS account_name,
      SUM(op.quantity) AS mfr_cases,
      GROUP_CONCAT(p.name, ', ') AS products
    FROM opportunities o
    JOIN accounts acc ON acc.id = o.account_id
    JOIN opportunity_products op ON op.opportunity_id = o.id
    JOIN products p ON p.id = op.product_id AND p.manufacturer_id = @mfr
  `;

  const wonThisPeriod = db.prepare(`${dealSelect}
    WHERE o.stage = 'won' AND o.expected_close_date BETWEEN @from AND @to
    GROUP BY o.id ORDER BY mfr_cases DESC
  `).all({ mfr: manufacturerId, from: dateFrom, to: dateTo });

  const lostThisPeriod = db.prepare(`${dealSelect}
    WHERE o.stage = 'lost' AND date(o.updated_at) BETWEEN @from AND @to
    GROUP BY o.id ORDER BY mfr_cases DESC
  `).all({ mfr: manufacturerId, from: dateFrom, to: dateTo });

  const newThisPeriod = db.prepare(`${dealSelect}
    WHERE o.stage NOT IN ('won', 'lost') AND date(o.created_at) BETWEEN @from AND @to
    GROUP BY o.id ORDER BY mfr_cases DESC
  `).all({ mfr: manufacturerId, from: dateFrom, to: dateTo });

  const openPipeline = db.prepare(`${dealSelect}
    WHERE o.stage NOT IN ('won', 'lost')
    GROUP BY o.id ORDER BY o.expected_close_date IS NULL, o.expected_close_date
    LIMIT 10
  `).all({ mfr: manufacturerId });

  const tradeShows = db.prepare(`
    SELECT ts.id, ts.name, ts.show_date, ts.location, d.name AS distributor_name,
      (SELECT GROUP_CONCAT(p.name, ', ') FROM trade_show_products tsp
         JOIN products p ON p.id = tsp.product_id
        WHERE tsp.trade_show_id = ts.id AND p.manufacturer_id = @mfr) AS products_shown
    FROM trade_shows ts
    LEFT JOIN distributors d ON d.id = ts.distributor_id
    WHERE ts.show_date BETWEEN @from AND @to
      AND EXISTS (SELECT 1 FROM trade_show_products tsp
                   WHERE tsp.trade_show_id = ts.id AND tsp.manufacturer_id = @mfr)
    ORDER BY ts.show_date
  `).all({ mfr: manufacturerId, from: dateFrom, to: dateTo });

  return { salesLogs, activities, wonThisPeriod, lostThisPeriod, newThisPeriod, openPipeline, tradeShows };
}

// True when something happened this period worth telling the manufacturer.
// An open pipeline alone isn't news.
function hasNews(data) {
  return data.salesLogs.length + data.activities.length + data.wonThisPeriod.length +
    data.lostThisPeriod.length + data.newThisPeriod.length + data.tradeShows.length > 0;
}

// ── Context for Claude ──────────────────────────────────────────────────────

const LOG_TYPE_LABELS = {
  operator_call: 'Operator call',
  distributor_call: 'Distributor call',
  distributor_presentation: 'Distributor presentation',
  trade_show: 'Trade show',
};

function cases(n) {
  return n ? `${Number(n).toLocaleString('en-US')} cs/yr` : null;
}

function bullet(parts) { return `• ${parts.filter(Boolean).join(' | ')}`; }

function buildRecapContext({ manufacturer, senderName, dateFrom, dateTo, periodLabel, data }) {
  const lines = [
    `FROM: ${senderName}`,
    `TO: ${manufacturer.contact_name ? `${manufacturer.contact_name} at ` : ''}${manufacturer.name}`,
    `PERIOD: ${periodLabel} (${dateFrom} through ${dateTo})`,
  ];

  const section = (title, rows, render) => {
    lines.push('', `--- ${title} (${rows.length}) ---`);
    if (rows.length === 0) lines.push('(none)');
    rows.forEach(r => lines.push(render(r)));
  };

  section('CALLS AND VISITS LOGGED BY REPS', data.salesLogs, l => {
    const out = [bullet([
      l.activity_date,
      LOG_TYPE_LABELS[l.type] || l.type,
      l.rep_name ? `rep: ${l.rep_name}` : null,
      l.operator_name ? `operator: ${l.operator_name}` : null,
      l.distributor_name ? `distributor: ${l.distributor_name}` : null,
      l.presented_to ? `presented to: ${l.presented_to}` : null,
      l.outcome ? `outcome: ${l.outcome.replace('_', ' ')}` : null,
      l.notes ? `notes: ${l.notes}` : null,
    ])];
    (l.products || []).forEach(p => out.push('    ' + bullet([
      p.client_name && p.client_name !== l.operator_name ? p.client_name : null,
      p.product_name,
      p.result.replace('_', ' '),
      p.weekly_volume ? `${p.weekly_volume} cs/week` : null,
      p.loss_reason ? `reason: ${p.loss_reason}` : null,
    ]).trimStart()));
    return out.join('\n');
  });

  section('OTHER LOGGED ACTIVITY', data.activities, a => bullet([
    a.activity_date,
    a.type && a.type.replace(/_/g, ' '),
    a.account_name ? `@ ${a.account_name}` : null,
    a.contact_name && a.contact_name.trim() ? `with ${a.contact_name}` : null,
    a.subject,
    a.outcome ? `outcome: ${a.outcome}` : null,
    a.description ? `notes: ${a.description}` : null,
    a.products_discussed ? `products: ${a.products_discussed}` : null,
  ]));

  const deal = o => bullet([
    o.account_name, o.products, cases(o.mfr_cases),
    o.expected_close_date ? `expected close: ${o.expected_close_date}` : null,
    o.notes ? `notes: ${o.notes}` : null,
  ]);
  section('DEALS WON THIS PERIOD', data.wonThisPeriod, deal);
  section('DEALS LOST THIS PERIOD', data.lostThisPeriod, deal);
  section('NEW DEALS OPENED THIS PERIOD', data.newThisPeriod, deal);
  section('OPEN PIPELINE (soonest expected close first)', data.openPipeline, o => bullet([
    o.account_name, `stage: ${o.stage}`, o.products, cases(o.mfr_cases),
    o.expected_close_date
      ? `expected close: ${o.expected_close_date}${o.expected_close_date < dateFrom ? ' (past due, not yet closed)' : ''}`
      : null,
    o.notes ? `notes: ${o.notes}` : null,
  ]));

  if (data.tradeShows.length) {
    section('TRADE SHOWS', data.tradeShows, t => bullet([
      t.show_date, t.name, t.location,
      t.distributor_name ? `via ${t.distributor_name}` : null,
      t.products_shown ? `products shown: ${t.products_shown}` : null,
    ]));
  }

  const wonCases = data.wonThisPeriod.reduce((s, o) => s + (Number(o.mfr_cases) || 0), 0);
  lines.push('', `TOTAL ANNUAL CASES WON THIS PERIOD: ${wonCases.toLocaleString('en-US')}`);

  return lines.join('\n');
}

// ── Claude ──────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You write the weekly recap email a foodservice sales agency sends to one of the manufacturers it represents. The reader is the manufacturer's sales lead, who has worked with the agency for years. They want to know what the agency did for their brand this week, what it means, and what happens next.

You will get the agency's CRM records for the week. Turn them into a short, warm, plain-spoken email from the sender named in the data.

Accuracy rules. This email goes to a client, so these matter more than style:
- Every fact must come from the CRM records. Never invent names, quotes, reactions, numbers, dates, menus, reasons or plans that are not in the records.
- Use the case figures exactly as given. "cs/yr" figures are annual case volume; "cs/week" figures are weekly volume. Do not convert or add them up yourself except for the stated total.
- Interpretation is welcome when it follows from the records ("two of the three no-sales came down to price"), but don't present guesses as facts.
- If a record is thin, mention it briefly or leave it out. A short email is better than a padded one.
- If there were losses, say so plainly with the reason when one is recorded.

Style:
- Lead with the most important news (wins first, then meaningful progress, then setbacks).
- Name operators, distributors and reps as they appear in the records.
- Group related calls rather than walking through them one by one in date order.
- Paragraphs only. No bullet points, headers or tables. Usually 120 to 250 words.
- End with what's coming next for open deals expected to close in the coming weeks (treat "past due" deals as stalled, not upcoming), and at most one specific ask of the manufacturer if the records suggest one (for example samples or pricing support for a named account). Don't invent an ask.
- Sign off with the sender's name.

Format: first line "SUBJECT: " followed by a subject line that sounds like a real email, then a blank line, then the email body.`;

function parseEmail(text, fallbackSubject) {
  const subjectMatch = text.match(/^\s*SUBJECT:\s*(.+?)\s*(?:\n|$)/i);
  return {
    subject: subjectMatch ? subjectMatch[1] : fallbackSubject,
    body: text.replace(/^\s*SUBJECT:.*(\n+|$)/i, '').trim(),
  };
}

async function writeWithClaude(context) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const response = await client.beta.messages.create({
    model: RECAP_MODEL,
    max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium' },
    // If the model declines, the API retries on a fallback model in the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM_PROMPT,
    messages: [{
      role: 'user',
      content: `Here are this week's CRM records. Write the recap email.\n\n${context}`,
    }],
  });
  if (response.stop_reason === 'refusal') {
    throw new Error('Claude declined to write this recap');
  }
  return response.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
}

// Used when ANTHROPIC_API_KEY isn't set, so the approval flow can still be tried.
function sampleEmail({ manufacturer, senderName, periodLabel, dateTo, data }) {
  const first = (manufacturer.contact_name || manufacturer.name).split(' ')[0];
  const calls = data.salesLogs.length + data.activities.length;
  const wonCases = data.wonThisPeriod.reduce((s, o) => s + (Number(o.mfr_cases) || 0), 0);
  const paras = [`Hi ${first},`, `Here's where things stand for ${manufacturer.name} (${periodLabel}).`];
  if (data.wonThisPeriod.length) {
    paras.push(`We closed ${data.wonThisPeriod.length} deal${data.wonThisPeriod.length === 1 ? '' : 's'} worth ${wonCases.toLocaleString('en-US')} cases a year, led by ${data.wonThisPeriod[0].account_name}.`);
  }
  if (calls) paras.push(`The team logged ${calls} call${calls === 1 ? '' : 's'} on your line this week.`);
  if (data.lostThisPeriod.length) paras.push(`We lost ${data.lostThisPeriod.map(o => o.account_name).join(', ')}.`);
  const next = data.openPipeline.find(o => o.expected_close_date && o.expected_close_date >= dateTo);
  if (next) paras.push(`Next up is ${next.account_name}, expected to close ${next.expected_close_date}.`);
  paras.push(`Thanks,\n${senderName}`);
  paras.push('---\nSAMPLE TEXT: add ANTHROPIC_API_KEY to the server environment to have Claude write this recap from the CRM data.');
  return `SUBJECT: ${manufacturer.name} weekly recap, ${periodLabel}\n\n${paras.join('\n\n')}`;
}

// ── Draft creation ──────────────────────────────────────────────────────────

// Name used to sign agency-wide recaps.
function defaultSenderName(db) {
  if (process.env.RECAP_SENDER_NAME) return process.env.RECAP_SENDER_NAME;
  const u = db.prepare(`SELECT name FROM users WHERE role IN ('manager','ceo')
    ORDER BY CASE role WHEN 'manager' THEN 0 ELSE 1 END, id LIMIT 1`).get();
  return u ? u.name : 'The Sales Team';
}

async function createRecapDraft(db, {
  manufacturerId, userId = null, senderName, dateFrom, dateTo, periodLabel, source = 'manual', data,
}) {
  const manufacturer = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(manufacturerId);
  if (!manufacturer) throw Object.assign(new Error('Manufacturer not found'), { status: 404 });

  const recapData = data || gatherRecapData(db, manufacturer.id, dateFrom, dateTo);
  const label = periodLabel || `Week of ${formatShortDate(dateFrom)}`;
  const context = buildRecapContext({
    manufacturer, senderName, dateFrom, dateTo, periodLabel: label, data: recapData,
  });

  const text = process.env.ANTHROPIC_API_KEY
    ? await writeWithClaude(context)
    : sampleEmail({ manufacturer, senderName, periodLabel: label, dateTo, data: recapData });
  const { subject, body } = parseEmail(text, `${manufacturer.name} recap, ${label}`);

  const result = db.prepare(`
    INSERT INTO email_drafts
      (manufacturer_id, user_id, salesperson_name, to_email, to_name, subject, body,
       week_of, date_to, source, source_data)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    manufacturer.id, userId, senderName,
    manufacturer.contact_email || '', manufacturer.contact_name || manufacturer.name,
    subject, body, dateFrom, dateTo, source, context,
  );
  return result.lastInsertRowid;
}

// Draft a recap for every active manufacturer with news in the range.
// Skips manufacturers that already have a recap for that week (unless it was
// discarded), so running it twice is safe.
async function draftWeeklyRecaps(db, { dateFrom, dateTo, periodLabel, source = 'auto', userId = null } = {}) {
  const senderName = defaultSenderName(db);
  const manufacturers = db.prepare('SELECT id, name FROM manufacturers WHERE active = 1 ORDER BY name').all();
  const created = [];
  const skipped = [];
  const failed = [];

  for (const m of manufacturers) {
    const existing = db.prepare(`
      SELECT id FROM email_drafts
      WHERE manufacturer_id = ? AND week_of = ? AND source = 'auto' AND status != 'discarded'
    `).get(m.id, dateFrom);
    if (existing) { skipped.push({ manufacturer: m.name, reason: 'already drafted' }); continue; }

    const data = gatherRecapData(db, m.id, dateFrom, dateTo);
    if (!hasNews(data)) { skipped.push({ manufacturer: m.name, reason: 'no activity this week' }); continue; }

    try {
      const id = await createRecapDraft(db, {
        manufacturerId: m.id, userId, senderName, dateFrom, dateTo, periodLabel, source: 'auto', data,
      });
      created.push(id);
    } catch (err) {
      console.error(`[recaps] ${m.name}: ${err.message}`);
      failed.push({ manufacturer: m.name, error: err.message });
    }
  }
  return { created, skipped, failed };
}

module.exports = {
  RECAP_MODEL,
  weekStartOf,
  addDays,
  localParts,
  dueWeeks,
  recapRangeForWeek,
  formatShortDate,
  gatherRecapData,
  hasNews,
  buildRecapContext,
  parseEmail,
  defaultSenderName,
  createRecapDraft,
  draftWeeklyRecaps,
};
