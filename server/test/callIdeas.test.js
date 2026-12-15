const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');
const { callIdeas } = require('../lib/callIdeas');

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE manufacturers (id INTEGER PRIMARY KEY, name TEXT, tier TEXT, active INTEGER DEFAULT 1);
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, category TEXT, manufacturer_id INTEGER, active INTEGER DEFAULT 1);
    CREATE TABLE sales_logs (id INTEGER PRIMARY KEY, operator_name TEXT);
    CREATE TABLE sales_log_clients (id INTEGER PRIMARY KEY, sales_log_id INTEGER, client_number INTEGER, client_name TEXT);
    CREATE TABLE sales_log_products (id INTEGER PRIMARY KEY, client_id INTEGER, product_id INTEGER, product_name TEXT, result TEXT);
    INSERT INTO manufacturers VALUES (1, 'Spud Co', '1', 1), (2, 'Bird Co', '1', 1), (3, 'Sauce Co', 'KH', 1);
    INSERT INTO products VALUES
      (1, 'Crinkle Cut French Fries 6x5lb', 'Frozen', 1, 1),
      (2, 'Chicken Wing Jumbo 40lb', 'Poultry', 2, 1),
      (3, 'Ketchup #10 Can', 'Condiments', 3, 1);
    INSERT INTO sales_logs VALUES (1, 'Burger Barn');
    INSERT INTO sales_log_clients VALUES (1, 1, 1, 'Bird Co');
    INSERT INTO sales_log_products VALUES (1, 1, 2, 'Chicken Wing Jumbo 40lb', 'no_sale');
  `);
  return db;
}

test('fries on the menu and never shown: suggest the fries maker', () => {
  const db = makeDb();
  const r = callIdeas(db, { operatorName: 'Burger Barn', menu: 'Smash burgers, hand-cut fries, buffalo wings', showingNames: ['Sauce Co'] });
  assert.deepStrictEqual(r.ideas.map(i => i.manufacturer), ['Spud Co']); // wings already shown, Sauce Co already on the call
  assert.match(r.ideas[0].why, /hand-cut fries/);
});

test('no menu means no ideas, and says why', () => {
  assert.deepStrictEqual(callIdeas(makeDb(), { operatorName: 'X', menu: null }), { ideas: [], reason: 'no_menu' });
});
