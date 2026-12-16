const test = require('node:test');
const assert = require('node:assert');
const { buildPullList, pullEmail, pullWindow, dueWeek } = require('../lib/samplePull');

const line = (o) => ({ rep_id: 1, rep_name: 'Ana', date: '2026-12-15', call_id: 10, call_name: 'Gibsons', manufacturer: 'Kraft Heinz', product: 'Ketchup', item_id: 1, location: 'warehouse', on_hand: 1, pulled: false, ...o });
const lines = [
  line({ line_id: 1 }),
  line({ line_id: 2, rep_id: 2, rep_name: 'Ben', call_id: 11, call_name: 'Alinea' }),
  line({ line_id: 3, product: 'Salmon', manufacturer: 'Blue Harbor', item_id: 2, location: 'freezer', on_hand: 4, pulled: true }),
  line({ line_id: 4, date: '2026-12-16', call_id: 12, call_name: 'Au Cheval', product: 'Onion rings', item_id: null, location: null, on_hand: null }),
];

test('pullWindow covers Tuesday through the next Monday', () => {
  assert.deepStrictEqual(pullWindow('2026-12-14'), { from: '2026-12-15', to: '2026-12-21' });
});

test('buildPullList totals each product once per spot, freezer first, missing last', () => {
  const { pick, totals } = buildPullList(lines);
  assert.deepStrictEqual(pick.map(p => [p.location, p.product, p.needed]), [
    ['freezer', 'Salmon', 1], ['warehouse', 'Ketchup', 2], ['missing', 'Onion rings', 1],
  ]);
  const ketchup = pick.find(p => p.product === 'Ketchup');
  assert.strictEqual(ketchup.short, 1);
  assert.deepStrictEqual(ketchup.reps, ['Ana', 'Ben']);
  assert.deepStrictEqual(ketchup.line_ids, [1, 2]);
  assert.deepStrictEqual(totals, { items: 4, pulled: 1, bags: 3, reps: 2, missing: 1, short: 1 });
});

test('buildPullList makes one bag per rep per day with calls inside', () => {
  const { bags } = buildPullList(lines);
  assert.deepStrictEqual(bags.map(b => [b.rep_name, b.date, b.calls.length, b.items]), [
    ['Ana', '2026-12-15', 1, 2], ['Ana', '2026-12-16', 1, 1], ['Ben', '2026-12-15', 1, 1],
  ]);
  assert.strictEqual(bags[1].missing, 1);
  assert.strictEqual(bags[0].day, 'Tue, Dec 15');
});

test('pullEmail lists the pull by spot, then the bags', () => {
  const { subject, text } = pullEmail({ weekOf: '2026-12-14', list: buildPullList(lines), link: 'https://crm/x', recipientName: 'Demetra Smith' });
  assert.match(subject, /4 samples for Tue, Dec 15 to Mon, Dec 21/);
  assert.match(text, /^Hi Demetra,/);
  assert.match(text, /Freezer\n\[ \] 1 x Salmon - Blue Harbor/);
  assert.match(text, /2 x Ketchup - Kraft Heinz {2}\(only 1 on hand\)/);
  assert.match(text, /Not in the sample room\n\[ \] 1 x Onion rings/);
  assert.match(text, /Ana - Wed, Dec 16\n {2}Au Cheval\n {4}\[ \] Onion rings \(Kraft Heinz\) - not in sample room/);
  assert.ok(text.indexOf('1. PULL') < text.indexOf('2. BAG'));
  assert.match(text, /https:\/\/crm\/x/);
});

test('dueWeek: Monday from the send hour, catches up through Thursday, never Friday or weekend', () => {
  const cfg = { timeZone: 'America/Chicago', hour: 13 };
  assert.strictEqual(dueWeek(new Date('2026-12-14T18:00:00Z'), cfg), null);          // Mon 12 PM CT
  assert.strictEqual(dueWeek(new Date('2026-12-14T19:00:00Z'), cfg), '2026-12-14');  // Mon 1 PM CT
  assert.strictEqual(dueWeek(new Date('2026-12-17T15:00:00Z'), cfg), '2026-12-14');  // Thu
  assert.strictEqual(dueWeek(new Date('2026-12-18T15:00:00Z'), cfg), null);          // Fri
  assert.strictEqual(dueWeek(new Date('2026-12-20T15:00:00Z'), cfg), null);          // Sun
});
