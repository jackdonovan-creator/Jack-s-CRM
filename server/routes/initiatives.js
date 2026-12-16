const express = require('express');
const router = express.Router();
const db = require('../db');
const seg = require('../lib/segmentInitiatives');

const int = v => (v === undefined || v === null || v === '' ? null : parseInt(v, 10));

function summary(ini, { userId, divisionId } = {}) {
  const params = [ini.id];
  let where = '';
  if (userId) { where += ' AND user_id = ?'; params.push(userId); }
  if (divisionId) { where += ' AND division_id = ?'; params.push(divisionId); }
  const counts = db.prepare(`SELECT COUNT(*) AS accounts, SUM(user_id IS NULL) AS unassigned,
      SUM(status = 'won') AS won, SUM(status = 'not_fit') AS not_fit, COALESCE(SUM(est_cases), 0) AS est_cases
    FROM initiative_accounts WHERE initiative_id = ?${where}`).get(...params);
  const byDivision = db.prepare(`SELECT ia.division_id, d.name AS division_name, COUNT(*) AS accounts, SUM(ia.user_id IS NULL) AS unassigned
    FROM initiative_accounts ia LEFT JOIN divisions d ON d.id = ia.division_id WHERE ia.initiative_id = ? GROUP BY ia.division_id`).all(ini.id);
  return { ...ini, ...counts, unassigned: counts.unassigned || 0, won: counts.won || 0, not_fit: counts.not_fit || 0, by_division: byDivision };
}

// GET /api/initiatives/segments — the segment list and, per segment, how many operators fit.
router.get('/segments', (req, res) => {
  const accounts = db.prepare('SELECT id, name, type, cuisine, segment, menu_text FROM accounts').all();
  res.json(seg.SEGMENTS.map(s => ({ key: s.key, label: s.label, operators: accounts.filter(a => seg.segmentFit(a, s)).length })));
});

// GET /api/initiatives/suggest-products?segment=&manufacturer_ids=1,2
router.get('/suggest-products', (req, res) => {
  const ids = String(req.query.manufacturer_ids || '').split(',').map(Number).filter(Boolean);
  res.json({ product_ids: seg.suggestProducts(db, req.query.segment, ids) });
});

// GET /api/initiatives?year&quarter[&user_id][&division_id][&with_accounts=1]
router.get('/', (req, res) => {
  const { year, quarter } = req.query;
  const userId = int(req.query.user_id), divisionId = int(req.query.division_id);
  const params = [];
  let q = 'SELECT id FROM initiatives WHERE 1=1';
  if (year) { q += ' AND year = ?'; params.push(int(year)); }
  if (quarter) { q += ' AND quarter = ?'; params.push(int(quarter)); }
  if (userId) { q += ' AND id IN (SELECT initiative_id FROM initiative_accounts WHERE user_id = ?)'; params.push(userId); }
  q += ' ORDER BY year DESC, quarter DESC, created_at';
  const list = db.prepare(q).all(...params).map(r => {
    const ini = summary(seg.loadInitiative(db, r.id), { userId, divisionId });
    if (req.query.with_accounts === '1') ini.accounts = seg.initiativeAccounts(db, r.id, { userId, divisionId });
    return ini;
  });
  res.json(list);
});

router.get('/:id', (req, res) => {
  const ini = seg.loadInitiative(db, req.params.id);
  if (!ini) return res.status(404).json({ error: 'Initiative not found' });
  res.json({ ...summary(ini), accounts: seg.initiativeAccounts(db, ini.id, { divisionId: int(req.query.division_id) }) });
});

function setClientsAndProducts(id, manufacturerIds, productIds) {
  db.prepare('DELETE FROM initiative_clients WHERE initiative_id = ?').run(id);
  db.prepare('DELETE FROM initiative_products WHERE initiative_id = ?').run(id);
  const insC = db.prepare('INSERT OR IGNORE INTO initiative_clients (initiative_id, manufacturer_id) VALUES (?, ?)');
  const insP = db.prepare('INSERT OR IGNORE INTO initiative_products (initiative_id, product_id) VALUES (?, ?)');
  for (const m of manufacturerIds) insC.run(id, m);
  // Only products from the initiative's clients.
  const allowed = new Set(manufacturerIds);
  for (const p of productIds) {
    const prod = db.prepare('SELECT manufacturer_id FROM products WHERE id = ?').get(p);
    if (prod && allowed.has(prod.manufacturer_id)) insP.run(id, p);
  }
}

