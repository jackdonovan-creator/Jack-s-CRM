const express = require('express');
const router = express.Router();
const db = require('../db');

// Compute actuals for a given period and goal_type
function computeActual(goal_type, period, manufacturer_id) {
  // Determine date range from period (e.g. "2026", "2026-03", "2026-Q1")
  let dateFilter = '';
  const params = [];

  if (/^\d{4}$/.test(period)) {
    // Annual: 2026
    dateFilter = `strftime('%Y', date_col) = ?`;
    params.push(period);
  } else if (/^\d{4}-\d{2}$/.test(period)) {
    // Monthly: 2026-03
    dateFilter = `strftime('%Y-%m', date_col) = ?`;
    params.push(period);
  } else if (/^\d{4}-Q[1-4]$/.test(period)) {
    // Quarterly: 2026-Q1
    const [year, q] = period.split('-Q');
    const month = (parseInt(q) - 1) * 3 + 1;
    const startMonth = String(month).padStart(2, '0');
    const endMonth = String(month + 2).padStart(2, '0');
    dateFilter = `strftime('%Y', date_col) = ? AND CAST(strftime('%m', date_col) AS INTEGER) BETWEEN ${month} AND ${month + 2}`;
    params.push(year);
  } else {
    dateFilter = `strftime('%Y', date_col) = ?`;
    params.push(period.slice(0, 4));
  }

  switch (goal_type) {
    case 'sales_calls': {
      // Count visits/demos/calls linked to operators
      let q = `SELECT COUNT(*) as val FROM activities WHERE type IN ('visit', 'demo', 'call')
               AND replace(date_col, 'activity_date', activity_date) IS NOT NULL`;
      // Simpler direct query
      const mfrFilter = manufacturer_id ? `
        AND id IN (
          SELECT DISTINCT ap.activity_id FROM activity_products ap
          JOIN products p ON p.id = ap.product_id WHERE p.manufacturer_id = ?
        )` : '';
      const mfrParams = manufacturer_id ? [manufacturer_id] : [];

      let sql = `SELECT COUNT(*) as val FROM activities
                 WHERE type IN ('visit','demo','call')
                 AND strftime('%Y', activity_date) = ?`;
      const sqlParams = [period.slice(0, 4)];

      if (/^\d{4}-\d{2}$/.test(period)) {
        sql = `SELECT COUNT(*) as val FROM activities
               WHERE type IN ('visit','demo','call')
               AND strftime('%Y-%m', activity_date) = ?`;
        sqlParams[0] = period;
      } else if (/^\d{4}-Q[1-4]$/.test(period)) {
        const [year, qtr] = period.split('-Q');
        const m = (parseInt(qtr) - 1) * 3 + 1;
        sql = `SELECT COUNT(*) as val FROM activities
               WHERE type IN ('visit','demo','call')
               AND strftime('%Y', activity_date) = ?
               AND CAST(strftime('%m', activity_date) AS INTEGER) BETWEEN ${m} AND ${m+2}`;
        sqlParams[0] = year;
      }

      sql += mfrFilter;
      const result = db.prepare(sql).get(...sqlParams, ...mfrParams);
      return result ? result.val : 0;
    }

    case 'emails_sent': {
      // Count email activities + campaigns sent
      let sql = `SELECT COUNT(*) as val FROM activities WHERE type = 'email'
                 AND strftime('%Y', activity_date) = ?`;
      const sqlParams = [period.slice(0, 4)];

      if (/^\d{4}-\d{2}$/.test(period)) {
        sql = sql.replace(`strftime('%Y', activity_date) = ?`, `strftime('%Y-%m', activity_date) = ?`);
        sqlParams[0] = period;
      } else if (/^\d{4}-Q[1-4]$/.test(period)) {
        const [year, qtr] = period.split('-Q');
        const m = (parseInt(qtr) - 1) * 3 + 1;
        sql = `SELECT COUNT(*) as val FROM activities WHERE type = 'email'
               AND strftime('%Y', activity_date) = ?
               AND CAST(strftime('%m', activity_date) AS INTEGER) BETWEEN ${m} AND ${m+2}`;
        sqlParams[0] = year;
      }

      const emailActs = db.prepare(sql).get(...sqlParams);

      // Also count campaigns sent
      let campSql = `SELECT COUNT(*) as val FROM campaigns WHERE status = 'sent'
                     AND strftime('%Y', sent_date) = ?`;
      const campParams = [period.slice(0, 4)];
      if (manufacturer_id) { campSql += ` AND manufacturer_id = ?`; campParams.push(manufacturer_id); }

      const camps = db.prepare(campSql).get(...campParams);

      return (emailActs ? emailActs.val : 0) + (camps ? camps.val : 0);
    }

    case 'trade_shows': {
      let sql = `SELECT COUNT(*) as val FROM trade_shows WHERE strftime('%Y', show_date) = ?`;
      const sqlParams = [period.slice(0, 4)];
      if (/^\d{4}-\d{2}$/.test(period)) {
        sql = sql.replace(`strftime('%Y', show_date) = ?`, `strftime('%Y-%m', show_date) = ?`);
        sqlParams[0] = period;
      }
      const result = db.prepare(sql).get(...sqlParams);
      return result ? result.val : 0;
    }

    case 'new_accounts': {
      let sql = `SELECT COUNT(*) as val FROM accounts WHERE strftime('%Y', created_at) = ?`;
      const sqlParams = [period.slice(0, 4)];
      if (/^\d{4}-\d{2}$/.test(period)) {
        sql = sql.replace(`strftime('%Y', created_at) = ?`, `strftime('%Y-%m', created_at) = ?`);
        sqlParams[0] = period;
      }
      const result = db.prepare(sql).get(...sqlParams);
      return result ? result.val : 0;
    }

    case 'revenue': {
      let sql = `SELECT COALESCE(SUM(value), 0) as val FROM opportunities
                 WHERE stage = 'closed_won' AND strftime('%Y', expected_close_date) = ?`;
      const sqlParams = [period.slice(0, 4)];
      if (/^\d{4}-\d{2}$/.test(period)) {
        sql = sql.replace(`strftime('%Y', expected_close_date) = ?`, `strftime('%Y-%m', expected_close_date) = ?`);
        sqlParams[0] = period;
      }
      const result = db.prepare(sql).get(...sqlParams);
      return result ? result.val : 0;
    }

    default:
      return 0;
  }
}

