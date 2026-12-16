/**
 * A full year (2026) of believable demo activity, from January 1 up to "today".
 *
 * Runs at the end of seed.js, after the base records (manufacturers, products,
 * distributors, the first 18 accounts, users and per-rep call targets) exist.
 * Everything that happened before today is resolved (deals won or lost, calls
 * logged, samples ordered and received, recaps sent); everything after today is
 * planned (open pipeline, upcoming appointments). Q4 is left a little behind
 * target so the scoreboards and Generate Leads have real gaps to close.
 *
 * The random numbers come from a fixed seed, so every restart (Render's free
 * tier wipes the database) produces the same data for the same "today".
 */

const { insertSalesLog } = require('./salesLogStore');
const { seedSampleRoom } = require('./samplesSeed');
const { normalizeWalkthrough, consolidatedEmail, SHIP_TO } = require('./samples');
const { gatherRecapData, weekStartOf, addDays, formatShortDate } = require('./manufacturerRecap');

const YEAR = 2026;
const Q_START = { 1: '01-01', 2: '04-01', 3: '07-01', 4: '10-01' };
const Q_END = { 1: '03-31', 2: '06-30', 3: '09-30', 4: '12-31' };
const HOLIDAYS = new Set(['2026-01-01', '2026-01-19', '2026-02-16', '2026-05-25', '2026-07-03', '2026-09-07',
  '2026-11-26', '2026-11-27', '2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01']);

// ── Small helpers ───────────────────────────────────────────────────────────

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRandom(seed) {
  const r = mulberry32(seed);
  const rand = {
    next: r,
    int: (lo, hi) => lo + Math.floor(r() * (hi - lo + 1)),
    pick: (xs) => xs[Math.floor(r() * xs.length)],
    chance: (p) => r() < p,
    between: (lo, hi) => lo + r() * (hi - lo),
    weighted(items, weightOf) {
      const total = items.reduce((s, x) => s + weightOf(x), 0);
      let t = r() * total;
      for (const x of items) { t -= weightOf(x); if (t <= 0) return x; }
      return items[items.length - 1];
    },
    sample(xs, n) {
      const copy = xs.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy.slice(0, n);
    },
  };
  return rand;
}

const dayMs = 864e5;
const toDate = (s) => new Date(s + 'T12:00:00Z');
const iso = (d) => d.toISOString().slice(0, 10);
const plusDays = (s, n) => iso(new Date(toDate(s).getTime() + n * dayMs));
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / dayMs);
const weekday = (s) => toDate(s).getUTCDay();
const isWorkday = (s) => weekday(s) >= 1 && weekday(s) <= 5 && !HOLIDAYS.has(s);
const quarterOf = (s) => Math.floor((Number(s.slice(5, 7)) - 1) / 3) + 1;
const round5 = (n) => Math.max(5, Math.round(n / 5) * 5);

function chicagoToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date());
}

// Working days in [from, to].
function workdays(from, to) {
  const out = [];
  for (let d = from; d <= to; d = plusDays(d, 1)) if (isWorkday(d)) out.push(d);
  return out;
}

// ── Reference data written here ────────────────────────────────────────────

// More Chicago-area operators, so reps have territories and leads have range.
// [name, type, address, city, zip, phone, status, revenue, staff, notes, distributor, contacts[[first,last,title]], menu]
const MORE_ACCOUNTS = [
  ['Bricktown Pizza Co.', 'restaurant', '1418 N Milwaukee Ave', 'Chicago', '60622', '773-555-0711', 'customer', 610000, 34,
    'Three-unit deep-dish and tavern-style pizza group. Cheese and sausage are the big lines.', 'Sysco Chicago',
    [['Angela', 'DiMarco', 'Owner'], ['Rick', 'Polk', 'Kitchen Manager']],
    'Deep dish and tavern-style pizza (mozzarella, Italian sausage, pepperoni). Garlic bread, mozzarella sticks, wings with ranch or blue cheese, Caesar salad, cannoli.'],
  ['Maxwell Street Smokehouse', 'restaurant', '1320 S Union Ave', 'Chicago', '60607', '312-555-0722', 'customer', 540000, 26,
    'Counter-service BBQ. Brisket and ribs sell out most Saturdays.', 'Gordon Food Service',
    [['Leon', 'Harris', 'Pitmaster & Owner']],
    'Smoked brisket, baby back ribs, pulled pork shoulder, hot links. Sides: mac & cheese, coleslaw, cornbread, fries. Sauces: hickory BBQ, Carolina mustard.'],
  ['Taqueria del Barrio', 'restaurant', '1832 S Blue Island Ave', 'Chicago', '60608', '312-555-0733', 'prospect', 280000, 16,
    'Busy Pilsen taqueria. Buys mostly cash-and-carry today.', 'Gordon Food Service',
    [['Rosa', 'Mendez', 'Owner']],
    'Tacos (carne asada, al pastor, chicken), burritos, quesadillas with Chihuahua cheese, chips and salsa, guacamole from fresh avocado, horchata.'],
  ['Halsted Street Diner', 'restaurant', '3256 N Halsted St', 'Chicago', '60657', '773-555-0744', 'customer', 390000, 22,
    'Open 6am to 10pm. Breakfast is 60% of sales.', 'US Foods Midwest',
    [['George', 'Pappas', 'Owner'], ['Elena', 'Pappas', 'Manager']],
    'All-day breakfast: eggs, hash browns, bacon, pancakes, English muffins, omelets with cheddar or Swiss. Burgers on brioche, patty melt, chicken tenders, fries, onion rings.'],
  ['Wicker Park Social', 'restaurant', '1560 N Damen Ave', 'Chicago', '60622', '773-555-0755', 'prospect', 720000, 40,
    'Gastropub with a big weekend brunch. Chef rewrites the menu every season.', 'Sysco Chicago',
    [['Nate', 'Okonkwo', 'Executive Chef'], ['Jess', 'Lindqvist', 'General Manager']],
    'Pretzel bun burger with cheddar and bacon, fried chicken sandwich on brioche, steak frites (NY strip), mussels, crispy pork belly, beet salad with goat cheese, truffle fries.'],
  ['Lotus Garden Thai', 'restaurant', '4802 N Broadway', 'Chicago', '60640', '773-555-0766', 'prospect', 230000, 12,
    'Family-run Thai in Uptown. Price-sensitive but loyal once switched.', 'Gordon Food Service',
    [['Somchai', 'Rattana', 'Owner']],
    'Pad thai with shrimp or chicken, green curry, basil fried rice (jasmine rice), spring rolls, crab rangoon with cream cheese, mango sticky rice.'],
  ['Andersonville Brunch House', 'restaurant', '5225 N Clark St', 'Chicago', '60640', '773-555-0777', 'customer', 450000, 28,
    'Brunch-only, seven days. Lines out the door on weekends.', 'US Foods Midwest',
    [['Claire', 'Novak', 'Chef & Owner']],
    'Croissant French toast, eggs Benedict on English muffin, smoked salmon toast on sourdough, Greek yogurt parfait, avocado toast, bacon, breakfast potatoes.'],
  ['River North Oyster Bar', 'restaurant', '445 N Wells St', 'Chicago', '60654', '312-555-0788', 'prospect', 1150000, 48,
    'High-end seafood. Current seafood vendor has had sizing problems.', 'Sysco Chicago',
    [['Julien', 'Moreau', 'Executive Chef'], ['Tara', 'Whitcomb', 'Purchasing Manager']],
    'Raw bar, seared sea scallops, Atlantic salmon, swordfish steak, lobster tail, snow crab legs, shrimp cocktail, clam chowder, filet mignon surf and turf.'],
  ['The Wrigley Tap', 'restaurant', '3600 N Clark St', 'Chicago', '60613', '773-555-0799', 'customer', 830000, 45,
    'Sports bar by the ballpark. Volume swings hard with the baseball schedule.', 'Sysco Chicago',
    [['Mike', 'Sullivan', 'General Manager']],
    'Jumbo chicken wings (buffalo, BBQ), nachos with nacho cheese and tortilla chips, burgers, hot dogs, Italian beef, mozzarella sticks, onion rings, shoestring fries.'],
  ['Pilsen Cocina', 'restaurant', '1959 W 18th St', 'Chicago', '60608', '312-555-0811', 'lead', 340000, 20,
    'Upscale Mexican. Opening a second location in Logan Square next spring.', 'Performance Food Group',
    [['Diego', 'Fuentes', 'Chef & Owner']],
    'Short rib barbacoa, pork belly tacos, grilled mahi mahi tacos, mole chicken thighs, elote, queso fundido, churros.'],
  ['Ravenswood Bagel Co.', 'restaurant', '4600 N Ravenswood Ave', 'Chicago', '60640', '773-555-0822', 'customer', 260000, 15,
    'Bagels and sandwiches. Biggest cream cheese user in the territory for its size.', 'US Foods Midwest',
    [['Hannah', 'Weiss', 'Owner']],
    'Bagels with Philadelphia cream cheese, lox and smoked salmon, egg and cheese sandwiches with bacon, turkey club, tuna salad, coffee.'],
  ['The Kinzie Grand Hotel', 'hotel', '20 W Kinzie St', 'Chicago', '60654', '312-555-0833', 'prospect', 2600000, 240,
    'Luxury hotel, 310 rooms, rooftop bar and two ballrooms. F&B contract up in 2027.', 'Sysco Chicago',
    [['Victoria', 'Ashford', 'Director of Food & Beverage'], ['Samuel', 'Greene', 'Executive Chef']],
    'Banquets: filet mignon, rack of lamb, Atlantic salmon, croissant and pastry breakfast. Rooftop: sliders on brioche, shrimp, flatbreads. Room service club sandwich and Caesar.'],
  ['Oak Brook Executive Suites', 'hotel', '1909 Spring Rd', 'Oak Brook', '60523', '630-555-0844', 'customer', 1300000, 110,
    'Extended-stay business hotel. Hot breakfast every day, conference lunches Mon–Thu.', 'Performance Food Group',
    [['Paula', 'Kim', 'F&B Manager']],
    'Hot breakfast: scrambled eggs, bacon, hash brown patties, English muffins, Greek yogurt. Conference lunch: chicken alfredo, beef lasagna, garden salad, dinner rolls.'],
  ["O'Hare Gateway Hotel", 'hotel', '8535 W Higgins Rd', 'Chicago', '60631', '773-555-0855', 'prospect', 1750000, 160,
    'Airport hotel with a 24-hour grab-and-go and a large group business.', 'US Foods Midwest',
    [['Brian', 'Castellanos', 'Director of Operations']],
    'Grab-and-go wraps and salads, burgers, chicken tenders, pizza by the slice, breakfast sandwiches on English muffins, hash browns.'],
  ['Evanston Township Schools', 'school', '1600 Dodge Ave', 'Evanston', '60201', '847-555-0866', 'customer', 760000, 48,
    'Eight schools, central kitchen. Scratch-cooking push from the new nutrition director.', 'US Foods Midwest',
    [['Monica', 'Ellis', 'Director of Nutrition Services']],
    'Rotating lunch: chicken tenders, whole-grain pasta with marinara, cheese pizza, turkey sandwiches, brown rice bowls, fresh romaine salad bar, broccoli, cheese ravioli.'],
  ['Lakeview Prep Academy', 'school', '3830 N Lake Shore Dr', 'Chicago', '60613', '773-555-0877', 'prospect', 210000, 14,
    'Private K-12. Parents pushing for more fresh and local food.', 'Performance Food Group',
    [['Daniel', 'Reyes', 'Food Service Manager']],
    'Lunch: grilled chicken breast, turkey breast sandwiches, pasta bar, salad bar with mixed spring greens and cherry tomatoes, local sweet corn in season.'],
  ['Midway University Dining', 'school', '5900 S Cicero Ave', 'Chicago', '60638', '773-555-0888', 'lead', 1450000, 95,
    'University dining, 4,000 meal-plan students. Asked for plant-based and halal options.', 'Sysco Chicago',
    [['Aisha', 'Rahman', 'Director of Dining'], ['Tom', 'Brooks', 'Executive Chef']],
    'Dining hall: burger station, stir-fry with jasmine rice, pizza, pasta, grilled chicken, plant-based bowls, salad bar, breakfast with pancakes and hash browns.'],
  ['Lutheran Hills Hospital', 'healthcare', '1775 Dempster St', 'Park Ridge', '60068', '847-555-0899', 'prospect', 2900000, 380,
    '400-bed hospital. Patient menus plus a busy staff café.', 'US Foods Midwest',
    [['Karen', 'Lindgren', 'Director of Food & Nutrition'], ['Omar', 'Haddad', 'Retail Café Manager']],
    'Patient menu: low-sodium baked chicken breast, cod fillet, turkey breast, steamed broccoli, mashed potatoes, Greek yogurt. Café: grab-and-go sandwiches, soups, salads.'],
  ['Oak Park Senior Residences', 'healthcare', '1111 Lake St', 'Oak Park', '60301', '708-555-0911', 'customer', 520000, 44,
    'Independent and assisted living, 180 residents. Restaurant-style dining room.', 'Performance Food Group',
    [['Gloria', 'Mendoza', 'Dining Services Director']],
    'Dining room: pot roast, salmon fillet, chicken thighs, mashed potatoes, steamed vegetables, dinner rolls, soups, plated desserts on Sundays.'],
  ['Northbrook Memory Care', 'healthcare', '2400 Techny Rd', 'Northbrook', '60062', '847-555-0922', 'lead', 310000, 32,
    'Memory care, 90 residents. Needs soft and easy-to-eat textures.', 'US Foods Midwest',
    [['Patrick', "O'Neill", 'Dietary Manager']],
    'Soft diet: ground turkey, mashed potatoes, mac & cheese, cheese ravioli, Greek yogurt, soups, pudding.'],
  ['Lakefront Stadium Concessions', 'catering', '1410 S Museum Campus Dr', 'Chicago', '60605', '312-555-0933', 'customer', 3400000, 210,
    'Concessions for the lakefront stadium and two concert venues. Massive volume on event days.', 'Sysco Chicago',
    [['Rob', 'Delgado', 'VP of Concessions'], ['Lisa', 'Grant', 'Purchasing Manager']],
    'Hot dogs, Italian beef, burgers, chicken tenders, jumbo wings, nachos with nacho cheese, pretzel buns, fries, Heinz ketchup and yellow mustard at every stand.'],
  ['Windy City Corporate Dining', 'catering', '233 S Wacker Dr', 'Chicago', '60606', '312-555-0944', 'prospect', 1900000, 120,
    'Runs 11 corporate cafeterias in the Loop. Contract-feeding, very cost-focused.', 'Gordon Food Service',
    [['Sharon', 'Taylor', 'Regional Director'], ['Kevin', 'Malloy', 'Purchasing Lead']],
    'Cafeterias: grill (burgers, chicken breast), deli (turkey, ham, Swiss, provolone), salad bar, hot entrée (chicken alfredo, beef lasagna), pizza, soups.'],
];

