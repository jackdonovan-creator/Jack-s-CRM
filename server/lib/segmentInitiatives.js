/**
 * Segment initiatives: a quarter-long push on one kind of operator (pizza,
 * Mexican, coffee shops...) with the top clients and products that fit it.
 *
 * findOperators() is the targeting agent: it scores every operator against the
 * segment and the initiative's products and keeps the best ~50 per division.
 * It is rules-based and explains each pick, so the client manager can see why an
 * operator made the list before saving it.
 */
const { menuDishes, matchProduct } = require('./callIdeas');
const { makeEstimator } = require('./caseEstimate');
const { defaultDivision } = require('./initiativePlanning');

// words: found in the account's cuisine/segment field or its name, they put it in the segment.
// menu: dishes that point to the segment when the cuisine isn't recorded.
// types: account types that are the segment outright.
// products: words in product names that fit the segment, for suggesting products.
const SEGMENTS = [
  { key: 'pizza', label: 'Pizza', words: ['pizza', 'pizzeria', 'slice'], menu: ['pizza', 'calzone', 'stromboli', 'garlic knot'],
    products: ['mozzarella', 'parmesan', 'provolone', 'ranch', 'mushroom', 'pepper', 'onion', 'wing', 'focaccia', 'ground beef', 'sausage', 'blue cheese'] },
  { key: 'mexican', label: 'Mexican', words: ['mexican', 'taqueria', 'taco', 'cocina', 'cantina', 'tex-mex', 'burrito'], menu: ['taco', 'burrito', 'enchilada', 'quesadilla', 'tamale', 'carnitas', 'al pastor', 'guacamole'],
    products: ['avocado', 'sour cream', 'cheddar', 'chicken thigh', 'ground beef', 'pork shoulder', 'bell pepper', 'onion', 'tomato', 'shrimp', 'tilapia'] },
  { key: 'coffee', label: 'Coffee shops', words: ['coffee', 'cafe', 'café', 'espresso', 'roaster', 'bakery'], menu: ['latte', 'espresso', 'cappuccino', 'croissant', 'scone', 'muffin', 'bagel'],
    products: ['croissant', 'cream cheese', 'heavy cream', 'english muffin', 'bacon', 'butter', 'yogurt', 'sourdough', 'swiss', 'ciabatta'] },
  { key: 'burgers', label: 'Burgers & bars', words: ['burger', 'tavern', 'pub', 'tap', 'sports bar', 'saloon', 'grill & bar'], menu: ['burger', 'wings', 'nachos', 'mozzarella sticks', 'onion rings'],
    products: ['burger patty', 'ground beef', 'brioche', 'pretzel bun', 'ketchup', 'mustard', 'ranch', 'blue cheese', 'wing', 'french fry', 'onion ring', 'mozzarella sticks', 'cheddar', 'bacon'] },
  { key: 'italian', label: 'Italian', words: ['italian', 'trattoria', 'osteria', 'ristorante', 'pasta'], menu: ['ravioli', 'lasagna', 'risotto', 'gnocchi', 'carbonara', 'parmesan', 'tiramisu'],
    products: ['ravioli', 'lasagna', 'parmesan', 'mozzarella', 'heavy cream', 'focaccia', 'alfredo', 'veal', 'provolone', 'mushroom'] },
  { key: 'asian', label: 'Asian', words: ['asian', 'chinese', 'thai', 'sushi', 'ramen', 'noodle', 'wok', 'pho', 'korean', 'dumpling'], menu: ['lo mein', 'fried rice', 'dumpling', 'ramen', 'pad thai', 'sushi', 'bao'],
    products: ['chicken thigh', 'shrimp', 'pork belly', 'broccoli', 'salmon', 'mushroom', 'bell pepper', 'onion'] },
  { key: 'bbq', label: 'BBQ', words: ['bbq', 'barbecue', 'smokehouse', 'smoke'], menu: ['brisket', 'ribs', 'pulled pork', 'burnt ends'],
    products: ['brisket', 'ribs', 'pork shoulder', 'bbq sauce', 'wing', 'mac & cheese', 'pretzel bun', 'brioche'] },
  { key: 'breakfast', label: 'Breakfast & brunch', words: ['brunch', 'breakfast', 'diner', 'pancake', 'griddle'], menu: ['pancake', 'omelet', 'eggs benedict', 'french toast', 'hash brown', 'waffle'],
    products: ['bacon', 'hash brown', 'english muffin', 'cream cheese', 'ketchup', 'butter', 'heavy cream', 'sourdough'] },
  { key: 'steak_seafood', label: 'Steak & seafood', words: ['steakhouse', 'steak', 'chophouse', 'seafood', 'oyster', 'fish'], menu: ['ribeye', 'filet', 'strip', 'lobster', 'oyster', 'crab'],
    products: ['ribeye', 'strip', 'filet', 'demi-glace', 'steak sauce', 'salmon', 'lobster', 'crab', 'scallop', 'shrimp', 'russet'] },
  { key: 'k12', label: 'K-12 schools', words: ['elementary', 'school', 'district', 'academy'], types: ['school'], menu: [],
    products: ['nugget', 'mac & cheese', 'mozzarella', 'ranch', 'tender', 'turkey', 'romaine', 'broccoli', 'cheddar'] },
  { key: 'healthcare', label: 'Healthcare & senior living', words: ['hospital', 'medical', 'senior', 'rehab', 'care center'], types: ['healthcare'], menu: [],
    products: ['chicken breast', 'turkey', 'cod', 'tilapia', 'yogurt', 'broccoli', 'dinner roll'] },
  { key: 'hotels', label: 'Hotels & banquets', words: ['hotel', 'inn', 'suites', 'banquet', 'conference', 'catering'], types: ['hotel', 'catering'], menu: ['banquet', 'buffet'],
    products: ['chicken breast', 'salmon', 'filet', 'dinner roll', 'croissant', 'bacon', 'heavy cream', 'short rib'] },
];

