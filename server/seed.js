/**
 * Demo seed script for Jack's CRM - Foodservice Sales
 * Run with: npm run seed
 *
 * Wipes existing data and loads a full realistic dataset:
 *   18 accounts · 31 contacts · 22 products
 *   17 opportunities (all stages) · 45 activities
 */

const db = require('./db');

console.log('🌱 Seeding Jack\'s CRM demo data...\n');

// ─── Wipe existing data ───────────────────────────────────────────────────────
db.exec(`
  DELETE FROM activities;
  DELETE FROM opportunity_products;
  DELETE FROM opportunities;
  DELETE FROM contacts;
  DELETE FROM products;
  DELETE FROM accounts;
  DELETE FROM sqlite_sequence WHERE name IN
    ('accounts','contacts','products','opportunities','opportunity_products','activities');
`);
console.log('✓ Cleared existing data');

// ─── Helpers ──────────────────────────────────────────────────────────────────
const insertAccount = db.prepare(`
  INSERT INTO accounts (name, type, address, city, state, zip, phone, email, website, status, annual_revenue, employee_count, notes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const insertContact = db.prepare(`
  INSERT INTO contacts (account_id, first_name, last_name, title, phone, mobile, email, notes, is_primary)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const insertProduct = db.prepare(`
  INSERT INTO products (name, category, sku, description, unit, list_price, cost, active)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

const insertOpp = db.prepare(`
  INSERT INTO opportunities (account_id, contact_id, title, stage, value, probability, expected_close_date, notes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

const insertActivity = db.prepare(`
  INSERT INTO activities (account_id, contact_id, opportunity_id, type, subject, description, outcome, activity_date, duration_minutes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

// ─── Accounts ────────────────────────────────────────────────────────────────
// [name, type, address, city, state, zip, phone, email, website, status, annual_revenue, employee_count, notes]
const accountRows = [
  // ── Restaurants ──
  ['The Golden Fork',          'restaurant', '123 W Madison St',     'Chicago',     'IL', '60601', '312-555-0101', 'orders@goldenfork.com',          'https://goldenfork.com',         'customer',  920000,  42, 'High-volume upscale Italian. Weekly standing order. Maria is very loyal — 3 years with us.'],
  ['Antler & Oak Steakhouse',  'restaurant', '840 N Rush St',        'Chicago',     'IL', '60611', '312-555-0120', 'purchasing@antleroak.com',        'https://antleroak.com',          'customer',  1450000, 65, 'Premium steakhouse. Heavy beef buyer — 12 cases ground + 8 cases strip/ribeye weekly.'],
  ['Stadium Grill & Bar',      'restaurant', '555 W 35th St',        'Chicago',     'IL', '60616', '312-555-0505', 'tony@stadiumgrill.com',           null,                             'customer',  680000,  38, 'High-traffic sports bar near Sox Park. Big chicken wing and nacho volume on game days.'],
  ['Café Lumière',             'restaurant', '312 N Clark St',       'Chicago',     'IL', '60654', '312-555-0188', 'chef@cafelumiere.com',            'https://cafelumiere.com',        'prospect',  310000,  18, 'Upscale French bistro. Currently with Sysco. Chef Pierre frustrated with late deliveries.'],
  ['Holy Smokes BBQ',          'restaurant', '4401 S Halsted St',    'Chicago',     'IL', '60609', '773-555-0210', 'pitmaster@holysmokesbq.com',      null,                             'lead',      420000,  22, 'Expanding BBQ chain — 2nd location opening in Pilsen Q3. High pork and beef volume.'],
  ['Noodle House Chicago',     'restaurant', '2200 S Wentworth Ave', 'Chicago',     'IL', '60616', '312-555-0322', 'manager@noodlehouse.com',         null,                             'prospect',  195000,  14, 'Busy Chinese-American spot in Chinatown. Looking to move away from Gordon Food Service.'],
  ['The Lakeshore Grill',      'restaurant', '500 N Lake Shore Dr',  'Chicago',     'IL', '60611', '312-555-0444', 'gm@lakeshoregrill.com',           'https://lakeshoregrill.com',     'customer',  560000,  30, 'Seasonal tourist-heavy restaurant. Volume spikes May–Sept. Standing produce + protein order.'],
  // ── Hotels ──
  ['Riverside Hotel & Suites', 'hotel',      '456 N Michigan Ave',   'Chicago',     'IL', '60611', '312-555-0202', 'purchasing@riversidehotel.com',   'https://riversidehotel.com',     'customer',  2100000, 210,'200-room full-service hotel. Banquet hall seats 500. F&B Director James manages all purchasing.'],
  ['The Grant Park Inn',       'hotel',      '300 S Michigan Ave',   'Chicago',     'IL', '60604', '312-555-0280', 'foodsvc@grantparkinn.com',        'https://grantparkinn.com',       'prospect',  1600000, 175,'Historic boutique hotel. Currently rebidding food contract — decision by end of Q2.'],
  ['Schaumburg Conference Ctr','hotel',      '1551 N Thoreau Dr',    'Schaumburg',  'IL', '60173', '847-555-0290', 'catering@schmbgconf.com',         null,                             'prospect',  950000,  90, 'Conference center with 3 ballrooms. Strong breakfast/lunch volume Mon–Thu.'],
  // ── Schools / Universities ──
  ['Lincoln Elementary School','school',     '789 Oak Ave',          'Evanston',    'IL', '60201', '847-555-0303', 'cafeteria@lincolnelem.edu',       null,                             'prospect',  95000,   8,  'Evanston district considering switching vendors. Cafeteria manager Sandra very engaged.'],
  ['Northshore Unified Dist.', 'school',     '1200 Green Bay Rd',    'Wilmette',    'IL', '60091', '847-555-0355', 'nutrition@northshoresd.org',      null,                             'lead',      580000,  35, '6-school district. Current contract expires June. RFP expected in March.'],
  ['Lake Shore Community Coll.','school',    '3500 N Lake Shore Dr', 'Chicago',     'IL', '60657', '773-555-0360', 'dining@lakeshorecc.edu',          'https://lakeshorecc.edu',        'customer',  340000,  25, 'Community college — 2 cafeterias. Strong breakfast volume during fall/spring semester.'],
  // ── Healthcare ──
  ['Sunrise Senior Living',    'healthcare', '321 Elm Dr',           'Naperville',  'IL', '60540', '630-555-0404', 'foodsvc@sunrisesenior.com',       'https://sunrisesenior.com',      'customer',  620000,  55, '3 locations (Naperville, Lisle, Downers Grove). Consolidated billing. Robert manages all.'],
  ['Rush Medical Center',      'healthcare', '1653 W Congress Pkwy', 'Chicago',     'IL', '60612', '312-555-0415', 'nutrition@rush.edu',              'https://rush.edu',               'lead',      3200000, 420,'Major hospital system. Current vendor US Foods — contract up for rebid next fiscal year.'],
  ['Elmhurst Rehabilitation',  'healthcare', '200 Berteau Ave',      'Elmhurst',    'IL', '60126', '630-555-0420', 'dietary@elmhurstrehab.com',       null,                             'prospect',  280000,  30, 'Smaller rehab facility. Dietary Director very interested in our low-sodium product line.'],
  // ── Catering ──
  ['Chicago Corporate Catering','catering',  '888 Oakbrook Terr',    'Oakbrook Terrace','IL','60181','630-555-0606','ops@chicocatering.com',          'https://chicocatering.com',      'customer',  2400000, 95, 'Largest corporate caterer in west suburbs. 60+ corporate clients. Weekly volume is massive.'],
  ['Taste of Elegance Events', 'catering',   '220 E Illinois St',    'Chicago',     'IL', '60611', '312-555-0620', 'events@tasteofelegance.com',      'https://tasteofelegance.com',    'prospect',  880000,  28, 'High-end event caterer. Weddings, galas, corporate events. Needs premium proteins + produce.'],
];

const insertedAccounts = accountRows.map(row => insertAccount.run(...row).lastInsertRowid);
const A = insertedAccounts; // shorthand
console.log(`✓ Inserted ${insertedAccounts.length} accounts`);

// ─── Contacts ────────────────────────────────────────────────────────────────
// [account_id, first_name, last_name, title, phone, mobile, email, notes, is_primary]
const contactRows = [
  // Golden Fork (A[0])
  [A[0],  'Maria',    'Rosetti',    'Owner & Executive Chef',    '312-555-0111', '312-555-1111', 'maria@goldenfork.com',         'Decision maker for all purchasing. Best to call Tuesday AM.', 1],
  [A[0],  'Dario',    'Benedetti',  'Sous Chef',                 '312-555-0112', null,           'dario@goldenfork.com',         'Manages day-to-day product specs.', 0],
  // Antler & Oak (A[1])
  [A[1],  'Brett',    'Harmon',     'Executive Chef & Partner',  '312-555-0121', '312-555-2121', 'brett@antleroak.com',          'Very particular about beef quality. Prefers USDA Choice or better.', 1],
  [A[1],  'Natalie',  'Stern',      'General Manager',           '312-555-0122', '312-555-2122', 'natalie@antleroak.com',        'Handles invoicing and billing questions.', 0],
  // Stadium Grill (A[2])
  [A[2],  'Tony',     'Marcello',   'General Manager',           '312-555-0505', '312-555-5505', 'tony@stadiumgrill.com',        'Responds well to texts. Very price sensitive.', 1],
  // Café Lumière (A[3])
  [A[3],  'Pierre',   'Fontaine',   'Executive Chef & Owner',    '312-555-0189', '312-555-1890', 'pierre@cafelumiere.com',       'Frustrated with Sysco delivery windows. Very quality-focused.', 1],
  // Holy Smokes BBQ (A[4])
  [A[4],  'Darnell',  'Washington', 'Pitmaster & Owner',         '773-555-0211', '773-555-2110', 'darnell@holysmokesbq.com',    'Opening 2nd location in Pilsen. Will need a big initial order.', 1],
  [A[4],  'Keisha',   'Washington', 'Operations Manager',        '773-555-0212', null,           'keisha@holysmokesbq.com',      'Handles ordering for existing location.', 0],
  // Noodle House (A[5])
  [A[5],  'Wei',      'Zhang',      'Owner',                     '312-555-0323', '312-555-3230', 'wei@noodlehouse.com',          'Focused on price. Needs consistent delivery on Mon/Wed/Fri.', 1],
  // Lakeshore Grill (A[6])
  [A[6],  'Amanda',   'Kourtis',    'Restaurant Manager',        '312-555-0445', '312-555-4450', 'amanda@lakeshoregrill.com',    'Place orders every Thursday for Monday delivery.', 1],
  // Riverside Hotel (A[7])
  [A[7],  'James',    'Whitfield',  'F&B Director',              '312-555-0202', '312-555-2020', 'james.w@riversidehotel.com',   'Controls all F&B purchasing. Very professional, prefers formal proposals.', 1],
  [A[7],  'Sophie',   'Larkin',     'Banquet Chef',              '312-555-0203', null,           'sophie@riversidehotel.com',    'Reaches out for special event orders. Very organized.', 0],
  // Grant Park Inn (A[8])
  [A[8],  'Marcus',   'Reid',       'Director of F&B',           '312-555-0281', '312-555-2810', 'marcus@grantparkinn.com',      'Actively comparing vendors. Has our proposal plus 2 others.', 1],
  // Schaumburg Conf. Ctr (A[9])
  [A[9],  'Karen',    'Polanski',   'Catering Manager',          '847-555-0291', '847-555-2910', 'karen@schmbgconf.com',         'High breakfast/lunch volume. Needs reliable AM delivery.', 1],
  // Lincoln Elementary (A[10])
  [A[10], 'Sandra',   'Park',       'Cafeteria Manager',         '847-555-0303', null,           'spark@lincolnelem.edu',        'Very methodical. Wants samples before any commitment.', 1],
  // Northshore District (A[11])
  [A[11], 'Greg',     'Addison',    'Director of Nutrition Svcs','847-555-0356', '847-555-3560', 'gaddison@northshoresd.org',    'RFP process starts March. Build relationship now.', 1],
  // Lake Shore CC (A[12])
  [A[12], 'Tanya',    'Osei',       'Dining Services Director',  '773-555-0361', null,           'tosei@lakeshorecc.edu',        'Reliable long-term account. Prefers email communication.', 1],
  // Sunrise Senior (A[13])
  [A[13], 'Robert',   'Chen',       'Regional Food Svc Director','630-555-0404', '630-555-4040', 'rchen@sunrisesenior.com',      'Manages all 3 locations. Very loyal. Quarterly business review every Jan/Apr/Jul/Oct.', 1],
  [A[13], 'Priya',    'Nair',       'Dietary Manager — Naperville','630-555-0405', null,         'pnair@sunrisesenior.com',      'Day-to-day contact for the flagship Naperville location.', 0],
  // Rush Medical (A[14])
  [A[14], 'Dr. Lisa', 'Park',       'Director of Nutrition',     '312-555-0416', '312-555-4160', 'lpark@rush.edu',               'High-level contact. Will need to get to her food service procurement team.', 1],
  // Elmhurst Rehab (A[15])
  [A[15], 'Frank',    'Deluca',     'Dietary Director',          '630-555-0421', '630-555-4210', 'fdeluca@elmhurstrehab.com',    'Very interested in our low-sodium soups and modified texture foods.', 1],
  // Chicago Corp Catering (A[16])
  [A[16], 'Linda',    'Kowalski',   'VP of Purchasing',          '630-555-0606', '630-555-6060', 'lkowalski@chicocatering.com',  'Key decision maker. Quarterly pricing reviews. Loves rebates.', 1],
  [A[16], 'Derek',    'Okafor',     'Head of Operations',        '630-555-0607', '630-555-6070', 'dokafor@chicocatering.com',    'Logistics and delivery coordination contact.', 0],
  // Taste of Elegance (A[17])
  [A[17], 'Isabelle', 'Marchand',   'Owner & Creative Director', '312-555-0621', '312-555-6210', 'isabelle@tasteofelegance.com', 'Very selective about product quality. Name-brand proteins preferred.', 1],
  [A[17], 'Carlos',   'Vega',       'Head Chef',                 '312-555-0622', null,           'carlos@tasteofelegance.com',   'Handles menu planning and product specs for events.', 0],
];

const insertedContacts = contactRows.map(row => insertContact.run(...row).lastInsertRowid);
const C = insertedContacts;
console.log(`✓ Inserted ${insertedContacts.length} contacts`);

// ─── Products ────────────────────────────────────────────────────────────────
// [name, category, sku, description, unit, list_price, cost, active]
const productRows = [
  // Poultry
  ['Chicken Breast IQF 6oz',         'Poultry',      'PTY-001', 'Individually quick-frozen 6oz boneless skinless chicken breasts, 40lb case',     'case', 89.99,  67.00, 1],
  ['Chicken Wings Jumbo',            'Poultry',      'PTY-002', 'Fresh jumbo chicken wings, 40lb case. ~8–10 pieces/lb',                           'case', 98.00,  74.00, 1],
  ['Turkey Breast Bone-In 12–14lb',  'Poultry',      'PTY-003', 'Fresh bone-in turkey breast, sold by case (2 per case, ~26lb avg)',               'case', 74.00,  56.00, 1],
  // Beef
  ['Ground Beef 80/20 10lb',         'Beef',         'BEF-001', 'Fresh ground beef 80/20 blend, 10lb chubs, 4 per case',                           'case', 54.99,  40.50, 1],
  ['Beef Strip Loin USDA Choice',    'Beef',         'BEF-002', 'USDA Choice beef strip loin, 12–14lb avg, 2 per case',                            'case', 198.00, 158.00,1],
  ['Beef Brisket Packer Trim',       'Beef',         'BEF-003', 'USDA Select+ packer-trimmed brisket, 12–16lb avg, 2 per case',                   'case', 88.00,  66.00, 1],
  // Pork
  ['Pork Shoulder Bone-In',          'Pork',         'PRK-001', 'Fresh bone-in pork shoulder (Boston butt), 6–8lb avg, 4 per case',               'case', 62.00,  46.00, 1],
  ['Pork Baby Back Ribs',            'Pork',         'PRK-002', 'Fresh pork baby back ribs, 1.75–2.25lb avg, 12 slabs per case',                  'case', 144.00, 108.00,1],
  // Seafood
  ['Atlantic Salmon Fillet 6–8oz',   'Seafood',      'SEA-001', 'Fresh Atlantic salmon, skin-on portions, 6–8oz, 10lb case',                       'case', 118.00, 91.00, 1],
  ['Shrimp 16/20 P&D IQF',          'Seafood',      'SEA-002', 'Peeled & deveined shrimp, 16/20 count, 5lb bag, 4 bags per case',                 'case', 124.00, 96.00, 1],
  ['Cod Fillet Skinless 4oz IQF',    'Seafood',      'SEA-003', 'Individually frozen cod fillets, 4oz portions, 10lb case',                        'case', 86.00,  65.00, 1],
  // Produce
  ['Romaine Hearts 24ct',            'Produce',      'PRO-001', 'Fresh romaine hearts, 24 count case',                                             'case', 22.00,  15.50, 1],
  ['Russet Potatoes 50lb',           'Produce',      'PRO-002', 'Fresh russet potatoes, US #1 grade, 50lb bag',                                    'bag',  18.00,  12.00, 1],
  ['Yellow Onions 50lb',             'Produce',      'PRO-003', 'Fresh yellow onions, 50lb bag',                                                   'bag',  16.00,  10.50, 1],
  ['Mixed Salad Greens 3lb',         'Produce',      'PRO-004', 'Pre-washed mixed spring greens, 3lb clamshell, 4 per case',                       'case', 32.00,  22.00, 1],
  // Dairy
  ['Heavy Cream 40% Butterfat',      'Dairy',        'DAI-001', 'Ultra-pasteurized heavy cream, 12 x 1qt per case',                                'case', 46.00,  34.00, 1],
  ['Shredded Mozzarella 5lb',        'Dairy',        'DAI-002', 'Part-skim shredded mozzarella, 5lb bag, 4 bags per case',                         'case', 88.00,  66.00, 1],
  ['Unsalted Butter Sheet',          'Dairy',        'DAI-003', 'Grade AA unsalted butter, 1lb solids, 36 per case',                               'case', 98.00,  76.00, 1],
  // Dry Goods / Canned
  ['Pasta Penne Rigate 20lb',        'Dry Goods',    'DRY-001', 'Imported semolina penne rigate, 20lb bag',                                        'bag',  19.99,  13.50, 1],
  ['Roma Tomatoes #10 Can',          'Canned Goods', 'CAN-001', 'Whole peeled Roma tomatoes, 6 x #10 cans per case',                               'case', 29.00,  21.00, 1],
  ['Chicken Broth Low-Sodium',       'Soups & Bases','SOB-001', 'RTU low-sodium chicken broth, 12 x 32oz per case',                                'case', 25.99,  18.50, 1],
  // Oils & Supplies
  ['Canola Oil 35lb Jug',            'Oils & Fats',  'OIL-001', 'Premium canola oil, 35lb jug',                                                    'jug',  43.00,  32.00, 1],
];

const insertedProducts = productRows.map(row => insertProduct.run(...row).lastInsertRowid);
console.log(`✓ Inserted ${insertedProducts.length} products`);

// ─── Opportunities ───────────────────────────────────────────────────────────
// [account_id, contact_id, title, stage, value, probability, expected_close_date, notes]
const oppRows = [
  // Closed Won
  [A[0],  C[0],  'Golden Fork — 2026 Annual Agreement',          'closed_won',  84000,  100, '2026-01-15', 'Renewed annual contract for all protein and produce. 3rd consecutive year.'],
  [A[2],  C[4],  'Stadium Grill Opening Inventory Order',         'closed_won',  14800,  100, '2026-02-01', 'Full opening order — proteins, wings, produce, and supplies.'],
  [A[12], C[16], 'Lake Shore CC Spring Semester Contract',        'closed_won',  42000,  100, '2026-01-20', 'Renewed semester contract — breakfast and lunch staples.'],
  [A[16], C[21], 'Chicago Corp Catering Q1 Volume Agreement',     'closed_won',  310000, 100, '2026-01-10', 'Largest single contract this year. All categories. Quarterly rebate structure agreed.'],
  // Closed Lost
  [A[5],  C[8],  'Noodle House — Full Line Switch',               'closed_lost', 22000,  0,   '2026-02-15', 'Lost to GFS on price. Wei went with a delivered cost $0.50/case lower on most items. Follow up in 6 months.'],
  [A[9],  C[13], 'Schaumburg Conf Ctr — Breakfast Staples',       'closed_lost', 48000,  0,   '2026-02-28', 'Lost to US Foods. Existing regional rep relationship was too strong. Keep warm.'],
  // Negotiation
  [A[7],  C[10], 'Riverside Hotel — 2026 Annual Renewal',         'negotiation', 195000, 80,  '2026-03-31', 'Renewing annual agreement. James pushed back on cream and butter pricing — offered 3% rebate at volume.'],
  [A[13], C[17], 'Sunrise Senior — Q2 Contract Expansion',        'negotiation', 88000,  75,  '2026-04-15', 'Adding Elmhurst location to contract. Pricing model agreed, paperwork in review.'],
  // Proposal
  [A[3],  C[5],  'Café Lumière — Protein & Produce Conversion',   'proposal',    36000,  55,  '2026-04-30', 'Proposal submitted. Pierre comparing our salmon and chicken pricing vs Sysco. Strong quality advantage.'],
  [A[10], C[14], 'Lincoln Elementary — District Food Contract',   'proposal',    95000,  50,  '2026-04-30', 'Formal proposal submitted after tasting. Sandra loved the chicken and produce. Board approval needed.'],
  [A[8],  C[12], 'Grant Park Inn — Full F&B Supply Agreement',    'proposal',    172000, 55,  '2026-05-15', 'RFP response submitted. Competing with US Foods and Sysco. Our pricing is competitive on proteins.'],
  // Discovery
  [A[4],  C[6],  'Holy Smokes BBQ — Pilsen Location Launch',      'discovery',   28000,  25,  '2026-06-15', 'Darnell confirmed Q3 opening. Mapping out opening inventory. Big pork and beef opportunity.'],
  [A[15], C[20], 'Elmhurst Rehab — Low-Sodium Line Trial',        'discovery',   32000,  20,  '2026-06-30', 'Frank wants to trial our low-sodium broth and modified-diet proteins for 90 days.'],
  [A[17], C[23], 'Taste of Elegance — Premium Event Supply',      'discovery',   68000,  25,  '2026-07-31', 'Isabelle interested in premium seafood and beef for summer gala season. Sent intro deck.'],
  // Prospecting
  [A[1],  C[2],  'Antler & Oak — Beef Upsell USDA Prime',         'prospecting', 45000,  10,  '2026-07-31', 'Brett mentioned interest in USDA Prime beef program. Need to set up tasting.'],
  [A[11], C[15], 'Northshore District — RFP Response',            'prospecting', 580000, 10,  '2026-08-31', 'RFP expected in March. Building relationship with Greg now. Largest school district opportunity on board.'],
  [A[14], C[19], 'Rush Medical Center — Vendor Qualification',    'prospecting', 820000, 5,   '2026-12-31', 'Initial outreach made. Long sales cycle — hospital procurement is complex. Planting seeds.'],
];

const insertedOpps = oppRows.map(row => insertOpp.run(...row).lastInsertRowid);
const O = insertedOpps;
console.log(`✓ Inserted ${insertedOpps.length} opportunities`);

// ─── Activities ───────────────────────────────────────────────────────────────
// [account_id, contact_id, opportunity_id, type, subject, description, outcome, activity_date, duration_minutes]
const activityRows = [
  // ── Closed Won backstory ──────────────────────────────────────────────────
  [A[0], C[0], O[0], 'visit',  'Annual renewal review at Golden Fork',         'Met with Maria at the restaurant to review 2025 performance and discuss 2026 pricing. Showed her YoY usage report — protein spend up 12%.', 'Agreed on 2.5% price increase, renewed annual contract', '2026-01-08', 90],
  [A[2], C[4], O[1], 'call',   'Stadium Grill — pre-opening order confirmation','Confirmed full opening inventory list with Tony. He added 10 cases of wings and 5 cases of nacho toppings to the order.', 'Order confirmed and placed', '2026-01-28', 30],
  [A[12],C[16],O[2], 'email',  'Sent spring semester renewal pricing',          'Emailed Tanya the updated pricing sheet for the spring semester. Included volume discount schedule.', 'Tanya accepted pricing, sent PO same day', '2026-01-14', 0],
  [A[16],C[21],O[3], 'visit',  'Q1 contract signing — Chicago Corp Catering',  'In-person meeting at their Oakbrook Terrace office. Signed the Q1 agreement with quarterly rebate structure. Largest deal of the year.', 'Contract signed. First delivery Jan 13.', '2026-01-09', 120],
  // ── Lost deal debrief ─────────────────────────────────────────────────────
  [A[5], C[8], O[4], 'call',   'Noodle House — lost deal debrief',             'Wei explained they went with GFS on price. The $0.50/case difference on bulk items added up to ~$1,800/year. Not worth switching for him at this time.', 'Will follow up in 6 months. Asked to stay in touch.', '2026-02-20', 20],
  // ── Current Customers — ongoing activity ──────────────────────────────────
  [A[0], C[0], null, 'visit',  'Monthly account check-in — Golden Fork',       'Stopped by during mid-week prep. Maria flagged that shrimp quality from last 2 deliveries was not up to par. Checked lot numbers.', 'Escalated quality issue to our warehouse team. Replacement cases shipped same week.', '2026-02-12', 60],
  [A[0], C[1], null, 'call',   'Spoke with Dario re: spring menu changes',     'Dario is adding a halibut special in April. Asked about pricing on cod vs halibut portions.', 'Sent halibut quote, also offered cod as cost-saving alternative', '2026-03-04', 15],
  [A[2], C[4], null, 'visit',  'Game day volume review — Stadium Grill',       'Visited during lunch to observe kitchen flow. Wings and chicken nachos are flying. Tony wants to increase standing order by 25% through the playoffs.', 'Adjusted standing order. Tony very happy with quality and delivery reliability.', '2026-02-18', 45],
  [A[7], C[11],null, 'email',  'Sent banquet product request — Riverside Hotel','Sophie reached out for a holiday banquet in March for 350 guests. Sent quote for 40 cases salmon, 20 cases chicken, produce package.', 'Quote accepted, order placed for March 8 delivery.', '2026-02-25', 0],
  [A[13],C[17],null, 'visit',  'Quarterly business review — Sunrise Senior',   'QBR with Robert at the Naperville location. Reviewed Q4 2025 performance, delivery scorecard, and category spend. All metrics green.', 'Robert very satisfied. Opened door to Elmhurst location expansion.', '2026-01-22', 90],
  [A[13],C[18],null, 'call',   'Priya — Naperville delivery schedule change',  'Priya needs delivery moved from Tuesdays to Mondays starting April due to new menu planning cycle.', 'Updated delivery schedule in system. Confirmed with logistics.', '2026-03-05', 15],
  [A[16],C[21],null, 'visit',  'Monthly volume review — Chicago Corp Catering','Monthly check-in with Linda. Volume tracking 8% above contract baseline — approaching rebate tier 2 threshold.', 'Linda wants to review Q2 menu rotation to ensure we can support new event types.', '2026-02-06', 60],
  [A[16],C[22],null, 'call',   'Derek — logistics issue with Route 4 deliveries','Derek called about a missed delivery window on Route 4. One truck arrived 2 hours late on Feb 19.', 'Escalated to our dispatch team. Driver routing issue resolved. No missed deliveries since.', '2026-02-22', 20],
  [A[6], C[9], null, 'call',   'Lakeshore Grill — spring/summer prep call',   'Amanda is ramping up for the tourist season. Wants to increase produce standing order by 30% from May through September.', 'Adjusted summer standing order. Sent updated pricing for the season.', '2026-03-07', 25],
  // ── Active Opportunities — detailed history ───────────────────────────────
  // Riverside renewal (O[6])
  [A[7], C[10],O[6], 'call',   'Started 2026 renewal conversation — Riverside','James reached out in late January to begin the renewal discussion. Sent last year\'s pricing plus a 3% increase proposal.', 'James requested we hold cream and butter at last year\'s pricing. Sent counter.', '2026-01-29', 30],
  [A[7], C[10],O[6], 'visit',  'Riverside — negotiation meeting',              'Met with James in his office. Went through every line item. He\'s flexible on proteins but firm on dairy.', 'Offered a 3% rebate at $200K+ annual spend to offset dairy pricing. He\'ll take it to ownership.', '2026-02-19', 75],
  [A[7], C[10],O[6], 'email',  'Sent revised renewal proposal — Riverside',    'Emailed James the updated proposal with volume rebate structure factored in. Net effective price is 1.8% over 2025.', 'James replied positively. Awaiting legal review of contract language.', '2026-03-01', 0],
  // Sunrise expansion (O[7])
  [A[13],C[17],O[7], 'call',   'Discussed Elmhurst location addition',         'Robert confirmed they are ready to add Elmhurst to the master contract. Needs pricing for ~$25K/month incremental volume.', 'Sent Elmhurst pricing addendum', '2026-02-14', 35],
  [A[13],C[17],O[7], 'visit',  'On-site visit — Elmhurst location',            'Toured the Elmhurst kitchen with Priya and the Elmhurst Dietary Manager. Reviewed storage capacity and delivery access.', 'Confirmed Tuesday AM delivery window works. Addendum ready to sign.', '2026-03-03', 60],
  // Café Lumière proposal (O[8])
  [A[3], C[5], O[8], 'call',   'Cold outreach — Café Lumière',                 'Called Pierre after getting a referral from Maria at Golden Fork. Introduced ourselves. He mentioned he\'s been unhappy with Sysco\'s late deliveries.', 'Agreed to a tasting', '2026-01-18', 20],
  [A[3], C[5], O[8], 'visit',  'Product tasting — Café Lumière',               'Brought salmon, chicken breast, romaine, and butter. Pierre was very impressed with the salmon quality and the butter. Said our chicken is better than Sysco\'s.', 'He asked for a formal pricing proposal on proteins and produce.', '2026-02-05', 90],
  [A[3], C[5], O[8], 'email',  'Sent proposal — Café Lumière',                 'Emailed Pierre a full line proposal with our introductory pricing. Included a side-by-side comparison vs his current Sysco invoices (he shared them).', 'Pierre acknowledged receipt. Said he\'ll review with his business partner.', '2026-02-20', 0],
  [A[3], C[5], O[8], 'call',   'Follow-up call — Café Lumière proposal',       'Pierre is still comparing. His partner is hesitant to switch mid-winter. Pierre personally wants to move forward.', 'Set a follow-up for mid-March to get a final answer.', '2026-03-01', 20],
  // Lincoln Elementary proposal (O[9])
  [A[10],C[14],O[9], 'call',   'Lincoln Elementary — initial discovery call',  'Sandra explained their current vendor issues: inconsistent chicken quality and produce often arriving near expiration.', 'Scheduled a tasting for the kitchen team.', '2026-01-22', 30],
  [A[10],C[14],O[9], 'visit',  'Tasting event — Lincoln Elementary kitchen',   'Brought chicken breast, ground beef, romaine, and fruits. Cafeteria staff were very positive. Two staff members asked if we were hiring.', 'Sandra is excited. Said she\'ll bring proposal to the school board in February.', '2026-02-04', 120],
  [A[10],C[14],O[9], 'email',  'Submitted formal proposal — Lincoln Elem.',    'Sent formal proposal including pricing, delivery schedule, references, and insurance certificate for district compliance.', 'Sandra confirmed receipt. Board meeting scheduled for March 18.', '2026-02-17', 0],
  [A[10],C[14],O[9], 'call',   'Follow-up after board meeting — Lincoln',      'Sandra confirmed the board was positive but wants one more competing quote before deciding. Budget approval expected by April.', 'Maintaining top position. Sandra personally advocates for us.', '2026-03-20', 15],
  // Grant Park Inn (O[10])
  [A[8], C[12],O[10],'call',   'Grant Park Inn — introductory call',           'Reached out to Marcus after seeing their RFP posted. Introduced our company and track record with Riverside Hotel as a reference.', 'Marcus invited us to submit a proposal. RFP deadline Feb 28.', '2026-02-10', 25],
  [A[8], C[12],O[10],'email',  'Submitted RFP response — Grant Park Inn',      'Submitted full RFP response with pricing, case studies, references, delivery metrics, and our food safety program overview.', 'Marcus acknowledged receipt. Decision expected mid-April.', '2026-02-28', 0],
  // Holy Smokes discovery (O[11])
  [A[4], C[6], O[11],'call',   'Holy Smokes — Pilsen location discovery call', 'Darnell confirmed the Pilsen location is signing their lease. Opening target is July. He expects similar volume to the existing location.', 'Will need opening inventory by June 15. Sent initial product list to review.', '2026-02-26', 40],
  // Elmhurst Rehab discovery (O[12])
  [A[15],C[20],O[12],'visit',  'Introductory visit — Elmhurst Rehabilitation', 'Met Frank at the facility. Toured the kitchen. He showed us their current low-sodium menu. We have most of what they need.', 'Frank wants to trial low-sodium broth, modified chicken, and a produce package.', '2026-02-19', 75],
  // Taste of Elegance discovery (O[13])
  [A[17],C[23],O[13],'call',   'Cold outreach — Taste of Elegance Events',     'Called Isabelle based on a referral from the Riverside Hotel banquet team. She does 40–50 high-end events/year.', 'Isabelle interested. Asked for our premium protein catalog. Sent it same day.', '2026-02-24', 20],
  // Prospecting
  [A[1], C[2], O[14],'visit',  'Antler & Oak — chef relationship visit',       'Dropped off samples of our USDA Choice strip loin and ribeye. Brett compared them side-by-side with his current supplier. Ours won on marbling.', 'Brett wants to discuss a USDA Prime trial program.', '2026-03-06', 60],
  [A[11],C[15],O[15],'call',   'Northshore District — intro conversation',     'Called Greg to introduce ourselves ahead of the expected RFP. He was receptive. Said the board is pushing for better pricing this cycle.', 'Greg agreed to meet for lunch. Scheduled for March 25.', '2026-03-08', 20],
  [A[14],C[19],O[16],'email',  'Rush Medical Center — initial outreach email', 'Sent intro email to Dr. Park\'s office with our healthcare-specific capabilities deck. Highlighted our food safety, HACCP compliance, and hospital-grade low-sodium options.', 'No reply yet. Will follow up with a call in 2 weeks.', '2026-03-01', 0],
  // Misc recent activity
  [A[6], C[9], null, 'visit',  'Delivered summer menu samples — Lakeshore',    'Amanda was testing new summer dishes. We provided sample cases of shrimp, mixed greens, and fresh salmon ahead of their May menu launch.', 'Amanda loved the shrimp. Likely to double standing order for summer.', '2026-03-10', 45],
  [A[1], C[3], null, 'call',   'Antler & Oak — billing question with Natalie', 'Natalie called about a credit memo from January. Resolved within the call — invoice had a data entry error on case count.', 'Issued corrected invoice. Natalie happy with quick resolution.', '2026-02-27', 15],
  [A[4], C[7], null, 'call',   'Holy Smokes existing location — standing order','Keisha called to increase chicken wing standing order. Game season driving big volume.', 'Increased standing order from 8 to 14 cases/week through March.', '2026-03-02', 10],
];

const insertedActivities = activityRows.map(row => insertActivity.run(...row).lastInsertRowid);
console.log(`✓ Inserted ${insertedActivities.length} activities`);

// ─── Summary ──────────────────────────────────────────────────────────────────
const summary = db.prepare(`
  SELECT
    (SELECT COUNT(*) FROM accounts) as accounts,
    (SELECT COUNT(*) FROM contacts) as contacts,
    (SELECT COUNT(*) FROM products) as products,
    (SELECT COUNT(*) FROM opportunities) as opportunities,
    (SELECT COUNT(*) FROM activities) as activities,
    (SELECT COALESCE(SUM(value),0) FROM opportunities WHERE stage='closed_won') as won_revenue,
    (SELECT COALESCE(SUM(value*probability/100.0),0) FROM opportunities WHERE stage NOT IN ('closed_won','closed_lost')) as weighted_pipeline
`).get();

console.log('\n✅ Seed complete!\n');
console.log(`   Accounts:     ${summary.accounts}`);
console.log(`   Contacts:     ${summary.contacts}`);
console.log(`   Products:     ${summary.products}`);
console.log(`   Opportunities:${summary.opportunities}`);
console.log(`   Activities:   ${summary.activities}`);
console.log(`   Closed Won:   $${Number(summary.won_revenue).toLocaleString()}`);
console.log(`   Wtd Pipeline: $${Math.round(summary.weighted_pipeline).toLocaleString()}`);
console.log('');
