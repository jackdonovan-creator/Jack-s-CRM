const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'crm.db'));

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create core tables
db.exec(`
  CREATE TABLE IF NOT EXISTS manufacturers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    tier TEXT NOT NULL DEFAULT '1',
    contact_name TEXT,
    contact_email TEXT,
    contact_phone TEXT,
    website TEXT,
    notes TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS distributors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    territory TEXT,
    contact_name TEXT,
    contact_email TEXT,
    contact_phone TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    zip TEXT,
    notes TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'restaurant',
    address TEXT,
    city TEXT,
    state TEXT,
    zip TEXT,
    phone TEXT,
    email TEXT,
    website TEXT,
    annual_revenue REAL,
    employee_count INTEGER,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'prospect',
    distributor_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (distributor_id) REFERENCES distributors(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    title TEXT,
    phone TEXT,
    mobile TEXT,
    email TEXT,
    notes TEXT,
    is_primary INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    sku TEXT,
    description TEXT,
    unit TEXT NOT NULL DEFAULT 'case',
    list_price REAL,
    cost REAL,
    active INTEGER NOT NULL DEFAULT 1,
    manufacturer_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS opportunities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL,
    contact_id INTEGER,
    title TEXT NOT NULL,
    stage TEXT NOT NULL DEFAULT 'planning',
    annual_cases REAL,
    opening_date TEXT,
    expected_close_date TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS opportunity_products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    opportunity_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    unit_price REAL NOT NULL,
    FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER,
    contact_id INTEGER,
    opportunity_id INTEGER,
    type TEXT NOT NULL DEFAULT 'call',
    subject TEXT NOT NULL,
    description TEXT,
    outcome TEXT,
    activity_date TEXT NOT NULL DEFAULT (date('now')),
    duration_minutes INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL,
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
    FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS activity_products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activity_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    notes TEXT,
    FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'email',
    subject TEXT,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'draft',
    sent_date TEXT,
    manufacturer_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS campaign_recipients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    account_id INTEGER,
    contact_id INTEGER,
    status TEXT NOT NULL DEFAULT 'sent',
    sent_at TEXT,
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS trade_shows (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    distributor_id INTEGER,
    location TEXT,
    show_date TEXT,
    description TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (distributor_id) REFERENCES distributors(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS trade_show_attendees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trade_show_id INTEGER NOT NULL,
    account_id INTEGER,
    contact_id INTEGER,
    notes TEXT,
    FOREIGN KEY (trade_show_id) REFERENCES trade_shows(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS trade_show_products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trade_show_id INTEGER NOT NULL,
    product_id INTEGER,
    manufacturer_id INTEGER,
    notes TEXT,
    FOREIGN KEY (trade_show_id) REFERENCES trade_shows(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    manufacturer_id INTEGER,
    goal_type TEXT NOT NULL,
    period TEXT NOT NULL,
    target_value REAL NOT NULL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'rep' CHECK(role IN ('manager', 'rep', 'ceo')),
    email TEXT,
    title TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sales_targets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    manufacturer_id INTEGER NOT NULL,
    year INTEGER NOT NULL DEFAULT 2026,
    quarter INTEGER NOT NULL CHECK(quarter IN (1,2,3,4)),
    sales_calls INTEGER NOT NULL DEFAULT 0,
    campaigns INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE,
    UNIQUE(user_id, manufacturer_id, year, quarter)
  );
`);

// Migrate: account import fields (cuisine/segment from pivot exports, units, purchase potential)
for (const col of ['cuisine TEXT', 'segment TEXT', 'unit_count INTEGER', 'purchase_potential REAL']) {
  try { db.exec(`ALTER TABLE accounts ADD COLUMN ${col}`); } catch (_) {}
}
// Migrate: add distributor_id to accounts if missing
try { db.exec(`ALTER TABLE accounts ADD COLUMN distributor_id INTEGER REFERENCES distributors(id) ON DELETE SET NULL`); } catch (_) {}
// Migrate: add manufacturer_id to products if missing
try { db.exec(`ALTER TABLE products ADD COLUMN manufacturer_id INTEGER REFERENCES manufacturers(id) ON DELETE SET NULL`); } catch (_) {}
// Migrate: add tier to manufacturers if missing
try { db.exec(`ALTER TABLE manufacturers ADD COLUMN tier TEXT NOT NULL DEFAULT '1'`); } catch (_) {}
// Migrate: opportunities → new schema (annual_cases, stages: planning/in_process/won/lost)
try {
  const cols = db.prepare('PRAGMA table_info(opportunities)').all().map(c => c.name);
  if (!cols.includes('annual_cases')) {
    db.exec(`
      CREATE TABLE opportunities_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id INTEGER NOT NULL,
        contact_id INTEGER,
        title TEXT NOT NULL,
        stage TEXT NOT NULL DEFAULT 'planning',
        annual_cases REAL,
        expected_close_date TEXT,
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
        FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL
      );
      INSERT INTO opportunities_new (id, account_id, contact_id, title, stage, annual_cases, expected_close_date, notes, created_at, updated_at)
        SELECT id, account_id, contact_id, title,
          CASE stage
            WHEN 'prospecting' THEN 'planning'
            WHEN 'discovery'   THEN 'planning'
            WHEN 'proposal'    THEN 'in_process'
            WHEN 'negotiation' THEN 'in_process'
            WHEN 'closed_won'  THEN 'won'
            WHEN 'closed_lost' THEN 'lost'
            ELSE 'planning'
          END,
          value, expected_close_date, notes, created_at, updated_at
        FROM opportunities;
      DROP TABLE opportunities;
      ALTER TABLE opportunities_new RENAME TO opportunities;
    `);
  }
} catch (e) { console.error('Opportunities migration error:', e.message); }

