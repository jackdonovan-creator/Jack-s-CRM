const test = require('node:test');
const assert = require('node:assert');
const {
  weekStartOf, dueWeeks, recapRangeForWeek, buildRecapContext, parseEmail, hasNews,
} = require('../lib/manufacturerRecap');

const schedule = { timeZone: 'America/Chicago', scheduleDay: 5, scheduleHour: 13 };

test('weekStartOf returns the Monday of the week', () => {
  assert.strictEqual(weekStartOf('2026-12-11'), '2026-12-07'); // Friday
  assert.strictEqual(weekStartOf('2026-12-13'), '2026-12-07'); // Sunday
  assert.strictEqual(weekStartOf('2026-12-07'), '2026-12-07'); // Monday
});

test('dueWeeks waits for Friday 1 PM Central before including this week', () => {
  // Friday 12:30 PM Central = 18:30 UTC
  assert.deepStrictEqual(dueWeeks(new Date('2026-12-11T18:30:00Z'), schedule), ['2026-11-30']);
  // Friday 1:05 PM Central
  assert.deepStrictEqual(dueWeeks(new Date('2026-12-11T19:05:00Z'), schedule), ['2026-11-30', '2026-12-07']);
  // Saturday catch-up after sleeping through Friday
  assert.deepStrictEqual(dueWeeks(new Date('2026-12-12T15:00:00Z'), schedule), ['2026-11-30', '2026-12-07']);
});

test('dueWeeks uses the local date, not UTC, near midnight', () => {
  // Monday 02:00 UTC is still Sunday evening in Chicago: last week is still "this week".
  assert.deepStrictEqual(dueWeeks(new Date('2026-12-14T02:00:00Z'), schedule), ['2026-11-30', '2026-12-07']);
});

test('recapRangeForWeek covers Monday through the scheduled day', () => {
  assert.deepStrictEqual(recapRangeForWeek('2026-12-07', 5), { date_from: '2026-12-07', date_to: '2026-12-11' });
});

const emptyData = {
  salesLogs: [], activities: [], wonThisPeriod: [], lostThisPeriod: [],
  newThisPeriod: [], openPipeline: [], tradeShows: [],
};

test('hasNews ignores an open pipeline with no activity', () => {
  assert.strictEqual(hasNews(emptyData), false);
  assert.strictEqual(hasNews({ ...emptyData, openPipeline: [{ id: 1 }] }), false);
  assert.strictEqual(hasNews({ ...emptyData, salesLogs: [{ id: 1 }] }), true);
});

test('buildRecapContext includes calls, product results and won cases', () => {
  const context = buildRecapContext({
    manufacturer: { name: 'Acme Foods', contact_name: 'Dana Lee' },
    senderName: 'Bob Henderson',
    dateFrom: '2026-12-07', dateTo: '2026-12-11', periodLabel: 'Week of Dec 7',
    data: {
      ...emptyData,
      salesLogs: [{
        activity_date: '2026-12-08', type: 'operator_call', rep_name: 'Mattie Johnson',
        operator_name: 'Noodle House', distributor_name: 'Sysco Chicago', outcome: 'no_sale',
        notes: 'Chef wants samples',
        products: [{ client_name: 'Noodle House', product_name: 'Angus Patty', result: 'no_sale', weekly_volume: 4, loss_reason: 'price' }],
      }],
      wonThisPeriod: [{ account_name: 'Golden Fork', products: 'Angus Patty', mfr_cases: 1200, expected_close_date: '2026-12-09' }],
    },
  });
  assert.match(context, /TO: Dana Lee at Acme Foods/);
  assert.match(context, /Operator call \| rep: Mattie Johnson \| operator: Noodle House/);
  assert.match(context, /Angus Patty \| no sale \| 4 cs\/week \| reason: price/);
  assert.match(context, /Golden Fork \| Angus Patty \| 1,200 cs\/yr/);
  assert.match(context, /TOTAL ANNUAL CASES WON THIS PERIOD: 1,200/);
});

test('parseEmail splits subject from body', () => {
  assert.deepStrictEqual(parseEmail('SUBJECT: Big week\n\nHi Dana,\n\nBody.', 'x'),
    { subject: 'Big week', body: 'Hi Dana,\n\nBody.' });
  assert.deepStrictEqual(parseEmail('Hi Dana,', 'Fallback'), { subject: 'Fallback', body: 'Hi Dana,' });
});
