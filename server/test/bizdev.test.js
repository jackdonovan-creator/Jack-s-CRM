const test = require('node:test');
const assert = require('node:assert');
const { enrich, summarize, periodRange, stageProbability } = require('../lib/bizdev');

test('enrich: commission and weighted commission use the stage default probability', () => {
  const p = enrich({ stage: 'proposal', est_agency_sales: 2_000_000, commission_rate: 5, next_step_date: '2026-12-01' }, '2026-12-14');
  assert.equal(p.probability, stageProbability('proposal'));
  assert.equal(p.est_commission, 100_000);
  assert.equal(p.weighted_commission, 55_000);
  assert.equal(p.next_step_overdue, true);
});

test('enrich: a typed probability wins, and closed deals are never overdue', () => {
  assert.equal(enrich({ stage: 'meeting', probability: 50, est_agency_sales: 1000, commission_rate: 10 }).weighted_commission, 50);
  assert.equal(enrich({ stage: 'signed', next_step_date: '2026-01-01' }, '2026-12-14').next_step_overdue, false);
});

test('periodRange covers a year or a quarter', () => {
  assert.deepEqual(periodRange('2026'), ['2026-01-01', '2026-12-31']);
  assert.deepEqual(periodRange('2026', '2'), ['2026-04-01', '2026-06-30']);
});

test('summarize: open is a snapshot, signed and lost follow the period', () => {
  const rows = [
    { id: 1, stage: 'negotiating', annual_revenue: 100, est_agency_sales: 1000, commission_rate: 10 },
    { id: 2, stage: 'prospecting', annual_revenue: 300, est_agency_sales: 2000, commission_rate: 5 },
    { id: 3, stage: 'signed', signed_at: '2026-03-18', annual_revenue: 50, est_agency_sales: 500, commission_rate: 10 },
    { id: 4, stage: 'signed', signed_at: '2026-10-27', annual_revenue: 20 },
    { id: 5, stage: 'lost', lost_at: '2026-11-04', annual_revenue: 70 },
  ];
  const year = summarize(rows, { year: '2026' });
  assert.equal(year.open.count, 2);
  assert.equal(year.open.annual_revenue, 400);
  assert.equal(year.open.est_commission, 200);
  assert.equal(year.open.weighted_commission, 75 + 10);
  assert.equal(year.signed.count, 2);
  assert.equal(year.lost.count, 1);
  assert.equal(year.win_rate, 67);
  assert.deepEqual(year.top_open.map(p => p.id), [2, 1]);

  const q4 = summarize(rows, { year: '2026', quarter: '4' });
  assert.equal(q4.open.count, 2);
  assert.equal(q4.signed.count, 1);
  assert.equal(q4.signed.annual_revenue, 20);
});
