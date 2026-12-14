// Sample room: the registry of manufacturer samples kept in the office freezer,
// fridge and warehouse, the log of every change, the baseline ("par") of what
// must always be in house, sample orders to manufacturer reps, and the Monday
// warehouse walkthrough that Claude checks against the baseline.
//
// Pure helpers (shortfalls, order email text, walkthrough result handling)
// take plain data so they can be unit-tested without a database.

const LOCATIONS = ['freezer', 'fridge', 'warehouse'];
const LOG_ACTIONS = ['added', 'received', 'pulled', 'adjusted', 'counted'];
// requested: a rep's ask waiting for the office manager.
// merged: folded into a consolidated order (consolidated_into) that went to the rep.
const ORDER_STATUSES = ['requested', 'merged', 'ordered', 'received', 'cancelled'];
// Where manufacturers ship samples. SAMPLE_SHIP_TO overrides it.
const SHIP_TO = process.env.SAMPLE_SHIP_TO || '4300 Di Paolo Center\nGlenview, IL 60025';
// Who can approve a sample order and send it to the manufacturer rep.
const ORDER_APPROVER_ROLES = ['office_manager', 'manager', 'ceo'];
// Who can change the registry and baseline.
const REGISTRY_ROLES = ['office_manager', 'warehouse_manager', 'manager', 'ceo'];

// ── Schema ──────────────────────────────────────────────────────────────────

function ensureRoles(db) {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (!row || row.sql.includes("'office_manager'")) return;
  // SQLite can't alter a CHECK constraint, so rebuild users keeping every column.
  const cols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  const extra = cols.filter(c => !['id', 'name', 'role', 'email', 'title', 'created_at'].includes(c));
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      db.exec('DROP TABLE IF EXISTS users_roles_new');
      db.exec(`CREATE TABLE users_roles_new (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        name        TEXT NOT NULL,
        role        TEXT NOT NULL DEFAULT 'rep' CHECK(role IN ('manager','rep','ceo','client_manager','office_manager','warehouse_manager')),
        email       TEXT,
        title       TEXT,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
        ${extra.map(c => `, ${c} ${c === 'division_id' ? 'INTEGER' : 'TEXT'}`).join('')}
      )`);
      const list = cols.join(', ');
      db.exec(`INSERT INTO users_roles_new (${list}) SELECT ${list} FROM users`);
      db.exec('DROP TABLE users');
      db.exec('ALTER TABLE users_roles_new RENAME TO users');
    })();
    console.log('[migration] users table now allows office_manager and warehouse_manager');
  } finally {
    db.pragma('foreign_keys = ON');
  }
}

// The first version of sample_orders had no consolidated orders; rebuild it with the new statuses.
function upgradeOrdersTable(db) {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='sample_orders'").get();
  if (!row || row.sql.includes("'merged'")) return;
  const cols = db.prepare('PRAGMA table_info(sample_orders)').all().map(c => c.name).join(', ');
  db.pragma('foreign_keys = OFF');
  // Keep sample_order_lines pointing at "sample_orders", not the renamed copy.
  db.pragma('legacy_alter_table = ON');
  try {
    db.transaction(() => {
      db.exec('ALTER TABLE sample_orders RENAME TO sample_orders_v1');
      createTables(db);
      db.exec(`INSERT INTO sample_orders (${cols}) SELECT ${cols} FROM sample_orders_v1`);
      db.exec('DROP TABLE sample_orders_v1');
    })();
    console.log('[migration] sample_orders now supports consolidated orders');
  } finally {
    db.pragma('legacy_alter_table = OFF');
    db.pragma('foreign_keys = ON');
  }
}

function ensureSchema(db) {
  ensureRoles(db);
  createTables(db);
  upgradeOrdersTable(db);
  const lineCols = db.prepare('PRAGMA table_info(sample_order_lines)').all().map(c => c.name);
  if (!lineCols.includes('standing_qty')) db.exec('ALTER TABLE sample_order_lines ADD COLUMN standing_qty INTEGER NOT NULL DEFAULT 0');
  // A walkthrough interrupted by a restart never finishes; don't leave it spinning.
  db.prepare(`UPDATE sample_walkthroughs SET status = 'failed',
    error = 'The server restarted before Claude finished. Upload the video again.'
    WHERE status = 'analyzing'`).run();
}

function createTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sample_items (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id      INTEGER,
      manufacturer_id INTEGER,
      name            TEXT NOT NULL,
      sku             TEXT,
      location        TEXT NOT NULL DEFAULT 'warehouse' CHECK(location IN ('freezer','fridge','warehouse')),
      unit            TEXT NOT NULL DEFAULT 'case',
      qty_on_hand     INTEGER NOT NULL DEFAULT 0,
      par_qty         INTEGER NOT NULL DEFAULT 0,
      notes           TEXT,
      active          INTEGER NOT NULL DEFAULT 1,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
      FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sample_orders (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      manufacturer_id INTEGER NOT NULL,
      requested_by    INTEGER,
      account_id      INTEGER,
      needed_by       TEXT,
      note            TEXT,
      status          TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','merged','ordered','received','cancelled')),
      source          TEXT NOT NULL DEFAULT 'manual' CHECK(source IN ('manual','walkthrough','consolidated')),
      walkthrough_id  INTEGER,
      consolidated_into INTEGER,
      to_name         TEXT,
      to_email        TEXT,
      subject         TEXT,
      body            TEXT,
      approved_by     INTEGER,
      approved_by_name TEXT,
      sent_at         TEXT,
      send_simulated  INTEGER NOT NULL DEFAULT 0,
      received_at     TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE,
      FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sample_order_lines (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id     INTEGER NOT NULL,
      item_id      INTEGER,
      product_id   INTEGER,
      name         TEXT NOT NULL,
      qty          INTEGER NOT NULL CHECK(qty > 0),
      standing_qty INTEGER NOT NULL DEFAULT 0,
      received_qty INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (order_id) REFERENCES sample_orders(id) ON DELETE CASCADE,
      FOREIGN KEY (item_id) REFERENCES sample_items(id) ON DELETE SET NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sample_log (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id     INTEGER NOT NULL,
      action      TEXT NOT NULL CHECK(action IN ('added','received','pulled','adjusted','counted')),
      change      INTEGER NOT NULL DEFAULT 0,
      qty_after   INTEGER NOT NULL,
      user_id     INTEGER,
      account_id  INTEGER,
      order_id    INTEGER,
      walkthrough_id INTEGER,
      note        TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (item_id) REFERENCES sample_items(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sample_walkthroughs (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER,
      video_name   TEXT,
      frame_count  INTEGER NOT NULL DEFAULT 0,
      status       TEXT NOT NULL DEFAULT 'analyzing' CHECK(status IN ('analyzing','ready','failed')),
      demo         INTEGER NOT NULL DEFAULT 0,
      result_json  TEXT,
      error        TEXT,
      counts_applied INTEGER NOT NULL DEFAULT 0,
      reorders_drafted INTEGER NOT NULL DEFAULT 0,
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );
  `);
}

// ── Pure helpers ────────────────────────────────────────────────────────────

// Freezer for frozen and raw proteins, fridge for dairy and produce, else warehouse.
function locationForCategory(category) {
  const c = String(category || '').toLowerCase();
  if (/frozen|seafood|beef|pork|poultry|dessert|lamb|meat/.test(c)) return 'freezer';
  if (/dairy|produce|cheese|fresh/.test(c)) return 'fridge';
  return 'warehouse';
}

/**
 * Baseline items that are below par, with what is already on order.
 * items: [{id, qty_on_hand, par_qty, ...}]; onOrder: {item_id: qty}.
 * reorder_qty is what still needs ordering after open orders arrive.
 */
function shortfalls(items, onOrder = {}) {
  return items
    .filter(i => i.par_qty > 0 && i.qty_on_hand < i.par_qty)
    .map(i => {
      const gap = i.par_qty - i.qty_on_hand;
      const ordered = onOrder[i.id] || 0;
      return { ...i, gap, on_order: ordered, reorder_qty: Math.max(0, gap - ordered) };
    })
    // Out of stock first, then the biggest gaps.
    .sort((a, b) => (b.qty_on_hand === 0) - (a.qty_on_hand === 0) || b.gap - a.gap);
}

function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** The email sent to the manufacturer rep for one sample order. */
function orderEmail({ manufacturer, lines, accountName, neededBy, note, senderName, shipTo }) {
  const first = String(manufacturer.contact_name || '').split(' ')[0] || 'there';
  const list = lines.map(l => `- ${l.qty} ${l.unit || 'case'}${l.qty === 1 ? '' : 's'} ${l.name}${l.sku ? ` (${l.sku})` : ''}`).join('\n');
  const parts = [
    `Hi ${first},`,
    `Could you please send us the following ${manufacturer.name} samples?`,
    list,
  ];
  const why = [];
  if (accountName) why.push(`They're for an upcoming presentation at ${accountName}.`);
  if (neededBy) why.push(`We need them by ${formatDate(neededBy)}.`);
  if (why.length) parts.push(why.join(' '));
  if (note) parts.push(note);
  parts.push(shipTo ? `Please ship to:\n${shipTo}` : 'Please ship to our office address on file.');
  parts.push(`Thank you,\n${senderName}`);
  return {
    subject: `Sample request: ${manufacturer.name}${accountName ? ` for ${accountName}` : ''}`,
    body: parts.join('\n\n'),
  };
}

/**
 * One manufacturer's next consolidated order: the standing order (what the
 * baseline needs, less what's already been sent for) plus every open request.
 * items: registry items of this manufacturer [{id, product_id, name, sku, unit, qty_on_hand, par_qty, sent_qty}]
 * requests: open request lines [{order_id, item_id, product_id, name, sku, unit, qty, source, requested_by_name, account_name}]
 * Walkthrough reorders are standing-order lines, so they don't add on top of the baseline gap.
 */
function consolidate(items, requests) {
  const lines = new Map();
  const keyOf = (x) => (x.item_id ? `i${x.item_id}` : x.product_id ? `p${x.product_id}` : `n${String(x.name).toLowerCase()}`);
  const line = (x) => {
    const k = keyOf(x);
    if (!lines.has(k)) {
      lines.set(k, { key: k, item_id: x.item_id || null, product_id: x.product_id || null, name: x.name, sku: x.sku || null, unit: x.unit || 'case', standing_qty: 0, requests: [] });
    }
    return lines.get(k);
  };
  for (const i of items) {
    const need = Math.max(0, i.par_qty - i.qty_on_hand - (i.sent_qty || 0));
    if (need > 0) line({ ...i, item_id: i.id }).standing_qty = need;
  }
  for (const r of requests) {
    const l = line(r);
    if (r.source === 'walkthrough') l.standing_qty = Math.max(l.standing_qty, r.qty);
    else l.requests.push({ order_id: r.order_id, qty: r.qty, requested_by_name: r.requested_by_name, account_name: r.account_name, needed_by: r.needed_by });
  }
  return [...lines.values()]
    .map(l => ({ ...l, requested_qty: l.requests.reduce((s, r) => s + r.qty, 0) }))
    .map(l => ({ ...l, total: l.standing_qty + l.requested_qty }))
    .filter(l => l.total > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The single email to a manufacturer rep for a consolidated order. */
function consolidatedEmail({ manufacturer, lines, senderName, shipTo, neededBy }) {
  const first = String(manufacturer.contact_name || '').split(' ')[0] || 'there';
  const list = lines.map(l => `- ${l.qty} ${l.unit || 'case'}${l.qty === 1 ? '' : 's'} ${l.name}${l.sku ? ` (${l.sku})` : ''}`).join('\n');
  const accounts = [...new Set(lines.flatMap(l => l.accounts || []).filter(Boolean))];
  const parts = [`Hi ${first},`, `Here is our sample order for ${manufacturer.name}:`, list];
  const why = [];
  const restock = lines.some(l => l.standing_qty > 0);
  if (accounts.length) {
    why.push(restock
      ? `Some of these are for upcoming presentations at ${listJoin(accounts)}; the rest restock the samples we keep on hand.`
      : `They're for upcoming presentations at ${listJoin(accounts)}.`);
  }
  if (neededBy) why.push(`We'd need them by ${formatDate(neededBy)}.`);
  if (why.length) parts.push(why.join(' '));
  parts.push(`Please ship to:\n${shipTo}`);
  parts.push(`Thank you,\n${senderName}`);
  return { subject: `Sample order: ${manufacturer.name}`, body: parts.join('\n\n') };
}

function listJoin(xs) {
  if (xs.length <= 2) return xs.join(' and ');
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/**
 * Make Claude's walkthrough answer safe to show: only known item ids, whole
 * non-negative counts, and a status derived from count vs par.
 */
function normalizeWalkthrough(parsed, items) {
  const byId = new Map(items.map(i => [i.id, i]));
  const seen = new Map();
  for (const r of Array.isArray(parsed?.items) ? parsed.items : []) {
    const id = Number(r.item_id);
    if (!byId.has(id) || seen.has(id)) continue;
    const count = Math.max(0, Math.round(Number(r.estimated_count) || 0));
    seen.set(id, {
      item_id: id,
      estimated_count: count,
      confidence: ['high', 'medium', 'low'].includes(r.confidence) ? r.confidence : 'low',
      note: String(r.note || '').slice(0, 300),
    });
  }
  const rows = items.map(i => {
    const r = seen.get(i.id) || { item_id: i.id, estimated_count: 0, confidence: 'low', note: 'Not seen in the video.' };
    const status = r.estimated_count === 0 ? 'missing' : r.estimated_count < i.par_qty ? 'low' : 'ok';
    return {
      ...r, name: i.name, location: i.location, unit: i.unit,
      manufacturer_id: i.manufacturer_id, manufacturer_name: i.manufacturer_name,
      par_qty: i.par_qty, registry_qty: i.qty_on_hand, status,
    };
  });
  const unlisted = (Array.isArray(parsed?.unlisted) ? parsed.unlisted : [])
    .map(u => String(u?.description || u || '').trim()).filter(Boolean).slice(0, 20);
  return { items: rows, unlisted, summary: String(parsed?.summary || '').slice(0, 1000) };
}

module.exports = {
  LOCATIONS, LOG_ACTIONS, ORDER_STATUSES, ORDER_APPROVER_ROLES, REGISTRY_ROLES, SHIP_TO,
  ensureSchema, locationForCategory, shortfalls, orderEmail, consolidate, consolidatedEmail, normalizeWalkthrough, formatDate,
};
