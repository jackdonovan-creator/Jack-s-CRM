// Email follow-ups for every role in the Communication Hub.
//
// An email we sent that got no answer comes back as a follow-up once it has
// waited long enough: campaign emails from reps, replies anyone sent from the
// hub, emails written in the hub, sample orders the manufacturer hasn't
// shipped, and new-client prospects that have gone quiet. Responses that came
// in and still have no answer show up too ("waiting on you").
//
// Nothing is sent without the person pressing Send. A follow-up is stored in
// hub_emails, so the next one waits again from that day.

const { sendMail } = require('./mailer');

const MODEL = 'claude-opus-5-5';
const AI_TIMEOUT_MS = 25000;

const WAIT_DAYS = { campaign_email: 3, reply: 3, hub_email: 3, sample_order: 3, prospect: 7 };
const LOOKBACK_DAYS = 45;          // older sends don't come back as follow-ups
const ANSWER_WITHIN_HOURS = 24;    // a response waiting longer than this is overdue
const CALL_AFTER_ATTEMPTS = 2;     // after this many follow-ups, suggest a call
const ACTIVE_PROSPECT_STAGES = ['prospecting', 'contacted', 'meeting', 'proposal', 'negotiating'];

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS hub_emails (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id         INTEGER,
      to_email        TEXT NOT NULL,
      to_name         TEXT,
      subject         TEXT NOT NULL DEFAULT '',
      body            TEXT NOT NULL DEFAULT '',
      account_id      INTEGER,
      contact_id      INTEGER,
      manufacturer_id INTEGER,
      prospect_id     INTEGER,
      kind            TEXT NOT NULL DEFAULT 'new' CHECK(kind IN ('new','followup')),
      ref_source      TEXT,
      ref_id          INTEGER,
      follow_up_days  INTEGER NOT NULL DEFAULT 3,
      simulated       INTEGER NOT NULL DEFAULT 0,
      sent_at         TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_hub_emails_ref ON hub_emails(ref_source, ref_id);
    CREATE INDEX IF NOT EXISTS idx_hub_emails_to ON hub_emails(to_email);
    CREATE TABLE IF NOT EXISTS followup_marks (
      source     TEXT NOT NULL,
      source_id  INTEGER NOT NULL,
      user_id    INTEGER,
      status     TEXT NOT NULL CHECK(status IN ('done','snoozed')),
      until      TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (source, source_id)
    );
  `);
  try { db.exec('ALTER TABLE email_replies ADD COLUMN prospect_id INTEGER'); } catch (_) {}
}

const lower = (s) => String(s || '').trim().toLowerCase();
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';
const has = (db, table) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table));

// ── Gathering what we sent ───────────────────────────────────────────────────

function candidates(db, { userId }) {
  const byUser = (col) => (userId ? `AND ${col} = ${Number(userId)}` : '');
  const since = `datetime('now', '-${LOOKBACK_DAYS} days')`;
  const out = [];

  // Campaign emails a rep sent to an operator.
  for (const r of db.prepare(`
    SELECT ce.id, ce.user_id, ce.to_email, ce.to_name, ce.subject, ce.body, ce.sent_at, ce.account_id, ce.contact_id,
      a.name AS account_name, c.name AS campaign_name, c.manufacturer_id, m.name AS manufacturer_name, co.phone
    FROM campaign_emails ce
    JOIN campaigns c ON c.id = ce.campaign_id
    LEFT JOIN accounts a ON a.id = ce.account_id
    LEFT JOIN manufacturers m ON m.id = c.manufacturer_id
    LEFT JOIN contacts co ON co.id = ce.contact_id
    WHERE ce.status = 'sent' AND ce.sent_at >= ${since} AND ce.to_email != '' ${byUser('ce.user_id')}
  `).all()) {
    out.push({ source: 'campaign_email', source_id: r.id, user_id: r.user_id, to_email: r.to_email, to_name: r.to_name,
      subject: r.subject, body: r.body, sent_at: r.sent_at, account_id: r.account_id, account_name: r.account_name,
      contact_id: r.contact_id, manufacturer_id: r.manufacturer_id, manufacturer_name: r.manufacturer_name, phone: r.phone,
      context: `Campaign: ${r.campaign_name}` });
  }

  // Responses we answered from the hub: did they write back?
  for (const r of db.prepare(`
    SELECT r.*, a.name AS account_name, m.name AS manufacturer_name, co.phone
    FROM email_replies r
    LEFT JOIN accounts a ON a.id = r.account_id
    LEFT JOIN manufacturers m ON m.id = r.manufacturer_id
    LEFT JOIN contacts co ON co.id = r.contact_id
    WHERE r.replied_at IS NOT NULL AND r.replied_at >= ${since} AND r.intent NOT IN ('not_interested') ${byUser('r.user_id')}
  `).all()) {
    out.push({ source: 'reply', source_id: r.id, user_id: r.user_id, to_email: r.from_email, to_name: r.from_name,
      subject: r.reply_subject || `Re: ${r.subject}`, body: r.reply_body, sent_at: r.replied_at, account_id: r.account_id,
      account_name: r.account_name, contact_id: r.contact_id, manufacturer_id: r.manufacturer_id, manufacturer_name: r.manufacturer_name,
      prospect_id: r.prospect_id, phone: r.phone, context: 'Your reply to their email' });
  }

  // Emails written in the hub (not the follow-ups themselves: those extend the original).
  for (const r of db.prepare(`
    SELECT h.*, a.name AS account_name, m.name AS manufacturer_name, co.phone
    FROM hub_emails h
    LEFT JOIN accounts a ON a.id = h.account_id
    LEFT JOIN manufacturers m ON m.id = h.manufacturer_id
    LEFT JOIN contacts co ON co.id = h.contact_id
    WHERE h.kind = 'new' AND h.sent_at >= ${since} ${byUser('h.user_id')}
  `).all()) {
    out.push({ source: 'hub_email', source_id: r.id, user_id: r.user_id, to_email: r.to_email, to_name: r.to_name,
      subject: r.subject, body: r.body, sent_at: r.sent_at, account_id: r.account_id, account_name: r.account_name,
      contact_id: r.contact_id, manufacturer_id: r.manufacturer_id, manufacturer_name: r.manufacturer_name, prospect_id: r.prospect_id,
      phone: r.phone, wait_days: r.follow_up_days, context: 'Email you wrote' });
  }

  // Sample orders the manufacturer hasn't shipped yet.
  if (has(db, 'sample_orders')) {
    for (const r of db.prepare(`
      SELECT o.*, m.name AS manufacturer_name, m.contact_phone AS phone,
        (SELECT COUNT(*) FROM sample_order_lines l WHERE l.order_id = o.id) AS line_count
      FROM sample_orders o JOIN manufacturers m ON m.id = o.manufacturer_id
      WHERE o.status = 'ordered' AND o.sent_at IS NOT NULL AND o.to_email LIKE '%@%' ${byUser('COALESCE(o.approved_by, o.requested_by)')}
    `).all()) {
      out.push({ source: 'sample_order', source_id: r.id, user_id: r.approved_by || r.requested_by, to_email: r.to_email, to_name: r.to_name,
        subject: r.subject, body: r.body, sent_at: r.sent_at, manufacturer_id: r.manufacturer_id, manufacturer_name: r.manufacturer_name,
        phone: r.phone, context: `Sample order, ${r.line_count} item${r.line_count === 1 ? '' : 's'}, not received yet` });
    }
  }

  // New-client prospects that have gone quiet.
  if (has(db, 'bd_prospects')) {
    for (const r of db.prepare(`
      SELECT * FROM bd_prospects
      WHERE stage IN (${ACTIVE_PROSPECT_STAGES.map(s => `'${s}'`).join(',')}) AND contact_email LIKE '%@%' ${byUser('owner_id')}
    `).all()) {
      out.push({ source: 'prospect', source_id: r.id, user_id: r.owner_id, to_email: r.contact_email, to_name: r.contact_name,
        subject: `${r.company} and our Chicago team`, body: '', next_step: r.next_step || '', sent_at: r.last_contact_at || r.created_at,
        prospect_id: r.id, company: r.company, phone: r.contact_phone,
        context: `New client prospect · ${r.stage[0].toUpperCase()}${r.stage.slice(1)}${r.next_step ? ` · Next: ${r.next_step}` : ''}` });
    }
  }
  return out;
}

// ── Deciding what is due ─────────────────────────────────────────────────────

const daysBetween = (from, to = new Date()) => {
  const d = new Date(String(from).replace(' ', 'T') + (String(from).length <= 10 ? 'T12:00:00Z' : 'Z'));
  return Math.floor((to.getTime() - d.getTime()) / 86400000);
};
const addDays = (ts, n) => {
  const d = new Date(String(ts).replace(' ', 'T') + (String(ts).length <= 10 ? 'T12:00:00Z' : 'Z'));
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 19).replace('T', ' ');
};
const nowTs = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

/**
 * Follow-ups for one person (userId) or everyone (no userId).
 * Returns { due, upcoming, waiting_on_you, newsletters }.
 */
function listFollowUps(db, { userId } = {}) {
  const now = nowTs();
  const answered = db.prepare('SELECT MAX(received_at) AS d FROM email_replies WHERE lower(from_email) = ?');
  const followed = db.prepare('SELECT COUNT(*) AS n, MAX(sent_at) AS last FROM hub_emails WHERE ref_source = ? AND ref_id = ?');
  const mark = db.prepare('SELECT * FROM followup_marks WHERE source = ? AND source_id = ?');
  const names = Object.fromEntries(db.prepare('SELECT id, name FROM users').all().map(u => [u.id, u.name]));

  const due = [];
  const upcoming = [];
  for (const c of candidates(db, { userId })) {
    const f = followed.get(c.source, c.source_id);
    const lastTouch = [c.sent_at, f.last].filter(Boolean).sort().pop();
    if (!lastTouch) continue;
    // Any response from them after we wrote (or after our last follow-up) settles it.
    const lastAnswer = answered.get(lower(c.to_email)).d;
    if (lastAnswer && lastAnswer >= c.sent_at && (!f.last || lastAnswer >= f.last)) continue;
    const m = mark.get(c.source, c.source_id);
    if (m?.status === 'done') continue;
    const wait = c.wait_days || WAIT_DAYS[c.source] || 3;
    let dueAt = addDays(lastTouch, wait);
    if (m?.status === 'snoozed' && m.until && m.until > dueAt) dueAt = m.until;
    const item = {
      ...c,
      key: `${c.source}:${c.source_id}`,
      user_name: names[c.user_id] || null,
      last_touch_at: lastTouch,
      days_waiting: Math.max(0, daysBetween(lastTouch)),
      attempts: f.n,
      due_at: dueAt,
      snoozed: m?.status === 'snoozed' && m.until > now,
      suggest_call: f.n >= CALL_AFTER_ATTEMPTS,
      body: String(c.body || '').slice(0, 1200),
    };
    (dueAt <= now ? due : upcoming).push(item);
  }
  due.sort((a, b) => b.days_waiting - a.days_waiting);
  upcoming.sort((a, b) => a.due_at.localeCompare(b.due_at));

  const waiting = db.prepare(`
    SELECT r.id, r.user_id, r.from_name, r.from_email, r.subject, r.summary, r.intent, r.received_at, a.name AS account_name, m.name AS manufacturer_name
    FROM email_replies r LEFT JOIN accounts a ON a.id = r.account_id LEFT JOIN manufacturers m ON m.id = r.manufacturer_id
    WHERE r.status = 'new' AND r.intent NOT IN ('out_of_office', 'other', 'not_interested') AND r.received_at <= datetime('now', '-${ANSWER_WITHIN_HOURS} hours')
      ${userId ? `AND r.user_id = ${Number(userId)}` : ''}
    ORDER BY r.received_at
  `).all().map(r => ({ ...r, user_name: names[r.user_id] || null, days_waiting: Math.max(1, daysBetween(r.received_at)) }));

  return { due, upcoming, waiting_on_you: waiting, newsletters: userId ? newsletterGaps(db, userId) : [] };
}

/** Marketing (and whoever sent it): newsletters whose operators haven't had the rep's email yet. */
function newsletterGaps(db, userId) {
  if (!has(db, 'newsletters')) return [];
  const user = db.prepare('SELECT role FROM users WHERE id = ?').get(userId);
  if (!user || !['marketing', 'ceo', 'client_manager'].includes(user.role)) return [];
  let nlLib;
  try { nlLib = require('./newsletters'); } catch (_) { return []; }
  const rows = db.prepare(`SELECT id FROM newsletters WHERE status = 'sent' AND sent_at >= datetime('now', '-${LOOKBACK_DAYS} days') ORDER BY sent_at DESC`).all();
  const out = [];
  for (const { id } of rows) {
    const d = nlLib.detail(db, id);
    if (!d) continue;
    const missing = Math.max(0, d.pairing.with_rep - d.pairing.rep_sent);
    if (missing > 0) {
      out.push({ id: d.id, title: d.title, sent_at: d.sent_at, operators: d.counts.operators, with_rep: d.pairing.with_rep,
        rep_sent: d.pairing.rep_sent, rep_drafted: d.pairing.rep_drafted, missing });
    }
  }
  return out;
}

// ── Team view for managers and the CEO ───────────────────────────────────────

function teamFollowUps(db, viewerId) {
  const viewer = db.prepare('SELECT id, role, division_id FROM users WHERE id = ?').get(viewerId);
  if (!viewer || !['manager', 'ceo'].includes(viewer.role)) return [];
  const people = viewer.role === 'ceo'
    ? db.prepare('SELECT id, name, role FROM users WHERE id != ? ORDER BY name').all(viewer.id)
    : db.prepare("SELECT id, name, role FROM users WHERE id != ? AND role = 'rep' AND (division_id = ? OR ? IS NULL) ORDER BY name")
      .all(viewer.id, viewer.division_id, viewer.division_id);
  const all = listFollowUps(db, {});
  return people.map(p => {
    const due = all.due.filter(i => i.user_id === p.id);
    const waiting = all.waiting_on_you.filter(i => i.user_id === p.id);
    return {
      user_id: p.id, name: p.name, role: p.role,
      waiting_on_them: waiting.length,
      oldest_waiting_days: waiting.reduce((m, w) => Math.max(m, w.days_waiting), 0),
      follow_ups_due: due.length,
      items: [...waiting.map(w => ({ type: 'waiting', ...w })), ...due.map(d => ({ type: 'due', ...d }))].slice(0, 30),
    };
  }).filter(p => p.waiting_on_them || p.follow_ups_due || viewer.role === 'manager')
    .sort((a, b) => (b.waiting_on_them + b.follow_ups_due) - (a.waiting_on_them + a.follow_ups_due) || a.name.localeCompare(b.name));
}

// ── Drafting and sending a follow-up ─────────────────────────────────────────

function findItem(db, key) {
  const [source, id] = String(key || '').split(':');
  const c = candidates(db, {}).find(x => x.source === source && String(x.source_id) === id);
  if (!c) throw new Error('That email is no longer waiting on a follow-up');
  const f = db.prepare('SELECT COUNT(*) AS n FROM hub_emails WHERE ref_source = ? AND ref_id = ?').get(source, Number(id));
  return { ...c, attempts: f.n };
}

function draftByRules(item, senderName) {
  const hi = `Hi ${firstName(item.to_name)},`;
  const sign = `Thanks,\n${senderName || ''}`.trim();
  const reSubject = /^re:/i.test(item.subject || '') ? item.subject : `Re: ${item.subject || 'my last note'}`;
  const again = item.attempts > 0 ? 'Circling back one more time' : 'Just following up';
  let line;
  if (item.source === 'sample_order') {
    line = `Checking on the sample order we sent on ${String(item.sent_at).slice(0, 10)}. We haven't received it yet. Could you confirm a ship date or a tracking number?`;
  } else if (item.source === 'prospect') {
    line = `${again} on representing ${item.company} with Chicago-area operators and distributors. Do you have 20 minutes this week or next to talk about next steps?`;
    return { subject: `Following up: ${item.company} in Chicago`, body: `${hi}\n\n${line}\n\n${sign}`, drafted_by: 'rules' };
  } else if (item.source === 'reply') {
    line = `${again} on my last note. Let me know if you have any questions, or a good time for me to stop by.`;
  } else if (item.account_id) {
    const about = item.manufacturer_name ? ` about ${String(item.manufacturer_name).replace(/\.+$/, '')}` : '';
    line = `${again} on my email${about}. Happy to drop off samples or stop by for a few minutes if that's easier. What works for you?`;
  } else {
    line = `${again} on my note below. Let me know what works for you, or if it's easier to talk it through by phone.`;
  }
  return { subject: reSubject, body: `${hi}\n\n${line}\n\n${sign}`, drafted_by: 'rules' };
}

