const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');
const { expireInactiveDeals } = require('../lib/inactiveDeals');

test('open deals untouched for 14 days are closed as lost for inactivity', () => {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE opportunities (id INTEGER PRIMARY KEY, stage TEXT, loss_reason TEXT, updated_at TEXT);
    CREATE TABLE opportunity_products (id INTEGER PRIMARY KEY, opportunity_id INTEGER, stage TEXT, loss_reason TEXT);
    CREATE TABLE activities (id INTEGER PRIMARY KEY, opportunity_id INTEGER, created_at TEXT);
    INSERT INTO opportunities VALUES
      (1, 'planning',   NULL, '2026-12-01 09:00:00'),  -- stale
      (2, 'in_process', NULL, '2026-12-10 09:00:00'),  -- edited 7 days ago
      (3, 'in_process', NULL, '2026-11-20 09:00:00'),  -- stale edit, but a call logged on it this week
      (4, 'won',        NULL, '2026-10-01 09:00:00'),  -- decided deals are left alone
      (5, 'in_process', NULL, '2026-12-03 08:00:00');  -- exactly 14 days + 1 hour
    INSERT INTO opportunity_products VALUES (1, 1, 'planning', NULL), (2, 1, 'lost', 'price'), (3, 5, 'in_process', NULL);
    INSERT INTO activities VALUES (1, 3, '2026-12-15 10:00:00');
  `);
  const closed = expireInactiveDeals(db, { now: new Date('2026-12-17T09:00:00Z') });
  assert.deepStrictEqual(closed.sort(), [1, 5]);
  const opp = id => db.prepare('SELECT stage, loss_reason FROM opportunities WHERE id = ?').get(id);
  assert.deepStrictEqual({ ...opp(1) }, { stage: 'lost', loss_reason: 'inactivity' });
  assert.strictEqual(opp(2).stage, 'in_process');
  assert.strictEqual(opp(3).stage, 'in_process');
  assert.strictEqual(opp(4).stage, 'won');
  const lines = db.prepare('SELECT id, stage, loss_reason FROM opportunity_products ORDER BY id').all().map(r => ({ ...r }));
  assert.deepStrictEqual(lines, [
    { id: 1, stage: 'lost', loss_reason: 'inactivity' },
    { id: 2, stage: 'lost', loss_reason: 'price' },        // already-lost line keeps its reason
    { id: 3, stage: 'lost', loss_reason: 'inactivity' },
  ]);
  assert.deepStrictEqual(expireInactiveDeals(db, { now: new Date('2026-12-17T09:00:00Z') }), []);
});
