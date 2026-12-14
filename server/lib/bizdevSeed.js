// Demo data for business development: one business developer and a 2026
// pipeline of manufacturers the agency is courting. The company names are
// made up. Runs on every start but only fills an empty table, so Render's
// wipe-and-reseed always gets the same pipeline. Dates follow the demo year's
// "today" (DEMO_AS_OF overrides, clamped to 2026 like lib/demoYear.js).

const YEAR = 2026;

function chicagoToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date());
}

function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// [company, category, hq, revenue $M, est. agency sales $K, commission %, stage, source,
//  contact, title, last contact (days ago), next step, next step (days from today), close (days from today), notes]
const OPEN = [
  ['Great Lakes Pierogi Co.', 'Frozen ethnic entrees', 'Milwaukee, WI', 38, 1400, 5, 'negotiating', 'Trade show',
    'Anna Kowalczyk', 'VP Foodservice Sales', 3, 'Send redlined rep agreement back to their counsel', 4, 21,
    'Met at the NRA Show. Losing their current Chicago broker at year end. Wants K-12 and C-store focus.'],
  ['Bayou Gold Seafood', 'Breaded & IQF seafood', 'Lafayette, LA', 145, 3000, 4.5, 'negotiating', 'Referral',
    'Remy Thibodeaux', 'National Sales Director', 12, 'Confirm Sysco Chicago slotting before signing', -2, 30,
    'Referred by Sysco seafood buyer. Sticking point is the 4.5% rate on existing house accounts.'],
  ['Prairie Smokehouse Meats', 'Smoked & cured proteins', 'Des Moines, IA', 210, 4200, 4, 'proposal', 'Distributor intro',
    'Dale Hendricks', 'Director of Broker Relations', 6, 'Follow up on proposal and 90-day plan', 2, 45,
    'Bacon, ham and pulled pork. Strong in the Midwest, no coverage in Chicagoland chains yet.'],
  ['Golden Prairie Oils', 'Fryer oils & shortenings', 'Decatur, IL', 320, 5800, 2.5, 'proposal', 'Cold outreach',
    'Megan Stroud', 'Foodservice Channel Manager', 9, 'Price-out the fry-life trial for three QSR accounts', 6, 60,
    'Low rate but big volume. Fry-life demo at Portillo\'s-type accounts would prove it.'],
  ['Sunridge Plant Kitchen', 'Plant-based proteins', 'Boulder, CO', 52, 1600, 6, 'proposal', 'Inbound',
    'Jordan Ellis', 'Head of Sales', 4, 'Line up two college & university tastings', 10, 50,
    'Came in through the website. Growing fast in C&U; wants help with healthcare too.'],
  ['Heartland Potato Growers', 'Frozen potato specialties', 'Idaho Falls, ID', 480, 7500, 3, 'meeting', 'Broker network',
    'Curtis Lund', 'VP Sales, Central Region', 15, 'Second meeting with their regional team in Chicago', 8, 90,
    'Largest prospect by revenue. Currently direct in Chicago; testing whether an agency beats their own reps.'],
  ['Lakeshore Artisan Bakery', 'Par-baked breads & rolls', 'Grand Rapids, MI', 64, 2100, 5, 'meeting', 'Trade show',
    'Sofia Marchetti', 'Foodservice Sales Manager', 8, 'Send sample-room plan and recap deck', 3, 75,
    'Brioche and ciabatta are a fit for our independent and hotel accounts.'],
  ['Harvest Moon Creamery', 'Ice cream & frozen desserts', 'Madison, WI', 27, 900, 6, 'contacted', 'Trade show',
    'Beth Lindqvist', 'Owner', 20, 'Call to set an intro meeting', 1, 120,
    'Family-owned. Interested but cautious; first agency relationship.'],
  ['Casa Verde Foods', 'Tortillas & Mexican sauces', 'San Antonio, TX', 95, 2600, 5, 'contacted', 'Referral',
    'Luis Navarro', 'Director of Foodservice', 11, 'Send agency overview and line card', 5, 110,
    'Referred by a Tier 1 principal. Would fill our Mexican category gap.'],
  ['Copper Kettle Soups', 'Refrigerated soups & bases', 'St. Louis, MO', 19, 750, 6, 'prospecting', 'Cold outreach',
    null, null, null, 'Find the right sales contact', 7, 150,
    'Showed up in several operator menus that Generate Leads pulled.'],
  ['Northwoods Wild Rice & Grains', 'Rice, grains & sides', 'Bemidji, MN', 11, 400, 7, 'prospecting', 'Inbound',
    'Kate Brandvold', 'Co-founder', 25, 'Qualify: can they ship to Chicago distributors?', 14, 160,
    'Small but high margin. Needs distributor setup first.'],
  ['Blue Ridge Beverage Co.', 'Craft sodas & cold brew', 'Asheville, NC', 33, 1100, 5, 'prospecting', 'Trade show',
    'Marcus Hale', 'Sales Director', 30, 'Email after their January price change', 21, 180,
    'Met at the Midwest Foodservice Expo. Bar and café accounts.'],
];