// Menus for the original 18 seed accounts.
const MENUS = {
  'The Golden Fork': 'Handmade pasta (cheese ravioli, lasagna), chicken parmesan, veal chop Milanese, Atlantic salmon, Caesar with parmesan, tiramisu with mascarpone, focaccia.',
  'Antler & Oak Steakhouse': 'USDA Choice ribeye, NY strip, filet mignon, rack of lamb, bone-in short rib. Sides: creamed spinach, twice-baked potato, onion rings. Heinz 57 on request.',
  'Stadium Grill & Bar': 'Jumbo wings (buffalo, BBQ), burgers, chicken tenders, nachos with nacho cheese, mozzarella sticks, onion rings, shoestring fries, ranch and blue cheese.',
  'Café Lumière': 'Steak frites (NY strip), moules, duck confit, croque monsieur, quiche, croissant and baguette service, crème brûlée with heavy cream.',
  'Holy Smokes BBQ': 'Brisket, baby back ribs, pulled pork shoulder, smoked chicken wings, andouille, mac & cheese, cornbread, hickory BBQ sauce.',
  'Noodle House Chicago': 'Hand-pulled noodles, dumplings, fried rice (jasmine rice), shrimp lo mein, orange chicken thighs, crab rangoon.',
  'The Lakeshore Grill': 'Lake perch, Atlantic salmon, burgers on brioche, grilled chicken breast sandwich, mixed spring greens salad, fries, key lime pie.',
  'Riverside Hotel & Suites': 'Banquets: filet mignon, chicken breast, Atlantic salmon, dinner rolls, plated desserts. Breakfast buffet: eggs, bacon, croissants, Greek yogurt, hash browns.',
  'The Grant Park Inn': 'Restaurant: shrimp and grits, ribeye, salmon, burger on pretzel bun. Banquets: chicken breast, short rib, sourdough, cheesecake.',
  'Schaumburg Conf Ctr': 'Continental breakfast (croissants, English muffins, yogurt), boxed lunches (turkey, ham, Swiss), hot lunch buffet (chicken alfredo, beef lasagna, salad).',
  'Lincoln Elementary School': 'Chicken nuggets, cheese pizza, mac & cheese, turkey sandwich, romaine salad, broccoli, fresh fruit.',
  'Northshore Unified District': 'District cycle menu: chicken tenders, penne with marinara, cheese pizza, turkey breast sandwiches, brown rice, salad bar, broccoli and cauliflower.',
  'Lake Shore Community College': 'Grill (burgers, chicken breast), pasta station (penne, marinara, alfredo), breakfast (eggs, hash brown patties, bacon), grab-and-go salads.',
  'Sunrise Senior Living': 'Resident dining: baked chicken breast, cod fillet, pot roast, mashed potatoes, steamed vegetables, dinner rolls, soft desserts.',
  'Rush Medical Center': 'Patient trays (low-sodium chicken breast, turkey, tilapia, rice, steamed vegetables) and a staff café with grill, deli and salad bar.',
  'Elmhurst Rehabilitation': 'Low-sodium entrées: baked chicken, ground turkey meatloaf, cod, brown rice, green beans, Greek yogurt.',
  'Chicago Corporate Catering': 'Corporate lunches: chicken breast, beef short rib, salmon, roasted vegetables, dinner rolls and ciabatta, mixed greens, cookies. Breakfast trays with croissants.',
  'Taste of Elegance Events': 'Weddings and galas: filet mignon, lobster tail, sea scallops, rack of lamb, plated desserts, artisan bread service, cheese displays with brie and goat cheese.',
};

