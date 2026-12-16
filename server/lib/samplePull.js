// Weekly sample pull list. Every Monday afternoon the office manager gets the
// samples reps need for their calls, so they can be pulled from the sample room
// and bagged by rep and day before the end of the day.
//
// The list covers Tuesday through the following Monday: every planned call is
// pulled the Monday before it. One sample of each product on a call.
//
// Settings (environment variables):
//   SAMPLE_PULL_AUTOSEND  "off" to stop the Monday email (the page still works)
//   SAMPLE_PULL_HOUR      hour on Monday the list goes out, 0-23 (default 13, 1 PM)
//   SAMPLE_PULL_TZ        IANA time zone (default America/Chicago)
//   SAMPLE_PULL_TO        comma-separated recipients (default: office managers' emails)
//   PUBLIC_URL            the CRM's address, for the link in the email

const { weekStartOf, addDays, localParts } = require('./manufacturerRecap');
const { sendMail } = require('./mailer');

const CHECK_EVERY_MS = 15 * 60 * 1000;
const LOCATION_ORDER = ['freezer', 'fridge', 'warehouse', 'missing'];
const LOCATION_LABEL = { freezer: 'Freezer', fridge: 'Fridge', warehouse: 'Warehouse', missing: 'Not in the sample room' };

function config() {
  const raw = process.env.SAMPLE_PULL_HOUR;
  const hour = raw == null || raw === '' ? NaN : Number(raw);
  return {
    enabled: (process.env.SAMPLE_PULL_AUTOSEND || 'on').toLowerCase() !== 'off',
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 13,
    timeZone: process.env.SAMPLE_PULL_TZ || 'America/Chicago',
  };
}

