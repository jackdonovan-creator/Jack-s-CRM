/**
 * Rough annual-case size of a call: for each product in the bag, what a won
 * deal for that product usually runs (its average yearly quantity on won SKU
 * lines, else its category's, else all won lines'), scaled by the operator's
 * size (annual revenue against the median operator, square-rooted and kept
 * between 0.5x and 2.5x). An estimate to tell big fish from small fish, not a
 * forecast.
 */
function makeEstimator(db) {
  let byProduct = new Map(), byCategory = new Map(), byName = new Map(), overall = 0, medianRevenue = 0;
  const products = new Map();
  try {
    for (const p of db.prepare('SELECT id, name, category FROM products').all()) {
      products.set(p.id, p);
      byName.set(p.name.toLowerCase(), p);
    }
    const lines = db.prepare(`
      SELECT op.product_id, op.quantity FROM opportunity_products op
      JOIN opportunities o ON o.id = op.opportunity_id
      WHERE o.stage = 'won' AND op.quantity > 0
    `).all();
    const add = (map, key, q) => { const e = map.get(key) || { s: 0, n: 0 }; e.s += q; e.n++; map.set(key, e); };
    for (const l of lines) {
      add(byProduct, l.product_id, l.quantity);
      const cat = products.get(l.product_id)?.category;
      if (cat) add(byCategory, cat, l.quantity);
    }
    const avg = e => e.s / e.n;
    byProduct = new Map([...byProduct].map(([k, e]) => [k, avg(e)]));
    byCategory = new Map([...byCategory].map(([k, e]) => [k, avg(e)]));
    overall = lines.length ? lines.reduce((s, l) => s + l.quantity, 0) / lines.length : 0;
    const revs = db.prepare('SELECT annual_revenue FROM accounts WHERE annual_revenue > 0 ORDER BY annual_revenue').all().map(r => r.annual_revenue);
    medianRevenue = revs.length ? revs[Math.floor(revs.length / 2)] : 0;
  } catch (e) { /* tables missing (tests): every estimate is 0 */ }

  function sizeFactor(account) {
    if (!account?.annual_revenue || !medianRevenue) return 1;
    return Math.min(2.5, Math.max(0.5, Math.sqrt(account.annual_revenue / medianRevenue)));
  }

  /** One product line: { product_id?, product_name? } at an account. */
  function line(p, account) {
    const prod = (p.product_id && products.get(p.product_id)) || byName.get(String(p.product_name || p.name || '').toLowerCase());
    const base = (prod && (byProduct.get(prod.id) ?? byCategory.get(prod.category))) ?? overall;
    return Math.round(base * sizeFactor(account));
  }

  return { line, sizeFactor };
}

module.exports = { makeEstimator };
