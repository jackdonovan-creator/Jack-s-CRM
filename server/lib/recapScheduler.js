// Drafts the weekly manufacturer recaps on a schedule. Nothing is sent: the
// drafts wait on the Email Drafts page for a manager to approve.
//
// Settings (environment variables):
//   RECAP_AUTODRAFT   "off" to turn the schedule off (default on)
//   RECAP_DAY         1 = Monday … 7 = Sunday (default 5, Friday)
//   RECAP_HOUR        hour of day, 0–23 (default 13, 1 PM)
//   RECAP_TZ          IANA time zone (default America/Chicago)
//   RECAP_SENDER_NAME name the recaps are signed with (default: the manager)
//
// The check runs at startup and every 15 minutes. If the server was asleep at
// the scheduled time it catches up when it wakes, including for last week.

const { dueWeeks, recapRangeForWeek, formatShortDate, draftWeeklyRecaps } = require('./manufacturerRecap');

const CHECK_EVERY_MS = 15 * 60 * 1000;

function scheduleConfig() {
  const day = Number(process.env.RECAP_DAY);
  const hourRaw = process.env.RECAP_HOUR;
  const hour = hourRaw == null || hourRaw === '' ? NaN : Number(hourRaw);
  return {
    enabled: (process.env.RECAP_AUTODRAFT || 'on').toLowerCase() !== 'off',
    scheduleDay: Number.isInteger(day) && day >= 1 && day <= 7 ? day : 5,
    scheduleHour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 13,
    timeZone: process.env.RECAP_TZ || 'America/Chicago',
  };
}

let running = false;

// Drafts any due week that hasn't been run yet. Returns the runs it made.
async function runDueRecaps(db, now = new Date()) {
  const config = scheduleConfig();
  if (!config.enabled || running) return [];
  running = true;
  const runs = [];
  try {
    for (const weekOf of dueWeeks(now, config)) {
      if (db.prepare('SELECT 1 FROM recap_runs WHERE week_of = ?').get(weekOf)) continue;
      // Claim the week first so a second process or overlapping check can't double-draft.
      db.prepare(`INSERT INTO recap_runs (week_of, status) VALUES (?, 'running')`).run(weekOf);
      const { date_from, date_to } = recapRangeForWeek(weekOf, config.scheduleDay);
      try {
        const result = await draftWeeklyRecaps(db, {
          dateFrom: date_from, dateTo: date_to,
          periodLabel: `Week of ${formatShortDate(date_from)}`,
        });
        db.prepare(`UPDATE recap_runs SET status = 'done', drafted = ?, failed = ?, finished_at = datetime('now')
                    WHERE week_of = ?`).run(result.created.length, result.failed.length, weekOf);
        console.log(`[recaps] week of ${weekOf}: drafted ${result.created.length}, skipped ${result.skipped.length}, failed ${result.failed.length}`);
        runs.push({ week_of: weekOf, ...result });
      } catch (err) {
        // Release the claim so the next check retries.
        db.prepare('DELETE FROM recap_runs WHERE week_of = ?').run(weekOf);
        console.error(`[recaps] week of ${weekOf} failed: ${err.message}`);
      }
    }
  } finally {
    running = false;
  }
  return runs;
}

function startRecapScheduler(db) {
  const config = scheduleConfig();
  if (!config.enabled) {
    console.log('[recaps] weekly auto-drafting is off (RECAP_AUTODRAFT=off)');
    return;
  }
  console.log(`[recaps] weekly recaps auto-draft on day ${config.scheduleDay} at ${config.scheduleHour}:00 ${config.timeZone}`);
  const tick = () => runDueRecaps(db).catch(err => console.error('[recaps]', err.message));
  setTimeout(tick, 10 * 1000);
  setInterval(tick, CHECK_EVERY_MS).unref();
}

module.exports = { scheduleConfig, runDueRecaps, startRecapScheduler };