// Add photo column to users if not present
try {
  const userCols = db.prepare("PRAGMA table_info(users)").all();
  if (!userCols.find(c => c.name === 'photo')) {
    db.exec('ALTER TABLE users ADD COLUMN photo TEXT');
  }
} catch (e) { console.error('Users photo migration error:', e.message); }

module.exports = db;

// ── Sales Log tables (structured activity logging) ─────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS sales_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    type TEXT NOT NULL CHECK(type IN ('operator_call','distributor_call','trade_show')),
    stage TEXT NOT NULL DEFAULT 'planning' CHECK(stage IN ('planning','in_process','complete')),
    outcome TEXT CHECK(outcome IN ('sale','no_sale')),
    operator_name TEXT,
    distributor_id INTEGER,
    distributor_name TEXT,
    manufacturer_id INTEGER,
    activity_date TEXT NOT NULL DEFAULT (date('now')),
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (distributor_id) REFERENCES distributors(id) ON DELETE SET NULL,
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS sales_log_clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sales_log_id INTEGER NOT NULL,
    client_number INTEGER NOT NULL,
    client_name TEXT NOT NULL,
    FOREIGN KEY (sales_log_id) REFERENCES sales_logs(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS sales_log_products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    product_id INTEGER,
    product_name TEXT,
    result TEXT NOT NULL DEFAULT 'pending' CHECK(result IN ('sale','no_sale','pending')),
    weekly_volume REAL,
    FOREIGN KEY (client_id) REFERENCES sales_log_clients(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
  );
`);

// ── Operator Call Targets ───────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS operator_call_targets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    manufacturer_id INTEGER NOT NULL,
    year INTEGER NOT NULL,
    quarter INTEGER NOT NULL CHECK(quarter IN (1,2,3,4)),
    operator_name TEXT NOT NULL,
    distributor_name TEXT,
    due_date TEXT,
    notes TEXT,
    created_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS operator_call_target_clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    target_id INTEGER NOT NULL,
    account_id INTEGER NOT NULL,
    client_order INTEGER NOT NULL DEFAULT 1,
    opportunity_id INTEGER,
    FOREIGN KEY (target_id) REFERENCES operator_call_targets(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
    FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS operator_call_target_client_products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    potential_volume INTEGER,
    FOREIGN KEY (client_id) REFERENCES operator_call_target_clients(id) ON DELETE CASCADE
  );
`);

// Migrate: if old operator_call_targets schema (had account_id, not operator_name) drop and let fresh tables be used
try {
  const oct = db.prepare('PRAGMA table_info(operator_call_targets)').all().map(c => c.name);
  if (oct.length > 0 && !oct.includes('operator_name')) {
    db.exec(`
      DROP TABLE IF EXISTS operator_call_target_products;
      DROP TABLE IF EXISTS operator_call_targets;
      CREATE TABLE IF NOT EXISTS operator_call_targets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        manufacturer_id INTEGER NOT NULL,
        year INTEGER NOT NULL,
        quarter INTEGER NOT NULL CHECK(quarter IN (1,2,3,4)),
        operator_name TEXT NOT NULL,
        distributor_name TEXT,
        due_date TEXT,
        notes TEXT,
        created_by INTEGER,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
      );
      CREATE TABLE IF NOT EXISTS operator_call_target_clients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        target_id INTEGER NOT NULL,
        account_id INTEGER NOT NULL,
        client_order INTEGER NOT NULL DEFAULT 1,
        opportunity_id INTEGER,
        FOREIGN KEY (target_id) REFERENCES operator_call_targets(id) ON DELETE CASCADE,
        FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
        FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE SET NULL
      );
      CREATE TABLE IF NOT EXISTS operator_call_target_client_products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        potential_volume INTEGER,
        FOREIGN KEY (client_id) REFERENCES operator_call_target_clients(id) ON DELETE CASCADE
      );
    `);
  }
} catch (e) { console.error('operator_call_targets migration:', e.message); }

