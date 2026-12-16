// Communication Hub: responses that come back to emails we sent (campaign
// emails, weekly manufacturer recaps, or any customer/manufacturer contact),
// Claude-drafted answers to them, and a rep's own activity report.
//
// A response is stored, read and answered here. Nothing is ever sent without
// the rep pressing Send, and without SMTP_* settings a send is only logged.

const { sendMail } = require('./mailer');

const MODEL = 'claude-opus-5-5';
const AI_TIMEOUT_MS = 25000;

const INTENTS = {
  interested:     'Interested',
  sample_request: 'Wants samples',
  order:          'Order / volume',
  question:       'Has a question',
  not_interested: 'Not interested',
  out_of_office:  'Out of office',
  other:          'FYI',
};

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS email_replies (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id           INTEGER,
      from_email        TEXT NOT NULL DEFAULT '',
      from_name         TEXT NOT NULL DEFAULT '',
      subject           TEXT NOT NULL DEFAULT '',
      body              TEXT NOT NULL DEFAULT '',
      kind              TEXT NOT NULL DEFAULT 'customer' CHECK(kind IN ('customer','manufacturer','other')),
      account_id        INTEGER,
      contact_id        INTEGER,
      manufacturer_id   INTEGER,
      campaign_id       INTEGER,
      campaign_email_id INTEGER,
      email_draft_id    INTEGER,
      intent            TEXT NOT NULL DEFAULT 'other',
      summary           TEXT,
      suggested_action  TEXT,
      status            TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','handled','archived')),
      reply_subject     TEXT,
      reply_body        TEXT,
      replied_at        TEXT,
      reply_simulated   INTEGER,
      received_at       TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL,
      FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
      FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE SET NULL,
      FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE SET NULL
    )
  `);
}

const tableExists = (db, name) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name));

const bare = (s) => {
  const m = String(s || '').match(/[^\s<>"']+@[^\s<>"']+/);
  return m ? m[0].toLowerCase() : '';
};
const displayName = (s) => {
  const m = String(s || '').match(/^\s*"?([^"<]+?)"?\s*</);
  return m ? m[1].trim() : '';
};

// ── Reading a response without Claude ────────────────────────────────────────

function classifyByRules(subject, body) {
  const t = `${subject || ''}\n${body || ''}`.toLowerCase();
  let intent = 'other';
  if (/out of (the )?office|\booo\b|away until|on vacation|auto.?reply/.test(t)) intent = 'out_of_office';
  else if (/not interested|no thanks|no thank you|unsubscribe|remove me|stop sending|pass for now|not a fit/.test(t)) intent = 'not_interested';
  else if (/sample|try (it|some|a case)|taste|tasting kit/.test(t)) intent = 'sample_request';
  else if (/\border\b|place an order|cases? (a|per) week|cs\/wk|ship|add (it|them) to/.test(t)) intent = 'order';
  else if (/interested|sounds (good|great)|love to|let'?s (set|do|talk)|come by|stop by|demo|set up a|book/.test(t)) intent = 'interested';
  else if (/\?|price|pricing|how much|what (is|are)|do you have|lead time/.test(t)) intent = 'question';

  const first = String(body || '').split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim();
  const summary = first.length > 160 ? `${first.slice(0, 157)}…` : first;
  const action = {
    interested: 'Reply to set a time, then add the visit to My Week.',
    sample_request: 'Pull samples from the sample room and confirm a drop-off day.',
    order: 'Confirm the volume and distributor, then update the deal in Pipeline.',
    question: 'Answer the question.',
    not_interested: 'Thank them and close the loop. No follow-up needed.',
    out_of_office: 'Nothing to do now. Check back when they return.',
    other: 'Read and file.',
  }[intent];
  return { intent, summary, suggested_action: action };
}

function extractJson(text) {
  const clean = String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  return JSON.parse(start >= 0 ? clean.slice(start, end + 1) : clean);
}

async function askClaude(client, system, prompt, maxTokens = 1500) {
  const message = await client.beta.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'low' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system,
    messages: [{ role: 'user', content: prompt }],
  }, { timeout: AI_TIMEOUT_MS, maxRetries: 0 });
  if (message.stop_reason === 'refusal') throw new Error('Claude declined');
  return (message.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
}

async function classify(client, { subject, body, context }) {
  const fallback = classifyByRules(subject, body);
  if (!client) return fallback;
  try {
    const text = await askClaude(client,
      'You read email responses that customers (restaurant operators) and manufacturers send to a foodservice sales rep. Reply with JSON only.',
      `Context: ${context || 'unknown sender'}\nSubject: ${subject}\n\n${String(body).slice(0, 4000)}\n\n` +
      `Return {"intent": one of ${Object.keys(INTENTS).join('|')}, "summary": "one sentence, under 25 words, what they said", ` +
      `"suggested_action": "one short sentence: the rep's next step"}`, 600);
    const j = extractJson(text);
    return {
      intent: INTENTS[j.intent] ? j.intent : fallback.intent,
      summary: String(j.summary || fallback.summary).slice(0, 300),
      suggested_action: String(j.suggested_action || fallback.suggested_action).slice(0, 300),
    };
  } catch (err) {
    console.warn('[comms] Claude classify failed, using rules:', err.message);
    return fallback;
  }
}

// ── Matching an inbound email to what we sent ────────────────────────────────

/**
 * If an inbound email comes from someone we know (a contact, a manufacturer, or
 * the address of something we sent), store it as a response for the right rep
 * and return it. Returns null for strangers so the caller can handle it.
 */
async function captureReply(db, client, { from, to, subject = '', body = '', receivedAt } = {}) {
  const email = bare(from);
  if (!email || !String(body || subject).trim()) return null;

  const ce = db.prepare(`SELECT * FROM campaign_emails WHERE lower(to_email) = ? AND status = 'sent' ORDER BY sent_at DESC LIMIT 1`).get(email);
  const ed = db.prepare(`SELECT * FROM email_drafts WHERE lower(to_email) = ? AND status = 'sent' ORDER BY sent_at DESC LIMIT 1`).get(email);
  const contact = db.prepare('SELECT * FROM contacts WHERE lower(email) = ? LIMIT 1').get(email);
  const mfr = db.prepare('SELECT * FROM manufacturers WHERE lower(contact_email) = ? LIMIT 1').get(email);
  // Emails written or followed up in the hub, sample orders, and new-client prospects.
  const he = tableExists(db, 'hub_emails') ? db.prepare('SELECT * FROM hub_emails WHERE lower(to_email) = ? ORDER BY sent_at DESC LIMIT 1').get(email) : null;
  const so = tableExists(db, 'sample_orders') ? db.prepare(`SELECT * FROM sample_orders WHERE lower(to_email) = ? AND sent_at IS NOT NULL
    AND sent_at >= datetime('now', '-30 days') ORDER BY sent_at DESC LIMIT 1`).get(email) : null;
  const prospect = tableExists(db, 'bd_prospects') ? db.prepare('SELECT * FROM bd_prospects WHERE lower(contact_email) = ? LIMIT 1').get(email) : null;
  if (!ce && !ed && !contact && !mfr && !he && !so && !prospect) return null;

  const accountId = ce?.account_id || contact?.account_id || he?.account_id || null;
  const manufacturerId = ed?.manufacturer_id || mfr?.id || he?.manufacturer_id || so?.manufacturer_id || null;
  const prospectId = prospect?.id || he?.prospect_id || null;
  const kind = accountId ? 'customer' : manufacturerId ? 'manufacturer' : 'other';

  // Most recent campaign this account received, when the reply isn't tied to a specific email.
  let campaignId = ce?.campaign_id || null;
  if (!campaignId && accountId) {
    campaignId = db.prepare(`SELECT campaign_id FROM campaign_recipients WHERE account_id = ? ORDER BY sent_at DESC LIMIT 1`).get(accountId)?.campaign_id || null;
  }

  const userId = ownerFor(db, { to, ce, ed, he, so, prospect, accountId });
  const account = accountId ? db.prepare('SELECT name FROM accounts WHERE id = ?').get(accountId) : null;
  const context = [
    account && `operator ${account.name}`,
    manufacturerId && `manufacturer ${db.prepare('SELECT name FROM manufacturers WHERE id = ?').get(manufacturerId)?.name}`,
    prospect && `${prospect.company}, a manufacturer we are working to sign as a new client`,
    so && 'replying to our sample order',
    ed && 'replying to our weekly recap',
    campaignId && 'replying to a campaign email',
  ].filter(Boolean).join(', ');
  const read = await classify(client, { subject, body, context });

  const fromName = displayName(from)
    || (contact ? `${contact.first_name} ${contact.last_name}` : '')
    || (mfr?.contact_name || '') || (prospect?.contact_name || '')
    || ce?.to_name || ed?.to_name || he?.to_name || email;

  const id = db.prepare(`
    INSERT INTO email_replies (user_id, from_email, from_name, subject, body, kind, account_id, contact_id, manufacturer_id,
      campaign_id, campaign_email_id, email_draft_id, intent, summary, suggested_action, received_at${prospectId ? ', prospect_id' : ''})
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now'))${prospectId ? ', ?' : ''})
  `).run(userId, email, fromName, String(subject).slice(0, 500), String(body).slice(0, 20000), kind, accountId,
    contact?.id || ce?.contact_id || he?.contact_id || null, manufacturerId, campaignId, ce?.id || null, ed?.id || null,
    read.intent, read.summary, read.suggested_action, receivedAt || null, ...(prospectId ? [prospectId] : [])).lastInsertRowid;
  return getReply(db, id);
}

/** Who should answer: whoever sent the original, else the rep who last called on the account, else the manager. */
function ownerFor(db, { to, ce, ed, he, so, prospect, accountId }) {
  for (const addr of String(to || '').split(',').map(bare).filter(Boolean)) {
    const u = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(addr);
    if (u) return u.id;
  }
  // Whoever wrote to them last from the hub, then the original sender.
  const latest = [ce && { at: ce.sent_at, user: ce.user_id }, he && { at: he.sent_at, user: he.user_id }]
    .filter(x => x && x.user).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  if (latest) return latest.user;
  if (so && (so.approved_by || so.requested_by)) return so.approved_by || so.requested_by;
  if (prospect?.owner_id) return prospect.owner_id;
  if (ed?.user_id) return ed.user_id;
  if (ed?.approved_by) return ed.approved_by;
  if (accountId) {
    const rep = db.prepare(`
      SELECT sl.user_id FROM sales_logs sl JOIN accounts a ON lower(a.name) = lower(sl.operator_name)
      WHERE a.id = ? AND sl.user_id IS NOT NULL ORDER BY sl.activity_date DESC LIMIT 1
    `).get(accountId);
    if (rep) return rep.user_id;
  }
  return db.prepare("SELECT id FROM users WHERE role = 'manager' ORDER BY id LIMIT 1").get()?.id || null;
}

// ── Reading and answering ────────────────────────────────────────────────────

const REPLY_SELECT = `
  SELECT r.*, a.name AS account_name, m.name AS manufacturer_name, c.name AS campaign_name, u.name AS user_name,
    co.title AS contact_title, co.phone AS contact_phone
  FROM email_replies r
  LEFT JOIN accounts a ON a.id = r.account_id
  LEFT JOIN manufacturers m ON m.id = r.manufacturer_id
  LEFT JOIN campaigns c ON c.id = r.campaign_id
  LEFT JOIN users u ON u.id = r.user_id
  LEFT JOIN contacts co ON co.id = r.contact_id
