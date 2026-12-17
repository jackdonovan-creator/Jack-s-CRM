// Demo coverage for "areas we represent each client in" (manufacturer ↔ division).
// Runs after the main seed so the manufacturers exist: on a fresh database
// db.js runs before seed.js, so seeding this from db.js found no manufacturers
// and every card showed "0 of 10 areas". Runs once only (skips when any
// coverage rows exist), so edits on the Clients page are kept.
// Kraft Heinz in every area, Tier 1 in several, Tier 2 in a few, Tier 3 in Chicago only.
function seedManufacturerAreas(db) {
  const hasRows = db.prepare('SELECT COUNT(*) AS c FROM manufacturer_divisions').get().c > 0;
  if (hasRows) return 0;
  const divs = db.prepare('SELECT id FROM divisions ORDER BY sort_order, id').all().map(d => d.id);
  const mfrs = db.prepare('SELECT id, tier FROM manufacturers').all();
  if (!divs.length || !mfrs.length) return 0;
  const ins = db.prepare('INSERT OR IGNORE INTO manufacturer_divisions (manufacturer_id, division_id) VALUES (?, ?)');
  let added = 0;
  db.transaction(() => {
    for (const m of mfrs) {
      const n = m.tier === 'KH' ? divs.length
        : m.tier === '1' ? 3 + (m.id % 6)
        : m.tier === '2' ? 1 + (m.id % 4)
        : 1;
      for (const d of divs.slice(0, Math.min(n, divs.length))) added += ins.run(m.id, d).changes;
    }
  })();
  return added;
}

module.exports = { seedManufacturerAreas };