// Migrate: operator_call_target_clients — add client_name, make account_id nullable
try {
  const octcCols = db.prepare('PRAGMA table_info(operator_call_target_clients)').all().map(c => c.name);
  if (octcCols.length > 0 && !octcCols.includes('client_name')) {
    db.exec(`
      CREATE TABLE operator_call_target_clients_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        target_id INTEGER NOT NULL,
        account_id INTEGER,
        client_name TEXT NOT NULL DEFAULT '',
        client_order INTEGER NOT NULL DEFAULT 1,
        opportunity_id INTEGER,
        FOREIGN KEY (target_id) REFERENCES operator_call_targets(id) ON DELETE CASCADE,
        FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL,
        FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE SET NULL
      );
      INSERT INTO operator_call_target_clients_new
        (id, target_id, account_id, client_name, client_order, opportunity_id)
      SELECT c.id, c.target_id, c.account_id,
             COALESCE(a.name, ''), c.client_order, c.opportunity_id
      FROM operator_call_target_clients c
      LEFT JOIN accounts a ON a.id = c.account_id;
      DROP TABLE operator_call_target_clients;
      ALTER TABLE operator_call_target_clients_new RENAME TO operator_call_target_clients;
    `);
  }
} catch (e) { console.error('operator_call_target_clients client_name migration:', e.message); }

// Migrate: opportunity_products — add stage column for per-product stage gates
try {
  const opCols = db.prepare('PRAGMA table_info(opportunity_products)').all().map(c => c.name);
  if (!opCols.includes('stage')) {
    db.exec(`ALTER TABLE opportunity_products ADD COLUMN stage TEXT NOT NULL DEFAULT 'planning'`);
  }
} catch (e) { console.error('opportunity_products stage migration:', e.message); }

// Team email drafts (CEO / manager internal summaries, generated by Claude)
db.exec(`
  CREATE TABLE IF NOT EXISTS team_email_drafts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    author_id INTEGER,
    author_name TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    synopsis TEXT NOT NULL DEFAULT '',
    scope TEXT NOT NULL DEFAULT 'division',
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','discarded')),
    generated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
  )
`);

// Create email_drafts table (weekly AI-generated email summaries)
db.exec(`
  CREATE TABLE IF NOT EXISTS email_drafts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    manufacturer_id INTEGER NOT NULL,
    user_id INTEGER,
    salesperson_name TEXT NOT NULL DEFAULT '',
    to_email TEXT NOT NULL DEFAULT '',
    to_name TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','sent','discarded')),
    week_of TEXT,
    generated_at TEXT NOT NULL DEFAULT (datetime('now')),
    sent_at TEXT,
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  )
`);

// Weekly manufacturer recaps: approval and auto-draft tracking on email_drafts
try {
  const edCols = db.prepare('PRAGMA table_info(email_drafts)').all().map(c => c.name);
  const addCol = (name, type) => { if (!edCols.includes(name)) db.exec(`ALTER TABLE email_drafts ADD COLUMN ${name} ${type}`); };
  addCol('date_to', 'TEXT');
  addCol('source', "TEXT NOT NULL DEFAULT 'manual'");
  addCol('source_data', 'TEXT');
  addCol('approved_by', 'INTEGER REFERENCES users(id) ON DELETE SET NULL');
  addCol('approved_by_name', 'TEXT');
} catch (e) { console.error('email_drafts recap migration:', e.message); }

// One row per week the recap scheduler has drafted, so it runs once per week.
db.exec(`
  CREATE TABLE IF NOT EXISTS recap_runs (
    week_of TEXT PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'running',
    drafted INTEGER NOT NULL DEFAULT 0,
    failed INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    finished_at TEXT
  )
`);

// Add pack_size column to products if missing
try {
  const prodCols = db.prepare('PRAGMA table_info(products)').all().map(c => c.name);
  if (!prodCols.includes('pack_size')) {
    db.exec(`ALTER TABLE products ADD COLUMN pack_size TEXT`);
  }
} catch (e) { console.error('products.pack_size migration:', e.message); }

// Add stage and loss_reason to opportunity_products if missing
try {
  const opCols = db.prepare('PRAGMA table_info(opportunity_products)').all().map(c => c.name);
  if (!opCols.includes('stage')) {
    db.exec(`ALTER TABLE opportunity_products ADD COLUMN stage TEXT NOT NULL DEFAULT 'planning'`);
  }
  if (!opCols.includes('loss_reason')) {
    db.exec(`ALTER TABLE opportunity_products ADD COLUMN loss_reason TEXT`);
  }
} catch (e) { console.error('opportunity_products migration:', e.message); }

