const express = require('express');
const router = express.Router();
const db = require('../db');
const {
  LOCATIONS, ORDER_APPROVER_ROLES, REGISTRY_ROLES, SHIP_TO,
  locationForCategory, shortfalls, orderEmail, consolidate, consolidatedEmail,
} = require('../lib/samples');
const { runWalkthrough, MAX_FRAMES } = require('../lib/warehouseWalkthrough');
const { sendMail } = require('../lib/mailer');

// ── Helpers ─────────────────────────────────────────────────────────────────

const getUser = (id) => (id ? db.prepare('SELECT id, name, role, email, title FROM users WHERE id = ?').get(id) : null);

function requireRole(req, res, roles, what) {
  const user = getUser(req.body?.user_id || req.body?.approver_id || req.query.user_id);
  if (!user) { res.status(400).json({ error: 'user_id is required' }); return null; }
  if (!roles.includes(user.role)) { res.status(403).json({ error: `Only the office manager or a manager can ${what}.` }); return null; }
  return user;
}

const int = (v, d = 0) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : d; };

// Units on open (sent, not yet received) orders, per registry item.
function onOrderByItem() {
  const rows = db.prepare(`
    SELECT l.item_id, SUM(l.qty - l.received_qty) AS qty
    FROM sample_order_lines l JOIN sample_orders o ON o.id = l.order_id
    WHERE o.status IN ('requested','ordered') AND l.item_id IS NOT NULL
    GROUP BY l.item_id
  `).all();
  return Object.fromEntries(rows.map(r => [r.item_id, r.qty]));
}

function listItems({ location, baseline, includeInactive } = {}) {
  let q = `SELECT si.*, m.name AS manufacturer_name, p.category
    FROM sample_items si
    LEFT JOIN manufacturers m ON m.id = si.manufacturer_id
    LEFT JOIN products p ON p.id = si.product_id
    WHERE 1=1`;
  const params = [];
  if (!includeInactive) q += ' AND si.active = 1';
  if (location) { q += ' AND si.location = ?'; params.push(location); }
  if (baseline) q += ' AND si.par_qty > 0';
  q += ' ORDER BY si.location, m.name, si.name';
  const onOrder = onOrderByItem();
  return db.prepare(q).all(...params).map(i => ({ ...i, on_order: onOrder[i.id] || 0 }));
}

function getItem(id) {
  return listItems({ includeInactive: true }).find(i => i.id === Number(id));
}

