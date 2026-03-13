/**
 * Demo seed script for Jack's CRM - Foodservice Sales Agency
 * Run with: npm run seed
 *
 * Loads a full realistic dataset:
 *   5 manufacturers · 4 distributors · 18 accounts · 31 contacts
 *   22 products (linked to manufacturers) · 17 opportunities · 45 activities
 *   6 campaigns · 3 trade shows · 8 goals
 */

const db = require('./db');

console.log('🌱 Seeding Jack\'s CRM demo data...\n');

// ─── Wipe existing data ───────────────────────────────────────────────────────
db.exec(`
  DELETE FROM goals;
  DELETE FROM trade_show_products;
  DELETE FROM trade_show_attendees;
  DELETE FROM trade_shows;
  DELETE FROM campaign_recipients;
  DELETE FROM campaigns;
  DELETE FROM activity_products;
  DELETE FROM activities;
  DELETE FROM opportunity_products;
  DELETE FROM opportunities;
  DELETE FROM contacts;
  DELETE FROM products;
  DELETE FROM accounts;
  DELETE FROM distributors;
  DELETE FROM manufacturers;
  DELETE FROM sqlite_sequence WHERE name IN (
    'manufacturers','distributors','accounts','contacts','products',
    'opportunities','opportunity_products','activities','activity_products',
    'campaigns','campaign_recipients','trade_shows','trade_show_attendees',
    'trade_show_products','goals'
  );
`);
console.log('✓ Cleared existing data');