// Add loss_reason to opportunities (e.g. 'inactivity' when a deal goes 14 days untouched)
try {
  const oCols = db.prepare('PRAGMA table_info(opportunities)').all().map(c => c.name);
  if (!oCols.includes('loss_reason')) db.exec(`ALTER TABLE opportunities ADD COLUMN loss_reason TEXT`);
} catch (e) { console.error('opportunities.loss_reason migration:', e.message); }

// Add loss_reason to sales_log_products if missing
try {
  const slpCols = db.prepare('PRAGMA table_info(sales_log_products)').all().map(c => c.name);
  if (!slpCols.includes('loss_reason')) {
    db.exec(`ALTER TABLE sales_log_products ADD COLUMN loss_reason TEXT`);
  }
} catch (e) { console.error('sales_log_products.loss_reason migration:', e.message); }

// Migrate: sales_logs — add presented_to column and expand type CHECK to include distributor_presentation
try {
  const slSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='sales_logs'").get();
  if (slSql && !slSql.sql.includes('distributor_presentation')) {
    db.exec(`
      CREATE TABLE sales_logs_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        type TEXT NOT NULL CHECK(type IN ('operator_call','distributor_call','trade_show','distributor_presentation')),
        stage TEXT NOT NULL DEFAULT 'planning' CHECK(stage IN ('planning','in_process','complete')),
        outcome TEXT CHECK(outcome IN ('sale','no_sale')),
        operator_name TEXT,
        distributor_id INTEGER,
        distributor_name TEXT,
        manufacturer_id INTEGER,
        presented_to TEXT,
        activity_date TEXT NOT NULL DEFAULT (date('now')),
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (distributor_id) REFERENCES distributors(id) ON DELETE SET NULL,
        FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE SET NULL
      );
      INSERT INTO sales_logs_new
        (id, user_id, type, stage, outcome, operator_name, distributor_id, distributor_name, manufacturer_id, activity_date, notes, created_at, updated_at)
      SELECT id, user_id, type, stage, outcome, operator_name, distributor_id, distributor_name, manufacturer_id, activity_date, notes, created_at, updated_at
      FROM sales_logs;
      DROP TABLE sales_logs;
      ALTER TABLE sales_logs_new RENAME TO sales_logs;
    `);
  }
} catch (e) { console.error('sales_logs distributor_presentation migration:', e.message); }

// Add goal column to campaigns if missing
try {
  const campCols = db.prepare('PRAGMA table_info(campaigns)').all().map(c => c.name);
  if (!campCols.includes('goal')) {
    db.exec(`ALTER TABLE campaigns ADD COLUMN goal TEXT`);
  }
} catch (e) { console.error('campaigns.goal migration:', e.message); }

// Opportunity clients — simple named clients attached to an opportunity
db.exec(`
  CREATE TABLE IF NOT EXISTS opportunity_clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    opportunity_id INTEGER NOT NULL,
    client_name TEXT NOT NULL,
    sort_order INTEGER DEFAULT 0,
    FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
  )
`);

// Campaign emails table (AI-generated personalized outreach, rep → operator/contact)
db.exec(`
  CREATE TABLE IF NOT EXISTS campaign_emails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    user_id INTEGER,
    account_id INTEGER,
    contact_id INTEGER,
    distributor_id INTEGER,
    to_email TEXT NOT NULL DEFAULT '',
    to_name TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','sent','discarded')),
    generated_at TEXT NOT NULL DEFAULT (datetime('now')),
    sent_at TEXT,
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
    FOREIGN KEY (distributor_id) REFERENCES distributors(id) ON DELETE SET NULL
  )
`);

// ── Distributor Initiatives ──────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS distributor_initiatives (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    manufacturer_id INTEGER NOT NULL,
    distributor_id INTEGER,
    distributor_name TEXT NOT NULL,
    contact_name TEXT,
    contact_title TEXT,
    year INTEGER NOT NULL,
    quarter INTEGER NOT NULL CHECK(quarter IN (1,2,3,4)),
    due_date TEXT,
    notes TEXT,
    created_by INTEGER,
    created_at DATETIME NOT NULL DEFAULT (datetime('now')),
    updated_at DATETIME NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE,
    FOREIGN KEY (distributor_id) REFERENCES distributors(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
  );
  CREATE TABLE IF NOT EXISTS distributor_initiative_products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    initiative_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    target_volume INTEGER,
    stage TEXT NOT NULL DEFAULT 'planning' CHECK(stage IN ('planning','in_process','won','lost')),
    loss_reason TEXT,
    created_at DATETIME NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (initiative_id) REFERENCES distributor_initiatives(id) ON DELETE CASCADE
  );
`);

// ── Divisions table ───────────────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS divisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    city TEXT,
    manager_name TEXT,
    sort_order INTEGER DEFAULT 0
  )
`);

// Migrate: add division_id to users
try {
  const userCols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  if (!userCols.includes('division_id')) {
    db.exec('ALTER TABLE users ADD COLUMN division_id INTEGER');
  }
} catch (e) { console.error('users division_id migration:', e.message); }

