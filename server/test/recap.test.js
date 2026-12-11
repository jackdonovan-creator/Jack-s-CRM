const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const Database = require('better-sqlite3');
const { normalizeLogs, extractJson, buildPrompt } = require('../lib/recapParser');
const {
  createRecap, saveRecap, isRecapEmail, normalizePhone, findUserByPhone, findUserByEmail,
} = require('../lib/recapInbox');
const { verifyMailgun, verifyTwilio } = require('../lib/webhookAuth');

const refs = {
  accounts: [{ id: 1, name: 'Golden Fork' }],
  distributors: [{ id: 7, name: 'Gordon Food Service' }],
  manufacturers: [{ id: 3, name: 'Kraft Heinz' }],
  products: [{ name: 'Pasta Sauce' }],
};

// Minimal schema matching the tables the recap code touches.
function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT, phone TEXT);
    CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT, status TEXT);
    CREATE TABLE distributors (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE manufacturers (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, active INTEGER DEFAULT 1);
    CREATE TABLE sales_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, type TEXT, stage TEXT, outcome TEXT,
      operator_name TEXT, distributor_id INTEGER, distributor_name TEXT, manufacturer_id INTEGER, presented_to TEXT,
      activity_date TEXT, notes TEXT);
    CREATE TABLE sales_log_clients (id INTEGER PRIMARY KEY AUTOINCREMENT, sales_log_id INTEGER, client_number INTEGER, client_name TEXT);
    CREATE TABLE sales_log_products (id INTEGER PRIMARY KEY AUTOINCREMENT, client_id INTEGER, product_id INTEGER, product_name TEXT,
      result TEXT, weekly_volume REAL, loss_reason TEXT);
    CREATE TABLE recap_inbox (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, source TEXT NOT NULL DEFAULT 'app',
      sender TEXT, subject TEXT, raw_text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'parsing', parsed_json TEXT, error TEXT,
      saved_log_ids TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO users (id, name, email, phone) VALUES (1, 'Rep One', 'Rep.One@example.com', '(312) 555-0100');
    INSERT INTO accounts (id, name) VALUES (1, 'Golden Fork');
    INSERT INTO distributors (id, name) VALUES (7, 'Gordon Food Service');
    INSERT INTO manufacturers (id, name) VALUES (3, 'Kraft Heinz');
    INSERT INTO products (id, name) VALUES (1, 'Pasta Sauce');
  `);
  return db;
}

function fakeClient(json, extra = {}) {
  const calls = [];
  return {
    calls,
    beta: { messages: { create: async (req) => {
      calls.push(req);
      return { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(json) }], ...extra };
    } } },
  };
}

test('normalizeLogs fixes enums, drops unknown ids and coerces volumes', () => {
  const logs = normalizeLogs({ logs: [{
    type: 'bogus', operator_name: ' Golden Fork ', activity_date: 'yesterday',
    distributor_id: 99, manufacturer_id: '3', stage: 'done',
    clients: [{ client_name: 'Kraft Heinz', products: [
      { product_name: 'Pasta Sauce', result: 'won', weekly_volume: '3' },
      { product_name: '', result: 'sale' },
      { product_name: 'Ketchup', weekly_volume: -2 },
    ] }, { client_name: '' }],
  }] }, refs, '2026-12-11');
  assert.strictEqual(logs.length, 1);
  const l = logs[0];
  assert.strictEqual(l.type, 'operator_call');
  assert.strictEqual(l.operator_name, 'Golden Fork');
  assert.strictEqual(l.activity_date, '2026-12-11');
  assert.strictEqual(l.distributor_id, null);
  assert.strictEqual(l.manufacturer_id, 3);
  assert.strictEqual(l.stage, 'complete');
  assert.strictEqual(l.clients.length, 1);
  assert.deepStrictEqual(l.clients[0].products, [
    { product_name: 'Pasta Sauce', result: 'pending', weekly_volume: 3 },
    { product_name: 'Ketchup', result: 'pending', weekly_volume: '' },
  ]);
});

test('extractJson tolerates fences and surrounding prose', () => {
  assert.deepStrictEqual(extractJson('```json\n{"logs":[]}\n```'), { logs: [] });
  assert.deepStrictEqual(extractJson('Here you go: {"logs":[1]} thanks'), { logs: [1] });
  assert.throws(() => extractJson('nope'));
});

test('buildPrompt tailors instructions to the channel', () => {
  assert.match(buildPrompt({ text: 'x', source: 'sms', refs, today: '2026-12-11' }), /texted/);
  assert.match(buildPrompt({ text: 'x', source: 'email', refs, today: '2026-12-11' }), /forwarded email thread/);
  assert.match(buildPrompt({ text: 'x', source: 'app', refs, today: '2026-12-11' }), /Gordon Food Service \(id:7\)/);
});

test('isRecapEmail routes by recap@ address or a Recap subject', () => {
  assert.ok(isRecapEmail('recap@mg.example.com', 'anything'));
  assert.ok(isRecapEmail('CRM <recap+jack@mg.example.com>', ''));
  assert.ok(isRecapEmail('deals@mg.example.com', 'Fwd: Recap Tuesday'));
  assert.ok(!isRecapEmail('deals@mg.example.com', 'New pasta placement'));
  assert.ok(!isRecapEmail('recapture@mg.example.com', 'hello'));
});

test('users are matched by phone and email regardless of formatting', () => {
  const db = makeDb();
  assert.strictEqual(normalizePhone('+1 312-555-0100'), '3125550100');
  assert.strictEqual(findUserByPhone(db, '+13125550100').id, 1);
  assert.strictEqual(findUserByPhone(db, '+13125550199'), null);
  assert.strictEqual(findUserByEmail(db, 'Rep One <rep.one@EXAMPLE.com>').id, 1);
  assert.strictEqual(findUserByEmail(db, 'someone@else.com'), null);
});

test('createRecap drafts logs, and saveRecap writes them once', async () => {
  const db = makeDb();
  const client = fakeClient({ logs: [
    { type: 'operator_call', operator_name: 'Golden Fork', stage: 'complete', notes: 'Loved it', follow_up: 'Drop samples Thu',
      clients: [{ client_name: 'Kraft Heinz', products: [{ product_name: 'Pasta Sauce', result: 'sale', weekly_volume: 3 }] }] },
    { type: 'distributor_call', operator_name: 'Dave at GFS', distributor_id: 7, clients: [] },
  ] });
  const item = await createRecap(db, client, { userId: 1, source: 'sms', text: 'golden fork took pasta sauce 3cs/wk. saw dave at gfs', today: '2026-12-11' });
  assert.strictEqual(item.status, 'ready');
  assert.strictEqual(item.logs.length, 2);
  assert.strictEqual(client.calls[0].model, 'claude-opus-5-5');
  assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM sales_logs').get().c, 0, 'nothing saved before review');

  const saved = saveRecap(db, item.id, { logs: item.logs });
  assert.strictEqual(saved.status, 'saved');
  assert.strictEqual(saved.saved_log_ids.length, 2);
  const first = db.prepare('SELECT * FROM sales_logs ORDER BY id LIMIT 1').get();
  assert.strictEqual(first.user_id, 1);
  assert.match(first.notes, /Next step: Drop samples Thu/);
  const prod = db.prepare('SELECT * FROM sales_log_products').get();
  assert.strictEqual(prod.result, 'sale');
  assert.strictEqual(prod.weekly_volume, 3);
  assert.throws(() => saveRecap(db, item.id, { logs: item.logs }), /already saved/);
});

test('createRecap keeps the text when the AI is unavailable or fails', async () => {
  const db = makeDb();
  const noKey = await createRecap(db, null, { userId: 1, text: 'hello' });
  assert.strictEqual(noKey.status, 'failed');
  assert.strictEqual(noKey.raw_text, 'hello');

  const refusing = { beta: { messages: { create: async () => ({ stop_reason: 'refusal', content: [] }) } } };
  const refused = await createRecap(db, refusing, { userId: 1, text: 'hello' });
  assert.strictEqual(refused.status, 'failed');
  assert.match(refused.error, /declined/);
});

test('verifyMailgun checks the HMAC and timestamp', () => {
  const key = 'test-key';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const token = 'abc123';
  const signature = crypto.createHmac('sha256', key).update(timestamp + token).digest('hex');
  assert.ok(verifyMailgun({ timestamp, token, signature }, key));
  assert.ok(verifyMailgun({ signature: { timestamp, token, signature } }, key));
  assert.ok(!verifyMailgun({ timestamp, token, signature: 'bad' }, key));
  assert.ok(!verifyMailgun({ timestamp: '1000', token, signature }, key));
  assert.ok(verifyMailgun({}, undefined), 'no key configured means no check');
});

test('verifyTwilio checks the signature over URL and sorted params', () => {
  const token = 'tok';
  const url = 'https://crm.example.com/api/inbound-sms';
  const params = { From: '+13125550100', Body: 'hi', AccountSid: 'AC1' };
  const data = url + 'AccountSid' + 'AC1' + 'Body' + 'hi' + 'From' + '+13125550100';
  const sig = crypto.createHmac('sha1', token).update(data).digest('base64');
  assert.ok(verifyTwilio(url, params, sig, token));
  assert.ok(!verifyTwilio(url, { ...params, Body: 'changed' }, sig, token));
  assert.ok(!verifyTwilio(url, params, undefined, token));
});
