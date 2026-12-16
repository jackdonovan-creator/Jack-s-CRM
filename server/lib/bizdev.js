// Business development: the pipeline of manufacturers the agency is trying to
// sign as new clients (principals). Each prospect carries the company's annual
// revenue, the sales we expect to run for them in our territory and the
// commission rate, so the CEO can see what the pipeline is worth.
//
// Pure helpers (stage math, summary) take plain data so they can be unit-tested
// without a database.

const STAGES = [
  { key: 'prospecting', label: 'Prospecting',  probability: 10 },
  { key: 'contacted',   label: 'Contacted',    probability: 20 },
  { key: 'meeting',     label: 'Meeting held', probability: 35 },
  { key: 'proposal',    label: 'Proposal sent', probability: 55 },
  { key: 'negotiating', label: 'Negotiating',  probability: 75 },
  { key: 'signed',      label: 'Signed',       probability: 100 },
  { key: 'lost',        label: 'Lost',         probability: 0 },
];
const STAGE_KEYS = STAGES.map(s => s.key);
const OPEN_STAGES = STAGE_KEYS.filter(k => k !== 'signed' && k !== 'lost');
const SOURCES = ['Trade show', 'Referral', 'Inbound', 'Cold outreach', 'Distributor intro', 'Broker network'];
// Who can add and change prospects. Everyone else may look.
const EDIT_ROLES = ['business_developer', 'ceo', 'manager'];
const ROLES = ['manager', 'rep', 'ceo', 'client_manager', 'office_manager', 'warehouse_manager', 'business_developer', 'marketing'];

const stageProbability = (stage) => (STAGES.find(s => s.key === stage) || {}).probability ?? 0;

// ── Schema ──────────────────────────────────────────────────────────────────

function ensureRole(db) {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (!row || ROLES.every(r => row.sql.includes(`'${r}'`))) return;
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
        role        TEXT NOT NULL DEFAULT 'rep' CHECK(role IN (${ROLES.map(r => `'${r}'`).join(',')})),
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
    console.log('[migration] users table now allows every role:', ROLES.join(', '));
  } finally {
    db.pragma('foreign_keys = ON');
  }
}

function ensureSchema(db) {
  ensureRole(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS bd_prospects (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      company          TEXT NOT NULL,
      category         TEXT,
      hq_city          TEXT,
      website          TEXT,
      contact_name     TEXT,
      contact_title    TEXT,
      contact_email    TEXT,
      contact_phone    TEXT,
      annual_revenue   REAL,
      est_agency_sales REAL,
      commission_rate  REAL NOT NULL DEFAULT 5,
      stage            TEXT NOT NULL DEFAULT 'prospecting' CHECK(stage IN (${STAGE_KEYS.map(s => `'${s}'`).join(',')})),
      probability      INTEGER,
      owner_id         INTEGER REFERENCES users(id) ON DELETE SET NULL,
      source           TEXT,
      next_step        TEXT,
      next_step_date   TEXT,
      expected_close   TEXT,
      last_contact_at  TEXT,
      signed_at        TEXT,
      lost_at          TEXT,
      lost_reason      TEXT,
      manufacturer_id  INTEGER REFERENCES manufacturers(id) ON DELETE SET NULL,
      notes            TEXT,
      created_at       TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_bd_prospects_stage ON bd_prospects(stage);
  `);
}

// ── Math ────────────────────────────────────────────────────────────────────

// Adds the numbers every screen shows: commission per year if signed, and that
// commission weighted by the chance of signing.
function enrich(p, today) {
  const probability = p.probability ?? stageProbability(p.stage);
  const est_commission = p.est_agency_sales != null ? Math.round(p.est_agency_sales * (p.commission_rate ?? 0) / 100) : null;
  return {
    ...p,
    probability,
    est_commission,
    weighted_commission: est_commission != null ? Math.round(est_commission * probability / 100) : null,
    next_step_overdue: !!(today && p.next_step_date && OPEN_STAGES.includes(p.stage) && p.next_step_date < today),
  };
}

const sum = (rows, key) => rows.reduce((s, r) => s + (Number(r[key]) || 0), 0);

function periodRange(year, quarter) {
  if (!year) return null;
  if (!quarter) return [`${year}-01-01`, `${year}-12-31`];
  const q = Number(quarter);
  const startMonth = String((q - 1) * 3 + 1).padStart(2, '0');
  const endMonth = String(q * 3).padStart(2, '0');
  const endDay = { '03': 31, '06': 30, '09': 30, '12': 31 }[endMonth];
  return [`${year}-${startMonth}-01`, `${year}-${endMonth}-${endDay}`];
}

// The CEO card and the page header: open pipeline is a snapshot of today;
// signed and lost count the chosen period (whole year or one quarter).
function summarize(prospects, { year, quarter, today } = {}) {
  const rows = prospects.map(p => enrich(p, today));
  const open = rows.filter(p => OPEN_STAGES.includes(p.stage));
  const range = periodRange(year, quarter);
  const inRange = (d) => !!d && (!range || (d.slice(0, 10) >= range[0] && d.slice(0, 10) <= range[1]));
  const signed = rows.filter(p => p.stage === 'signed' && inRange(p.signed_at));
  const lost = rows.filter(p => p.stage === 'lost' && inRange(p.lost_at));
  const byRevenue = (a, b) => (b.annual_revenue || 0) - (a.annual_revenue || 0);
  return {
    open: {
      count: open.length,
      annual_revenue: sum(open, 'annual_revenue'),
      est_agency_sales: sum(open, 'est_agency_sales'),
      est_commission: sum(open, 'est_commission'),
      weighted_commission: sum(open, 'weighted_commission'),
      overdue_next_steps: open.filter(p => p.next_step_overdue).length,
    },
    signed: {
      count: signed.length,
      annual_revenue: sum(signed, 'annual_revenue'),
      est_commission: sum(signed, 'est_commission'),
      list: signed.sort((a, b) => (b.signed_at || '').localeCompare(a.signed_at || '')),
    },
    lost: { count: lost.length, annual_revenue: sum(lost, 'annual_revenue') },
    win_rate: signed.length + lost.length ? Math.round(100 * signed.length / (signed.length + lost.length)) : null,
    by_stage: STAGES.filter(s => OPEN_STAGES.includes(s.key)).map(s => {
      const inStage = open.filter(p => p.stage === s.key);
      return { stage: s.key, label: s.label, count: inStage.length, annual_revenue: sum(inStage, 'annual_revenue'), weighted_commission: sum(inStage, 'weighted_commission') };
    }),
    top_open: open.sort(byRevenue).slice(0, 6),
  };
}

module.exports = { STAGES, STAGE_KEYS, OPEN_STAGES, SOURCES, EDIT_ROLES, stageProbability, ensureSchema, enrich, summarize, periodRange };
