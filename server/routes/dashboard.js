const express = require('express');
const router = express.Router();
const db = require('../db');

const VALID_YEARS = ['2025', '2026', '2027'];
// Sales logs dated after today are planned visits, not calls made.
const SL_DONE = `activity_date <= date('now', 'localtime')`;

const Q_MONTHS = {
  1: { start: '01', end: '03' },
  2: { start: '04', end: '06' },
  3: { start: '07', end: '09' },
  4: { start: '10', end: '12' },
};

router.get('/', (req, res) => {
  const year = VALID_YEARS.includes(req.query.year) ? req.query.year : new Date().getFullYear().toString();
  const qParam = parseInt(req.query.quarter);
  const quarter = [1, 2, 3, 4].includes(qParam) ? qParam : null;
  const yearInt = parseInt(year);
  const userId = req.query.user_id ? parseInt(req.query.user_id) : null;

  // Build SQL snippets for filtering by year + optional quarter
  function dateCond(col) {
    const base = `strftime('%Y', ${col}) = '${year}'`;
    if (!quarter) return base;
    const { start, end } = Q_MONTHS[quarter];
    return `${base} AND strftime('%m', ${col}) BETWEEN '${start}' AND '${end}'`;
  }

  // ── Find Kraft Heinz ────────────────────────────────────────────────────────
  const kh = db.prepare(`SELECT id FROM manufacturers WHERE tier = 'KH' LIMIT 1`).get();
  const khId = kh ? kh.id : null;

  // ── Overall summary stats ───────────────────────────────────────────────────
  // Goal calls: current user's sales_targets (matches ManagerGoals page)
  const userFilter = userId ? `AND user_id = ${userId}` : '';
  const goalCallsRow = quarter
    ? db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE year = ? AND quarter = ? ${userFilter}`).get(yearInt, quarter)
    : db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE year = ? ${userFilter}`).get(yearInt);

  // A rep's goal is their own targets, so their actual is the operator calls
  // they logged. With no rep selected, count every call made.
  const actualCallsRow = userId
    ? db.prepare(`
        SELECT COUNT(*) as val FROM sales_logs
        WHERE user_id = ? AND type = 'operator_call' AND ${SL_DONE} AND ${dateCond('activity_date')}
      `).get(userId)
    : db.prepare(`
        SELECT COUNT(DISTINCT id) as val FROM activities
        WHERE type IN ('visit','demo','call') AND ${dateCond('activity_date')}
      `).get();

  // Annual Cases Won: yearly case volume on deals marked Won with a close date
  // in the period. annual_cases equals the deal's SKU-line total (kept in sync
  // in routes/opportunities.js), so this matches the Pipeline page's Won card.
  const casesSoldRow = db.prepare(`
    SELECT COALESCE(SUM(o.annual_cases), 0) as val
    FROM opportunities o
    WHERE o.stage = 'won' AND ${dateCond('o.expected_close_date')}
  `).get();

  const campaignsRow = db.prepare(`
    SELECT COUNT(*) as val FROM campaigns
    WHERE status = 'sent' AND ${dateCond('sent_date')}
  `).get();

  const tradeShowsRow = db.prepare(`
    SELECT COUNT(*) as val FROM trade_shows WHERE ${dateCond('show_date')}
  `).get();

  // ── Kraft Heinz specific stats ──────────────────────────────────────────────
  let khStats = { goal_calls: 0, actual_calls: 0, cases_sold: 0, campaigns: 0, trade_shows: 0 };
  if (khId) {
    const khGoalRow = quarter
      ? db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE manufacturer_id = ? AND year = ? AND quarter = ? ${userFilter}`).get(khId, yearInt, quarter)
      : db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE manufacturer_id = ? AND year = ? ${userFilter}`).get(khId, yearInt);

    const khActualRow = userId
      ? db.prepare(`
          SELECT COUNT(*) as val FROM sales_logs
          WHERE user_id = ? AND manufacturer_id = ? AND type = 'operator_call' AND ${SL_DONE} AND ${dateCond('activity_date')}
        `).get(userId, khId)
      : db.prepare(`
          SELECT COUNT(DISTINCT ap.activity_id) as val
          FROM activity_products ap
          JOIN products p ON p.id = ap.product_id
          JOIN activities a ON a.id = ap.activity_id
          WHERE p.manufacturer_id = ? AND ${dateCond('a.activity_date')}
        `).get(khId);

    const khCasesRow = db.prepare(`
      SELECT COALESCE(SUM(op.quantity), 0) as val
      FROM opportunity_products op
      JOIN products p ON p.id = op.product_id
      JOIN opportunities o ON o.id = op.opportunity_id
      WHERE p.manufacturer_id = ? AND o.stage = 'won' AND ${dateCond('o.expected_close_date')}
    `).get(khId);

    const khCampsRow = db.prepare(`
      SELECT COUNT(*) as val FROM campaigns
      WHERE manufacturer_id = ? AND status = 'sent' AND ${dateCond('sent_date')}
    `).get(khId);

    const khTSRow = db.prepare(`
      SELECT COUNT(DISTINCT tsp.trade_show_id) as val
      FROM trade_show_products tsp
      LEFT JOIN products p ON p.id = tsp.product_id
      JOIN trade_shows ts ON ts.id = tsp.trade_show_id
      WHERE (tsp.manufacturer_id = ? OR p.manufacturer_id = ?) AND ${dateCond('ts.show_date')}
    `).get(khId, khId);

    khStats = {
      goal_calls: khGoalRow ? khGoalRow.val : 0,
      actual_calls: khActualRow ? khActualRow.val : 0,
      cases_sold: khCasesRow ? khCasesRow.val : 0,
      campaigns: khCampsRow ? khCampsRow.val : 0,
      trade_shows: khTSRow ? khTSRow.val : 0,
    };
  }

  // ── Manufacturer activity table ─────────────────────────────────────────────
  const qAct = quarter
    ? `AND strftime('%Y', a.activity_date) = '${year}' AND strftime('%m', a.activity_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
    : `AND strftime('%Y', a.activity_date) = '${year}'`;

  const qClose = quarter
    ? `AND strftime('%Y', o.expected_close_date) = '${year}' AND strftime('%m', o.expected_close_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
    : `AND strftime('%Y', o.expected_close_date) = '${year}'`;

  const qCamp = quarter
    ? `AND strftime('%Y', sent_date) = '${year}' AND strftime('%m', sent_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}' AND status = 'sent'`
    : `AND strftime('%Y', sent_date) = '${year}' AND status = 'sent'`;

  const qTS = quarter
    ? `AND strftime('%Y', ts.show_date) = '${year}' AND strftime('%m', ts.show_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
    : `AND strftime('%Y', ts.show_date) = '${year}'`;

  const qGoal = quarter
    ? `AND year = ${yearInt} AND quarter = ${quarter} ${userFilter}`
    : `AND year = ${yearInt} ${userFilter}`;

  const qTargets = quarter
    ? `AND year = ${yearInt} AND quarter = ${quarter} ${userFilter}`
    : `AND year = ${yearInt} ${userFilter}`;

  const manufacturerActivity = db.prepare(`
    SELECT
      m.id,
      m.name,
      m.tier,
      COALESCE((
        SELECT SUM(sales_calls) FROM sales_targets
        WHERE manufacturer_id = m.id ${qGoal}
      ), 0) AS goal_sales_calls,
      ${userId ? `(
        SELECT COUNT(*) FROM sales_logs sl
        WHERE sl.user_id = ${userId} AND sl.manufacturer_id = m.id AND sl.type = 'operator_call'
          AND sl.${SL_DONE} ${qAct.replace(/a\.activity_date/g, 'sl.activity_date')}
      )` : `(
        SELECT COUNT(DISTINCT ap.activity_id)
        FROM activity_products ap
        JOIN products p ON p.id = ap.product_id
        JOIN activities a ON a.id = ap.activity_id
        WHERE p.manufacturer_id = m.id ${qAct}
      )`} AS actual_sales_calls,
      (
        SELECT COALESCE(SUM(op.quantity), 0)
        FROM opportunity_products op
        JOIN products p ON p.id = op.product_id
        JOIN opportunities o ON o.id = op.opportunity_id
        WHERE p.manufacturer_id = m.id AND o.stage = 'won' ${qClose}
      ) AS cases_sold,
      (
        SELECT COUNT(*) FROM campaigns WHERE manufacturer_id = m.id ${qCamp}
      ) AS campaign_count,
      (
        SELECT COUNT(DISTINCT tsp.trade_show_id)
        FROM trade_show_products tsp
        LEFT JOIN products p ON p.id = tsp.product_id
        JOIN trade_shows ts ON ts.id = tsp.trade_show_id
        WHERE (tsp.manufacturer_id = m.id OR p.manufacturer_id = m.id) ${qTS}
      ) AS trade_show_count,
      (
        SELECT COUNT(*) FROM operator_call_targets
        WHERE manufacturer_id = m.id ${qTargets}
      ) AS has_targets,
      (
        SELECT COUNT(*) FROM operator_call_targets oct
        WHERE oct.manufacturer_id = m.id ${qTargets}
        AND EXISTS (
          SELECT 1 FROM operator_call_target_clients octc
          JOIN opportunities o ON o.id = octc.opportunity_id
          WHERE octc.target_id = oct.id AND o.stage IN ('won','lost')
        )
      ) AS targets_resolved
    FROM manufacturers m
    WHERE m.active = 1
    ORDER BY
      CASE m.tier WHEN 'KH' THEN 0 WHEN '1' THEN 1 WHEN '2' THEN 2 ELSE 3 END,
      m.name
  `).all();

  res.json({
    currentYear: year,
    currentQuarter: quarter,
    summary: {
      goal_calls: goalCallsRow ? goalCallsRow.val : 0,
      actual_calls: actualCallsRow ? actualCallsRow.val : 0,
      cases_sold: casesSoldRow ? casesSoldRow.val : 0,
      campaigns: campaignsRow ? campaignsRow.val : 0,
      trade_shows: tradeShowsRow ? tradeShowsRow.val : 0,
    },
    khStats,
    manufacturerActivity,
    khRanking: (() => {
      if (!userId || !khId) return null;
      const slDateCond = quarter
        ? `strftime('%Y', activity_date) = '${year}' AND strftime('%m', activity_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
        : `strftime('%Y', activity_date) = '${year}'`;
      const khCallRanks = db.prepare(`
        SELECT user_id, COUNT(*) as val FROM sales_logs
        WHERE type = 'operator_call' AND manufacturer_id = ${khId} AND ${SL_DONE} AND ${slDateCond}
        GROUP BY user_id ORDER BY val DESC
      `).all();
      const khSaleRanks = db.prepare(`
        SELECT user_id, COUNT(*) as val FROM sales_logs
        WHERE type = 'operator_call' AND outcome = 'sale' AND manufacturer_id = ${khId} AND ${SL_DONE} AND ${slDateCond}
        GROUP BY user_id ORDER BY val DESC
      `).all();
      const totalReps = Math.max(khCallRanks.length, khSaleRanks.length, 1);
      const callPos = khCallRanks.findIndex(r => r.user_id === userId) + 1 || null;
      const salePos = khSaleRanks.findIndex(r => r.user_id === userId) + 1 || null;
      return { actual_calls: callPos, cases_sold: salePos, total_reps: totalReps };
    })(),
    ranking: (() => {
      if (!userId) return null;
      const slDateCond = quarter
        ? `strftime('%Y', activity_date) = '${year}' AND strftime('%m', activity_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
        : `strftime('%Y', activity_date) = '${year}'`;
      const callRanks = db.prepare(`
        SELECT user_id, COUNT(*) as val FROM sales_logs
        WHERE type = 'operator_call' AND ${SL_DONE} AND ${slDateCond}
        GROUP BY user_id ORDER BY val DESC
      `).all();
      const saleRanks = db.prepare(`
        SELECT user_id, COUNT(*) as val FROM sales_logs
        WHERE type = 'operator_call' AND outcome = 'sale' AND ${SL_DONE} AND ${slDateCond}
        GROUP BY user_id ORDER BY val DESC
      `).all();
      const totalReps = Math.max(callRanks.length, saleRanks.length, 1);
      const callPos  = callRanks.findIndex(r => r.user_id === userId) + 1 || null;
      const salePos  = saleRanks.findIndex(r => r.user_id === userId) + 1 || null;
      return { actual_calls: callPos, cases_sold: salePos, total_reps: totalReps };
    })(),
  });
});

router.get('/manager', (req, res) => {
  const year = VALID_YEARS.includes(req.query.year) ? req.query.year : new Date().getFullYear().toString();
  const qParam = parseInt(req.query.quarter);
  const quarter = [1, 2, 3, 4].includes(qParam) ? qParam : null;
  const yearInt = parseInt(year);

  function dateCond(col) {
    const base = `strftime('%Y', ${col}) = '${year}'`;
    if (!quarter) return base;
    const { start, end } = Q_MONTHS[quarter];
    return `${base} AND strftime('%m', ${col}) BETWEEN '${start}' AND '${end}'`;
  }

  const kh = db.prepare(`SELECT id FROM manufacturers WHERE tier = 'KH' LIMIT 1`).get();
  const khId = kh ? kh.id : null;

  // ── Summary (all reps combined) ─────────────────────────────────────────────
  const goalCallsRow = quarter
    ? db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE year = ? AND quarter = ?`).get(yearInt, quarter)
    : db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE year = ?`).get(yearInt);

  const actualCallsRow = db.prepare(`
    SELECT COUNT(DISTINCT id) as val FROM activities
    WHERE type IN ('visit','demo','call') AND ${dateCond('activity_date')}
  `).get();

  // Annual Cases Won: yearly case volume on deals marked Won with a close date
  // in the period. annual_cases equals the deal's SKU-line total (kept in sync
  // in routes/opportunities.js), so this matches the Pipeline page's Won card.
  const casesSoldRow = db.prepare(`
    SELECT COALESCE(SUM(o.annual_cases), 0) as val
    FROM opportunities o
    WHERE o.stage = 'won' AND ${dateCond('o.expected_close_date')}
  `).get();

  const campaignsRow = db.prepare(`
    SELECT COUNT(*) as val FROM campaigns
    WHERE status = 'sent' AND ${dateCond('sent_date')}
  `).get();

  const tradeShowsRow = db.prepare(`
    SELECT COUNT(*) as val FROM trade_shows WHERE ${dateCond('show_date')}
  `).get();

  // ── KH stats ─────────────────────────────────────────────────────────────────
  let khStats = { goal_calls: 0, actual_calls: 0, cases_sold: 0, campaigns: 0, trade_shows: 0 };
  if (khId) {
    const khGoalRow = quarter
      ? db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE manufacturer_id = ? AND year = ? AND quarter = ?`).get(khId, yearInt, quarter)
      : db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE manufacturer_id = ? AND year = ?`).get(khId, yearInt);

    const khActualRow = db.prepare(`
      SELECT COUNT(DISTINCT ap.activity_id) as val
      FROM activity_products ap
      JOIN products p ON p.id = ap.product_id
      JOIN activities a ON a.id = ap.activity_id
      WHERE p.manufacturer_id = ? AND ${dateCond('a.activity_date')}
    `).get(khId);

    const khCasesRow = db.prepare(`
      SELECT COALESCE(SUM(op.quantity), 0) as val
      FROM opportunity_products op
      JOIN products p ON p.id = op.product_id
      JOIN opportunities o ON o.id = op.opportunity_id
      WHERE p.manufacturer_id = ? AND o.stage = 'won' AND ${dateCond('o.expected_close_date')}
    `).get(khId);

    const khCampsRow = db.prepare(`
      SELECT COUNT(*) as val FROM campaigns
      WHERE manufacturer_id = ? AND status = 'sent' AND ${dateCond('sent_date')}
    `).get(khId);

    const khTSRow = db.prepare(`
      SELECT COUNT(DISTINCT tsp.trade_show_id) as val
      FROM trade_show_products tsp
      LEFT JOIN products p ON p.id = tsp.product_id
      JOIN trade_shows ts ON ts.id = tsp.trade_show_id
      WHERE (tsp.manufacturer_id = ? OR p.manufacturer_id = ?) AND ${dateCond('ts.show_date')}
    `).get(khId, khId);

    khStats = {
      goal_calls: khGoalRow ? khGoalRow.val : 0,
      actual_calls: khActualRow ? khActualRow.val : 0,
      cases_sold: khCasesRow ? khCasesRow.val : 0,
      campaigns: khCampsRow ? khCampsRow.val : 0,
      trade_shows: khTSRow ? khTSRow.val : 0,
    };
  }

  // ── Manufacturer activity table (all reps) ──────────────────────────────────
  const qAct = quarter
    ? `AND strftime('%Y', a.activity_date) = '${year}' AND strftime('%m', a.activity_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
    : `AND strftime('%Y', a.activity_date) = '${year}'`;

  const qClose = quarter
    ? `AND strftime('%Y', o.expected_close_date) = '${year}' AND strftime('%m', o.expected_close_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
    : `AND strftime('%Y', o.expected_close_date) = '${year}'`;

  const qCamp = quarter
    ? `AND strftime('%Y', sent_date) = '${year}' AND strftime('%m', sent_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}' AND status = 'sent'`
    : `AND strftime('%Y', sent_date) = '${year}' AND status = 'sent'`;

  const qTS = quarter
    ? `AND strftime('%Y', ts.show_date) = '${year}' AND strftime('%m', ts.show_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
    : `AND strftime('%Y', ts.show_date) = '${year}'`;

  const qGoal = quarter
    ? `AND year = ${yearInt} AND quarter = ${quarter}`
    : `AND year = ${yearInt}`;

  const qTargetsMgr = quarter
    ? `AND year = ${yearInt} AND quarter = ${quarter}`
    : `AND year = ${yearInt}`;

  const manufacturerActivity = db.prepare(`
    SELECT
      m.id, m.name, m.tier,
      COALESCE((SELECT SUM(sales_calls) FROM sales_targets WHERE manufacturer_id = m.id ${qGoal}), 0) AS goal_sales_calls,
      (SELECT COUNT(DISTINCT ap.activity_id) FROM activity_products ap JOIN products p ON p.id = ap.product_id JOIN activities a ON a.id = ap.activity_id WHERE p.manufacturer_id = m.id ${qAct}) AS actual_sales_calls,
      (SELECT COALESCE(SUM(op.quantity), 0) FROM opportunity_products op JOIN products p ON p.id = op.product_id JOIN opportunities o ON o.id = op.opportunity_id WHERE p.manufacturer_id = m.id AND o.stage = 'won' ${qClose}) AS cases_sold,
      (SELECT COUNT(*) FROM campaigns WHERE manufacturer_id = m.id ${qCamp}) AS campaign_count,
      (SELECT COUNT(DISTINCT tsp.trade_show_id) FROM trade_show_products tsp LEFT JOIN products p ON p.id = tsp.product_id JOIN trade_shows ts ON ts.id = tsp.trade_show_id WHERE (tsp.manufacturer_id = m.id OR p.manufacturer_id = m.id) ${qTS}) AS trade_show_count,
      (SELECT COUNT(*) FROM operator_call_targets WHERE manufacturer_id = m.id ${qTargetsMgr}) AS has_targets,
      (SELECT COUNT(*) FROM operator_call_targets oct WHERE oct.manufacturer_id = m.id ${qTargetsMgr}
        AND EXISTS (
          SELECT 1 FROM operator_call_target_clients octc
          JOIN opportunities o ON o.id = octc.opportunity_id
          WHERE octc.target_id = oct.id AND o.stage IN ('won','lost')
        )
      ) AS targets_resolved
    FROM manufacturers m WHERE m.active = 1
    ORDER BY CASE m.tier WHEN 'KH' THEN 0 WHEN '1' THEN 1 WHEN '2' THEN 2 ELSE 3 END, m.name
  `).all();

  // ── Team performance (per rep) ───────────────────────────────────────────────
  // actual_calls per rep: the operator calls that rep logged (matches their own dashboard)
  const repUsers = db.prepare(`SELECT id, name FROM users WHERE role = 'rep' ORDER BY name`).all();
  const teamPerformance = repUsers.map(u => {
    const gRow = quarter
      ? db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE user_id = ? AND year = ? AND quarter = ?`).get(u.id, yearInt, quarter)
      : db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE user_id = ? AND year = ?`).get(u.id, yearInt);

    const initiativesRow = quarter
      ? db.prepare(`SELECT COUNT(*) as val FROM operator_call_targets WHERE user_id = ? AND year = ? AND quarter = ?`).get(u.id, yearInt, quarter)
      : db.prepare(`SELECT COUNT(*) as val FROM operator_call_targets WHERE user_id = ? AND year = ?`).get(u.id, yearInt);

    const initiativesResolvedRow = quarter
      ? db.prepare(`SELECT COUNT(*) as val FROM operator_call_targets oct WHERE oct.user_id = ? AND oct.year = ? AND oct.quarter = ? AND EXISTS (
          SELECT 1 FROM operator_call_target_clients octc JOIN opportunities o ON o.id = octc.opportunity_id
          WHERE octc.target_id = oct.id AND o.stage IN ('won','lost')
        )`).get(u.id, yearInt, quarter)
      : db.prepare(`SELECT COUNT(*) as val FROM operator_call_targets oct WHERE oct.user_id = ? AND oct.year = ? AND EXISTS (
          SELECT 1 FROM operator_call_target_clients octc JOIN opportunities o ON o.id = octc.opportunity_id
          WHERE octc.target_id = oct.id AND o.stage IN ('won','lost')
        )`).get(u.id, yearInt);

    const tradeShowActRow = db.prepare(`
      SELECT COUNT(*) as val FROM trade_shows WHERE ${dateCond('show_date')}
    `).get();

    const repCallsRow = db.prepare(`
      SELECT COUNT(*) as val FROM sales_logs
      WHERE user_id = ? AND type = 'operator_call' AND ${SL_DONE} AND ${dateCond('activity_date')}
    `).get(u.id);

    return {
      user_id: u.id,
      name: u.name,
      goal_calls: gRow ? gRow.val : 0,
      actual_calls: repCallsRow ? repCallsRow.val : 0,
      initiatives: initiativesRow ? initiativesRow.val : 0,
      initiatives_resolved: initiativesResolvedRow ? initiativesResolvedRow.val : 0,
      trade_shows: tradeShowActRow ? tradeShowActRow.val : 0,
    };
  });

  res.json({
    currentYear: year,
    currentQuarter: quarter,
    summary: {
      goal_calls: goalCallsRow ? goalCallsRow.val : 0,
      actual_calls: actualCallsRow ? actualCallsRow.val : 0,
      cases_sold: casesSoldRow ? casesSoldRow.val : 0,
      campaigns: campaignsRow ? campaignsRow.val : 0,
      trade_shows: tradeShowsRow ? tradeShowsRow.val : 0,
    },
    khStats,
    manufacturerActivity,
    teamPerformance,
  });
});

// ── Client Dashboard ──────────────────────────────────────────────────────────
router.get('/clients', (req, res) => {
  const year = VALID_YEARS.includes(req.query.year) ? req.query.year : new Date().getFullYear().toString();
  const qParam = parseInt(req.query.quarter);
  const quarter = [1, 2, 3, 4].includes(qParam) ? qParam : null;
  const yearInt = parseInt(year);
  const priorYear = String(yearInt - 1);

  function dateCond(col) {
    const base = `strftime('%Y', ${col}) = '${year}'`;
    if (!quarter) return base;
    const { start, end } = Q_MONTHS[quarter];
    return `${base} AND strftime('%m', ${col}) BETWEEN '${start}' AND '${end}'`;
  }

  const rows = db.prepare(`
    SELECT
      a.id,
      a.name,
      a.type,
      a.status,
      a.city,
      a.state,
      a.annual_revenue,
      d.name  AS distributor_name,

      -- Sales calls this period (activities linked to account)
      (
        SELECT COUNT(*)
        FROM activities act
        WHERE act.account_id = a.id
          AND act.type IN ('visit','demo','call')
          AND ${dateCond('act.activity_date')}
      ) AS calls_period,

      -- Total calls all time
      (
        SELECT COUNT(*)
        FROM activities act
        WHERE act.account_id = a.id
          AND act.type IN ('visit','demo','call')
      ) AS calls_total,

      -- Last contact date
      (
        SELECT MAX(act.activity_date)
        FROM activities act
        WHERE act.account_id = a.id
      ) AS last_contact,

      -- Open opportunities (planning + in_process)
      (
        SELECT COUNT(*)
        FROM opportunities o
        WHERE o.account_id = a.id
          AND o.stage IN ('planning','in_process')
      ) AS open_opps,

      -- Pipeline annual cases (open deals)
      (
        SELECT COALESCE(SUM(o.annual_cases), 0)
        FROM opportunities o
        WHERE o.account_id = a.id
          AND o.stage IN ('planning','in_process')
      ) AS pipeline_cases,

      -- Won annual cases — current year
      (
        SELECT COALESCE(SUM(o.annual_cases), 0)
        FROM opportunities o
        WHERE o.account_id = a.id
          AND o.stage = 'won'
          AND strftime('%Y', o.expected_close_date) = '${year}'
      ) AS won_cases_current,

      -- Won annual cases — prior year
      (
        SELECT COALESCE(SUM(o.annual_cases), 0)
        FROM opportunities o
        WHERE o.account_id = a.id
          AND o.stage = 'won'
          AND strftime('%Y', o.expected_close_date) = '${priorYear}'
      ) AS won_cases_prior,

      -- Operator call logs (sales_logs) this period
      (
        SELECT COUNT(*)
        FROM sales_logs sl
        WHERE sl.operator_name = a.name
          AND sl.type = 'operator_call'
          AND sl.${SL_DONE}
          AND ${dateCond('sl.activity_date')}
      ) AS op_calls_period,

      -- Sale outcomes this period
      (
        SELECT COUNT(*)
        FROM sales_logs sl
        WHERE sl.operator_name = a.name
          AND sl.type = 'operator_call'
          AND sl.outcome = 'sale'
          AND ${dateCond('sl.activity_date')}
      ) AS op_sales_period

    FROM accounts a
    LEFT JOIN distributors d ON d.id = a.distributor_id
    WHERE a.id IN (
      SELECT DISTINCT account_id FROM activities WHERE account_id IS NOT NULL
      UNION
      SELECT DISTINCT account_id FROM opportunities  WHERE account_id IS NOT NULL
    )
    ORDER BY a.name
  `).all();

  // Compute revenue growth % server-side
  const clients = rows.map(r => {
    let revenue_growth_pct = null;
    if (r.won_cases_prior > 0) {
      revenue_growth_pct = Math.round(((r.won_cases_current - r.won_cases_prior) / r.won_cases_prior) * 100);
    } else if (r.won_cases_current > 0) {
      revenue_growth_pct = null; // new business — no prior base
    }
    return { ...r, revenue_growth_pct };
  });

  res.json({ clients, currentYear: year, priorYear, currentQuarter: quarter });
});

// ── CEO KPI Card Detail ────────────────────────────────────────────────────────
// GET /dashboard/ceo/detail?type=actual_calls|cases_sold|pipeline|trade_shows|goal_calls&year=&quarter=
router.get('/ceo/detail', (req, res) => {
  const year    = VALID_YEARS.includes(req.query.year) ? req.query.year : new Date().getFullYear().toString();
  const qParam  = parseInt(req.query.quarter);
  const quarter = [1, 2, 3, 4].includes(qParam) ? qParam : null;
  const yearInt = parseInt(year);
  const type    = req.query.type;

  function dateCond(col) {
    const base = `strftime('%Y', ${col}) = '${year}'`;
    if (!quarter) return base;
    const { start, end } = Q_MONTHS[quarter];
    return `${base} AND strftime('%m', ${col}) BETWEEN '${start}' AND '${end}'`;
  }

  try {
    if (type === 'actual_calls') {
      const rows = db.prepare(`
        SELECT
          a.id, a.activity_date, a.type, a.notes,
          acc.name  AS account_name,
          c.first_name || ' ' || c.last_name AS contact_name,
          GROUP_CONCAT(DISTINCT m.name) AS manufacturers
        FROM activities a
        LEFT JOIN accounts      acc ON acc.id = a.account_id
        LEFT JOIN contacts      c   ON c.id   = a.contact_id
        LEFT JOIN activity_products ap ON ap.activity_id = a.id
        LEFT JOIN products      p   ON p.id   = ap.product_id
        LEFT JOIN manufacturers m   ON m.id   = p.manufacturer_id
        WHERE a.type IN ('visit','demo','call') AND ${dateCond('a.activity_date')}
        GROUP BY a.id
        ORDER BY a.activity_date DESC
      `).all();
      return res.json({ type, rows });
    }

    if (type === 'cases_sold') {
      // One row per SKU (opportunity_product), only won deals with quantity > 0
      const rows = db.prepare(`
        SELECT
          op.id,
          o.expected_close_date,
          acc.name  AS account_name,
          (
            SELECT u.name FROM operator_call_target_clients octc
            JOIN operator_call_targets oct ON oct.id = octc.target_id
            JOIN users u ON u.id = oct.user_id
            WHERE octc.opportunity_id = o.id LIMIT 1
          ) AS rep_name,
          m.name    AS client_name,
          p.name    AS sku,
          op.quantity AS annual_volume
        FROM opportunity_products op
        JOIN opportunities o  ON o.id  = op.opportunity_id
        JOIN products p       ON p.id  = op.product_id
        LEFT JOIN manufacturers m   ON m.id  = p.manufacturer_id
        LEFT JOIN accounts      acc ON acc.id = o.account_id
        WHERE o.stage = 'won' AND op.quantity > 0 AND ${dateCond('o.expected_close_date')}
        ORDER BY o.expected_close_date DESC, acc.name, m.name, p.name
      `).all();
      return res.json({ type, rows });
    }

    if (type === 'pipeline') {
      const rows = db.prepare(`
        SELECT
          o.id, o.title, o.stage, o.expected_close_date,
          o.annual_cases,
          acc.name AS account_name,
          c.first_name || ' ' || c.last_name AS contact_name,
          GROUP_CONCAT(DISTINCT p.name) AS products
        FROM opportunities o
        LEFT JOIN accounts  acc ON acc.id = o.account_id
        LEFT JOIN contacts  c   ON c.id   = o.contact_id
        LEFT JOIN opportunity_products op ON op.opportunity_id = o.id
        LEFT JOIN products  p   ON p.id   = op.product_id
        WHERE o.stage IN ('planning','in_process')
          AND (${dateCond('o.expected_close_date')} OR o.stage = 'planning')
        GROUP BY o.id
        ORDER BY o.expected_close_date ASC
      `).all();
      return res.json({ type, rows });
    }

    if (type === 'trade_shows') {
      const rows = db.prepare(`
        SELECT
          ts.id, ts.name, ts.show_date, ts.location, ts.notes,
          GROUP_CONCAT(DISTINCT m.name) AS manufacturers,
          COUNT(DISTINCT tsa.user_id)   AS attendee_count
        FROM trade_shows ts
        LEFT JOIN trade_show_products tsp ON tsp.trade_show_id = ts.id
        LEFT JOIN products p   ON p.id   = tsp.product_id
        LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
        LEFT JOIN trade_show_attendees tsa ON tsa.trade_show_id = ts.id
        WHERE ${dateCond('ts.show_date')}
        GROUP BY ts.id
        ORDER BY ts.show_date DESC
      `).all();
      return res.json({ type, rows });
    }

    if (type === 'goal_calls') {
      const rows = quarter
        ? db.prepare(`
            SELECT st.*, u.name AS rep_name, m.name AS manufacturer_name
            FROM sales_targets st
            LEFT JOIN users u ON u.id = st.user_id
            LEFT JOIN manufacturers m ON m.id = st.manufacturer_id
            WHERE st.year = ? AND st.quarter = ?
            ORDER BY u.name, m.name
          `).all(yearInt, quarter)
        : db.prepare(`
            SELECT st.year, st.user_id, st.manufacturer_id,
              SUM(st.sales_calls) AS sales_calls,
              u.name AS rep_name, m.name AS manufacturer_name
            FROM sales_targets st
            LEFT JOIN users u ON u.id = st.user_id
            LEFT JOIN manufacturers m ON m.id = st.manufacturer_id
            WHERE st.year = ?
            GROUP BY st.user_id, st.manufacturer_id
            ORDER BY u.name, m.name
          `).all(yearInt);
      return res.json({ type, rows });
    }

    res.status(400).json({ error: 'Unknown detail type' });
  } catch (e) {
    console.error('CEO detail error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── CEO Dashboard ─────────────────────────────────────────────────────────────
router.get('/ceo', (req, res) => {
  const year = VALID_YEARS.includes(req.query.year) ? req.query.year : new Date().getFullYear().toString();
  const qParam = parseInt(req.query.quarter);
  const quarter = [1, 2, 3, 4].includes(qParam) ? qParam : null;
  const yearInt = parseInt(year);

  const slDateCond = quarter
    ? `strftime('%Y', activity_date) = '${year}' AND strftime('%m', activity_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
    : `strftime('%Y', activity_date) = '${year}'`;

  function dateCond(col) {
    const base = `strftime('%Y', ${col}) = '${year}'`;
    if (!quarter) return base;
    const { start, end } = Q_MONTHS[quarter];
    return `${base} AND strftime('%m', ${col}) BETWEEN '${start}' AND '${end}'`;
  }

  // ── Enterprise totals ──────────────────────────────────────────────────────
  const goalCallsRow = quarter
    ? db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE year = ? AND quarter = ?`).get(yearInt, quarter)
    : db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE year = ?`).get(yearInt);

  const actualCallsRow = db.prepare(`
    SELECT COUNT(*) as val FROM sales_logs
    WHERE type = 'operator_call' AND ${SL_DONE} AND ${slDateCond}
  `).get();

  // Annual Cases Won: yearly case volume on deals marked Won with a close date
  // in the period. annual_cases equals the deal's SKU-line total (kept in sync
  // in routes/opportunities.js), so this matches the Pipeline page's Won card.
  const casesSoldRow = db.prepare(`
    SELECT COALESCE(SUM(o.annual_cases), 0) as val
    FROM opportunities o
    WHERE o.stage = 'won' AND ${dateCond('o.expected_close_date')}
  `).get();

  const pipelineRow = db.prepare(`
    SELECT COALESCE(SUM(annual_cases), 0) as val, COUNT(*) as count
    FROM opportunities
    WHERE stage IN ('planning','in_process')
  `).get();

  const campaignsRow = db.prepare(`
    SELECT COUNT(*) as val FROM campaigns
    WHERE status = 'sent' AND ${dateCond('sent_date')}
  `).get();

  const tradeShowsRow = db.prepare(`
    SELECT COUNT(*) as val FROM trade_shows WHERE ${dateCond('show_date')}
  `).get();

  // ── Enterprise EBITDA (won opps, current vs prior year) ────────────────────
  const priorYear = String(yearInt - 1);
  function priorDateCond(col) {
    const base = `strftime('%Y', ${col}) = '${priorYear}'`;
    if (!quarter) return base;
    const { start, end } = Q_MONTHS[quarter];
    return `${base} AND strftime('%m', ${col}) BETWEEN '${start}' AND '${end}'`;
  }
  const ebitdaSql = (dc) => `
    SELECT
      COALESCE(SUM((CASE WHEN op.unit_price > 0 THEN op.unit_price ELSE COALESCE(p.list_price, 0) END) * op.quantity), 0) AS revenue,
      COALESCE(SUM((CASE WHEN op.unit_price > 0 THEN op.unit_price ELSE COALESCE(p.list_price, 0) END - COALESCE(p.cost, 0)) * op.quantity), 0) AS ebitda
    FROM opportunity_products op
    JOIN products p ON p.id = op.product_id
    JOIN opportunities o ON o.id = op.opportunity_id
    WHERE o.stage = 'won' AND ${dc}
  `;
  const ebitdaCurrent = db.prepare(ebitdaSql(dateCond('o.expected_close_date'))).get();
  const ebitdaPrior   = db.prepare(ebitdaSql(priorDateCond('o.expected_close_date'))).get();

  const ebitdaGrowthPct = (ebitdaPrior && ebitdaPrior.ebitda > 0)
    ? Math.round(((ebitdaCurrent.ebitda - ebitdaPrior.ebitda) / ebitdaPrior.ebitda) * 100)
    : null;

  // ── Pipeline by stage ──────────────────────────────────────────────────────
  const pipelineByStage = db.prepare(`
    SELECT stage,
      COUNT(*) as count,
      COALESCE(SUM(annual_cases), 0) as annual_cases
    FROM opportunities
    GROUP BY stage
  `).all();

  // ── Manufacturer activity summary ──────────────────────────────────────────
  const qActCeo   = quarter ? `AND strftime('%Y', a.activity_date) = '${year}' AND strftime('%m', a.activity_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'` : `AND strftime('%Y', a.activity_date) = '${year}'`;
  const qCloseCeo = quarter ? `AND strftime('%Y', o.expected_close_date) = '${year}' AND strftime('%m', o.expected_close_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'` : `AND strftime('%Y', o.expected_close_date) = '${year}'`;
  const qClosePrior = quarter ? `AND strftime('%Y', o.expected_close_date) = '${priorYear}' AND strftime('%m', o.expected_close_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'` : `AND strftime('%Y', o.expected_close_date) = '${priorYear}'`;
  const qTSCeo    = quarter ? `AND strftime('%Y', ts.show_date) = '${year}' AND strftime('%m', ts.show_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'` : `AND strftime('%Y', ts.show_date) = '${year}'`;
  const qGoalCeo  = quarter ? `AND year = ${yearInt} AND quarter = ${quarter}` : `AND year = ${yearInt}`;
  const revExpr   = `COALESCE(NULLIF(op.unit_price, 0), p.list_price, 0)`;

  const manufacturerActivity = db.prepare(`
    SELECT
      m.id, m.name, m.tier,
      COALESCE((SELECT SUM(sales_calls) FROM sales_targets WHERE manufacturer_id = m.id ${qGoalCeo}), 0) AS goal_sales_calls,
      (SELECT COUNT(DISTINCT ap.activity_id) FROM activity_products ap JOIN products p ON p.id = ap.product_id JOIN activities a ON a.id = ap.activity_id WHERE p.manufacturer_id = m.id ${qActCeo}) AS actual_sales_calls,
      (SELECT COALESCE(SUM(op.quantity), 0) FROM opportunity_products op JOIN products p ON p.id = op.product_id JOIN opportunities o ON o.id = op.opportunity_id WHERE p.manufacturer_id = m.id AND o.stage = 'won' ${qCloseCeo}) AS cases_sold,
      (SELECT COUNT(DISTINCT tsp.trade_show_id) FROM trade_show_products tsp LEFT JOIN products p ON p.id = tsp.product_id JOIN trade_shows ts ON ts.id = tsp.trade_show_id WHERE (tsp.manufacturer_id = m.id OR p.manufacturer_id = m.id) ${qTSCeo}) AS trade_show_count,
      (SELECT COUNT(*) FROM operator_call_targets WHERE manufacturer_id = m.id ${qGoalCeo}) AS has_targets,
      (SELECT COALESCE(SUM(${revExpr} * op.quantity), 0) FROM opportunity_products op JOIN products p ON p.id = op.product_id JOIN opportunities o ON o.id = op.opportunity_id WHERE p.manufacturer_id = m.id AND o.stage = 'won' ${qCloseCeo}) AS revenue,
      (SELECT COALESCE(SUM(${revExpr} * op.quantity), 0) FROM opportunity_products op JOIN products p ON p.id = op.product_id JOIN opportunities o ON o.id = op.opportunity_id WHERE p.manufacturer_id = m.id AND o.stage = 'won' ${qClosePrior}) AS revenue_prior
    FROM manufacturers m WHERE m.active = 1
    ORDER BY CASE m.tier WHEN 'KH' THEN 0 WHEN '1' THEN 1 WHEN '2' THEN 2 ELSE 3 END, m.name
  `).all();

  // Compute revenue_growth_pct per manufacturer
  manufacturerActivity.forEach(m => {
    m.revenue_growth_pct = m.revenue_prior > 0
      ? Math.round(((m.revenue - m.revenue_prior) / m.revenue_prior) * 100)
      : null;
  });

  // ── Per-division stats ─────────────────────────────────────────────────────
  const divisions = db.prepare('SELECT * FROM divisions ORDER BY sort_order, name').all();

  const divisionStats = divisions.map(div => {
    const divUsers = db.prepare('SELECT id FROM users WHERE division_id = ? AND role = ?').all(div.id, 'rep');
    const ids = divUsers.map(u => u.id);
    const idList = ids.length > 0 ? ids.join(',') : '0';

    const qGoal = quarter
      ? `AND year = ${yearInt} AND quarter = ${quarter} AND user_id IN (${idList})`
      : `AND year = ${yearInt} AND user_id IN (${idList})`;

    const gRow = db.prepare(`SELECT COALESCE(SUM(sales_calls), 0) as val FROM sales_targets WHERE 1=1 ${qGoal}`).get();

    const aRow = db.prepare(`
      SELECT COUNT(*) as val FROM sales_logs
      WHERE type = 'operator_call' AND user_id IN (${idList}) AND ${SL_DONE} AND ${slDateCond}
    `).get();

    const saleRow = db.prepare(`
      SELECT COUNT(*) as val FROM sales_logs
      WHERE type = 'operator_call' AND outcome = 'sale' AND user_id IN (${idList}) AND ${SL_DONE} AND ${slDateCond}
    `).get();

    // EBITDA: sum from won opps for manufacturers this division's reps actively called
    // (best available proxy — opportunities don't carry a user_id in the schema)
    const divRevSql = (dc) => `
      SELECT
        COALESCE(SUM((CASE WHEN op.unit_price > 0 THEN op.unit_price ELSE COALESCE(p.list_price,0) END) * op.quantity), 0) AS revenue,
        COALESCE(SUM((CASE WHEN op.unit_price > 0 THEN op.unit_price ELSE COALESCE(p.list_price,0) END - COALESCE(p.cost,0)) * op.quantity), 0) AS ebitda
      FROM opportunity_products op
      JOIN products p ON p.id = op.product_id
      JOIN opportunities o ON o.id = op.opportunity_id
      WHERE o.stage = 'won' AND ${dc}
        AND p.manufacturer_id IN (
          SELECT DISTINCT manufacturer_id FROM sales_logs
          WHERE user_id IN (${idList}) AND manufacturer_id IS NOT NULL
        )
    `;
    const divEbitdaCur  = ids.length > 0 ? db.prepare(divRevSql(dateCond('o.expected_close_date'))).get()  : null;
    const divEbitdaPrev = ids.length > 0 ? db.prepare(divRevSql(priorDateCond('o.expected_close_date'))).get() : null;
    const divEbitdaGrowth = (divEbitdaPrev && divEbitdaPrev.ebitda > 0)
      ? Math.round(((divEbitdaCur.ebitda - divEbitdaPrev.ebitda) / divEbitdaPrev.ebitda) * 100)
      : null;

    return {
      id: div.id,
      name: div.name,
      city: div.city,
      manager_name: div.manager_name,
      goal_calls: gRow ? gRow.val : 0,
      actual_calls: aRow ? aRow.val : 0,
      sales_made: saleRow ? saleRow.val : 0,
      // Deals have no owning rep, so every won deal belongs to the division whose reps are in the CRM.
      cases_sold: ids.length > 0 && casesSoldRow ? casesSoldRow.val : 0,
      rep_count: ids.length,
      ebitda: divEbitdaCur ? divEbitdaCur.ebitda : 0,
      ebitda_growth_pct: divEbitdaGrowth,
    };
  });

  res.json({
    currentYear: year,
    currentQuarter: quarter,
    enterprise: {
      goal_calls: goalCallsRow ? goalCallsRow.val : 0,
      actual_calls: actualCallsRow ? actualCallsRow.val : 0,
      cases_sold: casesSoldRow ? casesSoldRow.val : 0,
      pipeline_cases: pipelineRow ? pipelineRow.val : 0,
      pipeline_count: pipelineRow ? pipelineRow.count : 0,
      campaigns: campaignsRow ? campaignsRow.val : 0,
      trade_shows: tradeShowsRow ? tradeShowsRow.val : 0,
      revenue: ebitdaCurrent ? ebitdaCurrent.revenue : 0,
      ebitda: ebitdaCurrent ? ebitdaCurrent.ebitda : 0,
      ebitda_prior: ebitdaPrior ? ebitdaPrior.ebitda : 0,
      ebitda_growth_pct: ebitdaGrowthPct,
    },
    pipeline: pipelineByStage,
    divisions: divisionStats,
    manufacturerActivity,
  });
});