function extractJson(text) {
  const clean = String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  return JSON.parse(start >= 0 ? clean.slice(start, end + 1) : clean);
}

async function draftFollowUp(db, client, key, { userId } = {}) {
  const item = findItem(db, key);
  const sender = userId ? db.prepare('SELECT name, role FROM users WHERE id = ?').get(userId) : null;
  const fallback = draftByRules(item, sender?.name);
  if (!client) return fallback;
  try {
    const message = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 1200,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: 'You write short, friendly, plain-text follow-up emails for people at a foodservice sales agency (a broker that represents food manufacturers, called "clients", to restaurant operators and distributors). No markdown, no placeholders in brackets, under 90 words. Reply with JSON only.',
      messages: [{ role: 'user', content:
        `Sender: ${sender?.name || 'the agency'} (${sender?.role || 'staff'})\nTo: ${item.to_name || ''} <${item.to_email}>\n` +
        `About: ${item.context}${item.account_name ? `; operator ${item.account_name}` : ''}${item.manufacturer_name ? `; client ${item.manufacturer_name}` : ''}\n` +
        `Sent ${String(item.sent_at).slice(0, 10)}, no answer yet. Follow-ups already sent: ${item.attempts}.\n` +
        `Original subject: ${item.subject}\n${item.next_step ? `Planned next step: ${item.next_step}\n` : ''}Original email:\n${String(item.body || '(not stored)').slice(0, 3000)}\n\n` +
        `Write a polite follow-up that is easy to answer in one line. Return {"subject": "...", "body": "..."}` }],
    }, { timeout: AI_TIMEOUT_MS, maxRetries: 0 });
    if (message.stop_reason === 'refusal') return fallback;
    const j = extractJson((message.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n'));
    if (!j.body) return fallback;
    return { subject: String(j.subject || fallback.subject), body: String(j.body), drafted_by: 'claude' };
  } catch (err) {
    console.warn('[followups] Claude draft failed, using template:', err.message);
    return fallback;
  }
}

