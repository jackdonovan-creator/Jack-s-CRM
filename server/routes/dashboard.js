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
    LIMIT 5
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
      (SELECT COALESCE(SUM(value * probability / 100.0), 0) FROM opportunities WHERE stage NOT IN ('closed_won','closed_lost')) as weighted_pipeline
  `).get();

  res.json({
    totals,
    accountsByStatus,
    accountsByType,
    pipeline,
    closedWon,
    recentActivities,
    upcomingCloseDates,
  });
});

module.exports = router;