`;

function withLabel(row) {
  return row ? { ...row, intent_label: INTENTS[row.intent] || INTENTS.other } : null;
}

function getReply(db, id) {
  return withLabel(db.prepare(`${REPLY_SELECT} WHERE r.id = ?`).get(id));
}

function listReplies(db, { userId, status } = {}) {
  const where = [];
  const params = [];
  if (userId) { where.push('r.user_id = ?'); params.push(userId); }
  if (status === 'open') where.push("r.status = 'new'");
  else if (status) { where.push('r.status = ?'); params.push(status); }
  return db.prepare(`${REPLY_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY r.received_at DESC LIMIT 200`)
    .all(...params).map(withLabel);
}

function draftByRules(reply, repName) {
  const first = (reply.from_name || '').split(' ')[0] || 'there';
  const lines = {
    interested: 'Thanks for getting back to me. I would love to come by. Does Tuesday or Thursday next week work for a quick visit?',
    sample_request: 'Happy to get samples to you. I will pull them from our sample room and can drop them off this week. What day works best for your chef?',
    order: 'Great news, thank you. Let me confirm the volume and which distributor you would like it to come through, and I will get it set up.',
    question: 'Good question. Let me get you the details and I will follow up shortly.',
    not_interested: 'Understood, and thanks for letting me know. I will keep you posted if anything changes that might be a better fit.',
    out_of_office: 'Thanks, I will follow up when you are back.',
    other: 'Thanks for the note.',
  }[reply.intent] || 'Thanks for the note.';
  const subject = /^re:/i.test(reply.subject) ? reply.subject : `Re: ${reply.subject || ''}`.trim();
  return { subject, body: `Hi ${first},\n\n${lines}\n\nThanks,\n${repName || ''}`.trim(), drafted_by: 'rules' };
}

async function draftReply(db, client, id, { repName } = {}) {
  const reply = getReply(db, id);
  if (!reply) throw new Error('Response not found');
  const fallback = draftByRules(reply, repName);
  if (!client) return fallback;
  try {
    const about = [reply.account_name && `operator: ${reply.account_name}`, reply.manufacturer_name && `manufacturer: ${reply.manufacturer_name}`,
      reply.campaign_name && `in response to our campaign "${reply.campaign_name}"`].filter(Boolean).join('; ');
    const text = await askClaude(client,
      'You write short, warm, plain-text email replies for a foodservice sales rep at a broker agency. No markdown, no placeholders in brackets. Under 120 words. Reply with JSON only.',
      `From: ${reply.from_name} <${reply.from_email}> (${about || 'contact'})\nSubject: ${reply.subject}\n\n${reply.body.slice(0, 4000)}\n\n` +
      `Write the rep's reply, signed "${repName || 'the rep'}". Return {"subject": "...", "body": "..."}`, 1200);
    const j = extractJson(text);
    if (!j.body) return fallback;
    return { subject: String(j.subject || fallback.subject), body: String(j.body), drafted_by: 'claude' };
  } catch (err) {
    console.warn('[comms] Claude reply draft failed, using template:', err.message);
    return fallback;
  }
}