// ─── Manufacturers ────────────────────────────────────────────────────────────
const insertManufacturer = db.prepare(`
  INSERT INTO manufacturers (name, contact_name, contact_email, contact_phone, website, notes, active)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

// [name, contact_name, contact_email, contact_phone, website, notes, active]
const manufacturerRows = [
  ['Prairie Farms Proteins',    'Kevin Marsh',    'kmarsh@prairiefarms.com',    '800-555-1001', 'https://prairiefarms.com',    'Premium Midwest poultry and beef. Our largest line — 8 products. Strong school and healthcare story.', 1],
  ['Harbor Fresh Seafood',      'Angela Reyes',   'areyes@harborfresh.com',      '800-555-1002', 'https://harborfresh.com',     'Pacific NW salmon, cod, shrimp. Premium quality, consistent sizing. Hotels and upscale restaurants love them.', 1],
  ['Sunrise Valley Produce',    'Tom Gaffney',    'tgaffney@sunrisevalley.com',  '800-555-1003', 'https://sunrisevalley.com',   'CA-grown fresh produce. 4-day shelf life guarantee. School and healthcare focus.', 1],
  ['Continental Dairy Co.',     'Sarah Kim',      'skim@continentaldairy.com',   '800-555-1004', 'https://continentaldairy.com','Grade AA butter, cream, mozzarella. Foodservice-grade packs. Restaurant and hotel staple.', 1],
  ['Great Plains Pantry',       'Rob Novak',      'rnovak@greatplainspantry.com','800-555-1005', 'https://greatplainspantry.com','Dry goods, canned tomatoes, broth, oils. Low-sodium line for healthcare. High-volume, low-margin anchor line.', 1],
];

const insertedManufacturers = manufacturerRows.map(row => insertManufacturer.run(...row).lastInsertRowid);
const M = insertedManufacturers;
console.log(`✓ Inserted ${insertedManufacturers.length} manufacturers`);

// ─── Distributors ─────────────────────────────────────────────────────────────
const insertDistributor = db.prepare(`
  INSERT INTO distributors (name, territory, contact_name, contact_email, contact_phone, address, city, state, zip, notes, active)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

// [name, territory, contact_name, contact_email, contact_phone, address, city, state, zip, notes, active]
const distributorRows = [
  ['Sysco Chicago',     'Chicagoland & NW Indiana', 'Dave Brogan',    'dbrogan@sysco.com',     '312-555-2001', '10 Sysco Dr',        'Chicago',        'IL', '60607', 'Largest distributor in the market. Key contact is Dave Brogan, DSR Manager. Strong in restaurants and hotels.', 1],
  ['US Foods Midwest',  'Chicago Metro & Suburbs',  'Pam Hendricks',  'phendricks@usfoods.com','847-555-2002', '1 US Foods Way',     'Rosemont',       'IL', '60018', 'Strong in healthcare and schools. Pam covers our operators in the North suburbs.', 1],
  ['Gordon Food Svc',   'Chicago South & West',     'Mike Callahan',  'mcallahan@gfs.com',     '630-555-2003', '5000 W 115th St',    'Worth',          'IL', '60482', 'GFS competes hard on price in the southern suburbs. Some of our prospects use them.', 1],
  ['Performance Food',  'Suburbs & Downstate',      'Janet Wu',       'jwu@pfgc.com',          '630-555-2004', '2200 Corporate Dr',  'Oakbrook Terrace','IL', '60181', 'Growing presence in suburbs. Good relationship — carries several of our lines.', 1],
];

const insertedDistributors = distributorRows.map(row => insertDistributor.run(...row).lastInsertRowid);
const D = insertedDistributors;
console.log(`✓ Inserted ${insertedDistributors.length} distributors`);

// ─── Accounts ────────────────────────────────────────────────────────────────
const insertAccount = db.prepare(`
  INSERT INTO accounts (name, type, address, city, state, zip, phone, email, website, status, annual_revenue, employee_count, notes, distributor_id)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

// [name, type, address, city, state, zip, phone, email, website, status, annual_revenue, employee_count, notes, distributor_id]
const accountRows = [
  // ── Restaurants ──
  ['The Golden Fork',          'restaurant', '123 W Madison St',     'Chicago',     'IL', '60601', '312-555-0101', 'orders@goldenfork.com',          'https://goldenfork.com',         'customer',  920000,  42, 'High-volume upscale Italian. Weekly standing order. Maria is very loyal — 3 years with us.',     D[0]],
  ['Antler & Oak Steakhouse',  'restaurant', '840 N Rush St',        'Chicago',     'IL', '60611', '312-555-0120', 'purchasing@antleroak.com',        'https://antleroak.com',          'customer',  1450000, 65, 'Premium steakhouse. Heavy beef buyer — 12 cases ground + 8 cases strip/ribeye weekly.',           D[0]],
  ['Stadium Grill & Bar',      'restaurant', '555 W 35th St',        'Chicago',     'IL', '60616', '312-555-0505', 'tony@stadiumgrill.com',           null,                             'customer',  680000,  38, 'High-traffic sports bar near Sox Park. Big chicken wing and nacho volume on game days.',          D[0]],
  ['Café Lumière',             'restaurant', '312 N Clark St',       'Chicago',     'IL', '60654', '312-555-0188', 'chef@cafelumiere.com',            'https://cafelumiere.com',        'prospect',  310000,  18, 'Upscale French bistro. Currently with Sysco. Chef Pierre frustrated with late deliveries.',       D[0]],
  ['Holy Smokes BBQ',          'restaurant', '4401 S Halsted St',    'Chicago',     'IL', '60609', '773-555-0210', 'pitmaster@holysmokesbq.com',      null,                             'lead',      420000,  22, 'Expanding BBQ chain — 2nd location opening in Pilsen Q3. High pork and beef volume.',             D[2]],
  ['Noodle House Chicago',     'restaurant', '2200 S Wentworth Ave', 'Chicago',     'IL', '60616', '312-555-0322', 'manager@noodlehouse.com',         null,                             'prospect',  195000,  14, 'Busy Chinese-American spot in Chinatown. Looking to move away from Gordon Food Service.',         D[2]],
  ['The Lakeshore Grill',      'restaurant', '500 N Lake Shore Dr',  'Chicago',     'IL', '60611', '312-555-0444', 'gm@lakeshoregrill.com',           'https://lakeshoregrill.com',     'customer',  560000,  30, 'Seasonal tourist-heavy restaurant. Volume spikes May–Sept. Standing produce + protein order.',    D[0]],
  // ── Hotels ──
  ['Riverside Hotel & Suites', 'hotel',      '456 N Michigan Ave',   'Chicago',     'IL', '60611', '312-555-0202', 'purchasing@riversidehotel.com',   'https://riversidehotel.com',     'customer',  2100000, 210,'200-room full-service hotel. Banquet hall seats 500. F&B Director James manages all purchasing.', D[0]],
  ['The Grant Park Inn',       'hotel',      '300 S Michigan Ave',   'Chicago',     'IL', '60604', '312-555-0280', 'foodsvc@grantparkinn.com',        'https://grantparkinn.com',       'prospect',  1600000, 175,'Historic boutique hotel. Currently rebidding food contract — decision by end of Q2.',            D[0]],
  ['Schaumburg Conference Ctr','hotel',      '1551 N Thoreau Dr',    'Schaumburg',  'IL', '60173', '847-555-0290', 'catering@schmbgconf.com',         null,                             'prospect',  950000,  90, 'Conference center with 3 ballrooms. Strong breakfast/lunch volume Mon–Thu.',                     D[1]],
  // ── Schools / Universities ──
  ['Lincoln Elementary School','school',     '789 Oak Ave',          'Evanston',    'IL', '60201', '847-555-0303', 'cafeteria@lincolnelem.edu',       null,                             'prospect',  95000,   8,  'Evanston district considering switching vendors. Cafeteria manager Sandra very engaged.',         D[1]],
  ['Northshore Unified Dist.', 'school',     '1200 Green Bay Rd',    'Wilmette',    'IL', '60091', '847-555-0355', 'nutrition@northshoresd.org',      null,                             'lead',      580000,  35, '6-school district. Current contract expires June. RFP expected in March.',                      D[1]],
  ['Lake Shore Community Coll.','school',    '3500 N Lake Shore Dr', 'Chicago',     'IL', '60657', '773-555-0360', 'dining@lakeshorecc.edu',          'https://lakeshorecc.edu',        'customer',  340000,  25, 'Community college — 2 cafeterias. Strong breakfast volume during fall/spring semester.',          D[1]],
  // ── Healthcare ──
  ['Sunrise Senior Living',    'healthcare', '321 Elm Dr',           'Naperville',  'IL', '60540', '630-555-0404', 'foodsvc@sunrisesenior.com',       'https://sunrisesenior.com',      'customer',  620000,  55, '3 locations (Naperville, Lisle, Downers Grove). Consolidated billing. Robert manages all.',      D[1]],
  ['Rush Medical Center',      'healthcare', '1653 W Congress Pkwy', 'Chicago',     'IL', '60612', '312-555-0415', 'nutrition@rush.edu',              'https://rush.edu',               'lead',      3200000, 420,'Major hospital system. Current vendor US Foods — contract up for rebid next fiscal year.',       D[1]],
  ['Elmhurst Rehabilitation',  'healthcare', '200 Berteau Ave',      'Elmhurst',    'IL', '60126', '630-555-0420', 'dietary@elmhurstrehab.com',       null,                             'prospect',  280000,  30, 'Smaller rehab facility. Dietary Director very interested in our low-sodium product line.',       D[3]],
  // ── Catering ──
  ['Chicago Corporate Catering','catering',  '888 Oakbrook Terr',    'Oakbrook Terrace','IL','60181','630-555-0606','ops@chicocatering.com',          'https://chicocatering.com',      'customer',  2400000, 95, 'Largest corporate caterer in west suburbs. 60+ corporate clients. Weekly volume is massive.',     D[3]],
  ['Taste of Elegance Events', 'catering',   '220 E Illinois St',    'Chicago',     'IL', '60611', '312-555-0620', 'events@tasteofelegance.com',      'https://tasteofelegance.com',    'prospect',  880000,  28, 'High-end event caterer. Weddings, galas, corporate events. Needs premium proteins + produce.',    D[0]],
];

const insertedAccounts = accountRows.map(row => insertAccount.run(...row).lastInsertRowid);
const A = insertedAccounts;
console.log(`✓ Inserted ${insertedAccounts.length} accounts`);

// ─── Contacts ────────────────────────────────────────────────────────────────
const insertContact = db.prepare(`
  INSERT INTO contacts (account_id, first_name, last_name, title, phone, mobile, email, notes, is_primary)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const contactRows = [
  [A[0],  'Maria',    'Rosetti',    'Owner & Executive Chef',    '312-555-0111', '312-555-1111', 'maria@goldenfork.com',         'Decision maker for all purchasing. Best to call Tuesday AM.', 1],
  [A[0],  'Dario',    'Benedetti',  'Sous Chef',                 '312-555-0112', null,           'dario@goldenfork.com',         'Manages day-to-day product specs.', 0],
  [A[1],  'Brett',    'Harmon',     'Executive Chef & Partner',  '312-555-0121', '312-555-2121', 'brett@antleroak.com',          'Very particular about beef quality. Prefers USDA Choice or better.', 1],
  [A[1],  'Natalie',  'Stern',      'General Manager',           '312-555-0122', '312-555-2122', 'natalie@antleroak.com',        'Handles invoicing and billing questions.', 0],
  [A[2],  'Tony',     'Marcello',   'General Manager',           '312-555-0505', '312-555-5505', 'tony@stadiumgrill.com',        'Responds well to texts. Very price sensitive.', 1],
  [A[3],  'Pierre',   'Fontaine',   'Executive Chef & Owner',    '312-555-0189', '312-555-1890', 'pierre@cafelumiere.com',       'Frustrated with Sysco delivery windows. Very quality-focused.', 1],
  [A[4],  'Darnell',  'Washington', 'Pitmaster & Owner',         '773-555-0211', '773-555-2110', 'darnell@holysmokesbq.com',    'Opening 2nd location in Pilsen. Will need a big initial order.', 1],
  [A[4],  'Keisha',   'Washington', 'Operations Manager',        '773-555-0212', null,           'keisha@holysmokesbq.com',      'Handles ordering for existing location.', 0],
  [A[5],  'Wei',      'Zhang',      'Owner',                     '312-555-0323', '312-555-3230', 'wei@noodlehouse.com',          'Focused on price. Needs consistent delivery on Mon/Wed/Fri.', 1],
  [A[6],  'Amanda',   'Kourtis',    'Restaurant Manager',        '312-555-0445', '312-555-4450', 'amanda@lakeshoregrill.com',    'Place orders every Thursday for Monday delivery.', 1],
  [A[7],  'James',    'Whitfield',  'F&B Director',              '312-555-0202', '312-555-2020', 'james.w@riversidehotel.com',   'Controls all F&B purchasing. Very professional, prefers formal proposals.', 1],
  [A[7],  'Sophie',   'Larkin',     'Banquet Chef',              '312-555-0203', null,           'sophie@riversidehotel.com',    'Reaches out for special event orders. Very organized.', 0],
  [A[8],  'Marcus',   'Reid',       'Director of F&B',           '312-555-0281', '312-555-2810', 'marcus@grantparkinn.com',      'Actively comparing vendors. Has our proposal plus 2 others.', 1],
  [A[9],  'Karen',    'Polanski',   'Catering Manager',          '847-555-0291', '847-555-2910', 'karen@schmbgconf.com',         'High breakfast/lunch volume. Needs reliable AM delivery.', 1],
  [A[10], 'Sandra',   'Park',       'Cafeteria Manager',         '847-555-0303', null,           'spark@lincolnelem.edu',        'Very methodical. Wants samples before any commitment.', 1],
  [A[11], 'Greg',     'Addison',    'Director of Nutrition Svcs','847-555-0356', '847-555-3560', 'gaddison@northshoresd.org',    'RFP process starts March. Build relationship now.', 1],
  [A[12], 'Tanya',    'Osei',       'Dining Services Director',  '773-555-0361', null,           'tosei@lakeshorecc.edu',        'Reliable long-term account. Prefers email communication.', 1],
  [A[13], 'Robert',   'Chen',       'Regional Food Svc Director','630-555-0404', '630-555-4040', 'rchen@sunrisesenior.com',      'Manages all 3 locations. Very loyal. Quarterly business review every Jan/Apr/Jul/Oct.', 1],
  [A[13], 'Priya',    'Nair',       'Dietary Manager — Naperville','630-555-0405', null,         'pnair@sunrisesenior.com',      'Day-to-day contact for the flagship Naperville location.', 0],
  [A[14], 'Dr. Lisa', 'Park',       'Director of Nutrition',     '312-555-0416', '312-555-4160', 'lpark@rush.edu',               'High-level contact. Will need to get to her food service procurement team.', 1],
  [A[15], 'Frank',    'Deluca',     'Dietary Director',          '630-555-0421', '630-555-4210', 'fdeluca@elmhurstrehab.com',    'Very interested in our low-sodium soups and modified texture foods.', 1],
  [A[16], 'Linda',    'Kowalski',   'VP of Purchasing',          '630-555-0606', '630-555-6060', 'lkowalski@chicocatering.com',  'Key decision maker. Quarterly pricing reviews. Loves rebates.', 1],
  [A[16], 'Derek',    'Okafor',     'Head of Operations',        '630-555-0607', '630-555-6070', 'dokafor@chicocatering.com',    'Logistics and delivery coordination contact.', 0],
  [A[17], 'Isabelle', 'Marchand',   'Owner & Creative Director', '312-555-0621', '312-555-6210', 'isabelle@tasteofelegance.com', 'Very selective about product quality. Name-brand proteins preferred.', 1],
  [A[17], 'Carlos',   'Vega',       'Head Chef',                 '312-555-0622', null,           'carlos@tasteofelegance.com',   'Handles menu planning and product specs for events.', 0],
];

const insertedContacts = contactRows.map(row => insertContact.run(...row).lastInsertRowid);
const C = insertedContacts;
console.log(`✓ Inserted ${insertedContacts.length} contacts`);

// ─── Products (with manufacturer links) ──────────────────────────────────────
const insertProduct = db.prepare(`
  INSERT INTO products (name, category, sku, description, unit, list_price, cost, active, manufacturer_id)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

// [name, category, sku, description, unit, list_price, cost, active, manufacturer_id]
const productRows = [
  // Prairie Farms Proteins (M[0]) — Poultry & Beef & Pork
  ['Chicken Breast IQF 6oz',         'Poultry',      'PTY-001', 'Individually quick-frozen 6oz boneless skinless chicken breasts, 40lb case',     'case', 89.99,  67.00, 1, M[0]],
  ['Chicken Wings Jumbo',            'Poultry',      'PTY-002', 'Fresh jumbo chicken wings, 40lb case. ~8–10 pieces/lb',                           'case', 98.00,  74.00, 1, M[0]],
  ['Turkey Breast Bone-In 12–14lb',  'Poultry',      'PTY-003', 'Fresh bone-in turkey breast, sold by case (2 per case, ~26lb avg)',               'case', 74.00,  56.00, 1, M[0]],
  ['Ground Beef 80/20 10lb',         'Beef',         'BEF-001', 'Fresh ground beef 80/20 blend, 10lb chubs, 4 per case',                           'case', 54.99,  40.50, 1, M[0]],
  ['Beef Strip Loin USDA Choice',    'Beef',         'BEF-002', 'USDA Choice beef strip loin, 12–14lb avg, 2 per case',                            'case', 198.00, 158.00,1, M[0]],
  ['Beef Brisket Packer Trim',       'Beef',         'BEF-003', 'USDA Select+ packer-trimmed brisket, 12–16lb avg, 2 per case',                   'case', 88.00,  66.00, 1, M[0]],
  ['Pork Shoulder Bone-In',          'Pork',         'PRK-001', 'Fresh bone-in pork shoulder (Boston butt), 6–8lb avg, 4 per case',               'case', 62.00,  46.00, 1, M[0]],
  ['Pork Baby Back Ribs',            'Pork',         'PRK-002', 'Fresh pork baby back ribs, 1.75–2.25lb avg, 12 slabs per case',                  'case', 144.00, 108.00,1, M[0]],
  // Harbor Fresh Seafood (M[1])
  ['Atlantic Salmon Fillet 6–8oz',   'Seafood',      'SEA-001', 'Fresh Atlantic salmon, skin-on portions, 6–8oz, 10lb case',                       'case', 118.00, 91.00, 1, M[1]],
  ['Shrimp 16/20 P&D IQF',          'Seafood',      'SEA-002', 'Peeled & deveined shrimp, 16/20 count, 5lb bag, 4 bags per case',                 'case', 124.00, 96.00, 1, M[1]],
  ['Cod Fillet Skinless 4oz IQF',    'Seafood',      'SEA-003', 'Individually frozen cod fillets, 4oz portions, 10lb case',                        'case', 86.00,  65.00, 1, M[1]],
  // Sunrise Valley Produce (M[2])
  ['Romaine Hearts 24ct',            'Produce',      'PRO-001', 'Fresh romaine hearts, 24 count case',                                             'case', 22.00,  15.50, 1, M[2]],
  ['Russet Potatoes 50lb',           'Produce',      'PRO-002', 'Fresh russet potatoes, US #1 grade, 50lb bag',                                    'bag',  18.00,  12.00, 1, M[2]],
  ['Yellow Onions 50lb',             'Produce',      'PRO-003', 'Fresh yellow onions, 50lb bag',                                                   'bag',  16.00,  10.50, 1, M[2]],
  ['Mixed Salad Greens 3lb',         'Produce',      'PRO-004', 'Pre-washed mixed spring greens, 3lb clamshell, 4 per case',                       'case', 32.00,  22.00, 1, M[2]],
  // Continental Dairy Co. (M[3])
  ['Heavy Cream 40% Butterfat',      'Dairy',        'DAI-001', 'Ultra-pasteurized heavy cream, 12 x 1qt per case',                                'case', 46.00,  34.00, 1, M[3]],
  ['Shredded Mozzarella 5lb',        'Dairy',        'DAI-002', 'Part-skim shredded mozzarella, 5lb bag, 4 bags per case',                         'case', 88.00,  66.00, 1, M[3]],
  ['Unsalted Butter Sheet',          'Dairy',        'DAI-003', 'Grade AA unsalted butter, 1lb solids, 36 per case',                               'case', 98.00,  76.00, 1, M[3]],
  // Great Plains Pantry (M[4]) — Dry Goods, Canned, Soups, Oils
  ['Pasta Penne Rigate 20lb',        'Dry Goods',    'DRY-001', 'Imported semolina penne rigate, 20lb bag',                                        'bag',  19.99,  13.50, 1, M[4]],
  ['Roma Tomatoes #10 Can',          'Canned Goods', 'CAN-001', 'Whole peeled Roma tomatoes, 6 x #10 cans per case',                               'case', 29.00,  21.00, 1, M[4]],
  ['Chicken Broth Low-Sodium',       'Soups & Bases','SOB-001', 'RTU low-sodium chicken broth, 12 x 32oz per case',                                'case', 25.99,  18.50, 1, M[4]],
  ['Canola Oil 35lb Jug',            'Oils & Fats',  'OIL-001', 'Premium canola oil, 35lb jug',                                                    'jug',  43.00,  32.00, 1, M[4]],
];

const insertedProducts = productRows.map(row => insertProduct.run(...row).lastInsertRowid);
const P = insertedProducts;
console.log(`✓ Inserted ${insertedProducts.length} products`);

// ─── Opportunities ───────────────────────────────────────────────────────────
const insertOpp = db.prepare(`
  INSERT INTO opportunities (account_id, contact_id, title, stage, value, probability, expected_close_date, notes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

const oppRows = [
  [A[0],  C[0],  'Golden Fork — 2026 Annual Agreement',          'closed_won',  84000,  100, '2026-01-15', 'Renewed annual contract for all protein and produce. 3rd consecutive year.'],
  [A[2],  C[4],  'Stadium Grill Opening Inventory Order',         'closed_won',  14800,  100, '2026-02-01', 'Full opening order — proteins, wings, produce, and supplies.'],
  [A[12], C[16], 'Lake Shore CC Spring Semester Contract',        'closed_won',  42000,  100, '2026-01-20', 'Renewed semester contract — breakfast and lunch staples.'],
  [A[16], C[21], 'Chicago Corp Catering Q1 Volume Agreement',     'closed_won',  310000, 100, '2026-01-10', 'Largest single contract this year. All categories. Quarterly rebate structure agreed.'],
  [A[5],  C[8],  'Noodle House — Full Line Switch',               'closed_lost', 22000,  0,   '2026-02-15', 'Lost to GFS on price. Wei went with a delivered cost $0.50/case lower on most items. Follow up in 6 months.'],
  [A[9],  C[13], 'Schaumburg Conf Ctr — Breakfast Staples',       'closed_lost', 48000,  0,   '2026-02-28', 'Lost to US Foods. Existing regional rep relationship was too strong. Keep warm.'],
  [A[7],  C[10], 'Riverside Hotel — 2026 Annual Renewal',         'negotiation', 195000, 80,  '2026-03-31', 'Renewing annual agreement. James pushed back on cream and butter pricing — offered 3% rebate at volume.'],
  [A[13], C[17], 'Sunrise Senior — Q2 Contract Expansion',        'negotiation', 88000,  75,  '2026-04-15', 'Adding Elmhurst location to contract. Pricing model agreed, paperwork in review.'],
  [A[3],  C[5],  'Café Lumière — Protein & Produce Conversion',   'proposal',    36000,  55,  '2026-04-30', 'Proposal submitted. Pierre comparing our salmon and chicken pricing vs Sysco. Strong quality advantage.'],
  [A[10], C[14], 'Lincoln Elementary — District Food Contract',   'proposal',    95000,  50,  '2026-04-30', 'Formal proposal submitted after tasting. Sandra loved the chicken and produce. Board approval needed.'],
  [A[8],  C[12], 'Grant Park Inn — Full F&B Supply Agreement',    'proposal',    172000, 55,  '2026-05-15', 'RFP response submitted. Competing with US Foods and Sysco. Our pricing is competitive on proteins.'],
  [A[4],  C[6],  'Holy Smokes BBQ — Pilsen Location Launch',      'discovery',   28000,  25,  '2026-06-15', 'Darnell confirmed Q3 opening. Mapping out opening inventory. Big pork and beef opportunity.'],
  [A[15], C[20], 'Elmhurst Rehab — Low-Sodium Line Trial',        'discovery',   32000,  20,  '2026-06-30', 'Frank wants to trial our low-sodium broth and modified-diet proteins for 90 days.'],
  [A[17], C[23], 'Taste of Elegance — Premium Event Supply',      'discovery',   68000,  25,  '2026-07-31', 'Isabelle interested in premium seafood and beef for summer gala season. Sent intro deck.'],
  [A[1],  C[2],  'Antler & Oak — Beef Upsell USDA Prime',         'prospecting', 45000,  10,  '2026-07-31', 'Brett mentioned interest in USDA Prime beef program. Need to set up tasting.'],
  [A[11], C[15], 'Northshore District — RFP Response',            'prospecting', 580000, 10,  '2026-08-31', 'RFP expected in March. Building relationship with Greg now. Largest school district opportunity on board.'],
  [A[14], C[19], 'Rush Medical Center — Vendor Qualification',    'prospecting', 820000, 5,   '2026-12-31', 'Initial outreach made. Long sales cycle — hospital procurement is complex. Planting seeds.'],
];

const insertedOpps = oppRows.map(row => insertOpp.run(...row).lastInsertRowid);
const O = insertedOpps;
console.log(`✓ Inserted ${insertedOpps.length} opportunities`);

// ─── Activities ───────────────────────────────────────────────────────────────
const insertActivity = db.prepare(`
  INSERT INTO activities (account_id, contact_id, opportunity_id, type, subject, description, outcome, activity_date, duration_minutes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const activityRows = [
  [A[0], C[0], O[0], 'visit',  'Annual renewal review at Golden Fork',         'Met with Maria at the restaurant to review 2025 performance and discuss 2026 pricing. Showed her YoY usage report — protein spend up 12%.', 'Agreed on 2.5% price increase, renewed annual contract', '2026-01-08', 90],
  [A[2], C[4], O[1], 'call',   'Stadium Grill — pre-opening order confirmation','Confirmed full opening inventory list with Tony. He added 10 cases of wings and 5 cases of nacho toppings to the order.', 'Order confirmed and placed', '2026-01-28', 30],
  [A[12],C[16],O[2], 'email',  'Sent spring semester renewal pricing',          'Emailed Tanya the updated pricing sheet for the spring semester. Included volume discount schedule.', 'Tanya accepted pricing, sent PO same day', '2026-01-14', 0],
  [A[16],C[21],O[3], 'visit',  'Q1 contract signing — Chicago Corp Catering',  'In-person meeting at their Oakbrook Terrace office. Signed the Q1 agreement with quarterly rebate structure. Largest deal of the year.', 'Contract signed. First delivery Jan 13.', '2026-01-09', 120],
  [A[5], C[8], O[4], 'call',   'Noodle House — lost deal debrief',             'Wei explained they went with GFS on price. The $0.50/case difference on bulk items added up to ~$1,800/year. Not worth switching for him at this time.', 'Will follow up in 6 months. Asked to stay in touch.', '2026-02-20', 20],
  [A[0], C[0], null, 'visit',  'Monthly account check-in — Golden Fork',       'Stopped by during mid-week prep. Maria flagged that shrimp quality from last 2 deliveries was not up to par. Checked lot numbers.', 'Escalated quality issue to our warehouse team. Replacement cases shipped same week.', '2026-02-12', 60],
  [A[0], C[1], null, 'call',   'Spoke with Dario re: spring menu changes',     'Dario is adding a halibut special in April. Asked about pricing on cod vs halibut portions.', 'Sent halibut quote, also offered cod as cost-saving alternative', '2026-03-04', 15],
  [A[2], C[4], null, 'visit',  'Game day volume review — Stadium Grill',       'Visited during lunch to observe kitchen flow. Wings and chicken nachos are flying. Tony wants to increase standing order by 25% through the playoffs.', 'Adjusted standing order. Tony very happy with quality and delivery reliability.', '2026-02-18', 45],
  [A[7], C[11],null, 'email',  'Sent banquet product request — Riverside Hotel','Sophie reached out for a holiday banquet in March for 350 guests. Sent quote for 40 cases salmon, 20 cases chicken, produce package.', 'Quote accepted, order placed for March 8 delivery.', '2026-02-25', 0],
  [A[13],C[17],null, 'visit',  'Quarterly business review — Sunrise Senior',   'QBR with Robert at the Naperville location. Reviewed Q4 2025 performance, delivery scorecard, and category spend. All metrics green.', 'Robert very satisfied. Opened door to Elmhurst location expansion.', '2026-01-22', 90],
  [A[13],C[18],null, 'call',   'Priya — Naperville delivery schedule change',  'Priya needs delivery moved from Tuesdays to Mondays starting April due to new menu planning cycle.', 'Updated delivery schedule in system. Confirmed with logistics.', '2026-03-05', 15],
  [A[16],C[21],null, 'visit',  'Monthly volume review — Chicago Corp Catering','Monthly check-in with Linda. Volume tracking 8% above contract baseline — approaching rebate tier 2 threshold.', 'Linda wants to review Q2 menu rotation to ensure we can support new event types.', '2026-02-06', 60],
  [A[16],C[22],null, 'call',   'Derek — logistics issue with Route 4 deliveries','Derek called about a missed delivery window on Route 4. One truck arrived 2 hours late on Feb 19.', 'Escalated to our dispatch team. Driver routing issue resolved. No missed deliveries since.', '2026-02-22', 20],
  [A[6], C[9], null, 'call',   'Lakeshore Grill — spring/summer prep call',   'Amanda is ramping up for the tourist season. Wants to increase produce standing order by 30% from May through September.', 'Adjusted summer standing order. Sent updated pricing for the season.', '2026-03-07', 25],
  [A[7], C[10],O[6], 'call',   'Started 2026 renewal conversation — Riverside','James reached out in late January to begin the renewal discussion. Sent last year\'s pricing plus a 3% increase proposal.', 'James requested we hold cream and butter at last year\'s pricing. Sent counter.', '2026-01-29', 30],
  [A[7], C[10],O[6], 'visit',  'Riverside — negotiation meeting',              'Met with James in his office. Went through every line item. He\'s flexible on proteins but firm on dairy.', 'Offered a 3% rebate at $200K+ annual spend to offset dairy pricing. He\'ll take it to ownership.', '2026-02-19', 75],
  [A[7], C[10],O[6], 'email',  'Sent revised renewal proposal — Riverside',    'Emailed James the updated proposal with volume rebate structure factored in. Net effective price is 1.8% over 2025.', 'James replied positively. Awaiting legal review of contract language.', '2026-03-01', 0],
  [A[13],C[17],O[7], 'call',   'Discussed Elmhurst location addition',         'Robert confirmed they are ready to add Elmhurst to the master contract. Needs pricing for ~$25K/month incremental volume.', 'Sent Elmhurst pricing addendum', '2026-02-14', 35],
  [A[13],C[17],O[7], 'visit',  'On-site visit — Elmhurst location',            'Toured the Elmhurst kitchen with Priya and the Elmhurst Dietary Manager. Reviewed storage capacity and delivery access.', 'Confirmed Tuesday AM delivery window works. Addendum ready to sign.', '2026-03-03', 60],
  [A[3], C[5], O[8], 'call',   'Cold outreach — Café Lumière',                 'Called Pierre after getting a referral from Maria at Golden Fork. Introduced ourselves. He mentioned he\'s been unhappy with Sysco\'s late deliveries.', 'Agreed to a tasting', '2026-01-18', 20],
  [A[3], C[5], O[8], 'visit',  'Product tasting — Café Lumière',               'Brought salmon, chicken breast, romaine, and butter. Pierre was very impressed with the salmon quality and the butter. Said our chicken is better than Sysco\'s.', 'He asked for a formal pricing proposal on proteins and produce.', '2026-02-05', 90],
  [A[3], C[5], O[8], 'email',  'Sent proposal — Café Lumière',                 'Emailed Pierre a full line proposal with our introductory pricing. Included a side-by-side comparison vs his current Sysco invoices (he shared them).', 'Pierre acknowledged receipt. Said he\'ll review with his business partner.', '2026-02-20', 0],
  [A[3], C[5], O[8], 'call',   'Follow-up call — Café Lumière proposal',       'Pierre is still comparing. His partner is hesitant to switch mid-winter. Pierre personally wants to move forward.', 'Set a follow-up for mid-March to get a final answer.', '2026-03-01', 20],
  [A[10],C[14],O[9], 'call',   'Lincoln Elementary — initial discovery call',  'Sandra explained their current vendor issues: inconsistent chicken quality and produce often arriving near expiration.', 'Scheduled a tasting for the kitchen team.', '2026-01-22', 30],
  [A[10],C[14],O[9], 'visit',  'Tasting event — Lincoln Elementary kitchen',   'Brought chicken breast, ground beef, romaine, and fruits. Cafeteria staff were very positive. Two staff members asked if we were hiring.', 'Sandra is excited. Said she\'ll bring proposal to the school board in February.', '2026-02-04', 120],
  [A[10],C[14],O[9], 'email',  'Submitted formal proposal — Lincoln Elem.',    'Sent formal proposal including pricing, delivery schedule, references, and insurance certificate for district compliance.', 'Sandra confirmed receipt. Board meeting scheduled for March 18.', '2026-02-17', 0],
  [A[10],C[14],O[9], 'call',   'Follow-up after board meeting — Lincoln',      'Sandra confirmed the board was positive but wants one more competing quote before deciding. Budget approval expected by April.', 'Maintaining top position. Sandra personally advocates for us.', '2026-03-20', 15],
  [A[8], C[12],O[10],'call',   'Grant Park Inn — introductory call',           'Reached out to Marcus after seeing their RFP posted. Introduced our company and track record with Riverside Hotel as a reference.', 'Marcus invited us to submit a proposal. RFP deadline Feb 28.', '2026-02-10', 25],
  [A[8], C[12],O[10],'email',  'Submitted RFP response — Grant Park Inn',      'Submitted full RFP response with pricing, case studies, references, delivery metrics, and our food safety program overview.', 'Marcus acknowledged receipt. Decision expected mid-April.', '2026-02-28', 0],
  [A[4], C[6], O[11],'call',   'Holy Smokes — Pilsen location discovery call', 'Darnell confirmed the Pilsen location is signing their lease. Opening target is July. He expects similar volume to the existing location.', 'Will need opening inventory by June 15. Sent initial product list to review.', '2026-02-26', 40],
  [A[15],C[20],O[12],'visit',  'Introductory visit — Elmhurst Rehabilitation', 'Met Frank at the facility. Toured the kitchen. He showed us their current low-sodium menu. We have most of what they need.', 'Frank wants to trial low-sodium broth, modified chicken, and a produce package.', '2026-02-19', 75],
  [A[17],C[23],O[13],'call',   'Cold outreach — Taste of Elegance Events',     'Called Isabelle based on a referral from the Riverside Hotel banquet team. She does 40–50 high-end events/year.', 'Isabelle interested. Asked for our premium protein catalog. Sent it same day.', '2026-02-24', 20],
  [A[1], C[2], O[14],'visit',  'Antler & Oak — chef relationship visit',       'Dropped off samples of our USDA Choice strip loin and ribeye. Brett compared them side-by-side with his current supplier. Ours won on marbling.', 'Brett wants to discuss a USDA Prime trial program.', '2026-03-06', 60],
  [A[11],C[15],O[15],'call',   'Northshore District — intro conversation',     'Called Greg to introduce ourselves ahead of the expected RFP. He was receptive. Said the board is pushing for better pricing this cycle.', 'Greg agreed to meet for lunch. Scheduled for March 25.', '2026-03-08', 20],
  [A[14],C[19],O[16],'email',  'Rush Medical Center — initial outreach email', 'Sent intro email to Dr. Park\'s office with our healthcare-specific capabilities deck. Highlighted our food safety, HACCP compliance, and hospital-grade low-sodium options.', 'No reply yet. Will follow up with a call in 2 weeks.', '2026-03-01', 0],
  [A[6], C[9], null, 'visit',  'Delivered summer menu samples — Lakeshore',    'Amanda was testing new summer dishes. We provided sample cases of shrimp, mixed greens, and fresh salmon ahead of their May menu launch.', 'Amanda loved the shrimp. Likely to double standing order for summer.', '2026-03-10', 45],
  [A[1], C[3], null, 'call',   'Antler & Oak — billing question with Natalie', 'Natalie called about a credit memo from January. Resolved within the call — invoice had a data entry error on case count.', 'Issued corrected invoice. Natalie happy with quick resolution.', '2026-02-27', 15],
  [A[4], C[7], null, 'call',   'Holy Smokes existing location — standing order','Keisha called to increase chicken wing standing order. Game season driving big volume.', 'Increased standing order from 8 to 14 cases/week through March.', '2026-03-02', 10],
];

const insertedActivities = activityRows.map(row => insertActivity.run(...row).lastInsertRowid);
const Act = insertedActivities;
console.log(`✓ Inserted ${insertedActivities.length} activities`);

// ─── Activity Products (products shown/discussed in sales calls) ──────────────
const insertActProduct = db.prepare(`
  INSERT INTO activity_products (activity_id, product_id, notes) VALUES (?, ?, ?)
`);

// Link products shown during visits and calls
const actProductRows = [
  // Annual renewal at Golden Fork (Act[0]) — proteins and produce reviewed
  [Act[0], P[0], 'Renewed IQF chicken — main protein'],
  [Act[0], P[8], 'Reviewed salmon pricing for spring menu'],
  [Act[0], P[11],'Romaine hearts standing order confirmed'],
  // Tasting at Café Lumière (Act[20]) — key demo
  [Act[20], P[8],  'Harbor Fresh salmon — Pierre loved it'],
  [Act[20], P[0],  'Prairie Farms chicken breast — beat Sysco quality'],
  [Act[20], P[11], 'Sunrise Valley romaine hearts'],
  [Act[20], P[17], 'Continental Dairy butter — very impressed'],
  // Tasting at Lincoln Elementary (Act[24])
  [Act[24], P[0],  'Chicken breast IQF — cafeteria staff impressed'],
  [Act[24], P[3],  'Ground beef for burgers'],
  [Act[24], P[11], 'Romaine hearts for salad bar'],
  // Visit at Antler & Oak (Act[32])
  [Act[32], P[4],  'USDA Choice strip loin — Brett loved the marbling'],
  [Act[32], P[3],  'Ground beef 80/20 — compared to current supplier'],
  // Elmhurst Rehab intro visit (Act[30])
  [Act[30], P[20], 'Low-sodium chicken broth — key product for their menu'],
  [Act[30], P[0],  'Chicken breast IQF for modified-diet plates'],
  [Act[30], P[11], 'Romaine for salads'],
  // Chicago Corp Catering contract signing (Act[3])
  [Act[3], P[0],  'Full protein line reviewed'],
  [Act[3], P[8],  'Salmon for corporate events'],
  [Act[3], P[15], 'Heavy cream — kitchen staple'],
  [Act[3], P[21], 'Canola oil — bulk item in contract'],
  // Lakeshore Grill summer samples (Act[35])
  [Act[35], P[9],  'Shrimp — Amanda loved it'],
  [Act[35], P[13], 'Mixed salad greens'],
  [Act[35], P[8],  'Salmon fillet for summer menu'],
  // Game day review at Stadium Grill (Act[7])
  [Act[7], P[1],  'Chicken wings — 25% order increase'],
  [Act[7], P[0],  'Chicken breast for nachos'],
  // QBR at Sunrise Senior (Act[9])
  [Act[9], P[0],  'Chicken breast — top seller at all 3 locations'],
  [Act[9], P[20], 'Low-sodium broth — dietary compliance'],
  [Act[9], P[11], 'Romaine hearts'],
];

actProductRows.forEach(row => insertActProduct.run(...row));
console.log(`✓ Inserted ${actProductRows.length} activity-product links`);

// ─── Campaigns ────────────────────────────────────────────────────────────────
const insertCampaign = db.prepare(`
  INSERT INTO campaigns (name, type, subject, description, status, sent_date, manufacturer_id)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

const campaignRows = [
  ['Spring Protein Promo — Prairie Farms',    'email',   'New Spring Pricing on Chicken & Beef',    'Announced new spring pricing on IQF chicken, ground beef, and strip loin to all restaurant accounts. Highlighted Prairie Farms quality story.', 'sent', '2026-02-15', M[0]],
  ['Harbor Fresh Seafood Intro',              'email',   'Introducing Harbor Fresh Seafood Line',   'Intro email for Harbor Fresh salmon, shrimp, and cod. Targeted hotel and upscale restaurant accounts. Included quality specs and pricing sheet.', 'sent', '2026-01-20', M[1]],
  ['Low-Sodium Healthcare Line — Great Plains','flyer',  'New Low-Sodium Products for Healthcare',  'Flyer featuring Great Plains Pantry low-sodium broth and dry goods. Targeted all healthcare and senior living accounts.', 'sent', '2026-02-28', M[4]],
  ['Continental Dairy Spring Dairy Push',    'email',   'Premium Butter & Cream — New Pricing',    'Spring campaign featuring Continental Dairy Grade AA butter and heavy cream. Targeted hotels, upscale restaurants, and catering accounts.', 'sent', '2026-03-01', M[3]],
  ['Summer Produce Preview — Sunrise Valley', 'email',  'Summer Produce Preview: Fresh & Ready',   'Draft campaign for summer produce featuring romaine, salad greens, and seasonal items. Target all active restaurant and catering accounts.', 'draft', null, M[2]],
  ['Prairie Farms USDA Prime Trial Program', 'email',   'New: USDA Prime Beef Trial for Q2',       'Targeted email to steakhouse and premium restaurant accounts about USDA Prime beef trial program. Building interest ahead of Q2 launch.', 'draft', null, M[0]],
];

const insertedCampaigns = campaignRows.map(row => insertCampaign.run(...row).lastInsertRowid);
const Cam = insertedCampaigns;
console.log(`✓ Inserted ${insertedCampaigns.length} campaigns`);

// ─── Campaign Recipients ──────────────────────────────────────────────────────
const insertRecipient = db.prepare(`
  INSERT INTO campaign_recipients (campaign_id, account_id, contact_id, status, sent_at)
  VALUES (?, ?, ?, ?, ?)
`);

// Spring Protein Promo (Cam[0]) — sent to restaurant customers
const springProteinRecipients = [
  [Cam[0], A[0], C[0], 'opened', '2026-02-15T09:00:00Z'],
  [Cam[0], A[1], C[2], 'opened', '2026-02-15T09:00:00Z'],
  [Cam[0], A[2], C[4], 'sent',   '2026-02-15T09:00:00Z'],
  [Cam[0], A[3], C[5], 'opened', '2026-02-15T09:00:00Z'],
  [Cam[0], A[4], C[6], 'sent',   '2026-02-15T09:00:00Z'],
  [Cam[0], A[6], C[9], 'opened', '2026-02-15T09:00:00Z'],
  [Cam[0], A[16],C[21],'opened', '2026-02-15T09:00:00Z'],
];

// Harbor Fresh Seafood Intro (Cam[1]) — hotels + upscale restaurants
const harborRecipients = [
  [Cam[1], A[7], C[10],'opened', '2026-01-20T09:00:00Z'],
  [Cam[1], A[8], C[12],'sent',   '2026-01-20T09:00:00Z'],
  [Cam[1], A[0], C[0], 'opened', '2026-01-20T09:00:00Z'],
  [Cam[1], A[3], C[5], 'opened', '2026-01-20T09:00:00Z'],
  [Cam[1], A[17],C[23],'sent',   '2026-01-20T09:00:00Z'],
];

// Low-Sodium Healthcare (Cam[2]) — healthcare accounts
const healthcareRecipients = [
  [Cam[2], A[13],C[17],'opened', '2026-02-28T09:00:00Z'],
  [Cam[2], A[14],C[19],'sent',   '2026-02-28T09:00:00Z'],
  [Cam[2], A[15],C[20],'opened', '2026-02-28T09:00:00Z'],
];

// Continental Dairy push (Cam[3]) — hotels + upscale restaurants + catering
const dairyRecipients = [
  [Cam[3], A[7], C[10],'opened', '2026-03-01T09:00:00Z'],
  [Cam[3], A[8], C[12],'sent',   '2026-03-01T09:00:00Z'],
  [Cam[3], A[0], C[0], 'opened', '2026-03-01T09:00:00Z'],
  [Cam[3], A[3], C[5], 'sent',   '2026-03-01T09:00:00Z'],
  [Cam[3], A[16],C[21],'opened', '2026-03-01T09:00:00Z'],
  [Cam[3], A[17],C[23],'sent',   '2026-03-01T09:00:00Z'],
];

[...springProteinRecipients, ...harborRecipients, ...healthcareRecipients, ...dairyRecipients]
  .forEach(row => insertRecipient.run(...row));
console.log(`✓ Inserted campaign recipients`);

// ─── Trade Shows ──────────────────────────────────────────────────────────────
const insertTradeShow = db.prepare(`
  INSERT INTO trade_shows (name, distributor_id, location, show_date, description, notes)
  VALUES (?, ?, ?, ?, ?, ?)
`);

const tradeShowRows = [
  [
    'Sysco Chicago Spring Showcase 2026',
    D[0],
    'Rosemont Convention Center, Rosemont IL',
    '2026-03-18',
    'Annual spring vendor showcase hosted by Sysco Chicago. Over 80 operators in attendance. Key opportunity to demo Prairie Farms proteins and Harbor Fresh seafood line.',
    '35 operators attended. Strong interest in chicken and salmon. Several leads generated.'
  ],
  [
    'US Foods Midwest Food Show',
    D[1],
    'Chicago Marriott O\'Hare, Chicago IL',
    '2026-02-06',
    'US Foods bi-annual food show. Healthcare and school-focused operators in attendance. Great Plains Pantry low-sodium line was the highlight.',
    '22 operators attended. Great Plains Pantry low-sodium broth got significant interest from healthcare accounts.'
  ],
  [
    'Performance Food Group Suburban Showcase',
    D[3],
    'Drury Lane, Oakbrook Terrace IL',
    '2026-04-15',
    'Smaller regional show with PFG operators. Focus on premium proteins and seasonal produce. Continental Dairy and Sunrise Valley to be featured.',
    'Scheduled — invitations sent to 40 operators. Expected 25-30 attendees.'
  ],
];

const insertedShows = tradeShowRows.map(row => insertTradeShow.run(...row).lastInsertRowid);
const TS = insertedShows;
console.log(`✓ Inserted ${insertedShows.length} trade shows`);

// ─── Trade Show Attendees ─────────────────────────────────────────────────────
const insertTSAttendee = db.prepare(`
  INSERT INTO trade_show_attendees (trade_show_id, account_id, contact_id, notes) VALUES (?, ?, ?, ?)
`);

// Sysco Spring Showcase (TS[0]) attendees
const syscoAttendees = [
  [TS[0], A[0], C[0], 'Maria stopped by twice — very interested in new salmon portions'],
  [TS[0], A[2], C[4], null],
  [TS[0], A[3], C[5], 'Pierre attended — great conversation about converting from Sysco'],
  [TS[0], A[6], C[9], null],
  [TS[0], A[7], C[11],'Sophie brought two of her banquet chefs to taste proteins'],
  [TS[0], A[8], C[12],'Marcus attended solo — compared us to his current supplier at the booth'],
  [TS[0], A[1], C[2], 'Brett was very engaged with the USDA Choice strip loin display'],
];

// US Foods Food Show (TS[1]) attendees
const usFoodsAttendees = [
  [TS[1], A[13],C[17],'Robert brought Priya — both very interested in low-sodium line'],
  [TS[1], A[14],C[19],'Dr. Park\'s office sent a procurement rep'],
  [TS[1], A[15],C[20],'Frank came with his head cook'],
  [TS[1], A[10],C[14],'Sandra attended — loved the chicken and broth samples'],
  [TS[1], A[12],C[16],'Tanya attended alone'],
];

[...syscoAttendees, ...usFoodsAttendees].forEach(row => insertTSAttendee.run(...row));
console.log(`✓ Inserted trade show attendees`);

// ─── Trade Show Products ──────────────────────────────────────────────────────
const insertTSProduct = db.prepare(`
  INSERT INTO trade_show_products (trade_show_id, product_id, manufacturer_id, notes) VALUES (?, ?, ?, ?)
`);

// Sysco Spring Showcase products
const syscoProducts = [
  [TS[0], P[0],  M[0], 'Chicken breast IQF — most popular sample'],
  [TS[0], P[1],  M[0], 'Jumbo wings — crowd pleaser'],
  [TS[0], P[4],  M[0], 'USDA Choice strip loin display'],
  [TS[0], P[8],  M[1], 'Harbor Fresh salmon — premium demo station'],
  [TS[0], P[9],  M[1], 'Shrimp 16/20 — cooked to order samples'],
  [TS[0], P[11], M[2], 'Romaine hearts display'],
  [TS[0], P[17], M[3], 'Continental Dairy butter — pastry chef demo'],
];

// US Foods Show products
const usFoodsProducts = [
  [TS[1], P[20], M[4], 'Low-sodium broth — key featured product for healthcare'],
  [TS[1], P[0],  M[0], 'Chicken breast — modified diet demo'],
  [TS[1], P[11], M[2], 'Romaine hearts'],
  [TS[1], P[18], M[4], 'Penne rigate for school menus'],
];

[...syscoProducts, ...usFoodsProducts].forEach(row => insertTSProduct.run(...row));
console.log(`✓ Inserted trade show products`);

// ─── Goals ────────────────────────────────────────────────────────────────────
const insertGoal = db.prepare(`
  INSERT INTO goals (manufacturer_id, goal_type, period, target_value, notes)
  VALUES (?, ?, ?, ?, ?)
`);

const goalRows = [
  // Overall 2026 goals (no manufacturer)
  [null, 'sales_calls',  '2026', 150, 'Target 150 in-person sales calls + demos for 2026'],
  [null, 'emails_sent',  '2026', 50,  'Target 50 email touchpoints (activities + campaigns) for 2026'],
  [null, 'trade_shows',  '2026', 6,   'Participate in 6 distributor trade shows in 2026'],
  [null, 'new_accounts', '2026', 10,  'Onboard 10 new active accounts in 2026'],
  [null, 'revenue',      '2026', 1500000, 'Total closed revenue target for 2026'],
  // Prairie Farms specific goals
  [M[0], 'sales_calls',  '2026', 60, 'Prairie Farms: 60 sales calls featuring their products'],
  [M[1], 'sales_calls',  '2026', 30, 'Harbor Fresh: 30 presentations of seafood line'],
  [M[4], 'sales_calls',  '2026', 20, 'Great Plains: 20 healthcare-focused calls featuring low-sodium line'],
];

goalRows.forEach(row => insertGoal.run(...row));
console.log(`✓ Inserted ${goalRows.length} goals`);

// ─── Summary ──────────────────────────────────────────────────────────────────
const summary = db.prepare(`
  SELECT
    (SELECT COUNT(*) FROM manufacturers) as manufacturers,
    (SELECT COUNT(*) FROM distributors) as distributors,
    (SELECT COUNT(*) FROM accounts) as accounts,
    (SELECT COUNT(*) FROM contacts) as contacts,
    (SELECT COUNT(*) FROM products) as products,
    (SELECT COUNT(*) FROM opportunities) as opportunities,
    (SELECT COUNT(*) FROM activities) as activities,
    (SELECT COUNT(*) FROM campaigns) as campaigns,
    (SELECT COUNT(*) FROM trade_shows) as trade_shows,
    (SELECT COUNT(*) FROM goals) as goals,
    (SELECT COALESCE(SUM(value),0) FROM opportunities WHERE stage='closed_won') as won_revenue,
    (SELECT COALESCE(SUM(value*probability/100.0),0) FROM opportunities WHERE stage NOT IN ('closed_won','closed_lost')) as weighted_pipeline
`).get();

console.log('\n✅ Seed complete!\n');
console.log(`   Manufacturers: ${summary.manufacturers}`);
console.log(`   Distributors:  ${summary.distributors}`);
console.log(`   Accounts:      ${summary.accounts}`);
console.log(`   Contacts:      ${summary.contacts}`);
console.log(`   Products:      ${summary.products}`);
console.log(`   Opportunities: ${summary.opportunities}`);
console.log(`   Activities:    ${summary.activities}`);
console.log(`   Campaigns:     ${summary.campaigns}`);
console.log(`   Trade Shows:   ${summary.trade_shows}`);
console.log(`   Goals:         ${summary.goals}`);
console.log(`   Closed Won:    $${Number(summary.won_revenue).toLocaleString()}`);
console.log(`   Wtd Pipeline:  $${Math.round(summary.weighted_pipeline).toLocaleString()}`);
console.log('');
