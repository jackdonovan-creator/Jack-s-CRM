const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');
const seg = require('../lib/segmentInitiatives');

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE manufacturers (id INTEGER PRIMARY KEY, name TEXT, tier TEXT, active INTEGER DEFAULT 1);
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, category TEXT, manufacturer_id INTEGER, active INTEGER DEFAULT 1);
    CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT, type TEXT, city TEXT, phone TEXT, cuisine TEXT, segment TEXT, menu_text TEXT,
      annual_revenue REAL, unit_count INTEGER, purchase_potential REAL);
    CREATE TABLE divisions (id INTEGER PRIMARY KEY, name TEXT, city TEXT, sort_order INTEGER);
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, role TEXT, division_id INTEGER);
    CREATE TABLE opportunities (id INTEGER PRIMARY KEY, account_id INTEGER, stage TEXT, annual_cases REAL);
    CREATE TABLE opportunity_products (id INTEGER PRIMARY KEY, opportunity_id INTEGER, product_id INTEGER, quantity REAL);
    CREATE TABLE sales_logs (id INTEGER PRIMARY KEY, operator_name TEXT, stage TEXT, activity_date TEXT);
    CREATE TABLE initiatives (id INTEGER PRIMARY KEY, year INTEGER, quarter INTEGER, segment TEXT, name TEXT, notes TEXT, per_division INTEGER DEFAULT 50);
    CREATE TABLE initiative_clients (initiative_id INTEGER, manufacturer_id INTEGER);
    CREATE TABLE initiative_products (initiative_id INTEGER, product_id INTEGER);
    CREATE TABLE initiative_accounts (id INTEGER PRIMARY KEY, initiative_id INTEGER, account_id INTEGER, division_id INTEGER, user_id INTEGER,
      score REAL, reason TEXT, est_cases INTEGER, status TEXT DEFAULT 'open', UNIQUE(initiative_id, account_id));

    INSERT INTO divisions VALUES (1, 'Chicago Division', 'Chicago, IL', 1);
    INSERT INTO users VALUES (1, 'Ann', 'rep', 1), (2, 'Ben', 'rep', 1);
    INSERT INTO manufacturers VALUES (1, 'Kraft Heinz', 'KH', 1), (2, 'Dairy Co', '1', 1);
    INSERT INTO products VALUES (1, 'Kraft Ranch Dressing 1gal', 'dressing', 1, 1), (2, 'Shredded Mozzarella 5lb', 'cheese', 2, 1),
      (3, 'Heinz Yellow Mustard 1gal', 'condiment', 1, 1);
    INSERT INTO accounts VALUES
      (1, 'Belmont Slice House', 'restaurant', 'Chicago', NULL, 'Pizza', 'Independent', 'pepperoni pizza, wings with ranch', 500000, 1, NULL),
      (2, 'Big Pie Co', 'restaurant', 'Chicago', NULL, 'Pizza', 'Chain', 'cheese pizza', 2000000, 6, NULL),
      (3, 'Corner Spot', 'restaurant', 'Evanston', NULL, NULL, NULL, 'calzone, garlic knots, salad', 300000, 1, NULL),
      (4, 'Taqueria Uno', 'restaurant', 'Chicago', NULL, 'Mexican', NULL, 'tacos', 400000, 1, NULL);
    INSERT INTO initiatives VALUES (1, 2027, 1, 'pizza', 'Q1 Pizza', NULL, 50);
    INSERT INTO initiative_clients VALUES (1, 1), (1, 2);
    INSERT INTO initiative_products VALUES (1, 1), (1, 2);
  `);
  return db;
}

test('finds operators that fit the segment by cuisine, name or menu, not others', () => {
  const db = makeDb();
  const picks = seg.findOperators(db, 1);
  assert.deepStrictEqual(picks.map(p => p.name).sort(), ['Belmont Slice House', 'Big Pie Co', 'Corner Spot']);
  assert.ok(picks.every(p => p.division_id === 1));
  assert.match(picks.find(p => p.name === 'Belmont Slice House').reason, /menu fits Kraft Ranch/);
});

test('keeps at most per_division and skips operators on another initiative this quarter', () => {
  const db = makeDb();
  assert.strictEqual(seg.findOperators(db, 1, { perDivision: 2 }).length, 2);
  db.exec(`INSERT INTO initiatives VALUES (2, 2027, 1, 'burgers', 'Q1 Bars', NULL, 50);
           INSERT INTO initiative_accounts (initiative_id, account_id, division_id) VALUES (2, 2, 1);`);
  assert.ok(!seg.findOperators(db, 1).some(p => p.name === 'Big Pie Co'));
});

test('suggests products whose names fit the segment', () => {
  const db = makeDb();
  assert.deepStrictEqual(seg.suggestProducts(db, 'pizza', [1, 2]).sort(), [1, 2]);
});

test('split evenly gives each rep an even share', () => {
  const db = makeDb();
  seg.saveAccounts(db, 1, seg.findOperators(db, 1));
  assert.strictEqual(seg.splitEvenly(db, 1, 1), 3);
  const counts = db.prepare('SELECT user_id, COUNT(*) AS n FROM initiative_accounts GROUP BY user_id ORDER BY user_id').all();
  assert.deepStrictEqual(counts.map(c => c.n), [2, 1]);
  assert.strictEqual(seg.initiativeAccounts(db, 1, { userId: 1 }).length, 2);
});

test('operatorSegment labels an operator from cuisine, type, name or menu', () => {
  const { operatorSegment } = require('../lib/segmentInitiatives');
  assert.equal(operatorSegment({ name: 'Rosa', cuisine: 'mexican' }), 'Mexican');
  assert.equal(operatorSegment({ name: 'Lincoln Elementary', type: 'school' }), 'K-12 schools');
  assert.equal(operatorSegment({ name: 'Bucktown Slice House' }), 'Pizza');
  assert.equal(operatorSegment({ name: 'Corner Spot', menu_text: 'tacos, burritos, quesadillas' }), 'Mexican');
  assert.equal(operatorSegment({ name: 'Corner Spot', cuisine: 'peruvian' }), 'Peruvian');
  assert.equal(operatorSegment({ name: 'Corner Spot' }), null);
});
