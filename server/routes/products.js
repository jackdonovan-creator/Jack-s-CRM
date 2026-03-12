const express = require('express');
const router = express.Router();
const db = require('../db');

// GET all products
router.get('/', (req, res) => {
  const { search, category, active } = req.query;
  let query = `SELECT * FROM products WHERE 1=1`;
  const params = [];

  if (search) {
    query += ` AND (name LIKE ? OR description LIKE ? OR sku LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (category) {
    query += ` AND category = ?`;
    params.push(category);
  }
  if (active !== undefined) {
    query += ` AND active = ?`;
    params.push(active === 'true' ? 1 : 0);
  }

  query += ` ORDER BY category, name`;

  const products = db.prepare(query).all(...params);
  res.json(products);
});

// GET categories
router.get('/categories', (req, res) => {
  const categories = db.prepare('SELECT DISTINCT category FROM products ORDER BY category').all();
  res.json(categories.map(r => r.category));
});

// GET single product
router.get('/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  res.json(product);
});

// POST create product
router.post('/', (req, res) => {
  const { name, category, sku, description, unit, list_price, cost, active } = req.body;
  if (!name || !category) return res.status(400).json({ error: 'Name and category are required' });

  const result = db.prepare(`
    INSERT INTO products (name, category, sku, description, unit, list_price, cost, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name, category, sku, description, unit || 'case', list_price || null, cost || null, active !== false ? 1 : 0);

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(product);
});

// PUT update product
router.put('/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const { name, category, sku, description, unit, list_price, cost, active } = req.body;

  db.prepare(`
    UPDATE products SET
      name = ?, category = ?, sku = ?, description = ?, unit = ?,
      list_price = ?, cost = ?, active = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name || product.name, category || product.category,
    sku !== undefined ? sku : product.sku,
    description !== undefined ? description : product.description,
    unit || product.unit,
    list_price !== undefined ? list_price : product.list_price,
    cost !== undefined ? cost : product.cost,
    active !== undefined ? (active ? 1 : 0) : product.active,
    req.params.id
  );

  res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id));
});

// DELETE product
router.delete('/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
