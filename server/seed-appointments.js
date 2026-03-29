/**
 * seed-appointments.js
 * Loads 3 scheduled appointments per sales rep per day, Tuesday–Thursday
 * (9 appointments/week per rep).
 *
 * Split: ~80% operator calls (from current pipeline), ~20% distributor calls
 * Day layout: Tue(2 op + 1 dist), Wed(3 op), Thu(2 op + 1 dist)
 *   → 7 operator + 2 distributor per rep per week (≈ 78/22%, closest integer to 80/20)
 *
 * Generates 4 rolling weeks starting from the week of 2026-03-31.
 * Re-running this script clears existing 'planning' stage sales_logs first.
 */

const db = require('./db');

// ── Pull live data from current DB ────────────────────────────────────────────

const reps = db.prepare(
  "SELECT id, name FROM users WHERE role = 'rep' ORDER BY id"
).all();

// Pipeline accounts: operators that have active (planning or in_process) opportunities
const pipelineAccounts = db.prepare(`
  SELECT DISTINCT a.id, a.name
  FROM accounts a
  JOIN opportunities o ON o.account_id = a.id
  WHERE o.stage IN ('planning', 'in_process')
  ORDER BY a.name
`).all();

// Fall back to all accounts if pipeline is empty
const allAccounts = db.prepare(
  'SELECT id, name FROM accounts ORDER BY name'
).all();
const operators = pipelineAccounts.length > 0 ? pipelineAccounts : allAccounts;

const distributors = db.prepare(
  'SELECT id, name FROM distributors WHERE active = 1 ORDER BY id'
).all();

// Priority order: KH first, then Tier 1, Tier 2, Tier 3
const manufacturers = db.prepare(`
  SELECT id FROM manufacturers
  WHERE active = 1
  ORDER BY CASE tier WHEN 'KH' THEN 0 WHEN '1' THEN 1 WHEN '2' THEN 2 ELSE 3 END, id
`).all().map(r => r.id);

if (reps.length === 0) {
  console.error('No sales reps found — run the main seed first.');
  process.exit(1);
}
if (operators.length === 0) {
  console.error('No operator accounts found.');
  process.exit(1);
}
if (distributors.length === 0) {
  console.error('No distributors found.');
  process.exit(1);
}

// ── Clear existing planned appointments (idempotent) ─────────────────────────
const deleted = db.prepare("DELETE FROM sales_logs WHERE stage = 'planning'").run();
if (deleted.changes > 0) {
  console.log(`  Cleared ${deleted.changes} existing 'planning' sales_log entries.`);
}

// ── Date generation: 4 weeks of Tue/Wed/Thu ──────────────────────────────────
// Week 1: Mar 31, Apr 1, Apr 2
// Week 2: Apr 7,  Apr 8,  Apr 9
// Week 3: Apr 14, Apr 15, Apr 16
// Week 4: Apr 21, Apr 22, Apr 23

function buildWeeks(startTuesdayISO, numWeeks) {
  const weeks = [];
  // Use noon UTC to avoid DST-shift issues
  const anchor = new Date(startTuesdayISO + 'T12:00:00Z');
  for (let w = 0; w < numWeeks; w++) {
    const tue = new Date(anchor);
    tue.setUTCDate(tue.getUTCDate() + w * 7);
    const wed = new Date(tue); wed.setUTCDate(wed.getUTCDate() + 1);
    const thu = new Date(tue); thu.setUTCDate(thu.getUTCDate() + 2);
    weeks.push([
      tue.toISOString().slice(0, 10),
      wed.toISOString().slice(0, 10),
      thu.toISOString().slice(0, 10),
    ]);
  }
  return weeks;
}

const weeks = buildWeeks('2026-03-31', 4);

// ── Day layout ────────────────────────────────────────────────────────────────
// 'op' = operator_call, 'dist' = distributor_call
// 7 op + 2 dist per week ≈ 80/20 split
const DAY_LAYOUTS = [
  ['op', 'op', 'dist'],  // Tuesday
  ['op', 'op', 'op'],    // Wednesday
  ['op', 'op', 'dist'],  // Thursday
];

// ── Insert statement ──────────────────────────────────────────────────────────
const insertAppt = db.prepare(`
  INSERT INTO sales_logs
    (user_id, type, stage, operator_name, distributor_id, distributor_name, manufacturer_id, activity_date, notes)
  VALUES (?, ?, 'planning', ?, ?, ?, ?, ?, '')
`);

// ── Seed loop ─────────────────────────────────────────────────────────────────
let totalCount = 0;
let opCount    = 0;
let distCount  = 0;

for (let ri = 0; ri < reps.length; ri++) {
  const repId = reps[ri].id;

  // Stagger each rep's starting position so different reps call different accounts/distributors
  let opIdx   = ri * 5;
  let distIdx = ri;
  let mfrIdx  = ri * 3;

  for (const [tue, wed, thu] of weeks) {
    const dates = [tue, wed, thu];

    for (let di = 0; di < 3; di++) {
      const date   = dates[di];
      const layout = DAY_LAYOUTS[di];

      for (const callType of layout) {
        const mfrId = manufacturers[mfrIdx % manufacturers.length];

        if (callType === 'op') {
          const op = operators[opIdx % operators.length];
          insertAppt.run(repId, 'operator_call', op.name, null, null, mfrId, date);
          opIdx++;
          opCount++;
        } else {
          const dist = distributors[distIdx % distributors.length];
          insertAppt.run(repId, 'distributor_call', null, dist.id, dist.name, mfrId, date);
          distIdx++;
          distCount++;
        }
        mfrIdx++;
        totalCount++;
      }
    }
  }
}

console.log(`✓ ${totalCount} appointments loaded`);
console.log(`  ${reps.length} reps × 9 calls/week × 4 weeks`);
console.log(`  ${opCount} operator calls (${Math.round(opCount / totalCount * 100)}%)  — from ${operators.length} pipeline accounts`);
console.log(`  ${distCount} distributor calls (${Math.round(distCount / totalCount * 100)}%)  — across ${distributors.length} distributors`);
console.log(`  Dates: ${weeks[0][0]} → ${weeks[weeks.length - 1][2]}`);