async function sendFollowUp(db, key, { userId, subject, body, send = sendMail }) {
  if (!String(body || '').trim()) throw new Error('Write the follow-up first');
  const item = findItem(db, key);
  const result = await send({ to: item.to_email, subject, text: body });
  db.prepare(`INSERT INTO hub_emails (user_id, to_email, to_name, subject, body, account_id, contact_id, manufacturer_id, prospect_id,
      kind, ref_source, ref_id, simulated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'followup', ?, ?, ?)`)
    .run(userId || item.user_id || null, lower(item.to_email), item.to_name || null, subject, body, item.account_id || null,
      item.contact_id || null, item.manufacturer_id || null, item.prospect_id || null, item.source, item.source_id, result.simulated ? 1 : 0);
  db.prepare('DELETE FROM followup_marks WHERE source = ? AND source_id = ?').run(item.source, item.source_id);
  if (item.prospect_id && has(db, 'bd_prospects')) {
    db.prepare("UPDATE bd_prospects SET last_contact_at = date('now'), updated_at = datetime('now') WHERE id = ?").run(item.prospect_id);
  }
  return { key, simulated: result.simulated, attempts: item.attempts + 1, to_email: item.to_email };
}

/** Done (no follow-up needed) or snooze for N days. */
function markFollowUp(db, key, { userId, status, days = 3 }) {
  const [source, id] = String(key || '').split(':');
  if (!source || !Number(id)) throw new Error('Unknown follow-up');
  if (status === 'open') {
    db.prepare('DELETE FROM followup_marks WHERE source = ? AND source_id = ?').run(source, Number(id));
    return { key, status };
  }
  if (!['done', 'snoozed'].includes(status)) throw new Error('status must be done, snoozed or open');
  const until = status === 'snoozed' ? addDays(nowTs(), Math.max(1, Math.min(60, Number(days) || 3))) : null;
  db.prepare(`INSERT INTO followup_marks (source, source_id, user_id, status, until) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(source, source_id) DO UPDATE SET user_id = excluded.user_id, status = excluded.status, until = excluded.until, created_at = datetime('now')`)
    .run(source, Number(id), userId || null, status, until);
  return { key, status, until };
}