// GET all goals with actuals
router.get('/', (req, res) => {
  const { manufacturer_id, period } = req.query;
  let query = `
    SELECT g.*, m.name as manufacturer_name
    FROM goals g
    LEFT JOIN manufacturers m ON m.id = g.manufacturer_id
    WHERE 1=1
  `;
  const params = [];

  if (manufacturer_id) { query += ` AND g.manufacturer_id = ?`; params.push(manufacturer_id); }
  if (period) { query += ` AND g.period = ?`; params.push(period); }

  query += ` ORDER BY g.period DESC, g.goal_type`;

  const goals = db.prepare(query).all(...params);

  // Compute actuals for each goal
  const goalsWithActuals = goals.map(goal => ({
    ...goal,
    actual_value: computeActual(goal.goal_type, goal.period, goal.manufacturer_id),
  }));

  res.json(goalsWithActuals);
});

// GET actuals summary for a period (no goals needed)
router.get('/actuals', (req, res) => {
  const { period = new Date().getFullYear().toString(), manufacturer_id } = req.query;
  const mfrId = manufacturer_id ? parseInt(manufacturer_id) : null;

  res.json({
    period,
    sales_calls: computeActual('sales_calls', period, mfrId),
    emails_sent: computeActual('emails_sent', period, mfrId),
    trade_shows: computeActual('trade_shows', period, mfrId),
    new_accounts: computeActual('new_accounts', period, mfrId),
    revenue: computeActual('revenue', period, mfrId),
  });
});

// POST create goal
router.post('/', (req, res) => {
  const { manufacturer_id, goal_type, period, target_value, notes } = req.body;
  if (!goal_type || !period || target_value === undefined) {
    return res.status(400).json({ error: 'goal_type, period, and target_value are required' });
  }

  const result = db.prepare(`
    INSERT INTO goals (manufacturer_id, goal_type, period, target_value, notes)
    VALUES (?, ?, ?, ?, ?)
  `).run(manufacturer_id || null, goal_type, period, target_value, notes || null);

  const goal = db.prepare(`
    SELECT g.*, m.name as manufacturer_name FROM goals g
    LEFT JOIN manufacturers m ON m.id = g.manufacturer_id WHERE g.id = ?
  `).get(result.lastInsertRowid);

  res.status(201).json({ ...goal, actual_value: computeActual(goal.goal_type, goal.period, goal.manufacturer_id) });
});

// PUT update goal
router.put('/:id', (req, res) => {
  const goal = db.prepare('SELECT * FROM goals WHERE id = ?').get(req.params.id);
  if (!goal) return res.status(404).json({ error: 'Goal not found' });

  const { manufacturer_id, goal_type, period, target_value, notes } = req.body;

  db.prepare(`
    UPDATE goals SET manufacturer_id = ?, goal_type = ?, period = ?, target_value = ?, notes = ?
    WHERE id = ?
  `).run(
    manufacturer_id !== undefined ? manufacturer_id : goal.manufacturer_id,
    goal_type || goal.goal_type,
    period || goal.period,
    target_value !== undefined ? target_value : goal.target_value,
    notes !== undefined ? notes : goal.notes,
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM goals WHERE id = ?').get(req.params.id);
  res.json({ ...updated, actual_value: computeActual(updated.goal_type, updated.period, updated.manufacturer_id) });
});

// DELETE goal
router.delete('/:id', (req, res) => {
  const goal = db.prepare('SELECT * FROM goals WHERE id = ?').get(req.params.id);
  if (!goal) return res.status(404).json({ error: 'Goal not found' });
  db.prepare('DELETE FROM goals WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
