const express = require('express');
const router = express.Router();
const db = require('../db');

// Which kinds of record each role can find from the top-bar search.
const KINDS_BY_ROLE = {
  office_manager:     ['manufacturer', 'product'],
  warehouse_manager:  ['product'],
  business_developer: ['prospect', 'manufacturer'],
  ceo: ['account', 'contact', 'opportunity', 'manufacturer', 'distributor', 'product', 'prospect'],
};
const DEFAULT_KINDS = ['account', 'contact', 'opportunity', 'manufacturer', 'distributor', 'product'];

const QUERIES = {
  account: `SELECT id, name AS label, TRIM(COALESCE(city,'') || ' ' || COALESCE(state,'')) AS sub
            FROM accounts WHERE name LIKE @q ORDER BY name LIMIT @n`,
  contact: `SELECT c.id, c.first_name || ' ' || c.last_name AS label,
                   TRIM(COALESCE(c.title,'') || CASE WHEN a.name IS NOT NULL THEN ' · ' || a.name ELSE '' END, ' ·') AS sub
            FROM contacts c LEFT JOIN accounts a ON a.id = c.account_id
            WHERE (c.first_name || ' ' || c.last_name) LIKE @q OR c.email LIKE @q
            ORDER BY c.last_name LIMIT @n`,
  opportunity: `SELECT o.id, o.title AS label, a.name AS sub
            FROM opportunities o LEFT JOIN accounts a ON a.id = o.account_id
            WHERE o.title LIKE @q OR a.name LIKE @q ORDER BY o.updated_at DESC LIMIT @n`,
  manufacturer: `SELECT id, name AS label, contact_name AS sub FROM manufacturers
            WHERE name LIKE @q ORDER BY name LIMIT @n`,
  distributor: `SELECT id, name AS label, territory AS sub FROM distributors
            WHERE name LIKE @q ORDER BY name LIMIT @n`,
  product: `SELECT p.id, p.name AS label, TRIM(COALESCE(m.name,'') || CASE WHEN p.sku IS NOT NULL THEN ' · ' || p.sku ELSE '' END, ' ·') AS sub
            FROM products p LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
            WHERE p.name LIKE @q OR p.sku LIKE @q ORDER BY p.name LIMIT @n`,
  prospect: `SELECT id, company AS label, category AS sub FROM bd_prospects
            WHERE company LIKE @q ORDER BY company LIMIT @n`,
};

// Find records whose name matches `term`, limited to the kinds this role works with.
function searchRecords(database, term, role) {
  term = String(term || '').trim();
  if (term.length < 2) return [];
  const kinds = KINDS_BY_ROLE[role] || DEFAULT_KINDS;
  const params = { q: `%${term.replace(/[%_]/g, '')}%`, n: 5 };
  const results = [];
  for (const kind of kinds) {
    try {
      for (const row of database.prepare(QUERIES[kind]).all(params)) results.push({ kind, ...row });
    } catch (e) {
      // A table that doesn't exist yet (e.g. prospects before the seed) just returns nothing.
    }
  }
  // Names that start with what was typed come first; otherwise keep the kind order.
  const lower = term.toLowerCase();
  const starts = r => (String(r.label || '').toLowerCase().startsWith(lower) ? 0 : 1);
  return results.sort((x, y) => starts(x) - starts(y));
}

// GET /api/search?q=...&role=rep  ->  [{ kind, id, label, sub }]
router.get('/', (req, res) => {
  res.json(searchRecords(db, req.query.q, req.query.role));
});

module.exports = router;
module.exports.searchRecords = searchRecords;
