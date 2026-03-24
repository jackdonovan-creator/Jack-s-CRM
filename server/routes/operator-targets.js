const express = require('express');
const router = express.Router();
const db = require('../db');

// ── helpers ─────────────────────────────────────────────────────────────────

function attachClients(targets) {
  const getClients = db.prepare(`
    SELECT c.*
    FROM operator_call_target_clients c
    WHERE c.target_id = ?
    ORDER BY c.client_order
  `);
  const getOppProducts = db.prepare(`
    SELECT op.id, op.product_id, op.quantity, op.stage, op.loss_reason,
           p.name as product_name, p.sku
    FROM opportunity_products op
    LEFT JOIN products p ON p.id = op.product_id
    WHERE op.opportunity_id = ?
    ORDER BY op.id
  `);
  targets.forEach(t => {
    t.clients = getClients.all(t.id).map(c => {
      c.opp_products = c.opportunity_id ? getOppProducts.all(c.opportunity_id) : [];
      return c;
    });
  });
}

// Find account by name (fuzzy) or create a new 'restaurant' account
function findOrCreateAccount(name) {
  const trimmed = name.trim();
  const acct = db.prepare('SELECT id FROM accounts WHERE name = ? LIMIT 1').get(trimmed)
             || db.prepare("SELECT id FROM accounts WHERE name LIKE ? LIMIT 1").get(`%${trimmed}%`);
  if (acct) return acct.id;
  const r = db.prepare("INSERT INTO accounts (name, type) VALUES (?, 'restaurant')").run(trimmed);
  return r.lastInsertRowid;
}

// Create all client records + planning opportunities for a target
function createClientsForTarget(targetId, mfrId, mfrName, operatorName, dueDate, notes, clients) {
  const operatorAccountId = findOrCreateAccount(operatorName);

  const insertClient = db.prepare(`
    INSERT INTO operator_call_target_clients (target_id, account_id, client_name, client_order, opportunity_id)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertOctProduct = db.prepare(`
    INSERT INTO operator_call_target_client_products (client_id, product_name, potential_volume)
    VALUES (?, ?, ?)
  `);
  const insertOppProduct = db.prepare(`
    INSERT OR IGNORE INTO opportunity_products (opportunity_id, product_id, quantity, unit_price)
    VALUES (?, ?, ?, 0)
  `);

  (clients || []).forEach((client, idx) => {
    const clientName = (client.client_name || '').trim();
    if (!clientName) return;

    const totalVol = (client.products || []).reduce((s, p) => s + (parseInt(p.potential_volume) || 0), 0);

    // Always create a planning opportunity linked to the OPERATOR account
    const oppTitle = `${mfrName} — ${clientName} (${operatorName.trim()})`;
    const oppResult = db.prepare(`
      INSERT INTO opportunities (account_id, title, stage, annual_cases, expected_close_date, notes)
      VALUES (?, ?, 'planning', ?, ?, ?)
    `).run(operatorAccountId, oppTitle, totalVol || null, dueDate || null, notes || null);
    const oppId = oppResult.lastInsertRowid;

    // Link manufacturer products to opportunity
    (client.products || []).forEach(p => {
      if (!p.product_name) return;
      const prod = db.prepare(
        'SELECT id FROM products WHERE manufacturer_id = ? AND name LIKE ? LIMIT 1'
      ).get(mfrId, `%${p.product_name}%`);
      if (prod) insertOppProduct.run(oppId, prod.id, parseInt(p.potential_volume) || 1);
    });

    const clientResult = insertClient.run(targetId, null, clientName, idx + 1, oppId);
    const clientId = clientResult.lastInsertRowid;

    (client.products || []).forEach(p => {
      if (!p.product_name) return;
      insertOctProduct.run(clientId, p.product_name.trim(), parseInt(p.potential_volume) || null);
    });
  });
}

// ── GET /api/operator-targets ────────────────────────────────────────────────
router.get('/', (req, res) => {
  const { manufacturer_id, user_id, year, quarter, division_id } = req.query;
  let q = `
    SELECT oct.*, u.name as rep_name, u.division_id as rep_division_id,
           cu.name as created_by_name, m.name as manufacturer_name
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
  if (division_id)     { q += ` AND u.division_id = ?`;        params.push(parseInt(division_id)); }
  q += ` ORDER BY oct.due_date ASC, oct.created_at DESC`;

  const targets = db.prepare(q).all(...params);
  attachClients(targets);
  res.json(targets);
});

