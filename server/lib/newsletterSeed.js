// Demo data for client newsletters: a marketing user, contacts at the demo
// segment operators (they were seeded without any), two sent Kraft Heinz issues
// with their rep follow-ups, and a January Kraft Heinz issue for Mexican kitchens
// waiting as a draft. Runs on every start; only fills an empty newsletters table
// on the demo database.

const nl = require('./newsletters');
const seg = require('./segmentInitiatives');

const FIRST = ['Maria', 'Luis', 'Ana', 'Carlos', 'Sofia', 'Diego', 'Elena', 'Marco', 'Grace', 'Tom', 'Priya', 'Sam', 'Jenna', 'Omar', 'Kate',
  'Victor', 'Rosa', 'Nick', 'Hannah', 'Ben', 'Lucia', 'Andre', 'Tina', 'Paul', 'Megan', 'Jorge', 'Alicia', 'Dan', 'Irene', 'Raj'];
const LAST = ['Garcia', 'Hernandez', 'Rossi', 'Nguyen', 'Kowalski', 'Murphy', 'Lopez', 'Patel', 'Kim', 'Novak', 'Russo', 'Ortiz', 'Brennan',
  'Silva', 'Chen', 'Morales', 'Schmidt', 'Reyes', 'Costa', 'Walsh', 'Ramirez', 'Park', 'Fischer', 'Delgado', 'Moretti'];
const TITLES = ['Owner', 'Chef / Owner', 'General Manager', 'Kitchen Manager', 'Executive Chef', 'Purchasing Manager'];

function rng(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  return { next, pick: arr => arr[Math.floor(next() * arr.length)] };
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24);

