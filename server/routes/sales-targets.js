const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/sales-targets/all?year=&quarter= — all individual rows (not aggregated)
router.get('/all', (req, res) => {
  const { year = 2026, quarter } = req.query;
  const rows = quarter
    ? db.prepare(`SELECT user_id, manufacturer_id, quarter, sales_calls, campaigns FROM sales_targets WHERE year = ? AND quarter = ?`).all(year, quarter)
    : db.prepare(`SELECT user_id, manufacturer_id, quarter, sales_calls, campaigns FROM sales_targets WHERE year = ?`).all(year);
  res.json(rows);
});

// GET /api/sales-targets?user_id=&year=
// If user_id omitted, returns team totals (SUM across all reps) for the year
router.get('/', (req, res) => {
  const { user_id, year = 2026 } = req.query;

  if (user_id) {
    // Single rep
    const rows = db.prepare(`
      SELECT st.manufacturer_id, st.quarter, st.sales_calls, st.campaigns,
             m.name AS manufacturer_name, m.tier
      FROM sales_targets st
      JOIN manufacturers m ON m.id = st.manufacturer_id
      WHERE st.user_id = ? AND st.year = ?
      ORDER BY CASE m.tier WHEN 'KH' THEN 0 WHEN '1' THEN 1 WHEN '2' THEN 2 ELSE 3 END, m.name, st.quarter
    `).all(user_id, year);
    return res.json(rows);
  }

  // Team totals — sum across all reps for the year
  const rows = db.prepare(`
    SELECT st.manufacturer_id, st.quarter,
           SUM(st.sales_calls) AS sales_calls,
           SUM(st.campaigns)   AS campaigns,
           m.name AS manufacturer_name, m.tier
    FROM sales_targets st
    JOIN manufacturers m ON m.id = st.manufacturer_id
    WHERE st.year = ?
    GROUP BY st.manufacturer_id, st.quarter
    ORDER BY CASE m.tier WHEN 'KH' THEN 0 WHEN '1' THEN 1 WHEN '2' THEN 2 ELSE 3 END, m.name, st.quarter
  `).all(year);
  res.json(rows);
});

// PUT /api/sales-targets — upsert a single cell
// Body: { user_id, manufacturer_id, year, quarter, sales_calls, campaigns }
router.put('/', (req, res) => {
  const { user_id, manufacturer_id, year = 2026, quarter, sales_calls = 0, campaigns = 0 } = req.body;
  if (!user_id || !manufacturer_id || !quarter) {
    return res.status(400).json({ error: 'user_id, manufacturer_id, quarter required' });
  }

  db.prepare(`
    INSERT INTO sales_targets (user_id, manufacturer_id, year, quarter, sales_calls, campaigns)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, manufacturer_id, year, quarter)
    DO UPDATE SET sales_calls = excluded.sales_calls, campaigns = excluded.campaigns
  `).run(user_id, manufacturer_id, year, quarter, sales_calls, campaigns);

  res.json({ ok: true });
});

module.exports = router;
