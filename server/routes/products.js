const express = require('express');
const router = express.Router();
const db = require('../db');

// GET all products
router.get('/', (req, res) => {
  const { search, category, active, manufacturer_id } = req.query;
  let query = `
    SELECT p.*, m.name as manufacturer_name
    FROM products p
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE 1=1
  `;
  const params = [];

  if (search) {
    query += ` AND (p.name LIKE ? OR p.description LIKE ? OR p.sku LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (category) {
    query += ` AND p.category = ?`;
    params.push(category);
  }
  if (active !== undefined) {
    query += ` AND p.active = ?`;
    params.push(active === 'true' ? 1 : 0);
  }
  if (manufacturer_id) {
    query += ` AND p.manufacturer_id = ?`;
    params.push(manufacturer_id);
  }

  query += ` ORDER BY m.name, p.category, p.name`;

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
  const product = db.prepare(`
    SELECT p.*, m.name as manufacturer_name
    FROM products p LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE p.id = ?
  `).get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  res.json(product);
});

// POST create product
router.post('/', (req, res) => {
  const { name, category, sku, description, unit, pack_size, list_price, cost, active, manufacturer_id } = req.body;
  if (!name || !category) return res.status(400).json({ error: 'Name and category are required' });

  const result = db.prepare(`
    INSERT INTO products (name, category, sku, description, unit, pack_size, list_price, cost, active, manufacturer_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name, category, sku || null, description || null, unit || 'case', pack_size || null,
         list_price || null, cost || null, active !== false ? 1 : 0, manufacturer_id || null);

  const product = db.prepare(`
    SELECT p.*, m.name as manufacturer_name FROM products p
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id WHERE p.id = ?
  `).get(result.lastInsertRowid);
  res.status(201).json(product);
});

// PUT update product
router.put('/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const { name, category, sku, description, unit, pack_size, list_price, cost, active, manufacturer_id } = req.body;

  db.prepare(`
    UPDATE products SET
      name = ?, category = ?, sku = ?, description = ?, unit = ?, pack_size = ?,
      list_price = ?, cost = ?, active = ?, manufacturer_id = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name || product.name, category || product.category,
    sku !== undefined ? sku : product.sku,
    description !== undefined ? description : product.description,
    unit || product.unit,
    pack_size !== undefined ? pack_size : product.pack_size,
    list_price !== undefined ? list_price : product.list_price,
    cost !== undefined ? cost : product.cost,
    active !== undefined ? (active ? 1 : 0) : product.active,
    manufacturer_id !== undefined ? manufacturer_id : product.manufacturer_id,
    req.params.id
  );

  res.json(db.prepare(`
    SELECT p.*, m.name as manufacturer_name FROM products p
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id WHERE p.id = ?
  `).get(req.params.id));
});

// DELETE product
router.delete('/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
