const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');

const comms = require('../lib/comms');

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, role TEXT, email TEXT);
    CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE contacts (id INTEGER PRIMARY KEY, account_id INTEGER, first_name TEXT, last_name TEXT, title TEXT, phone TEXT, email TEXT);
    CREATE TABLE manufacturers (id INTEGER PRIMARY KEY, name TEXT, contact_name TEXT, contact_email TEXT);
    CREATE TABLE campaigns (id INTEGER PRIMARY KEY, name TEXT, status TEXT, sent_date TEXT);
    CREATE TABLE campaign_recipients (id INTEGER PRIMARY KEY, campaign_id INTEGER, account_id INTEGER, contact_id INTEGER, status TEXT, sent_at TEXT);
    CREATE TABLE campaign_emails (id INTEGER PRIMARY KEY, campaign_id INTEGER, user_id INTEGER, account_id INTEGER, contact_id INTEGER, to_email TEXT, to_name TEXT, status TEXT, sent_at TEXT);
    CREATE TABLE email_drafts (id INTEGER PRIMARY KEY, manufacturer_id INTEGER, user_id INTEGER, to_email TEXT, to_name TEXT, status TEXT, sent_at TEXT);
    CREATE TABLE recap_inbox (id INTEGER PRIMARY KEY, user_id INTEGER, status TEXT);
    CREATE TABLE sales_logs (id INTEGER PRIMARY KEY, user_id INTEGER, type TEXT, stage TEXT, outcome TEXT, operator_name TEXT, distributor_name TEXT, manufacturer_id INTEGER, activity_date TEXT);
    CREATE TABLE sales_log_clients (id INTEGER PRIMARY KEY, sales_log_id INTEGER, client_number INTEGER, client_name TEXT);
    CREATE TABLE sales_log_products (id INTEGER PRIMARY KEY, client_id INTEGER, product_id INTEGER, product_name TEXT, result TEXT, weekly_volume REAL);
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, manufacturer_id INTEGER);
    INSERT INTO users VALUES (1, 'Mona Manager', 'manager', 'mona@crm.test'), (2, 'Rita Rep', 'rep', 'rita@crm.test'), (3, 'Ray Rep', 'rep', 'ray@crm.test');
    INSERT INTO accounts VALUES (1, 'Golden Fork');
    INSERT INTO contacts VALUES (1, 1, 'Maria', 'Lopez', 'Chef', NULL, 'maria@fork.test');
    INSERT INTO manufacturers VALUES (1, 'Kraft Heinz', 'Michael Torres', 'michael@kh.test');
    INSERT INTO campaigns VALUES (1, 'Holiday', 'sent', '2026-12-01');
    INSERT INTO campaign_recipients VALUES (1, 1, 1, 1, 'sent', '2026-12-01');
    INSERT INTO sales_logs VALUES (1, 3, 'operator_call', 'complete', 'sale', 'Golden Fork', NULL, NULL, '2026-12-14');
    INSERT INTO sales_log_clients VALUES (1, 1, 1, 'Kraft Heinz');
    INSERT INTO sales_log_products VALUES (1, 1, NULL, 'Heinz Ketchup', 'sale', 4), (2, 1, NULL, 'Kraft Ranch', 'pending', NULL);
  `);
  comms.ensureSchema(db);
  return db;
}

test('rules read the intent of a response', () => {
  assert.strictEqual(comms.classifyByRules('Re: promo', 'Could you drop off a sample?').intent, 'sample_request');
  assert.strictEqual(comms.classifyByRules('Automatic reply', 'I am out of the office until Jan 5').intent, 'out_of_office');
  assert.strictEqual(comms.classifyByRules('Re: promo', 'Not interested, thanks').intent, 'not_interested');
  assert.strictEqual(comms.classifyByRules('Re: promo', 'Sounds great, come by Tuesday').intent, 'interested');
});

test('a contact reply goes to the rep who last called on the account, tied to the campaign', async () => {
  const db = makeDb();
  const r = await comms.captureReply(db, null, { from: 'Maria Lopez <Maria@fork.test>', subject: 'Re: Holiday', body: 'Can you send a sample?' });
  assert.strictEqual(r.user_id, 3);
  assert.strictEqual(r.account_id, 1);
  assert.strictEqual(r.campaign_id, 1);
  assert.strictEqual(r.kind, 'customer');
  assert.strictEqual(r.intent, 'sample_request');
  assert.strictEqual(r.from_name, 'Maria Lopez');
});

test('the rep who sent the campaign email owns the reply', async () => {
  const db = makeDb();
  db.exec("INSERT INTO campaign_emails VALUES (1, 1, 2, 1, 1, 'maria@fork.test', 'Maria', 'sent', '2026-12-02')");
  const r = await comms.captureReply(db, null, { from: 'maria@fork.test', subject: 'Re', body: 'Yes please' });
  assert.strictEqual(r.user_id, 2);
  assert.strictEqual(r.campaign_email_id, 1);
});

test('a manufacturer reply falls back to the manager; strangers are ignored', async () => {
  const db = makeDb();
  const r = await comms.captureReply(db, null, { from: 'michael@kh.test', subject: 'Re: recap', body: 'Great week' });
  assert.strictEqual(r.kind, 'manufacturer');
  assert.strictEqual(r.user_id, 1);
  assert.strictEqual(await comms.captureReply(db, null, { from: 'who@nowhere.test', subject: 'Hi', body: 'Hello' }), null);
});

test('reply draft without Claude uses a template signed by the rep', async () => {
  const db = makeDb();
  const r = await comms.captureReply(db, null, { from: 'maria@fork.test', subject: 'Holiday', body: 'Sounds great, come by' });
  const d = await comms.draftReply(db, null, r.id, { repName: 'Ray Rep' });
  assert.strictEqual(d.subject, 'Re: Holiday');
  assert.match(d.body, /^Hi Maria,/);
  assert.match(d.body, /Ray Rep$/);
});

test('my report counts calls, operators, and sales by client', () => {
  const db = makeDb();
  const r = comms.myReport(db, 3, { period: 'month', today: '2026-12-16' });
  assert.strictEqual(r.from, '2026-12-01');
  assert.strictEqual(r.totals.calls, 1);
  assert.strictEqual(r.totals.operators_visited, 1);
  assert.strictEqual(r.totals.products_sold, 1);
  assert.strictEqual(r.totals.weekly_cases_sold, 4);
  assert.deepStrictEqual(r.by_manufacturer, [{ manufacturer: 'Kraft Heinz', calls: 1, products_pitched: 2, products_sold: 1 }]);
  assert.strictEqual(r.top_wins[0].operator, 'Golden Fork');
});
