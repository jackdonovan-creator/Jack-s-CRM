// Sample room: the registry of manufacturer samples kept in the office freezer,
// fridge and warehouse, the log of every change, the baseline ("par") of what
// must always be in house, sample orders to manufacturer reps, and the Monday
// warehouse walkthrough that Claude checks against the baseline.
//
// Pure helpers (shortfalls, order email text, walkthrough result handling)
// take plain data so they can be unit-tested without a database.

const LOCATIONS = ['freezer', 'fridge', 'warehouse'];
const LOG_ACTIONS = ['added', 'received', 'pulled', 'adjusted', 'counted'];
const ORDER_STATUSES = ['requested', 'ordered', 'received', 'cancelled'];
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

function ensureSchema(db) {
  ensureRoles(db);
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
      status          TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','ordered','received','cancelled')),
      source          TEXT NOT NULL DEFAULT 'manual' CHECK(source IN ('manual','walkthrough')),
      walkthrough_id  INTEGER,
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
  // A walkthrough interrupted by a restart never finishes; don't leave it spinning.
  db.prepare(`UPDATE sample_walkthroughs SET status = 'failed',
    error = 'The server restarted before Claude finished. Upload the video again.'
    WHERE status = 'analyzing'`).run();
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
  LOCATIONS, LOG_ACTIONS, ORDER_STATUSES, ORDER_APPROVER_ROLES, REGISTRY_ROLES,
  ensureSchema, locationForCategory, shortfalls, orderEmail, normalizeWalkthrough, formatDate,
};