// Seed 10 divisions (once only)
try {
  const divCount = db.prepare('SELECT COUNT(*) as c FROM divisions').get();
  if (divCount.c === 0) {
    const insertDiv = db.prepare(
      'INSERT INTO divisions (name, city, manager_name, sort_order) VALUES (?, ?, ?, ?)'
    );
    const divisionData = [
      ['Chicago Division',     'Chicago, IL',      'Bob Henderson',  1],
      ['New York Division',    'New York, NY',     'Sarah Mitchell', 2],
      ['Los Angeles Division', 'Los Angeles, CA',  'James Parker',   3],
      ['Dallas Division',      'Dallas, TX',       'Linda Torres',   4],
      ['Atlanta Division',     'Atlanta, GA',      'Kevin Wright',   5],
      ['Seattle Division',     'Seattle, WA',      'Amy Zhang',      6],
      ['Miami Division',       'Miami, FL',        'Carlos Reyes',   7],
      ['Denver Division',      'Denver, CO',       'Rachel Green',   8],
      ['Boston Division',      'Boston, MA',       'Tom Bradley',    9],
      ['Phoenix Division',     'Phoenix, AZ',      'Nicole Davis',  10],
    ];
    for (const d of divisionData) insertDiv.run(...d);

    // Assign existing reps + manager to Chicago Division (id=1)
    const chicago = db.prepare("SELECT id FROM divisions WHERE name = 'Chicago Division' LIMIT 1").get();
    if (chicago) {
      db.prepare("UPDATE users SET division_id = ? WHERE role IN ('rep','manager')").run(chicago.id);
    }
  }
} catch (e) { console.error('divisions seed:', e.message); }

// ── Areas we represent each manufacturer in (manufacturer ↔ division) ────────
db.exec(`
  CREATE TABLE IF NOT EXISTS manufacturer_divisions (
    manufacturer_id INTEGER NOT NULL,
    division_id     INTEGER NOT NULL,
    PRIMARY KEY (manufacturer_id, division_id),
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE,
    FOREIGN KEY (division_id)     REFERENCES divisions(id) ON DELETE CASCADE
  )
`);

// Demo coverage (once only): Kraft Heinz in every area, Tier 1 in several,
// Tier 2 in a few, Tier 3 in Chicago only. Real coverage is edited on the
// Manufacturers page.
try {
  const hasRows = db.prepare('SELECT COUNT(*) AS c FROM manufacturer_divisions').get().c > 0;
  const divs = db.prepare('SELECT id FROM divisions ORDER BY sort_order, id').all().map(d => d.id);
  if (!hasRows && divs.length) {
    const ins = db.prepare('INSERT OR IGNORE INTO manufacturer_divisions (manufacturer_id, division_id) VALUES (?, ?)');
    const mfrs = db.prepare('SELECT id, tier FROM manufacturers').all();
    db.transaction(() => {
      for (const m of mfrs) {
        const n = m.tier === 'KH' ? divs.length
          : m.tier === '1' ? 3 + (m.id % 6)
          : m.tier === '2' ? 1 + (m.id % 4)
          : 1;
        for (const d of divs.slice(0, Math.min(n, divs.length))) ins.run(m.id, d);
      }
    })();
  }
} catch (e) { console.error('manufacturer areas seed:', e.message); }

// Seed Sarah Mitchell as client_manager.
// Strategy: try the INSERT first; if it fails because the role constraint
// doesn't include 'client_manager' yet, run the table migration inline and retry.
try {
  const existingCM = db.prepare("SELECT id FROM users WHERE role = 'client_manager' LIMIT 1").get();
  if (!existingCM) {
    // Attempt 1: direct insert (succeeds if constraint already allows client_manager)
    let inserted = false;
    try {
      db.prepare(`INSERT INTO users (name, role, email, title)
        VALUES ('Sarah Mitchell', 'client_manager', 'sarah.mitchell.cm@jackscrm.com', 'Client Manager - KH & Tier 1')`).run();
      inserted = true;
      console.log('[seed] Sarah Mitchell (Client Manager) inserted');
    } catch (constraintErr) {
      console.log('[seed] direct insert failed (' + constraintErr.message + '), running role migration first…');
    }

    if (!inserted) {
      // Attempt 2: migrate the users table to allow client_manager, then insert
      db.pragma('foreign_keys = OFF');
      db.exec('DROP TABLE IF EXISTS users_new2');
      const existingCols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
      const baseCols  = ['id','name','role','email','title','created_at'];
      const extraCols = ['photo','division_id'].filter(c => existingCols.includes(c));
      const allCols   = [...baseCols, ...extraCols].join(', ');
      db.exec(`CREATE TABLE users_new2 (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        name        TEXT NOT NULL,
        role        TEXT NOT NULL DEFAULT 'rep' CHECK(role IN ('manager','rep','ceo','client_manager')),
        email       TEXT,
        title       TEXT,
        photo       TEXT,
        division_id INTEGER,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      )`);
      db.exec(`INSERT INTO users_new2 (${allCols}) SELECT ${allCols} FROM users`);
      db.exec('DROP TABLE users');
      db.exec('ALTER TABLE users_new2 RENAME TO users');
      db.pragma('foreign_keys = ON');
      console.log('[migration] users client_manager role migration complete');

      db.prepare(`INSERT INTO users (name, role, email, title)
        VALUES ('Sarah Mitchell', 'client_manager', 'sarah.mitchell.cm@jackscrm.com', 'Client Manager - KH & Tier 1')`).run();
      console.log('[seed] Sarah Mitchell (Client Manager) inserted after migration');
    }
  }
} catch (e) {
  console.error('Sarah Mitchell seed/migration failed:', e.message);
  try { db.pragma('foreign_keys = ON'); } catch (_) {}
}

