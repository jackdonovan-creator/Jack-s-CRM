const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');
const nl = require('../lib/newsletters');

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE manufacturers (id INTEGER PRIMARY KEY, name TEXT, tier TEXT, active INTEGER DEFAULT 1);
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, category TEXT, description TEXT, pack_size TEXT, manufacturer_id INTEGER, active INTEGER DEFAULT 1);
    CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT, type TEXT, city TEXT, cuisine TEXT, segment TEXT, menu_text TEXT);
    CREATE TABLE contacts (id INTEGER PRIMARY KEY, account_id INTEGER, first_name TEXT, last_name TEXT, title TEXT, email TEXT,
      created_at TEXT DEFAULT (datetime('now')));
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, role TEXT);
    CREATE TABLE sales_logs (id INTEGER PRIMARY KEY, user_id INTEGER, operator_name TEXT, activity_date TEXT);
    CREATE TABLE campaigns (id INTEGER PRIMARY KEY, name TEXT, type TEXT, subject TEXT, description TEXT, goal TEXT, status TEXT, sent_date TEXT,
      manufacturer_id INTEGER, created_at TEXT DEFAULT (datetime('now')));
    CREATE TABLE campaign_emails (id INTEGER PRIMARY KEY, campaign_id INTEGER, user_id INTEGER, account_id INTEGER, contact_id INTEGER,
      to_email TEXT, to_name TEXT, subject TEXT, body TEXT, status TEXT DEFAULT 'draft', generated_at TEXT DEFAULT (datetime('now')), sent_at TEXT);
    CREATE TABLE opportunities (id INTEGER PRIMARY KEY, stage TEXT, expected_close_date TEXT);
    CREATE TABLE opportunity_products (id INTEGER PRIMARY KEY, opportunity_id INTEGER, product_id INTEGER, quantity REAL);
    CREATE TABLE initiatives (id INTEGER PRIMARY KEY, year INTEGER, quarter INTEGER, segment TEXT, name TEXT, notes TEXT);
    CREATE TABLE initiative_clients (initiative_id INTEGER, manufacturer_id INTEGER);
    CREATE TABLE initiative_products (initiative_id INTEGER, product_id INTEGER);
    CREATE TABLE initiative_accounts (id INTEGER PRIMARY KEY, initiative_id INTEGER, account_id INTEGER, user_id INTEGER);

    INSERT INTO users VALUES (1, 'Ann Rep', 'rep'), (2, 'Tess', 'marketing');
    INSERT INTO manufacturers VALUES (1, 'Kraft Heinz', 'KH', 1), (2, 'Small Co', '3', 1);
    INSERT INTO products VALUES (1, 'Kraft Ranch Dressing 1gal', 'dressing', NULL, NULL, 1, 1), (2, 'Philadelphia Cream Cheese 3lb', 'dairy', NULL, NULL, 1, 1);
    INSERT INTO accounts VALUES
      (1, 'Taqueria Uno', 'restaurant', 'Chicago', 'Mexican', NULL, 'tacos'),
      (2, 'El Sol Cantina', 'restaurant', 'Chicago', NULL, NULL, NULL),
      (3, 'Belmont Slice House', 'restaurant', 'Chicago', 'Pizza', NULL, 'pizza');
    INSERT INTO contacts (id, account_id, first_name, last_name, email, created_at) VALUES
      (1, 1, 'Maria', 'Lopez', 'maria@uno.com', '2026-03-01 10:00:00'),
      (2, 2, 'Luis', 'Ortiz', 'luis@elsol.com', '2026-03-01 10:00:00'),
      (3, 2, 'No', 'Email', '', '2026-03-01 10:00:00'),
      (4, 3, 'Tom', 'Pie', 'tom@slice.com', '2026-03-01 10:00:00');
    INSERT INTO initiatives VALUES (1, 2099, 1, 'mexican', 'Q1 Mexican', 'Creamy sauces sell more tacos. More words.');
    INSERT INTO initiative_clients VALUES (1, 1);
    INSERT INTO initiative_products VALUES (1, 1), (1, 2);
    INSERT INTO initiative_accounts (initiative_id, account_id, user_id) VALUES (1, 1, 1);
  `);
  nl.ensureSchema(db);
  return db;
}

test('audience is read live from contacts that fit the segment and have an email', () => {
  const db = makeDb();
  const people = nl.audience(db, { manufacturerId: 1, segmentKey: 'mexican' });
  assert.deepStrictEqual(people.map(p => p.email).sort(), ['luis@elsol.com', 'maria@uno.com']);
  assert.strictEqual(people.find(p => p.account_id === 1).rep_name, 'Ann Rep');
  assert.strictEqual(people.find(p => p.account_id === 1).initiative, 'Q1 Mexican');
  // A contact added later is on the next look without any list to update.
  db.exec("INSERT INTO accounts VALUES (4, 'Pilsen Taco Bar', 'restaurant', 'Chicago', 'Mexican', NULL, NULL)");
  db.exec("INSERT INTO contacts (account_id, first_name, last_name, email, created_at) VALUES (4, 'Ana', 'Reyes', 'ana@pilsen.com', '2026-12-01 10:00:00')");
  const again = nl.audience(db, { manufacturerId: 1, segmentKey: 'mexican', since: '2026-06-01' });
  assert.strictEqual(again.length, 3);
  assert.deepStrictEqual(again.filter(p => p.is_new).map(p => p.email), ['ana@pilsen.com']);
});

test('drafts from the segment initiative and only for top clients', async () => {
  const db = makeDb();
  // Ten busier clients push Small Co out of the top 10 (Kraft Heinz always stays).
  const yr = new Date().toISOString().slice(0, 4);
  for (let i = 0; i < 10; i++) {
    db.prepare("INSERT INTO manufacturers (id, name, tier, active) VALUES (?, ?, '2', 1)").run(10 + i, `Big ${i}`);
    db.prepare('INSERT INTO products (id, name, category, manufacturer_id) VALUES (?, ?, ?, ?)').run(100 + i, `P${i}`, 'x', 10 + i);
    db.prepare("INSERT INTO opportunities (id, stage, expected_close_date) VALUES (?, 'won', ?)").run(100 + i, `${yr}-03-01`);
    db.prepare('INSERT INTO opportunity_products (opportunity_id, product_id, quantity) VALUES (?, ?, ?)').run(100 + i, 100 + i, 50 + i);
  }
  const top = nl.topClients(db);
  assert.strictEqual(top.length, 10);
  assert.strictEqual(top[0].name, 'Kraft Heinz');
  assert.strictEqual(top[1].name, 'Big 9');
  assert.ok(!top.some(c => c.name === 'Small Co'));
  await assert.rejects(nl.draftNewsletter(db, null, { manufacturerId: 2, segmentKey: 'mexican', sendDate: '2099-01-10' }), /top 10/);
  const { id, source } = await nl.draftNewsletter(db, null, { manufacturerId: 1, segmentKey: 'mexican', sendDate: '2099-01-10', userId: 2 });
  assert.strictEqual(source, 'rules');
  const d = nl.detail(db, id);
  assert.strictEqual(d.initiative.name, 'Q1 Mexican');
  assert.strictEqual(d.key_message, 'Creamy sauces sell more tacos');
  assert.deepStrictEqual(d.products.map(p => p.id).sort(), [1, 2]);
  assert.match(d.body, /Mexican kitchens/);
  assert.strictEqual(d.counts.contacts, 2);
});

test('opted-out contacts are skipped at send; sent issues keep who they went to', async () => {
  const db = makeDb();
  const { id } = await nl.draftNewsletter(db, null, { manufacturerId: 1, segmentKey: 'mexican', sendDate: '2099-01-10' });
  db.exec('UPDATE contacts SET newsletter_opt_out = 1 WHERE id = 2');
  const sent = [];
  const r = await nl.sendNewsletter(db, id, { send: async (m) => { sent.push(m); return { simulated: true }; } });
  assert.strictEqual(r.sent, 1);
  assert.strictEqual(sent[0].to, 'maria@uno.com');
  assert.match(sent[0].text, /^Hi Maria,/);
  assert.match(sent[0].text, /ask Ann Rep, your rep/);
  assert.throws(() => nl.updateNewsletter(db, id, { subject: 'x' }), /sent/);
  assert.strictEqual(nl.detail(db, id).audience.length, 1);
});

test('rep follow-ups go to each operator with a rep, once, carrying the key message', async () => {
  const db = makeDb();
  const { id } = await nl.draftNewsletter(db, null, { manufacturerId: 1, segmentKey: 'mexican', sendDate: '2099-01-10' });
  const r = await nl.draftRepFollowUps(db, null, id);
  assert.strictEqual(r.created, 1);
  assert.strictEqual(r.skipped_no_rep, 1);
  const email = db.prepare('SELECT * FROM campaign_emails').get();
  assert.strictEqual(email.user_id, 1);
  assert.strictEqual(email.to_email, 'maria@uno.com');
  assert.match(email.body, /Creamy sauces sell more tacos/);
  assert.strictEqual((await nl.draftRepFollowUps(db, null, id)).created, 0);
  const d = nl.detail(db, id);
  assert.strictEqual(d.pairing.rep_drafted, 1);
  assert.strictEqual(d.pairing.with_rep, 1);
});

test('designed HTML turns headed sections into blocks and fills in the contact and rep', () => {
  const { renderNewsletterHtml, parseBody } = require('../lib/newsletterHtml');
  const body = ['Hi {{first_name}},', '', 'Lead <b>line</b>.', '', 'BY THE NUMBERS', '5 min | to blend', '', 'RECIPE: CHIPOTLE RANCH',
    '• 1 gal ranch', '1. Blend it.', '', 'WANT TO TRY IT?', 'Ask {{rep_name}}.', '', 'Kraft Heinz foodservice team'].join('\n');
  const parsed = parseBody(body);
  assert.deepStrictEqual(parsed.sections.map(s => s.label), ['BY THE NUMBERS', 'RECIPE', 'WANT TO TRY IT?']);
  assert.strictEqual(parsed.signoff, 'Kraft Heinz foodservice team');
  const html = renderNewsletterHtml({ manufacturer_name: 'Kraft Heinz', segment: 'mexican', segment_label: 'Mexican', subject: 'Hello',
    key_message: 'Key', body, products: [], send_date: '2027-01-12' }, { first_name: 'Maria', rep_name: 'Ann Rep' });
  assert.match(html, /Hi Maria,/);
  assert.match(html, /Ask Ann Rep\./);
  assert.match(html, /Your rep<\/span><br><b[^>]*>Ann Rep/);
  assert.match(html, />5 min</);
  assert.match(html, /Chipotle Ranch/);
  assert.match(html, /Mexican kitchens/);
  assert.match(html, /January 2027/);
  assert.ok(!html.includes('<b>line</b>'), 'body text is escaped');
});
