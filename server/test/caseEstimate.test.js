const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');
const { makeEstimator } = require('../lib/caseEstimate');

test('a product line is sized from its won deals and the operator size', () => {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, category TEXT);
    CREATE TABLE opportunities (id INTEGER PRIMARY KEY, stage TEXT);
    CREATE TABLE opportunity_products (id INTEGER PRIMARY KEY, opportunity_id INTEGER, product_id INTEGER, quantity REAL);
    CREATE TABLE accounts (id INTEGER PRIMARY KEY, annual_revenue REAL);
    INSERT INTO products VALUES (1, 'Fries', 'Frozen'), (2, 'Tots', 'Frozen'), (3, 'Salt', 'Spices');
    INSERT INTO opportunities VALUES (1, 'won'), (2, 'lost');
    INSERT INTO opportunity_products VALUES (1, 1, 1, 100), (2, 1, 1, 200), (3, 2, 1, 9999), (4, 1, 3, 30);
    INSERT INTO accounts VALUES (1, 100), (2, 400), (3, 400);
  `);
  const est = makeEstimator(db);
  assert.strictEqual(est.line({ product_id: 1 }, null), 150);          // won lines only
  assert.strictEqual(est.line({ product_name: 'tots' }, null), 150);   // no deals: its category
  assert.strictEqual(est.line({ product_id: 1 }, { annual_revenue: 1600 }), 300); // 2x the median-size operator
  assert.strictEqual(est.line({ product_id: 1 }, { annual_revenue: 1 }), 75);     // floor of 0.5x
});
