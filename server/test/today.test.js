const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');
const { buildToday, initiativeStatus, quarterBounds } = require('../lib/today');

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, role TEXT);
    CREATE TABLE manufacturers (id INTEGER PRIMARY KEY, name TEXT, tier TEXT);
    CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT, city TEXT, status TEXT,
      purchase_potential REAL, unit_count INTEGER);
    CREATE TABLE opportunities (id INTEGER PRIMARY KEY, account_id INTEGER, title TEXT, stage TEXT,
      annual_cases REAL, expected_close_date TEXT, initiative_id INTEGER);
    CREATE TABLE opportunity_products (id INTEGER PRIMARY KEY, opportunity_id INTEGER, quantity REAL);
    CREATE TABLE activities (id INTEGER PRIMARY KEY, account_id INTEGER, opportunity_id INTEGER, activity_date TEXT);
    CREATE TABLE sales_logs (id INTEGER PRIMARY KEY, user_id INTEGER, type TEXT, stage TEXT, operator_name TEXT,
      distributor_id INTEGER, distributor_name TEXT, manufacturer_id INTEGER, activity_date TEXT, notes TEXT);
    CREATE TABLE sales_log_clients (id INTEGER PRIMARY KEY, sales_log_id INTEGER, client_number INTEGER, client_name TEXT);
    CREATE TABLE operator_call_targets (id INTEGER PRIMARY KEY, user_id INTEGER, manufacturer_id INTEGER,
      year INTEGER, quarter INTEGER, operator_name TEXT, due_date TEXT);
    CREATE TABLE operator_call_target_clients (id INTEGER PRIMARY KEY, target_id INTEGER, account_id INTEGER, opportunity_id INTEGER);
    CREATE TABLE distributor_initiatives (id INTEGER PRIMARY KEY, user_id INTEGER, manufacturer_id INTEGER,
      distributor_id INTEGER, distributor_name TEXT, year INTEGER, quarter INTEGER, due_date TEXT);
    CREATE TABLE distributor_initiative_products (id INTEGER PRIMARY KEY, initiative_id INTEGER, stage TEXT);

    INSERT INTO users VALUES (1, 'Rep One', 'rep'), (2, 'Rep Two', 'rep');
    INSERT INTO manufacturers VALUES (1, 'Kraft Heinz', 'KH'), (2, 'Small Co', '2');
    INSERT INTO accounts VALUES
      (1, 'Golden Fork', 'Chicago', 'customer', NULL, NULL),
      (2, 'Big Hotel',   'Chicago', 'prospect', 500000, 3),
      (3, 'Fresh Visit', 'Chicago', 'customer', 900000, 1),
      (4, 'Quiet Diner', 'Chicago', 'prospect', NULL, NULL);
  `);
  return db;
}

test('quarterBounds and initiativeStatus', () => {
  assert.deepStrictEqual(quarterBounds(2026, 4), { start: '2026-10-01', end: '2026-12-31' });
  assert.deepStrictEqual(initiativeStatus({ dueDate: '2026-12-01', year: 2026, quarter: 4 }, '2026-12-11'), { status: 'overdue', days: 10 });
  assert.deepStrictEqual(initiativeStatus({ dueDate: '2026-12-20', year: 2026, quarter: 4 }, '2026-12-11'), { status: 'due_soon', days: 9 });
  assert.strictEqual(initiativeStatus({ dueDate: '2027-03-01', year: 2027, quarter: 1 }, '2026-12-11'), null);
  // No due date, past mid-quarter, never called -> not started; called -> fine
  assert.deepStrictEqual(initiativeStatus({ dueDate: null, year: 2026, quarter: 4 }, '2026-12-11'), { status: 'not_started', days: null });
  assert.strictEqual(initiativeStatus({ dueDate: null, year: 2026, quarter: 4, lastCallDate: '2026-11-02' }, '2026-12-11'), null);
});

test('builds a rep home from calendar, deals and initiatives', () => {
  const db = makeDb();
  db.exec(`
    -- today's planned call, one missed call last week, and another rep's call
    INSERT INTO sales_logs (user_id, type, stage, operator_name, manufacturer_id, activity_date) VALUES
      (1, 'operator_call', 'planning', 'Golden Fork', 1, '2026-12-11'),
      (1, 'operator_call', 'planning', 'Quiet Diner', 2, '2026-12-08'),
      (2, 'operator_call', 'planning', 'Big Hotel',   1, '2026-12-11');
    -- KH initiative at Golden Fork, overdue and unresolved
    INSERT INTO operator_call_targets VALUES (10, 1, 1, 2026, 4, 'Golden Fork', '2026-12-01');
    INSERT INTO opportunities VALUES (100, 1, 'KH sauces', 'in_process', 200, '2026-12-01', NULL);
    INSERT INTO operator_call_target_clients VALUES (1, 10, 1, 100);
    -- Resolved initiative should not appear
    INSERT INTO operator_call_targets VALUES (11, 1, 2, 2026, 4, 'Big Hotel', '2026-12-01');
    INSERT INTO opportunities VALUES (101, 2, 'Small Co line', 'won', 50, '2026-11-15', NULL);
    INSERT INTO operator_call_target_clients VALUES (2, 11, 2, 101);
    -- Distributor initiative deal closing soon, its initiative not behind
    INSERT INTO distributor_initiatives VALUES (20, 1, 2, NULL, 'Sysco', 2027, 1, '2027-02-01');
    INSERT INTO distributor_initiative_products VALUES (1, 20, 'planning');
    INSERT INTO opportunities VALUES (102, 2, 'Sysco pull-through', 'planning', NULL, '2026-12-18', 20);
    INSERT INTO opportunity_products VALUES (1, 102, 40), (2, 102, 60);
    -- Fresh Visit was touched 3 days ago so isn't suggested
    INSERT INTO activities VALUES (1, 3, NULL, '2026-12-08');
  `);

  const d = buildToday(db, { userId: 1, today: '2026-12-11' });

  assert.deepStrictEqual(d.scheduled.map(s => s.name), ['Golden Fork']);

  assert.deepStrictEqual(d.behind_initiatives.items.map(b => [b.title, b.status]), [['Kraft Heinz at Golden Fork', 'overdue']]);

  // Golden Fork's deal is covered by the behind initiative, so follow-ups are the
  // missed call and the Sysco deal that closes in a week.
  assert.deepStrictEqual(d.follow_ups.items.map(f => f.kind), ['unlogged_call', 'deal']);
  assert.match(d.follow_ups.items[0].title, /Quiet Diner/);
  assert.match(d.follow_ups.items[1].detail, /Closes in 7 days/);

  // Golden Fork is scheduled today and Fresh Visit was just touched: neither is suggested.
  // Big Hotel has open deals (cases from SKU lines when annual_cases is blank) and potential.
  const names = d.suggested_accounts.items.map(s => s.name);
  assert.deepStrictEqual(names, ['Big Hotel']);
  assert.ok(d.suggested_accounts.items[0].reasons.some(r => r.includes('100 cases/yr')));
});

test('returns null for an unknown user', () => {
  assert.strictEqual(buildToday(makeDb(), { userId: 99, today: '2026-12-11' }), null);
});

test('the calendar covers Monday to Friday: calls still to do plus ones already logged', () => {
  const db = makeDb();
  db.exec(`
    INSERT INTO sales_logs (user_id, type, stage, operator_name, manufacturer_id, activity_date) VALUES
      (1, 'operator_call', 'complete', 'Done Tuesday', 1, '2026-12-08'),
      (1, 'operator_call', 'planning', 'Missed Monday', 1, '2026-12-07'),
      (1, 'operator_call', 'planning', 'Friday Lunch', 1, '2026-12-11'),
      (1, 'operator_call', 'planning', 'Sunday Brunch', 1, '2026-12-13'),
      (1, 'operator_call', 'planning', 'Next Week Cafe', 1, '2026-12-14');
  `);
  const d = buildToday(db, { userId: 1, today: '2026-12-11' });
  assert.strictEqual(d.week_start, '2026-12-07');
  assert.strictEqual(d.week_end, '2026-12-11');
  // Missed Monday (planned, never logged) is a follow-up, not a calendar entry;
  // the weekend is left out; next week's calls sit on next week's days.
  assert.deepStrictEqual(d.scheduled.map(s => s.name), ['Done Tuesday', 'Friday Lunch']);
  assert.deepStrictEqual(d.days.map(x => x.date), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11',
    '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
  assert.deepStrictEqual(d.days[5].calls.map(c => c.name), ['Next Week Cafe']);
});