async function sendReply(db, id, { subject, body }) {
  const reply = getReply(db, id);
  if (!reply) throw new Error('Response not found');
  if (!String(body || '').trim()) throw new Error('Write a reply first');
  const result = await sendMail({ to: reply.from_email, subject, text: body });
  db.prepare(`UPDATE email_replies SET status = 'handled', reply_subject = ?, reply_body = ?, replied_at = datetime('now'), reply_simulated = ? WHERE id = ?`)
    .run(subject, body, result.simulated ? 1 : 0, id);
  return { ...getReply(db, id), simulated: result.simulated };
}

// ── Hub summary and campaign response rates ──────────────────────────────────

function hubSummary(db, userId) {
  const one = (sql, ...p) => db.prepare(sql).get(...p).n;
  let follow = { followups_due: 0, waiting_overdue: 0, newsletter_gaps: 0 };
  try { if (tableExists(db, 'hub_emails')) follow = require('./followups').followUpCounts(db, userId); } catch (e) { console.warn('[comms] follow-up counts:', e.message); }
  return {
    ...follow,
    responses_new: one("SELECT COUNT(*) AS n FROM email_replies WHERE user_id = ? AND status = 'new'", userId),
    recaps_to_review: one("SELECT COUNT(*) AS n FROM recap_inbox WHERE user_id = ? AND status IN ('parsing','ready','failed')", userId),
    campaign_drafts: one("SELECT COUNT(*) AS n FROM campaign_emails WHERE user_id = ? AND status = 'draft'", userId),
    recap_drafts: one("SELECT COUNT(*) AS n FROM email_drafts WHERE status = 'draft' AND user_id = ?", userId),
    campaigns_active: one("SELECT COUNT(*) AS n FROM campaigns WHERE status IN ('draft','scheduled')"),
  };
}