// ── Client Manager Dashboard ────────────────────────────────────────────────
// Returns KH + Tier 1 manufacturer stats plus team performance and
// client_manager_targets vs actuals for the selected year/quarter.
router.get('/client-manager', (req, res) => {
  const year    = VALID_YEARS.includes(req.query.year) ? req.query.year : new Date().getFullYear().toString();
  const qParam  = parseInt(req.query.quarter);
  const quarter = [1,2,3,4].includes(qParam) ? qParam : null;
  const yearInt = parseInt(year);

  function dateCond(col) {
    const base = `strftime('%Y', ${col}) = '${year}'`;
    if (!quarter) return base;
    const { start, end } = Q_MONTHS[quarter];
    return `${base} AND strftime('%m', ${col}) BETWEEN '${start}' AND '${end}'`;
  }

  const qAct   = quarter
    ? `AND strftime('%Y', a.activity_date) = '${year}' AND strftime('%m', a.activity_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
    : `AND strftime('%Y', a.activity_date) = '${year}'`;
  const qClose = quarter
    ? `AND strftime('%Y', o.expected_close_date) = '${year}' AND strftime('%m', o.expected_close_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
    : `AND strftime('%Y', o.expected_close_date) = '${year}'`;
  const qCamp  = quarter
    ? `AND strftime('%Y', sent_date) = '${year}' AND strftime('%m', sent_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}' AND status = 'sent'`
    : `AND strftime('%Y', sent_date) = '${year}' AND status = 'sent'`;
  const qTS    = quarter
    ? `AND strftime('%Y', ts.show_date) = '${year}' AND strftime('%m', ts.show_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
    : `AND strftime('%Y', ts.show_date) = '${year}'`;
  const cmtFilter = quarter
    ? `year = ${yearInt} AND quarter = ${quarter}`
    : `year = ${yearInt}`;

  // Per-manufacturer stats (KH + Tier 1 only)
  const manufacturerActivity = db.prepare(`
    SELECT
      m.id, m.name, m.tier,
      COALESCE((
        SELECT SUM(target_calls) FROM client_manager_targets
        WHERE manufacturer_id = m.id AND ${cmtFilter}
      ), 0) AS target_calls,
      COALESCE((
        SELECT SUM(target_cases) FROM client_manager_targets
        WHERE manufacturer_id = m.id AND ${cmtFilter}
      ), 0) AS target_cases,
      (
        SELECT COUNT(DISTINCT ap.activity_id)
        FROM activity_products ap
        JOIN products p ON p.id = ap.product_id
        JOIN activities a ON a.id = ap.activity_id
        WHERE p.manufacturer_id = m.id ${qAct}
      ) AS actual_calls,
      (
        SELECT COALESCE(SUM(op.quantity), 0)
        FROM opportunity_products op
        JOIN products p ON p.id = op.product_id
        JOIN opportunities o ON o.id = op.opportunity_id
        WHERE p.manufacturer_id = m.id AND o.stage = 'won' ${qClose}
      ) AS cases_sold,
      (
        SELECT COALESCE(SUM(op.quantity), 0)
        FROM opportunity_products op
        JOIN products p ON p.id = op.product_id
        JOIN opportunities o ON o.id = op.opportunity_id
        WHERE p.manufacturer_id = m.id AND o.stage IN ('in_process','planning') ${qClose}
      ) AS pipeline_cases,
      (
        SELECT COUNT(*) FROM campaigns WHERE manufacturer_id = m.id ${qCamp}
      ) AS campaign_count,
      (
        SELECT COUNT(DISTINCT tsp.trade_show_id)
        FROM trade_show_products tsp
        LEFT JOIN products p ON p.id = tsp.product_id
        JOIN trade_shows ts ON ts.id = tsp.trade_show_id
        WHERE (tsp.manufacturer_id = m.id OR p.manufacturer_id = m.id) ${qTS}
      ) AS trade_show_count
    FROM manufacturers m
    WHERE m.active = 1 AND m.tier IN ('KH','1')
    ORDER BY CASE m.tier WHEN 'KH' THEN 0 ELSE 1 END, m.name
  `).all();

  // Overall summary totals (KH + T1 only)
  const mfrIds = manufacturerActivity.map(m => m.id);
  const idList = mfrIds.length ? mfrIds.join(',') : '0';

  const totalCases   = manufacturerActivity.reduce((s, m) => s + m.cases_sold,      0);
  const totalPipe    = manufacturerActivity.reduce((s, m) => s + m.pipeline_cases,   0);
  const totalCalls   = manufacturerActivity.reduce((s, m) => s + m.actual_calls,     0);
  const totalTgtCall = manufacturerActivity.reduce((s, m) => s + m.target_calls,     0);
  const totalTgtCase = manufacturerActivity.reduce((s, m) => s + m.target_cases,     0);
  const totalCamps   = manufacturerActivity.reduce((s, m) => s + m.campaign_count,   0);
  const totalTS      = manufacturerActivity.reduce((s, m) => s + m.trade_show_count, 0);

  // Team performance: reps' call counts (all reps, or division-filtered)
  const teamPerformance = db.prepare(`
    SELECT
      u.id AS user_id,
      u.name,
      d.name AS division_name,
      COALESCE((
        SELECT COUNT(*)
        FROM sales_logs sl
        WHERE sl.user_id = u.id
          AND sl.type = 'operator_call'
          AND sl.${SL_DONE}
          AND ${dateCond('sl.activity_date')}
          AND sl.manufacturer_id IN (${idList})
      ), 0) AS kh_t1_calls,
      COALESCE((
        SELECT COUNT(*)
        FROM sales_logs sl
        WHERE sl.user_id = u.id
          AND sl.type = 'operator_call'
          AND sl.${SL_DONE}
          AND ${dateCond('sl.activity_date')}
      ), 0) AS total_calls
    FROM users u
    LEFT JOIN divisions d ON d.id = u.division_id
    WHERE u.role = 'rep'
    ORDER BY kh_t1_calls DESC, u.name
  `).all();

  // Quarterly revenue breakdown for all quarters in the selected year
  const quarterlyRevenue = [1,2,3,4].map(q => {
    const { start, end } = Q_MONTHS[q];
    const qCond = `AND strftime('%Y', o.expected_close_date) = '${year}' AND strftime('%m', o.expected_close_date) BETWEEN '${start}' AND '${end}'`;
    const rows = db.prepare(`
      SELECT m.id, m.name, COALESCE(SUM(op.quantity), 0) AS cases
      FROM manufacturers m
      LEFT JOIN products p ON p.manufacturer_id = m.id
      LEFT JOIN opportunity_products op ON op.product_id = p.id
      LEFT JOIN opportunities o ON o.id = op.opportunity_id AND o.stage = 'won' ${qCond}
      WHERE m.tier IN ('KH','1')
      GROUP BY m.id
    `).all();
    return {
      quarter: q,
      label:   `Q${q}`,
      manufacturers: rows,
      total: rows.reduce((s, r) => s + r.cases, 0),
    };
  });

  res.json({
    currentYear:    year,
    currentQuarter: quarter,
    summary: {
      actual_calls: totalCalls,
      target_calls: totalTgtCall,
      cases_sold:   totalCases,
      target_cases: totalTgtCase,
      pipeline_cases: totalPipe,
      campaigns:    totalCamps,
      trade_shows:  totalTS,
    },
    manufacturerActivity,
    teamPerformance,
    quarterlyRevenue,
  });
});

// ── Client Manager — Division Summary ────────────────────────────────────────
// Returns per-division KH + Tier 1 operator call counts for the selected period.
router.get('/client-manager/divisions', (req, res) => {
  const year    = VALID_YEARS.includes(req.query.year) ? req.query.year : new Date().getFullYear().toString();
  const qParam  = parseInt(req.query.quarter);
  const quarter = [1,2,3,4].includes(qParam) ? qParam : null;

  const dateCondSL = quarter
    ? `strftime('%Y', sl.activity_date) = '${year}' AND strftime('%m', sl.activity_date) BETWEEN '${Q_MONTHS[quarter].start}' AND '${Q_MONTHS[quarter].end}'`
    : `strftime('%Y', sl.activity_date) = '${year}'`;

  const divisions = db.prepare(`
    SELECT
      d.id   AS division_id,
      d.name,
      d.city,
      COUNT(DISTINCT u.id) AS rep_count,
      COALESCE((
        SELECT COUNT(*)
        FROM sales_logs sl
        JOIN users       ru ON ru.id  = sl.user_id
        JOIN manufacturers m ON m.id  = sl.manufacturer_id
        WHERE ru.division_id = d.id
          AND sl.type        = 'operator_call'
          AND m.tier         IN ('KH','1')
          AND sl.${SL_DONE}
          AND ${dateCondSL}
      ), 0) AS kh_t1_calls
    FROM divisions d
    LEFT JOIN users u ON u.division_id = d.id AND u.role = 'rep'
    GROUP BY d.id
    ORDER BY d.name
  `).all();

  res.json({ year, quarter, divisions });
});

module.exports = router;
