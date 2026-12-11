const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const { readSheet, autoMapping, buildAccounts, parseNumber } = require('../lib/accountImport');

const fixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'pivot_accounts.csv'));

test('parseNumber handles currency, commas and percentages', () => {
  assert.strictEqual(parseNumber('$321,864'), 321864);
  assert.strictEqual(parseNumber('3218.64'), 3218.64);
  assert.strictEqual(parseNumber('(12)'), -12);
  assert.strictEqual(parseNumber('1.00%'), null);
  assert.strictEqual(parseNumber(''), null);
});

test('auto-maps the Chicago pivot export headers', () => {
  const { headers } = readSheet(fixture);
  assert.strictEqual(headers[0], 'Row Labels'); // BOM stripped
  assert.ok(headers.includes('Soup Actual') && headers.includes('Soup Actual (2)'));
  const m = autoMapping(headers);
  assert.strictEqual(m['Row Labels'], 'name');
  assert.strictEqual(m['Number of Units'], 'unit_count');
  assert.strictEqual(m['Purchase Potential'], 'purchase_potential');
  assert.strictEqual(m['Point of Contact'], 'contact_name');
  assert.strictEqual(m['Distributor'], 'distributor');
  assert.strictEqual(m['Xceed Rep'], 'rep');
  assert.strictEqual(m['GPO'], 'gpo');
  assert.strictEqual(m['Ketchup - Actual'], undefined);
});

test('pivot export: group rows become cuisine/segment, totals are dropped', () => {
  const { headers, rows } = readSheet(fixture);
  const { accounts, skipped, pivot } = buildAccounts(headers, rows, autoMapping(headers));
  assert.ok(pivot);
  assert.deepStrictEqual(accounts.map(a => a.name), ['Sample Empanadas', 'Sample Pizza And Pasta', 'Avanti Sample Cafe']);
  assert.strictEqual(skipped, 2); // (blank) + Grand Total

  const [emp, pizza] = accounts;
  assert.strictEqual(emp.cuisine, 'argentinean');
  assert.strictEqual(emp.segment, 'southamerican');
  assert.strictEqual(emp.unit_count, 3);
  assert.strictEqual(emp.purchase_potential, 321864);
  assert.strictEqual(emp.type, 'restaurant');
  assert.strictEqual(emp.status, 'prospect');

  // group rows that carry subtotals ("italian" twice) are still treated as headers
  assert.strictEqual(pizza.cuisine, 'italian');
  assert.strictEqual(pizza.segment, 'italian');
  assert.strictEqual(pizza.contact_name, 'Jane Q Doe');
  assert.strictEqual(pizza.distributor, 'Sysco Chicago');
  assert.match(pizza.notes, /Rep: Pat Rep/);
  assert.match(pizza.notes, /GPO: Premier/);
});

test('flat files import every named row and accept xlsx', () => {
  const ws = XLSX.utils.aoa_to_sheet([
    ['Business Name', 'City', 'State', 'Annual Revenue', 'Type', 'Status'],
    ['Lakeside Grill', 'Evanston', 'IL', '$1,200,000', 'Restaurant', 'Customer'],
    ['', 'Nowhere', 'IL', '', '', ''],
    ['St. Mary Hospital', 'Chicago', 'IL', '', 'healthcare', 'weird'],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  const { headers, rows } = readSheet(buf);
  const { accounts, skipped, pivot } = buildAccounts(headers, rows, autoMapping(headers));
  assert.ok(!pivot);
  assert.strictEqual(skipped, 1);
  assert.strictEqual(accounts.length, 2);
  assert.strictEqual(accounts[0].annual_revenue, 1200000);
  assert.strictEqual(accounts[0].status, 'customer');
  assert.strictEqual(accounts[1].type, 'healthcare');
  assert.strictEqual(accounts[1].status, 'prospect');
  assert.strictEqual(accounts[1].cuisine, null);
});