function campaignResponses(db) {
  return db.prepare(`
    SELECT c.id, c.name, c.status, c.sent_date,
      (SELECT COUNT(*) FROM campaign_recipients cr WHERE cr.campaign_id = c.id) +
      (SELECT COUNT(*) FROM campaign_emails ce WHERE ce.campaign_id = c.id AND ce.status = 'sent') AS sent,
      (SELECT COUNT(*) FROM campaign_recipients cr WHERE cr.campaign_id = c.id AND cr.status = 'opened') AS opened,
      (SELECT COUNT(*) FROM email_replies r WHERE r.campaign_id = c.id) AS responses,
      (SELECT COUNT(*) FROM email_replies r WHERE r.campaign_id = c.id AND r.intent IN ('interested','sample_request','order')) AS positive
    FROM campaigns c
  `).all().reduce((acc, r) => { acc[r.id] = r; return acc; }, {});
}

// ── A rep's own report ───────────────────────────────────────────────────────

function periodRange(period, today) {
  const t = today || new Date().toISOString().slice(0, 10);
  const d = new Date(`${t}T12:00:00Z`);
  const iso = (x) => x.toISOString().slice(0, 10);
  if (period === 'month') {
    return { from: `${t.slice(0, 7)}-01`, to: t, label: d.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) };
  }
  if (period === 'quarter') {
    const q = Math.floor(d.getUTCMonth() / 3);
    const from = new Date(Date.UTC(d.getUTCFullYear(), q * 3, 1));
    return { from: iso(from), to: t, label: `Q${q + 1} ${d.getUTCFullYear()}` };
  }
  if (period === 'year') return { from: `${t.slice(0, 4)}-01-01`, to: t, label: t.slice(0, 4) };
  const day = d.getUTCDay();
  const monday = new Date(d); monday.setUTCDate(d.getUTCDate() - ((day + 6) % 7));
  return { from: iso(monday), to: t, label: `Week of ${monday.toLocaleString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}` };
}

