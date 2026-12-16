const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');
const { setKeyAccount, keyAccountIds, seedKeyAccounts, KEY_LIMIT } = require('../lib/keyAccounts');

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, role TEXT);
    CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT, status TEXT DEFAULT 'prospect');
    CREATE TABLE sales_logs (id INTEGER PRIMARY KEY, user_id INTEGER, stage TEXT, operator_name TEXT);
    CREATE TABLE rep_key_accounts (user_id INTEGER, account_id INTEGER, added_at TEXT DEFAULT (datetime('now')), PRIMARY KEY (user_id, account_id));
    INSERT INTO users VALUES (1, 'Rep One', 'rep'), (2, 'Rep Two', 'rep'), (3, 'Manager', 'manager');
  `);
  const ins = db.prepare('INSERT INTO accounts (id, name, status) VALUES (?, ?, ?)');
  for (let i = 1; i <= 60; i++) ins.run(i, `Operator ${i}`, i % 3 ? 'customer' : 'prospect');
  return db;
}

test('reps add and remove operators, up to 50', () => {
  const db = makeDb();
  for (let i = 1; i <= KEY_LIMIT; i++) setKeyAccount(db, { userId: 1, accountId: i, key: true });
  assert.strictEqual(keyAccountIds(db, 1).size, 50);
  assert.throws(() => setKeyAccount(db, { userId: 1, accountId: 51, key: true }), e => e.status === 409);
  // Re-adding one already on the list is fine when full.
  assert.strictEqual(setKeyAccount(db, { userId: 1, accountId: 1, key: true }).count, 50);
  const r = setKeyAccount(db, { userId: 1, accountId: 1, key: false });
  assert.deepStrictEqual([r.is_key, r.count], [false, 49]);
  // Lists are per rep: another rep can name the same operator.
  setKeyAccount(db, { userId: 2, accountId: 2, key: true });
  assert.strictEqual(keyAccountIds(db, 2).size, 1);
});

test('only reps have a Key 50', () => {
  const db = makeDb();
  assert.throws(() => setKeyAccount(db, { userId: 3, accountId: 1, key: true }), e => e.status === 403);
  assert.throws(() => setKeyAccount(db, { userId: 1, accountId: 999, key: true }), e => e.status === 404);
});

test('demo seed starts each rep with visited operators and never reseeds', () => {
  const db = makeDb();
  db.exec(`INSERT INTO sales_logs (user_id, stage, operator_name) VALUES (1, 'complete', 'Operator 7'), (1, 'complete', 'Operator 7'), (2, 'complete', 'Operator 9')`);
  const n = seedKeyAccounts(db, { perRep: 10 });
  assert.strictEqual(n, 20);
  assert.ok(keyAccountIds(db, 1).has(7));
  assert.ok(keyAccountIds(db, 2).has(9));
  assert.strictEqual(seedKeyAccounts(db, { perRep: 10 }), 0);
});