function seedNewsletters(db) {
  let mk = db.prepare("SELECT id FROM users WHERE role = 'marketing' LIMIT 1").get();
  if (!mk) {
    mk = { id: db.prepare(`INSERT INTO users (name, role, email, title) VALUES ('Tessa Morgan', 'marketing', 'tessa.morgan@jackscrm.com', 'Marketing Manager')`).run().lastInsertRowid };
    console.log('[seed] marketing user added');
  }
  const isDemo = db.prepare("SELECT 1 FROM accounts WHERE name = 'The Golden Fork'").get();
  if (!isDemo || db.prepare('SELECT 1 FROM newsletters LIMIT 1').get()) return { seeded: false };

  const r = rng(1216);
  // Contacts for operators that have a cuisine but nobody to email. Most were added
  // over the year; a handful in December, so the next issue shows "new since last issue".
  const bare = db.prepare(`SELECT a.id, a.name FROM accounts a WHERE a.cuisine IS NOT NULL AND TRIM(a.cuisine) != ''
    AND NOT EXISTS (SELECT 1 FROM contacts c WHERE c.account_id = a.id) ORDER BY a.id`).all();
  const ins = db.prepare(`INSERT INTO contacts (account_id, first_name, last_name, title, phone, mobile, email, is_primary, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`);
  db.transaction(() => {
    for (const a of bare) {
      if (r.next() < 0.12) continue; // some operators still have no email on file
      const first = r.pick(FIRST), last = r.pick(LAST);
      const month = r.next() < 0.1 ? 12 : 1 + Math.floor(r.next() * 10);
      const created = `2026-${String(month).padStart(2, '0')}-${String(1 + Math.floor(r.next() * 27)).padStart(2, '0')} 15:00:00`;
      const phone = `773-555-${1000 + Math.floor(r.next() * 8999)}`;
      // Most owners gave a cell; derived from the id so the seeded random sequence doesn't shift.
      const mobile = a.id % 5 ? `312-555-${String((a.id * 7919) % 9000 + 1000)}` : null;
      ins.run(a.id, first, last, r.pick(TITLES), phone, mobile, `${first.toLowerCase()}@${slug(a.name)}.com`, created);
    }
  })();

  const kh = db.prepare("SELECT id FROM manufacturers WHERE name = 'Kraft Heinz'").get();
  if (!kh) return { seeded: false };
  const noSend = async () => ({ simulated: true });

  // Two sent issues, each with rep follow-ups, most of which the reps sent.
  const past = [
    { segment: 'pizza', date: '2026-11-10' },
    { segment: 'coffee', date: '2026-10-14' },
  ];
  const run = async () => {
    for (const p of past) {
      const { id } = await nl.draftNewsletter(db, null, { manufacturerId: kh.id, segmentKey: p.segment, sendDate: p.date, userId: mk.id });
      await nl.sendNewsletter(db, id, { send: noSend });
      db.prepare(`UPDATE newsletters SET sent_at = ?, created_at = ?, updated_at = ? WHERE id = ?`).run(`${p.date} 14:00:00`, `${p.date} 09:00:00`, `${p.date} 14:00:00`, id);
      db.prepare('UPDATE newsletter_recipients SET sent_at = ? WHERE newsletter_id = ?').run(`${p.date} 14:00:00`, id);
      const { campaign_id } = await nl.draftRepFollowUps(db, null, id);
      const day = (n) => new Date(Date.parse(`${p.date}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
      for (const e of db.prepare('SELECT id FROM campaign_emails WHERE campaign_id = ?').all(campaign_id)) {
        const x = r.next();
        const gen = `${day(1)} 10:00:00`;
        if (x < 0.72) db.prepare(`UPDATE campaign_emails SET status = 'sent', generated_at = ?, sent_at = ? WHERE id = ?`).run(gen, `${day(2 + Math.floor(r.next() * 6))} 11:00:00`, e.id);
        else if (x < 0.85) db.prepare(`UPDATE campaign_emails SET status = 'discarded', generated_at = ? WHERE id = ?`).run(gen, e.id);
        else db.prepare('UPDATE campaign_emails SET generated_at = ? WHERE id = ?').run(gen, e.id);
      }
      db.prepare(`UPDATE campaigns SET status = 'sent', sent_date = ?, created_at = ? WHERE id = ?`).run(day(2), `${day(1)} 10:00:00`, campaign_id);
    }
    // Jack's example: Kraft Heinz for Mexican restaurants. Q1 2027 has a Mexican
    // initiative (so reps own those operators), and January's issue waits as a draft.
    const iniId = seedMexicanInitiative(db, kh.id);
    const { id } = await nl.draftNewsletter(db, null, { manufacturerId: kh.id, segmentKey: 'mexican', sendDate: '2027-01-12', userId: mk.id });
    nl.updateNewsletter(db, id, { ...MEXICAN_ISSUE, product_ids: iniId ? productIds(db, kh.id, MEXICAN_PRODUCTS) : undefined });

    // A January draft for every other top-10 client, so marketing can flip between them.
    let day = 13;
    for (const c of nl.topClients(db)) {
      if (db.prepare('SELECT 1 FROM newsletters WHERE manufacturer_id = ?').get(c.id)) continue;
      const segmentKey = DEMO_SEGMENT[c.name] || 'coffee';
      await nl.draftNewsletter(db, null, { manufacturerId: c.id, segmentKey, sendDate: `2027-01-${String(day++).padStart(2, '0')}`, userId: mk.id });
    }
  };
  return run().then(() => ({ seeded: true }));
}

// Which segment each demo client's first newsletter goes to (where its line fits and the demo has contacts).
const DEMO_SEGMENT = {
  'Summit Ridge Proteins': 'burgers', 'Verde Valley Produce': 'mexican', 'Blue Harbor Seafood Co.': 'asian',
  'Golden Fields Grain Co.': 'pizza', 'American Dairy Collective': 'italian', 'Pacific Coast Provisions': 'breakfast',
  'Heartland Meat Co.': 'bbq', 'Alpine Foods Corp': 'italian', 'Sunrise Bakery Dist.': 'coffee',
};

const MEXICAN_PRODUCTS = ['Kraft Ranch Dressing 1gal', 'Philadelphia Cream Cheese 3lb'];
const productIds = (db, mId, names) => names.map(n => db.prepare('SELECT id FROM products WHERE manufacturer_id = ? AND name = ?').get(mId, n)?.id).filter(Boolean);

/** Q1 2027 Mexican initiative (Kraft Heinz + American Dairy Collective), split among the reps. */
function seedMexicanInitiative(db, khId) {
  const have = db.prepare("SELECT id FROM initiatives WHERE segment = 'mexican' AND year = 2027 AND quarter = 1").get();
  if (have) return have.id;
  const adc = db.prepare("SELECT id FROM manufacturers WHERE name = 'American Dairy Collective'").get()?.id;
  const cm = db.prepare("SELECT id FROM users WHERE role = 'client_manager' LIMIT 1").get();
  const id = db.prepare(`INSERT INTO initiatives (year, quarter, segment, name, notes, per_division, created_by, created_at)
    VALUES (2027, 1, 'mexican', 'Q1 Mexican', ?, 50, ?, '2026-12-08 10:00:00')`).run(
    'Creamy sauces sell more tacos: chipotle ranch from Kraft Ranch, Philly cream cheese in jalapeño poppers and enchilada sauce; sour cream and cheddar from ADC.',
    cm?.id || null).lastInsertRowid;
  db.prepare('INSERT INTO initiative_clients (initiative_id, manufacturer_id) VALUES (?, ?)').run(id, khId);
  if (adc) db.prepare('INSERT INTO initiative_clients (initiative_id, manufacturer_id) VALUES (?, ?)').run(id, adc);
  const insP = db.prepare('INSERT OR IGNORE INTO initiative_products (initiative_id, product_id) VALUES (?, ?)');
  for (const pid of productIds(db, khId, MEXICAN_PRODUCTS)) insP.run(id, pid);
  if (adc) for (const pid of productIds(db, adc, ['Sour Cream 5lb', 'Cheddar Shredded 5lb'])) insP.run(id, pid);
  seg.saveAccounts(db, id, seg.findOperators(db, id));
  for (const d of db.prepare('SELECT DISTINCT division_id FROM initiative_accounts WHERE initiative_id = ? AND division_id IS NOT NULL').all(id)) {
    seg.splitEvenly(db, id, d.division_id);
  }
  return id;
}

// What the January issue reads like once marketing has worked on the draft.
const MEXICAN_ISSUE = {
  title: 'Kraft Heinz for Mexican kitchens: January',
  subject: 'The sauce that sells the second taco',
  key_message: 'Creamy sauces sell more tacos: chipotle ranch and Philly cream cheese, made in your kitchen in minutes.',
  body: [
    'Hi {{first_name}},',
    '',
    'Guests judge a taco by its sauce. This month we are showing Mexican kitchens two creamy sauces that take five minutes to make and add a dollar to the plate.',
    '',
    'BY THE NUMBERS',
    '5 min | to blend a gallon of chipotle ranch',
    '+$1 | on the plate for a house crema',
    '2 | products, four menu ideas',
    '',
    'THIS MONTH: CHIPOTLE RANCH',
    'One gallon of Kraft Ranch, a few chipotles in adobo and a squeeze of lime. Drizzle it on fish tacos, al pastor or a loaded burrito bowl. It holds all shift and tastes the same on every plate.',
    '',
    'RECIPE: CHIPOTLE RANCH (1 GALLON)',
    '• 1 gal Kraft Ranch Dressing',
    '• 4 chipotles in adobo, plus 2 tbsp of the sauce',
    '• Juice of 2 limes',
    '• ½ cup chopped cilantro',
    '1. Blend the chipotles and adobo with a cup of the ranch until smooth.',
    '2. Whisk it back into the gallon with the lime and cilantro.',
    '3. Hold cold in squeeze bottles and use it all shift.',
    '',
    'ON TREND: WHAT MEXICAN MENUS ARE ADDING',
    'Birria | Slow-braised beef with consommé for dipping, now showing up in ramen, pizza and grilled cheese. | Philly cream cheese makes the quesabirria melt.',
    'Street corn | Elote flavors on fries, salads and dips. | Kraft Ranch with chili and lime is your elote drizzle.',
    'Swicy | Sweet and spicy together: hot honey, mango-habanero, chamoy. | Ranch cools it down as a dip.',
    'House cremas | Guests pay more for a sauce they cannot get at home. | Chipotle ranch is a house crema in five minutes.',
    '',
    'MENU IDEA: JALAPEÑO POPPERS AND CREAMY ENCHILADAS',
    'Philadelphia Cream Cheese with cheddar and diced jalapeño makes a popper that fries clean and never weeps. Whisk a pound into your green enchilada sauce and it turns silky without breaking.',
    '',
    'FEATURED PRODUCTS',
    '• Kraft Ranch Dressing, 1 gal',
    '• Philadelphia Cream Cheese, 3 lb',
    '',
    'WANT TO TRY IT?',
    'Reply to this email or ask {{rep_name}}, your rep, for samples and the recipe cards. We will bring them by.',
    '',
    'Kraft Heinz foodservice team',
  ].join('\n'),
};

module.exports = { seedNewsletters };
