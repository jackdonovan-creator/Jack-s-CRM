// Starter sample room so the registry, baseline and summary aren't empty on a
// fresh database. Runs only when there are no office staff or sample items yet.

const { locationForCategory, orderEmail, SHIP_TO } = require('./samples');

function seedSampleRoom(db) {
  // Demetra runs both the office and the warehouse in Chicago. Replace the
  // placeholder people an earlier version seeded.
  db.prepare(`UPDATE users SET name = 'Demetra', email = NULL, title = 'Office & Warehouse Manager'
    WHERE role = 'office_manager' AND email = 'maria.lopez@jackscrm.com'`).run();
  db.prepare(`DELETE FROM users WHERE role = 'warehouse_manager' AND email = 'dave.brennan@jackscrm.com'`).run();
  const division = db.prepare("SELECT id FROM divisions WHERE name = 'Chicago Division' LIMIT 1").get();
  if (!db.prepare("SELECT 1 FROM users WHERE role = 'office_manager'").get()) {
    db.prepare(`INSERT INTO users (name, role, email, title, division_id) VALUES ('Demetra', 'office_manager', NULL, 'Office & Warehouse Manager', ?)`)
      .run(division?.id || null);
    console.log('[seed] Demetra (Office & Warehouse Manager) inserted');
  }

  if (db.prepare('SELECT COUNT(*) AS n FROM sample_items').get().n > 0) return;
  // Two products per manufacturer, first ten manufacturers.
  const products = db.prepare(`
    SELECT p.*, m.name AS manufacturer_name FROM products p JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE p.active = 1 AND m.id IN (SELECT id FROM manufacturers WHERE active = 1 ORDER BY id LIMIT 10)
    ORDER BY p.manufacturer_id, p.id
  `).all();
  if (!products.length) return;
  const picked = [];
  const perMfr = {};
  for (const p of products) {
    perMfr[p.manufacturer_id] = (perMfr[p.manufacturer_id] || 0) + 1;
    if (perMfr[p.manufacturer_id] <= 2) picked.push(p);
  }
  const om = db.prepare("SELECT id, name FROM users WHERE role = 'office_manager' LIMIT 1").get();
  const reps = db.prepare("SELECT id FROM users WHERE role = 'rep' ORDER BY id").all();
  const accounts = db.prepare('SELECT id, name FROM accounts ORDER BY id LIMIT 10').all();

  const insItem = db.prepare(`INSERT INTO sample_items (product_id, manufacturer_id, name, sku, location, unit, qty_on_hand, par_qty)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const insLog = db.prepare(`INSERT INTO sample_log (item_id, action, change, qty_after, user_id, account_id, note, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', ?))`);
  // [qty on hand, par] patterns: mostly stocked, a few low, two out.
  const stock = [[4, 4], [2, 3], [6, 4], [0, 2], [3, 3], [1, 3], [5, 4], [2, 2], [3, 2], [0, 3],
    [4, 3], [2, 2], [1, 2], [3, 3], [2, 0], [6, 4], [3, 3], [1, 4], [2, 2], [3, 0]];
  db.transaction(() => {
    picked.forEach((p, i) => {
      const [qty, par] = stock[i % stock.length];
      const id = insItem.run(p.id, p.manufacturer_id, p.name, p.sku, locationForCategory(p.category), p.unit || 'case', qty, par).lastInsertRowid;
      insLog.run(id, 'counted', 0, qty + 1, om?.id || null, null, 'Opening count', '-20 days');
      if (i % 3 === 0 && reps.length && accounts.length) {
        insLog.run(id, 'pulled', -1, qty, reps[i % reps.length].id, accounts[i % accounts.length].id, 'For a menu tasting', `-${(i % 9) + 1} days`);
      }
    });
  })();

  // One order already sent, one request waiting for the office manager.
  const items = db.prepare(`SELECT si.*, m.* , si.id AS item_id, si.name AS item_name, m.id AS mfr_id FROM sample_items si
    JOIN manufacturers m ON m.id = si.manufacturer_id WHERE si.par_qty > si.qty_on_hand ORDER BY si.qty_on_hand, si.id LIMIT 2`).all();
  items.forEach((it, i) => {
    const qty = it.par_qty - it.qty_on_hand;
    const account = i === 1 ? accounts[2] : null;
    const { subject, body } = orderEmail({
      manufacturer: it, lines: [{ name: it.item_name, sku: it.sku, qty, unit: it.unit }],
      accountName: account?.name, neededBy: null, note: null, senderName: om?.name || 'Office Manager', shipTo: SHIP_TO,
    });
    const status = i === 0 ? 'ordered' : 'requested';
    const oid = db.prepare(`INSERT INTO sample_orders (manufacturer_id, requested_by, account_id, status, to_name, to_email, subject, body,
        approved_by, approved_by_name, sent_at, send_simulated, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now', '-2 days'))`)
      .run(it.mfr_id, i === 0 ? om?.id : reps[0]?.id, account?.id || null, status, it.contact_name, it.contact_email, subject, body,
        i === 0 ? om?.id : null, i === 0 ? om?.name : null, i === 0 ? new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 19).replace('T', ' ') : null)
      .lastInsertRowid;
    db.prepare('INSERT INTO sample_order_lines (order_id, item_id, product_id, name, qty) VALUES (?, ?, ?, ?, ?)')
      .run(oid, it.item_id, it.product_id, it.item_name, qty);
  });
  console.log(`[seed] sample room: ${picked.length} items, ${items.length} orders`);
}

module.exports = { seedSampleRoom };