const segmentByKey = key => SEGMENTS.find(s => s.key === key);

function has(text, word) {
  const t = ` ${String(text || '').toLowerCase()} `;
  const w = word.toLowerCase();
  // Short words need a word boundary ("tap" shouldn't match "tapas"... close enough with spaces).
  return w.length <= 4 && /^[a-z]+$/.test(w) ? new RegExp(`[^a-z]${w}s?[^a-z]`).test(t) : t.includes(w);
}

/** How an account fits a segment: 'strong' (cuisine, segment, type or name), 'menu' (dishes), or null. */
function segmentFit(account, seg) {
  const fields = `${account.cuisine || ''} ${account.segment || ''}`;
  const hitField = seg.words.find(w => has(fields, w));
  if (hitField) return { level: 'strong', why: `${account.cuisine || account.segment} cuisine` };
  if ((seg.types || []).includes(account.type)) return { level: 'strong', why: account.type };
  const hitName = seg.words.find(w => has(account.name, w));
  if (hitName) return { level: 'strong', why: `name says "${hitName}"` };
  const dishes = seg.menu.filter(w => has(account.menu_text, w));
  if (dishes.length >= 2) return { level: 'menu', why: `menu has ${dishes.slice(0, 2).join(' and ')}` };
  return null;
}

/**
 * The restaurant segment to show for an operator on lists: the first segment it
 * strongly fits (cuisine, type or name), else one its menu points to, else its
 * recorded cuisine as typed. null when nothing is known.
 */
function operatorSegment(account) {
  let menuHit = null;
  for (const seg of SEGMENTS) {
    const fit = segmentFit(account, seg);
    if (fit?.level === 'strong') return seg.label;
    if (fit && !menuHit) menuHit = seg.label;
  }
  if (menuHit) return menuHit;
  const raw = account.cuisine || account.segment;
  return raw ? String(raw).replace(/\b\w/g, ch => ch.toUpperCase()) : null;
}

/** Products from the given clients whose names fit the segment, for pre-ticking. */
function suggestProducts(db, segmentKey, manufacturerIds) {
  const seg = segmentByKey(segmentKey);
  if (!seg || !manufacturerIds.length) return [];
  const rows = db.prepare(`SELECT id, name, manufacturer_id FROM products
    WHERE active = 1 AND manufacturer_id IN (${manufacturerIds.map(() => '?').join(',')})`).all(...manufacturerIds);
  return rows.filter(p => seg.products.some(w => p.name.toLowerCase().includes(w))).map(p => p.id);
}

