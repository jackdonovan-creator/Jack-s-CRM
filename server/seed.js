/**
 * Jack's CRM — Full Demo Seed
 * 21 manufacturers (Kraft Heinz + 20 fictional in 3 tiers)
 * 210 products · 18 accounts · 25 contacts · 17 opportunities
 * ~185 activities · 30 campaigns · 3 trade shows · 21 goals
 */

const db = require('./db');
console.log("🌱 Seeding Jack's CRM...\n");

// ── Wipe ──────────────────────────────────────────────────────────────────────
db.exec(`
  DELETE FROM sales_targets; DELETE FROM users;
  DELETE FROM operator_call_target_client_products;
  DELETE FROM operator_call_target_clients;
  DELETE FROM operator_call_targets;
  DELETE FROM sales_log_products; DELETE FROM sales_log_clients; DELETE FROM sales_logs;
  DELETE FROM goals; DELETE FROM trade_show_products; DELETE FROM trade_show_attendees;
  DELETE FROM trade_shows; DELETE FROM campaign_recipients; DELETE FROM campaigns;
  DELETE FROM activity_products; DELETE FROM activities; DELETE FROM opportunity_products;
  DELETE FROM opportunities; DELETE FROM contacts; DELETE FROM products;
  DELETE FROM accounts; DELETE FROM distributors; DELETE FROM manufacturers;
  DELETE FROM sqlite_sequence WHERE name IN (
    'users','sales_targets',
    'manufacturers','distributors','accounts','contacts','products',
    'opportunities','opportunity_products','activities','activity_products',
    'campaigns','campaign_recipients','trade_shows','trade_show_attendees',
    'trade_show_products','goals',
    'operator_call_targets','operator_call_target_clients','operator_call_target_client_products',
    'sales_logs','sales_log_clients','sales_log_products'
  );
`);

// ── Manufacturers (21) ────────────────────────────────────────────────────────
// tier: 'KH' = Kraft Heinz key account  |  '1' '2' '3' = agency tiers
// [name, tier, contact_name, contact_email, contact_phone, website, notes]
const mfrData = [
  // ── Kraft Heinz (Key Account) ──
  ['Kraft Heinz','KH','Michael Torres','mtorres@kraftheinzfoodservice.com','312-555-9001','https://kraftheinzfoodservice.com',
   'Key account and largest manufacturer partner. Full line: Heinz sauces, Kraft dressings, Philadelphia cream cheese, Oscar Mayer proteins. Quarterly business reviews required.'],

  // ── Tier 1 (7) ──
  ['Summit Ridge Proteins','1','Karen Alvarez','kalvarez@summitridge.com','800-555-1101','https://summitridgeproteins.com',
   'Premium poultry and beef. IQF chicken and USDA Choice beef are our #1 sellers. Strong story in restaurants and hotels.'],
  ['Blue Harbor Seafood Co.','1','Derek Malone','dmalone@blueharborseafood.com','800-555-1102','https://blueharborseafood.com',
   'Premium Pacific NW and Atlantic seafood. Consistent sizing and 4-day delivery guarantees. Hotels and upscale accounts love them.'],
  ['Verde Valley Produce','1','Sandra Chu','schu@verdevalley.com','800-555-1103','https://verdevalley.com',
   'California-grown fresh produce. Farm-to-table story resonates. Strong in schools, healthcare, and upscale restaurants.'],
  ['American Dairy Collective','1','Tom Parrish','tparrish@americandairy.com','800-555-1104','https://americandairy.com',
   'Grade AA butter, premium cream, shredded and block cheeses. Foodservice-pack sizes. Hotel and restaurant staple.'],
  ['Heartland Meat Co.','1','Jessica Fong','jfong@heartlandmeat.com','800-555-1105','https://heartlandmeat.com',
   'Premium beef, pork, and lamb. USDA Choice and Prime program. Steakhouses and hotel F&B are the sweet spot.'],
  ['Pacific Coast Provisions','1','Aaron Bell','abell@pacificcoastprov.com','800-555-1106','https://pacificcoastprov.com',
   'Artisan breads and specialty bakery. Sourdoughs, brioche, pretzel buns. Farm-to-table restaurants and hotel banquets.'],
  ['Alpine Foods Corp','1','Lena Kovacs','lkovacs@alpinefoods.com','800-555-1107','https://alpinefoods.com',
   'Premium frozen entrees, sides, and appetizers. Consistent quality, long shelf life. Great for high-volume operators.'],

  // ── Tier 2 (7) ──
  ['Clearwater Fisheries','2','Paul Diaz','pdiaz@clearwaterfisheries.com','800-555-1201','https://clearwaterfisheries.com',
   'Value-tier seafood and breaded fish. School and healthcare focus. Consistent quality, strong on price.'],
  ['Golden Fields Grain Co.','2','Rita Yamamoto','ryamamoto@goldenfields.com','800-555-1202','https://goldenfields.com',
   'Dry goods, pasta, rice, and grains. High-volume anchor products. Low margin but drives relationship loyalty.'],
  ['Mesa Verde Sauce Co.','2','Carlos Reyes','creyes@mesaverdesauce.com','800-555-1203','https://mesaverdesauce.com',
   'Sauces, glazes, and condiments. Marinara, alfredo, BBQ, buffalo, and specialty ethnic sauces. Very versatile line.'],
  ['Olympia Specialty Dairy','2','Nora Flanagan','nflanagan@olympiadairy.com','800-555-1204','https://olympiadairy.com',
   'Specialty and artisan cheeses. Feta, ricotta, mascarpone, goat. High-margin, chef-driven accounts love them.'],
  ['Rocky Mountain Meats','2','Steve Okafor','sokafor@rockymtnmeats.com','800-555-1205','https://rockymtnmeats.com',
   'Processed and deli meats. Hot dogs, sausages, deli ham, bacon bits. High-volume school and stadium accounts.'],
  ['Sunrise Bakery Dist.','2','Amy Chen','achen@sunrisebakery.com','800-555-1206','https://sunrisebakery.com',
   'Commodity breads, buns, tortillas, and wraps. Reliable staples for every operator type. Volume driver.'],
  ['Bayou Flavors Inc.','2','Marcus Thibodaux','mthibodaux@bayouflavors.com','800-555-1207','https://bayouflavors.com',
   'Cajun, Creole, and Southern specialty foods. Andouille, gumbo, jambalaya. Strong in casual dining and catering.'],

  // ── Tier 3 (6) ──
  ['Northwoods Wild Game','3','Dave Erikson','derikson@northwoodswild.com','800-555-1301','https://northwoodswild.com',
   'Specialty game proteins: venison, bison, elk, duck. Small but high-margin. Farm-to-table and upscale restaurants only.'],
  ['Desert Sun Spice Co.','3','Monica Perez','mperez@desertsunspice.com','800-555-1302','https://desertsunspice.com',
   'Bulk spices, seasonings, and blends. Foodservice pack sizes. Anchor item for kitchens, low price point, high frequency.'],
  ['Colonial Pastry Co.','3','Brigitte Marceau','bmarceau@colonialpastry.com','800-555-1303','https://colonialpastry.com',
   'Plated desserts, pastry components, and specialty cakes. High-margin add-on for hotel banquets and upscale restaurants.'],
  ['Great Lakes Growers','3','Frank Novicki','fnovicki@greatlakesgrowers.com','800-555-1304','https://greatlakesgrowers.com',
   'Regional Midwest produce. Sweet corn, asparagus, squash, greens. Strong local/regional story for farm-to-table accounts.'],
  ['Frontier Natural Foods','3','Rachel Stein','rstein@frontiernatural.com','800-555-1305','https://frontiernatural.com',
   'Organic and natural proteins, grains, and plant-based options. Growing demand in healthcare and collegiate dining.'],
  ['Coastal Breeze Foods','3','Jay Kim','jkim@coastalbreeze.com','800-555-1306','https://coastalbreeze.com',
   'Snacks, dips, chips, and specialty starters. Tortilla chips, pita chips, nacho cheese, salsa. Bar and casual dining focus.'],
];

const insertMfr = db.prepare(`
  INSERT INTO manufacturers (name, tier, contact_name, contact_email, contact_phone, website, notes, active)
  VALUES (?, ?, ?, ?, ?, ?, ?, 1)
`);
const M = mfrData.map(r => insertMfr.run(...r).lastInsertRowid);
console.log(`✓ ${M.length} manufacturers`);

