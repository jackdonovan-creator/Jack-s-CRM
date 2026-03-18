const express = require('express');
const router = express.Router();
const db = require('../db');

function attachClients(targets) {
  const getClients = db.prepare(`
    SELECT c.*
    FROM operator_call_target_clients c
    WHERE c.target_id = ?
    ORDER BY c.client_order
  `);
  const getProducts = db.prepare(`
    SELECT * FROM operator_call_target_client_products WHERE client_id = ? ORDER BY id
  `);
  targets.forEach(t => {
    t.clients = getClients.all(t.id).map(c => {
      c.products = getProducts.all(c.id);
      return c;
    });
  });
}

// GET /api/operator-targets
router.get('/', (req, res) => {
  const { manufacturer_id, user_id, year, quarter } = req.query;
  let q = `
    SELECT oct.*, u.name as rep_name, cu.name as created_by_name, m.name as manufacturer_name
    FROM operator_call_targets oct
    LEFT JOIN users u ON u.id = oct.user_id
    LEFT JOIN users cu ON cu.id = oct.created_by
    LEFT JOIN manufacturers m ON m.id = oct.manufacturer_id
    WHERE 1=1
  `;
  const params = [];
  if (manufacturer_id) { q += ` AND oct.manufacturer_id = ?`; params.push(parseInt(manufacturer_id)); }
  if (user_id)         { q += ` AND oct.user_id = ?`;         params.push(parseInt(user_id)); }
  if (year)            { q += ` AND oct.year = ?`;             params.push(parseInt(year)); }
  if (quarter)         { q += ` AND oct.quarter = ?`;          params.push(parseInt(quarter)); }
  q += ` ORDER BY oct.due_date ASC, oct.created_at DESC`;

  const targets = db.prepare(q).all(...params);
  attachClients(targets);
  res.json(targets);
});

