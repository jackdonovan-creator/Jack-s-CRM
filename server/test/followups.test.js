const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');

const comms = require('../lib/comms');
const followups = require('../lib/followups');

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, role TEXT, email TEXT, division_id INTEGER);
    CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE contacts (id INTEGER PRIMARY KEY, account_id INTEGER, first_name TEXT, last_name TEXT, title TEXT, phone TEXT, email TEXT);
    CREATE TABLE manufacturers (id INTEGER PRIMARY KEY, name TEXT, contact_name TEXT, contact_email TEXT, contact_phone TEXT);
    CREATE TABLE campaigns (id INTEGER PRIMARY KEY, name TEXT, status TEXT, sent_date TEXT, manufacturer_id INTEGER);
    CREATE TABLE campaign_recipients (id INTEGER PRIMARY KEY, campaign_id INTEGER, account_id INTEGER, contact_id INTEGER, status TEXT, sent_at TEXT);
    CREATE TABLE campaign_emails (id INTEGER PRIMARY KEY, campaign_id INTEGER, user_id INTEGER, account_id INTEGER, contact_id INTEGER, to_email TEXT, to_name TEXT, subject TEXT, body TEXT, status TEXT, sent_at TEXT);
    CREATE TABLE email_drafts (id INTEGER PRIMARY KEY, manufacturer_id INTEGER, user_id INTEGER, to_email TEXT, to_name TEXT, status TEXT, sent_at TEXT);
    CREATE TABLE recap_inbox (id INTEGER PRIMARY KEY, user_id INTEGER, status TEXT);
    CREATE TABLE sales_logs (id INTEGER PRIMARY KEY, user_id INTEGER, operator_name TEXT, activity_date TEXT);
    CREATE TABLE sample_orders (id INTEGER PRIMARY KEY, manufacturer_id INTEGER, requested_by INTEGER, approved_by INTEGER, status TEXT, to_name TEXT, to_email TEXT, subject TEXT, body TEXT, sent_at TEXT);
    CREATE TABLE sample_order_lines (id INTEGER PRIMARY KEY, order_id INTEGER);
    CREATE TABLE bd_prospects (id INTEGER PRIMARY KEY, company TEXT, contact_name TEXT, contact_email TEXT, contact_phone TEXT, stage TEXT, owner_id INTEGER,
      next_step TEXT, last_contact_at TEXT, created_at TEXT, updated_at TEXT);
    INSERT INTO users VALUES (1, 'Mona Manager', 'manager', 'mona@crm.test', 1), (2, 'Rita Rep', 'rep', 'rita@crm.test', 1),
      (3, 'Olive Office', 'office_manager', NULL, 1), (4, 'Nina BD', 'business_developer', 'nina@crm.test', NULL), (5, 'Cleo CEO', 'ceo', 'cleo@crm.test', NULL);
    INSERT INTO accounts VALUES (1, 'Golden Fork');
    INSERT INTO contacts VALUES (1, 1, 'Maria', 'Lopez', 'Chef', '312-555-0101', 'maria@fork.test');
    INSERT INTO manufacturers VALUES (1, 'Kraft Heinz', 'Michael Torres', 'michael@kh.test', NULL);
    INSERT INTO campaigns VALUES (1, 'Holiday', 'sent', '2026-12-01', 1);
    INSERT INTO campaign_emails VALUES (1, 1, 2, 1, 1, 'maria@fork.test', 'Maria Lopez', 'Holiday menu', 'Hi Maria', 'sent', datetime('now', '-5 days'));
    INSERT INTO sample_orders VALUES (1, 1, 3, 3, 'ordered', 'Michael Torres', 'michael@kh.test', 'Sample order', 'Please send', datetime('now', '-4 days'));
    INSERT INTO sample_order_lines VALUES (1, 1), (2, 1);
    INSERT INTO bd_prospects VALUES (1, 'Prairie Meats', 'Dale H', 'dale@prairie.test', NULL, 'proposal', 4, 'Send pricing', date('now', '-10 days'), date('now', '-30 days'), NULL),
      (2, 'Signed Co', 'Sam', 'sam@signed.test', NULL, 'signed', 4, NULL, date('now', '-40 days'), date('now', '-60 days'), NULL);
  `);
  comms.ensureSchema(db);
  followups.ensureSchema(db);
  return db;
}

test('an unanswered campaign email comes back to its rep after three days', () => {
  const db = makeDb();
  const f = followups.listFollowUps(db, { userId: 2 });
  assert.strictEqual(f.due.length, 1);
  assert.strictEqual(f.due[0].key, 'campaign_email:1');
  assert.strictEqual(f.due[0].days_waiting, 5);
  assert.strictEqual(f.due[0].phone, '312-555-0101');
});

test('a response from them settles the follow-up', async () => {
  const db = makeDb();
  await comms.captureReply(db, null, { from: 'maria@fork.test', subject: 'Re: Holiday', body: 'Sounds great, come by' });
  assert.strictEqual(followups.listFollowUps(db, { userId: 2 }).due.length, 0);
});

test('office manager sees unshipped sample orders; BD sees quiet prospects, not signed ones', () => {
  const db = makeDb();
  assert.deepStrictEqual(followups.listFollowUps(db, { userId: 3 }).due.map(i => i.key), ['sample_order:1']);
  assert.deepStrictEqual(followups.listFollowUps(db, { userId: 4 }).due.map(i => i.key), ['prospect:1']);
});

test('sending a follow-up restarts the wait and counts the attempt', async () => {
  const db = makeDb();
  const sent = [];
  const r = await followups.sendFollowUp(db, 'campaign_email:1', { userId: 2, subject: 'Re: Holiday menu', body: 'Checking in', send: async (m) => { sent.push(m); return { simulated: true }; } });
  assert.strictEqual(r.attempts, 1);
  assert.strictEqual(sent[0].to, 'maria@fork.test');
  const f = followups.listFollowUps(db, { userId: 2 });
  assert.strictEqual(f.due.length, 0);
  assert.strictEqual(f.upcoming[0].attempts, 1);
});

test('snooze and done take an item off the due list', () => {
  const db = makeDb();
  followups.markFollowUp(db, 'campaign_email:1', { userId: 2, status: 'snoozed', days: 3 });
  let f = followups.listFollowUps(db, { userId: 2 });
  assert.strictEqual(f.due.length, 0);
  assert.ok(f.upcoming[0].snoozed);
  followups.markFollowUp(db, 'campaign_email:1', { userId: 2, status: 'done' });
  f = followups.listFollowUps(db, { userId: 2 });
  assert.strictEqual(f.due.length + f.upcoming.length, 0);
});

test('an email written in the hub is tracked, and its answer goes back to the writer', async () => {
  const db = makeDb();
  const r = await followups.composeEmail(db, { userId: 5, to_email: 'New@Client.test', to_name: 'New Person', subject: 'Hello', body: 'Intro', follow_up_days: 2,
    send: async () => ({ simulated: true }) });
  assert.ok(r.id);
  assert.strictEqual(followups.listFollowUps(db, { userId: 5 }).upcoming.length, 1);
  const reply = await comms.captureReply(db, null, { from: 'new@client.test', subject: 'Re: Hello', body: 'Thanks, lets talk' });
  assert.strictEqual(reply.user_id, 5);
  assert.strictEqual(followups.listFollowUps(db, { userId: 5 }).upcoming.length, 0);
});

test('a reply from a prospect goes to its business developer', async () => {
  const db = makeDb();
  const reply = await comms.captureReply(db, null, { from: 'dale@prairie.test', subject: 'Re: proposal', body: 'What commission applies?' });
  assert.strictEqual(reply.user_id, 4);
  assert.strictEqual(reply.prospect_id, 1);
});

test('a response waiting more than a day is flagged; managers see it on the team view', () => {
  const db = makeDb();
  db.prepare(`INSERT INTO email_replies (user_id, from_email, from_name, subject, body, intent, status, received_at)
    VALUES (2, 'maria@fork.test', 'Maria Lopez', 'Re', 'Can you send samples?', 'sample_request', 'new', datetime('now', '-2 days'))`).run();
  assert.strictEqual(followups.listFollowUps(db, { userId: 2 }).waiting_on_you.length, 1);
  const team = followups.teamFollowUps(db, 1);
  const rita = team.find(t => t.user_id === 2);
  assert.strictEqual(rita.waiting_on_them, 1);
  assert.deepStrictEqual(followups.teamFollowUps(db, 2), []); // reps don't get a team view
});