function loadInitiative(db, id) {
  const ini = db.prepare('SELECT * FROM initiatives WHERE id = ?').get(id);
  if (!ini) return null;
  ini.clients = db.prepare(`SELECT m.id, m.name, m.tier FROM initiative_clients ic JOIN manufacturers m ON m.id = ic.manufacturer_id
    WHERE ic.initiative_id = ? ORDER BY CASE m.tier WHEN 'KH' THEN 0 ELSE 1 END, m.name`).all(id);
  ini.products = db.prepare(`SELECT p.id, p.name, p.manufacturer_id, m.name AS manufacturer FROM initiative_products ip
    JOIN products p ON p.id = ip.product_id JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE ip.initiative_id = ? ORDER BY m.name, p.name`).all(id);
  ini.segment_label = segmentByKey(ini.segment)?.label || ini.segment;
  return ini;
}

/**
 * Score every operator for an initiative and keep the best `perDivision` in each division.
 * Operators already on another initiative this quarter are left out, so reps don't get
 * the same door twice.
 */
function findOperators(db, initiativeId, { perDivision, divisionId } = {}) {
  const ini = loadInitiative(db, initiativeId);
  if (!ini) throw new Error('Initiative not found');
  const seg = segmentByKey(ini.segment);
  if (!seg) throw new Error(`Unknown segment ${ini.segment}`);
  const limit = perDivision || ini.per_division || 50;
  const est = makeEstimator(db);

  const taken = new Set(db.prepare(`SELECT ia.account_id FROM initiative_accounts ia JOIN initiatives i ON i.id = ia.initiative_id
    WHERE i.year = ? AND i.quarter = ? AND i.id != ?`).all(ini.year, ini.quarter, ini.id).map(r => r.account_id));
  const productIds = ini.products.map(p => p.id);
  const alreadyBuying = productIds.length ? db.prepare(`SELECT DISTINCT o.account_id, op.product_id FROM opportunity_products op
    JOIN opportunities o ON o.id = op.opportunity_id
    WHERE o.stage = 'won' AND op.product_id IN (${productIds.map(() => '?').join(',')})`).all(...productIds) : [];
  const buying = new Map();
  for (const r of alreadyBuying) (buying.get(r.account_id) || buying.set(r.account_id, new Set()).get(r.account_id)).add(r.product_id);

  const accounts = db.prepare(`SELECT id, name, type, city, cuisine, segment, menu_text, annual_revenue, unit_count, purchase_potential
    FROM accounts`).all();
  const divs = new Map(db.prepare('SELECT id, name FROM divisions').all().map(d => [d.id, d.name]));

  const scored = [];
  for (const a of accounts) {
    if (taken.has(a.id)) continue;
    const fit = segmentFit(a, seg);
    if (!fit) continue;
    const division_id = defaultDivision(db, a);
    if (divisionId && division_id !== divisionId) continue;

    const dishes = menuDishes(a.menu_text);
    const owned = buying.get(a.id) || new Set();
    const open = ini.products.filter(p => !owned.has(p.id));
    const fits = dishes.length ? open.filter(p => matchProduct(p, dishes).length) : [];
    const pitch = (fits.length ? fits : open).slice(0, 3);
    const est_cases = pitch.reduce((s, p) => s + est.line({ product_id: p.id }, a), 0);
    const size = est.sizeFactor(a); // 0.5x to 2.5x the median operator
    const units = Math.min(10, a.unit_count || 1);

    const score = (fit.level === 'strong' ? 3 : 1.5) + Math.min(4, fits.length) + size + Math.log2(units)
      - (open.length ? 0 : 3);

    const reasons = [fit.why.charAt(0).toUpperCase() + fit.why.slice(1)];
    if (fits.length) reasons.push(`menu fits ${fits.slice(0, 3).map(p => p.name).join(', ')}`);
    if (owned.size) reasons.push(`already buys ${owned.size} of the products`);
    if (a.unit_count > 1) reasons.push(`${a.unit_count} units`);
    if (size >= 1.5) reasons.push('larger than most operators');

    scored.push({
      account_id: a.id, name: a.name, city: a.city, type: a.type, cuisine: a.cuisine,
      division_id, division_name: divs.get(division_id) || null,
      score: Math.round(score * 100) / 100, est_cases, reason: reasons.join(' · '),
    });
  }

  const byDiv = new Map();
  for (const s of scored.sort((x, y) => y.score - x.score || y.est_cases - x.est_cases)) {
    const list = byDiv.get(s.division_id) || byDiv.set(s.division_id, []).get(s.division_id);
    if (list.length < limit) list.push(s);
  }
  return [...byDiv.values()].flat();
}

