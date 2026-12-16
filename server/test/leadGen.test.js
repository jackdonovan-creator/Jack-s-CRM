const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');
const lg = require('../lib/leadGen');

// Minimal schema covering the tables Generate Leads reads and writes.
function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, role TEXT, division_id INTEGER);
    CREATE TABLE manufacturers (id INTEGER PRIMARY KEY, name TEXT, tier TEXT, active INTEGER DEFAULT 1);
    CREATE TABLE distributors (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT, type TEXT DEFAULT 'restaurant', status TEXT DEFAULT 'prospect',
      city TEXT, cuisine TEXT, segment TEXT, unit_count INTEGER, purchase_potential REAL, notes TEXT, menu_text TEXT,
      distributor_id INTEGER);
    CREATE TABLE contacts (id INTEGER PRIMARY KEY, account_id INTEGER, first_name TEXT, last_name TEXT, title TEXT, is_primary INTEGER DEFAULT 0);
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, category TEXT, pack_size TEXT, manufacturer_id INTEGER,
      list_price REAL, active INTEGER DEFAULT 1);
    CREATE TABLE opportunities (id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER, title TEXT, stage TEXT,
      annual_cases REAL, expected_close_date TEXT, notes TEXT);
    CREATE TABLE opportunity_products (id INTEGER PRIMARY KEY AUTOINCREMENT, opportunity_id INTEGER, product_id INTEGER,
      quantity REAL, unit_price REAL, stage TEXT DEFAULT 'planning', loss_reason TEXT);
    CREATE TABLE opportunity_clients (id INTEGER PRIMARY KEY AUTOINCREMENT, opportunity_id INTEGER, client_name TEXT, sort_order INTEGER);
    CREATE TABLE activities (id INTEGER PRIMARY KEY, account_id INTEGER, type TEXT, subject TEXT, outcome TEXT, activity_date TEXT);
    CREATE TABLE sales_logs (id INTEGER PRIMARY KEY, user_id INTEGER, type TEXT, outcome TEXT, operator_name TEXT,
      manufacturer_id INTEGER, activity_date TEXT, notes TEXT);
    CREATE TABLE sales_targets (user_id INTEGER, manufacturer_id INTEGER, year INTEGER, quarter INTEGER, sales_calls INTEGER, campaigns INTEGER);
    CREATE TABLE client_manager_targets (manufacturer_id INTEGER, division_id INTEGER, year INTEGER, quarter INTEGER, target_cases INTEGER);
    CREATE TABLE operator_call_targets (id INTEGER PRIMARY KEY, user_id INTEGER, manufacturer_id INTEGER, year INTEGER, quarter INTEGER, operator_name TEXT);
    CREATE TABLE operator_call_target_clients (id INTEGER PRIMARY KEY, target_id INTEGER, opportunity_id INTEGER);
    CREATE TABLE trade_shows (id INTEGER PRIMARY KEY, name TEXT, show_date TEXT);
    CREATE TABLE trade_show_attendees (id INTEGER PRIMARY KEY, trade_show_id INTEGER, account_id INTEGER, contact_id INTEGER,
      notes TEXT, interest TEXT, followed_up_at TEXT);
    CREATE TABLE trade_show_products (id INTEGER PRIMARY KEY, trade_show_id INTEGER, product_id INTEGER, manufacturer_id INTEGER);
    CREATE TABLE leads (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, batch_id TEXT, year INTEGER, quarter INTEGER,
      account_id INTEGER, account_name TEXT, title TEXT, pitch TEXT, lines_json TEXT, sources_json TEXT, est_annual_cases REAL,
      generated_by TEXT, status TEXT DEFAULT 'new', dismiss_reason TEXT, opportunity_id INTEGER, planned_date TEXT,
      created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')));

    INSERT INTO users VALUES (1, 'Rep One', 'rep', 1);
    INSERT INTO manufacturers (id, name, tier) VALUES (1, 'Kraft Heinz', 'KH'), (2, 'Blue Harbor Seafood', '1'), (3, 'Verde Valley Produce', '1');
    INSERT INTO products (id, name, category, manufacturer_id) VALUES
      (10, 'Heinz Ketchup', 'Condiments', 1), (11, 'Kraft Ranch', 'Condiments', 1),
      (20, 'Salmon Fillet', 'Seafood', 2), (21, 'Shrimp 16/20', 'Seafood', 2),
      (30, 'Avocado Hass', 'Produce', 3);
    INSERT INTO accounts (id, name, cuisine, menu_text) VALUES
      (1, 'Taco Spot', 'mexican', 'Fish tacos, shrimp burrito, guacamole with avocado'),
      (2, 'Burger Barn', 'american', NULL),
      (3, 'Already Covered', 'american', NULL);
    INSERT INTO contacts VALUES (1, 1, 'Ana', 'Ruiz', 'Chef', 1);
    -- Already Covered buys all three manufacturers, so it has no whitespace.
    INSERT INTO opportunities (id, account_id, title, stage, annual_cases, expected_close_date) VALUES
      (1, 3, 'Covered', 'won', 30, '2026-02-01'), (2, 2, 'Burger KH', 'won', 50, '2026-11-01');
    INSERT INTO opportunity_products (opportunity_id, product_id, quantity, unit_price) VALUES
      (1, 10, 10, 0), (1, 20, 10, 0), (1, 30, 10, 0), (2, 10, 50, 0);
    INSERT INTO sales_targets VALUES (1, 1, 2026, 4, 4, 0), (1, 2, 2026, 4, 4, 0), (1, 3, 2026, 4, 2, 0);
    INSERT INTO sales_logs VALUES (1, 1, 'operator_call', 'no_sale', 'Burger Barn', 3, '2026-11-02', NULL);
    INSERT INTO sales_logs VALUES (2, 1, 'operator_call', 'no_sale', 'Burger Barn', 3, '2026-11-03', NULL);
    INSERT INTO client_manager_targets VALUES (2, 1, 2026, 4, 100);
    INSERT INTO trade_shows VALUES (1, 'Fall Food Show', '2026-10-05');
    INSERT INTO trade_show_attendees (id, trade_show_id, account_id, contact_id) VALUES (1, 1, 1, 1);
  `);
  return db;
}

const opts = { userId: 1, year: 2026, quarter: 4, today: '2026-12-14' };

test('gaps compare call and case targets with what was logged and won', () => {
  const db = makeDb();
  const g = lg.loadGaps(db, opts);
  const by = Object.fromEntries(g.gaps.map(x => [x.name, x]));
  assert.strictEqual(by['Verde Valley Produce'].calls_logged, 2);
  assert.strictEqual(by['Verde Valley Produce'].calls_left, 0);
  assert.strictEqual(by['Blue Harbor Seafood'].case_target, 100);
  assert.strictEqual(by['Blue Harbor Seafood'].cases_left, 100);
  assert.strictEqual(g.gaps[0].name, 'Blue Harbor Seafood'); // call gap + case gap
});

test('candidates need two gap manufacturers they do not already buy', () => {
  const db = makeDb();
  const ctx = lg.buildContext(db, { ...opts, excludeAccountIds: new Set() });
  const names = ctx.candidates.map(c => c.a.name);
  assert.ok(names.includes('Taco Spot'));
  assert.ok(!names.includes('Already Covered'));
  const taco = ctx.candidates.find(c => c.a.name === 'Taco Spot').a;
  assert.strictEqual(taco.unfollowed_shows.length, 1);
  assert.strictEqual(taco.primary_contact, 'Ana Ruiz (Chef)');
});

test('trade show contacts touched after the show are not unfollowed', () => {
  const db = makeDb();
  db.exec(`INSERT INTO activities VALUES (1, 1, 'visit', 'Follow up', NULL, '2026-10-20')`);
  const ctx = lg.buildContext(db, { ...opts, excludeAccountIds: new Set() });
  assert.strictEqual(ctx.coverage.unfollowed_trade_show_contacts, 0);
});

test('Claude output is limited to real candidates, gap manufacturers and their products', () => {
  const db = makeDb();
  const ctx = lg.buildContext(db, { ...opts, excludeAccountIds: new Set() });
  const leads = lg.normalizeLeads({
    leads: [
      { account_id: 1, title: 'Taco Spot seafood + KH', pitch: 'p', sources: ['menu', 'bogus'],
        lines: [
          { manufacturer_id: 2, product_ids: [20, 21, 10], est_annual_cases: 80 }, // 10 is not Blue Harbor's
          { manufacturer_id: 1, product_ids: [11], est_annual_cases: 'x' },
          { manufacturer_id: 99, product_ids: [1] },
        ] },
      { account_id: 999, lines: [] },                                            // not a candidate
      { account_id: 2, lines: [{ manufacturer_id: 2, product_ids: [20] }] },       // only one manufacturer
    ],
  }, ctx);
  assert.strictEqual(leads.length, 1);
  assert.deepStrictEqual(leads[0].lines.map(l => l.products.map(p => p.product_id)), [[20, 21], [11]]);
  assert.strictEqual(leads[0].lines[1].est_annual_cases, null);
  assert.deepStrictEqual(leads[0].source_keys, ['menu']);
  assert.ok(leads[0].sources.some(e => e.kind === 'trade_show' && e.attendee_id === 1));
});

test('without a key, rules build multi-manufacturer leads and say what data is missing', async () => {
  const db = makeDb();
  const r = await lg.generateLeads(db, { ...opts, client: null });
  assert.strictEqual(r.generatedBy, 'rules');
  assert.ok(r.count >= 1);
  const rows = db.prepare('SELECT * FROM leads').all().map(lg.hydrateLead);
  assert.ok(rows.every(l => l.lines.length >= 2));
  assert.ok(r.notes.some(n => /shipment/.test(n)));
  // Menu matching puts salmon/shrimp ahead for the taco place.
  const taco = rows.find(l => l.account_name === 'Taco Spot');
  assert.ok(taco);
});

test('a failed Claude call falls back to rules with a warning', async () => {
  const db = makeDb();
  const client = { beta: { messages: { create: async () => { throw new Error('boom'); } } } };
  const r = await lg.generateLeads(db, { ...opts, client });
  assert.strictEqual(r.generatedBy, 'rules');
  assert.match(r.warning, /boom/);
});

test('accepting a lead creates a planning opportunity and marks the trade show contact followed up', async () => {
  const db = makeDb();
  const client = { beta: { messages: { create: async () => ({
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: JSON.stringify({ leads: [{ account_id: 1, title: 'Taco Spot bundle', pitch: 'Fish tacos fit.',
      lines: [{ manufacturer_id: 2, product_ids: [20, 21], est_annual_cases: 80 }, { manufacturer_id: 1, product_ids: [10], est_annual_cases: 20 }] }] }) }],
  }) } } };
  const r = await lg.generateLeads(db, { ...opts, client });
  assert.strictEqual(r.generatedBy, 'claude');
  const lead = db.prepare('SELECT id FROM leads').get();

  const out = lg.acceptLead(db, lead.id, { lines: [{ manufacturer_id: 2, est_annual_cases: 60 }, { manufacturer_id: 1, est_annual_cases: 20 }], today: '2026-12-14' });
  const opp = db.prepare('SELECT * FROM opportunities WHERE id = ?').get(out.opportunity_id);
  assert.strictEqual(opp.stage, 'planning');
  assert.strictEqual(opp.annual_cases, 80);
  assert.strictEqual(opp.expected_close_date, '2026-12-31');
  const qty = db.prepare('SELECT product_id, quantity FROM opportunity_products WHERE opportunity_id = ? ORDER BY product_id').all(opp.id);
  assert.deepStrictEqual(qty, [{ product_id: 10, quantity: 20 }, { product_id: 20, quantity: 30 }, { product_id: 21, quantity: 30 }]);
  const clients = db.prepare('SELECT client_name FROM opportunity_clients WHERE opportunity_id = ? ORDER BY sort_order').all(opp.id);
  assert.deepStrictEqual(clients.map(c => c.client_name), ['Blue Harbor Seafood', 'Kraft Heinz']);
  assert.strictEqual(db.prepare('SELECT followed_up_at FROM trade_show_attendees WHERE id = 1').get().followed_up_at, '2026-12-14');
  assert.strictEqual(opp.title, 'Taco Spot bundle');
  assert.throws(() => lg.acceptLead(db, lead.id), /already accepted/);

  // Dropping a manufacturer renames the deal so it doesn't name the dropped one.
  db.exec("UPDATE leads SET status = 'new', id = 50 WHERE id = " + lead.id);
  const out2 = lg.acceptLead(db, 50, { lines: [{ manufacturer_id: 2 }] });
  assert.strictEqual(db.prepare('SELECT title FROM opportunities WHERE id = ?').get(out2.opportunity_id).title, 'Taco Spot: Blue Harbor Seafood');

  // Regenerating keeps reviewed operators out of the new batch.
  await lg.generateLeads(db, { ...opts, client: null });
  assert.ok(!db.prepare("SELECT 1 FROM leads WHERE status = 'new' AND account_id = 1").get());
});

test('day options are suggestions only; the picked one is saved for that day', async () => {
  const db = makeDb();
  const first = await lg.proposeDayLeads(db, { userId: 1, date: '2026-12-16', client: null, count: 5 });
  assert.ok(first.options.length >= 1 && first.options.length <= 5);
  assert.strictEqual(new Set(first.options.map(o => o.account_id)).size, first.options.length);
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM leads').get().c, 0);

  const pick = first.options[0];
  lg.addDayLead(db, { userId: 1, date: '2026-12-16', lead: pick });
  const again = lg.addDayLead(db, { userId: 1, date: '2026-12-16', lead: pick });
  assert.ok(again.duplicate);
  const planned = db.prepare("SELECT account_id FROM leads WHERE planned_date = '2026-12-16'").all();
  assert.deepStrictEqual(planned.map(r => r.account_id), [pick.account_id]);

  // A quarter-wide run and another day's options don't repeat that operator.
  await lg.generateLeads(db, { ...opts, client: null });
  const next = await lg.proposeDayLeads(db, { userId: 1, date: '2026-12-17', client: null });
  assert.ok(!next.options.some(o => o.account_id === pick.account_id));
  assert.throws(() => lg.addDayLead(db, { userId: 1, date: '2026-12-17', lead: { account_id: 99999 } }));
});

test('Key 50 operators are weighted up and labelled in leads and the prompt', async () => {
  const db = makeDb();
  db.exec(`
    CREATE TABLE rep_key_accounts (user_id INTEGER, account_id INTEGER, added_at TEXT, PRIMARY KEY (user_id, account_id));
    INSERT INTO accounts (id, name, cuisine) VALUES (4, 'Pizza Pal', 'pizza'), (5, 'Deli Dan', 'deli');
    INSERT INTO users VALUES (2, 'Rep Two', 'rep', 1);
  `);
  const rank = () => lg.buildContext(db, { ...opts, excludeAccountIds: new Set() }).candidates.map(c => c.a.name);
  const before = rank();
  assert.ok(before.indexOf('Pizza Pal') < before.indexOf('Deli Dan')); // equal scores, Pizza Pal first by id

  db.exec(`INSERT INTO rep_key_accounts (user_id, account_id) VALUES (1, 5)`);
  const ctx = lg.buildContext(db, { ...opts, excludeAccountIds: new Set() });
  const after = ctx.candidates.map(c => c.a.name);
  assert.strictEqual(after[0], 'Deli Dan'); // the relationship outranks a menu + trade show contact
  assert.match(lg.buildPrompt(ctx, 3), /"key_relationship":true/);

  const leads = lg.generateWithRules(ctx, 3);
  const deli = leads.find(l => l.account_name === 'Deli Dan');
  assert.ok(deli.sources.some(e => e.kind === 'key50'));
  assert.match(deli.pitch, /Key 50/);
  // Another rep's Key 50 doesn't count for this rep.
  const other = lg.buildContext(db, { ...opts, userId: 2, excludeAccountIds: new Set() });
  assert.ok(!other.candidates.some(c => c.a.key_operator));
});
