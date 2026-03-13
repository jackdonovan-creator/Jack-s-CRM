const express = require('express');
const router = express.Router();
const db = require('../db');

router.get('/', (req, res) => {
  const accountsByStatus = db.prepare(`
    SELECT status, COUNT(*) as count FROM accounts GROUP BY status
  `).all();

  const accountsByType = db.prepare(`
    SELECT type, COUNT(*) as count FROM accounts GROUP BY type ORDER BY count DESC
  `).all();

  const pipeline = db.prepare(`
    SELECT
      stage,
      COUNT(*) as count,
      COALESCE(SUM(value), 0) as total_value
    FROM opportunities
    WHERE stage NOT IN ('closed_won', 'closed_lost')
    GROUP BY stage
  `).all();

  const closedWon = db.prepare(`
    SELECT COUNT(*) as count, COALESCE(SUM(value), 0) as total_value
    FROM opportunities WHERE stage = 'closed_won'
  `).get();

  const recentActivities = db.prepare(`
    SELECT a.*,
      acc.name as account_name,
      c.first_name || ' ' || c.last_name as contact_name
    FROM activities a
    LEFT JOIN accounts acc ON acc.id = a.account_id
    LEFT JOIN contacts c ON c.id = a.contact_id
    ORDER BY a.activity_date DESC, a.created_at DESC
    LIMIT 8
  `).all();

  const upcomingCloseDates = db.prepare(`
    SELECT o.*, a.name as account_name
    FROM opportunities o
    JOIN accounts a ON a.id = o.account_id
    WHERE o.stage NOT IN ('closed_won', 'closed_lost')
      AND o.expected_close_date IS NOT NULL
      AND o.expected_close_date >= date('now')
    ORDER BY o.expected_close_date ASC
    LIMIT 5
  `).all();

  const totals = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM accounts) as total_accounts,
      (SELECT COUNT(*) FROM contacts) as total_contacts,
      (SELECT COUNT(*) FROM opportunities WHERE stage NOT IN ('closed_won','closed_lost')) as open_opportunities,
      (SELECT COALESCE(SUM(value * probability / 100.0), 0) FROM opportunities WHERE stage NOT IN ('closed_won','closed_lost')) as weighted_pipeline,
      (SELECT COUNT(*) FROM manufacturers WHERE active = 1) as total_manufacturers,
      (SELECT COUNT(*) FROM distributors WHERE active = 1) as total_distributors,
      (SELECT COUNT(*) FROM campaigns) as total_campaigns,
      (SELECT COUNT(*) FROM trade_shows) as total_trade_shows
  `).get();

  // Current year activity summary
  const currentYear = new Date().getFullYear().toString();
  const activitySummary = db.prepare(`
    SELECT type, COUNT(*) as count
    FROM activities
    WHERE strftime('%Y', activity_date) = ?
    GROUP BY type
    ORDER BY count DESC
  `).all(currentYear);

  // Goals vs actuals for current year
  const goals = db.prepare(`
    SELECT g.*, m.name as manufacturer_name
    FROM goals g
    LEFT JOIN manufacturers m ON m.id = g.manufacturer_id
    WHERE g.period = ? AND g.manufacturer_id IS NULL
    ORDER BY g.goal_type
  `).all(currentYear);

  // Compute actuals inline for dashboard (simplified)
  const yearActuals = {
    sales_calls: db.prepare(`SELECT COUNT(*) as val FROM activities WHERE type IN ('visit','demo','call') AND strftime('%Y', activity_date) = ?`).get(currentYear).val,
    emails_sent: (
      db.prepare(`SELECT COUNT(*) as val FROM activities WHERE type = 'email' AND strftime('%Y', activity_date) = ?`).get(currentYear).val +
      db.prepare(`SELECT COUNT(*) as val FROM campaigns WHERE status = 'sent' AND strftime('%Y', sent_date) = ?`).get(currentYear).val
    ),
    trade_shows: db.prepare(`SELECT COUNT(*) as val FROM trade_shows WHERE strftime('%Y', show_date) = ?`).get(currentYear).val,
    new_accounts: db.prepare(`SELECT COUNT(*) as val FROM accounts WHERE strftime('%Y', created_at) = ?`).get(currentYear).val,
    revenue: db.prepare(`SELECT COALESCE(SUM(value), 0) as val FROM opportunities WHERE stage = 'closed_won' AND strftime('%Y', expected_close_date) = ?`).get(currentYear).val,
  };

  const goalsWithActuals = goals.map(g => ({
    ...g,
    actual_value: yearActuals[g.goal_type] || 0,
  }));

  // Top operators by opportunity value
  const topOperators = db.prepare(`
    SELECT a.id, a.name, a.type, a.city, a.status,
      COUNT(DISTINCT o.id) as opportunity_count,
      COALESCE(SUM(o.value), 0) as total_pipeline,
      COUNT(DISTINCT act.id) as activity_count
    FROM accounts a
    LEFT JOIN opportunities o ON o.account_id = a.id AND o.stage NOT IN ('closed_won','closed_lost')
    LEFT JOIN activities act ON act.account_id = a.id AND strftime('%Y', act.activity_date) = ?
    GROUP BY a.id
    ORDER BY total_pipeline DESC, activity_count DESC
    LIMIT 10
  `).all(currentYear);

  // Manufacturer activity summary
  const manufacturerActivity = db.prepare(`
    SELECT m.id, m.name,
      COUNT(DISTINCT ap.activity_id) as sales_call_count,
      COUNT(DISTINCT c.id) as campaign_count,
      COUNT(DISTINCT tsp.trade_show_id) as trade_show_count
    FROM manufacturers m
    LEFT JOIN products p ON p.manufacturer_id = m.id
    LEFT JOIN activity_products ap ON ap.product_id = p.id
    LEFT JOIN campaigns c ON c.manufacturer_id = m.id
    LEFT JOIN trade_show_products tsp ON (tsp.product_id = p.id OR tsp.manufacturer_id = m.id)
    WHERE m.active = 1
    GROUP BY m.id
    ORDER BY sales_call_count DESC
  `).all();

  res.json({
    totals,
    accountsByStatus,
    accountsByType,
    pipeline,
    closedWon,
    recentActivities,
    upcomingCloseDates,
    activitySummary,
    goalsWithActuals,
    yearActuals,
    topOperators,
    manufacturerActivity,
    currentYear,
  });
});

module.exports = router;