/** Save picked operators to an initiative (keeps ones already there and their reps). */
function saveAccounts(db, initiativeId, picks) {
  const ins = db.prepare(`INSERT INTO initiative_accounts (initiative_id, account_id, division_id, score, reason, est_cases)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(initiative_id, account_id) DO UPDATE SET score = excluded.score, reason = excluded.reason, est_cases = excluded.est_cases`);
  db.transaction(() => {
    for (const p of picks) ins.run(initiativeId, p.account_id, p.division_id || null, p.score ?? null, p.reason || null, p.est_cases ?? null);
  })();
}

/**
 * Split a division's unassigned accounts evenly among its reps, keeping cities together
 * where possible so each rep's list is drivable. Returns how many were assigned.
 */
function splitEvenly(db, initiativeId, divisionId) {
  const reps = db.prepare(`SELECT id FROM users WHERE role = 'rep' AND division_id = ? ORDER BY name`).all(divisionId).map(r => r.id);
  if (!reps.length) return 0;
  const open = db.prepare(`SELECT ia.id, a.city FROM initiative_accounts ia JOIN accounts a ON a.id = ia.account_id
    WHERE ia.initiative_id = ? AND ia.division_id = ? AND ia.user_id IS NULL ORDER BY a.city, a.name`).all(initiativeId, divisionId);
  const set = db.prepare('UPDATE initiative_accounts SET user_id = ? WHERE id = ?');
  // Walk the list in city order and give each rep a run of it: even counts, nearby doors.
  const base = Math.floor(open.length / reps.length), extra = open.length % reps.length;
  db.transaction(() => {
    let i = 0;
    reps.forEach((rep, k) => {
      const take = base + (k < extra ? 1 : 0);
      for (const row of open.slice(i, i + take)) set.run(rep, row.id);
      i += take;
    });
  })();
  return open.length;
}

/** Accounts on an initiative with rep, account details and their last call this quarter. */
function initiativeAccounts(db, initiativeId, { userId, divisionId } = {}) {
  const ini = db.prepare('SELECT year, quarter FROM initiatives WHERE id = ?').get(initiativeId);
  if (!ini) return [];
  const qStart = `${ini.year}-${String((ini.quarter - 1) * 3 + 1).padStart(2, '0')}-01`;
  const params = [qStart, initiativeId];
  let where = '';
  if (userId) { where += ' AND ia.user_id = ?'; params.push(userId); }
  if (divisionId) { where += ' AND ia.division_id = ?'; params.push(divisionId); }
  return db.prepare(`
    SELECT ia.*, a.name, a.city, a.type, a.cuisine, a.phone, u.name AS rep_name,
      (SELECT MAX(sl.activity_date) FROM sales_logs sl WHERE LOWER(sl.operator_name) = LOWER(a.name)
         AND sl.stage = 'complete' AND sl.activity_date >= ?) AS last_call
    FROM initiative_accounts ia
    JOIN accounts a ON a.id = ia.account_id
    LEFT JOIN users u ON u.id = ia.user_id
    WHERE ia.initiative_id = ?${where}
    ORDER BY ia.score DESC, a.name
  `).all(...params);
}

module.exports = { SEGMENTS, segmentByKey, segmentFit, operatorSegment, suggestProducts, loadInitiative, findOperators, saveAccounts, splitEvenly, initiativeAccounts };