// Client manager targets — Sarah sets call + case targets per manufacturer per division
db.exec(`
  CREATE TABLE IF NOT EXISTS client_manager_targets (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    manager_id      INTEGER NOT NULL,
    manufacturer_id INTEGER NOT NULL,
    division_id     INTEGER NOT NULL,
    year            INTEGER NOT NULL,
    quarter         INTEGER NOT NULL CHECK(quarter IN (1,2,3,4)),
    target_calls    INTEGER NOT NULL DEFAULT 0,
    target_cases    INTEGER NOT NULL DEFAULT 0,
    notes           TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (manager_id)      REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE,
    FOREIGN KEY (division_id)     REFERENCES divisions(id) ON DELETE CASCADE,
    UNIQUE (manufacturer_id, division_id, year, quarter)
  )
`);
try {
  const tableSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (tableSql && tableSql.sql && !tableSql.sql.includes("'ceo'")) {
    console.log('[migration] upgrading users table to allow ceo role…');
    db.pragma('foreign_keys = OFF');

    // Build column list dynamically so we don't assume which columns exist yet
    const existingCols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
    const baseCols  = ['id','name','role','email','title','created_at'];
    const extraCols = ['photo','division_id'].filter(c => existingCols.includes(c));
    const allCols   = [...baseCols, ...extraCols].join(', ');

    db.exec(`CREATE TABLE IF NOT EXISTS users_new (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      role        TEXT NOT NULL DEFAULT 'rep' CHECK(role IN ('manager','rep','ceo')),
      email       TEXT,
      title       TEXT,
      photo       TEXT,
      division_id INTEGER,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )`);
    db.exec(`INSERT INTO users_new (${allCols}) SELECT ${allCols} FROM users`);
    db.exec('DROP TABLE users');
    db.exec('ALTER TABLE users_new RENAME TO users');

    db.pragma('foreign_keys = ON');
    console.log('[migration] users table ceo role migration complete');
  }
} catch (e) {
  console.error('users table ceo migration:', e.message);
  try { db.pragma('foreign_keys = ON'); } catch (_) {}
}

// Add Bill Henry as CEO (once only)
try {
  const existingCeo = db.prepare("SELECT id FROM users WHERE email = 'bill.henry@jackscrm.com' LIMIT 1").get();
  if (!existingCeo) {
    db.prepare("INSERT INTO users (name, role, email, title) VALUES ('Bill Henry', 'ceo', 'bill.henry@jackscrm.com', 'Chief Executive Officer')").run();
    console.log('[seed] Bill Henry (CEO) inserted');
  }
} catch (e) { console.error('Bill Henry CEO insert:', e.message); }

// Migrate: opportunities — add initiative_id column
try {
  const oppCols = db.prepare('PRAGMA table_info(opportunities)').all().map(c => c.name);
  if (!oppCols.includes('initiative_id')) {
    db.exec(`ALTER TABLE opportunities ADD COLUMN initiative_id INTEGER REFERENCES distributor_initiatives(id) ON DELETE SET NULL`);
    console.log('[migration] opportunities.initiative_id added');
  }
} catch (e) { console.error('opportunities.initiative_id migration:', e.message); }

// ── Recap My Day inbox ──────────────────────────────────────────────────────
// Every recap (typed, dictated, emailed or texted) lands here first. Claude turns it
// into draft sales logs; nothing reaches sales_logs until the rep reviews and saves.
db.exec(`
  CREATE TABLE IF NOT EXISTS recap_inbox (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER,
    source      TEXT NOT NULL DEFAULT 'app' CHECK(source IN ('app','voice','email','sms')),
    sender      TEXT,
    subject     TEXT,
    raw_text    TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'parsing' CHECK(status IN ('parsing','ready','failed','saved','dismissed')),
    parsed_json TEXT,
    error       TEXT,
    saved_log_ids TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  )
`);

