/**
 * "Also bring up" ideas for a planned call: products from the agency's other
 * manufacturers that match something on the operator's menu and that nobody has
 * shown this operator before. Fries on the menu and no record of showing fries
 * means fries are worth bringing.
 */

// Words that say nothing about what a dish or product is.
const GENERIC = new Set(`
  and with the for our house style fresh frozen whole sliced diced boneless skinless
  assorted classic premium select choice usda large small jumbo mini case pack tray
  bag box can gal lb oz ct bulk blend mix organic natural sauce served side plate
  special daily grilled fried roasted baked hand made topped`.split(/\s+/).filter(Boolean));

function stem(w) {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && w.endsWith('oes')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

function words(text) {
  return String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/)
    .filter(w => w.length >= 3 && !GENERIC.has(w)).map(stem).filter(w => !GENERIC.has(w));
}

/** The menu split into dishes, each with its words, so a match can quote the dish. */
function menuDishes(menu) {
  return String(menu || '').split(/[,;\n•]|\.\s/).map(d => d.trim().replace(/\.$/, '')).filter(Boolean)
    .map(text => ({ text, words: new Set(words(text)) }));
}

/** Score one product against the menu: which dishes share a word with its name. */
function matchProduct(product, dishes) {
  const pw = [...new Set(words(product.name))];
  const hits = [];
  for (const d of dishes) {
    const shared = pw.filter(w => d.words.has(w));
    if (shared.length) hits.push({ dish: d.text, shared });
  }
  return hits;
}

function callIdeas(db, { operatorName, menu, showingNames = [], excludeProductIds = [], limit = 3, perManufacturer = 2 }) {
  const dishes = menuDishes(menu);
  if (!dishes.length) return { ideas: [], reason: 'no_menu' };
  const onCall = new Set(showingNames.map(n => n.toLowerCase()));
  const excluded = new Set(excludeProductIds.map(Number));

  // Products already shown to this operator on any call, whatever the result.
  const shownBefore = new Set(db.prepare(`
    SELECT LOWER(slp.product_name) AS n FROM sales_logs sl
    JOIN sales_log_clients slc ON slc.sales_log_id = sl.id
    JOIN sales_log_products slp ON slp.client_id = slc.id
    WHERE LOWER(sl.operator_name) = LOWER(?)
  `).all(operatorName).map(r => r.n));

  const catalog = db.prepare(`
    SELECT p.id, p.name, p.category, m.id AS manufacturer_id, m.name AS manufacturer, m.tier
    FROM products p JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE p.active = 1 AND m.active = 1
  `).all();

  const TIER_RANK = { KH: 0, 1: 1, 2: 2, 3: 3 };
  const byMfr = new Map();
  for (const p of catalog) {
    if (onCall.has(p.manufacturer.toLowerCase()) || excluded.has(p.id) || shownBefore.has(p.name.toLowerCase())) continue;
    const hits = matchProduct(p, dishes);
    if (!hits.length) continue;
    hits.sort((a, b) => b.shared.length - a.shared.length);
    const score = hits[0].shared.length; // "chicken thigh" for "mole chicken thighs" beats "chicken" alone
    const e = byMfr.get(p.manufacturer_id) || { manufacturer_id: p.manufacturer_id, manufacturer: p.manufacturer, tier: p.tier, products: [], score: 0 };
    e.products.push({ product_id: p.id, name: p.name, category: p.category, dish: hits[0].dish, score });
    e.score = Math.max(e.score, score);
    byMfr.set(p.manufacturer_id, e);
  }

  const ideas = [...byMfr.values()]
    .map(e => {
      e.products.sort((a, b) => b.score - a.score);
      e.products = e.products.filter(p => p.score === e.score).slice(0, perManufacturer);
      const dishes = [...new Set(e.products.map(p => p.dish))];
      return {
        manufacturer_id: e.manufacturer_id, manufacturer: e.manufacturer, tier: e.tier,
        products: e.products.map(({ score, ...p }) => p),
        why: `Menu has ${dishes.map(d => `"${d}"`).join(' and ')}, and we've never shown them ${e.products.map(p => p.name).join(' or ')}.`,
        score: e.score,
      };
    })
    .sort((a, b) => b.score - a.score || (TIER_RANK[a.tier] ?? 9) - (TIER_RANK[b.tier] ?? 9))
    .slice(0, limit)
    .map(({ score, ...i }) => i);
  return { ideas, reason: ideas.length ? null : 'no_match' };
}

module.exports = { callIdeas, menuDishes, matchProduct, words };