// [company, category, hq, revenue $M, est. agency sales $K, commission %, outcome, date, source, contact, title, reason/notes]
const CLOSED = [
  ['Lakeview Gourmet Sauces', 'Sauces & dressings', 'Chicago, IL', 22, 1200, 6, 'signed', `${YEAR}-03-18`, 'Referral',
    'Grace Okafor', 'CEO', 'Signed a 3-year agreement. Onboarded to the Chicago division in April.'],
  ['Red Barn Poultry', 'Fully cooked chicken', 'Springdale, AR', 175, 3600, 4, 'signed', `${YEAR}-07-09`, 'Trade show',
    'Tom Whitaker', 'VP Foodservice', 'Won against two other agencies. Strong K-12 program.'],
  ['Sweet Fork Patisserie', 'Frozen plated desserts', 'Indianapolis, IN', 14, 650, 7, 'signed', `${YEAR}-10-27`, 'Inbound',
    'Claire Dubois', 'Founder', 'Hotel and banquet focus. First orders shipped in November.'],
  ['Summit Cheese Cooperative', 'Specialty cheese', 'Green Bay, WI', 88, 2200, 4.5, 'lost', `${YEAR}-08-12`, 'Cold outreach',
    'Neil Jorgensen', 'Sales Manager', 'Chose to stay with their current broker.'],
  ['Pacific Rim Noodle Co.', 'Asian noodles & dumplings', 'Los Angeles, CA', 41, 1300, 5, 'lost', `${YEAR}-11-04`, 'Inbound',
    'Helen Park', 'Director of Sales', 'Territory conflict with an existing Tier 1 line.'],
];

function seedBizDev(db, { asOf } = {}) {
  const today = asOf || process.env.DEMO_AS_OF || chicagoToday();
  const AS_OF = today < `${YEAR}-01-31` ? `${YEAR}-01-31` : today > `${YEAR}-12-31` ? `${YEAR}-12-31` : today;

  let bd = db.prepare("SELECT id FROM users WHERE role = 'business_developer' LIMIT 1").get();
  if (!bd) {
    const r = db.prepare(`INSERT INTO users (name, role, email, title) VALUES (?, 'business_developer', ?, ?)`)
      .run('Nina Castellano', 'nina.castellano@jackscrm.com', 'Business Development Director');
    bd = { id: r.lastInsertRowid };
    console.log('[seed] business developer user added');
  }
  if (db.prepare('SELECT 1 FROM bd_prospects LIMIT 1').get()) return;

  const insert = db.prepare(`INSERT INTO bd_prospects
    (company, category, hq_city, website, contact_name, contact_title, contact_email, annual_revenue, est_agency_sales, commission_rate,
     stage, owner_id, source, next_step, next_step_date, expected_close, last_contact_at, signed_at, lost_at, lost_reason, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const email = (contact, company) => contact ? `${contact.split(' ')[0].toLowerCase()}@${slug(company)}.com` : null;

  db.transaction(() => {
    OPEN.forEach(([company, category, hq, revM, salesK, rate, stage, source, contact, title, lastAgo, nextStep, nextIn, closeIn, notes], i) => {
      const created = addDays(AS_OF, -(40 + i * 17));
      insert.run(company, category, hq, `www.${slug(company)}.com`, contact, title, email(contact, company),
        revM * 1e6, salesK * 1e3, rate, stage, bd.id, source, nextStep, addDays(AS_OF, nextIn), addDays(AS_OF, closeIn),
        lastAgo != null ? addDays(AS_OF, -lastAgo) : null, null, null, null, notes, `${created} 15:00:00`, `${AS_OF} 15:00:00`);
    });
    for (const [company, category, hq, revM, salesK, rate, outcome, date, source, contact, title, note] of CLOSED) {
      // With an early DEMO_AS_OF the deal hasn't closed yet: keep it in negotiation.
      const closed = date <= AS_OF;
      const stage = closed ? outcome : 'negotiating';
      insert.run(company, category, hq, `www.${slug(company)}.com`, contact, title, email(contact, company),
        revM * 1e6, salesK * 1e3, rate, stage, bd.id, source, closed ? null : 'Close the agreement', closed ? null : date, date,
        closed ? date : addDays(AS_OF, -5), closed && outcome === 'signed' ? date : null, closed && outcome === 'lost' ? date : null,
        closed && outcome === 'lost' ? note : null, outcome === 'lost' ? null : note,
        `${addDays(date, -120)} 15:00:00`, `${closed ? date : AS_OF} 15:00:00`);
    }
  })();
  console.log(`[seed] ${OPEN.length + CLOSED.length} business development prospects`);
}

module.exports = { seedBizDev };
