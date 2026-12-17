// An open deal (planning or in process) that nobody has edited for 14 days is
// closed as Lost, with the loss reason "inactivity". "Edited" means the deal
// itself or one of its SKU lines changed (opportunities.updated_at), or an
// activity was logged against it.

const INACTIVE_DAYS = 14;
const HOUR_MS = 60 * 60 * 1000;

/** Marks stale open deals lost. Returns the ids it closed. */
function expireInactiveDeals(db, { days = INACTIVE_DAYS, now = new Date() } = {}) {
  const cutoff = new Date(now.getTime() - days * 24 * HOUR_MS).toISOString().slice(0, 19).replace('T', ' ');
  const stale = db.prepare(`
    SELECT o.id FROM opportunities o
    WHERE o.stage IN ('planning','in_process')
      AND MAX(o.updated_at, COALESCE(
        (SELECT MAX(a.created_at) FROM activities a WHERE a.opportunity_id = o.id), '')) < ?
  `).all(cutoff).map(r => r.id);
  if (!stale.length) return [];

  const closeDeal = db.prepare(`UPDATE opportunities SET stage = 'lost', loss_reason = 'inactivity', updated_at = datetime('now') WHERE id = ?`);
  const closeLines = db.prepare(`UPDATE opportunity_products SET stage = 'lost', loss_reason = 'inactivity'
    WHERE opportunity_id = ? AND stage IN ('planning','in_process')`);
  db.transaction(ids => { for (const id of ids) { closeLines.run(id); closeDeal.run(id); } })(stale);
  return stale;
}

function startInactiveDealSweep(db) {
  const run = () => {
    try {
      const closed = expireInactiveDeals(db);
      if (closed.length) console.log(`Closed ${closed.length} deal(s) as lost for inactivity`);
    } catch (e) { console.error('inactive deal sweep:', e.message); }
  };
  run();
  return setInterval(run, HOUR_MS);
}

module.exports = { expireInactiveDeals, startInactiveDealSweep, INACTIVE_DAYS };