// Reps text recaps from their own phone; we match the sender number to a user.
try {
  const userCols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  if (!userCols.includes('phone')) {
    db.exec('ALTER TABLE users ADD COLUMN phone TEXT');
    console.log('[migration] users.phone added');
  }
} catch (e) { console.error('users.phone migration:', e.message); }

// Sync: a deal's annual_cases is the sum of its SKU lines (deals with no SKU
// lines keep their typed total). Runs on every start so the Pipeline totals
// match the dashboards' "Annual Cases Won", which sum SKU lines.
try {
  const r = db.prepare(`
    UPDATE opportunities
    SET annual_cases = (SELECT SUM(op.quantity) FROM opportunity_products op WHERE op.opportunity_id = opportunities.id)
    WHERE EXISTS (SELECT 1 FROM opportunity_products op WHERE op.opportunity_id = opportunities.id)
      AND COALESCE(annual_cases, -1) != (SELECT SUM(op.quantity) FROM opportunity_products op WHERE op.opportunity_id = opportunities.id)
  `).run();
  if (r.changes) console.log(`[migration] synced annual_cases from SKU lines on ${r.changes} opportunities`);
} catch (e) { console.error('annual_cases sync:', e.message); }

// ── Sample room (registry, baseline, orders, Monday walkthrough) ────────────
// Also lets users be office_manager or warehouse_manager.
try {
  require('./lib/samples').ensureSchema(db);
  require('./lib/samplePull').ensureSchema(db);
} catch (e) { console.error('sample room schema:', e.message); }

// ── Business development (prospective manufacturers to sign) ────────────────
// Also lets users be business_developer.
try {
  require('./lib/bizdev').ensureSchema(db);
} catch (e) { console.error('business development schema:', e.message); }

// ── Communication Hub (responses to emails we sent) ────────────────────────
try {
  require('./lib/comms').ensureSchema(db);
  require('./lib/followups').ensureSchema(db);
} catch (e) { console.error('communication hub schema:', e.message); }

// ── Client newsletters (marketing, top clients × segment) ───────────────────
try {
  require('./lib/newsletters').ensureSchema(db);
} catch (e) { console.error('newsletters schema:', e.message); }

// ── Generate Leads ──────────────────────────────────────────────────────────
// Menu information on accounts, follow-up tracking on trade show attendees, and
// the leads Claude drafts for a rep. A lead becomes an opportunity only when the
// rep accepts it.
for (const col of ['menu_text TEXT', 'menu_updated_at TEXT']) {
  try { db.exec(`ALTER TABLE accounts ADD COLUMN ${col}`); } catch (_) {}
}
for (const col of ['followed_up_at TEXT', 'interest TEXT']) {
  try { db.exec(`ALTER TABLE trade_show_attendees ADD COLUMN ${col}`); } catch (_) {}
}
db.exec(`
  CREATE TABLE IF NOT EXISTS leads (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id         INTEGER NOT NULL,
    batch_id        TEXT NOT NULL,
    year            INTEGER NOT NULL,
    quarter         INTEGER NOT NULL,
    account_id      INTEGER,
    account_name    TEXT NOT NULL,
    title           TEXT NOT NULL,
    pitch           TEXT,
    lines_json      TEXT NOT NULL DEFAULT '[]',
    sources_json    TEXT NOT NULL DEFAULT '[]',
    est_annual_cases REAL,
    generated_by    TEXT NOT NULL DEFAULT 'claude' CHECK(generated_by IN ('claude','rules')),
    status          TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','accepted','dismissed')),
    dismiss_reason  TEXT,
    opportunity_id  INTEGER,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
    FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE SET NULL
  )
`);

// Leads a rep generated for a specific day on My Week carry that day.
try {
  const leadCols = db.prepare('PRAGMA table_info(leads)').all().map(c => c.name);
  if (!leadCols.includes('planned_date')) db.exec('ALTER TABLE leads ADD COLUMN planned_date TEXT');
} catch (e) { console.error('leads planned_date migration:', e.message); }