// POST /api/initiatives { year, quarter, segment, name?, notes?, per_division?, created_by?, manufacturer_ids, product_ids }
router.post('/', (req, res) => {
  const { year, quarter, segment, notes, created_by } = req.body;
  const s = seg.segmentByKey(segment);
  if (!int(year) || !int(quarter) || !s) return res.status(400).json({ error: 'year, quarter and a known segment are required' });
  const mids = (req.body.manufacturer_ids || []).map(Number).filter(Boolean);
  const pids = (req.body.product_ids || []).map(Number).filter(Boolean);
  if (!mids.length) return res.status(400).json({ error: 'Pick at least one client' });
  const id = db.transaction(() => {
    const id = db.prepare(`INSERT INTO initiatives (year, quarter, segment, name, notes, per_division, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(int(year), int(quarter), s.key, String(req.body.name || '').trim() || `Q${int(quarter)} ${s.label}`, notes || null,
           Math.max(1, int(req.body.per_division) || 50), created_by || null).lastInsertRowid;
    setClientsAndProducts(id, mids, pids);
    return id;
  })();
  res.status(201).json(summary(seg.loadInitiative(db, id)));
});

// PUT /api/initiatives/:id { name?, notes?, per_division?, manufacturer_ids?, product_ids? }
router.put('/:id', (req, res) => {
  const ini = db.prepare('SELECT * FROM initiatives WHERE id = ?').get(req.params.id);
  if (!ini) return res.status(404).json({ error: 'Initiative not found' });
  db.transaction(() => {
    db.prepare(`UPDATE initiatives SET name = ?, notes = ?, per_division = ?, updated_at = datetime('now') WHERE id = ?`).run(
      req.body.name !== undefined ? String(req.body.name).trim() || ini.name : ini.name,
      req.body.notes !== undefined ? req.body.notes : ini.notes,
      req.body.per_division !== undefined ? Math.max(1, int(req.body.per_division) || 50) : ini.per_division,
      ini.id);
    if (req.body.manufacturer_ids || req.body.product_ids) {
      const cur = seg.loadInitiative(db, ini.id);
      setClientsAndProducts(ini.id,
        (req.body.manufacturer_ids || cur.clients.map(c => c.id)).map(Number),
        (req.body.product_ids || cur.products.map(p => p.id)).map(Number));
    }
  })();
  res.json(summary(seg.loadInitiative(db, ini.id)));
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM initiatives WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// POST /api/initiatives/:id/find-operators { per_division?, division_id? } — a preview; nothing is saved.
router.post('/:id/find-operators', (req, res) => {
  try {
    const picks = seg.findOperators(db, int(req.params.id), { perDivision: int(req.body.per_division), divisionId: int(req.body.division_id) });
    res.json({ operators: picks });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// POST /api/initiatives/:id/accounts { operators: [{ account_id, division_id, score, reason, est_cases }] }
router.post('/:id/accounts', (req, res) => {
  if (!db.prepare('SELECT 1 FROM initiatives WHERE id = ?').get(req.params.id)) return res.status(404).json({ error: 'Initiative not found' });
  seg.saveAccounts(db, int(req.params.id), (req.body.operators || []).filter(o => o && o.account_id));
  res.json(summary(seg.loadInitiative(db, int(req.params.id))));
});

// POST /api/initiatives/:id/split { division_id }
router.post('/:id/split', (req, res) => {
  const divisionId = int(req.body.division_id);
  if (!divisionId) return res.status(400).json({ error: 'division_id is required' });
  res.json({ assigned: seg.splitEvenly(db, int(req.params.id), divisionId) });
});

// PATCH /api/initiatives/accounts/:id { user_id?, status? }
router.patch('/accounts/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM initiative_accounts WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  const status = req.body.status !== undefined ? req.body.status : row.status;
  if (!['open', 'won', 'not_fit'].includes(status)) return res.status(400).json({ error: 'Bad status' });
  db.prepare('UPDATE initiative_accounts SET user_id = ?, status = ? WHERE id = ?')
    .run(req.body.user_id !== undefined ? int(req.body.user_id) : row.user_id, status, row.id);
  res.json({ success: true });
});

router.delete('/accounts/:id', (req, res) => {
  db.prepare('DELETE FROM initiative_accounts WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