function writeLog({ itemId, action, change, qtyAfter, userId, accountId, orderId, walkthroughId, note }) {
  db.prepare(`INSERT INTO sample_log (item_id, action, change, qty_after, user_id, account_id, order_id, walkthrough_id, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(itemId, action, change, qtyAfter, userId || null, accountId || null, orderId || null, walkthroughId || null, note || null);
}

function setQty(itemId, qty) {
  db.prepare(`UPDATE sample_items SET qty_on_hand = ?, updated_at = datetime('now') WHERE id = ?`).run(qty, itemId);
}

function getOrder(id) {
  const o = db.prepare(`
    SELECT o.*, m.name AS manufacturer_name, m.contact_name AS mfr_contact_name, m.contact_email AS mfr_contact_email,
      u.name AS requested_by_name, u.role AS requested_by_role, a.name AS account_name,
      par.status AS parent_status, par.sent_at AS parent_sent_at, par.to_name AS parent_to_name
    FROM sample_orders o
    JOIN manufacturers m ON m.id = o.manufacturer_id
    LEFT JOIN sample_orders par ON par.id = o.consolidated_into
    LEFT JOIN users u ON u.id = o.requested_by
    LEFT JOIN accounts a ON a.id = o.account_id
    WHERE o.id = ?
  `).get(id);
  if (!o) return null;
  o.lines = db.prepare(`
    SELECT l.*, si.location, si.unit, COALESCE(si.sku, p.sku) AS sku
    FROM sample_order_lines l
    LEFT JOIN sample_items si ON si.id = l.item_id
    LEFT JOIN products p ON p.id = l.product_id
    WHERE l.order_id = ? ORDER BY l.id
  `).all(id);
  return o;
}

// The office manager signs sample orders; fall back to whoever asked.
function senderName(order) {
  if (process.env.SAMPLE_ORDER_SENDER_NAME) return process.env.SAMPLE_ORDER_SENDER_NAME;
  const om = db.prepare(`SELECT name FROM users WHERE role = 'office_manager' ORDER BY id LIMIT 1`).get();
  return om?.name || order.requested_by_name || 'The sales team';
}

function draftEmail(orderId) {
  const o = getOrder(orderId);
  const mfr = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(o.manufacturer_id);
  const { subject, body } = orderEmail({
    manufacturer: mfr,
    lines: o.lines,
    accountName: o.account_name,
    neededBy: o.needed_by,
    note: o.note,
    senderName: senderName(o),
    shipTo: SHIP_TO,
  });
  db.prepare(`UPDATE sample_orders SET to_name = ?, to_email = ?, subject = ?, body = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(mfr.contact_name || null, mfr.contact_email || null, subject, body, orderId);
}

async function sendOrder(orderId, approver) {
  const o = getOrder(orderId);
  if (!o.to_email || !o.to_email.includes('@')) {
    const err = new Error(`Add the ${o.manufacturer_name} rep's email address before sending.`);
    err.status = 400;
    throw err;
  }
  const { simulated } = await sendMail({ to: o.to_email, subject: o.subject, text: o.body });
  db.prepare(`UPDATE sample_orders SET status = 'ordered', sent_at = datetime('now'), send_simulated = ?,
      approved_by = ?, approved_by_name = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(simulated ? 1 : 0, approver?.id || null, approver?.name || 'Automatic', orderId);
  return getOrder(orderId);
}

/**
 * Create one order (one manufacturer) with its lines and draft the email.
 * lines: [{ item_id? , product_id?, name?, qty }]
 */
function createOrder({ manufacturerId, requestedBy, accountId, neededBy, note, lines, source = 'manual', walkthroughId = null }) {
  const clean = [];
  for (const l of lines || []) {
    const qty = int(l.qty);
    if (qty <= 0) continue;
    if (l.item_id) {
      const item = db.prepare('SELECT * FROM sample_items WHERE id = ?').get(l.item_id);
      if (item) { clean.push({ item_id: item.id, product_id: item.product_id, name: item.name, qty }); continue; }
    }
    if (l.product_id) {
      const p = db.prepare('SELECT * FROM products WHERE id = ?').get(l.product_id);
      if (p) {
        const item = db.prepare('SELECT id FROM sample_items WHERE product_id = ? AND active = 1').get(p.id);
        clean.push({ item_id: item?.id || null, product_id: p.id, name: p.name, qty });
        continue;
      }
    }
    if (String(l.name || '').trim()) clean.push({ item_id: null, product_id: null, name: String(l.name).trim(), qty });
  }
  if (!clean.length) { const e = new Error('Add at least one product with a quantity.'); e.status = 400; throw e; }

  const id = db.transaction(() => {
    const r = db.prepare(`INSERT INTO sample_orders (manufacturer_id, requested_by, account_id, needed_by, note, source, walkthrough_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(manufacturerId, requestedBy || null, accountId || null, neededBy || null, note || null, source, walkthroughId);
    const ins = db.prepare('INSERT INTO sample_order_lines (order_id, item_id, product_id, name, qty) VALUES (?, ?, ?, ?, ?)');
    for (const l of clean) ins.run(r.lastInsertRowid, l.item_id, l.product_id, l.name, l.qty);
    return r.lastInsertRowid;
  })();
  draftEmail(id);
  return id;
}

// ── Registry ────────────────────────────────────────────────────────────────

router.get('/items', (req, res) => {
  res.json(listItems({ location: req.query.location, baseline: req.query.baseline === '1' }));
});

router.post('/items', (req, res) => {
  const user = requireRole(req, res, REGISTRY_ROLES, 'change the sample registry');
  if (!user) return;
  const b = req.body;
  let { name, manufacturer_id, sku, location, unit } = b;
  let product = null;
  if (b.product_id) {
    product = db.prepare('SELECT * FROM products WHERE id = ?').get(b.product_id);
    if (!product) return res.status(400).json({ error: 'Product not found' });
    const dup = db.prepare('SELECT id FROM sample_items WHERE product_id = ? AND active = 1').get(product.id);
    if (dup) return res.status(400).json({ error: `${product.name} is already in the registry.` });
    name = name || product.name;
    manufacturer_id = manufacturer_id || product.manufacturer_id;
    sku = sku || product.sku;
    unit = unit || product.unit;
    location = location || locationForCategory(product.category);
  }
  if (!String(name || '').trim()) return res.status(400).json({ error: 'Name is required' });
  if (location && !LOCATIONS.includes(location)) return res.status(400).json({ error: 'Location must be freezer, fridge or warehouse' });
  const qty = Math.max(0, int(b.qty_on_hand));
  const r = db.prepare(`INSERT INTO sample_items (product_id, manufacturer_id, name, sku, location, unit, qty_on_hand, par_qty, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(product?.id || null, manufacturer_id || null, String(name).trim(), sku || null, location || 'warehouse',
      unit || 'case', qty, Math.max(0, int(b.par_qty)), b.notes || null);
  writeLog({ itemId: r.lastInsertRowid, action: 'added', change: qty, qtyAfter: qty, userId: user.id, note: 'Added to registry' });
  res.status(201).json(getItem(r.lastInsertRowid));
});

// Edit details or the baseline (par). Quantities change only through /adjust so they're logged.
router.patch('/items/:id', (req, res) => {
  const user = requireRole(req, res, REGISTRY_ROLES, 'change the sample registry');
  if (!user) return;
  const item = db.prepare('SELECT * FROM sample_items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  const b = req.body;
  if (b.location && !LOCATIONS.includes(b.location)) return res.status(400).json({ error: 'Location must be freezer, fridge or warehouse' });
  db.prepare(`UPDATE sample_items SET name = ?, location = ?, unit = ?, par_qty = ?, notes = ?, active = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(
      b.name ?? item.name, b.location ?? item.location, b.unit ?? item.unit,
      'par_qty' in b ? Math.max(0, int(b.par_qty)) : item.par_qty,
      b.notes ?? item.notes, 'active' in b ? (b.active ? 1 : 0) : item.active, item.id,
    );
  res.json(getItem(item.id));
});

// Log a change: received / pulled move by qty; counted / adjusted set the new total.
router.post('/items/:id/adjust', (req, res) => {
  const user = getUser(req.body?.user_id);
  if (!user) return res.status(400).json({ error: 'user_id is required' });
  const item = db.prepare('SELECT * FROM sample_items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  const { action, account_id, note } = req.body;
  const qty = int(req.body.qty, NaN);
  if (!['received', 'pulled', 'counted', 'adjusted'].includes(action)) return res.status(400).json({ error: 'Unknown action' });
  // Reps may pull samples for a call; everything else is the office manager's job.
  if (action !== 'pulled' && !REGISTRY_ROLES.includes(user.role)) {
    return res.status(403).json({ error: 'Only the office manager or a manager can change counts.' });
  }
  if (!Number.isFinite(qty) || qty < 0) return res.status(400).json({ error: 'Enter a quantity of 0 or more.' });
  let after;
  if (action === 'received') after = item.qty_on_hand + qty;
  else if (action === 'pulled') {
    if (qty > item.qty_on_hand) return res.status(400).json({ error: `Only ${item.qty_on_hand} in house.` });
    after = item.qty_on_hand - qty;
  } else after = qty;
  db.transaction(() => {
    setQty(item.id, after);
    writeLog({ itemId: item.id, action, change: after - item.qty_on_hand, qtyAfter: after, userId: user.id, accountId: account_id, note });
  })();
  res.json(getItem(item.id));
});

router.get('/log', (req, res) => {
  const params = [];
  let q = `SELECT l.*, si.name AS item_name, si.location, si.unit, u.name AS user_name, a.name AS account_name
    FROM sample_log l
    JOIN sample_items si ON si.id = l.item_id
    LEFT JOIN users u ON u.id = l.user_id
    LEFT JOIN accounts a ON a.id = l.account_id
    WHERE 1=1`;
  if (req.query.item_id) { q += ' AND l.item_id = ?'; params.push(req.query.item_id); }
  if (req.query.location) { q += ' AND si.location = ?'; params.push(req.query.location); }
  q += ' ORDER BY l.created_at DESC, l.id DESC LIMIT ?';
  params.push(Math.min(500, int(req.query.limit, 100)));
  res.json(db.prepare(q).all(...params));
});

// ── Orders ──────────────────────────────────────────────────────────────────

router.get('/orders', (req, res) => {
  const params = [];
  let q = 'SELECT id FROM sample_orders WHERE 1=1';
  if (req.query.status) {
    const s = String(req.query.status).split(',');
    q += ` AND status IN (${s.map(() => '?').join(',')})`;
    params.push(...s);
  }
  if (req.query.requested_by) { q += ' AND requested_by = ?'; params.push(req.query.requested_by); }
  q += " ORDER BY CASE status WHEN 'requested' THEN 0 WHEN 'merged' THEN 1 WHEN 'ordered' THEN 1 ELSE 2 END, created_at DESC, id DESC LIMIT 200";
  res.json(db.prepare(q).all(...params).map(r => getOrder(r.id)));
});

router.get('/orders/:id', (req, res) => {
  const o = getOrder(req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  res.json(o);
});

router.post('/orders', (req, res) => {
  const b = req.body || {};
  const user = getUser(b.user_id);
  if (!user) return res.status(400).json({ error: 'user_id is required' });
  const mfr = b.manufacturer_id && db.prepare('SELECT id FROM manufacturers WHERE id = ?').get(b.manufacturer_id);
  if (!mfr) return res.status(400).json({ error: 'Choose a manufacturer' });
  try {
    const id = createOrder({
      manufacturerId: mfr.id, requestedBy: user.id, accountId: b.account_id || null,
      neededBy: /^\d{4}-\d{2}-\d{2}$/.test(b.needed_by || '') ? b.needed_by : null,
      note: String(b.note || '').trim() || null, lines: b.lines,
    });
    // Requests wait for the office manager, who sends one combined order per manufacturer.
    res.status(201).json(getOrder(id));
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.put('/orders/:id', (req, res) => {
  const o = getOrder(req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  if (o.status !== 'requested') return res.status(400).json({ error: 'This order was already sent.' });
  const b = req.body || {};
  db.prepare(`UPDATE sample_orders SET to_name = ?, to_email = ?, subject = ?, body = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(b.to_name ?? o.to_name, b.to_email ?? o.to_email, b.subject ?? o.subject, b.body ?? o.body, o.id);
  res.json(getOrder(o.id));
});

router.post('/orders/:id/send', async (req, res) => {
  const approver = requireRole(req, res, ORDER_APPROVER_ROLES, 'send sample orders');
  if (!approver) return;
  const o = getOrder(req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  if (o.status !== 'requested') return res.status(400).json({ error: 'This order was already sent.' });
  try {
    res.json(await sendOrder(o.id, approver));
  } catch (err) {
    res.status(err.status || 500).json({ error: err.status ? err.message : `Email failed: ${err.message}` });
  }
});

// Mark received: adds what arrived to the registry, creating items the registry didn't have.
router.post('/orders/:id/receive', (req, res) => {
  const user = requireRole(req, res, REGISTRY_ROLES, 'receive samples');
  if (!user) return;
  const o = getOrder(req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  if (o.status !== 'ordered') return res.status(400).json({ error: 'Only sent orders can be received.' });
  const given = Object.fromEntries((req.body.lines || []).map(l => [Number(l.line_id), int(l.received_qty)]));
  db.transaction(() => {
    for (const line of o.lines) {
      const got = Math.max(0, line.id in given ? given[line.id] : line.qty);
      if (!got) continue;
      let itemId = line.item_id;
      if (!itemId) {
        const p = line.product_id ? db.prepare('SELECT * FROM products WHERE id = ?').get(line.product_id) : null;
        itemId = db.prepare(`INSERT INTO sample_items (product_id, manufacturer_id, name, sku, location, unit, qty_on_hand, par_qty)
          VALUES (?, ?, ?, ?, ?, ?, 0, 0)`)
          .run(p?.id || null, o.manufacturer_id, line.name, p?.sku || null, locationForCategory(p?.category), p?.unit || 'case').lastInsertRowid;
        db.prepare('UPDATE sample_order_lines SET item_id = ? WHERE id = ?').run(itemId, line.id);
      }
      const item = db.prepare('SELECT qty_on_hand FROM sample_items WHERE id = ?').get(itemId);
      setQty(itemId, item.qty_on_hand + got);
      writeLog({ itemId, action: 'received', change: got, qtyAfter: item.qty_on_hand + got, userId: user.id, accountId: o.account_id, orderId: o.id, note: `Order #${o.id} from ${o.manufacturer_name}` });
      db.prepare('UPDATE sample_order_lines SET received_qty = ? WHERE id = ?').run(got, line.id);
    }
    // Requests folded into this order arrived with it.
    db.prepare(`UPDATE sample_orders SET status = 'received', received_at = datetime('now'), updated_at = datetime('now') WHERE id = ? OR consolidated_into = ?`).run(o.id, o.id);
  })();
  res.json(getOrder(o.id));
});

router.post('/orders/:id/cancel', (req, res) => {
  const user = getUser(req.body?.user_id);
  if (!user) return res.status(400).json({ error: 'user_id is required' });
  const o = getOrder(req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  if (!['requested', 'ordered'].includes(o.status)) return res.status(400).json({ error: 'This order is already closed.' });
  if (o.requested_by !== user.id && !ORDER_APPROVER_ROLES.includes(user.role)) {
    return res.status(403).json({ error: 'Only the person who asked or the office manager can cancel this.' });
  }
  db.prepare(`UPDATE sample_orders SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`).run(o.id);
  res.json(getOrder(o.id));
});

// ── Consolidated orders (office manager) ────────────────────────────────────
// Reps' requests wait here; the office manager sends one order per manufacturer
// that covers every open request plus the standing order (whatever brings the
// baseline back up, less what's already been sent for).

// Units already sent for, per item, that restock the room (not ones asked for an account).
function sentForStock() {
  const rows = db.prepare(`
    SELECT l.item_id, SUM(CASE
        WHEN o.source = 'consolidated' THEN l.standing_qty
        WHEN o.source = 'walkthrough' OR o.account_id IS NULL THEN l.qty
        ELSE 0 END) AS qty
    FROM sample_order_lines l JOIN sample_orders o ON o.id = l.order_id
    WHERE o.status = 'ordered' AND l.item_id IS NOT NULL
    GROUP BY l.item_id
  `).all();
  return Object.fromEntries(rows.map(r => [r.item_id, r.qty]));
}

function consolidatedFor(manufacturerId, standingOverrides = null) {
  const mfr = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(manufacturerId);
  if (!mfr) return null;
  const sent = sentForStock();
  const items = db.prepare('SELECT * FROM sample_items WHERE active = 1 AND manufacturer_id = ?').all(manufacturerId)
    .map(i => ({ ...i, sent_qty: sent[i.id] || 0 }));
  const requests = db.prepare(`
    SELECT l.order_id, l.item_id, l.product_id, l.name, l.qty, COALESCE(si.sku, p.sku) AS sku, COALESCE(si.unit, p.unit) AS unit,
      o.source, o.needed_by, u.name AS requested_by_name, a.name AS account_name
    FROM sample_order_lines l
    JOIN sample_orders o ON o.id = l.order_id
    LEFT JOIN sample_items si ON si.id = l.item_id
    LEFT JOIN products p ON p.id = l.product_id
    LEFT JOIN users u ON u.id = o.requested_by
    LEFT JOIN accounts a ON a.id = o.account_id
    WHERE o.status = 'requested' AND o.manufacturer_id = ?
    ORDER BY o.created_at
  `).all(manufacturerId);
  let lines = consolidate(items, requests);
  if (standingOverrides) {
    lines = lines.map(l => (l.key in standingOverrides ? { ...l, standing_qty: Math.max(0, int(standingOverrides[l.key])) } : l))
      .map(l => ({ ...l, total: l.standing_qty + l.requested_qty }));
  }
  const requestIds = [...new Set(requests.map(r => r.order_id))];
  const neededBy = requests.map(r => r.needed_by).filter(Boolean).sort()[0] || null;
  const toSend = lines.filter(l => l.total > 0);
  const email = consolidatedEmail({
    manufacturer: mfr,
    lines: toSend.map(l => ({ ...l, qty: l.total, accounts: l.requests.map(r => r.account_name) })),
    senderName: senderName({}), shipTo: SHIP_TO, neededBy,
  });
  return {
    manufacturer_id: mfr.id, manufacturer_name: mfr.name, to_name: mfr.contact_name, to_email: mfr.contact_email,
    lines, request_ids: requestIds, needed_by: neededBy,
    standing_units: lines.reduce((s, l) => s + l.standing_qty, 0),
    requested_units: lines.reduce((s, l) => s + l.requested_qty, 0),
    ...email,
  };
}

router.get('/consolidated', (req, res) => {
  const ids = new Set([
    ...db.prepare(`SELECT DISTINCT manufacturer_id AS id FROM sample_orders WHERE status = 'requested'`).all().map(r => r.id),
    ...db.prepare(`SELECT DISTINCT manufacturer_id AS id FROM sample_items WHERE active = 1 AND par_qty > qty_on_hand AND manufacturer_id IS NOT NULL`).all().map(r => r.id),
  ]);
  const list = [...ids].map(id => consolidatedFor(id)).filter(c => c && c.lines.length)
    // Manufacturers with reps waiting come first.
    .sort((a, b) => b.requested_units - a.requested_units || a.manufacturer_name.localeCompare(b.manufacturer_name));
  res.json(list);
});

// Same order with the office manager's standing quantities, to refresh the email preview.
router.post('/consolidated/:manufacturerId/preview', (req, res) => {
  const c = consolidatedFor(req.params.manufacturerId, req.body?.standing || null);
  if (!c) return res.status(404).json({ error: 'Manufacturer not found' });
  res.json(c);
});

// Body: { approver_id, standing: { [line key]: qty }, to_name, to_email, subject, body }
router.post('/consolidated/:manufacturerId/send', async (req, res) => {
  const approver = requireRole(req, res, ORDER_APPROVER_ROLES, 'send sample orders');
  if (!approver) return;
  const c = consolidatedFor(req.params.manufacturerId, req.body.standing || null);
  if (!c) return res.status(404).json({ error: 'Manufacturer not found' });
  const lines = c.lines.filter(l => l.total > 0);
  if (!lines.length) return res.status(400).json({ error: 'Nothing to order.' });
  const toEmail = String(req.body.to_email ?? c.to_email ?? '').trim();
  if (!toEmail.includes('@')) return res.status(400).json({ error: `Add the ${c.manufacturer_name} rep's email address before sending.` });
  const parentId = db.transaction(() => {
    const id = db.prepare(`INSERT INTO sample_orders (manufacturer_id, requested_by, needed_by, source, to_name, to_email, subject, body)
      VALUES (?, ?, ?, 'consolidated', ?, ?, ?, ?)`)
      .run(c.manufacturer_id, approver.id, c.needed_by, req.body.to_name ?? c.to_name, toEmail, req.body.subject || c.subject, req.body.body || c.body).lastInsertRowid;
    const ins = db.prepare('INSERT INTO sample_order_lines (order_id, item_id, product_id, name, qty, standing_qty) VALUES (?, ?, ?, ?, ?, ?)');
    for (const l of lines) ins.run(id, l.item_id, l.product_id, l.name, l.total, l.standing_qty);
    if (c.request_ids.length) {
      db.prepare(`UPDATE sample_orders SET status = 'merged', consolidated_into = ?, approved_by = ?, approved_by_name = ?, updated_at = datetime('now')
        WHERE status = 'requested' AND id IN (${c.request_ids.map(() => '?').join(',')})`)
        .run(id, approver.id, approver.name, ...c.request_ids);
    }
    return id;
  })();
  try {
    res.json(await sendOrder(parentId, approver));
  } catch (err) {
    // Put the requests back so nothing is lost if the email fails.
    db.transaction(() => {
      db.prepare(`UPDATE sample_orders SET status = 'requested', consolidated_into = NULL, approved_by = NULL, approved_by_name = NULL WHERE consolidated_into = ?`).run(parentId);
      db.prepare('DELETE FROM sample_orders WHERE id = ?').run(parentId);
    })();
    res.status(err.status || 500).json({ error: err.status ? err.message : `Email failed: ${err.message}` });
  }
});

// ── Summary (division managers) ─────────────────────────────────────────────

router.get('/summary', (req, res) => {
  const items = listItems();
  const onOrder = onOrderByItem();
  const short = shortfalls(items, onOrder);
  const baseline = items.filter(i => i.par_qty > 0);
  const byLocation = LOCATIONS.map(loc => {
    const here = items.filter(i => i.location === loc);
    return {
      location: loc,
      items: here.length,
      units: here.reduce((s, i) => s + i.qty_on_hand, 0),
      baseline_items: here.filter(i => i.par_qty > 0).length,
      below_baseline: short.filter(i => i.location === loc).length,
      out_of_stock: short.filter(i => i.location === loc && i.qty_on_hand === 0).length,
    };
  });
  const open = db.prepare(`SELECT id FROM sample_orders WHERE status IN ('requested','ordered') ORDER BY created_at DESC`).all().map(r => getOrder(r.id));
  const units = (list) => list.reduce((s, o) => s + o.lines.reduce((t, l) => t + l.qty, 0), 0);
  const requested = open.filter(o => o.status === 'requested');
  const ordered = open.filter(o => o.status === 'ordered');
  const lastWalk = db.prepare(`SELECT w.id, w.status, w.created_at, w.demo, u.name AS user_name FROM sample_walkthroughs w
    LEFT JOIN users u ON u.id = w.user_id ORDER BY w.created_at DESC, w.id DESC LIMIT 1`).get() || null;
  const recentPulls = db.prepare(`SELECT l.*, si.name AS item_name, u.name AS user_name, a.name AS account_name
    FROM sample_log l JOIN sample_items si ON si.id = l.item_id
    LEFT JOIN users u ON u.id = l.user_id LEFT JOIN accounts a ON a.id = l.account_id
    WHERE l.action = 'pulled' AND l.created_at >= datetime('now', '-30 days')
    ORDER BY l.created_at DESC LIMIT 10`).all();
  res.json({
    totals: {
      items: items.length,
      units_in_house: items.reduce((s, i) => s + i.qty_on_hand, 0),
      baseline_items: baseline.length,
      baseline_ok: baseline.length - short.length,
      below_baseline: short.length,
      out_of_stock: short.filter(i => i.qty_on_hand === 0).length,
      requested_orders: requested.length,
      requested_units: units(requested),
      on_order_orders: ordered.length,
      on_order_units: units(ordered),
      still_to_order: short.filter(i => i.reorder_qty > 0).length,
    },
    by_location: byLocation,
    below_baseline: short,
    open_orders: open,
    recent_pulls: recentPulls,
    last_walkthrough: lastWalk,
  });
});

// ── Monday warehouse walkthrough ────────────────────────────────────────────

function walkthroughRow(id) {
  const w = db.prepare(`SELECT w.*, u.name AS user_name FROM sample_walkthroughs w LEFT JOIN users u ON u.id = w.user_id WHERE w.id = ?`).get(id);
  if (!w) return null;
  const { result_json, ...rest } = w;
  return { ...rest, result: result_json ? JSON.parse(result_json) : null };
}

router.get('/walkthroughs', (req, res) => {
  const rows = db.prepare('SELECT id FROM sample_walkthroughs ORDER BY created_at DESC, id DESC LIMIT 20').all();
  res.json(rows.map(r => walkthroughRow(r.id)));
});

router.get('/walkthroughs/:id', (req, res) => {
  const w = walkthroughRow(req.params.id);
  if (!w) return res.status(404).json({ error: 'Walkthrough not found' });
  res.json(w);
});

// Body: { user_id, video_name, frames: ["data:image/jpeg;base64,...", ...] }
router.post('/walkthroughs', (req, res) => {
  const user = requireRole(req, res, REGISTRY_ROLES, 'upload the warehouse walkthrough');
  if (!user) return;
  const frames = (Array.isArray(req.body.frames) ? req.body.frames : [])
    .map(f => /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(f)))
    .filter(Boolean)
    .map(m => ({ media_type: m[1], data: m[2] }))
    .slice(0, MAX_FRAMES);
  if (frames.length < 2) return res.status(400).json({ error: "Couldn't read frames from that video. Try a shorter clip or a different format (MP4 or MOV)." });
  if (!db.prepare('SELECT 1 FROM sample_items WHERE active = 1 AND par_qty > 0 LIMIT 1').get()) {
    return res.status(400).json({ error: 'Set a baseline first: Claude checks the video against the baseline list.' });
  }
  const r = db.prepare('INSERT INTO sample_walkthroughs (user_id, video_name, frame_count) VALUES (?, ?, ?)')
    .run(user.id, String(req.body.video_name || '').slice(0, 200) || null, frames.length);
  // Analysis takes a minute or two; the page polls for the result.
  runWalkthrough(db, r.lastInsertRowid, frames);
  res.status(202).json(walkthroughRow(r.lastInsertRowid));
});

// Replace registry counts with what Claude counted (logged as "counted").
router.post('/walkthroughs/:id/apply-counts', (req, res) => {
  const user = requireRole(req, res, REGISTRY_ROLES, 'update counts');
  if (!user) return;
  const w = walkthroughRow(req.params.id);
  if (!w || w.status !== 'ready') return res.status(400).json({ error: 'This walkthrough has no result yet.' });
  if (w.demo) return res.status(400).json({ error: 'This was a demo result, not a real count.' });
  const only = Array.isArray(req.body.item_ids) ? new Set(req.body.item_ids.map(Number)) : null;
  let changed = 0;
  db.transaction(() => {
    for (const r of w.result.items) {
      if (only && !only.has(r.item_id)) continue;
      const item = db.prepare('SELECT * FROM sample_items WHERE id = ?').get(r.item_id);
      if (!item || item.qty_on_hand === r.estimated_count) continue;
      setQty(item.id, r.estimated_count);
      writeLog({ itemId: item.id, action: 'counted', change: r.estimated_count - item.qty_on_hand, qtyAfter: r.estimated_count, userId: user.id, walkthroughId: w.id, note: `Monday walkthrough #${w.id}` });
      changed++;
    }
    db.prepare('UPDATE sample_walkthroughs SET counts_applied = 1 WHERE id = ?').run(w.id);
  })();
  res.json({ changed, walkthrough: walkthroughRow(w.id) });
});

// Draft one sample order per manufacturer for everything the video showed short,
// net of what's already on order. Drafts wait for the office manager to send.
router.post('/walkthroughs/:id/draft-reorders', (req, res) => {
  const user = requireRole(req, res, REGISTRY_ROLES, 'draft reorders');
  if (!user) return;
  const w = walkthroughRow(req.params.id);
  if (!w || w.status !== 'ready') return res.status(400).json({ error: 'This walkthrough has no result yet.' });
  const onOrder = onOrderByItem();
  const counted = w.result.items.map(r => ({ id: r.item_id, qty_on_hand: r.estimated_count, par_qty: r.par_qty, manufacturer_id: r.manufacturer_id, name: r.name }));
  const need = shortfalls(counted, onOrder).filter(s => s.reorder_qty > 0 && s.manufacturer_id);
  const byMfr = new Map();
  for (const s of need) {
    if (!byMfr.has(s.manufacturer_id)) byMfr.set(s.manufacturer_id, []);
    byMfr.get(s.manufacturer_id).push({ item_id: s.id, qty: s.reorder_qty });
  }
  const ids = [];
  for (const [manufacturerId, lines] of byMfr) {
    ids.push(createOrder({
      manufacturerId, requestedBy: user.id, lines, source: 'walkthrough', walkthroughId: w.id,
      note: 'These keep our standing sample stock at its usual level.',
    }));
  }
  db.prepare('UPDATE sample_walkthroughs SET reorders_drafted = reorders_drafted + ? WHERE id = ?').run(ids.length, w.id);
  res.json({ orders: ids.map(getOrder), skipped_already_on_order: shortfalls(counted, onOrder).filter(s => s.reorder_qty === 0).length });
});

// ── Weekly pull list: samples for the week's calls, bagged by rep and day ───

const samplePull = require('../lib/samplePull');
const { localParts } = require('../lib/manufacturerRecap');
const PULL_ROLES = ['office_manager', 'warehouse_manager', 'manager', 'ceo'];
const isMonday = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && new Date(s + 'T12:00:00Z').getUTCDay() === 1;

function pullWeek(req) {
  const asked = req.query.week || req.body?.week;
  if (isMonday(asked)) return asked;
  return samplePull.currentWeekOf(localParts(new Date(), samplePull.config().timeZone).date);
}

router.get('/pull-list', (req, res) => {
  res.json(samplePull.getPullList(db, pullWeek(req)));
});

router.post('/pull-list/mark', (req, res) => {
  const user = requireRole(req, res, PULL_ROLES, 'check off pulled samples');
  if (!user) return;
  const ids = (Array.isArray(req.body.line_ids) ? req.body.line_ids : []).map(Number).filter(Number.isInteger);
  if (!ids.length) return res.status(400).json({ error: 'line_ids is required' });
  const week = pullWeek(req);
  samplePull.setPulled(db, week, ids, req.body.pulled !== false, user.id);
  res.json(samplePull.getPullList(db, week));
});

router.post('/pull-list/send', async (req, res) => {
  const user = requireRole(req, res, PULL_ROLES, 'send the pull list');
  if (!user) return;
  const week = pullWeek(req);
  try {
    const result = await samplePull.sendPullList(db, week, { sentBy: user.name });
    res.json({ ...result, list: samplePull.getPullList(db, week) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