// ── Products (10 per manufacturer = 210 total) ────────────────────────────────
// [name, category, sku, unit, list_price, cost]
const productsByMfr = [
  // 0 Kraft Heinz
  [['Heinz Tomato Ketchup #10 Can','Condiments','KH-001','case',44.99,32.00],
   ['Heinz 57 Steak Sauce 1gal','Condiments','KH-002','jug',38.00,27.00],
   ['Kraft Ranch Dressing 1gal','Condiments','KH-003','jug',28.50,19.50],
   ['Kraft Thousand Island 1gal','Condiments','KH-004','jug',26.00,18.00],
   ['Kraft Blue Cheese Dressing 1gal','Condiments','KH-005','jug',29.00,20.00],
   ['Philadelphia Cream Cheese 3lb','Dairy','KH-006','case',78.00,58.00],
   ['Heinz BBQ Sauce Hickory 1gal','Condiments','KH-007','jug',32.00,22.00],
   ['Heinz Yellow Mustard 1gal','Condiments','KH-008','jug',18.00,11.50],
   ['Oscar Mayer Bacon Precooked 4lb','Pork','KH-009','case',112.00,84.00],
   ['Heinz Demi-Glace Sauce 4lb','Soups & Bases','KH-010','case',52.00,37.00]],

  // 1 Summit Ridge Proteins
  [['Chicken Breast IQF 6oz','Poultry','SR-001','case',89.99,67.00],
   ['Chicken Thigh Boneless IQF','Poultry','SR-002','case',72.00,53.00],
   ['Ground Beef 80/20 10lb Chub','Beef','SR-003','case',54.99,40.50],
   ['Beef Strip Loin USDA Choice','Beef','SR-004','case',198.00,158.00],
   ['Chicken Wing Jumbo 40lb','Poultry','SR-005','case',98.00,74.00],
   ['Turkey Breast Bone-In 12-14lb','Poultry','SR-006','case',74.00,56.00],
   ['Ground Turkey 85/15 10lb','Poultry','SR-007','case',58.00,43.00],
   ['Beef Short Rib Bone-In','Beef','SR-008','case',124.00,94.00],
   ['Chicken Tender IQF 4oz','Poultry','SR-009','case',84.00,63.00],
   ['Pork Loin Center Cut Boneless','Pork','SR-010','case',88.00,66.00]],

  // 2 Blue Harbor Seafood
  [['Atlantic Salmon Fillet 6-8oz','Seafood','BH-001','case',118.00,91.00],
   ['Shrimp 16/20 P&D IQF','Seafood','BH-002','case',124.00,96.00],
   ['Cod Fillet Skinless 4oz IQF','Seafood','BH-003','case',86.00,65.00],
   ['Sea Scallop 10/20 Dry Pack','Seafood','BH-004','case',198.00,158.00],
   ['Tilapia Fillet 4oz IQF','Seafood','BH-005','case',62.00,46.00],
   ['Mahi Mahi Portion 6oz','Seafood','BH-006','case',104.00,80.00],
   ['Swordfish Steak 8oz','Seafood','BH-007','case',148.00,114.00],
   ['Lobster Tail 6oz IQF','Seafood','BH-008','case',248.00,196.00],
   ['Snow Crab Leg Cluster 5-8oz','Seafood','BH-009','case',168.00,132.00],
   ['Clam Strip Breaded 2.5lb','Seafood','BH-010','case',54.00,40.00]],

  // 3 Verde Valley Produce
  [['Romaine Hearts 24ct','Produce','VV-001','case',22.00,15.50],
   ['Russet Potatoes 50lb','Produce','VV-002','bag',18.00,12.00],
   ['Yellow Onions 50lb','Produce','VV-003','bag',16.00,10.50],
   ['Mixed Spring Greens 3lb 4ct','Produce','VV-004','case',32.00,22.00],
   ['Cherry Tomatoes 12pt','Produce','VV-005','case',38.00,26.00],
   ['Broccoli Crown 20lb','Produce','VV-006','case',28.00,19.00],
   ['Bell Peppers Mixed 25lb','Produce','VV-007','case',42.00,29.00],
   ['Avocado Hass 48ct','Produce','VV-008','case',58.00,42.00],
   ['Mushrooms White Sliced 10lb','Produce','VV-009','case',24.00,16.50],
   ['Cauliflower Head 12ct','Produce','VV-010','case',26.00,18.00]],

  // 4 American Dairy Collective
  [['Heavy Cream 40% Butterfat 1qt 12ct','Dairy','AD-001','case',46.00,34.00],
   ['Shredded Mozzarella Part-Skim 5lb','Dairy','AD-002','case',88.00,66.00],
   ['Unsalted Butter Sheet Grade AA','Dairy','AD-003','case',98.00,76.00],
   ['Sour Cream 5lb','Dairy','AD-004','case',28.00,19.50],
   ['Cheddar Shredded 5lb','Dairy','AD-005','case',82.00,62.00],
   ['Parmesan Grated 5lb','Dairy','AD-006','case',74.00,56.00],
   ['Greek Yogurt Plain 4lb','Dairy','AD-007','case',32.00,22.00],
   ['Swiss Cheese Sliced 5lb','Dairy','AD-008','case',64.00,48.00],
   ['Provolone Sliced 5lb','Dairy','AD-009','case',62.00,46.00],
   ['Cream Cheese Block 3lb','Dairy','AD-010','case',38.00,27.00]],

  // 5 Heartland Meat Co.
  [['Ribeye Steak USDA Choice 14oz','Beef','HM-001','case',228.00,182.00],
   ['New York Strip 12oz USDA Choice','Beef','HM-002','case',198.00,158.00],
   ['Pork Belly Skin-On 8-12lb','Pork','HM-003','case',72.00,54.00],
   ['Baby Back Ribs 1.75lb avg','Pork','HM-004','case',144.00,108.00],
   ['Pork Shoulder Bone-In 6-8lb','Pork','HM-005','case',62.00,46.00],
   ['Beef Brisket Packer Trim','Beef','HM-006','case',88.00,66.00],
   ['Filet Mignon 6oz USDA Choice','Beef','HM-007','case',298.00,238.00],
   ['Rack of Lamb French 8-rib','Beef','HM-008','case',188.00,148.00],
   ['Beef Burger Patty 4oz Formed','Beef','HM-009','case',58.00,43.00],
   ['Veal Chop 10oz Frenched','Beef','HM-010','case',248.00,196.00]],

  // 6 Pacific Coast Provisions
  [['Sourdough Boule 24oz','Bakery','PC-001','case',38.00,26.00],
   ['Pretzel Bun 4oz 60ct','Bakery','PC-002','case',44.00,30.00],
   ['Ciabatta Roll 3oz 72ct','Bakery','PC-003','case',42.00,29.00],
   ['Brioche Bun 2.5oz 48ct','Bakery','PC-004','case',46.00,32.00],
   ['Focaccia Sheet Pan 18x26','Bakery','PC-005','case',54.00,38.00],
   ['Dinner Roll 1.5oz 144ct','Bakery','PC-006','case',36.00,24.00],
   ['Croissant Butter 3oz 40ct','Bakery','PC-007','case',52.00,37.00],
   ['Demi Baguette 12oz 24ct','Bakery','PC-008','case',34.00,23.00],
   ['English Muffin 2oz 72ct','Bakery','PC-009','case',28.00,19.00],
   ['Pumpernickel Loaf 24oz','Bakery','PC-010','case',32.00,22.00]],

  // 7 Alpine Foods Corp
  [['Mac & Cheese Portion Cup 8oz','Frozen','AF-001','case',44.00,31.00],
   ['Chicken Alfredo Entree 10oz','Frozen','AF-002','case',52.00,38.00],
   ['Beef Lasagna Tray 5lb','Frozen','AF-003','case',48.00,35.00],
   ['Cheese Ravioli 5lb Bulk','Frozen','AF-004','case',38.00,27.00],
   ['Seasoned Potato Wedge 5lb','Frozen','AF-005','case',22.00,15.00],
   ['Battered Onion Ring 5lb','Frozen','AF-006','case',28.00,19.50],
   ['Mozzarella Sticks 5lb','Frozen','AF-007','case',32.00,22.50],
   ['Chicken Nugget IQF 5lb','Frozen','AF-008','case',34.00,24.00],
   ['Shoestring French Fry 5lb','Frozen','AF-009','case',18.00,12.00],
   ['Hash Brown Patty 2oz 160ct','Frozen','AF-010','case',26.00,18.00]],

  // 8 Clearwater Fisheries
  [['Catfish Fillet 4oz IQF','Seafood','CW-001','case',54.00,40.00],
   ['Pollock Fillet 4oz IQF','Seafood','CW-002','case',44.00,32.00],
   ['Flounder Fillet 3oz IQF','Seafood','CW-003','case',58.00,43.00],
   ['Tuna Steak 6oz IQF','Seafood','CW-004','case',78.00,58.00],
   ['Salmon Burger Formed 4oz','Seafood','CW-005','case',58.00,43.00],
   ['Breaded Fish Fillet 3.6oz','Seafood','CW-006','case',38.00,27.00],
   ['Crab Cake 4oz Formed','Seafood','CW-007','case',88.00,66.00],
   ['Shrimp Scampi Prep Kit 5lb','Seafood','CW-008','case',72.00,54.00],
   ['Calamari Ring Breaded 5lb','Seafood','CW-009','case',48.00,35.00],
   ['Imitation Crab Flake 5lb','Seafood','CW-010','case',22.00,15.00]],

  // 9 Golden Fields Grain Co.
  [['Penne Rigate Semolina 20lb','Dry Goods','GF-001','bag',19.99,13.50],
   ['Elbow Macaroni 20lb','Dry Goods','GF-002','bag',18.00,12.00],
   ['Spaghetti 20lb','Dry Goods','GF-003','bag',18.00,12.00],
   ['Jasmine Rice 50lb','Dry Goods','GF-004','bag',42.00,30.00],
   ['Basmati Rice 25lb','Dry Goods','GF-005','bag',28.00,19.50],
   ['Wild Rice Blend 25lb','Dry Goods','GF-006','bag',48.00,36.00],
   ['Panko Bread Crumb 25lb','Dry Goods','GF-007','bag',24.00,16.50],
   ['All-Purpose Flour 50lb','Dry Goods','GF-008','bag',22.00,15.00],
   ['Cornstarch 25lb','Dry Goods','GF-009','bag',18.00,12.00],
   ['Old-Fashioned Rolled Oats 50lb','Dry Goods','GF-010','bag',28.00,19.00]],

  // 10 Mesa Verde Sauce Co.
  [['Marinara Sauce #10 Can 6ct','Canned Goods','MV-001','case',29.00,21.00],
   ['Alfredo Sauce #10 Can 6ct','Canned Goods','MV-002','case',34.00,24.00],
   ['Basil Pesto Sauce 4lb','Condiments','MV-003','case',48.00,35.00],
   ['Teriyaki Glaze 1gal','Condiments','MV-004','jug',28.00,19.50],
   ['Buffalo Hot Sauce 1gal','Condiments','MV-005','jug',24.00,16.50],
   ['Chimichurri Sauce 2lb','Condiments','MV-006','case',32.00,22.00],
   ['Hollandaise Sauce 4lb','Condiments','MV-007','case',36.00,25.00],
   ['Green Enchilada Sauce #10 6ct','Canned Goods','MV-008','case',26.00,18.00],
   ['Roasted Red Pepper Puree 4lb','Condiments','MV-009','case',28.00,19.50],
   ['Thai Sweet Chili Sauce 1gal','Condiments','MV-010','jug',26.00,18.00]],

  // 11 Olympia Specialty Dairy
  [['Feta Crumbled 5lb','Dairy','OS-001','case',68.00,52.00],
   ['Ricotta Whole Milk 3lb','Dairy','OS-002','case',32.00,22.00],
   ['Mascarpone 17oz 6ct','Dairy','OS-003','case',48.00,36.00],
   ['Goat Cheese Log 2lb 4ct','Dairy','OS-004','case',64.00,48.00],
   ['Brie Wheel 4.4lb','Dairy','OS-005','case',72.00,54.00],
   ['Blue Cheese Crumbled 5lb','Dairy','OS-006','case',78.00,60.00],
   ['Asiago Shredded 5lb','Dairy','OS-007','case',72.00,54.00],
   ['Burrata Fresh 8oz 4ct','Dairy','OS-008','case',52.00,39.00],
   ['Fontina Sliced 5lb','Dairy','OS-009','case',58.00,44.00],
   ['Manchego Wedge 6lb','Dairy','OS-010','case',88.00,68.00]],

  // 12 Rocky Mountain Meats
  [['Ground Beef 73/27 Chub 10lb','Beef','RM-001','case',44.00,32.00],
   ['Beef Chuck Roll Boneless','Beef','RM-002','case',88.00,66.00],
   ['Pork Chorizo Bulk 5lb','Pork','RM-003','case',38.00,27.00],
   ['Beef Hot Dog 6/1 10lb','Beef','RM-004','case',32.00,22.00],
   ['Italian Pork Sausage Bulk 5lb','Pork','RM-005','case',36.00,25.00],
   ['Beef Burger Patty 6oz Frozen','Beef','RM-006','case',64.00,48.00],
   ['Smoked Sausage Link 5lb','Pork','RM-007','case',34.00,24.00],
   ['Kielbasa Polish 5lb','Pork','RM-008','case',36.00,25.00],
   ['Diced Ham 5lb','Pork','RM-009','case',28.00,19.50],
   ['Bacon Bits Cooked 5lb','Pork','RM-010','case',42.00,30.00]],

  // 13 Sunrise Bakery Dist.
  [['White Bread Pullman Sliced','Bakery','SB-001','case',22.00,14.50],
   ['Whole Wheat Sliced Loaf','Bakery','SB-002','case',24.00,16.00],
   ['Marble Rye Sliced Loaf','Bakery','SB-003','case',26.00,17.50],
   ['Multigrain Pullman Loaf','Bakery','SB-004','case',28.00,19.00],
   ['Flour Tortilla 12in 144ct','Bakery','SB-005','case',28.00,19.50],
   ['Corn Tortilla 6in 288ct','Bakery','SB-006','case',22.00,15.00],
   ['Pita Pocket 6in 72ct','Bakery','SB-007','case',26.00,18.00],
   ['Naan Bread 4oz 48ct','Bakery','SB-008','case',32.00,22.00],
   ['Hamburger Bun 4oz 120ct','Bakery','SB-009','case',24.00,16.00],
   ['Hot Dog Bun 6in 96ct','Bakery','SB-010','case',22.00,14.50]],

  // 14 Bayou Flavors Inc.
  [['Andouille Sausage 5lb','Specialty','BY-001','case',44.00,32.00],
   ['Cajun Seasoning Blend 5lb','Spices','BY-002','case',28.00,19.00],
   ['Gumbo Starter Mix 5lb','Specialty','BY-003','case',38.00,27.00],
   ['Jambalaya Rice Mix 5lb','Specialty','BY-004','case',32.00,22.00],
   ['Crawfish Tail Meat 2lb','Seafood','BY-005','case',64.00,48.00],
   ['Red Kidney Beans #10 6ct','Canned Goods','BY-006','case',22.00,15.00],
   ['Dirty Rice Mix 5lb','Specialty','BY-007','case',28.00,19.50],
   ['Beignet Mix 5lb','Bakery','BY-008','case',24.00,16.50],
   ['Creole Sauce #10 6ct','Canned Goods','BY-009','case',26.00,18.00],
   ['Louisiana Hot Sauce 1gal','Condiments','BY-010','jug',22.00,14.50]],

  // 15 Northwoods Wild Game
  [['Venison Burger 4oz Formed','Specialty','NW-001','case',88.00,68.00],
   ['Bison Strip Loin 10oz','Specialty','NW-002','case',198.00,158.00],
   ['Wild Boar Sausage 5lb','Specialty','NW-003','case',72.00,54.00],
   ['Elk Tenderloin 6oz','Specialty','NW-004','case',224.00,178.00],
   ['Duck Breast Boneless 6oz','Specialty','NW-005','case',148.00,114.00],
   ['Rabbit Saddle Boneless','Specialty','NW-006','case',168.00,130.00],
   ['Quail Semi-Boneless 4oz','Specialty','NW-007','case',128.00,98.00],
   ['Alligator Tail Meat 5lb','Specialty','NW-008','case',88.00,66.00],
   ['Wild Boar Ribs Full Rack','Specialty','NW-009','case',118.00,90.00],
   ['Pheasant Breast Boneless 6oz','Specialty','NW-010','case',138.00,106.00]],

  // 16 Desert Sun Spice Co.
  [['Garlic Powder 6lb','Spices','DS-001','case',28.00,19.00],
   ['Onion Powder 5lb','Spices','DS-002','case',24.00,16.00],
   ['Smoked Paprika 4lb','Spices','DS-003','case',26.00,17.50],
   ['Cumin Ground 4lb','Spices','DS-004','case',28.00,19.00],
   ['Black Pepper Coarse 5lb','Spices','DS-005','case',32.00,22.00],
   ['Italian Seasoning Blend 3lb','Spices','DS-006','case',22.00,14.50],
   ['Chili Powder Blend 5lb','Spices','DS-007','case',24.00,16.00],
   ['Cayenne Pepper 3lb','Spices','DS-008','case',22.00,14.50],
   ['Old Bay Seasoning 5lb','Spices','DS-009','case',36.00,25.00],
   ['Seasoned Salt 6lb','Spices','DS-010','case',20.00,13.00]],

  // 17 Colonial Pastry Co.
  [['NY Cheesecake 10in Pre-Sliced','Desserts','CP-001','case',58.00,42.00],
   ['Chocolate Lava Cake 4oz','Desserts','CP-002','case',44.00,31.00],
   ['Tiramisu Cup 4oz 24ct','Desserts','CP-003','case',52.00,38.00],
   ['Crème Brûlée 4oz 24ct','Desserts','CP-004','case',48.00,35.00],
   ['Fruit Tart 3in 24ct','Desserts','CP-005','case',44.00,31.00],
   ['Bread Pudding Pan 5lb','Desserts','CP-006','case',38.00,27.00],
   ['Apple Crisp 4lb Tray','Desserts','CP-007','case',32.00,22.00],
   ['Cannoli Shell 5in 50ct','Desserts','CP-008','case',28.00,19.00],
   ['Chocolate Mousse 4oz 24ct','Desserts','CP-009','case',44.00,31.00],
   ['Banana Foster Prep Kit 4lb','Desserts','CP-010','case',36.00,25.00]],

  // 18 Great Lakes Growers
  [['Sweet Corn 48ct','Produce','GL-001','case',28.00,19.50],
   ['Green Beans Fresh 30lb','Produce','GL-002','case',34.00,24.00],
   ['Beets Roasted Diced 6lb','Produce','GL-003','case',28.00,19.50],
   ['Butternut Squash Cubed 5lb','Produce','GL-004','case',22.00,15.00],
   ['Zucchini Sliced 5lb','Produce','GL-005','case',20.00,13.50],
   ['Asparagus Spear 11lb','Produce','GL-006','case',42.00,30.00],
   ['Sugar Snap Peas 10lb','Produce','GL-007','case',36.00,25.00],
   ['Kale Bunch 24ct','Produce','GL-008','case',26.00,18.00],
   ['Radish Sliced 5lb','Produce','GL-009','case',16.00,10.50],
   ['Turnip Cubed 5lb','Produce','GL-010','case',18.00,12.00]],

  // 19 Frontier Natural Foods
  [['Organic Chicken Breast 6oz IQF','Poultry','FN-001','case',118.00,91.00],
   ['Grass-Fed Ground Beef 80/20','Beef','FN-002','case',78.00,59.00],
   ['Organic Spinach Baby 4lb','Produce','FN-003','case',42.00,30.00],
   ['Organic Quinoa 25lb','Dry Goods','FN-004','bag',68.00,50.00],
   ['Organic Oat Milk 6x32oz','Dairy','FN-005','case',38.00,27.00],
   ['Tempeh Block 8oz 12ct','Specialty','FN-006','case',44.00,32.00],
   ['Seitan Strips 5lb','Specialty','FN-007','case',48.00,35.00],
   ['Organic Firm Tofu 5lb 4ct','Specialty','FN-008','case',32.00,22.00],
   ['Organic Brown Rice 25lb','Dry Goods','FN-009','bag',32.00,22.00],
   ['Lentils Green 25lb','Dry Goods','FN-010','bag',28.00,19.50]],

  // 20 Coastal Breeze Foods
  [['Tortilla Chip Restaurant Style 30lb','Snacks','CB-001','case',42.00,29.00],
   ['Pita Chip Sea Salt 5lb','Snacks','CB-002','case',34.00,24.00],
   ['Pretzel Nugget 5lb','Snacks','CB-003','case',28.00,19.50],
   ['Kettle Chip Sea Salt 5lb','Snacks','CB-004','case',36.00,25.00],
   ['Rice Cracker Assorted 5lb','Snacks','CB-005','case',32.00,22.00],
   ['Popcorn White Cheddar 5lb','Snacks','CB-006','case',28.00,19.50],
   ['Seasoned Crouton Cube 5lb','Snacks','CB-007','case',22.00,15.00],
   ['Nacho Cheese Sauce #10 6ct','Canned Goods','CB-008','case',44.00,32.00],
   ['Salsa Chunky Medium #10 6ct','Canned Goods','CB-009','case',28.00,19.50],
   ['Guacamole Snack Pack 3oz 48ct','Specialty','CB-010','case',58.00,43.00]],
];