// ── POST /api/operator-targets ───────────────────────────────────────────────
router.post('/', (req, res) => {
  const { user_id, manufacturer_id, year, quarter, operator_name, distributor_name,
          due_date, notes, created_by, clients } = req.body;

  if (!user_id || !manufacturer_id || !year || !quarter || !operator_name) {
    return res.status(400).json({ error: 'user_id, manufacturer_id, year, quarter, operator_name are required' });
  }

  const mfr = db.prepare('SELECT name FROM manufacturers WHERE id = ?').get(manufacturer_id);
  if (!mfr) return res.status(400).json({ error: 'Invalid manufacturer' });

  const result = db.prepare(`
    INSERT INTO operator_call_targets
      (user_id, manufacturer_id, year, quarter, operator_name, distributor_name, due_date, notes, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(user_id, manufacturer_id, parseInt(year), parseInt(quarter),
         operator_name.trim(), distributor_name || null,
         due_date || null, notes || null, created_by || null);
  const targetId = result.lastInsertRowid;

  createClientsForTarget(
    targetId, manufacturer_id, mfr.name,
    operator_name.trim(), due_date || null, notes || null,
    clients
  );

  const target = db.prepare(`
    SELECT oct.*, u.name as rep_name, m.name as manufacturer_name
    FROM operator_call_targets oct
    LEFT JOIN users u ON u.id = oct.user_id
    LEFT JOIN manufacturers m ON m.id = oct.manufacturer_id
    WHERE oct.id = ?
  `).get(targetId);
  attachClients([target]);

  res.status(201).json(target);
});

// ── PATCH /api/operator-targets/:id  (header-only inline update) ─────────────
router.patch('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM operator_call_targets WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Target not found' });

  const { operator_name, distributor_name, due_date, notes, user_id } = req.body;

  db.prepare(`
    UPDATE operator_call_targets SET
      operator_name    = ?,
      distributor_name = ?,
      due_date         = ?,
      notes            = ?,
      user_id          = ?,
      updated_at       = datetime('now')
    WHERE id = ?
  `).run(
    operator_name    !== undefined ? operator_name.trim()   : existing.operator_name,
    distributor_name !== undefined ? distributor_name        : existing.distributor_name,
    due_date         !== undefined ? due_date                : existing.due_date,
    notes            !== undefined ? notes                   : existing.notes,
    user_id          !== undefined ? parseInt(user_id)       : existing.user_id,
    req.params.id
  );

  res.json({ success: true });
});

// ── PUT /api/operator-targets/:id  (full replace with clients) ───────────────
router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM operator_call_targets WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Target not found' });

  const { operator_name, distributor_name, due_date, notes, clients, user_id } = req.body;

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
    // Remove old clients (cascade removes their products; delete planning opps)
    const oldClients = db.prepare('SELECT * FROM operator_call_target_clients WHERE target_id = ?').all(req.params.id);
    oldClients.forEach(c => {
      if (c.opportunity_id) {
        const opp = db.prepare('SELECT stage FROM opportunities WHERE id = ?').get(c.opportunity_id);
        if (opp && opp.stage === 'planning') {
          db.prepare('DELETE FROM opportunities WHERE id = ?').run(c.opportunity_id);
        }
      }
    });
    db.prepare('DELETE FROM operator_call_target_clients WHERE target_id = ?').run(req.params.id);

    const mfr = db.prepare('SELECT name FROM manufacturers WHERE id = ?').get(existing.manufacturer_id);
    const newOpName  = operator_name  !== undefined ? operator_name.trim()  : existing.operator_name;
    const newDueDate = due_date        !== undefined ? due_date               : existing.due_date;
    const newNotes   = notes           !== undefined ? notes                  : existing.notes;

    createClientsForTarget(
      req.params.id, existing.manufacturer_id, mfr?.name || '',
      newOpName, newDueDate, newNotes, clients
    );
  }

  const updated = db.prepare(`
    SELECT oct.*, u.name as rep_name, m.name as manufacturer_name
    FROM operator_call_targets oct
    LEFT JOIN users u ON u.id = oct.user_id
    LEFT JOIN manufacturers m ON m.id = oct.manufacturer_id
    WHERE oct.id = ?
  `).get(req.params.id);
  attachClients([updated]);

  res.json(updated);
});

// ── DELETE /api/operator-targets/:id ────────────────────────────────────────
router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM operator_call_targets WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Target not found' });

  const clients = db.prepare('SELECT * FROM operator_call_target_clients WHERE target_id = ?').all(req.params.id);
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

// ── PATCH /api/operator-targets/client/:id  (inline client name) ─────────────
router.patch('/client/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM operator_call_target_clients WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Client not found' });

  if (req.body.client_name !== undefined) {
    db.prepare('UPDATE operator_call_target_clients SET client_name = ? WHERE id = ?')
      .run(req.body.client_name.trim(), req.params.id);
  }
  res.json({ success: true });
});

// ── POST /api/operator-targets/client/:id/opportunity  (ensure opp exists) ──
router.post('/client/:id/opportunity', (req, res) => {
  const client = db.prepare('SELECT * FROM operator_call_target_clients WHERE id = ?').get(req.params.id);
  if (!client) return res.status(404).json({ error: 'Client not found' });

  if (client.opportunity_id) {
    return res.json({ opportunity_id: client.opportunity_id });
  }

  const target = db.prepare('SELECT * FROM operator_call_targets WHERE id = ?').get(client.target_id);
  const mfr    = db.prepare('SELECT name FROM manufacturers WHERE id = ?').get(target.manufacturer_id);

  const operatorAccountId = findOrCreateAccount(target.operator_name);
  const oppTitle = `${mfr?.name || ''} — ${client.client_name} (${target.operator_name})`;

  const oppResult = db.prepare(`
    INSERT INTO opportunities (account_id, title, stage, expected_close_date, notes)
    VALUES (?, ?, 'planning', ?, ?)
  `).run(operatorAccountId, oppTitle, target.due_date || null, target.notes || null);

  db.prepare('UPDATE operator_call_target_clients SET opportunity_id = ? WHERE id = ?')
    .run(oppResult.lastInsertRowid, req.params.id);

  res.json({ opportunity_id: oppResult.lastInsertRowid });
});

module.exports = router;