// Rep profiles: how hard they hit targets and how often a call turns into a sale.
const REP_PROFILE = {
  'Jake Thompson': [1.10, 0.33], "Sarah O'Brien": [1.06, 0.31], 'Priya Patel': [1.03, 0.30],
  'Jack Donovan': [1.01, 0.29], 'Mattie Johnson': [0.98, 0.27], 'Marcus Williams': [0.95, 0.25],
  'Derek Foster': [0.93, 0.24], 'Carlos Rivera': [0.90, 0.22], 'Ashley Chen': [0.88, 0.21],
  'Ryan Kowalski': [0.85, 0.20], 'Tanya Nguyen': [0.80, 0.18], 'Bob Henderson': [0.55, 0.30],
};

const DEAL_THEMES = {
  restaurant: ['Menu refresh', 'Spring menu', 'Patio season', 'Protein conversion', 'Fry & appetizer program', 'Condiment program', 'Fall menu', 'Brunch program'],
  hotel: ['Banquet program', 'Breakfast buffet', 'Holiday banquet season', 'In-room dining refresh', 'Conference lunch program'],
  school: ['Fall semester bid', 'Spring semester', 'Summer feeding program', 'Breakfast program'],
  healthcare: ['Patient menu cycle', 'Low-sodium line', 'Café retail refresh', 'Resident dining refresh'],
  catering: ['Wedding season', 'Corporate lunch program', 'Holiday party season', 'Event season supply'],
};
// Lines per type: [min, max] annual cases per SKU line.
const QTY_RANGE = { restaurant: [10, 50], hotel: [20, 100], school: [25, 120], healthcare: [20, 90], catering: [20, 120] };
// Specialty lines that don't belong in schools or patient food.
const NOT_FOR_INSTITUTIONS = new Set(['Northwoods Wild Game', 'Colonial Pastry Co.', 'Bayou Flavors Inc.', 'Coastal Breeze Foods']);
const LOSS_REASONS = ['price', 'price', 'price', 'distribution', 'quality', 'no_activity'];

const SALE_NOTES = [
  '{contact} approved {product}. First order goes in through {dist} next week.',
  'Cutting test went our way. {product} replaces their current item starting next delivery.',
  'Signed off on {product} at {cases} cases a week to start.',
  'Converted {product} from the distributor house brand. Chef liked the yield.',
  'Added {product} to the new menu. Order placed with {dist}.',
];
const NO_SALE_NOTES = [
  'Tasted {product}. Liked it but it runs about 8% over what they pay now. Revisit after the menu change.',
  '{contact} is happy with the current supplier for this. Left a sample of {product}.',
  'Not a fit for the menu right now. Will circle back in the spring.',
  'Price was the issue on {product}. Asked {dist} about a deviated price.',
  '{contact} was slammed; quick drop-in. Left spec sheets for {product}.',
  'Good conversation but they just signed a 12-month agreement on this category.',
];
const PENDING_NOTES = [
  'Cutting {product} against their current item next week.',
  'Sent spec sheet and pricing for {product}. Waiting on the GM.',
  'Chef wants a second tasting of {product} with the owner present.',
];
const DIST_NOTES = [
  'Reviewed {mfr} movement with {contact}. Asked for {product} to be stocked in the Chicago warehouse.',
  'Worked the {mfr} line with the DSR team. Two new operator leads came out of it.',
  'Presented {product} at the sales meeting. Category manager will add it to the next line review.',
  'Went over Q{q} deviations on {mfr} items with {contact}.',
];

const FIRST_NAMES = ['Alex', 'Jordan', 'Morgan', 'Casey', 'Taylor', 'Jamie', 'Riley', 'Drew', 'Sam', 'Avery', 'Chris', 'Dana', 'Lee', 'Robin', 'Pat'];
const LAST_NAMES = ['Novak', 'Garcia', 'Murphy', 'Kowal', 'Brennan', 'Santos', 'Lee', 'Fischer', 'Hughes', 'Ortiz', 'Walsh', 'Kaplan', 'Nguyen', 'Romero'];

function fill(tpl, vars) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : ''));
}

// ── The seeder ──────────────────────────────────────────────────────────────

