// Client newsletters: marketing sends one newsletter per top-10 client (Kraft Heinz
// first, then by cases won this year) and segment, e.g. "Kraft Heinz for Mexican kitchens". The audience
// is never stored ahead of time: it is read from the contact list each time, so a
// contact added today at a taqueria is on the next Mexican issue.
//
// Each issue carries one key message and a few products. The same message is
// handed to the reps as a follow-up email to the same operators, so a customer
// gets two shots at it: the newsletter, then a personal note from their rep.

const seg = require('./segmentInitiatives');
const { sendMail } = require('./mailer');
const { renderNewsletterHtml, KITCHENS } = require('./newsletterHtml');

const MODEL = 'claude-opus-5-5';
const AI_TIMEOUT_MS = 30000;
const TOP_LIMIT = 10;
const EDIT_ROLES = ['marketing', 'manager', 'ceo', 'client_manager'];
// How close together the newsletter and the rep's email have to land to count as "two shots".
const PAIR_WINDOW_DAYS = 21;
// Emails need absolute image links; the CRM preview uses relative ones.
const PUBLIC_URL = process.env.PUBLIC_URL || 'https://jack-s-crm.onrender.com';

// ── Schema ──────────────────────────────────────────────────────────────────

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS newsletters (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      manufacturer_id INTEGER NOT NULL,
      segment         TEXT NOT NULL,
      title           TEXT NOT NULL,
      subject         TEXT NOT NULL DEFAULT '',
      key_message     TEXT NOT NULL DEFAULT '',
      body            TEXT NOT NULL DEFAULT '',
      initiative_id   INTEGER,
      campaign_id     INTEGER,
      status          TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','sent')),
      send_date       TEXT,
      sent_at         TEXT,
      sent_count      INTEGER NOT NULL DEFAULT 0,
      simulated       INTEGER,
      created_by      INTEGER,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE,
      FOREIGN KEY (initiative_id) REFERENCES initiatives(id) ON DELETE SET NULL,
      FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );
    CREATE TABLE IF NOT EXISTS newsletter_products (
      newsletter_id INTEGER NOT NULL,
      product_id    INTEGER NOT NULL,
      PRIMARY KEY (newsletter_id, product_id),
      FOREIGN KEY (newsletter_id) REFERENCES newsletters(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS newsletter_recipients (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      newsletter_id INTEGER NOT NULL,
      contact_id    INTEGER,
      account_id    INTEGER,
      email         TEXT NOT NULL,
      rep_user_id   INTEGER,
      sent_at       TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (newsletter_id) REFERENCES newsletters(id) ON DELETE CASCADE,
      FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_newsletter_recipients_nl ON newsletter_recipients(newsletter_id);
  `);
  try { db.exec('ALTER TABLE contacts ADD COLUMN newsletter_opt_out INTEGER NOT NULL DEFAULT 0'); } catch (_) {}
}

// ── Who gets it ─────────────────────────────────────────────────────────────

const today = () => new Date().toISOString().slice(0, 10);
const quarterOf = (iso) => ({ year: Number(iso.slice(0, 4)), quarter: Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1 });
const clip = (text, n) => {
  const t = String(text || '').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n + 1).replace(/\s+\S*$/, '');
  return `${(cut || t.slice(0, n)).replace(/[,;:.\s]+$/, '')}…`;
};
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());

/**
 * The top 10 clients newsletters are for: Kraft Heinz first, then by this year's
 * Annual Cases Won (won deals' SKU lines by expected close date), ties by tier then name.
 */
function topClients(db, { limit = TOP_LIMIT, year = Number(today().slice(0, 4)) } = {}) {
  const rows = db.prepare(`SELECT m.id, m.name, m.tier, COALESCE((
      SELECT SUM(op.quantity) FROM opportunity_products op JOIN opportunities o ON o.id = op.opportunity_id
      JOIN products p ON p.id = op.product_id
      WHERE p.manufacturer_id = m.id AND o.stage = 'won' AND substr(o.expected_close_date, 1, 4) = ?), 0) AS cases_won
    FROM manufacturers m WHERE m.active = 1`).all(String(year));
  const tierRank = t => (t === 'KH' ? 0 : Number(t) || 9);
  return rows.sort((a, b) => (a.tier === 'KH' ? -1 : b.tier === 'KH' ? 1 : 0) || b.cases_won - a.cases_won
    || tierRank(a.tier) - tierRank(b.tier) || a.name.localeCompare(b.name))
    .slice(0, limit).map((c, i) => ({ ...c, rank: i + 1, cases_won: Math.round(c.cases_won) }));
}

/** The rep who works each account: the rep on its initiative, else whoever last logged a call there. */
function repsByAccount(db) {
  const map = new Map();
  for (const r of db.prepare(`SELECT a.id AS account_id, sl.user_id, u.name FROM sales_logs sl
      JOIN accounts a ON lower(a.name) = lower(sl.operator_name) JOIN users u ON u.id = sl.user_id
      WHERE sl.user_id IS NOT NULL ORDER BY sl.activity_date`).all()) map.set(r.account_id, { id: r.user_id, name: r.name });
  for (const r of db.prepare(`SELECT ia.account_id, ia.user_id, u.name FROM initiative_accounts ia
      JOIN initiatives i ON i.id = ia.initiative_id JOIN users u ON u.id = ia.user_id
      WHERE ia.user_id IS NOT NULL ORDER BY i.year, i.quarter`).all()) map.set(r.account_id, { id: r.user_id, name: r.name });
  return map;
}

/** Initiatives that have this client and segment, newest first. */
function matchingInitiatives(db, manufacturerId, segmentKey) {
  return db.prepare(`SELECT i.* FROM initiatives i JOIN initiative_clients ic ON ic.initiative_id = i.id
    WHERE ic.manufacturer_id = ? AND i.segment = ? ORDER BY i.year DESC, i.quarter DESC`).all(manufacturerId, segmentKey);
}

/** Operators on a current or upcoming initiative for this client and segment → initiative name. */
function initiativeByAccount(db, manufacturerId, segmentKey) {
  const q = quarterOf(today());
  const map = new Map();
  for (const r of db.prepare(`SELECT ia.account_id, i.name FROM initiative_accounts ia JOIN initiatives i ON i.id = ia.initiative_id
      JOIN initiative_clients ic ON ic.initiative_id = i.id
      WHERE ic.manufacturer_id = ? AND i.segment = ? AND (i.year > ? OR (i.year = ? AND i.quarter >= ?))
      ORDER BY i.year DESC, i.quarter DESC`).all(manufacturerId, segmentKey, q.year, q.year, q.quarter)) map.set(r.account_id, r.name);
  return map;
}

/**
 * Everyone who should get this client's newsletter for a segment, read live from
 * contacts: a contact with a valid email at an operator that fits the segment.
 * Opted-out contacts are returned too (marked) so marketing can see and undo it.
 */
function audience(db, { manufacturerId, segmentKey, since, reps: repMap } = {}) {
  const s = seg.segmentByKey(segmentKey);
  if (!s) throw new Error(`Unknown segment ${segmentKey}`);
  const rows = db.prepare(`SELECT co.id AS contact_id, co.first_name, co.last_name, co.title, co.email, co.created_at,
      COALESCE(co.newsletter_opt_out, 0) AS opted_out,
      a.id AS account_id, a.name AS account_name, a.city, a.type, a.cuisine, a.segment, a.menu_text
    FROM contacts co JOIN accounts a ON a.id = co.account_id
    WHERE co.email IS NOT NULL AND TRIM(co.email) != ''`).all();
  const reps = repMap || repsByAccount(db);
  const onIni = manufacturerId ? initiativeByAccount(db, manufacturerId, segmentKey) : new Map();
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    if (!validEmail(r.email)) continue;
    const key = r.email.trim().toLowerCase();
    if (seen.has(key)) continue;
    const fit = seg.segmentFit({ name: r.account_name, type: r.type, cuisine: r.cuisine, segment: r.segment, menu_text: r.menu_text }, s);
    if (!fit) continue;
    seen.add(key);
    const rep = reps.get(r.account_id) || null;
    out.push({
      contact_id: r.contact_id, name: `${r.first_name} ${r.last_name}`.trim(), first_name: r.first_name, title: r.title,
      email: r.email.trim(), account_id: r.account_id, account_name: r.account_name, city: r.city,
      why: fit.why, opted_out: !!r.opted_out, rep_id: rep?.id || null, rep_name: rep?.name || null,
      initiative: onIni.get(r.account_id) || null,
      is_new: !!(since && r.created_at && r.created_at > since),
    });
  }
  return out.sort((a, b) => a.account_name.localeCompare(b.account_name) || a.name.localeCompare(b.name));
}

// ── The issue ───────────────────────────────────────────────────────────────

function loadNewsletter(db, id) {
  const nl = db.prepare(`SELECT n.*, m.name AS manufacturer_name, m.tier, u.name AS created_by_name, c.name AS campaign_name
    FROM newsletters n JOIN manufacturers m ON m.id = n.manufacturer_id
    LEFT JOIN users u ON u.id = n.created_by LEFT JOIN campaigns c ON c.id = n.campaign_id WHERE n.id = ?`).get(id);
  if (!nl) return null;
  nl.segment_label = seg.segmentByKey(nl.segment)?.label || nl.segment;
  nl.products = db.prepare(`SELECT p.id, p.name, p.category, p.description, p.pack_size FROM newsletter_products np
    JOIN products p ON p.id = np.product_id WHERE np.newsletter_id = ? ORDER BY p.name`).all(id);
  nl.initiative = nl.initiative_id ? db.prepare('SELECT id, name, year, quarter, notes FROM initiatives WHERE id = ?').get(nl.initiative_id) : null;
  return nl;
}

/** The date the previous issue of this series went out, for "new since last issue". */
function lastSentBefore(db, nl) {
  return db.prepare(`SELECT MAX(sent_at) AS d FROM newsletters WHERE manufacturer_id = ? AND segment = ? AND status = 'sent' AND id != ?
    AND (? IS NULL OR sent_at < ?)`).get(nl.manufacturer_id, nl.segment, nl.id, nl.sent_at, nl.sent_at)?.d || null;
}

/**
 * Two shots: for each operator on the newsletter, did their rep also email them
 * about this client close to the send? Counts rep emails (campaign emails) to the
 * same account, for the same client, within PAIR_WINDOW_DAYS of the newsletter.
 */
function pairing(db, nl, people) {
  const accounts = [...new Set(people.filter(p => !p.opted_out).map(p => p.account_id))];
  if (!accounts.length) return { accounts: 0, rep_sent: 0, rep_drafted: 0, with_rep: 0, by_account: {} };
  const anchor = (nl.sent_at || nl.send_date || today()).slice(0, 10);
  const rows = db.prepare(`SELECT ce.account_id, ce.status, ce.sent_at, ce.generated_at, ce.subject, u.name AS rep_name
    FROM campaign_emails ce JOIN campaigns c ON c.id = ce.campaign_id LEFT JOIN users u ON u.id = ce.user_id
    WHERE ce.status IN ('draft','sent') AND ce.account_id IN (${accounts.map(() => '?').join(',')})
      AND (ce.campaign_id = ? OR (c.manufacturer_id = ?
        AND ABS(julianday(date(COALESCE(ce.sent_at, ce.generated_at))) - julianday(?)) <= ?))`)
    .all(...accounts, nl.campaign_id || -1, nl.manufacturer_id, anchor, PAIR_WINDOW_DAYS);
  const by = {};
  for (const r of rows) {
    const cur = by[r.account_id];
    if (!cur || (r.status === 'sent' && cur.status !== 'sent')) by[r.account_id] = { status: r.status, rep_name: r.rep_name, subject: r.subject, date: (r.sent_at || r.generated_at || '').slice(0, 10) };
  }
  const vals = Object.values(by);
  const withRep = new Set(people.filter(p => !p.opted_out && p.rep_id).map(p => p.account_id)).size;
  return {
    accounts: accounts.length,
    rep_sent: vals.filter(v => v.status === 'sent').length,
    rep_drafted: vals.filter(v => v.status === 'draft').length,
    with_rep: withRep,
    by_account: by,
  };
}

/** Everything the editor shows: the issue, its live audience and the rep pairing. */
function detail(db, id) {
  const nl = loadNewsletter(db, id);
  if (!nl) return null;
  let people;
  if (nl.status === 'sent') {
    people = db.prepare(`SELECT nr.contact_id, nr.account_id, nr.email, nr.rep_user_id AS rep_id, u.name AS rep_name,
        co.first_name, co.first_name || ' ' || co.last_name AS name, co.title, a.name AS account_name, a.city
      FROM newsletter_recipients nr LEFT JOIN contacts co ON co.id = nr.contact_id LEFT JOIN accounts a ON a.id = nr.account_id
      LEFT JOIN users u ON u.id = nr.rep_user_id WHERE nr.newsletter_id = ? ORDER BY a.name`).all(id)
      .map(p => ({ ...p, opted_out: false }));
    const onIni = initiativeByAccount(db, nl.manufacturer_id, nl.segment);
    for (const p of people) p.initiative = onIni.get(p.account_id) || null;
  } else {
    people = audience(db, { manufacturerId: nl.manufacturer_id, segmentKey: nl.segment, since: lastSentBefore(db, nl) });
  }
  const pair = pairing(db, nl, people);
  for (const p of people) p.rep_email = pair.by_account[p.account_id] || null;
  const active = people.filter(p => !p.opted_out);
  return {
    ...nl,
    audience: people,
    counts: {
      contacts: active.length,
      operators: new Set(active.map(p => p.account_id)).size,
      new_contacts: people.filter(p => p.is_new && !p.opted_out).length,
      opted_out: people.filter(p => p.opted_out).length,
      on_initiative: new Set(active.filter(p => p.initiative).map(p => p.account_id)).size,
    },
    pairing: { ...pair, by_account: undefined },
    last_issue_at: lastSentBefore(db, nl),
  };
}

/** Every series (client × segment) that has an issue, with its latest issue. */
function listSeries(db) {
  const rows = db.prepare(`SELECT n.id, n.manufacturer_id, n.segment, n.title, n.status, n.send_date, n.sent_at, n.sent_count,
      m.name AS manufacturer_name, m.tier
    FROM newsletters n JOIN manufacturers m ON m.id = n.manufacturer_id
    ORDER BY COALESCE(n.sent_at, n.send_date, n.created_at) DESC`).all();
  const series = new Map();
  for (const r of rows) {
    const key = `${r.manufacturer_id}:${r.segment}`;
    if (!series.has(key)) {
      series.set(key, {
        key, manufacturer_id: r.manufacturer_id, manufacturer_name: r.manufacturer_name, tier: r.tier,
        segment: r.segment, segment_label: seg.segmentByKey(r.segment)?.label || r.segment, issues: [],
      });
    }
    series.get(key).issues.push({ id: r.id, title: r.title, status: r.status, send_date: r.send_date, sent_at: r.sent_at, sent_count: r.sent_count });
  }
  const list = [...series.values()];
  const reps = repsByAccount(db);
  for (const s of list) {
    const lastSent = s.issues.find(i => i.status === 'sent');
    const people = audience(db, { manufacturerId: s.manufacturer_id, segmentKey: s.segment, since: lastSent?.sent_at, reps });
    const active = people.filter(p => !p.opted_out);
    s.audience = active.length;
    s.operators = new Set(active.map(p => p.account_id)).size;
    s.new_since_last = active.filter(p => p.is_new).length;
    s.last_sent_at = lastSent?.sent_at || null;
    s.draft = s.issues.find(i => i.status === 'draft') || null;
  }
  return list.sort((a, b) => (!!b.draft - !!a.draft) || (a.tier === 'KH' ? -1 : b.tier === 'KH' ? 1 : 0) || a.manufacturer_name.localeCompare(b.manufacturer_name) || a.segment_label.localeCompare(b.segment_label));
}

// ── Writing it ──────────────────────────────────────────────────────────────

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Products to feature: the initiative's products for this client, else the client's products that fit the segment. */
function pickProducts(db, manufacturerId, segmentKey, initiativeId) {
  if (initiativeId) {
    const ids = db.prepare(`SELECT p.id FROM initiative_products ip JOIN products p ON p.id = ip.product_id
      WHERE ip.initiative_id = ? AND p.manufacturer_id = ? ORDER BY p.name`).all(initiativeId, manufacturerId).map(r => r.id);
    if (ids.length) return ids.slice(0, 4);
  }
  const fit = seg.suggestProducts(db, segmentKey, [manufacturerId]).slice(0, 4);
  if (fit.length) return fit;
  // Nothing in the line names the segment's ingredients: lead with the client's first few products.
  return db.prepare('SELECT id FROM products WHERE manufacturer_id = ? AND active = 1 ORDER BY id LIMIT 3').all(manufacturerId).map(r => r.id);
}

// What's showing up on menus, per segment, for the newsletter's ON TREND block.
// [trend | what it is] — the draft adds how the issue's lead product fits.
const SEGMENT_TRENDS = {
  mexican: [['Birria', 'Slow-braised beef with consommé for dipping, now in ramen, pizza and grilled cheese.'], ['Street corn', 'Elote flavors on fries, salads and dips.'],
    ['Swicy', 'Sweet and spicy together: hot honey, mango-habanero, chamoy.'], ['House cremas', 'Guests pay more for a sauce they cannot get at home.']],
  pizza: [['Swicy', 'Hot honey and chili crisp on pepperoni and sausage pies.'], ['House cremas', 'Dipping sauces for crusts sold as add-ons.']],
  burgers: [['Swicy', 'Hot honey chicken sandwiches and wings.'], ['House cremas', 'Signature burger sauces guests ask for by name.']],
};

// "Yellow Onions 50lb" → "Yellow Onions", "Heinz Tomato Ketchup #10 Can" → "Heinz Tomato Ketchup".
const shortName = (name) => String(name || '').replace(/\s+#?\d[\d./]*\s*(lb|lbs|oz|gal|qt|pt|ct|can|kg|%)?\b.*$/i, '').trim() || name;

function draftByRules({ client, segment, products, initiative, sendDate }) {
  const month = MONTHS[Number(sendDate.slice(5, 7)) - 1];
  const kitchens = KITCHENS[segment.key] || `${segment.label.toLowerCase()} operators`;
  const short = products.map(p => shortName(p.name));
  const pair = short.slice(0, 2).join(' and ');
  const key = initiative?.notes
    ? initiative.notes.split(/[.;]/)[0].trim()
    : short.length ? `${pair} from ${client.name}, picked for ${kitchens}` : `${client.name} products built for ${kitchens}`;
  const dishes = segment.menu.slice(0, 3);
  const lines = [
    `Hi {{first_name}},`,
    '',
    `Here is your ${month} playbook from ${client.name}, written for ${kitchens} like yours: what to put on the menu, why it sells, and how to try it free.`,
    '',
  ];
  if (short.length) {
    lines.push('BY THE NUMBERS',
      `${products.length} | ${products.length === 1 ? 'product' : 'products'} picked for ${kitchens}`,
      `${Math.max(1, Math.min(dishes.length, short.length))} | menu ideas in this issue`,
      '$0 | for samples, dropped off by your rep', '');
  }
  lines.push(`THIS MONTH: ${(short[0] || client.name).toUpperCase()}`,
    `${key}. ${short[0] ? `${short[0]} holds up on a busy line and tastes the same on every plate, so guests get the dish they came back for.` : ''}`.trim(), '');
  const trends = SEGMENT_TRENDS[segment.key];
  if (trends && short[0]) {
    lines.push('ON TREND');
    for (const [name, what] of trends) lines.push(`${name} | ${what} | Make it with ${short[0]}.`);
    lines.push('');
  }
  if (short.length && dishes.length) {
    const ideas = dishes.slice(0, Math.max(1, Math.min(dishes.length, short.length))).map((d, i) => `${short[i % short.length]} in your ${d}`);
    lines.push(`MENU IDEA: ${ideas[0].toUpperCase()}`,
      `Start with ${ideas.join(', then ')}. Run it as a special for two weeks and watch what guests reorder.`, '');
  } else {
    lines.push('MENU IDEA',
      `Pick one dish your guests already order and swap in ${short[0] || `a ${client.name} product`}. Most kitchens see the difference in consistency and prep time within a week.`, '');
  }
  if (products.length) {
    lines.push('FEATURED PRODUCTS');
    for (const p of products) lines.push(`• ${p.name}${p.pack_size ? ` (${p.pack_size})` : ''}${p.description ? `: ${p.description}` : ''}`);
    lines.push('');
  }
  lines.push(
    'WANT TO TRY IT?',
    `Reply to this email or ask {{rep_name}}, your rep, for samples. We'll bring them by.`,
    '',
    `${client.name} foodservice team`,
  );
  return {
    title: `${client.name} for ${segment.label}: ${month}`,
    subject: clip(short.length ? `Your ${month} menu playbook: ${short.slice(0, 2).join(' + ')}` : `${month}: ${key}`, 80),
    key_message: key,
    body: lines.join('\n'),
  };
}

function extractJson(text) {
  const clean = String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  return JSON.parse(start >= 0 ? clean.slice(start, end + 1) : clean);
}

async function askClaude(client, system, prompt, maxTokens = 2500) {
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

/**
 * Draft a new issue for a client and segment. Uses the matching initiative (its
 * notes and products) as the message, so the newsletter says what the reps are
 * saying on their calls. Claude writes it when ANTHROPIC_API_KEY is set.
 */
async function draftNewsletter(db, anthropic, { manufacturerId, segmentKey, sendDate, userId }) {
  const client = db.prepare('SELECT id, name, tier FROM manufacturers WHERE id = ?').get(manufacturerId);
  if (!client) throw new Error('Client not found');
  if (!topClients(db).some(c => c.id === client.id)) throw new Error('Newsletters are for the top 10 clients only');
  const segment = seg.segmentByKey(segmentKey);
  if (!segment) throw new Error(`Unknown segment ${segmentKey}`);
  const date = sendDate || today();
  const q = quarterOf(date);
  const inis = matchingInitiatives(db, manufacturerId, segmentKey);
  const initiative = inis.find(i => i.year === q.year && i.quarter === q.quarter) || inis.find(i => i.year > q.year || (i.year === q.year && i.quarter > q.quarter)) || inis[0] || null;
  const productIds = pickProducts(db, manufacturerId, segmentKey, initiative?.id);
  const products = productIds.length ? db.prepare(`SELECT id, name, category, description, pack_size FROM products WHERE id IN (${productIds.map(() => '?').join(',')})`).all(...productIds) : [];

  let draft = draftByRules({ client, segment, products, initiative, sendDate: date });
  let source = 'rules';
  if (anthropic) {
    // What reps have recently said to these operators about this client, so the two shots agree.
    const repLines = db.prepare(`SELECT ce.subject, substr(ce.body, 1, 400) AS body FROM campaign_emails ce JOIN campaigns c ON c.id = ce.campaign_id
      WHERE c.manufacturer_id = ? AND ce.status IN ('draft','sent') ORDER BY ce.generated_at DESC LIMIT 3`).all(manufacturerId);
    try {
      const text = await askClaude(anthropic,
        'You write short, useful email newsletters that a foodservice sales agency sends to restaurant operators on behalf of a food manufacturer (the agency calls manufacturers "clients"). Plain text, no HTML. Reply with JSON only.',
        `Client: ${client.name}\nSegment: ${segment.label} operators\nSend month: ${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}\n` +
        (initiative ? `This quarter's sales initiative for this segment: ${initiative.name}. Plan: ${initiative.notes || '(no notes)'}\n` : '') +
        `Products to feature:\n${products.map(p => `- ${p.name}${p.description ? `: ${p.description}` : ''}`).join('\n') || '- (pick the client\'s best fit)'}\n` +
        (repLines.length ? `Recent emails our reps sent operators about this client (stay consistent with them):\n${repLines.map(r => `Subject: ${r.subject}\n${r.body}`).join('\n---\n')}\n` : '') +
        `\nThe rep for each operator will send a personal follow-up with the same message, so pick ONE key message and make the whole issue reinforce it.\n` +
        `Write about 200-280 words. Start with "Hi {{first_name}}," and one or two lead sentences. Then use ALL-CAPS heading lines, each on its own line, which the email designer turns into styled blocks: ` +
        `"BY THE NUMBERS" (2-3 lines like "5 min | to blend a batch"; only numbers you can stand behind), "THIS MONTH: <TITLE>", "RECIPE: <DISH>" ("• " ingredient lines, then "1. " step lines), ` +
        `"ON TREND: <TITLE>" (2-4 lines "Trend | what it is | how this client's product fits"; trends that are really on ${segment.label} menus now, e.g. birria, street corn, swicy, house cremas), ` +
        `"MENU IDEA: <TITLE>", "FEATURED PRODUCTS" ("• " lines), and "WANT TO TRY IT?". ` +
        `Close by inviting them to reply or ask {{rep_name}}, their rep, for samples. Sign as "${client.name} foodservice team". Keep the {{first_name}} and {{rep_name}} tags exactly.\n` +
        `Return {"title": "internal name, e.g. ${client.name} for ${segment.label}: Month", "subject": "under 70 characters", "key_message": "one sentence", "body": "the newsletter"}`);
      const j = extractJson(text);
      if (j.body && j.subject) {
        draft = { title: String(j.title || draft.title).slice(0, 120), subject: String(j.subject).slice(0, 140), key_message: String(j.key_message || draft.key_message).slice(0, 300), body: String(j.body) };
        source = 'claude';
      }
    } catch (err) {
      console.warn('[newsletters] Claude draft failed, using template:', err.message);
    }
  }

  const id = db.prepare(`INSERT INTO newsletters (manufacturer_id, segment, title, subject, key_message, body, initiative_id, send_date, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(manufacturerId, segmentKey, draft.title, draft.subject, draft.key_message, draft.body,
    initiative?.id || null, date, userId || null).lastInsertRowid;
  const ins = db.prepare('INSERT OR IGNORE INTO newsletter_products (newsletter_id, product_id) VALUES (?, ?)');
  for (const p of products) ins.run(id, p.id);
  return { id, source };
}

function updateNewsletter(db, id, data) {
  const nl = db.prepare('SELECT * FROM newsletters WHERE id = ?').get(id);
  if (!nl) throw new Error('Newsletter not found');
  if (nl.status === 'sent') throw new Error('This issue has been sent and can no longer be changed');
  const pick = (k) => (data[k] !== undefined ? data[k] : nl[k]);
  db.prepare(`UPDATE newsletters SET title = ?, subject = ?, key_message = ?, body = ?, send_date = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(pick('title'), pick('subject'), pick('key_message'), pick('body'), pick('send_date'), id);
  if (Array.isArray(data.product_ids)) {
    db.prepare('DELETE FROM newsletter_products WHERE newsletter_id = ?').run(id);
    const ins = db.prepare('INSERT OR IGNORE INTO newsletter_products (newsletter_id, product_id) VALUES (?, ?)');
    for (const pid of data.product_ids) ins.run(id, pid);
  }
}

const merge = (text, person) => String(text || '')
  .replace(/\{\{\s*first_name\s*\}\}/g, person.first_name || 'there')
  .replace(/\{\{\s*rep_name\s*\}\}/g, person.rep_name || 'your rep');

/** Send to everyone on the live audience (minus opt-outs). Without SMTP the sends are only logged. */
async function sendNewsletter(db, id, { send = sendMail } = {}) {
  const nl = loadNewsletter(db, id);
  if (!nl) throw new Error('Newsletter not found');
  if (nl.status === 'sent') throw new Error('Already sent');
  const people = audience(db, { manufacturerId: nl.manufacturer_id, segmentKey: nl.segment }).filter(p => !p.opted_out);
  if (!people.length) throw new Error('No contacts fit this newsletter yet');
  const footer = '\n\n—\nYou get this because you work with our team on ' + nl.manufacturer_name + ' products. Reply "unsubscribe" to stop.';
  let simulated = true;
  const ins = db.prepare('INSERT INTO newsletter_recipients (newsletter_id, contact_id, account_id, email, rep_user_id) VALUES (?, ?, ?, ?, ?)');
  for (const p of people) {
    const r = await send({ to: p.email, subject: merge(nl.subject, p), text: merge(nl.body, p) + footer, html: renderNewsletterHtml(nl, p, { assetBase: PUBLIC_URL }) });
    if (r && r.simulated === false) simulated = false;
    ins.run(id, p.contact_id, p.account_id, p.email, p.rep_id);
  }
  db.prepare(`UPDATE newsletters SET status = 'sent', sent_at = datetime('now'), sent_count = ?, simulated = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(people.length, simulated ? 1 : 0, id);
  return { sent: people.length, simulated };
}

// ── The second shot: matching rep emails ─────────────────────────────────────

function repEmailByRules(nl, person, repName) {
  const products = nl.products.map(p => p.name);
  const first = person.first_name || 'there';
  const subject = clip(`Following up: ${nl.subject || nl.key_message}`, 80);
  const body = [
    `Hi ${first},`,
    '',
    `You may have seen our ${nl.manufacturer_name} newsletter this month. I wanted to follow up personally because I think it fits ${person.account_name} well: ${nl.key_message.replace(/\.$/, '')}.`,
    '',
    products.length ? `I can bring samples of ${products.slice(0, 2).join(' and ')} on my next visit so your team can try it in a dish you already serve.` : 'I can bring samples on my next visit so your team can try it in a dish you already serve.',
    '',
    'Would a quick stop next week work?',
    '',
    repName,
  ].join('\n');
  return { subject, body };
}

/**
 * Give each rep a draft email to their operators on this newsletter, carrying
 * the same key message. Drafts land in the rep's Communication Hub "To send";
 * nothing goes out until the rep sends it. Operators with no rep are skipped.
 */
async function draftRepFollowUps(db, anthropic, id) {
  const nl = loadNewsletter(db, id);
  if (!nl) throw new Error('Newsletter not found');
  let campaignId = nl.campaign_id;
  if (!campaignId) {
    campaignId = db.prepare(`INSERT INTO campaigns (name, type, subject, description, goal, status, manufacturer_id)
      VALUES (?, 'email', ?, ?, ?, 'active', ?)`).run(
      `${nl.manufacturer_name} × ${nl.segment_label}: rep follow-up`, nl.subject,
      `Rep follow-up to the "${nl.title}" newsletter. Same message, from the rep.`, nl.key_message, nl.manufacturer_id).lastInsertRowid;
    db.prepare('UPDATE newsletters SET campaign_id = ? WHERE id = ?').run(campaignId, id);
  }
  const all = (nl.status === 'sent'
    ? detail(db, id).audience
    : audience(db, { manufacturerId: nl.manufacturer_id, segmentKey: nl.segment })).filter(p => !p.opted_out);
  const people = all.filter(p => p.rep_id);
  // One email per operator, to its first contact; skip operators that already have one in this campaign.
  const already = new Set(db.prepare("SELECT account_id FROM campaign_emails WHERE campaign_id = ? AND status != 'discarded'").all(campaignId).map(r => r.account_id));
  const byAccount = new Map();
  for (const p of people) if (!already.has(p.account_id) && !byAccount.has(p.account_id)) byAccount.set(p.account_id, p);
  const targets = [...byAccount.values()];

  const ins = db.prepare(`INSERT INTO campaign_emails (campaign_id, user_id, account_id, contact_id, to_email, to_name, subject, body)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  let claudeOk = !!anthropic;
  let created = 0;
  for (const p of targets) {
    let email = repEmailByRules(nl, p, p.rep_name);
    if (claudeOk) {
      try {
        const text = await askClaude(anthropic,
          'You are a foodservice sales rep writing a short personal email to a restaurant operator you call on. Reply with JSON only.',
          `Rep: ${p.rep_name}\nOperator: ${p.account_name}${p.city ? ` (${p.city})` : ''}\nContact: ${p.name}${p.title ? `, ${p.title}` : ''}\n` +
          `Client (manufacturer): ${nl.manufacturer_name}\nThey also get this client's newsletter. Its key message: ${nl.key_message}\n` +
          `Products: ${nl.products.map(p2 => p2.name).join(', ') || 'n/a'}\n\nWrite a 60-110 word email that reinforces the same message in the rep's own voice, mentions the newsletter lightly, and asks for a visit or offers samples. Sign "${p.rep_name}".\n` +
          'Return {"subject": "...", "body": "..."}', 900);
        const j = extractJson(text);
        if (j.subject && j.body) email = { subject: String(j.subject).slice(0, 140), body: String(j.body) };
      } catch (err) {
        console.warn('[newsletters] Claude rep email failed, using template for the rest:', err.message);
        claudeOk = false;
      }
    }
    ins.run(campaignId, p.rep_id, p.account_id, p.contact_id, p.email, p.name, email.subject, email.body);
    created++;
  }
  const reps = [...new Set(targets.map(t => t.rep_name))];
  return { created, campaign_id: campaignId, reps, skipped_no_rep: new Set(all.filter(p => !p.rep_id).map(p => p.account_id)).size };
}

/**
 * Both shots side by side for one contact: the newsletter as they'll read it,
 * and the rep's email to the same operator (the real one if drafted or sent,
 * otherwise what the follow-up would say).
 */
function preview(db, id, contactId, overrides = {}) {
  const base = detail(db, id);
  if (!base) return null;
  // Unsaved edits from the editor, so the preview follows typing.
  const d = { ...base };
  for (const k of ['subject', 'key_message', 'body', 'send_date']) if (typeof overrides[k] === 'string') d[k] = overrides[k];
  if (Array.isArray(overrides.product_ids)) {
    const ids = overrides.product_ids.map(Number).filter(Boolean);
    d.products = ids.length ? db.prepare(`SELECT id, name, category, description, pack_size FROM products WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids) : [];
  }
  const people = d.audience.filter(p => !p.opted_out);
  const person = people.find(p => String(p.contact_id) === String(contactId)) || people.find(p => p.rep_id) || people[0];
  if (!person) return { person: null };
  const footer = `\n\n—\nYou get this because you work with our team on ${d.manufacturer_name} products. Reply "unsubscribe" to stop.`;
  const newsletter = { subject: merge(d.subject, person), body: merge(d.body, person) + footer, html: renderNewsletterHtml(d, person) };
  const real = db.prepare(`SELECT ce.subject, ce.body, ce.status, ce.sent_at, u.name AS rep_name FROM campaign_emails ce
    JOIN campaigns c ON c.id = ce.campaign_id LEFT JOIN users u ON u.id = ce.user_id
    WHERE ce.account_id = ? AND ce.status != 'discarded' AND (ce.campaign_id = ? OR c.manufacturer_id = ?)
    ORDER BY (ce.campaign_id = ?) DESC, COALESCE(ce.sent_at, ce.generated_at) DESC LIMIT 1`)
    .get(person.account_id, d.campaign_id || -1, d.manufacturer_id, d.campaign_id || -1);
  const rep_email = real
    ? { ...real, kind: real.status === 'sent' ? 'sent' : 'draft' }
    : person.rep_id ? { ...repEmailByRules(d, person, person.rep_name), rep_name: person.rep_name, kind: 'example' } : null;
  return { person, newsletter, rep_email };
}

module.exports = {
  preview,
  TOP_LIMIT, EDIT_ROLES, PAIR_WINDOW_DAYS, ensureSchema, topClients, audience, loadNewsletter, detail, listSeries,
  repsByAccount, draftByRules, draftNewsletter, updateNewsletter, sendNewsletter, draftRepFollowUps, repEmailByRules, merge, matchingInitiatives,
};
