const express = require('express');
const router  = express.Router();
const db      = require('../db');

// ── GET targets (optionally filter by year, quarter, division_id) ────────────
router.get('/', (req, res) => {
  const { year, quarter, division_id, manufacturer_id } = req.query;
  let q = `
    SELECT cmt.*,
           m.name  AS manufacturer_name,
           m.tier  AS manufacturer_tier,
           d.name  AS division_name
    FROM client_manager_targets cmt
    JOIN manufacturers m ON m.id = cmt.manufacturer_id
    JOIN divisions     d ON d.id = cmt.division_id
    WHERE 1=1
  `;
  const params = [];
  if (year)            { q += ' AND cmt.year = ?';            params.push(parseInt(year)); }
  if (quarter)         { q += ' AND cmt.quarter = ?';         params.push(parseInt(quarter)); }
  if (division_id)     { q += ' AND cmt.division_id = ?';     params.push(parseInt(division_id)); }
  if (manufacturer_id) { q += ' AND cmt.manufacturer_id = ?'; params.push(parseInt(manufacturer_id)); }
  q += ' ORDER BY CASE m.tier WHEN \'KH\' THEN 0 WHEN \'1\' THEN 1 ELSE 2 END, m.name';
  res.json(db.prepare(q).all(...params));
});

// ── POST upsert a target (one row per manufacturer+division+year+quarter) ────
router.post('/upsert', (req, res) => {
  const { manager_id, manufacturer_id, division_id, year, quarter, target_calls, target_cases, notes } = req.body;
  if (!manufacturer_id || !division_id || !year || !quarter) {
    return res.status(400).json({ error: 'manufacturer_id, division_id, year and quarter are required' });
  }

  db.prepare(`
    INSERT INTO client_manager_targets
      (manager_id, manufacturer_id, division_id, year, quarter, target_calls, target_cases, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(manufacturer_id, division_id, year, quarter)
    DO UPDATE SET
      target_calls = excluded.target_calls,
      target_cases = excluded.target_cases,
      notes        = excluded.notes,
      updated_at   = datetime('now')
  `).run(
    manager_id || null,
    manufacturer_id, division_id, parseInt(year), parseInt(quarter),
    parseInt(target_calls) || 0,
    parseInt(target_cases) || 0,
    notes || null,
  );

  const row = db.prepare(`
    SELECT cmt.*, m.name AS manufacturer_name, m.tier AS manufacturer_tier, d.name AS division_name
    FROM client_manager_targets cmt
    JOIN manufacturers m ON m.id = cmt.manufacturer_id
    JOIN divisions     d ON d.id = cmt.division_id
    WHERE cmt.manufacturer_id = ? AND cmt.division_id = ? AND cmt.year = ? AND cmt.quarter = ?
  `).get(manufacturer_id, division_id, parseInt(year), parseInt(quarter));

  res.status(200).json(row);
});

// ── DELETE a target ──────────────────────────────────────────────────────────
router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM client_manager_targets WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