// ── Writing a new email from the hub ─────────────────────────────────────────

async function composeEmail(db, { userId, to_email, to_name, subject, body, account_id, contact_id, manufacturer_id, prospect_id, follow_up_days, send = sendMail }) {
  const to = lower(to_email);
  if (!/^[^\s@]+@[^\s@]+$/.test(to)) throw new Error('Enter a valid email address');
  if (!String(subject || '').trim() || !String(body || '').trim()) throw new Error('Add a subject and a message');
  const result = await send({ to, subject, text: body });
  const days = Math.max(1, Math.min(30, Number(follow_up_days) || 3));
  const id = db.prepare(`INSERT INTO hub_emails (user_id, to_email, to_name, subject, body, account_id, contact_id, manufacturer_id, prospect_id,
      follow_up_days, simulated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(userId || null, to, to_name || null, subject, body, account_id || null, contact_id || null, manufacturer_id || null,
      prospect_id || null, days, result.simulated ? 1 : 0).lastInsertRowid;
  if (prospect_id && has(db, 'bd_prospects')) {
    db.prepare("UPDATE bd_prospects SET last_contact_at = date('now'), updated_at = datetime('now') WHERE id = ?").run(prospect_id);
  }
  return { id, simulated: result.simulated, follow_up_on: addDays(nowTs(), days).slice(0, 10) };
}

/** People you can email from the hub: operator contacts, client contacts, prospects. */
function searchRecipients(db, q) {
  const term = `%${lower(q)}%`;
  if (lower(q).length < 2) return [];
  const contacts = db.prepare(`
    SELECT co.id AS contact_id, co.first_name || ' ' || co.last_name AS name, co.email, co.title, a.id AS account_id, a.name AS org
    FROM contacts co LEFT JOIN accounts a ON a.id = co.account_id
    WHERE co.email LIKE '%@%' AND (lower(co.first_name || ' ' || co.last_name) LIKE ? OR lower(co.email) LIKE ? OR lower(a.name) LIKE ?)
    LIMIT 8`).all(term, term, term).map(r => ({ ...r, type: 'operator' }));
  const clients = db.prepare(`
    SELECT id AS manufacturer_id, contact_name AS name, contact_email AS email, name AS org
    FROM manufacturers WHERE contact_email LIKE '%@%' AND (lower(name) LIKE ? OR lower(contact_name) LIKE ? OR lower(contact_email) LIKE ?)
    LIMIT 6`).all(term, term, term).map(r => ({ ...r, type: 'client' }));
  const prospects = has(db, 'bd_prospects') ? db.prepare(`
    SELECT id AS prospect_id, contact_name AS name, contact_email AS email, contact_title AS title, company AS org
    FROM bd_prospects WHERE contact_email LIKE '%@%' AND (lower(company) LIKE ? OR lower(contact_name) LIKE ? OR lower(contact_email) LIKE ?)
    LIMIT 6`).all(term, term, term).map(r => ({ ...r, type: 'prospect' })) : [];
  return [...contacts, ...clients, ...prospects];
}

/** Counts for the hub badge. */
function followUpCounts(db, userId) {
  const f = listFollowUps(db, { userId });
  return { followups_due: f.due.length, waiting_overdue: f.waiting_on_you.length, newsletter_gaps: f.newsletters.length };
}

module.exports = {
  WAIT_DAYS, LOOKBACK_DAYS, ensureSchema, listFollowUps, teamFollowUps, draftByRules, draftFollowUp, sendFollowUp,
  markFollowUp, composeEmail, searchRecipients, followUpCounts,
};