function myReport(db, userId, { period = 'week', today } = {}) {
  const user = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('User not found');
  const range = periodRange(period, today);
  const logs = db.prepare(`
    SELECT * FROM sales_logs WHERE user_id = ? AND activity_date BETWEEN ? AND ? AND stage != 'planning'
  `).all(userId, range.from, range.to);
  const ids = logs.map(l => l.id);
  const clients = ids.length ? db.prepare(`SELECT * FROM sales_log_clients WHERE sales_log_id IN (${ids.map(() => '?').join(',')})`).all(...ids) : [];
  const cIds = clients.map(c => c.id);
  const products = cIds.length ? db.prepare(`
    SELECT slp.*, p.manufacturer_id, COALESCE(slp.product_name, p.name) AS name
    FROM sales_log_products slp LEFT JOIN products p ON p.id = slp.product_id
    WHERE slp.client_id IN (${cIds.map(() => '?').join(',')})`).all(...cIds) : [];

  // On a sales log the "clients" are the manufacturers pitched; the operator is on the log itself.
  const operators = new Set(logs.map(l => l.operator_name).filter(Boolean).map(s => s.toLowerCase()));
  const logById = Object.fromEntries(logs.map(l => [l.id, l]));
  const clientById = Object.fromEntries(clients.map(c => [c.id, c]));
  const sold = products.filter(p => p.result === 'sale');
  const weeklyCasesSold = sold.reduce((s, p) => s + (Number(p.weekly_volume) || 0), 0);

  // Per manufacturer (client): calls that featured them, products pitched and sold.
  const byMfr = {};
  const row = (name) => (byMfr[name.toLowerCase()] ||= { manufacturer: name, calls: 0, products_pitched: 0, products_sold: 0, _logs: new Set() });
  for (const c of clients) {
    const r = row(c.client_name);
    if (!r._logs.has(c.sales_log_id)) { r._logs.add(c.sales_log_id); r.calls++; }
  }
  for (const p of products) {
    const c = clientById[p.client_id];
    if (!c) continue;
    const r = row(c.client_name);
    r.products_pitched++;
    if (p.result === 'sale') r.products_sold++;
  }

  const topWins = sold
    .map(p => {
      const c = clientById[p.client_id];
      const log = c && logById[c.sales_log_id];
      return { product: p.name, manufacturer: c?.client_name, operator: log?.operator_name || log?.distributor_name || null, weekly_volume: p.weekly_volume };
    })
    .sort((a, b) => (Number(b.weekly_volume) || 0) - (Number(a.weekly_volume) || 0)).slice(0, 5);

  const repliesIn = db.prepare(`SELECT COUNT(*) AS n FROM email_replies WHERE user_id = ? AND date(received_at) BETWEEN ? AND ?`).get(userId, range.from, range.to).n;
  const repliesAnswered = db.prepare(`SELECT COUNT(*) AS n FROM email_replies WHERE user_id = ? AND date(replied_at) BETWEEN ? AND ?`).get(userId, range.from, range.to).n;

  return {
    user: { id: user.id, name: user.name, email: user.email },
    period, ...range,
    totals: {
      calls: logs.length,
      operator_calls: logs.filter(l => l.type === 'operator_call').length,
      distributor_calls: logs.filter(l => String(l.type).startsWith('distributor')).length,
      operators_visited: operators.size,
      calls_with_sale: logs.filter(l => l.outcome === 'sale').length,
      products_pitched: products.length,
      products_sold: sold.length,
      weekly_cases_sold: Math.round(weeklyCasesSold),
      responses_received: repliesIn,
      responses_answered: repliesAnswered,
    },
    by_manufacturer: Object.values(byMfr).map(({ _logs, ...r }) => r).sort((a, b) => b.calls - a.calls || b.products_pitched - a.products_pitched),
    top_wins: topWins,
  };
}