function seedDemoYear(db, { asOf } = {}) {
  const today = asOf || process.env.DEMO_AS_OF || chicagoToday();
  // The year's history stops at today, but always covers at least January and never runs past December.
  const AS_OF = today < `${YEAR}-01-31` ? `${YEAR}-01-31` : today > `${YEAR}-12-31` ? `${YEAR}-12-31` : today;
  const rand = makeRandom(20260101);
  const planRand = makeRandom(20261215); // extra clients on planned calls
  const stamp = (d, hh = 17, mm = 0) => `${d} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`;

  // Share of a 2026 quarter that has already happened (0 to 1).
  const elapsedShareFor = (q) => {
    const from = `${YEAR}-${Q_START[q]}`;
    const to = `${YEAR}-${Q_END[q]}`;
    if (AS_OF >= to) return 1;
    if (AS_OF < from) return 0;
    return (daysBetween(from, AS_OF) + 1) / (daysBetween(from, to) + 1);
  };

  const run = db.transaction(() => {
    // ── Lookups ────────────────────────────────────────────────────────────
    const mfrs = db.prepare('SELECT * FROM manufacturers WHERE active = 1 ORDER BY id').all();
    const mfrByName = Object.fromEntries(mfrs.map(m => [m.name, m]));
    const kh = mfrs.find(m => m.tier === 'KH');
    const tier1 = mfrs.filter(m => m.tier === '1');
    const productsByMfr = {};
    for (const p of db.prepare('SELECT * FROM products WHERE active = 1 ORDER BY id').all()) {
      (productsByMfr[p.manufacturer_id] ||= []).push(p);
    }
    const distributors = db.prepare('SELECT * FROM distributors ORDER BY id').all();
    const distByName = Object.fromEntries(distributors.map(d => [d.name, d]));
    const users = db.prepare('SELECT * FROM users ORDER BY id').all();
    const manager = users.find(u => u.role === 'manager');
    const clientManager = users.find(u => u.role === 'client_manager');
    const officeManager = users.find(u => u.role === 'office_manager');
    const reps = users.filter(u => u.role === 'rep');
    const callers = [...reps, manager].filter(Boolean); // the manager has call targets too
    const division = db.prepare("SELECT id FROM divisions WHERE name = 'Chicago Division'").get();

    // ── 1. More accounts, contacts and menus ─────────────────────────────────
    const insAcct = db.prepare(`INSERT INTO accounts (name, type, address, city, state, zip, phone, email, status, annual_revenue,
      employee_count, notes, distributor_id, menu_text, menu_updated_at) VALUES (?, ?, ?, ?, 'IL', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insContact = db.prepare(`INSERT INTO contacts (account_id, first_name, last_name, title, phone, mobile, email, is_primary)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const [name, type, address, city, zip, phone, status, revenue, staff, notes, dist, contacts, menu] of MORE_ACCOUNTS) {
      const domain = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 18) + '.com';
      const id = insAcct.run(name, type, address, city, zip, phone, `info@${domain}`, status, revenue, staff, notes,
        distByName[dist]?.id || null, menu, plusDays(`${YEAR}-01-05`, rand.int(0, 300))).lastInsertRowid;
      contacts.forEach(([first, last, title], i) => {
        insContact.run(id, first, last, title, phone, i === 0 ? phone.replace(/-0(\d)/, '-1$1') : null,
          `${first.toLowerCase()}.${last.toLowerCase().replace(/[^a-z]/g, '')}@${domain}`, i === 0 ? 1 : 0);
      });
    }
    const setMenu = db.prepare('UPDATE accounts SET menu_text = ?, menu_updated_at = ? WHERE name = ? AND menu_text IS NULL');
    for (const [name, menu] of Object.entries(MENUS)) setMenu.run(menu, plusDays(`${YEAR}-02-01`, rand.int(0, 280)), name);

    const accounts = db.prepare('SELECT * FROM accounts ORDER BY id').all();
    const primaryContact = {};
    for (const c of db.prepare('SELECT * FROM contacts ORDER BY is_primary DESC, id').all()) {
      if (c.account_id && !primaryContact[c.account_id]) primaryContact[c.account_id] = c;
    }
    const contactName = (acct) => {
      const c = primaryContact[acct.id];
      return c ? c.first_name : 'the chef';
    };
    const distName = (acct) => distributors.find(d => d.id === acct.distributor_id)?.name || 'Sysco Chicago';
    const acctFits = (acct, m) => !(['school', 'healthcare'].includes(acct.type) && NOT_FOR_INSTITUTIONS.has(m.name));

    // Each caller works a territory of about ten accounts (accounts have no owner field, so this is seed-only).
    const territory = {};
    callers.forEach((u, i) => {
      const start = (i * 4) % accounts.length;
      const own = [];
      for (let k = 0; k < 10; k++) own.push(accounts[(start + k * 3) % accounts.length]);
      territory[u.id] = [...new Set(own)];
    });

    // ── 2. Deals: helpers ────────────────────────────────────────────────────
    const insOpp = db.prepare(`INSERT INTO opportunities (account_id, contact_id, title, stage, annual_cases, expected_close_date, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insLine = db.prepare(`INSERT INTO opportunity_products (opportunity_id, product_id, quantity, unit_price, stage, loss_reason)
      VALUES (?, ?, ?, ?, ?, ?)`);
    const insOppClient = db.prepare('INSERT INTO opportunity_clients (opportunity_id, client_name, sort_order) VALUES (?, ?, ?)');

    // Stage for a deal closing on `close`: decided if it's already past, open otherwise.
    function stageFor(close, winRate) {
      if (close < AS_OF) return rand.chance(winRate) ? 'won' : 'lost';
      const daysOut = daysBetween(AS_OF, close);
      if (daysOut <= 21) return rand.chance(0.8) ? 'in_process' : 'planning';
      return rand.chance(0.35) ? 'in_process' : 'planning';
    }

    function createDeal({ acct, title, close, stage, lines, notes, createdDaysBefore }) {
      const total = lines.reduce((s, l) => s + l.qty, 0);
      const created = plusDays(close, -(createdDaysBefore || rand.int(25, 110)));
      const updated = stage === 'won' || stage === 'lost' ? close : (AS_OF < close ? plusDays(AS_OF, -rand.int(0, 12)) : close);
      const contact = primaryContact[acct.id];
      const oppId = insOpp.run(acct.id, contact?.id || null, title, stage, total, close, notes || '',
        stamp(created, 10), stamp(updated, 15)).lastInsertRowid;
      const lossReason = stage === 'lost' ? rand.pick(LOSS_REASONS) : null;
      for (const l of lines) {
        insLine.run(oppId, l.product.id, l.qty, l.product.list_price || 0, stage, stage === 'lost' ? lossReason : null);
      }
      [...new Set(lines.map(l => l.mfr.name))].forEach((n, i) => insOppClient.run(oppId, n, i));
      return { id: oppId, stage, total, lossReason };
    }

    function linesFor(acct, mfrList, perMfr = [1, 2], scale = 1) {
      const [lo, hi] = QTY_RANGE[acct.type] || QTY_RANGE.restaurant;
      const lines = [];
      for (const m of mfrList) {
        const prods = rand.sample(productsByMfr[m.id] || [], rand.int(perMfr[0], perMfr[1]));
        for (const p of prods) lines.push({ mfr: m, product: p, qty: round5(rand.between(lo, hi) * scale) });
      }
      return lines;
    }

    const mfrWeight = (m) => (m.tier === 'KH' ? 5 : m.tier === '1' ? 3 : m.tier === '2' ? 1.4 : 0.7);
    function pickMfrs(acct, n) {
      const pool = mfrs.filter(m => acctFits(acct, m));
      const out = [];
      while (out.length < n) {
        const m = rand.weighted(pool.filter(x => !out.includes(x)), mfrWeight);
        out.push(m);
      }
      return out;
    }

    const LOST_NOTES = {
      price: 'Lost on price. Incumbent dropped their number at the last minute.',
      distribution: 'Lost on distribution. Their distributor would not stock it.',
      quality: 'Chef preferred the current product in the cutting.',
      no_activity: 'Went quiet after the tasting. No decision.',
    };

    // ── 3. General pipeline: deals closing through 2026 and into Q1 2027 ───────
    const dealsPerQuarter = { 1: 18, 2: 30, 3: 32, 4: 36 };
    let dealCount = 0;
    for (let q = 1; q <= 4; q++) {
      const from = `${YEAR}-${Q_START[q]}`;
      const to = `${YEAR}-${Q_END[q]}`;
      for (let i = 0; i < dealsPerQuarter[q]; i++) {
        const acct = rand.pick(accounts);
        const close = plusDays(from, rand.int(0, daysBetween(from, to)));
        const stage = stageFor(close, 0.62);
        const theme = rand.pick(DEAL_THEMES[acct.type] || DEAL_THEMES.restaurant);
        const mList = pickMfrs(acct, rand.weighted([1, 2, 3], n => (n === 1 ? 3 : n === 2 ? 4 : 2)));
        const lines = linesFor(acct, mList);
        const deal = createDeal({ acct, title: `${acct.name} — ${theme}`, close, stage, lines,
          notes: stage === 'won' ? `${mList.map(m => m.name).join(', ')} lines approved.` : '' });
        if (deal.stage === 'lost') db.prepare('UPDATE opportunities SET notes = ? WHERE id = ?').run(LOST_NOTES[deal.lossReason], deal.id);
        dealCount++;
      }
    }
    // Early 2027 pipeline, all still open.
    for (let i = 0; i < 12; i++) {
      const acct = rand.pick(accounts);
      const close = plusDays(`${YEAR + 1}-01-08`, rand.int(0, 75));
      const theme = rand.pick(DEAL_THEMES[acct.type] || DEAL_THEMES.restaurant);
      createDeal({ acct, title: `${acct.name} — ${theme} ${YEAR + 1}`, close, stage: rand.chance(0.3) ? 'in_process' : 'planning',
        lines: linesFor(acct, pickMfrs(acct, rand.int(1, 3))), createdDaysBefore: rand.int(40, 90) });
      dealCount++;
    }

    // Base seed deals: give lost ones a reason and line stages that match the deal.
    db.prepare(`UPDATE opportunity_products SET stage = (SELECT stage FROM opportunities o WHERE o.id = opportunity_products.opportunity_id)
      WHERE stage = 'planning' AND opportunity_id IN (SELECT id FROM opportunities WHERE stage != 'planning')`).run();
    db.prepare(`UPDATE opportunity_products SET loss_reason = 'price'
      WHERE stage = 'lost' AND loss_reason IS NULL`).run();

    // ── 4. Operator initiatives (operator call targets), every quarter ───────
    const insOCT = db.prepare(`INSERT INTO operator_call_targets (user_id, manufacturer_id, year, quarter, operator_name, due_date, notes, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insOCTC = db.prepare(`INSERT INTO operator_call_target_clients (target_id, account_id, client_name, client_order, opportunity_id)
      VALUES (?, ?, ?, 1, ?)`);
    const insOCTCP = db.prepare('INSERT INTO operator_call_target_client_products (client_id, product_name, potential_volume) VALUES (?, ?, ?)');
    const initiativesByRepMfrQ = {};
    let octCount = 0;
    reps.forEach((rep, ri) => {
      for (let q = 1; q <= 4; q++) {
        const from = `${YEAR}-${Q_START[q]}`;
        const to = `${YEAR}-${Q_END[q]}`;
        const t1 = [0, 1, 2].map(k => tier1[(ri + q * 2 + k * 3) % tier1.length]);
        const plan = [kh, kh, ...t1];
        const accts = rand.sample(territory[rep.id].filter(a => true), plan.length);
        plan.forEach((m, k) => {
          const acct = acctFits(accts[k], m) ? accts[k] : rand.pick(accounts.filter(a => acctFits(a, m)));
          // Due dates land in the back half of each quarter.
          const due = plusDays(from, rand.int(30, daysBetween(from, to)));
          const stage = stageFor(due, 0.64);
          const lines = linesFor(acct, [m], [1, 2], 0.6);
          const deal = createDeal({ acct, title: `${acct.name} — ${m.name} Initiative`, close: due, stage, lines,
            notes: stage === 'lost' ? LOST_NOTES[rand.pick(LOSS_REASONS)] : '' });
          const note = m.tier === 'KH'
            ? rand.pick(['KH condiment & sauce program.', 'Heinz ketchup and Kraft dressings conversion.', 'Philadelphia cream cheese placement.', 'Oscar Mayer bacon and Heinz sauces.'])
            : rand.pick([`Get ${lines[0].product.name} on the menu.`, `${m.name} focus account for Q${q}.`, 'Tasting set up with the chef.', '']);
          const tid = insOCT.run(rep.id, m.id, YEAR, q, acct.name, due, note, manager?.id || null, stamp(plusDays(from, rand.int(0, 10)), 9)).lastInsertRowid;
          const cid = insOCTC.run(tid, acct.id, m.name, deal.id).lastInsertRowid;
          for (const l of lines) insOCTCP.run(cid, l.product.name, Math.round(l.qty / 52) || 1);
          (initiativesByRepMfrQ[`${rep.id}:${m.id}:${q}`] ||= []).push(acct);
          octCount++;
        });
      }
    });

    // ── 4b. 2025 comparison deals, so year-over-year growth reads about +10–20% ─
    const wonInQuarter = db.prepare(`SELECT COALESCE(SUM(annual_cases), 0) AS n FROM opportunities
      WHERE stage = 'won' AND expected_close_date BETWEEN ? AND ?`);
    for (let q = 1; q <= 4; q++) {
      const range = (y) => [`${y}-${Q_START[q]}`, `${y}-${Q_END[q]}`];
      // Q4 is compared on the full prior-year quarter, which the current one hasn't finished yet.
      const goal = wonInQuarter.get(...range(YEAR)).n * rand.between(0.82, 0.9) / (q === 4 ? Math.max(0.75, elapsedShareFor(q)) : 1);
      let have = wonInQuarter.get(...range(YEAR - 1)).n;
      const [from, to] = range(YEAR - 1);
      let guard = 0;
      while (have < goal && guard++ < 200) {
        const acct = rand.pick(accounts);
        const close = plusDays(from, rand.int(0, daysBetween(from, to)));
        const theme = rand.pick(DEAL_THEMES[acct.type] || DEAL_THEMES.restaurant);
        const lines = linesFor(acct, pickMfrs(acct, rand.int(1, 3)));
        const won = rand.chance(0.6);
        const deal = createDeal({ acct, title: `${acct.name} — ${theme} ${YEAR - 1}`, close, stage: won ? 'won' : 'lost', lines });
        if (won) have += deal.total;
        else db.prepare('UPDATE opportunities SET notes = ? WHERE id = ?').run(LOST_NOTES[deal.lossReason], deal.id);
        dealCount++;
      }
    }

    // ── 5. Distributor initiatives, every quarter ────────────────────────────
    const insDI = db.prepare(`INSERT INTO distributor_initiatives (user_id, manufacturer_id, distributor_id, distributor_name, contact_name, contact_title,
      year, quarter, due_date, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insDIP = db.prepare(`INSERT INTO distributor_initiative_products (initiative_id, product_name, target_volume, stage, loss_reason, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`);
    const DI_TITLES = ['Category Manager', 'Proteins Category Manager', 'Center of Plate Buyer', 'Dairy & Beverage Buyer', 'VP of Merchandising'];
    let diCount = 0;
    for (let q = 1; q <= 4; q++) {
      const from = `${YEAR}-${Q_START[q]}`;
      const to = `${YEAR}-${Q_END[q]}`;
      rand.sample(reps, 7).forEach((rep, k) => {
        const m = k < 2 ? kh : rand.pick(rand.chance(0.75) ? tier1 : mfrs.filter(x => x.tier === '2'));
        const d = distributors[(k + q) % distributors.length];
        const due = plusDays(from, rand.int(35, daysBetween(from, to)));
        const iid = insDI.run(rep.id, m.id, d.id, d.name, d.contact_name, rand.pick(DI_TITLES), YEAR, q, due,
          `Line review push for ${m.name} at ${d.name}.`, manager?.id || null, stamp(plusDays(from, rand.int(0, 14)), 9)).lastInsertRowid;
        for (const p of rand.sample(productsByMfr[m.id], rand.int(1, 2))) {
          const st = stageFor(due, 0.6);
          insDIP.run(iid, p.name, round5(rand.between(40, 300)), st, st === 'lost' ? rand.pick(LOSS_REASONS) : null, stamp(from, 9));
        }
        diCount++;
      });
    }

    // ── 6. Sales logs and the matching activities, January to today ──────────
    const targetsFor = db.prepare('SELECT manufacturer_id, sales_calls FROM sales_targets WHERE user_id = ? AND year = ? AND quarter = ?');
    const insAct = db.prepare(`INSERT INTO activities (account_id, contact_id, type, subject, description, outcome, activity_date, duration_minutes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insAP = db.prepare('INSERT INTO activity_products (activity_id, product_id) VALUES (?, ?)');
    const setLogTimes = db.prepare('UPDATE sales_logs SET created_at = ?, updated_at = ? WHERE id = ?');
    const logsByRepDay = {};
    let logCount = 0;
    let actCount = 0;

    function logCall(rep, m, date, { acct, outcomeRoll, stage = 'complete' }) {
      const p = rand.pick(productsByMfr[m.id]);
      const vars = { contact: contactName(acct), product: p.name, dist: distName(acct), cases: rand.int(1, 6), mfr: m.name };
      let outcome = null;
      let result = 'pending';
      let notes;
      if (stage === 'planning') {
        notes = rand.pick(['', '', `Bring samples of ${p.name}.`, `Follow up on ${p.name} pricing.`, `Tasting with ${vars.contact}.`]);
      } else if (outcomeRoll === 'sale') {
        outcome = 'sale'; result = 'sale'; notes = fill(rand.pick(SALE_NOTES), vars);
      } else if (outcomeRoll === 'pending') {
        stage = 'in_process'; notes = fill(rand.pick(PENDING_NOTES), vars);
      } else {
        outcome = 'no_sale'; result = 'no_sale'; notes = fill(rand.pick(NO_SALE_NOTES), vars);
      }
      const clients = [{ client_name: m.name, products: [{
        product_id: p.id, product_name: p.name, result,
        weekly_volume: result === 'sale' ? vars.cases : null,
        loss_reason: result === 'no_sale' ? rand.pick(LOSS_REASONS) : null,
      }] }];
      // Planned calls carry two or three clients in the bag. A separate generator
      // keeps the rest of the demo year exactly as it was.
      if (stage === 'planning') {
        clients[0].products.push(...planRand.sample(productsByMfr[m.id].filter(x => x.id !== p.id), planRand.int(0, 1))
          .map(x => ({ product_id: x.id, product_name: x.name, result: 'pending', weekly_volume: null, loss_reason: null })));
        const extra = planRand.int(1, 2);
        for (let k = 0; k < extra; k++) {
          const pool = mfrs.filter(x => productsByMfr[x.id]?.length && acctFits(acct, x) && !clients.some(c => c.client_name === x.name));
          const m2 = planRand.weighted(pool, mfrWeight);
          clients.push({ client_name: m2.name, products: planRand.sample(productsByMfr[m2.id], planRand.int(1, 2))
            .map(x => ({ product_id: x.id, product_name: x.name, result: 'pending', weekly_volume: null, loss_reason: null })) });
        }
      }
      // A third of calls carry a second line in the same bag.
      if (stage !== 'planning' && rand.chance(0.33)) {
        const m2 = rand.weighted(mfrs.filter(x => x.id !== m.id && acctFits(acct, x)), mfrWeight);
        const p2 = rand.pick(productsByMfr[m2.id]);
        clients.push({ client_name: m2.name, products: [{ product_id: p2.id, product_name: p2.name,
          result: rand.chance(0.15) ? 'sale' : rand.chance(0.6) ? 'no_sale' : 'pending',
          weekly_volume: null, loss_reason: null }] });
        if (clients[1].products[0].result === 'sale') clients[1].products[0].weekly_volume = rand.int(1, 3);
        if (clients[1].products[0].result === 'no_sale') clients[1].products[0].loss_reason = rand.pick(LOSS_REASONS);
      }
      const id = insertSalesLog(db, {
        user_id: rep.id, type: 'operator_call', stage, outcome, operator_name: acct.name,
        distributor_id: acct.distributor_id, distributor_name: distName(acct), manufacturer_id: m.id,
        activity_date: date, notes, clients,
      });
      const hh = rand.int(9, 16);
      setLogTimes.run(stamp(date < AS_OF ? date : plusDays(AS_OF, -rand.int(1, 6)), stage === 'planning' ? 8 : hh + 1, rand.int(0, 59)),
        stamp(date <= AS_OF ? date : AS_OF, hh + 1, rand.int(0, 59)), id);
      logCount++;
      if (stage !== 'planning') {
        (logsByRepDay[`${rep.id}:${date}`] ||= []).push({ id, acct, m, p, outcome, notes });
        const type = rand.weighted(['visit', 'call', 'demo'], t => (t === 'visit' ? 5 : t === 'call' ? 3 : 2));
        const aid = insAct.run(acct.id, primaryContact[acct.id]?.id || null, type,
          `${type === 'demo' ? 'Chef demo' : type === 'call' ? 'Follow-up call' : 'Sales call'} — ${acct.name}`,
          `${rep.name} presented ${clients.map(c => c.client_name).join(' and ')}.`, notes, date,
          type === 'demo' ? 90 : type === 'call' ? 20 : 45, stamp(date, hh + 1)).lastInsertRowid;
        insAP.run(aid, p.id);
        if (clients[1]) insAP.run(aid, clients[1].products[0].product_id);
        actCount++;
      }
      return id;
    }

    function logDistributorCall(rep, m, date) {
      const d = rand.pick(distributors);
      const p = rand.pick(productsByMfr[m.id]);
      const type = rand.chance(0.3) ? 'distributor_presentation' : 'distributor_call';
      const id = insertSalesLog(db, {
        user_id: rep.id, type, stage: 'complete', outcome: rand.chance(0.4) ? 'sale' : 'no_sale',
        distributor_id: d.id, distributor_name: d.name, manufacturer_id: m.id,
        presented_to: type === 'distributor_presentation' ? `${d.name} DSR team` : null, activity_date: date,
        notes: fill(rand.pick(DIST_NOTES), { mfr: m.name, product: p.name, contact: d.contact_name, q: quarterOf(date) }),
        clients: [{ client_name: m.name, products: [{ product_id: p.id, product_name: p.name, result: 'pending' }] }],
      });
      setLogTimes.run(stamp(date, 16), stamp(date, 16), id);
      logCount++;
    }

    const elapsedShare = elapsedShareFor;

    for (const rep of callers) {
      const [base, saleRate] = REP_PROFILE[rep.name] || [0.9, 0.22];
      for (let q = 1; q <= 4; q++) {
        const share = elapsedShare(q);
        if (!share) continue;
        const from = `${YEAR}-${Q_START[q]}`;
        const lastDay = AS_OF < `${YEAR}-${Q_END[q]}` ? plusDays(AS_OF, -1) : `${YEAR}-${Q_END[q]}`;
        const days = workdays(from, lastDay);
        if (!days.length) continue;
        // The current quarter runs a little behind pace so the gaps are real.
        const attain = base * rand.between(0.9, 1.1) * (share < 1 ? 0.95 : 1);
        for (const t of targetsFor.all(rep.id, YEAR, q)) {
          const m = mfrs.find(x => x.id === t.manufacturer_id);
          if (!m) continue;
          const exact = t.sales_calls * attain * share;
          const n = Math.floor(exact) + (rand.chance(exact - Math.floor(exact)) ? 1 : 0);
          for (let i = 0; i < n; i++) {
            const date = rand.pick(days);
            const own = initiativesByRepMfrQ[`${rep.id}:${m.id}:${q}`];
            const pool = territory[rep.id].filter(a => acctFits(a, m));
            const acct = own && rand.chance(0.5) ? rand.pick(own) : rand.chance(0.8) && pool.length ? rand.pick(pool) : rand.pick(accounts.filter(a => acctFits(a, m)));
            const roll = rand.chance(saleRate) ? 'sale' : rand.chance(0.12) ? 'pending' : 'no_sale';
            logCall(rep, m, date, { acct, outcomeRoll: roll });
          }
        }
        // Distributor calls: about one every three weeks per rep.
        const nDist = Math.round(4 * share * rand.between(0.8, 1.2));
        for (let i = 0; i < nDist; i++) logDistributorCall(rep, rand.chance(0.5) ? kh : rand.pick(tier1), rand.pick(days));
      }
    }

    // Upcoming appointments: today and the next ~2.5 weeks, Tue–Thu plus today.
    const upcomingDays = workdays(AS_OF, plusDays(AS_OF, 17)).filter(d => d === AS_OF || [2, 3, 4].includes(weekday(d)));
    for (const rep of reps) {
      for (const d of upcomingDays) {
        const n = d === AS_OF ? 2 : d > plusDays(AS_OF, 7) ? rand.int(1, 2) : 3;
        const booked = new Set(); // one stop per operator per day
        for (let i = 0; i < n; i++) {
          const m = rand.chance(0.35) ? kh : rand.chance(0.7) ? rand.pick(tier1) : rand.pick(mfrs);
          const pool = territory[rep.id].filter(a => acctFits(a, m) && !booked.has(a.id));
          const acct = rand.pick(pool.length ? pool : accounts);
          booked.add(acct.id);
          logCall(rep, m, d, { acct, stage: 'planning' });
        }
      }
    }

    // ── 7. Trade shows: more 2026 shows, attendees with follow-up, show-day logs ─
    const insTS = db.prepare('INSERT INTO trade_shows (name, distributor_id, location, show_date, description, notes) VALUES (?, ?, ?, ?, ?, ?)');
    const insTSA = db.prepare('INSERT INTO trade_show_attendees (trade_show_id, account_id, contact_id, notes, interest, followed_up_at) VALUES (?, ?, ?, ?, ?, ?)');
    const insTSP = db.prepare('INSERT INTO trade_show_products (trade_show_id, product_id, manufacturer_id) VALUES (?, ?, ?)');
    const NEW_SHOWS = [
      ['Gordon Food Service Summer Food Show', 'Gordon Food Service', 'Tinley Park Convention Center, Tinley Park IL', `${YEAR}-06-17`,
        'Summer menu ideas for independents. Grilling proteins, produce and frozen apps featured.', ['Summit Ridge Proteins', 'Verde Valley Produce', 'Alpine Foods Corp', 'Mesa Verde Sauce Co.']],
      ['Sysco Chicago Fall Expo', 'Sysco Chicago', 'Donald E. Stephens Convention Center, Rosemont IL', `${YEAR}-09-23`,
        'Fall and holiday menu planning. Biggest show of the year for Sysco Chicago.', ['Kraft Heinz', 'Heartland Meat Co.', 'Blue Harbor Seafood Co.', 'American Dairy Collective', 'Pacific Coast Provisions']],
      ['US Foods Holiday Food Show', 'US Foods Midwest', "Chicago Marriott O'Hare, Chicago IL", `${YEAR}-11-05`,
        'Holiday catering and banquet focus. Healthcare and schools track in the afternoon.', ['Kraft Heinz', 'Colonial Pastry Co.', 'Olympia Specialty Dairy', 'Golden Fields Grain Co.']],
      ['PFG Winter Menu Showcase', 'Performance Food Group', 'Drury Lane, Oakbrook Terrace IL', `${YEAR}-12-03`,
        'Winter and Q1 menu planning for suburban operators.', ['Kraft Heinz', 'Summit Ridge Proteins', 'Frontier Natural Foods', 'Alpine Foods Corp', 'Heartland Meat Co.']],
    ];
    for (const [name, dist, location, date, desc, featured] of NEW_SHOWS) {
      if (date > AS_OF) continue;
      const n = rand.int(28, 46);
      const tsId = insTS.run(name, distByName[dist]?.id || null, location, date, desc,
        `${n} operators attended. Strongest interest in ${featured.slice(0, 2).join(' and ')}.`).lastInsertRowid;
      for (const mName of featured) {
        const m = mfrByName[mName];
        if (!m) continue;
        for (const p of rand.sample(productsByMfr[m.id], 2)) insTSP.run(tsId, p.id, m.id);
      }
    }
    // Attendees for every 2026 show that doesn't have many yet.
    const shows2026 = db.prepare(`SELECT ts.*, (SELECT COUNT(*) FROM trade_show_attendees a WHERE a.trade_show_id = ts.id) AS n
      FROM trade_shows ts WHERE show_date BETWEEN ? AND ? ORDER BY show_date`).all(`${YEAR}-01-01`, AS_OF);
    const featuredAt = db.prepare(`SELECT DISTINCT m.name FROM trade_show_products tsp JOIN manufacturers m ON m.id = tsp.manufacturer_id WHERE tsp.trade_show_id = ?`);
    const INTEREST = ['Wants pricing on {mfr} items', 'Asked for samples of {mfr}', 'Interested in {mfr} for the spring menu',
      'Comparing {mfr} against current supplier', 'Chef loved the {mfr} tasting', 'Just browsing; send a line card'];
    const followUp = db.prepare('UPDATE trade_show_attendees SET followed_up_at = ?, interest = COALESCE(interest, ?) WHERE id = ?');
    for (const ts of shows2026) {
      const featured = featuredAt.all(ts.id).map(r => r.name);
      const age = daysBetween(ts.show_date, AS_OF);
      const followRate = age > 60 ? 0.85 : age > 21 ? 0.6 : 0.2;
      const existing = db.prepare('SELECT id, account_id FROM trade_show_attendees WHERE trade_show_id = ?').all(ts.id);
      for (const a of existing) {
        followUp.run(rand.chance(followRate) ? plusDays(ts.show_date, rand.int(2, 14)) : null,
          fill(rand.pick(INTEREST), { mfr: rand.pick(featured.length ? featured : ['our']) }), a.id);
      }
      const already = new Set(existing.map(a => a.account_id));
      for (const acct of rand.sample(accounts.filter(a => !already.has(a.id)), Math.max(0, rand.int(8, 12) - existing.length))) {
        const followed = rand.chance(followRate);
        insTSA.run(ts.id, acct.id, primaryContact[acct.id]?.id || null, rand.chance(0.4) ? 'Stopped by the booth twice.' : null,
          fill(rand.pick(INTEREST), { mfr: rand.pick(featured.length ? featured : ['our']) }),
          followed ? plusDays(ts.show_date, rand.int(2, 14)) : null);
      }
      // Reps who worked the show.
      for (const rep of rand.sample(reps, rand.int(3, 5))) {
        const m = mfrByName[rand.pick(featured.length ? featured : ['Kraft Heinz'])] || kh;
        const id = insertSalesLog(db, {
          user_id: rep.id, type: 'trade_show', stage: 'complete', outcome: null, manufacturer_id: m.id,
          activity_date: ts.show_date, notes: `Worked the ${ts.name}. Collected leads at the ${m.name} table.`, clients: [],
        });
        setLogTimes.run(stamp(ts.show_date, 18), stamp(ts.show_date, 18), id);
        logCount++;
      }
    }

    // New prospects met at the two most recent shows that nobody has called yet.
    const SHOW_LEADS = [
      ['PFG Winter Menu Showcase', 'Fulton Market Kitchen', 'restaurant', '311 N Morgan St', 'Chicago', '60607', 'Marco', 'Bellini', 'Chef & Partner',
        'Wants pricing on Heartland ribeye and Summit Ridge chicken thighs for a January menu change',
        'Wood-fired chicken thighs, dry-aged ribeye, roasted cauliflower, focaccia, burrata with cherry tomatoes.'],
      ['PFG Winter Menu Showcase', 'Naperville Tap & Table', 'restaurant', '22 W Jefferson Ave', 'Naperville', '60540', 'Erin', 'Doyle', 'General Manager',
        'Looking to replace their frozen apps and fries; liked the Alpine onion rings',
        'Wings, burgers on brioche, mozzarella sticks, onion rings, fries, ranch and blue cheese, fish fry Fridays (cod).'],
      ['PFG Winter Menu Showcase', 'Glen Ellyn Banquets', 'catering', '800 Roosevelt Rd', 'Glen Ellyn', '60137', 'Teresa', 'Lukas', 'Banquet Director',
        'Booking 2027 weddings; asked for samples of Heartland filet and Colonial Pastry desserts', null],
      ['US Foods Holiday Food Show', 'St. Brigid Senior Village', 'healthcare', '1400 W 31st St', 'Downers Grove', '60515', 'Helen', 'Marsh', 'Dining Director',
        'Interested in Kraft Heinz low-sodium options and Frontier natural proteins', null],
      ['US Foods Holiday Food Show', 'Hinsdale Country Day School', 'school', '500 N Elm St', 'Hinsdale', '60521', 'Greg', 'Paulson', 'Food Service Director',
        'Rebidding the lunch program for fall 2027; wants Golden Fields whole-grain pasta samples',
        'Pasta bar (penne, marinara), grilled chicken, salad bar, pizza Fridays.'],
    ];
    for (const [showName, name, type, address, city, zip, first, last, title, interest, menu] of SHOW_LEADS) {
      const ts = db.prepare('SELECT id, show_date FROM trade_shows WHERE name = ?').get(showName);
      if (!ts || ts.show_date > AS_OF) continue;
      const domain = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 18) + '.com';
      const id = insAcct.run(name, type, address, city, zip, null, `info@${domain}`, 'lead', null, null,
        `Met at the ${showName} on ${formatShortDate(ts.show_date)}.`, null, menu, menu ? ts.show_date : null).lastInsertRowid;
      const cid = insContact.run(id, first, last, title, null, null, `${first.toLowerCase()}@${domain}`, 1).lastInsertRowid;
      insTSA.run(ts.id, id, cid, 'New prospect. Took a line card.', interest, null);
    }
    // Last year's shows were followed up long ago.
    db.prepare(`UPDATE trade_show_attendees SET followed_up_at = (SELECT date(show_date, '+7 days') FROM trade_shows t WHERE t.id = trade_show_id)
      WHERE followed_up_at IS NULL AND trade_show_id IN (SELECT id FROM trade_shows WHERE show_date < ?)`).run(`${YEAR}-01-01`);

    // ── 8. Campaigns for the rest of the year ────────────────────────────────
    const insCamp = db.prepare(`INSERT INTO campaigns (name, type, subject, description, status, sent_date, manufacturer_id, goal, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insRecip = db.prepare('INSERT INTO campaign_recipients (campaign_id, account_id, contact_id, status, sent_at) VALUES (?, ?, ?, ?, ?)');
    // The Q2 promos the base seed left as drafts went out in April.
    db.prepare(`UPDATE campaigns SET status = 'sent', sent_date = ?, description = REPLACE(description, 'Draft — pending final pricing approval.', 'Sent after pricing was approved.')
      WHERE status = 'draft' AND name LIKE '%Q2 Promotion'`).run(`${YEAR}-04-14`);
    const CAMPAIGN_PLAN = [
      // [month-day, name, type, subject, tiers]
      ['05-12', 'Summer Grilling', 'email', 'Fire up the summer menu with {mfr}', ['KH', '1']],
      ['06-09', 'Patio Season Flyer', 'flyer', '{mfr} patio favorites', ['1', '2']],
      ['07-21', 'Back to School', 'email', '{mfr} for the fall semester', ['KH', '1', '2']],
      ['09-15', 'Fall Menu Preview', 'email', 'Fall menu ideas from {mfr}', ['KH', '1']],
      ['10-20', 'Holiday Banquet', 'email', 'Holiday banquet season with {mfr}', ['KH', '1', '3']],
      ['11-10', 'Q4 Line Card', 'flyer', '{mfr} line card and holiday pricing', ['KH', '2']],
    ];
    let campCount = 0;
    for (const [md, label, type, subject, tiers] of CAMPAIGN_PLAN) {
      const date = `${YEAR}-${md}`;
      for (const m of mfrs.filter(x => tiers.includes(x.tier))) {
        if (m.tier !== 'KH' && rand.chance(0.35)) continue;
        const sent = date <= AS_OF;
        const cid = insCamp.run(`${m.name} — ${label} ${YEAR}`, type, fill(subject, { mfr: m.name }),
          `${label} campaign for ${m.name}, sent to active operators in the territory.`, sent ? 'sent' : 'draft', sent ? date : null,
          m.id, rand.pick(['Drive tastings', 'Book chef demos', 'Grow cases on featured SKUs', 'Reactivate lapsed accounts']), stamp(plusDays(date, -7), 10)).lastInsertRowid;
        if (sent) {
          for (const acct of rand.sample(accounts, rand.int(8, 14))) {
            insRecip.run(cid, acct.id, primaryContact[acct.id]?.id || null, rand.chance(0.55) ? 'opened' : 'sent', `${date}T14:00:00Z`);
          }
        }
        campCount++;
      }
    }
    insCamp.run(`${kh.name} — Q1 ${YEAR + 1} Menu Planning`, 'email', 'Plan your Q1 menu with Kraft Heinz',
      'January menu-planning push: Heinz sauces and Kraft dressings. Pricing locked through March.', 'draft', null, kh.id,
      'Book Q1 tastings', stamp(plusDays(AS_OF, -2), 10));

    // ── 9. Division case and call targets (client manager), Chicago, KH + Tier 1 ─
    if (division && clientManager) {
      const wonCases = db.prepare(`SELECT COALESCE(SUM(op.quantity), 0) AS n FROM opportunity_products op
        JOIN products p ON p.id = op.product_id JOIN opportunities o ON o.id = op.opportunity_id
        WHERE p.manufacturer_id = ? AND o.stage = 'won' AND o.expected_close_date BETWEEN ? AND ?`);
      const callGoal = db.prepare('SELECT COALESCE(SUM(sales_calls), 0) AS n FROM sales_targets WHERE manufacturer_id = ? AND year = ? AND quarter = ?');
      const insCMT = db.prepare(`INSERT OR REPLACE INTO client_manager_targets (manager_id, manufacturer_id, division_id, year, quarter, target_calls, target_cases, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
      for (const m of [kh, ...tier1]) {
        for (let q = 1; q <= 4; q++) {
          const from = `${YEAR}-${Q_START[q]}`;
          const to = `${YEAR}-${Q_END[q]}`;
          const won = wonCases.get(m.id, from, to).n;
          const share = elapsedShare(q);
          // Finished quarters land between 85% and 115% of target; the current quarter is behind.
          const ratio = share >= 1 ? rand.between(0.85, 1.15) : share > 0 ? rand.between(0.62, 0.8) : 1;
          const target = Math.max(50, Math.round((won || rand.int(150, 400)) / ratio / 10) * 10);
          insCMT.run(clientManager.id, m.id, division.id, YEAR, q, callGoal.get(m.id, YEAR, q).n, target,
            q === 4 ? 'Holiday quarter: push banquet and catering volume.' : null);
        }
        // Next year's Q1 is being planned now: targets set, initiatives not yet.
        const q1 = db.prepare('SELECT target_calls, target_cases FROM client_manager_targets WHERE manufacturer_id = ? AND division_id = ? AND year = ? AND quarter = 1')
          .get(m.id, division.id, YEAR);
        if (q1) insCMT.run(clientManager.id, m.id, division.id, YEAR + 1, 1, q1.target_calls,
          Math.round(q1.target_cases * 1.08 / 10) * 10, null);
      }
    }

    // ── 10. Sample room history ──────────────────────────────────────────────
    seedSampleRoom(db);
    // The starter room stamps its pulls and orders relative to the clock; move them onto recent workday mornings.
    const recentWork = workdays(plusDays(AS_OF, -20), plusDays(AS_OF, -1)).reverse();
    db.prepare("SELECT id FROM sample_log WHERE order_id IS NULL AND walkthrough_id IS NULL ORDER BY created_at DESC").all()
      .forEach((r, i) => db.prepare('UPDATE sample_log SET created_at = ? WHERE id = ?').run(stamp(recentWork[Math.min(i, recentWork.length - 1)], 9 + (i % 3), 10 + i), r.id));
    db.prepare('SELECT id, sent_at FROM sample_orders ORDER BY id').all().forEach((o, i) => {
      const d = recentWork[i + 1] || recentWork[0];
      db.prepare('UPDATE sample_orders SET created_at = ?, sent_at = CASE WHEN sent_at IS NULL THEN NULL ELSE ? END WHERE id = ?')
        .run(stamp(d, 10, 5), stamp(d, 11, 20), o.id);
    });
    const items = db.prepare(`SELECT si.*, m.name AS manufacturer_name FROM sample_items si
      JOIN manufacturers m ON m.id = si.manufacturer_id ORDER BY si.id`).all();
    const insSLog = db.prepare(`INSERT INTO sample_log (item_id, action, change, qty_after, user_id, account_id, order_id, walkthrough_id, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insOrder = db.prepare(`INSERT INTO sample_orders (manufacturer_id, requested_by, account_id, status, source, to_name, to_email, subject, body,
      approved_by, approved_by_name, sent_at, send_simulated, received_at, created_at, updated_at) VALUES (?, ?, NULL, ?, 'consolidated', ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`);
    const insOrderLine = db.prepare('INSERT INTO sample_order_lines (order_id, item_id, product_id, name, qty, standing_qty, received_qty) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const itemsByMfr = {};
    for (const it of items) (itemsByMfr[it.manufacturer_id] ||= []).push(it);
    let sampleOrders = 0;
    // Rep pulls through the year, tied to accounts.
    for (let d = `${YEAR}-01-06`; d < plusDays(AS_OF, -1); d = plusDays(d, rand.int(2, 5))) {
      if (!isWorkday(d)) continue;
      const it = rand.pick(items);
      const rep = rand.pick(reps);
      insSLog.run(it.id, 'pulled', -1, Math.max(0, it.qty_on_hand), rep.id, rand.pick(territory[rep.id]).id, null, null,
        rand.pick(['For a menu tasting', 'Chef demo', 'Left with the chef', 'Cutting test', 'Trade show table']), stamp(d, rand.int(8, 11), rand.int(0, 59)));
    }
    // A consolidated order to each manufacturer roughly every six weeks, sent and received.
    for (const [mfrId, its] of Object.entries(itemsByMfr)) {
      const m = mfrs.find(x => x.id === Number(mfrId));
      for (let d = plusDays(`${YEAR}-01-12`, rand.int(0, 20)); d < plusDays(AS_OF, -12); d = plusDays(d, rand.int(35, 55))) {
        if (!isWorkday(d)) d = plusDays(d, weekday(d) === 6 ? 2 : 1);
        const lines = its.map(it => ({ item: it, qty: rand.int(1, 4) }));
        const { subject, body } = consolidatedEmail({ manufacturer: m, lines: lines.map(l => ({ name: l.item.name, sku: l.item.sku, unit: l.item.unit, qty: l.qty, standing_qty: l.qty, requests: [] })),
          senderName: officeManager?.name || 'Demetra', shipTo: SHIP_TO, neededBy: null });
        const received = plusDays(d, rand.int(4, 9));
        const oid = insOrder.run(m.id, officeManager?.id || null, 'received', m.contact_name, m.contact_email, subject, body,
          officeManager?.id || null, officeManager?.name || null, stamp(d, 10), stamp(received, 11), stamp(d, 9), stamp(received, 11)).lastInsertRowid;
        for (const l of lines) {
          insOrderLine.run(oid, l.item.id, l.item.product_id, l.item.name, l.qty, l.qty, l.qty);
          insSLog.run(l.item.id, 'received', l.qty, l.item.qty_on_hand, officeManager?.id || null, null, oid, null, 'Received from consolidated order', stamp(received, 11));
        }
        sampleOrders++;
      }
    }
    // Monday warehouse walkthroughs over the last six weeks (the newest is last Monday).
    const lastMonday = plusDays(AS_OF, -(((weekday(AS_OF) + 6) % 7) || 7));
    const walkItems = items.map(i => ({ ...i }));
    const insWalk = db.prepare(`INSERT INTO sample_walkthroughs (user_id, video_name, frame_count, status, demo, result_json, counts_applied, reorders_drafted, created_at, completed_at)
      VALUES (?, ?, ?, 'ready', 0, ?, 1, ?, ?, ?)`);
    for (let w = 5; w >= 0; w--) {
      const monday = plusDays(lastMonday, -7 * w);
      const parsed = {
        summary: rand.pick(['Freezer and fridge look tidy. Two items running low.', 'Most of the baseline is on the shelves. One item could not be found.',
          'Warehouse shelves were recently restocked after the last delivery.']),
        items: walkItems.map(i => ({ item_id: i.id, estimated_count: Math.max(0, i.qty_on_hand + (w ? rand.int(-1, 2) : 0)), confidence: rand.pick(['high', 'high', 'medium']), note: '' })),
        unlisted: rand.chance(0.3) ? ['A case of unlabeled frozen product on the bottom freezer shelf'] : [],
      };
      const result = normalizeWalkthrough(parsed, walkItems);
      const reorders = result.items.filter(r => r.status !== 'ok' && r.par_qty > 0).length;
      const wid = insWalk.run(officeManager?.id || null, `warehouse-${monday}.mov`, rand.int(18, 36), JSON.stringify(result),
        reorders, stamp(monday, 8, rand.int(5, 40)), stamp(monday, 8, 50)).lastInsertRowid;
      for (const r of result.items.slice(0, 3)) {
        insSLog.run(r.item_id, 'counted', 0, r.estimated_count, officeManager?.id || null, null, null, wid, 'Monday walkthrough count', stamp(monday, 9));
      }
    }

    // ── 11. Weekly manufacturer recaps: sent history and last week's drafts ──
    const insDraft = db.prepare(`INSERT INTO email_drafts (manufacturer_id, user_id, salesperson_name, to_email, to_name, subject, body, status,
      week_of, date_to, source, source_data, approved_by, approved_by_name, generated_at, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'auto', ?, ?, ?, ?, ?)`);
    const insRun = db.prepare(`INSERT OR REPLACE INTO recap_runs (week_of, status, drafted, failed, started_at, finished_at) VALUES (?, 'done', ?, 0, ?, ?)`);
    const sender = manager?.name || 'The Sales Team';
    const thisWeek = weekStartOf(AS_OF);
    let recapCount = 0;
    for (let w = 12; w >= 1; w--) {
      const weekOf = addDays(thisWeek, -7 * w);
      const dateTo = addDays(weekOf, 4);
      const isLastWeek = w === 1;
      let drafted = 0;
      for (const m of mfrs) {
        if (!isLastWeek && m.tier !== 'KH' && m.tier !== '1') continue;
        const data = gatherRecapData(db, m.id, weekOf, dateTo);
        const calls = data.salesLogs.filter(l => l.stage !== 'planning').length;
        if (!calls && !data.wonThisPeriod.length) continue;
        const first = (m.contact_name || m.name).split(' ')[0];
        const won = data.wonThisPeriod;
        const wonCases = won.reduce((s, o) => s + (Number(o.mfr_cases) || 0), 0);
        const sales = data.salesLogs.filter(l => l.outcome === 'sale');
        const accountsHit = [...new Set(data.salesLogs.map(l => l.operator_name).filter(Boolean))].slice(0, 4);
        const paras = [`Hi ${first},`, `Here's the ${m.name} recap for the week of ${formatShortDate(weekOf)}.`];
        if (won.length) paras.push(`We closed ${won.length} deal${won.length === 1 ? '' : 's'} on your line worth ${wonCases.toLocaleString('en-US')} cases a year, led by ${won[0].account_name}.`);
        if (calls) paras.push(`The team made ${calls} call${calls === 1 ? '' : 's'} featuring ${m.name}${accountsHit.length ? `, including ${accountsHit.join(', ')}` : ''}.${sales.length ? ` ${sales.length} turned into new business.` : ''}`);
        if (data.lostThisPeriod.length) paras.push(`We lost ${data.lostThisPeriod.map(o => o.account_name).slice(0, 2).join(' and ')} this week; we'll revisit once their contracts are up.`);
        const next = data.openPipeline.find(o => o.expected_close_date && o.expected_close_date >= dateTo);
        if (next) paras.push(`Next up is ${next.account_name}, expected to close ${formatShortDate(next.expected_close_date)}.`);
        paras.push(`Thanks,\n${sender}`);
        const generated = stamp(dateTo, 13, 5);
        insDraft.run(m.id, null, sender, m.contact_email || '', m.contact_name || m.name, `${m.name} weekly recap, week of ${formatShortDate(weekOf)}`,
          paras.join('\n\n'), isLastWeek ? 'draft' : 'sent', weekOf, dateTo, `Seeded recap from CRM records for ${weekOf} to ${dateTo}.`,
          isLastWeek ? null : manager?.id || null, isLastWeek ? null : sender, generated, isLastWeek ? null : stamp(addDays(dateTo, 3), 9, 12));
        drafted++;
        recapCount++;
      }
      insRun.run(weekOf, drafted, stamp(dateTo, 13), stamp(dateTo, 13, 6));
    }

    // ── 12. Recap My Day history (already reviewed and saved) ────────────────
    const insRecap = db.prepare(`INSERT INTO recap_inbox (user_id, source, sender, subject, raw_text, status, parsed_json, saved_log_ids, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'saved', ?, ?, ?, ?)`);
    let recapInbox = 0;
    const recentDays = workdays(plusDays(AS_OF, -28), plusDays(AS_OF, -1));
    for (const rep of reps) {
      for (const d of rand.sample(recentDays, 4)) {
        const logs = logsByRepDay[`${rep.id}:${d}`];
        if (!logs || !logs.length) continue;
        const source = rand.pick(['voice', 'voice', 'app', 'email', 'sms']);
        const text = logs.map(l => `${l.outcome === 'sale' ? 'Sold' : 'Saw'} ${l.acct.name} for ${l.m.name}. ${l.notes}`).join(' ');
        insRecap.run(rep.id, source, source === 'email' ? rep.email : source === 'sms' ? rep.phone || null : null,
          source === 'email' ? `Recap ${formatShortDate(d)}` : null, text,
          JSON.stringify({ logs: logs.map(l => ({ type: 'operator_call', operator_name: l.acct.name, manufacturer_id: l.m.id, outcome: l.outcome, activity_date: d, notes: l.notes })) }),
          JSON.stringify(logs.map(l => l.id)), stamp(d, 18, rand.int(0, 50)), stamp(d, 18, 55));
        recapInbox++;
      }
    }

    return { dealCount, octCount, diCount, logCount, actCount, campCount, sampleOrders, recapCount, recapInbox };
  });

  const r = run();
  console.log(`✓ ${YEAR} demo year through ${AS_OF}: ${r.logCount} sales logs, ${r.actCount} calls, ${r.dealCount} deals, ` +
    `${r.octCount} operator initiatives, ${r.diCount} distributor initiatives, ${r.campCount} campaigns, ` +
    `${r.sampleOrders} sample orders, ${r.recapCount} weekly recaps, ${r.recapInbox} saved day recaps`);
  return r;
}

module.exports = { seedDemoYear, YEAR };