// POST /api/operator-targets
// Body: { user_id, manufacturer_id, year, quarter, operator_name, distributor_name?,
//         due_date?, notes?, created_by?, clients: [{account_id, products:[{product_name,potential_volume?}]}] }
router.post('/', (req, res) => {
  const { user_id, manufacturer_id, year, quarter, operator_name, distributor_name,
          due_date, notes, created_by, clients } = req.body;

  if (!user_id || !manufacturer_id || !year || !quarter || !operator_name) {
    return res.status(400).json({ error: 'user_id, manufacturer_id, year, quarter, operator_name are required' });
  }

  const mfr = db.prepare(`SELECT name FROM manufacturers WHERE id = ?`).get(manufacturer_id);
  if (!mfr) return res.status(400).json({ error: 'Invalid manufacturer' });

  // Create main target record
  const result = db.prepare(`
    INSERT INTO operator_call_targets
      (user_id, manufacturer_id, year, quarter, operator_name, distributor_name, due_date, notes, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(user_id, manufacturer_id, parseInt(year), parseInt(quarter),
         operator_name.trim(), distributor_name || null,
         due_date || null, notes || null, created_by || null);
  const targetId = result.lastInsertRowid;

  // Create a client record + opportunity for each client
  const insertClient = db.prepare(`
    INSERT INTO operator_call_target_clients (target_id, account_id, client_name, client_order, opportunity_id)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertProduct = db.prepare(`
    INSERT INTO operator_call_target_client_products (client_id, product_name, potential_volume)
    VALUES (?, ?, ?)
  `);
  const insertOppProduct = db.prepare(`
    INSERT OR IGNORE INTO opportunity_products (opportunity_id, product_id, quantity, unit_price)
    VALUES (?, ?, 1, 0)
  `);

  (clients || []).forEach((client, idx) => {
    const clientName = (client.client_name || '').trim();
    if (!clientName) return;

    // Best-effort: find a matching account by name
    const acct = db.prepare(`SELECT id FROM accounts WHERE name = ? LIMIT 1`).get(clientName)
               || db.prepare(`SELECT id FROM accounts WHERE name LIKE ? LIMIT 1`).get(`%${clientName}%`);
    const accountId = acct ? acct.id : null;

    // Total potential volume across all products for this client
    const totalVol = (client.products || []).reduce((s, p) => s + (parseInt(p.potential_volume) || 0), 0);

    // Auto-create planning opportunity (only when an account match exists)
    let oppId = null;
    if (accountId) {
      const oppTitle = `${mfr.name} — ${clientName} (${operator_name.trim()})`;
      const oppResult = db.prepare(`
        INSERT INTO opportunities (account_id, title, stage, annual_cases, expected_close_date, notes)
        VALUES (?, ?, 'planning', ?, ?, ?)
      `).run(accountId, oppTitle, totalVol || null, due_date || null, notes || null);
      oppId = oppResult.lastInsertRowid;

      // Link manufacturer products to opportunity (find products by name match, best-effort)
      (client.products || []).forEach(p => {
        if (!p.product_name) return;
        const prod = db.prepare(`
          SELECT id FROM products WHERE manufacturer_id = ? AND name LIKE ? LIMIT 1
        `).get(manufacturer_id, `%${p.product_name}%`);
        if (prod) insertOppProduct.run(oppId, prod.id);
      });
    }

    const clientResult = insertClient.run(targetId, accountId, clientName, idx + 1, oppId);
    const clientId = clientResult.lastInsertRowid;

    (client.products || []).forEach(p => {
      if (!p.product_name) return;
      insertProduct.run(clientId, p.product_name.trim(), parseInt(p.potential_volume) || null);
    });
  });

  const target = db.prepare(`
    SELECT oct.*, u.name as rep_name
    FROM operator_call_targets oct
    LEFT JOIN users u ON u.id = oct.user_id
    WHERE oct.id = ?
  `).get(targetId);
  attachClients([target]);

  res.status(201).json(target);
});

// PUT /api/operator-targets/:id
router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM operator_call_targets WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Target not found' });

  const { operator_name, distributor_name, due_date, notes, clients } = req.body;

  db.prepare(`
    UPDATE operator_call_targets SET
      operator_name = ?, distributor_name = ?, due_date = ?, notes = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    operator_name !== undefined ? operator_name.trim() : existing.operator_name,
    distributor_name !== undefined ? distributor_name : existing.distributor_name,
    due_date !== undefined ? due_date : existing.due_date,
    notes !== undefined ? notes : existing.notes,
    req.params.id
  );

  if (clients !== undefined) {
    // Remove old clients (cascade removes their products)
    const oldClients = db.prepare(`SELECT * FROM operator_call_target_clients WHERE target_id = ?`).all(req.params.id);
    oldClients.forEach(c => {
      if (c.opportunity_id) {
        const opp = db.prepare('SELECT stage FROM opportunities WHERE id = ?').get(c.opportunity_id);
        if (opp && opp.stage === 'planning') {
          db.prepare('DELETE FROM opportunities WHERE id = ?').run(c.opportunity_id);
        }
      }
    });
    db.prepare('DELETE FROM operator_call_target_clients WHERE target_id = ?').run(req.params.id);

    const mfr = db.prepare(`SELECT name FROM manufacturers WHERE id = ?`).get(existing.manufacturer_id);
    const newOpName = operator_name !== undefined ? operator_name.trim() : existing.operator_name;
    const newDueDate = due_date !== undefined ? due_date : existing.due_date;
    const newNotes = notes !== undefined ? notes : existing.notes;

    const insertClient = db.prepare(`
      INSERT INTO operator_call_target_clients (target_id, account_id, client_name, client_order, opportunity_id)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertProduct = db.prepare(`
      INSERT INTO operator_call_target_client_products (client_id, product_name, potential_volume)
      VALUES (?, ?, ?)
    `);

    clients.forEach((client, idx) => {
      const clientName = (client.client_name || '').trim();
      if (!clientName) return;

      const acct = db.prepare(`SELECT id FROM accounts WHERE name = ? LIMIT 1`).get(clientName)
                 || db.prepare(`SELECT id FROM accounts WHERE name LIKE ? LIMIT 1`).get(`%${clientName}%`);
      const accountId = acct ? acct.id : null;

      const totalVol = (client.products || []).reduce((s, p) => s + (parseInt(p.potential_volume) || 0), 0);

      let oppId = null;
      if (accountId) {
        const oppTitle = `${mfr.name} — ${clientName} (${newOpName})`;
        const oppResult = db.prepare(`
          INSERT INTO opportunities (account_id, title, stage, annual_cases, expected_close_date, notes)
          VALUES (?, ?, 'planning', ?, ?, ?)
        `).run(accountId, oppTitle, totalVol || null, newDueDate || null, newNotes || null);
        oppId = oppResult.lastInsertRowid;
      }

      const clientResult = insertClient.run(req.params.id, accountId, clientName, idx + 1, oppId);
      const clientId = clientResult.lastInsertRowid;

      (client.products || []).forEach(p => {
        if (!p.product_name) return;
        insertProduct.run(clientId, p.product_name.trim(), parseInt(p.potential_volume) || null);
      });
    });
  }

  const updated = db.prepare(`
    SELECT oct.*, u.name as rep_name
    FROM operator_call_targets oct
    LEFT JOIN users u ON u.id = oct.user_id
    WHERE oct.id = ?
  `).get(req.params.id);
  attachClients([updated]);

  res.json(updated);
});

// DELETE /api/operator-targets/:id
router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM operator_call_targets WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Target not found' });

  // Delete planning-stage opportunities for each client
  const clients = db.prepare(`SELECT * FROM operator_call_target_clients WHERE target_id = ?`).all(req.params.id);
  clients.forEach(c => {
    if (c.opportunity_id) {
      const opp = db.prepare('SELECT stage FROM opportunities WHERE id = ?').get(c.opportunity_id);
      if (opp && opp.stage === 'planning') {
        db.prepare('DELETE FROM opportunities WHERE id = ?').run(c.opportunity_id);
      }
    }
  });

  db.prepare('DELETE FROM operator_call_targets WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
