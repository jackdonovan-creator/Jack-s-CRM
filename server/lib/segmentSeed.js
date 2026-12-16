/**
 * Demo operators with cuisines, so segment initiatives have enough doors to target
 * (about 300 Chicago-area operators across pizza, Mexican, coffee and more), plus two
 * finished-ish Q4 initiatives so reps' Initiatives pages aren't empty.
 *
 * Runs only on the demo database: when no account has a cuisine yet (a real import
 * brings its own) and the demo year's accounts are present. Safe to call every boot.
 */
const seg = require('./segmentInitiatives');

function rng(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  return {
    next,
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    pick: arr => arr[Math.floor(next() * arr.length)],
    sample: (arr, n) => [...arr].sort(() => next() - 0.5).slice(0, n),
  };
}

const PLACES = ['Halsted', 'Belmont', 'Kedzie', 'Damen', 'Irving Park', 'Logan Square', 'Avondale', 'Bucktown', 'Wicker Park', 'Ravenswood',
  'Lincoln Square', 'Andersonville', 'Rogers Park', 'Pilsen', 'Bridgeport', 'Hyde Park', 'Ukrainian Village', 'West Loop', 'River North',
  'Old Town', 'Lakeview', 'Edgewater', 'Albany Park', 'Portage Park', 'Jefferson Park', 'Beverly', 'Chinatown', 'Little Italy', 'Humboldt Park',
  'Uptown', 'Streeterville', 'South Loop', 'Printers Row', 'Wrigleyville', 'Roscoe Village', 'North Center', 'Garfield Park', 'Bronzeville'];
const CITIES = [['Chicago', 0.72], ['Evanston', 0.06], ['Oak Park', 0.06], ['Skokie', 0.05], ['Naperville', 0.06], ['Schaumburg', 0.05]];
const STREETS = ['N Clark St', 'W Belmont Ave', 'N Milwaukee Ave', 'W Division St', 'N Lincoln Ave', 'S Halsted St', 'W Armitage Ave', 'N Broadway', 'W Irving Park Rd', 'N Damen Ave'];

// [segment key, cuisine label, how many, name patterns, dishes]
const PLAN = [
  ['pizza', 'Pizza', 62, ['{p} Pizza Co.', '{p} Slice House', 'Pizzeria {p}', '{p} Deep Dish', '{p} Tavern Pizza', '{p} Brick Oven'],
    ['deep dish sausage pizza', 'tavern-style thin crust', 'pepperoni pizza', 'garlic knots', 'buffalo wings with ranch', 'caesar salad with parmesan',
     'mushroom and pepper pizza', 'calzone', 'meatball sub', 'cheese bread', 'chopped salad']],
  ['mexican', 'Mexican', 56, ['Taqueria {p}', '{p} Cocina', '{p} Cantina', 'El {p} Taco Bar', '{p} Burrito Co.'],
    ['al pastor tacos', 'carne asada burrito', 'chicken enchiladas with sour cream', 'guacamole and chips', 'shrimp tacos', 'quesadilla with cheddar',
     'carnitas plate', 'tamales', 'chile relleno', 'fish tacos (tilapia)', 'elote']],
  ['coffee', 'Coffee shop', 54, ['{p} Coffee', '{p} Espresso Bar', 'Café {p}', '{p} Roasters', '{p} Bakery & Coffee'],
    ['latte and cappuccino', 'butter croissant', 'bagel with cream cheese', 'breakfast sandwich on english muffin with bacon', 'blueberry muffin',
     'avocado toast on sourdough', 'greek yogurt parfait', 'scones', 'turkey and swiss on ciabatta']],
  ['burgers', 'Bar & grill', 50, ['{p} Tap', '{p} Tavern', 'The {p} Pub', '{p} Burger Bar', '{p} Sports Bar'],
    ['smash burger on brioche', 'bacon cheddar burger', 'jumbo wings with blue cheese', 'nachos', 'mozzarella sticks', 'onion rings', 'shoestring fries',
     'pretzel bun brat', 'chicken tenders with ranch', 'patty melt']],
  ['italian', 'Italian', 28, ['Trattoria {p}', '{p} Osteria', '{p} Pasta House', 'Ristorante {p}'],
    ['cheese ravioli', 'beef lasagna', 'fettuccine alfredo with heavy cream', 'veal parmesan', 'risotto with mushrooms', 'focaccia', 'tiramisu', 'chicken parmesan']],
  ['asian', 'Asian', 30, ['{p} Noodle Bar', '{p} Wok', '{p} Ramen', '{p} Sushi', '{p} Dumpling House'],
    ['shrimp lo mein', 'chicken thigh fried rice', 'pork belly bao', 'pork dumplings', 'beef and broccoli', 'salmon sushi roll', 'pad thai', 'tonkotsu ramen']],
  ['bbq', 'BBQ', 14, ['{p} Smokehouse', '{p} BBQ', '{p} Barbecue Co.'],
    ['brisket', 'baby back ribs', 'pulled pork shoulder', 'smoked wings', 'mac & cheese', 'burnt ends', 'cornbread']],
  ['breakfast', 'Breakfast & brunch', 22, ['{p} Diner', '{p} Pancake House', '{p} Brunch Co.', 'The {p} Griddle'],
    ['buttermilk pancakes', 'eggs benedict on english muffin', 'bacon and eggs', 'hash browns', 'french toast', 'omelet with cheddar', 'biscuits and gravy']],
];