function reportText(r) {
  const t = r.totals;
  const lines = [
    `${r.user.name}: ${r.label} (${r.from} to ${r.to})`,
    '',
    `Calls: ${t.calls} (${t.operator_calls} operator, ${t.distributor_calls} distributor)`,
    `Operators visited: ${t.operators_visited}`,
    `Calls with a sale: ${t.calls_with_sale}`,
    `Products pitched: ${t.products_pitched}, sold: ${t.products_sold} (${t.weekly_cases_sold} cases/week)`,
    `Email responses: ${t.responses_received} received, ${t.responses_answered} answered`,
  ];
  if (r.by_manufacturer.length) {
    lines.push('', 'By client:');
    for (const m of r.by_manufacturer) lines.push(`- ${m.manufacturer}: ${m.calls} calls, ${m.products_pitched} pitched, ${m.products_sold} sold`);
  }
  if (r.top_wins.length) {
    lines.push('', 'Top wins:');
    for (const w of r.top_wins) lines.push(`- ${w.product}${w.manufacturer ? ` (${w.manufacturer})` : ''} at ${w.operator || 'unknown'}${w.weekly_volume ? ` (${w.weekly_volume} cs/wk)` : ''}`);
  }
  return lines.join('\n');
}

module.exports = {
  INTENTS, ensureSchema, classifyByRules, captureReply, getReply, listReplies,
  draftReply, draftByRules, sendReply, hubSummary, campaignResponses, myReport, reportText, periodRange, bare,
};
