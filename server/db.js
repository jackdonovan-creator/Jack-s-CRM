const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'crm.db'));

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create tables
db.exec(`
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
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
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
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS opportunities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL,
    contact_id INTEGER,
    title TEXT NOT NULL,
    stage TEXT NOT NULL DEFAULT 'prospecting',
    value REAL,
    probability INTEGER DEFAULT 10,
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
`);

// Seed demo data if tables are empty
const accountCount = db.prepare('SELECT COUNT(*) as count FROM accounts').get();
if (accountCount.count === 0) {
  const insertAccount = db.prepare(`
    INSERT INTO accounts (name, type, address, city, state, zip, phone, email, status, annual_revenue, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const accounts = [
    ['The Golden Fork Restaurant', 'restaurant', '123 Main St', 'Chicago', 'IL', '60601', '312-555-0101', 'orders@goldenfork.com', 'customer', 850000, 'High-volume Italian restaurant, orders weekly'],
    ['Riverside Hotel & Suites', 'hotel', '456 River Rd', 'Chicago', 'IL', '60602', '312-555-0202', 'purchasing@riversidehotel.com', 'customer', 1200000, '200-room hotel, banquet hall seats 400'],
    ['Lincoln Elementary School', 'school', '789 Oak Ave', 'Evanston', 'IL', '60201', '847-555-0303', 'cafeteria@lincolnelem.edu', 'prospect', 95000, 'District considering switching vendors in Q3'],
    ['Sunrise Senior Living', 'healthcare', '321 Elm Dr', 'Naperville', 'IL', '60540', '630-555-0404', 'foodsvc@sunrisesenior.com', 'customer', 420000, 'Three locations, consolidated billing'],
    ['Stadium Grill & Bar', 'restaurant', '555 Sports Blvd', 'Chicago', 'IL', '60605', '312-555-0505', 'manager@stadiumgrill.com', 'lead', 650000, 'New sports bar, opening next month'],
    ['Chicago Corporate Catering', 'catering', '888 Business Park', 'Schaumburg', 'IL', '60173', '847-555-0606', 'ops@chicocatering.com', 'prospect', 1800000, 'Large corporate caterer, 50+ clients'],
  ];

  const insertedAccounts = accounts.map(a => {
    const result = insertAccount.run(...a);
    return result.lastInsertRowid;
  });

  const insertContact = db.prepare(`
    INSERT INTO contacts (account_id, first_name, last_name, title, phone, mobile, email, is_primary)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertContact.run(insertedAccounts[0], 'Maria', 'Rosetti', 'Owner/Chef', '312-555-0111', '312-555-1111', 'maria@goldenfork.com', 1);
  insertContact.run(insertedAccounts[1], 'James', 'Whitfield', 'F&B Director', '312-555-0222', '312-555-2222', 'james.w@riversidehotel.com', 1);
  insertContact.run(insertedAccounts[2], 'Sandra', 'Park', 'Cafeteria Manager', '847-555-0333', null, 'spark@lincolnelem.edu', 1);
  insertContact.run(insertedAccounts[3], 'Robert', 'Chen', 'Regional Food Service Director', '630-555-0444', '630-555-4444', 'rchen@sunrisesenior.com', 1);
  insertContact.run(insertedAccounts[4], 'Tony', 'Marcello', 'General Manager', '312-555-0555', '312-555-5555', 'tony@stadiumgrill.com', 1);
  insertContact.run(insertedAccounts[5], 'Linda', 'Kowalski', 'Purchasing Director', '847-555-0666', '847-555-6666', 'lkowalski@chicocatering.com', 1);

  const insertProduct = db.prepare(`
    INSERT INTO products (name, category, sku, description, unit, list_price, cost)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertProduct.run('Premium Chicken Breast IQF', 'Poultry', 'PTY-001', 'Individually quick-frozen 6oz chicken breasts, 40lb case', 'case', 89.99, 68.00);
  insertProduct.run('Ground Beef 80/20', 'Beef', 'BEF-001', 'Fresh ground beef, 80% lean, 10lb chubs, 4 per case', 'case', 52.99, 39.50);
  insertProduct.run('Atlantic Salmon Fillet', 'Seafood', 'SEA-001', 'Fresh Atlantic salmon, skin-on, 6-8oz portions, 10lb case', 'case', 118.00, 92.00);
  insertProduct.run('Roma Tomatoes #10 Can', 'Canned Goods', 'CAN-001', 'Whole peeled Roma tomatoes, 6 cans per case', 'case', 28.50, 21.00);
  insertProduct.run('Canola Oil 35lb', 'Oils & Fats', 'OIL-001', 'Premium canola oil, 35lb jug', 'jug', 42.00, 31.50);
  insertProduct.run('Pasta Penne Rigate 20lb', 'Dry Goods', 'DRY-001', 'Imported semolina penne, 20lb bag', 'bag', 18.99, 13.00);
  insertProduct.run('Heavy Cream 40% Butterfat', 'Dairy', 'DAI-001', 'Ultra-pasteurized heavy cream, 12qt per case', 'case', 45.00, 34.00);
  insertProduct.run('Romaine Hearts', 'Produce', 'PRO-001', 'Fresh romaine hearts, 24 count case', 'case', 22.00, 16.00);
  insertProduct.run('Chicken Broth Low-Sodium', 'Soups & Bases', 'SOB-001', 'RTU chicken broth, 12 x 32oz per case', 'case', 24.99, 18.00);
  insertProduct.run('Disposable Gloves Nitrile M', 'Supplies', 'SUP-001', 'Powder-free nitrile gloves, medium, 100/box, 10 boxes/case', 'case', 89.00, 62.00);

  const insertOpp = db.prepare(`
    INSERT INTO opportunities (account_id, contact_id, title, stage, value, probability, expected_close_date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertOpp.run(insertedAccounts[2], 3, 'Lincoln Elementary Annual Contract', 'proposal', 95000, 60, '2026-04-30');
  insertOpp.run(insertedAccounts[4], 5, 'Stadium Grill Opening Order', 'negotiation', 12500, 80, '2026-03-31');
  insertOpp.run(insertedAccounts[5], 6, 'Chicago Corp Catering Full-Line', 'discovery', 250000, 30, '2026-06-30');

  const insertActivity = db.prepare(`
    INSERT INTO activities (account_id, contact_id, opportunity_id, type, subject, description, outcome, activity_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertActivity.run(insertedAccounts[2], 3, 1, 'call', 'Initial qualification call', 'Discussed current vendor pain points. Sandra mentioned pricing and delivery reliability issues.', 'Positive - scheduled follow-up tasting', '2026-02-15');
  insertActivity.run(insertedAccounts[2], 3, 1, 'visit', 'On-site tasting event', 'Brought samples of chicken, produce, and canned goods. Kitchen staff very impressed with quality.', 'Sent formal proposal', '2026-02-28');
  insertActivity.run(insertedAccounts[4], 5, 2, 'email', 'Sent opening order proposal', 'Emailed detailed quote for opening inventory including all major categories.', 'Waiting on response', '2026-03-05');
  insertActivity.run(insertedAccounts[4], 5, 2, 'call', 'Follow-up on opening order', 'Tony reviewed proposal. Requested adjustment on seafood pricing. Negotiating.', 'Revised quote sent', '2026-03-10');
  insertActivity.run(insertedAccounts[0], 1, null, 'visit', 'Routine account check-in', 'Monthly visit with Maria. Discussed upcoming summer menu changes and increased volume needs.', 'Will add 20% more poultry to standing order', '2026-03-08');
}

module.exports = db;