function seedSegmentAccounts(db, { year = 2026 } = {}) {
  const hasCuisine = db.prepare("SELECT COUNT(*) AS n FROM accounts WHERE cuisine IS NOT NULL AND TRIM(cuisine) != ''").get().n;
  const isDemo = db.prepare("SELECT 1 FROM accounts WHERE name = 'The Golden Fork'").get();
  if (hasCuisine || !isDemo) return { seeded: 0 };

  const r = rng(2026);
  const dists = db.prepare('SELECT id FROM distributors').all().map(d => d.id);
  const used = new Set(db.prepare('SELECT LOWER(name) AS n FROM accounts').all().map(a => a.n));
  const ins = db.prepare(`INSERT INTO accounts (name, type, address, city, state, zip, phone, status, annual_revenue, employee_count,
      notes, distributor_id, cuisine, segment, unit_count, purchase_potential, menu_text, menu_updated_at)
    VALUES (?, 'restaurant', ?, ?, 'IL', ?, ?, 'prospect', ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`);
  const pickCity = () => { let x = r.next(); for (const [c, w] of CITIES) { if ((x -= w) <= 0) return c; } return 'Chicago'; };

  let n = 0;
  db.transaction(() => {
    for (const [, cuisine, count, patterns, dishes] of PLAN) {
      for (let i = 0; i < count; i++) {
        let name;
        for (let t = 0; t < 20; t++) {
          name = r.pick(patterns).replace('{p}', r.pick(PLACES));
          if (!used.has(name.toLowerCase())) break;
        }
        if (used.has(name.toLowerCase())) continue;
        used.add(name.toLowerCase());
        const units = r.next() < 0.8 ? 1 : r.int(2, 8);
        const revenue = Math.round((r.int(35, 300) * 10000) * Math.sqrt(units));
        const menu = r.sample(dishes, r.int(5, 8)).join(', ');
        ins.run(name, `${r.int(100, 4999)} ${r.pick(STREETS)}`, pickCity(), `606${String(r.int(1, 60)).padStart(2, '0')}`,
          `773-555-${String(r.int(1000, 9999))}`, revenue, r.int(8, 40) * units, dists.length ? r.pick(dists) : null,
          cuisine, units > 1 ? 'Chain' : 'Independent', units, Math.round(revenue * 0.12), menu, `${year}-${String(r.int(1, 11)).padStart(2, '0')}-15`);
        n++;
      }
    }
  })();

  seedExampleInitiatives(db, { year, r });
  return { seeded: n };
}

/** Two Q4 initiatives already split among the Chicago reps, part worked. */
function seedExampleInitiatives(db, { year, r }) {
  if (db.prepare('SELECT COUNT(*) AS n FROM initiatives').get().n) return;
  const cm = db.prepare("SELECT id FROM users WHERE role = 'client_manager' LIMIT 1").get();
  const mfr = name => db.prepare('SELECT id FROM manufacturers WHERE name = ?').get(name)?.id;
  const plans = [
    { segment: 'pizza', clients: ['Kraft Heinz', 'American Dairy Collective', 'Alpine Foods Corp'],
      notes: 'Ranch and parmesan on every table; mozzarella conversion; apps menu with mozzarella sticks.' },
    { segment: 'coffee', clients: ['Kraft Heinz', 'American Dairy Collective', 'Pacific Coast Provisions'],
      notes: 'Breakfast sandwich program: Philly cream cheese, Oscar Mayer bacon, croissants and english muffins.' },
  ];
  for (const p of plans) {
    const mids = p.clients.map(mfr).filter(Boolean);
    if (!mids.length) continue;
    const s = seg.segmentByKey(p.segment);
    const id = db.prepare(`INSERT INTO initiatives (year, quarter, segment, name, notes, per_division, created_by, created_at)
      VALUES (?, 4, ?, ?, ?, 50, ?, ?)`).run(year, s.key, `Q4 ${s.label}`, p.notes, cm?.id || null, `${year}-09-22 10:00:00`).lastInsertRowid;
    const insC = db.prepare('INSERT INTO initiative_clients (initiative_id, manufacturer_id) VALUES (?, ?)');
    const insP = db.prepare('INSERT OR IGNORE INTO initiative_products (initiative_id, product_id) VALUES (?, ?)');
    for (const m of mids) insC.run(id, m);
    for (const pid of seg.suggestProducts(db, s.key, mids)) insP.run(id, pid);
    seg.saveAccounts(db, id, seg.findOperators(db, id));
    for (const d of db.prepare('SELECT DISTINCT division_id FROM initiative_accounts WHERE initiative_id = ? AND division_id IS NOT NULL').all(id)) {
      seg.splitEvenly(db, id, d.division_id);
    }
    // Q4 is nearly over: some won, a few not a fit.
    const set = db.prepare('UPDATE initiative_accounts SET status = ? WHERE id = ?');
    for (const row of db.prepare('SELECT id FROM initiative_accounts WHERE initiative_id = ?').all(id)) {
      const x = r.next();
      if (x < 0.22) set.run('won', row.id);
      else if (x < 0.32) set.run('not_fit', row.id);
    }
  }
}

module.exports = { seedSegmentAccounts };
