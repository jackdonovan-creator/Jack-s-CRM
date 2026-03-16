const express = require('express');
const router = express.Router();
const db = require('../db');

router.get('/', (req, res) => {
  const year = new Date().getFullYear().toString();

  // ── Find Kraft Heinz manufacturer ID ────────────────────────────────────────
  const kh = db.prepare(`SELECT id FROM manufacturers WHERE tier = 'KH' LIMIT 1`).get();
  const khId = kh ? kh.id : null;

  // ── Overall summary stats ────────────────────────────────────────────────────
  const overallGoalCalls = db.prepare(`
    SELECT COALESCE(target_value, 0) as val FROM goals
    WHERE manufacturer_id IS NULL AND goal_type = 'sales_calls' AND period = ? LIMIT 1
  `).get(year);

  const overallActualCalls = db.prepare(`
    SELECT COUNT(DISTINCT a.id) as val FROM activities a
    WHERE a.type IN ('visit','demo','call') AND strftime('%Y', a.activity_date) = ?
  `).get(year);

  const overallCasesSold = db.prepare(`
    SELECT COALESCE(SUM(op.quantity), 0) as val
    FROM opportunity_products op
    JOIN opportunities o ON o.id = op.opportunity_id
    WHERE o.stage = 'closed_won'
  `).get();

  const overallCampaigns = db.prepare(`SELECT COUNT(*) as val FROM campaigns`).get();
  const overallTradeShows = db.prepare(`SELECT COUNT(*) as val FROM trade_shows`).get();

  // ── Kraft Heinz specific stats ───────────────────────────────────────────────
  let khStats = { goal_calls: 0, actual_calls: 0, cases_sold: 0, campaigns: 0, trade_shows: 0 };
  if (khId) {
    const khGoal = db.prepare(`
      SELECT COALESCE(target_value, 0) as val FROM goals
      WHERE manufacturer_id = ? AND goal_type = 'sales_calls' AND period = ? LIMIT 1
    `).get(khId, year);

    const khActual = db.prepare(`
      SELECT COUNT(DISTINCT ap.activity_id) as val
      FROM activity_products ap
      JOIN products p ON p.id = ap.product_id
      JOIN activities a ON a.id = ap.activity_id
      WHERE p.manufacturer_id = ? AND strftime('%Y', a.activity_date) = ?
    `).get(khId, year);

    const khCases = db.prepare(`
      SELECT COALESCE(SUM(op.quantity), 0) as val
      FROM opportunity_products op
      JOIN products p ON p.id = op.product_id
      JOIN opportunities o ON o.id = op.opportunity_id
      WHERE p.manufacturer_id = ? AND o.stage = 'closed_won'
    `).get(khId);

    const khCampaigns = db.prepare(`SELECT COUNT(*) as val FROM campaigns WHERE manufacturer_id = ?`).get(khId);
    const khTS = db.prepare(`
      SELECT COUNT(DISTINCT tsp.trade_show_id) as val
      FROM trade_show_products tsp
      LEFT JOIN products p ON p.id = tsp.product_id
      WHERE tsp.manufacturer_id = ? OR p.manufacturer_id = ?
    `).get(khId, khId);

    khStats = {
      goal_calls: khGoal ? khGoal.val : 0,
      actual_calls: khActual ? khActual.val : 0,
      cases_sold: khCases ? khCases.val : 0,
      campaigns: khCampaigns ? khCampaigns.val : 0,
      trade_shows: khTS ? khTS.val : 0,
    };
  }

  // ── Manufacturer activity table (all 21) ─────────────────────────────────────
  const manufacturerActivity = db.prepare(`
    SELECT
      m.id,
      m.name,
      m.tier,
      COALESCE((
        SELECT target_value FROM goals
        WHERE manufacturer_id = m.id AND goal_type = 'sales_calls' AND period = '${year}'
        LIMIT 1
      ), 0) AS goal_sales_calls,
      (
        SELECT COUNT(DISTINCT ap.activity_id)
        FROM activity_products ap
        JOIN products p ON p.id = ap.product_id
        JOIN activities a ON a.id = ap.activity_id
        WHERE p.manufacturer_id = m.id AND strftime('%Y', a.activity_date) = '${year}'
      ) AS actual_sales_calls,
      (
        SELECT COALESCE(SUM(op.quantity), 0)
        FROM opportunity_products op
        JOIN products p ON p.id = op.product_id
        JOIN opportunities o ON o.id = op.opportunity_id
        WHERE p.manufacturer_id = m.id AND o.stage = 'closed_won'
      ) AS cases_sold,
      (
        SELECT COUNT(*) FROM campaigns WHERE manufacturer_id = m.id
      ) AS campaign_count,
      (
        SELECT COUNT(DISTINCT tsp.trade_show_id)
        FROM trade_show_products tsp
        LEFT JOIN products p ON p.id = tsp.product_id
        WHERE tsp.manufacturer_id = m.id OR p.manufacturer_id = m.id
      ) AS trade_show_count
    FROM manufacturers m
    WHERE m.active = 1
    ORDER BY
      CASE m.tier WHEN 'KH' THEN 0 WHEN '1' THEN 1 WHEN '2' THEN 2 ELSE 3 END,
      m.name
  `).all();

  res.json({
    currentYear: year,
    summary: {
      goal_calls: overallGoalCalls ? overallGoalCalls.val : 0,
      actual_calls: overallActualCalls ? overallActualCalls.val : 0,
      cases_sold: overallCasesSold ? overallCasesSold.val : 0,
      campaigns: overallCampaigns ? overallCampaigns.val : 0,
      trade_shows: overallTradeShows ? overallTradeShows.val : 0,
    },
    khStats,
    manufacturerActivity,
  });
});

module.exports = router;