const insertProd = db.prepare(`
  INSERT INTO products (name, category, sku, unit, list_price, cost, active, manufacturer_id)
  VALUES (?, ?, ?, ?, ?, ?, 1, ?)
`);
// Store all product IDs indexed as P[mfr_index][product_index]
const P = productsByMfr.map((prods, mi) =>
  prods.map(([name, cat, sku, unit, lp, cost]) =>
    insertProd.run(name, cat, sku, unit, lp, cost, M[mi]).lastInsertRowid
  )
);
const totalProds = P.flat().length;
console.log(`✓ ${totalProds} products (10 per manufacturer)`);

// ── Distributors ──────────────────────────────────────────────────────────────
const insertDist = db.prepare(`
  INSERT INTO distributors (name, territory, contact_name, contact_email, contact_phone, city, state, notes, active)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
`);
const D = [
  ['Sysco Chicago','Chicagoland & NW Indiana','Dave Brogan','dbrogan@sysco.com','312-555-2001','Chicago','IL','Largest distributor. Key for restaurants and hotels.'],
  ['US Foods Midwest','Chicago Metro & Suburbs','Pam Hendricks','phendricks@usfoods.com','847-555-2002','Rosemont','IL','Strong in healthcare and schools.'],
  ['Gordon Food Service','Chicago South & West','Mike Callahan','mcallahan@gfs.com','630-555-2003','Worth','IL','Price-competitive in southern suburbs.'],
  ['Performance Food Group','Suburbs & Downstate','Janet Wu','jwu@pfgc.com','630-555-2004','Oakbrook Terrace','IL','Growing presence; good relationship.'],
].map(r => insertDist.run(...r).lastInsertRowid);
console.log(`✓ ${D.length} distributors`);