// Initiatives planned by the client manager during quarter planning start with no rep:
// the division manager assigns one later. That needs user_id nullable and a division
// on the initiative itself, so an unassigned one still belongs to an area.
try {
  const octInfo = db.prepare('PRAGMA table_info(operator_call_targets)').all();
  const userCol = octInfo.find(c => c.name === 'user_id');
  if (userCol && userCol.notnull) {
    db.pragma('foreign_keys = OFF');
    db.transaction(() => {
      db.exec(`
        CREATE TABLE operator_call_targets_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER,
          manufacturer_id INTEGER NOT NULL,
          year INTEGER NOT NULL,
          quarter INTEGER NOT NULL CHECK(quarter IN (1,2,3,4)),
          operator_name TEXT NOT NULL,
          distributor_name TEXT,
          due_date TEXT,
          notes TEXT,
          created_by INTEGER,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
          FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE,
          FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
        );
        INSERT INTO operator_call_targets_new
          (id, user_id, manufacturer_id, year, quarter, operator_name, distributor_name, due_date, notes, created_by, created_at, updated_at)
        SELECT id, user_id, manufacturer_id, year, quarter, operator_name, distributor_name, due_date, notes, created_by, created_at, updated_at
        FROM operator_call_targets;
        DROP TABLE operator_call_targets;
        ALTER TABLE operator_call_targets_new RENAME TO operator_call_targets;
      `);
    })();
    db.pragma('foreign_keys = ON');
  }
  const octCols = db.prepare('PRAGMA table_info(operator_call_targets)').all().map(c => c.name);
  if (!octCols.includes('division_id')) db.exec('ALTER TABLE operator_call_targets ADD COLUMN division_id INTEGER REFERENCES divisions(id) ON DELETE SET NULL');
  if (!octCols.includes('planned')) db.exec('ALTER TABLE operator_call_targets ADD COLUMN planned INTEGER NOT NULL DEFAULT 0');
} catch (e) {
  console.error('operator_call_targets planning migration:', e.message);
  try { db.pragma('foreign_keys = ON'); } catch (_) {}
}

// Repair: an old migration filled initiative clients' names from the operator account,
// so some initiatives list the operator itself as a client. Use the initiative's client.
try {
  db.prepare(`
    UPDATE operator_call_target_clients SET client_name = (
      SELECT m.name FROM operator_call_targets t JOIN manufacturers m ON m.id = t.manufacturer_id WHERE t.id = operator_call_target_clients.target_id)
    WHERE EXISTS (SELECT 1 FROM operator_call_targets t WHERE t.id = operator_call_target_clients.target_id
                  AND LOWER(TRIM(t.operator_name)) = LOWER(TRIM(operator_call_target_clients.client_name)))
      AND NOT EXISTS (SELECT 1 FROM operator_call_target_clients o JOIN operator_call_targets t ON t.id = o.target_id
                      JOIN manufacturers m ON m.id = t.manufacturer_id
                      WHERE o.target_id = operator_call_target_clients.target_id AND o.id != operator_call_target_clients.id
                        AND LOWER(o.client_name) = LOWER(m.name))
  `).run();
} catch (e) { console.error('initiative client name repair:', e.message); }

// Operators the client manager passed on for a quarter's suggested initiatives.
db.exec(`
  CREATE TABLE IF NOT EXISTS initiative_plan_skips (
    account_id INTEGER NOT NULL,
    year       INTEGER NOT NULL,
    quarter    INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (account_id, year, quarter),
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
  )
`);

// ── Segment initiatives ─────────────────────────────────────────────────────
// A quarter-long strategy for one segment (pizza, Mexican, coffee shops...), with the
// top clients and products that fit it, and about 50 target operators per division
// that the division manager splits among reps.
db.exec(`
  CREATE TABLE IF NOT EXISTS initiatives (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    year         INTEGER NOT NULL,
    quarter      INTEGER NOT NULL CHECK(quarter IN (1,2,3,4)),
    segment      TEXT NOT NULL,
    name         TEXT NOT NULL,
    notes        TEXT,
    per_division INTEGER NOT NULL DEFAULT 50,
    created_by   INTEGER,
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
  );
  CREATE TABLE IF NOT EXISTS initiative_clients (
    initiative_id   INTEGER NOT NULL,
    manufacturer_id INTEGER NOT NULL,
    PRIMARY KEY (initiative_id, manufacturer_id),
    FOREIGN KEY (initiative_id) REFERENCES initiatives(id) ON DELETE CASCADE,
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS initiative_products (
    initiative_id INTEGER NOT NULL,
    product_id    INTEGER NOT NULL,
    PRIMARY KEY (initiative_id, product_id),
    FOREIGN KEY (initiative_id) REFERENCES initiatives(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS initiative_accounts (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    initiative_id INTEGER NOT NULL,
    account_id    INTEGER NOT NULL,
    division_id   INTEGER,
    user_id       INTEGER,
    score         REAL,
    reason        TEXT,
    est_cases     INTEGER,
    status        TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','won','not_fit')),
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (initiative_id, account_id),
    FOREIGN KEY (initiative_id) REFERENCES initiatives(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
    FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE SET NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );
`);

// Key 50: the operators each rep has a close personal relationship with (easy
// appointments). Shown first on the Operators list and weighted up in Generate Leads.
db.exec(`
  CREATE TABLE IF NOT EXISTS rep_key_accounts (
    user_id    INTEGER NOT NULL,
    account_id INTEGER NOT NULL,
    added_at   TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, account_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
  );
`);