// ── Schema ──────────────────────────────────────────────────────────────────

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sample_pull_runs (
      week_of     TEXT PRIMARY KEY,
      status      TEXT NOT NULL DEFAULT 'sending',
      sent_at     TEXT,
      sent_to     TEXT,
      simulated   INTEGER NOT NULL DEFAULT 0,
      line_count  INTEGER NOT NULL DEFAULT 0,
      sent_by     TEXT
    );
    CREATE TABLE IF NOT EXISTS sample_pull_marks (
      week_of              TEXT NOT NULL,
      sales_log_product_id INTEGER NOT NULL,
      pulled_by            INTEGER,
      pulled_at            TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (week_of, sales_log_product_id)
    );
  `);
}

// ── Pure helpers ────────────────────────────────────────────────────────────

/** Tuesday of the week through the following Monday. */
function pullWindow(weekOf) {
  return { from: addDays(weekOf, 1), to: addDays(weekOf, 7) };
}

/** The Monday whose list is current on `localDate` (a Chicago YYYY-MM-DD). */
function currentWeekOf(localDate) {
  return weekStartOf(localDate);
}

function dayLabel(iso) {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/**
 * Turn call lines into the pull list.
 * lines: [{ line_id, rep_id, rep_name, date, call_id, call_name, manufacturer, product, item_id,
 *           location, on_hand, pulled, pulled_at }]
 * Returns pick (totals per sample room spot, so each item is fetched once) and
 * bags (one per rep per day, calls inside), plus counts.
 */
function buildPullList(lines) {
  const pick = new Map();
  for (const l of lines) {
    const loc = l.item_id ? (l.location || 'warehouse') : 'missing';
    const key = l.item_id ? `i${l.item_id}` : `n${String(l.product).toLowerCase()}`;
    if (!pick.has(key)) {
      pick.set(key, { key, location: loc, product: l.product, manufacturer: l.manufacturer, item_id: l.item_id || null, on_hand: l.item_id ? l.on_hand : null, needed: 0, pulled: 0, reps: new Set(), line_ids: [] });
    }
    const p = pick.get(key);
    p.needed += 1;
    p.line_ids.push(l.line_id);
    if (l.pulled) p.pulled += 1;
    p.reps.add(l.rep_name);
  }
  const pickList = [...pick.values()]
    .map(p => ({ ...p, reps: [...p.reps].sort(), short: p.item_id ? Math.max(0, p.needed - (p.on_hand || 0)) : p.needed }))
    .sort((a, b) => LOCATION_ORDER.indexOf(a.location) - LOCATION_ORDER.indexOf(b.location)
      || a.manufacturer.localeCompare(b.manufacturer) || a.product.localeCompare(b.product));

  const bags = new Map();
  for (const l of lines) {
    const key = `${l.rep_id}|${l.date}`;
    if (!bags.has(key)) bags.set(key, { key, rep_id: l.rep_id, rep_name: l.rep_name, date: l.date, day: dayLabel(l.date), calls: new Map() });
    const bag = bags.get(key);
    if (!bag.calls.has(l.call_id)) bag.calls.set(l.call_id, { call_id: l.call_id, name: l.call_name, lines: [] });
    bag.calls.get(l.call_id).lines.push({
      line_id: l.line_id, product: l.product, manufacturer: l.manufacturer,
      location: l.item_id ? (l.location || 'warehouse') : 'missing', in_room: !!l.item_id,
      pulled: !!l.pulled, pulled_at: l.pulled_at || null, added_after_send: !!l.added_after_send,
    });
  }
  const bagList = [...bags.values()]
    .map(b => {
      const calls = [...b.calls.values()];
      const all = calls.flatMap(c => c.lines);
      return { ...b, calls, items: all.length, pulled: all.filter(x => x.pulled).length, missing: all.filter(x => !x.in_room).length };
    })
    .sort((a, b) => a.rep_name.localeCompare(b.rep_name) || a.date.localeCompare(b.date));

  return {
    pick: pickList,
    bags: bagList,
    totals: {
      items: lines.length,
      pulled: lines.filter(l => l.pulled).length,
      bags: bagList.length,
      reps: new Set(lines.map(l => l.rep_id)).size,
      missing: lines.filter(l => !l.item_id).length,
      short: pickList.filter(p => p.item_id && p.short > 0).length,
    },
  };
}

/** The plain-text email the office manager gets on Monday. */
function pullEmail({ weekOf, list, link, recipientName }) {
  const { from, to } = pullWindow(weekOf);
  const first = String(recipientName || '').split(' ')[0] || 'there';
  const out = [
    `Hi ${first},`,
    `Here are the samples reps need for calls from ${dayLabel(from)} through ${dayLabel(to)}: ${list.totals.items} samples in ${list.totals.bags} bags for ${list.totals.reps} reps. Please pull them and bag them by rep and day before the end of the day.`,
  ];
  if (!list.totals.items) {
    out.push('No samples are needed this week: none of the planned calls have products on them yet.');
  } else {
    out.push('1. PULL (one trip per spot)');
    for (const loc of LOCATION_ORDER) {
      const rows = list.pick.filter(p => p.location === loc);
      if (!rows.length) continue;
      out.push(`${LOCATION_LABEL[loc]}\n` + rows.map(p => {
        let note = '';
        if (loc === 'missing') note = '  (order it or let the reps know)';
        else if (p.short > 0) note = p.on_hand ? `  (only ${p.on_hand} on hand)` : '  (none on hand)';
        return `[ ] ${p.needed} x ${p.product} - ${p.manufacturer}${note}`;
      }).join('\n'));
    }
    out.push('2. BAG (one bag per rep per day, label it with the rep, day and calls)');
    for (const b of list.bags) {
      out.push(`${b.rep_name} - ${b.day}\n` + b.calls.map(c =>
        `  ${c.name}\n` + c.lines.map(l => `    [ ] ${l.product} (${l.manufacturer})${l.in_room ? '' : ' - not in sample room'}`).join('\n'),
      ).join('\n'));
    }
  }
  if (link) out.push(`Check items off as you go: ${link}`);
  out.push('Thank you!');
  return {
    subject: `Sample pull list: ${list.totals.items} samples for ${dayLabel(from)} to ${dayLabel(to)}`,
    text: out.join('\n\n'),
  };
}

// ── Data access ─────────────────────────────────────────────────────────────

function loadLines(db, weekOf) {
  const { from, to } = pullWindow(weekOf);
  const run = db.prepare('SELECT sent_at FROM sample_pull_runs WHERE week_of = ? AND status = ?').get(weekOf, 'sent');
  const rows = db.prepare(`
    SELECT slp.id AS line_id, u.id AS rep_id, u.name AS rep_name, sl.activity_date AS date, sl.id AS call_id,
      COALESCE(sl.operator_name, sl.distributor_name, 'Call') AS call_name,
      COALESCE(pm.name, slc.client_name, m.name, '') AS manufacturer,
      COALESCE(p.name, slp.product_name) AS product,
      slp.product_id, slp.product_name, sl.created_at AS call_created,
      pk.pulled_at
    FROM sales_log_products slp
    JOIN sales_log_clients slc ON slc.id = slp.client_id
    JOIN sales_logs sl ON sl.id = slc.sales_log_id
    JOIN users u ON u.id = sl.user_id
    LEFT JOIN products p ON p.id = slp.product_id
    LEFT JOIN manufacturers pm ON pm.id = p.manufacturer_id
    LEFT JOIN manufacturers m ON m.id = sl.manufacturer_id
    LEFT JOIN sample_pull_marks pk ON pk.week_of = ? AND pk.sales_log_product_id = slp.id
    WHERE sl.stage = 'planning' AND sl.activity_date BETWEEN ? AND ?
      AND COALESCE(p.name, slp.product_name, '') != ''
    ORDER BY u.name, sl.activity_date, sl.id, slc.client_number, slp.id
  `).all(weekOf, from, to);

  const items = db.prepare('SELECT id, product_id, name, location, qty_on_hand FROM sample_items WHERE active = 1').all();
  const byProduct = new Map(items.filter(i => i.product_id).map(i => [i.product_id, i]));
  const byName = new Map(items.map(i => [i.name.toLowerCase(), i]));
  return rows.map(r => {
    const item = (r.product_id && byProduct.get(r.product_id)) || byName.get(String(r.product).toLowerCase());
    return {
      ...r,
      item_id: item?.id || null,
      location: item?.location || null,
      on_hand: item?.qty_on_hand ?? null,
      pulled: !!r.pulled_at,
      added_after_send: !!(run?.sent_at && r.call_created > run.sent_at),
    };
  });
}

function recipients(db) {
  if (process.env.SAMPLE_PULL_TO) {
    return process.env.SAMPLE_PULL_TO.split(',').map(s => s.trim()).filter(Boolean).map(email => ({ email, name: '' }));
  }
  return db.prepare(`SELECT name, email FROM users WHERE role = 'office_manager' ORDER BY id`).all();
}

function getPullList(db, weekOf) {
  const list = buildPullList(loadLines(db, weekOf));
  const run = db.prepare('SELECT * FROM sample_pull_runs WHERE week_of = ?').get(weekOf) || null;
  const to = recipients(db);
  return {
    week_of: weekOf,
    window: pullWindow(weekOf),
    run: run && run.status === 'sent' ? run : null,
    recipients: to.map(r => ({ name: r.name, email: r.email || null })),
    schedule: config(),
    ...list,
  };
}

/** Email the list to the office manager(s). Records the run for the week. */
async function sendPullList(db, weekOf, { sentBy = 'Automatic' } = {}) {
  const list = buildPullList(loadLines(db, weekOf));
  const to = recipients(db);
  const withEmail = to.filter(r => r.email && r.email.includes('@'));
  const link = process.env.PUBLIC_URL ? `${process.env.PUBLIC_URL.replace(/\/$/, '')}/samples/pull-list?week=${weekOf}` : '';
  let simulated = true;
  for (const r of withEmail) {
    const { subject, text } = pullEmail({ weekOf, list, link, recipientName: r.name });
    const res = await sendMail({ to: r.email, subject, text });
    simulated = simulated && res.simulated;
  }
  db.prepare(`INSERT INTO sample_pull_runs (week_of, status, sent_at, sent_to, simulated, line_count, sent_by)
    VALUES (?, 'sent', datetime('now'), ?, ?, ?, ?)
    ON CONFLICT(week_of) DO UPDATE SET status = 'sent', sent_at = excluded.sent_at, sent_to = excluded.sent_to,
      simulated = excluded.simulated, line_count = excluded.line_count, sent_by = excluded.sent_by`)
    .run(weekOf, withEmail.map(r => r.email).join(', '), withEmail.length ? (simulated ? 1 : 0) : 1, list.totals.items, sentBy);
  return { sent_to: withEmail.map(r => r.email), missing_email: to.filter(r => !withEmail.includes(r)).map(r => r.name), simulated: !withEmail.length || simulated };
}

function setPulled(db, weekOf, lineIds, pulled, userId) {
  const ins = db.prepare('INSERT OR IGNORE INTO sample_pull_marks (week_of, sales_log_product_id, pulled_by) VALUES (?, ?, ?)');
  const del = db.prepare('DELETE FROM sample_pull_marks WHERE week_of = ? AND sales_log_product_id = ?');
  db.transaction(() => {
    for (const id of lineIds) pulled ? ins.run(weekOf, id, userId || null) : del.run(weekOf, id);
  })();
}

// ── Monday schedule ─────────────────────────────────────────────────────────

/** The week whose list should go out by `now`, or null. Catches up through Thursday if the server slept. */
function dueWeek(now, { timeZone, hour }) {
  const local = localParts(now, timeZone);
  const wd = local.weekday; // 0 = Sunday
  if (wd === 0 || wd === 6 || wd === 5) return null;
  if (wd === 1 && local.hour < hour) return null;
  return weekStartOf(local.date);
}

let running = false;
async function runDuePull(db, now = new Date()) {
  const cfg = config();
  if (!cfg.enabled || running) return null;
  const weekOf = dueWeek(now, cfg);
  if (!weekOf || db.prepare('SELECT 1 FROM sample_pull_runs WHERE week_of = ?').get(weekOf)) return null;
  running = true;
  try {
    // Claim the week so overlapping checks can't send twice.
    db.prepare(`INSERT INTO sample_pull_runs (week_of, status) VALUES (?, 'sending')`).run(weekOf);
    try {
      const r = await sendPullList(db, weekOf);
      console.log(`[sample-pull] week of ${weekOf}: sent to ${r.sent_to.join(', ') || 'nobody (no office manager email)'}${r.simulated ? ' (simulated)' : ''}`);
      return { week_of: weekOf, ...r };
    } catch (err) {
      db.prepare('DELETE FROM sample_pull_runs WHERE week_of = ?').run(weekOf);
      console.error(`[sample-pull] week of ${weekOf} failed: ${err.message}`);
      return null;
    }
  } finally {
    running = false;
  }
}

function startPullScheduler(db) {
  const cfg = config();
  if (!cfg.enabled) { console.log('[sample-pull] Monday email is off (SAMPLE_PULL_AUTOSEND=off)'); return; }
  console.log(`[sample-pull] pull list goes to the office manager Mondays at ${cfg.hour}:00 ${cfg.timeZone}`);
  const tick = () => runDuePull(db).catch(err => console.error('[sample-pull]', err.message));
  setTimeout(tick, 15 * 1000);
  setInterval(tick, CHECK_EVERY_MS).unref();
}

module.exports = {
  LOCATION_LABEL, config, ensureSchema, pullWindow, currentWeekOf, buildPullList, pullEmail, dueWeek,
  loadLines, getPullList, sendPullList, setPulled, runDuePull, startPullScheduler,
};
