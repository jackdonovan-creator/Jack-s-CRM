const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');
const { coverage, suggestions } = require('../lib/initiativePlanning');

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE manufacturers (id INTEGER PRIMARY KEY, name TEXT, tier TEXT, active INTEGER DEFAULT 1);
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, category TEXT, manufacturer_id INTEGER, active INTEGER DEFAULT 1);
    CREATE TABLE distributors (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT, type TEXT, city TEXT, annual_revenue REAL, menu_text TEXT, distributor_id INTEGER);
    CREATE TABLE divisions (id INTEGER PRIMARY KEY, name TEXT, city TEXT, sort_order INTEGER);
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, role TEXT, division_id INTEGER);
    CREATE TABLE opportunities (id INTEGER PRIMARY KEY, stage TEXT, annual_cases REAL);
    CREATE TABLE opportunity_products (id INTEGER PRIMARY KEY, opportunity_id INTEGER, product_id INTEGER, quantity REAL);
    CREATE TABLE sales_logs (id INTEGER PRIMARY KEY, operator_name TEXT);
    CREATE TABLE sales_log_clients (id INTEGER PRIMARY KEY, sales_log_id INTEGER);
    CREATE TABLE sales_log_products (id INTEGER PRIMARY KEY, client_id INTEGER, product_name TEXT);
    CREATE TABLE client_manager_targets (manufacturer_id INTEGER, division_id INTEGER, year INTEGER, quarter INTEGER, target_cases INTEGER);
    CREATE TABLE operator_call_targets (id INTEGER PRIMARY KEY, user_id INTEGER, year INTEGER, quarter INTEGER, operator_name TEXT, division_id INTEGER);
    CREATE TABLE operator_call_target_clients (id INTEGER PRIMARY KEY, target_id INTEGER, client_name TEXT, opportunity_id INTEGER);
    CREATE TABLE initiative_plan_skips (account_id INTEGER, year INTEGER, quarter INTEGER);

    INSERT INTO divisions VALUES (1, 'Chicago Division', 'Chicago, IL', 1);
    INSERT INTO manufacturers VALUES (1, 'Kraft Heinz', 'KH', 1), (2, 'Summit Ridge', '1', 1), (3, 'Verde Valley', '1', 1), (4, 'Small Co', '2', 1);
    INSERT INTO products VALUES (1, 'Heinz Ketchup 1gal', 'condiment', 1, 1), (2, 'Applewood Bacon', 'pork', 2, 1),
      (3, 'Romaine Hearts', 'produce', 3, 1), (4, 'Pancake Mix', 'bakery', 4, 1);
    INSERT INTO accounts VALUES
      (1, 'Brunch House', 'restaurant', 'Chicago', NULL, 'Bacon and eggs, burger with ketchup, pancake stack', NULL),
      (2, 'Salad Spot', 'restaurant', 'Chicago', NULL, 'Romaine caesar', NULL);
    INSERT INTO client_manager_targets VALUES (1, 1, 2027, 1, 500), (2, 1, 2027, 1, 200);
  `);
  return db;
}

test('suggests operators where two or more top clients fit, leaving out lower tiers', () => {
  const db = makeDb();
  const s = suggestions(db, { year: 2027, quarter: 1 });
  assert.strictEqual(s.length, 1);
  assert.strictEqual(s[0].operator_name, 'Brunch House');
  assert.deepStrictEqual(s[0].clients.map(c => c.name).sort(), ['Kraft Heinz', 'Summit Ridge']);
  assert.strictEqual(s[0].division_id, 1);
});

test('clients already planned at the operator, and skipped operators, drop out', () => {
  const db = makeDb();
  db.exec(`INSERT INTO operator_call_targets VALUES (1, NULL, 2027, 1, 'Brunch House', 1);
           INSERT INTO opportunities VALUES (1, 'planning', 120);
           INSERT INTO operator_call_target_clients VALUES (1, 1, 'Kraft Heinz', 1);`);
  assert.strictEqual(suggestions(db, { year: 2027, quarter: 1 }).length, 0, 'only one top client left there');
  const cov = coverage(db, { year: 2027, quarter: 1 });
  const kh = cov.find(c => c.name === 'Kraft Heinz');
  assert.deepStrictEqual([kh.target_cases, kh.planned_cases, kh.initiatives], [500, 120, 1]);

  const db2 = makeDb();
  db2.exec('INSERT INTO initiative_plan_skips VALUES (1, 2027, 1)');
  assert.strictEqual(suggestions(db2, { year: 2027, quarter: 1 }).length, 0);
});
