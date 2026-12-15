const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');

const { searchRecords } = require('../routes/search');

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT, city TEXT, state TEXT);
    CREATE TABLE contacts (id INTEGER PRIMARY KEY, account_id INTEGER, first_name TEXT, last_name TEXT, title TEXT, email TEXT);
    CREATE TABLE opportunities (id INTEGER PRIMARY KEY, account_id INTEGER, title TEXT, updated_at TEXT);
    CREATE TABLE manufacturers (id INTEGER PRIMARY KEY, name TEXT, contact_name TEXT);
    CREATE TABLE distributors (id INTEGER PRIMARY KEY, name TEXT, territory TEXT);
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, sku TEXT, manufacturer_id INTEGER);
    INSERT INTO accounts VALUES (1, 'Golden Fork', 'Chicago', 'IL');
    INSERT INTO contacts VALUES (1, 1, 'Maria', 'Kraftson', 'Chef', 'maria@fork.test');
    INSERT INTO opportunities VALUES (1, 1, 'Golden Fork — Kraft Heinz Initiative', '2026-12-01');
    INSERT INTO manufacturers VALUES (1, 'Kraft Heinz', 'Michael');
    INSERT INTO products VALUES (1, 'Kraft Ranch 1gal', 'KH-1', 1);
  `);
  return db;
}

test('names starting with the term come first', () => {
  const r = searchRecords(makeDb(), 'kraft', 'rep');
  assert.deepStrictEqual(r.map(x => x.kind), ['manufacturer', 'product', 'contact', 'opportunity']);
});

test('office manager only finds manufacturers and products', () => {
  const r = searchRecords(makeDb(), 'kraft', 'office_manager');
  assert.deepStrictEqual(r.map(x => x.kind).sort(), ['manufacturer', 'product']);
});

test('short terms and missing tables return nothing instead of failing', () => {
  assert.deepStrictEqual(searchRecords(makeDb(), 'k', 'rep'), []);
  assert.deepStrictEqual(searchRecords(makeDb(), 'kraft', 'business_developer').map(x => x.kind), ['manufacturer']);
});