// ── Accounts (18 operators) ───────────────────────────────────────────────────
const insertAcct = db.prepare(`
  INSERT INTO accounts (name, type, address, city, state, zip, phone, email, status, annual_revenue, employee_count, notes, distributor_id)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const A = [
  // Restaurants
  ['The Golden Fork','restaurant','123 W Madison St','Chicago','IL','60601','312-555-0101','orders@goldenfork.com','customer',920000,42,'High-volume upscale Italian. Maria is very loyal — 3+ years.',D[0]],
  ['Antler & Oak Steakhouse','restaurant','840 N Rush St','Chicago','IL','60611','312-555-0120','purchasing@antleroak.com','customer',1450000,65,'Premium steakhouse. Heavy beef buyer.',D[0]],
  ['Stadium Grill & Bar','restaurant','555 W 35th St','Chicago','IL','60616','312-555-0505','tony@stadiumgrill.com','customer',680000,38,'High-traffic sports bar. Big wing volume on game days.',D[0]],
  ['Café Lumière','restaurant','312 N Clark St','Chicago','IL','60654','312-555-0188','chef@cafelumiere.com','prospect',310000,18,'Upscale French bistro. Chef frustrated with current vendor.',D[0]],
  ['Holy Smokes BBQ','restaurant','4401 S Halsted St','Chicago','IL','60609','773-555-0210','pitmaster@holysmokesbq.com','lead',420000,22,'Expanding BBQ chain — 2nd location opening Q3.',D[2]],
  ['Noodle House Chicago','restaurant','2200 S Wentworth Ave','Chicago','IL','60616','312-555-0322','manager@noodlehouse.com','prospect',195000,14,'Busy Chinatown spot. Looking to switch vendors.',D[2]],
  ['The Lakeshore Grill','restaurant','500 N Lake Shore Dr','Chicago','IL','60611','312-555-0444','gm@lakeshoregrill.com','customer',560000,30,'Seasonal tourist-heavy. Standing protein and produce order.',D[0]],
  // Hotels
  ['Riverside Hotel & Suites','hotel','456 N Michigan Ave','Chicago','IL','60611','312-555-0202','purchasing@riversidehotel.com','customer',2100000,210,'200-room full-service hotel with 500-seat banquet hall.',D[0]],
  ['The Grant Park Inn','hotel','300 S Michigan Ave','Chicago','IL','60604','312-555-0280','foodsvc@grantparkinn.com','prospect',1600000,175,'Historic boutique hotel. Rebidding food contract Q2.',D[0]],
  ['Schaumburg Conference Ctr','hotel','1551 N Thoreau Dr','Schaumburg','IL','60173','847-555-0290','catering@schmbgconf.com','prospect',950000,90,'Conference center. Strong breakfast/lunch Mon–Thu.',D[1]],
  // Schools
  ['Lincoln Elementary School','school','789 Oak Ave','Evanston','IL','60201','847-555-0303','cafeteria@lincolnelem.edu','prospect',95000,8,'District considering switching vendors.',D[1]],
  ['Northshore Unified District','school','1200 Green Bay Rd','Wilmette','IL','60091','847-555-0355','nutrition@northshoresd.org','lead',580000,35,'6-school district. RFP expected in March.',D[1]],
  ['Lake Shore Community College','school','3500 N Lake Shore Dr','Chicago','IL','60657','773-555-0360','dining@lakeshorecc.edu','customer',340000,25,'Community college — 2 cafeterias. Strong breakfast volume.',D[1]],
  // Healthcare
  ['Sunrise Senior Living','healthcare','321 Elm Dr','Naperville','IL','60540','630-555-0404','foodsvc@sunrisesenior.com','customer',620000,55,'3 locations. Consolidated billing. Robert manages all.',D[1]],
  ['Rush Medical Center','healthcare','1653 W Congress Pkwy','Chicago','IL','60612','312-555-0415','nutrition@rush.edu','lead',3200000,420,'Major hospital. Vendor contract up for rebid.',D[1]],
  ['Elmhurst Rehabilitation','healthcare','200 Berteau Ave','Elmhurst','IL','60126','630-555-0420','dietary@elmhurstrehab.com','prospect',280000,30,'Interested in low-sodium product line.',D[3]],
  // Catering
  ['Chicago Corporate Catering','catering','888 Oakbrook Terr','Oakbrook Terrace','IL','60181','630-555-0606','ops@chicocatering.com','customer',2400000,95,'Largest corporate caterer in west suburbs. 60+ clients.',D[3]],
  ['Taste of Elegance Events','catering','220 E Illinois St','Chicago','IL','60611','312-555-0620','events@tasteofelegance.com','prospect',880000,28,'High-end event caterer. Weddings, galas, corporate events.',D[0]],
].map(r => insertAcct.run(...r).lastInsertRowid);
console.log(`✓ ${A.length} accounts`);

// ── Contacts (25) ─────────────────────────────────────────────────────────────
const insertContact = db.prepare(`
  INSERT INTO contacts (account_id, first_name, last_name, title, phone, mobile, email, is_primary)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
const C = [
  [A[0],'Maria','Rosetti','Owner & Executive Chef','312-555-0111','312-555-1111','maria@goldenfork.com',1],
  [A[0],'Dario','Benedetti','Sous Chef','312-555-0112',null,'dario@goldenfork.com',0],
  [A[1],'Brett','Harmon','Executive Chef & Partner','312-555-0121','312-555-2121','brett@antleroak.com',1],
  [A[1],'Natalie','Stern','General Manager','312-555-0122',null,'natalie@antleroak.com',0],
  [A[2],'Tony','Marcello','General Manager','312-555-0505','312-555-5505','tony@stadiumgrill.com',1],
  [A[3],'Pierre','Fontaine','Executive Chef & Owner','312-555-0189','312-555-1890','pierre@cafelumiere.com',1],
  [A[4],'Darnell','Washington','Pitmaster & Owner','773-555-0211','773-555-2110','darnell@holysmokesbq.com',1],
  [A[4],'Keisha','Washington','Operations Manager','773-555-0212',null,'keisha@holysmokesbq.com',0],
  [A[5],'Wei','Zhang','Owner','312-555-0323','312-555-3230','wei@noodlehouse.com',1],
  [A[6],'Amanda','Kourtis','Restaurant Manager','312-555-0445','312-555-4450','amanda@lakeshoregrill.com',1],
  [A[7],'James','Whitfield','F&B Director','312-555-0202','312-555-2020','james.w@riversidehotel.com',1],
  [A[7],'Sophie','Larkin','Banquet Chef','312-555-0203',null,'sophie@riversidehotel.com',0],
  [A[8],'Marcus','Reid','Director of F&B','312-555-0281','312-555-2810','marcus@grantparkinn.com',1],
  [A[9],'Karen','Polanski','Catering Manager','847-555-0291','847-555-2910','karen@schmbgconf.com',1],
  [A[10],'Sandra','Park','Cafeteria Manager','847-555-0303',null,'spark@lincolnelem.edu',1],
  [A[11],'Greg','Addison','Director of Nutrition Services','847-555-0356','847-555-3560','gaddison@northshoresd.org',1],
  [A[12],'Tanya','Osei','Dining Services Director','773-555-0361',null,'tosei@lakeshorecc.edu',1],
  [A[13],'Robert','Chen','Regional Food Svc Director','630-555-0404','630-555-4040','rchen@sunrisesenior.com',1],
  [A[13],'Priya','Nair','Dietary Manager — Naperville','630-555-0405',null,'pnair@sunrisesenior.com',0],
  [A[14],'Dr. Lisa','Park','Director of Nutrition','312-555-0416','312-555-4160','lpark@rush.edu',1],
  [A[15],'Frank','Deluca','Dietary Director','630-555-0421','630-555-4210','fdeluca@elmhurstrehab.com',1],
  [A[16],'Linda','Kowalski','VP of Purchasing','630-555-0606','630-555-6060','lkowalski@chicocatering.com',1],
  [A[16],'Derek','Okafor','Head of Operations','630-555-0607',null,'dokafor@chicocatering.com',0],
  [A[17],'Isabelle','Marchand','Owner & Creative Director','312-555-0621','312-555-6210','isabelle@tasteofelegance.com',1],
  [A[17],'Carlos','Vega','Head Chef','312-555-0622',null,'carlos@tasteofelegance.com',0],
].map(r => insertContact.run(...r).lastInsertRowid);
console.log(`✓ ${C.length} contacts`);

// ── Opportunities (17) ────────────────────────────────────────────────────────
const insertOpp = db.prepare(`
  INSERT INTO opportunities (account_id, contact_id, title, stage, annual_cases, expected_close_date, notes)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);
const O = [
  [A[0],C[0],'Golden Fork — 2026 Annual Agreement','won',840,'2026-01-15','Renewed annual contract for all protein and produce.'],
  [A[2],C[4],'Stadium Grill Opening Inventory','won',148,'2026-02-01','Full opening order — proteins, wings, produce, and supplies.'],
  [A[12],C[16],'Lake Shore CC Spring Semester','won',420,'2026-01-20','Renewed semester contract.'],
  [A[16],C[21],'Chicago Corp Catering Q1 Agreement','won',3100,'2026-01-10','Largest deal of the year. All categories.'],
  [A[5],C[8],'Noodle House — Full Line Switch','lost',220,'2026-02-15','Lost to GFS on price.'],
  [A[9],C[13],'Schaumburg Conf Ctr — Breakfast','lost',480,'2026-02-28','Lost to US Foods. Regional relationship too strong.'],
  [A[7],C[10],'Riverside Hotel — 2026 Renewal','in_process',1950,'2026-03-31','Renewing annual agreement. Dairy pricing discussion.'],
  [A[13],C[17],'Sunrise Senior — Q2 Expansion','in_process',880,'2026-04-15','Adding Elmhurst location. Pricing agreed.'],
  [A[3],C[5],'Café Lumière — Protein Conversion','in_process',360,'2026-04-30','Proposal submitted. Comparing us vs Sysco.'],
  [A[10],C[14],'Lincoln Elementary Food Contract','in_process',950,'2026-04-30','Formal proposal submitted. Board approval needed.'],
  [A[8],C[12],'Grant Park Inn — F&B Agreement','in_process',1720,'2026-05-15','RFP response submitted.'],
  [A[4],C[6],'Holy Smokes BBQ — Pilsen Launch','planning',280,'2026-06-15','Q3 opening confirmed.'],
  [A[15],C[20],'Elmhurst Rehab — Low-Sodium Trial','planning',320,'2026-06-30','90-day trial requested.'],
  [A[17],C[23],'Taste of Elegance — Premium Supply','planning',680,'2026-07-31','Premium seafood and beef for summer events.'],
  [A[1],C[2],'Antler & Oak — USDA Prime Upsell','planning',450,'2026-07-31','Brett interested in USDA Prime beef program.'],
  [A[11],C[15],'Northshore District — RFP','planning',5800,'2026-08-31','Largest school district opportunity.'],
  [A[14],C[19],'Rush Medical Center — Qualification','planning',8200,'2026-12-31','Initial outreach made. Long sales cycle.'],
].map(r => insertOpp.run(...r).lastInsertRowid);
console.log(`✓ ${O.length} opportunities`);

// ── Opportunity Products (for cases_sold calculation) ────────────────────────
const insertOP = db.prepare(`
  INSERT INTO opportunity_products (opportunity_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)
`);
const oppProducts = [
  // Golden Fork $84K [O[0]] — Summit Ridge + Blue Harbor + Verde Valley + American Dairy + Kraft Heinz
  [O[0], P[1][0], 420, 89.99], // Summit Ridge Chicken Breast
  [O[0], P[1][4], 120, 98.00], // Summit Ridge Wings
  [O[0], P[2][0], 180, 118.00],// Blue Harbor Salmon
  [O[0], P[3][0], 200, 22.00], // Verde Valley Romaine
  [O[0], P[4][0], 80,  46.00], // American Dairy Cream
  [O[0], P[0][0], 100, 44.99], // Kraft Heinz Ketchup
  // Stadium Grill $14.8K [O[1]] — Summit Ridge + Mesa Verde + Coastal Breeze
  [O[1], P[1][4], 60,  98.00], // Summit Ridge Wings
  [O[1], P[1][0], 40,  89.99], // Summit Ridge Chicken
  [O[1], P[10][4],20,  24.00], // Mesa Verde Buffalo Sauce
  [O[1], P[20][0],15,  42.00], // Coastal Breeze Tortilla Chips
  [O[1], P[0][0], 10,  44.99], // Kraft Heinz Ketchup
  // Lake Shore CC $42K [O[2]] — Summit Ridge + Golden Fields + American Dairy + Mesa Verde
  [O[2], P[1][0], 200, 89.99], // Summit Ridge Chicken
  [O[2], P[9][0], 120, 19.99], // Golden Fields Penne
  [O[2], P[9][3], 80,  42.00], // Golden Fields Jasmine Rice
  [O[2], P[4][1], 60,  88.00], // American Dairy Mozzarella
  [O[2], P[10][0],40,  29.00], // Mesa Verde Marinara
  [O[2], P[0][2], 30,  28.50], // Kraft Heinz Ranch
  // Chicago Corp Catering $310K [O[3]] — All major manufacturers
  [O[3], P[1][0], 800, 89.99], // Summit Ridge Chicken
  [O[3], P[1][2], 400, 54.99], // Summit Ridge Ground Beef
  [O[3], P[1][3], 200, 198.00],// Summit Ridge Strip Loin
  [O[3], P[2][0], 300, 118.00],// Blue Harbor Salmon
  [O[3], P[2][1], 200, 124.00],// Blue Harbor Shrimp
  [O[3], P[3][0], 400, 22.00], // Verde Valley Romaine
  [O[3], P[4][1], 200, 88.00], // American Dairy Mozzarella
  [O[3], P[4][2], 150, 98.00], // American Dairy Butter
  [O[3], P[5][2], 100, 62.00], // Heartland Pork Belly
  [O[3], P[9][0], 200, 19.99], // Golden Fields Penne
  [O[3], P[0][0], 150, 44.99], // Kraft Heinz Ketchup
  [O[3], P[0][2], 100, 28.50], // Kraft Heinz Ranch
  [O[3], P[0][5], 80,  78.00], // Kraft Heinz Cream Cheese
  [O[3], P[10][0],120, 29.00], // Mesa Verde Marinara
  [O[3], P[6][5], 200, 36.00], // Pacific Coast Dinner Rolls
  [O[3], P[7][8], 300, 18.00], // Alpine Shoestring Fries
  // ─── Opp 5: Noodle House — Full Line Switch [lost] ─────────────────────────
  [O[4], P[1][0],  80, 0], // Summit Ridge Chicken Breast IQF 6oz
  [O[4], P[2][1],  40, 0], // Blue Harbor Shrimp 16/20
  [O[4], P[9][3],  40, 0], // Golden Fields Jasmine Rice
  [O[4], P[10][3], 20, 0], // Mesa Verde Teriyaki Glaze
  [O[4], P[10][9], 20, 0], // Mesa Verde Thai Sweet Chili Sauce
  [O[4], P[0][0],  10, 0], // Kraft Heinz Ketchup
  [O[4], P[0][7],  10, 0], // Kraft Heinz Yellow Mustard
  // ─── Opp 6: Schaumburg Conf Ctr — Breakfast [lost] ──────────────────────────
  [O[5], P[4][0],  80, 0], // American Dairy Heavy Cream
  [O[5], P[4][2],  70, 0], // American Dairy Unsalted Butter
  [O[5], P[4][1],  20, 0], // American Dairy Shredded Mozzarella
  [O[5], P[0][8],  80, 0], // Kraft Heinz Oscar Mayer Bacon
  [O[5], P[0][5],  60, 0], // Kraft Heinz Philadelphia Cream Cheese
  [O[5], P[6][6],  50, 0], // Pacific Coast Croissant Butter 3oz
  [O[5], P[6][5],  30, 0], // Pacific Coast Dinner Roll
  [O[5], P[6][8],  40, 0], // Pacific Coast English Muffin
  [O[5], P[7][9],  50, 0], // Alpine Hash Brown Patty
  // ─── Opp 7: Riverside Hotel — 2026 Renewal [in_process] ────────────────────
  [O[6], P[1][0], 320, 0], // Summit Ridge Chicken Breast
  [O[6], P[1][3], 200, 0], // Summit Ridge Beef Strip Loin
  [O[6], P[2][0], 280, 0], // Blue Harbor Salmon
  [O[6], P[2][1], 160, 0], // Blue Harbor Shrimp
  [O[6], P[4][0], 100, 0], // American Dairy Heavy Cream
  [O[6], P[4][1], 120, 0], // American Dairy Shredded Mozzarella
  [O[6], P[4][2],  50, 0], // American Dairy Unsalted Butter
  [O[6], P[5][2],  60, 0], // Heartland Pork Belly
  [O[6], P[5][0], 120, 0], // Heartland Ribeye
  [O[6], P[3][0], 180, 0], // Verde Valley Romaine
  [O[6], P[6][5], 120, 0], // Pacific Coast Dinner Roll
  [O[6], P[6][0],  80, 0], // Pacific Coast Sourdough
  [O[6], P[0][2],  80, 0], // Kraft Heinz Ranch
  [O[6], P[10][0], 80, 0], // Mesa Verde Marinara
  // ─── Opp 8: Sunrise Senior — Q2 Expansion [in_process] ─────────────────────
  [O[7], P[1][0], 140, 0], // Summit Ridge Chicken Breast
  [O[7], P[1][6], 100, 0], // Summit Ridge Ground Turkey
  [O[7], P[1][5],  80, 0], // Summit Ridge Turkey Breast
  [O[7], P[2][4],  60, 0], // Blue Harbor Tilapia Fillet
  [O[7], P[9][0],  80, 0], // Golden Fields Penne
  [O[7], P[9][3],  80, 0], // Golden Fields Jasmine Rice
  [O[7], P[3][0],  60, 0], // Verde Valley Romaine
  [O[7], P[3][5],  60, 0], // Verde Valley Broccoli Crown
  [O[7], P[4][0],  40, 0], // American Dairy Heavy Cream
  [O[7], P[4][1],  40, 0], // American Dairy Shredded Mozzarella
  [O[7], P[4][2],  40, 0], // American Dairy Unsalted Butter
  [O[7], P[4][3],  20, 0], // American Dairy Sour Cream
  [O[7], P[6][5],  40, 0], // Pacific Coast Dinner Roll
  [O[7], P[0][2],  40, 0], // Kraft Heinz Ranch
  // ─── Opp 9: Café Lumière — Protein Conversion [in_process] ─────────────────
  [O[8], P[5][0],  80, 0], // Heartland Ribeye Steak 14oz
  [O[8], P[5][1],  60, 0], // Heartland NY Strip 12oz
  [O[8], P[5][6],  50, 0], // Heartland Filet Mignon 6oz
  [O[8], P[5][2],  40, 0], // Heartland Pork Belly
  [O[8], P[1][0],  80, 0], // Summit Ridge Chicken Breast (secondary)
  [O[8], P[2][0],  50, 0], // Blue Harbor Salmon (secondary)
  // ─── Opp 10: Lincoln Elementary Food Contract [in_process] ──────────────────
  [O[9], P[1][0], 160, 0], // Summit Ridge Chicken Breast
  [O[9], P[1][2], 120, 0], // Summit Ridge Ground Beef
  [O[9], P[1][6],  80, 0], // Summit Ridge Ground Turkey
  [O[9], P[9][0], 100, 0], // Golden Fields Penne
  [O[9], P[9][3],  80, 0], // Golden Fields Jasmine Rice
  [O[9], P[9][1],  80, 0], // Golden Fields Elbow Macaroni
  [O[9], P[9][7],  60, 0], // Golden Fields All-Purpose Flour
  [O[9], P[3][0],  60, 0], // Verde Valley Romaine
  [O[9], P[3][5],  50, 0], // Verde Valley Broccoli Crown
  [O[9], P[3][2],  40, 0], // Verde Valley Yellow Onions
  [O[9], P[6][5],  60, 0], // Pacific Coast Dinner Roll
  [O[9], P[13][8], 60, 0], // Sunrise Bakery Hamburger Bun
  // ─── Opp 11: Grant Park Inn — F&B Agreement [in_process] ────────────────────
  [O[10], P[1][0], 300, 0], // Summit Ridge Chicken Breast
  [O[10], P[1][3], 200, 0], // Summit Ridge Beef Strip Loin
  [O[10], P[2][0], 240, 0], // Blue Harbor Salmon
  [O[10], P[2][1], 120, 0], // Blue Harbor Shrimp
  [O[10], P[4][0], 100, 0], // American Dairy Heavy Cream
  [O[10], P[4][1], 100, 0], // American Dairy Shredded Mozzarella
  [O[10], P[4][2],  80, 0], // American Dairy Unsalted Butter
  [O[10], P[5][0], 150, 0], // Heartland Ribeye
  [O[10], P[3][0], 100, 0], // Verde Valley Romaine
  [O[10], P[6][0],  80, 0], // Pacific Coast Sourdough
  [O[10], P[6][2],  80, 0], // Pacific Coast Ciabatta Roll
  [O[10], P[0][2],  60, 0], // Kraft Heinz Ranch
  [O[10], P[0][5],  60, 0], // Kraft Heinz Philadelphia Cream Cheese
  [O[10], P[10][0], 50, 0], // Mesa Verde Marinara
  // ─── Opp 12: Holy Smokes BBQ — Pilsen Launch [planning] ────────────────────
  [O[11], P[5][5],  60, 0], // Heartland Beef Brisket Packer Trim
  [O[11], P[5][3],  60, 0], // Heartland Baby Back Ribs
  [O[11], P[5][4],  50, 0], // Heartland Pork Shoulder
  [O[11], P[1][7],  40, 0], // Summit Ridge Beef Short Rib
  [O[11], P[1][4],  15, 0], // Summit Ridge Chicken Wings
  [O[11], P[12][6], 30, 0], // Rocky Mountain Meats Smoked Sausage
  [O[11], P[0][6],  25, 0], // Kraft Heinz BBQ Sauce
  // ─── Opp 13: Elmhurst Rehab — Low-Sodium Trial [planning] ──────────────────
  [O[12], P[4][0],  60, 0], // American Dairy Heavy Cream
  [O[12], P[4][1],  50, 0], // American Dairy Shredded Mozzarella
  [O[12], P[4][2],  50, 0], // American Dairy Unsalted Butter
  [O[12], P[4][6],  40, 0], // American Dairy Greek Yogurt
  [O[12], P[4][3],  30, 0], // American Dairy Sour Cream
  [O[12], P[1][6],  50, 0], // Summit Ridge Ground Turkey
  [O[12], P[1][5],  40, 0], // Summit Ridge Turkey Breast
  // ─── Opp 14: Taste of Elegance — Premium Supply [planning] ─────────────────
  [O[13], P[2][0], 100, 0], // Blue Harbor Salmon
  [O[13], P[2][1],  80, 0], // Blue Harbor Shrimp
  [O[13], P[2][3],  40, 0], // Blue Harbor Sea Scallop
  [O[13], P[2][7],  40, 0], // Blue Harbor Lobster Tail
  [O[13], P[5][6], 100, 0], // Heartland Filet Mignon
  [O[13], P[5][0],  80, 0], // Heartland Ribeye
  [O[13], P[5][7],  60, 0], // Heartland Rack of Lamb
  [O[13], P[4][0],  60, 0], // American Dairy Heavy Cream
  [O[13], P[11][7], 40, 0], // Olympia Burrata Fresh
  [O[13], P[11][4], 40, 0], // Olympia Brie Wheel
  [O[13], P[17][0], 40, 0], // Colonial Pastry NY Cheesecake
  // ─── Opp 15: Antler & Oak — USDA Prime Upsell [planning] ────────────────────
  [O[14], P[5][0], 120, 0], // Heartland Ribeye
  [O[14], P[5][1], 100, 0], // Heartland NY Strip
  [O[14], P[5][6],  80, 0], // Heartland Filet Mignon
  [O[14], P[1][3],  80, 0], // Summit Ridge Beef Strip Loin
  [O[14], P[1][7],  40, 0], // Summit Ridge Beef Short Rib
  [O[14], P[2][0],  30, 0], // Blue Harbor Salmon
  // ─── Opp 16: Northshore District — RFP [planning] ───────────────────────────
  [O[15], P[1][0], 800, 0], // Summit Ridge Chicken Breast
  [O[15], P[1][2], 600, 0], // Summit Ridge Ground Beef
  [O[15], P[1][6], 400, 0], // Summit Ridge Ground Turkey
  [O[15], P[9][0], 500, 0], // Golden Fields Penne
  [O[15], P[9][3], 400, 0], // Golden Fields Jasmine Rice
  [O[15], P[9][1], 400, 0], // Golden Fields Elbow Macaroni
  [O[15], P[9][7], 300, 0], // Golden Fields All-Purpose Flour
  [O[15], P[3][0], 300, 0], // Verde Valley Romaine
  [O[15], P[3][5], 200, 0], // Verde Valley Broccoli Crown
  [O[15], P[3][1], 200, 0], // Verde Valley Russet Potatoes
  [O[15], P[3][2], 200, 0], // Verde Valley Yellow Onions
  [O[15], P[7][7], 200, 0], // Alpine Chicken Nuggets IQF
  [O[15], P[7][0], 200, 0], // Alpine Mac & Cheese Cup
  [O[15], P[7][8], 200, 0], // Alpine Shoestring Fries
  [O[15], P[6][5], 300, 0], // Pacific Coast Dinner Roll
  [O[15], P[13][8],300, 0], // Sunrise Bakery Hamburger Bun
  [O[15], P[0][0], 100, 0], // Kraft Heinz Ketchup
  [O[15], P[0][2], 100, 0], // Kraft Heinz Ranch
  [O[15], P[4][1], 100, 0], // American Dairy Shredded Mozzarella
  // ─── Opp 17: Rush Medical Center — Qualification [planning] ─────────────────
  [O[16], P[1][0],1200, 0], // Summit Ridge Chicken Breast
  [O[16], P[1][6], 800, 0], // Summit Ridge Ground Turkey
  [O[16], P[1][5], 600, 0], // Summit Ridge Turkey Breast
  [O[16], P[1][2], 600, 0], // Summit Ridge Ground Beef
  [O[16], P[2][4], 400, 0], // Blue Harbor Tilapia Fillet
  [O[16], P[9][0], 600, 0], // Golden Fields Penne
  [O[16], P[9][3], 600, 0], // Golden Fields Jasmine Rice
  [O[16], P[9][4], 400, 0], // Golden Fields Basmati Rice
  [O[16], P[9][7], 300, 0], // Golden Fields All-Purpose Flour
  [O[16], P[18][1],200, 0], // Great Lakes Green Beans Fresh
  [O[16], P[18][3],200, 0], // Great Lakes Butternut Squash Cubed
  [O[16], P[3][0], 300, 0], // Verde Valley Romaine
  [O[16], P[3][5], 300, 0], // Verde Valley Broccoli Crown
  [O[16], P[4][0], 200, 0], // American Dairy Heavy Cream
  [O[16], P[4][1], 200, 0], // American Dairy Shredded Mozzarella
  [O[16], P[4][3], 200, 0], // American Dairy Sour Cream
  [O[16], P[4][6], 200, 0], // American Dairy Greek Yogurt
  [O[16], P[7][7], 200, 0], // Alpine Chicken Nuggets IQF
  [O[16], P[7][0], 200, 0], // Alpine Mac & Cheese Cup
  [O[16], P[6][5], 300, 0], // Pacific Coast Dinner Roll
  [O[16], P[13][8],200, 0], // Sunrise Bakery Hamburger Bun
  [O[16], P[0][0], 200, 0], // Kraft Heinz Ketchup
  [O[16], P[0][2], 200, 0], // Kraft Heinz Ranch
  [O[16], P[10][0],200, 0], // Mesa Verde Marinara
];
oppProducts.forEach(r => insertOP.run(...r));
console.log(`✓ ${oppProducts.length} opportunity-product links (cases sold data)`);

// ── Activities (programmatic — ~5–15 per manufacturer) ───────────────────────
const insertAct = db.prepare(`
  INSERT INTO activities (account_id, contact_id, type, subject, description, outcome, activity_date, duration_minutes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
const insertAP = db.prepare(`
  INSERT INTO activity_products (activity_id, product_id) VALUES (?, ?)
`);

// Activity templates: [type, subject_tpl, outcome_tpl, duration]
const tpls = [
  ['visit','Product tasting at {acct}','Strong interest in {p1} and {p2}. Follow-up scheduled.',90],
  ['call','Follow-up call — {acct}','{p1} pricing confirmed. Will place order next week.',20],
  ['visit','Sales call — {acct}','Presented {p1} and {p2}. Chef asked for samples.',60],
  ['email','Sent product sheet — {acct}','{p1} catalog and pricing sent. Awaiting response.',0],
  ['visit','Account check-in — {acct}','Reviewed current usage. Good opportunity to expand {p1} volume.',45],
  ['call','Outreach — {acct}','Introduced {p1} line. Scheduled a tasting.',15],
  ['demo','Chef demo — {acct}','Cooked {p1} and {p2} live. Very positive reaction.',120],
  ['visit','Quarterly review — {acct}','Reviewed YTD usage. {p1} up 15% vs prior year.',90],
];

// Months spread across 2026-01 through 2026-03 for realistic data
const dates2026 = ['2026-01-08','2026-01-14','2026-01-22','2026-01-29',
                   '2026-02-05','2026-02-12','2026-02-19','2026-02-26',
                   '2026-03-04','2026-03-08','2026-03-12','2026-03-18','2026-03-25'];

// How many activities per manufacturer tier
const actsByTier = { KH: 15, '1': 12, '2': 8, '3': 5 };
// Which accounts to visit for each manufacturer (cycle through)
const acctPool = [A[0],A[1],A[2],A[6],A[7],A[8],A[12],A[13],A[16],A[17],A[3],A[4],A[9],A[10]];
const contactPool = [C[0],C[2],C[4],C[9],C[10],C[12],C[16],C[17],C[21],C[23],C[5],C[6],C[13],C[14]];

let totalActs = 0;
for (let mi = 0; mi < M.length; mi++) {
  const mfr = mfrData[mi];
  const tier = mfr[1];
  const numActs = actsByTier[tier] || 5;
  const prods = P[mi]; // products for this manufacturer

  for (let ai = 0; ai < numActs; ai++) {
    const acctIdx = ai % acctPool.length;
    const tpl = tpls[ai % tpls.length];
    const date = dates2026[ai % dates2026.length];
    const p0 = prods[ai % prods.length];
    const p1 = prods[(ai + 2) % prods.length];
    const acctId = acctPool[acctIdx];
    const contId = contactPool[acctIdx];

    const actId = insertAct.run(
      acctId, contId, tpl[0],
      tpl[1].replace('{acct}', mfr[0]),
      `Presented ${mfr[0]} products to account. Focused on key items from their line.`,
      tpl[2].replace('{p1}', productsByMfr[mi][ai % prods.length][0]).replace('{p2}', productsByMfr[mi][(ai + 2) % prods.length][0]),
      date, tpl[3]
    ).lastInsertRowid;

    // Link 2 products per activity
    insertAP.run(actId, p0);
    if (p0 !== p1) insertAP.run(actId, p1);
    totalActs++;
  }
}
console.log(`✓ ${totalActs} activities with product links`);

// ── Campaigns (1–3 per manufacturer) ─────────────────────────────────────────
const insertCamp = db.prepare(`
  INSERT INTO campaigns (name, type, subject, description, status, sent_date, manufacturer_id)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);
const insertRecip = db.prepare(`
  INSERT INTO campaign_recipients (campaign_id, account_id, contact_id, status, sent_at) VALUES (?, ?, ?, ?, ?)
`);

const campTemplates = [
  (mfr) => [`${mfr} — Spring 2026 Intro`, 'email', `Introducing ${mfr} to Your Menu`, `Spring intro campaign for ${mfr} product line. Targeted active restaurant and hotel accounts.`, 'sent', '2026-01-28'],
  (mfr) => [`${mfr} — Featured Products`, 'flyer', `Featured Items: ${mfr}`, `Flyer highlighting top 3 SKUs from ${mfr}. Distributed to purchasing contacts.`, 'sent', '2026-02-18'],
  (mfr) => [`${mfr} — Q2 Promotion`, 'email', `Q2 Pricing & Promos — ${mfr}`, `Q2 promotional pricing on ${mfr} top sellers. Draft — pending final pricing approval.`, 'draft', null],
];

// Target account lists per campaign type
const restaurantAccts = [A[0],A[1],A[2],A[3],A[6]];
const hotelCateringAccts = [A[7],A[8],A[9],A[16],A[17]];
const allAccts = [...restaurantAccts, ...hotelCateringAccts, A[12], A[13]];
const restaurantContacts = [C[0],C[2],C[4],C[5],C[9]];
const hotelContacts = [C[10],C[12],C[13],C[21],C[23]];
const allContacts = [...restaurantContacts, ...hotelContacts, C[16], C[17]];

let totalCamps = 0;
for (let mi = 0; mi < M.length; mi++) {
  const mfrName = mfrData[mi][0];
  const tier = mfrData[mi][1];
  // KH gets 3, Tier 1 gets 2, Tier 2/3 gets 1
  const numCamps = tier === 'KH' ? 3 : tier === '1' ? 2 : 1;

  for (let ci = 0; ci < numCamps; ci++) {
    const [name, type, subject, desc, status, sentDate] = campTemplates[ci % campTemplates.length](mfrName);
    const campId = insertCamp.run(name, type, subject, desc, status, sentDate, M[mi]).lastInsertRowid;

    if (status === 'sent') {
      // Add recipients
      const targAccts = ci % 2 === 0 ? allAccts : restaurantAccts;
      const targConts = ci % 2 === 0 ? allContacts : restaurantContacts;
      targAccts.forEach((aId, idx) => {
        const recipStatus = Math.random() > 0.4 ? 'opened' : 'sent';
        insertRecip.run(campId, aId, targConts[idx] || null, recipStatus, '2026-02-15T09:00:00Z');
      });
    }
    totalCamps++;
  }
}
console.log(`✓ ${totalCamps} campaigns`);

// ── Trade Shows (3) ───────────────────────────────────────────────────────────
const insertTS = db.prepare(`
  INSERT INTO trade_shows (name, distributor_id, location, show_date, description, notes)
  VALUES (?, ?, ?, ?, ?, ?)
`);
const insertTSA = db.prepare(`INSERT INTO trade_show_attendees (trade_show_id, account_id, contact_id) VALUES (?, ?, ?)`);
const insertTSP = db.prepare(`INSERT INTO trade_show_products (trade_show_id, product_id, manufacturer_id) VALUES (?, ?, ?)`);

const [TS0, TS1, TS2] = [
  ['Sysco Chicago Spring Showcase 2026', D[0], 'Rosemont Convention Center, Rosemont IL', '2026-03-18',
   'Annual spring showcase. 35 operators attended. Full multi-line presentation.', 'Strong interest across Kraft Heinz, Summit Ridge, and Blue Harbor lines.'],
  ['US Foods Midwest Food Show', D[1], "Chicago Marriott O'Hare, Chicago IL", '2026-02-06',
   'Healthcare and school-focused operators. Golden Fields and Frontier Natural Foods highlighted.', '22 operators attended. Great Plains interest in natural and grain lines.'],
  ['Performance Food Group Suburban Showcase', D[3], 'Drury Lane, Oakbrook Terrace IL', '2026-04-15',
   'Regional show with PFG operators. Premium proteins, specialty dairy, and desserts featured.', 'Scheduled — 40 operators invited. Heartland, Olympia, and Colonial Pastry to demo.'],
].map(r => insertTS.run(...r).lastInsertRowid);

// Sysco show attendees + products (featuring KH, Summit Ridge, Blue Harbor, Verde Valley, American Dairy)
[[A[0],C[0]],[A[1],C[2]],[A[2],C[4]],[A[3],C[5]],[A[6],C[9]],[A[7],C[11]],[A[8],C[12]]].forEach(([a,c]) => insertTSA.run(TS0, a, c));
[[P[0][0],M[0]],[P[0][6],M[0]],[P[1][0],M[1]],[P[1][4],M[1]],[P[2][0],M[2]],[P[2][1],M[2]],[P[3][0],M[3]],[P[4][2],M[4]]].forEach(([p,m]) => insertTSP.run(TS0, p, m));

// US Foods show attendees + products (featuring KH, Golden Fields, Frontier, Clearwater)
[[A[12],C[16]],[A[13],C[17]],[A[14],C[19]],[A[10],C[14]],[A[15],C[20]]].forEach(([a,c]) => insertTSA.run(TS1, a, c));
[[P[0][0],M[0]],[P[9][0],M[9]],[P[9][3],M[9]],[P[19][0],M[19]],[P[8][1],M[8]]].forEach(([p,m]) => insertTSP.run(TS1, p, m));

// PFG show (featuring Heartland, Olympia, Colonial Pastry, Pacific Coast)
[[A[7],C[10]],[A[16],C[21]],[A[17],C[23]],[A[9],C[13]]].forEach(([a,c]) => insertTSA.run(TS2, a, c));
[[P[5][0],M[5]],[P[5][6],M[5]],[P[11][0],M[11]],[P[11][3],M[11]],[P[17][0],M[17]],[P[6][1],M[6]]].forEach(([p,m]) => insertTSP.run(TS2, p, m));

console.log('✓ 3 trade shows with attendees and products');

// ── Goals ─────────────────────────────────────────────────────────────────────
const insertGoal = db.prepare(`
  INSERT INTO goals (manufacturer_id, goal_type, period, target_value, notes) VALUES (?, ?, ?, ?, ?)
`);

// Overall goals (no manufacturer)
insertGoal.run(null, 'sales_calls', '2026', 500, 'Total sales call target across all manufacturers');
insertGoal.run(null, 'emails_sent', '2026', 120, 'Email campaigns + individual email activities');
insertGoal.run(null, 'trade_shows', '2026', 8,   'Distributor-hosted trade show participation');
insertGoal.run(null, 'new_accounts', '2026', 12,  'New active accounts onboarded');
insertGoal.run(null, 'revenue', '2026', 2500000,  'Total closed revenue target');

// Per-manufacturer sales call goals
const tierGoals = { KH: 60, '1': 40, '2': 25, '3': 15 };
for (let mi = 0; mi < M.length; mi++) {
  const tier = mfrData[mi][1];
  insertGoal.run(M[mi], 'sales_calls', '2026', tierGoals[tier], `${mfrData[mi][0]} sales call target for 2026`);
}

const totalGoals = 5 + M.length;
console.log(`✓ ${totalGoals} goals (5 overall + 1 per manufacturer)`);

// ── Summary ───────────────────────────────────────────────────────────────────
const s = db.prepare(`
  SELECT (SELECT COUNT(*) FROM manufacturers) as mfrs,
    (SELECT COUNT(*) FROM products) as prods,
    (SELECT COUNT(*) FROM accounts) as accts,
    (SELECT COUNT(*) FROM contacts) as conts,
    (SELECT COUNT(*) FROM opportunities) as opps,
    (SELECT COUNT(*) FROM activities) as acts,
    (SELECT COUNT(*) FROM campaigns) as camps,
    (SELECT COUNT(*) FROM trade_shows) as ts,
    (SELECT COUNT(*) FROM goals) as goals,
    (SELECT COALESCE(SUM(op.quantity),0) FROM opportunity_products op JOIN opportunities o ON o.id = op.opportunity_id WHERE o.stage='won') as total_cases,
    (SELECT COALESCE(SUM(annual_cases),0) FROM opportunities WHERE stage='won') as won_cases
`).get();

console.log(`\n✅ Seed complete!`);
console.log(`   Manufacturers:  ${s.mfrs} (1 KH + 7 Tier1 + 7 Tier2 + 6 Tier3)`);
console.log(`   Products:       ${s.prods} (10 per manufacturer)`);
console.log(`   Accounts:       ${s.accts}`);
console.log(`   Contacts:       ${s.conts}`);
console.log(`   Opportunities:  ${s.opps}`);
console.log(`   Activities:     ${s.acts}`);
console.log(`   Campaigns:      ${s.camps}`);
console.log(`   Trade Shows:    ${s.ts}`);
console.log(`   Goals:          ${s.goals}`);
console.log(`   Cases Sold:     ${Number(s.total_cases).toLocaleString()}`);
console.log(`   Won Cases/yr:   ${Number(s.won_cases).toLocaleString()}`);

// ── Users (1 manager + 10 reps) ───────────────────────────────────────────────
const insertUser = db.prepare(`
  INSERT INTO users (name, role, email, title) VALUES (?, ?, ?, ?)
`);
// [name, role, email, title]
const userData = [
  ['Bob Henderson',    'manager', 'bob.henderson@jackscrm.com',    'General Manager'],
  ['Mattie Johnson',   'rep',     'mattie.johnson@jackscrm.com',   'Sales Representative'],
  ['Carlos Rivera',    'rep',     'carlos.rivera@jackscrm.com',    'Sales Representative'],
  ['Priya Patel',      'rep',     'priya.patel@jackscrm.com',      'Sales Representative'],
  ['Jake Thompson',    'rep',     'jake.thompson@jackscrm.com',    'Sales Representative'],
  ['Sarah O\'Brien',   'rep',     'sarah.obrien@jackscrm.com',     'Sales Representative'],
  ['Marcus Williams',  'rep',     'marcus.williams@jackscrm.com',  'Sales Representative'],
  ['Ashley Chen',      'rep',     'ashley.chen@jackscrm.com',      'Sales Representative'],
  ['Derek Foster',     'rep',     'derek.foster@jackscrm.com',     'Sales Representative'],
  ['Tanya Nguyen',     'rep',     'tanya.nguyen@jackscrm.com',     'Sales Representative'],
  ['Ryan Kowalski',    'rep',     'ryan.kowalski@jackscrm.com',    'Sales Representative'],
];
const U = userData.map(([name, role, email, title]) => {
  insertUser.run(name, role, email, title);
  return db.prepare('SELECT last_insert_rowid() as id').get().id;
});
const reps = U.slice(1); // exclude Bob (index 0)
console.log(`✓ ${U.length} users (1 manager + 10 reps)`);

// ── Sales Targets (reps × manufacturers × 4 quarters) ─────────────────────────
// Targets vary by tier: KH gets the most, Tier 3 gets the fewest
// [calls, campaigns] per quarter for each tier
const tierTargets = {
  KH:  [[4,1],[4,1],[4,1],[3,1]],   // Q1-Q4
  '1': [[3,1],[3,0],[3,1],[3,0]],
  '2': [[2,1],[2,0],[2,0],[2,0]],
  '3': [[1,0],[1,0],[1,0],[1,0]],
};
const insertTarget = db.prepare(`
  INSERT INTO sales_targets (user_id, manufacturer_id, year, quarter, sales_calls, campaigns)
  VALUES (?, ?, 2026, ?, ?, ?)
`);
let targetCount = 0;
for (const userId of reps) {
  for (let mi = 0; mi < M.length; mi++) {
    const tier = mfrData[mi][1];
    const qs = tierTargets[tier];
    for (let q = 1; q <= 4; q++) {
      const [calls, camps] = qs[q - 1];
      insertTarget.run(userId, M[mi], q, calls, camps);
      targetCount++;
    }
  }
}
console.log(`✓ ${targetCount} sales targets (10 reps × 21 manufacturers × 4 quarters)`);

// ── 2025 Sales Targets (same structure as 2026) ────────────────────────────
const insertTarget2025 = db.prepare(`
  INSERT INTO sales_targets (user_id, manufacturer_id, year, quarter, sales_calls, campaigns)
  VALUES (?, ?, 2025, ?, ?, ?)
`);
let targetCount2025 = 0;
for (const userId of reps) {
  for (let mi = 0; mi < M.length; mi++) {
    const tier = mfrData[mi][1];
    const qs = tierTargets[tier];
    for (let q = 1; q <= 4; q++) {
      const [calls, camps] = qs[q - 1];
      insertTarget2025.run(userId, M[mi], q, calls, camps);
      targetCount2025++;
    }
  }
}
console.log(`✓ ${targetCount2025} 2025 sales targets`);

// ── 2025 Actuals: activities spread across all 4 quarters ─────────────────
const quarterDates2025 = [
  ['2025-01-08','2025-01-22','2025-02-05','2025-02-19','2025-03-04','2025-03-18'], // Q1
  ['2025-04-02','2025-04-16','2025-05-07','2025-05-21','2025-06-04','2025-06-18'], // Q2
  ['2025-07-09','2025-07-23','2025-08-06','2025-08-20','2025-09-03','2025-09-17'], // Q3
  ['2025-10-01','2025-10-15','2025-11-05','2025-11-19','2025-12-03','2025-12-17'], // Q4
];
// 2026 Q2-Q4 planned activities
const quarterDates2026rest = [
  ['2026-04-02','2026-04-16','2026-05-07','2026-05-21','2026-06-04'], // Q2
  ['2026-07-09','2026-07-23','2026-08-06','2026-08-20','2026-09-03'], // Q3
  ['2026-10-01','2026-10-15','2026-11-05','2026-11-19','2026-12-03'], // Q4
];

// Activity count per tier per quarter
const actsByTierQ = { KH: 4, '1': 3, '2': 2, '3': 1 };

let extraActs = 0;
// 2025: all 4 quarters
for (let qi = 0; qi < 4; qi++) {
  const qDates = quarterDates2025[qi];
  for (let mi = 0; mi < M.length; mi++) {
    const tier = mfrData[mi][1];
    const numActs = actsByTierQ[tier];
    const prods = P[mi];
    for (let ai = 0; ai < numActs; ai++) {
      const acctIdx = (ai + qi * 3) % acctPool.length;
      const tpl = tpls[(ai + qi) % tpls.length];
      const date = qDates[ai % qDates.length];
      const p0 = prods[ai % prods.length];
      const p1 = prods[(ai + 2) % prods.length];
      const actId = insertAct.run(
        acctPool[acctIdx], contactPool[acctIdx], tpl[0],
        tpl[1].replace('{acct}', mfrData[mi][0]),
        `2025 Q${qi + 1} — ${mfrData[mi][0]} account visit.`,
        tpl[2].replace('{p1}', productsByMfr[mi][ai % prods.length][0]).replace('{p2}', productsByMfr[mi][(ai + 2) % prods.length][0]),
        date, tpl[3]
      ).lastInsertRowid;
      insertAP.run(actId, p0);
      if (p0 !== p1) insertAP.run(actId, p1);
      extraActs++;
    }
  }
}
// 2026 Q2-Q4: planned activities (lighter cadence)
for (let qi = 0; qi < 3; qi++) {
  const qDates = quarterDates2026rest[qi];
  for (let mi = 0; mi < M.length; mi++) {
    const tier = mfrData[mi][1];
    const numActs = Math.max(1, Math.floor(actsByTierQ[tier] / 2));
    const prods = P[mi];
    for (let ai = 0; ai < numActs; ai++) {
      const acctIdx = (ai + qi * 2 + 5) % acctPool.length;
      const tpl = tpls[(ai + qi + 2) % tpls.length];
      const date = qDates[ai % qDates.length];
      const p0 = prods[ai % prods.length];
      const p1 = prods[(ai + 3) % prods.length];
      const actId = insertAct.run(
        acctPool[acctIdx], contactPool[acctIdx], tpl[0],
        tpl[1].replace('{acct}', mfrData[mi][0]),
        `2026 Q${qi + 2} — ${mfrData[mi][0]} account visit.`,
        tpl[2].replace('{p1}', productsByMfr[mi][ai % prods.length][0]).replace('{p2}', productsByMfr[mi][(ai + 3) % prods.length][0]),
        date, tpl[3]
      ).lastInsertRowid;
      insertAP.run(actId, p0);
      if (p0 !== p1) insertAP.run(actId, p1);
      extraActs++;
    }
  }
}
console.log(`✓ ${extraActs} additional activities (2025 full year + 2026 Q2–Q4)`);

// ── 2025 Campaigns (spread across all 4 quarters) ─────────────────────────
const camp2025Tpls = [
  (mfr) => [`${mfr} — Q1 2025 New Year Intro`,  'email', `New Year Lineup — ${mfr}`,   `Q1 2025 intro campaign for ${mfr}.`,  'sent', '2025-01-28'],
  (mfr) => [`${mfr} — Q2 2025 Summer Promo`,    'email', `Summer Features — ${mfr}`,   `Summer 2025 promo for ${mfr}.`,       'sent', '2025-05-14'],
  (mfr) => [`${mfr} — Q3 2025 Fall Preview`,    'flyer', `Fall Preview — ${mfr}`,       `Fall 2025 flyer for ${mfr}.`,         'sent', '2025-08-20'],
  (mfr) => [`${mfr} — Q4 2025 Holiday Drive`,   'email', `Holiday Favorites — ${mfr}`, `Holiday 2025 campaign for ${mfr}.`,   'sent', '2025-11-05'],
];
let extraCamps = 0;
for (let mi = 0; mi < M.length; mi++) {
  const tier = mfrData[mi][1];
  const mfrName = mfrData[mi][0];
  const numCamps = tier === 'KH' ? 4 : tier === '1' ? 3 : tier === '2' ? 2 : 1;
  for (let ci = 0; ci < numCamps; ci++) {
    const [name, type, subject, desc, status, sentDate] = camp2025Tpls[ci](mfrName);
    const campId = insertCamp.run(name, type, subject, desc, status, sentDate, M[mi]).lastInsertRowid;
    restaurantAccts.forEach((aId, idx) => {
      insertRecip.run(campId, aId, restaurantContacts[idx] || null, 'opened', `${sentDate}T09:00:00Z`);
    });
    extraCamps++;
  }
}
console.log(`✓ ${extraCamps} additional 2025 campaigns`);

// ── 2025 Trade Shows ───────────────────────────────────────────────────────
const [TS3, TS4] = [
  ['Sysco Chicago Spring Showcase 2025', D[0], 'Rosemont Convention Center, Rosemont IL', '2025-03-12',
   'Spring 2025 showcase. Multi-line presentation across all tier 1 manufacturers.', 'Strong interest in KH and protein lines. 32 operators attended.'],
  ['US Foods Midwest Food Show 2025', D[1], "Chicago Marriott O'Hare, Chicago IL", '2025-09-17',
   'Fall 2025 healthcare and school-focused operators.', 'Golden Fields and Frontier Natural Foods highlighted. 20 operators attended.'],
].map(r => insertTS.run(...r).lastInsertRowid);
[[A[0],C[0]],[A[1],C[2]],[A[2],C[4]],[A[7],C[11]],[A[8],C[12]],[A[16],C[21]]].forEach(([a,c]) => insertTSA.run(TS3, a, c));
[[P[0][0],M[0]],[P[0][6],M[0]],[P[1][0],M[1]],[P[2][0],M[2]],[P[4][2],M[4]],[P[3][0],M[3]]].forEach(([p,m]) => insertTSP.run(TS3, p, m));
[[A[12],C[16]],[A[13],C[17]],[A[14],C[19]],[A[10],C[14]],[A[15],C[20]]].forEach(([a,c]) => insertTSA.run(TS4, a, c));
[[P[0][0],M[0]],[P[9][0],M[9]],[P[9][3],M[9]],[P[19][0],M[19]],[P[8][1],M[8]]].forEach(([p,m]) => insertTSP.run(TS4, p, m));
console.log('✓ 2 additional 2025 trade shows');

// ── 2025 Closed Opportunities (cases sold spread by quarter) ──────────────
const O2025 = [
  // Q1 2025
  [A[0], C[0],  'Golden Fork — 2025 Annual Agreement',       'won', 780,  '2025-01-20', 'Annual contract renewal 2025.'],
  [A[16],C[21], 'Chicago Corp Catering — 2025 Q1',           'won', 2950, '2025-01-10', 'Largest deal Q1 2025.'],
  [A[12],C[16], 'Lake Shore CC Spring Semester 2025',         'won', 400,  '2025-02-15', 'Spring semester 2025.'],
  // Q2 2025
  [A[7], C[10], 'Riverside Hotel — 2025 Spring Renewal',     'won', 1880, '2025-04-30', '2025 hotel spring agreement.'],
  [A[9], C[13], 'Schaumburg Conf Ctr — Q2 2025',             'won', 520,  '2025-05-20', 'Conference center Q2 2025.'],
  // Q3 2025
  [A[8], C[12], 'Grant Park Inn — Summer 2025',              'won', 1200, '2025-07-15', 'Summer 2025 F&B agreement.'],
  [A[4], C[6],  'Holy Smokes BBQ — Summer Proteins 2025',    'won', 240,  '2025-08-01', 'Summer protein supply 2025.'],
  // Q4 2025
  [A[13],C[17], 'Sunrise Senior — Q4 2025 Expansion',        'won', 720,  '2025-10-01', 'Q4 2025 senior care expansion.'],
  [A[17],C[23], 'Taste of Elegance — Holiday Events 2025',   'won', 580,  '2025-11-15', 'Holiday catering supply 2025.'],
].map(r => insertOpp.run(...r).lastInsertRowid);
[
  // Q1 — Golden Fork 2025
  [O2025[0], P[1][0], 380, 89.99],  [O2025[0], P[2][0], 160, 118.00], [O2025[0], P[0][0],  90, 44.99],
  // Q1 — Chicago Corp Catering 2025
  [O2025[1], P[1][0], 700, 89.99],  [O2025[1], P[2][0], 260, 118.00], [O2025[1], P[4][1], 170, 88.00],
  [O2025[1], P[0][0], 130, 44.99],  [O2025[1], P[9][0], 160,  19.99], [O2025[1], P[0][5],  70, 78.00],
  // Q1 — Lake Shore CC 2025
  [O2025[2], P[1][0], 180, 89.99],  [O2025[2], P[9][0], 100,  19.99], [O2025[2], P[0][2],  25, 28.50],
  // Q2 — Riverside Hotel 2025
  [O2025[3], P[1][0], 350, 89.99],  [O2025[3], P[2][0], 190, 118.00], [O2025[3], P[4][2], 135, 98.00],
  [O2025[3], P[5][0],  95, 89.99],  [O2025[3], P[0][5],  50,  78.00],
  // Q2 — Schaumburg Conf 2025
  [O2025[4], P[6][0], 120, 48.00],  [O2025[4], P[9][0],  90,  19.99], [O2025[4], P[0][0],  40, 44.99],
  // Q3 — Grant Park Inn 2025
  [O2025[5], P[1][2], 240, 54.99],  [O2025[5], P[2][1], 170, 124.00], [O2025[5], P[4][1], 115, 88.00],
  [O2025[5], P[0][0],  55, 44.99],
  // Q3 — Holy Smokes 2025
  [O2025[6], P[1][4],  80, 98.00],  [O2025[6], P[10][4], 30,  24.00],
  // Q4 — Sunrise Senior 2025
  [O2025[7], P[1][0], 195, 89.99],  [O2025[7], P[9][0],  85,  19.99], [O2025[7], P[4][0],  55, 46.00],
  // Q4 — Taste of Elegance 2025
  [O2025[8], P[2][0], 140, 118.00], [O2025[8], P[5][3], 110, 228.00], [O2025[8], P[17][0], 60, 68.00],
].forEach(r => insertOP.run(...r));
console.log(`✓ ${O2025.length} additional 2025 closed opportunities (cases sold by quarter)`);

console.log('');

// ── Operator Call Targets & Clients (links each 2026 opportunity to its manufacturer clients) ──
// Each target = one planning call for an operator account, representing which manufacturers were pitched.
// Client 1 links back to the seeded opportunity (opportunity_id); clients 2–3 are additional context.
const insertOCT = db.prepare(`
  INSERT INTO operator_call_targets
    (user_id, manufacturer_id, year, quarter, operator_name, due_date, notes, created_by)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
const insertOCTC = db.prepare(`
  INSERT INTO operator_call_target_clients
    (target_id, account_id, client_name, client_order, opportunity_id)
  VALUES (?, ?, ?, ?, ?)
`);

// M index reference: 0=Kraft Heinz, 1=Summit Ridge, 2=Blue Harbor, 3=Verde Valley,
//   4=American Dairy, 5=Heartland, 6=Pacific Coast, 9=Golden Fields, 10=Mesa Verde,
//   11=Olympia, 14=Bayou Flavors, 17=Colonial Pastry, 19=Frontier Natural
// O index = position in the 2026 O[] array (O[0]..O[16])
// [repIdx, mfrIdx, year, qtr, operator_name, due_date, notes, [[clientName, order, oppIdx|null], ...]]
const octData = [
  // ── Won ──────────────────────────────────────────────────────────────────────
  [0, 0, 2026, 1, 'The Golden Fork',           '2026-01-15', 'Annual renewal — full line agreement.',
   [['Kraft Heinz', 1, 0], ['Summit Ridge Proteins', 2, null], ['Blue Harbor Seafood Co.', 3, null]]],
  [1, 1, 2026, 1, 'Stadium Grill & Bar',        '2026-02-01', 'Full opening inventory order.',
   [['Summit Ridge Proteins', 1, 1], ['Kraft Heinz', 2, null], ['Mesa Verde Sauce Co.', 3, null]]],
  [2, 0, 2026, 1, 'Lake Shore Community College','2026-01-20', 'Spring semester contract renewal.',
   [['Kraft Heinz', 1, 2], ['Summit Ridge Proteins', 2, null], ['Golden Fields Grain Co.', 3, null]]],
  [3, 0, 2026, 1, 'Chicago Corporate Catering',  '2026-01-10', 'Full-line Q1 agreement — all categories.',
   [['Kraft Heinz', 1, 3], ['Summit Ridge Proteins', 2, null], ['Blue Harbor Seafood Co.', 3, null]]],
  // ── Lost ─────────────────────────────────────────────────────────────────────
  [4, 0, 2026, 1, 'Noodle House Chicago',        '2026-02-15', 'Full line switch attempt — lost to GFS on price.',
   [['Kraft Heinz', 1, 4], ['Golden Fields Grain Co.', 2, null], ['Mesa Verde Sauce Co.', 3, null]]],
  [5, 4, 2026, 1, 'Schaumburg Conference Ctr',   '2026-02-28', 'Breakfast/lunch program bid — lost to US Foods.',
   [['American Dairy Collective', 1, 5], ['Pacific Coast Provisions', 2, null], ['Summit Ridge Proteins', 3, null]]],
  // ── In Process ───────────────────────────────────────────────────────────────
  [0, 0, 2026, 1, 'Riverside Hotel & Suites',    '2026-03-31', '2026 renewal — dairy pricing in discussion.',
   [['Kraft Heinz', 1, 6], ['Blue Harbor Seafood Co.', 2, null], ['Heartland Meat Co.', 3, null]]],
  [1, 4, 2026, 2, 'Sunrise Senior Living',        '2026-04-15', 'Expanding to Elmhurst location.',
   [['American Dairy Collective', 1, 7], ['Verde Valley Produce', 2, null], ['Frontier Natural Foods', 3, null]]],
  [2, 5, 2026, 2, 'Café Lumière',                 '2026-04-30', 'Protein conversion — competing vs Sysco.',
   [['Heartland Meat Co.', 1, 8], ['Blue Harbor Seafood Co.', 2, null], ['Olympia Specialty Dairy', 3, null]]],
  [3, 9, 2026, 2, 'Lincoln Elementary School',    '2026-04-30', 'Formal proposal submitted — board approval pending.',
   [['Golden Fields Grain Co.', 1, 9], ['Summit Ridge Proteins', 2, null], ['Mesa Verde Sauce Co.', 3, null]]],
  [4, 0, 2026, 2, 'The Grant Park Inn',            '2026-05-15', 'RFP response submitted.',
   [['Kraft Heinz', 1, 10], ['Heartland Meat Co.', 2, null], ['Blue Harbor Seafood Co.', 3, null]]],
  // ── Planning ─────────────────────────────────────────────────────────────────
  [5, 5, 2026, 2, 'Holy Smokes BBQ',              '2026-06-15', 'Q3 Pilsen location opening — BBQ protein focus.',
   [['Heartland Meat Co.', 1, 11], ['Summit Ridge Proteins', 2, null], ['Bayou Flavors Inc.', 3, null]]],
  [6, 4, 2026, 2, 'Elmhurst Rehabilitation',      '2026-06-30', '90-day low-sodium product trial.',
   [['American Dairy Collective', 1, 12], ['Frontier Natural Foods', 2, null], ['Verde Valley Produce', 3, null]]],
  [7, 5, 2026, 3, 'Taste of Elegance Events',     '2026-07-31', 'Premium proteins and desserts for summer events.',
   [['Heartland Meat Co.', 1, 13], ['Blue Harbor Seafood Co.', 2, null], ['Colonial Pastry Co.', 3, null]]],
  [8, 5, 2026, 3, 'Antler & Oak Steakhouse',      '2026-07-31', 'USDA Prime upsell — Brett confirmed interest.',
   [['Heartland Meat Co.', 1, 14], ['Kraft Heinz', 2, null], ['American Dairy Collective', 3, null]]],
  [9, 9, 2026, 3, 'Northshore Unified District',  '2026-08-31', '6-school district RFP — largest school opportunity.',
   [['Golden Fields Grain Co.', 1, 15], ['Summit Ridge Proteins', 2, null], ['Verde Valley Produce', 3, null]]],
  [0,19, 2026, 4, 'Rush Medical Center',           '2026-12-31', 'Initial qualification — long sales cycle expected.',
   [['Frontier Natural Foods', 1, 16], ['American Dairy Collective', 2, null], ['Verde Valley Produce', 3, null]]],
];

let octCount = 0;
for (const [ri, mi, yr, qtr, opName, due, notes, clients] of octData) {
  const tid = insertOCT.run(reps[ri], M[mi], yr, qtr, opName, due, notes, U[0]).lastInsertRowid;
  for (const [cname, corder, oi] of clients) {
    insertOCTC.run(tid, null, cname, corder, oi !== null ? O[oi] : null);
  }
  octCount++;
}
console.log(`✓ ${octCount} operator call targets with manufacturer client links`);

// ── Q1 2026 bulk initiatives — all 10 reps ────────────────────────────────────
// 3 new Q1 opportunities that some targets will link to (pipeline flow demo)
const O17 = insertOpp.run(A[6], null,  'Lakeshore Grill — Heartland Protein Switch', 'won',       195, '2026-02-28', 'Switched from Sysco proteins to full Heartland Meat line.').lastInsertRowid;
const O18 = insertOpp.run(A[4], null,  'Holy Smokes BBQ — KH Sauce Program',         'won',        88, '2026-01-31', 'KH condiment and sauce program across all locations.').lastInsertRowid;
const O19 = insertOpp.run(A[1], null,  'Antler & Oak — Heartland Beef Upgrade',      'in_process', 390, '2026-03-25', 'Upgrading to Heartland USDA Prime beef program.').lastInsertRowid;
// Products for O17/O18/O19
[
  [O17, P[5][0],  50, 0], // Heartland Ribeye Steak
  [O17, P[5][1],  45, 0], // Heartland NY Strip
  [O17, P[5][5],  40, 0], // Heartland Beef Brisket
  [O17, P[5][2],  30, 0], // Heartland Pork Belly
  [O17, P[5][4],  30, 0], // Heartland Pork Shoulder
  [O18, P[0][6],  30, 0], // Kraft Heinz BBQ Sauce Hickory
  [O18, P[0][0],  20, 0], // Kraft Heinz Ketchup
  [O18, P[0][1],  10, 0], // Kraft Heinz Heinz 57 Steak Sauce
  [O18, P[0][7],  20, 0], // Kraft Heinz Yellow Mustard
  [O18, P[0][2],   8, 0], // Kraft Heinz Ranch
  [O19, P[5][0], 120, 0], // Heartland Ribeye
  [O19, P[5][1], 100, 0], // Heartland NY Strip
  [O19, P[5][6],  80, 0], // Heartland Filet Mignon
  [O19, P[5][2],  30, 0], // Heartland Pork Belly
  [O19, P[1][7],  60, 0], // Summit Ridge Beef Short Rib
].forEach(r => insertOP.run(...r));

// [repIdx, mfrIdx, year, qtr, operator_name, due_date, notes, [[clientName, clientOrder, oppId|null], ...]]
// oppId here is an ACTUAL rowid (not an O[] index) — use null or O17/O18/O19
const octQ1New = [
  // ── Mattie (reps[0]) ── 3 additional Q1 targets ──────────────────────────────
  [0, 4, 2026, 1, 'Antler & Oak Steakhouse',     '2026-03-15', 'American Dairy — premium cheese & butter program.',
   [['American Dairy Collective', 1, null], ['Olympia Specialty Dairy', 2, null], ['Blue Harbor Seafood Co.', 3, null]]],
  [0, 1, 2026, 1, 'Holy Smokes BBQ',              '2026-03-20', 'Summit Ridge proteins — BBQ-cut focus.',
   [['Summit Ridge Proteins', 1, null], ['Heartland Meat Co.', 2, null], ['Bayou Flavors Inc.', 3, null]]],
  [0, 5, 2026, 1, 'Stadium Grill & Bar',           '2026-03-28', 'Heartland Meat — game-day menu refresh.',
   [['Heartland Meat Co.', 1, null], ['Summit Ridge Proteins', 2, null], ['Kraft Heinz', 3, null]]],

  // ── Carlos (reps[1]) ── 3 additional Q1 targets ──────────────────────────────
  [1, 0, 2026, 1, 'Antler & Oak Steakhouse',     '2026-03-10', 'KH condiments — signature sauce program.',
   [['Kraft Heinz', 1, null], ['Mesa Verde Sauce Co.', 2, null], ['Heartland Meat Co.', 3, null]]],
  [1, 4, 2026, 1, 'Riverside Hotel & Suites',    '2026-03-20', 'American Dairy — hotel breakfast program.',
   [['American Dairy Collective', 1, null], ['Golden Fields Grain Co.', 2, null], ['Pacific Coast Provisions', 3, null]]],
  [1, 5, 2026, 1, 'Holy Smokes BBQ',              '2026-03-28', 'Heartland Meat — BBQ protein line.',
   [['Heartland Meat Co.', 1, null], ['Summit Ridge Proteins', 2, null], ['Bayou Flavors Inc.', 3, null]]],

  // ── Priya (reps[2]) ── 3 additional Q1 targets ───────────────────────────────
  [2, 4, 2026, 1, 'Lincoln Elementary School',   '2026-03-15', 'American Dairy — school lunch dairy program.',
   [['American Dairy Collective', 1, null], ['Golden Fields Grain Co.', 2, null], ['Verde Valley Produce', 3, null]]],
  [2, 2, 2026, 1, 'Sunrise Senior Living',        '2026-03-20', 'Blue Harbor — senior nutrition seafood program.',
   [['Blue Harbor Seafood Co.', 1, null], ['Pacific Coast Provisions', 2, null], ['Verde Valley Produce', 3, null]]],
  [2, 3, 2026, 1, 'Northshore Unified District',  '2026-03-28', 'Verde Valley — farm-to-school produce program.',
   [['Verde Valley Produce', 1, null], ['Golden Fields Grain Co.', 2, null], ['Summit Ridge Proteins', 3, null]]],

  // ── Jake (reps[3]) ── 3 additional Q1 targets ────────────────────────────────
  [3, 1, 2026, 1, 'Taste of Elegance Events',    '2026-03-15', 'Summit Ridge — premium proteins for catering events.',
   [['Summit Ridge Proteins', 1, null], ['Blue Harbor Seafood Co.', 2, null], ['Heartland Meat Co.', 3, null]]],
  [3, 4, 2026, 1, 'Rush Medical Center',          '2026-03-20', 'American Dairy — clinical nutrition program.',
   [['American Dairy Collective', 1, null], ['Verde Valley Produce', 2, null], ['Frontier Natural Foods', 3, null]]],
  [3, 2, 2026, 1, 'The Lakeshore Grill',          '2026-03-28', 'Blue Harbor — signature seafood menu.',
   [['Blue Harbor Seafood Co.', 1, null], ['Pacific Coast Provisions', 2, null], ['Summit Ridge Proteins', 3, null]]],

  // ── Sarah (reps[4]) ── 3 additional Q1 targets ───────────────────────────────
  [4, 1, 2026, 1, 'Antler & Oak Steakhouse',     '2026-03-10', 'Summit Ridge — USDA cut upgrade pitch.',
   [['Summit Ridge Proteins', 1, null], ['Heartland Meat Co.', 2, null], ['Kraft Heinz', 3, null]]],
  [4, 4, 2026, 1, 'Sunrise Senior Living',        '2026-03-20', 'American Dairy — senior nutrition expansion.',
   [['American Dairy Collective', 1, null], ['Verde Valley Produce', 2, null], ['Pacific Coast Provisions', 3, null]]],
  [4, 3, 2026, 1, 'Elmhurst Rehabilitation',      '2026-03-25', 'Verde Valley — clinical dietary compliance.',
   [['Verde Valley Produce', 1, null], ['American Dairy Collective', 2, null], ['Frontier Natural Foods', 3, null]]],

  // ── Marcus (reps[5]) ── 3 additional Q1 targets ──────────────────────────────
  [5, 0, 2026, 1, 'The Grant Park Inn',           '2026-03-10', 'KH condiment and breakfast set.',
   [['Kraft Heinz', 1, null], ['Summit Ridge Proteins', 2, null], ['American Dairy Collective', 3, null]]],
  [5, 2, 2026, 1, 'Riverside Hotel & Suites',    '2026-03-20', 'Blue Harbor — hotel seafood feature menu.',
   [['Blue Harbor Seafood Co.', 1, null], ['Pacific Coast Provisions', 2, null], ['Heartland Meat Co.', 3, null]]],
  [5, 9, 2026, 1, 'Northshore Unified District',  '2026-03-28', 'Golden Fields whole grain — district nutrition.',
   [['Golden Fields Grain Co.', 1, null], ['Verde Valley Produce', 2, null], ['American Dairy Collective', 3, null]]],

  // ── Ashley (reps[6]) ── 5 Q1 targets (first for this rep) ────────────────────
  [6, 4, 2026, 1, 'The Golden Fork',              '2026-01-30', 'American Dairy — seasonal dessert & dairy program.',
   [['American Dairy Collective', 1, null], ['Olympia Specialty Dairy', 2, null], ['Verde Valley Produce', 3, null]]],
  [6, 0, 2026, 1, 'Holy Smokes BBQ',              '2026-02-15', 'KH condiment and sauce program — all locations.',
   [['Kraft Heinz', 1, O18], ['Mesa Verde Sauce Co.', 2, null], ['Pacific Coast Provisions', 3, null]]],
  [6, 5, 2026, 1, 'Stadium Grill & Bar',           '2026-02-28', 'Heartland Meat — game-day protein menu.',
   [['Heartland Meat Co.', 1, null], ['Summit Ridge Proteins', 2, null], ['Bayou Flavors Inc.', 3, null]]],
  [6, 1, 2026, 1, 'Chicago Corporate Catering',   '2026-03-15', 'Summit Ridge — premium catering proteins.',
   [['Summit Ridge Proteins', 1, null], ['Blue Harbor Seafood Co.', 2, null], ['Heartland Meat Co.', 3, null]]],
  [6, 2, 2026, 1, 'Café Lumière',                  '2026-03-28', 'Blue Harbor — bistro seafood intro.',
   [['Blue Harbor Seafood Co.', 1, null], ['Pacific Coast Provisions', 2, null], ['Summit Ridge Proteins', 3, null]]],

  // ── Derek (reps[7]) ── 5 Q1 targets (first for this rep) ────────────────────
  [7, 0, 2026, 1, 'Antler & Oak Steakhouse',     '2026-01-25', 'KH sauce line — signature condiment program.',
   [['Kraft Heinz', 1, null], ['Mesa Verde Sauce Co.', 2, null], ['Heartland Meat Co.', 3, null]]],
  [7, 5, 2026, 1, 'The Lakeshore Grill',          '2026-02-10', 'Heartland Meat — full protein switch from Sysco.',
   [['Heartland Meat Co.', 1, O17], ['Blue Harbor Seafood Co.', 2, null], ['Verde Valley Produce', 3, null]]],
  [7, 4, 2026, 1, 'Schaumburg Conference Ctr',    '2026-02-25', 'American Dairy — breakfast program reintroduction.',
   [['American Dairy Collective', 1, null], ['Golden Fields Grain Co.', 2, null], ['Pacific Coast Provisions', 3, null]]],
  [7, 1, 2026, 1, 'Riverside Hotel & Suites',    '2026-03-15', 'Summit Ridge — hotel restaurant protein menu.',
   [['Summit Ridge Proteins', 1, null], ['Blue Harbor Seafood Co.', 2, null], ['Heartland Meat Co.', 3, null]]],
  [7, 5, 2026, 1, 'Antler & Oak Steakhouse',     '2026-03-25', 'Heartland USDA Prime beef upgrade — in discussion.',
   [['Heartland Meat Co.', 1, O19], ['Summit Ridge Proteins', 2, null], ['Kraft Heinz', 3, null]]],

  // ── Tanya (reps[8]) ── 5 Q1 targets (first for this rep) ────────────────────
  [8, 4, 2026, 1, 'Sunrise Senior Living',        '2026-01-20', 'American Dairy — senior care nutrition expansion.',
   [['American Dairy Collective', 1, null], ['Verde Valley Produce', 2, null], ['Frontier Natural Foods', 3, null]]],
  [8, 2, 2026, 1, 'Rush Medical Center',          '2026-02-10', 'Blue Harbor — hospital cafeteria seafood program.',
   [['Blue Harbor Seafood Co.', 1, null], ['Pacific Coast Provisions', 2, null], ['American Dairy Collective', 3, null]]],
  [8, 0, 2026, 1, 'Noodle House Chicago',         '2026-02-25', 'KH Asian sauce portfolio — reattempt.',
   [['Kraft Heinz', 1, null], ['Mesa Verde Sauce Co.', 2, null], ['Pacific Coast Provisions', 3, null]]],
  [8, 3, 2026, 1, 'Elmhurst Rehabilitation',      '2026-03-15', 'Verde Valley — clinical dietary produce program.',
   [['Verde Valley Produce', 1, null], ['American Dairy Collective', 2, null], ['Golden Fields Grain Co.', 3, null]]],
  [8, 5, 2026, 1, 'Taste of Elegance Events',    '2026-03-28', 'Heartland Meat — premium event catering proteins.',
   [['Heartland Meat Co.', 1, null], ['Blue Harbor Seafood Co.', 2, null], ['Colonial Pastry Co.', 3, null]]],

  // ── Ryan (reps[9]) ── 5 Q1 targets (first for this rep) ─────────────────────
  [9, 1, 2026, 1, 'The Grant Park Inn',           '2026-01-30', 'Summit Ridge — hotel restaurant protein conversion.',
   [['Summit Ridge Proteins', 1, null], ['Heartland Meat Co.', 2, null], ['Blue Harbor Seafood Co.', 3, null]]],
  [9, 4, 2026, 1, 'Lincoln Elementary School',   '2026-02-15', 'American Dairy — school breakfast dairy program.',
   [['American Dairy Collective', 1, null], ['Golden Fields Grain Co.', 2, null], ['Verde Valley Produce', 3, null]]],
  [9, 0, 2026, 1, 'Lake Shore Community College', '2026-02-28', 'KH condiment and snack program — college foodservice.',
   [['Kraft Heinz', 1, null], ['Summit Ridge Proteins', 2, null], ['Mesa Verde Sauce Co.', 3, null]]],
  [9, 2, 2026, 1, 'Café Lumière',                  '2026-03-15', 'Blue Harbor — bistro seafood feature.',
   [['Blue Harbor Seafood Co.', 1, null], ['Summit Ridge Proteins', 2, null], ['Pacific Coast Provisions', 3, null]]],
  [9, 5, 2026, 1, 'Holy Smokes BBQ',              '2026-03-28', 'Heartland Meat — classic BBQ protein line.',
   [['Heartland Meat Co.', 1, null], ['Summit Ridge Proteins', 2, null], ['Kraft Heinz', 3, null]]],
];

let octQ1NewCount = 0;
for (const [ri, mi, yr, qtr, opName, due, notes, clients] of octQ1New) {
  const tid = insertOCT.run(reps[ri], M[mi], yr, qtr, opName, due, notes, U[0]).lastInsertRowid;
  for (const [cname, corder, oppId] of clients) {
    insertOCTC.run(tid, null, cname, corder, oppId ?? null);
  }
  octQ1NewCount++;
}
console.log(`✓ ${octQ1NewCount} additional Q1 2026 initiatives (38 targets across all 10 reps, 3 new pipeline opps: O17-O19)`);

// ── Sales Logs (per-rep call activity — used for rep rankings) ────────────────
// repIdx → [callsFullYear, salesFullYear] spread across 2026 dates
// reps order: Mattie(0) Carlos(1) Priya(2) Jake(3) Sarah(4) Marcus(5) Ashley(6) Derek(7) Tanya(8) Ryan(9)
const repCallData = [
  [reps[3], 30, 8],   // Jake Thompson  → #1 calls / #1 sales
  [reps[4], 28, 7],   // Sarah O'Brien  → #2
  [reps[2], 25, 6],   // Priya Patel    → #3
  [reps[0], 22, 5],   // Mattie Johnson → #4
  [reps[5], 20, 4],   // Marcus Williams→ #5
  [reps[7], 19, 3],   // Derek Foster   → #6
  [reps[1], 18, 3],   // Carlos Rivera  → #7
  [reps[6], 15, 2],   // Ashley Chen    → #8
  [reps[9], 14, 2],   // Ryan Kowalski  → #9
  [reps[8], 12, 1],   // Tanya Nguyen   → #10
];
const operators2 = [
  'The Golden Fork','Holy Smokes BBQ','Stadium Grill & Bar','Rush Medical Center',
  'Café Lumière','Noodle House Chicago','Riverside Hotel & Suites','Antler & Oak Steakhouse',
  'Lake Shore Community College','Lincoln Elementary School',
];
const insertSL = db.prepare(`
  INSERT INTO sales_logs (user_id, type, stage, outcome, operator_name, manufacturer_id, activity_date, notes)
  VALUES (?, 'operator_call', 'complete', ?, ?, ?, ?, '')
`);
const jan1 = new Date('2026-01-05');
for (const [userId, callCount, saleCount] of repCallData) {
  for (let i = 0; i < callCount; i++) {
    const d = new Date(jan1);
    d.setDate(d.getDate() + Math.floor(i * (340 / callCount)));
    insertSL.run(userId, 'no_sale', operators2[i % operators2.length], M[i % M.length], d.toISOString().slice(0, 10));
  }
  for (let i = 0; i < saleCount; i++) {
    const d = new Date(jan1);
    d.setDate(d.getDate() + Math.floor(i * (300 / Math.max(saleCount, 1)) + 10));
    insertSL.run(userId, 'sale', operators2[i % operators2.length], M[i % M.length], d.toISOString().slice(0, 10));
  }
}
const slTotal = db.prepare('SELECT COUNT(*) as n FROM sales_logs').get().n;
console.log(`✓ ${slTotal} sales_log entries seeded (per-rep activity for rep rankings)`);
