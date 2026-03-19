const express = require('express');
const router = express.Router();
const db = require('../db');

// GET manufacturer client report
router.get('/manufacturer/:id', (req, res) => {
  const { period } = req.query; // optional filter e.g. "2026" or "2026-03"
  const mfrId = req.params.id;

  const manufacturer = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(mfrId);
  if (!manufacturer) return res.status(404).json({ error: 'Manufacturer not found' });

  const products = db.prepare(`
    SELECT * FROM products WHERE manufacturer_id = ? AND active = 1 ORDER BY category, name
  `).all(mfrId);

  const productIds = products.map(p => p.id);

  // Activities where this manufacturer's products were presented
  let activityQuery = `
    SELECT DISTINCT a.*,
      acc.name as account_name, acc.type as account_type, acc.city, acc.state,
      c.first_name || ' ' || c.last_name as contact_name, c.title as contact_title,
      GROUP_CONCAT(DISTINCT p.name) as products_shown
    FROM activities a
    JOIN activity_products ap ON ap.activity_id = a.id
    JOIN products p ON p.id = ap.product_id AND p.manufacturer_id = ?
    LEFT JOIN accounts acc ON acc.id = a.account_id
    LEFT JOIN contacts c ON c.id = a.contact_id
    WHERE 1=1
  `;
  const actParams = [mfrId];

  if (period) {
    if (/^\d{4}$/.test(period)) {
      activityQuery += ` AND strftime('%Y', a.activity_date) = ?`;
      actParams.push(period);
    } else if (/^\d{4}-\d{2}$/.test(period)) {
      activityQuery += ` AND strftime('%Y-%m', a.activity_date) = ?`;
      actParams.push(period);
    }
  }

  activityQuery += ` GROUP BY a.id ORDER BY a.activity_date DESC`;

  const activities = db.prepare(activityQuery).all(...actParams);

  // Campaigns featuring this manufacturer
  let campQuery = `
    SELECT c.*, COUNT(cr.id) as recipient_count
    FROM campaigns c
    LEFT JOIN campaign_recipients cr ON cr.campaign_id = c.id
    WHERE c.manufacturer_id = ?
  `;
  const campParams = [mfrId];

  if (period) {
    if (/^\d{4}$/.test(period)) {
      campQuery += ` AND (c.sent_date IS NULL OR strftime('%Y', c.sent_date) = ?)`;
      campParams.push(period);
    } else if (/^\d{4}-\d{2}$/.test(period)) {
      campQuery += ` AND (c.sent_date IS NULL OR strftime('%Y-%m', c.sent_date) = ?)`;
      campParams.push(period);
    }
  }
  campQuery += ` GROUP BY c.id ORDER BY c.created_at DESC`;

  const campaigns = db.prepare(campQuery).all(...campParams);

  // Trade shows with this manufacturer's products
  let tsQuery = `
    SELECT DISTINCT ts.*, d.name as distributor_name,
      COUNT(DISTINCT tsa.id) as attendee_count,
      GROUP_CONCAT(DISTINCT p.name) as products_shown
    FROM trade_shows ts
    JOIN trade_show_products tsp ON tsp.trade_show_id = ts.id
    LEFT JOIN products p ON p.id = tsp.product_id
    LEFT JOIN distributors d ON d.id = ts.distributor_id
    LEFT JOIN trade_show_attendees tsa ON tsa.trade_show_id = ts.id
    WHERE (tsp.manufacturer_id = ? OR p.manufacturer_id = ?)
  `;
  const tsParams = [mfrId, mfrId];

  if (period) {
    if (/^\d{4}$/.test(period)) {
      tsQuery += ` AND strftime('%Y', ts.show_date) = ?`;
      tsParams.push(period);
    } else if (/^\d{4}-\d{2}$/.test(period)) {
      tsQuery += ` AND strftime('%Y-%m', ts.show_date) = ?`;
      tsParams.push(period);
    }
  }
  tsQuery += ` GROUP BY ts.id ORDER BY ts.show_date DESC`;

  const tradeShows = db.prepare(tsQuery).all(...tsParams);

  // Opportunities linked to this manufacturer's products
  let oppQuery = `
    SELECT DISTINCT o.*,
      a.name as account_name,
      c.first_name || ' ' || c.last_name as contact_name,
      GROUP_CONCAT(DISTINCT p.name) as products
    FROM opportunities o
    JOIN opportunity_products op ON op.opportunity_id = o.id
    JOIN products p ON p.id = op.product_id AND p.manufacturer_id = ?
    LEFT JOIN accounts a ON a.id = o.account_id
    LEFT JOIN contacts c ON c.id = o.contact_id
    WHERE 1=1
  `;
  const oppParams = [mfrId];

  if (period) {
    if (/^\d{4}$/.test(period)) {
      oppQuery += ` AND (o.stage = 'planning' OR strftime('%Y', o.expected_close_date) = ?)`;
      oppParams.push(period);
    } else if (/^\d{4}-\d{2}$/.test(period)) {
      oppQuery += ` AND (o.stage = 'planning' OR strftime('%Y-%m', o.expected_close_date) = ?)`;
      oppParams.push(period);
    }
  }
  oppQuery += ` GROUP BY o.id ORDER BY
    CASE o.stage WHEN 'planning' THEN 1 WHEN 'in_process' THEN 2 WHEN 'won' THEN 3 WHEN 'lost' THEN 4 END,
    o.expected_close_date ASC`;

  const opportunities = db.prepare(oppQuery).all(...oppParams);

  // Distributor presentations for this manufacturer
  let dpQuery = `
    SELECT sl.*,
      u.name  AS rep_name,
      d.name  AS distributor_ref_name
    FROM sales_logs sl
    LEFT JOIN users u ON u.id = sl.user_id
    LEFT JOIN distributors d ON d.id = sl.distributor_id
    WHERE sl.type = 'distributor_presentation' AND sl.manufacturer_id = ?
  `;
  const dpParams = [mfrId];

  if (period) {
    if (/^\d{4}$/.test(period)) {
      dpQuery += ` AND strftime('%Y', sl.activity_date) = ?`;
      dpParams.push(period);
    } else if (/^\d{4}-\d{2}$/.test(period)) {
      dpQuery += ` AND strftime('%Y-%m', sl.activity_date) = ?`;
      dpParams.push(period);
    }
  }
  dpQuery += ` ORDER BY sl.activity_date DESC`;

  const distributorPresentations = db.prepare(dpQuery).all(...dpParams);

  for (const dp of distributorPresentations) {
    const clients = db.prepare(
      'SELECT * FROM sales_log_clients WHERE sales_log_id = ? ORDER BY client_number'
    ).all(dp.id);
    for (const c of clients) {
      c.products = db.prepare(
        'SELECT * FROM sales_log_products WHERE client_id = ? ORDER BY id'
      ).all(c.id);
    }
    dp.clients = clients;
  }

  // Unique operators reached (via activities + trade shows + campaigns)
  const operatorsReachedAct = activities
    .filter(a => a.account_id)
    .map(a => ({ id: a.account_id, name: a.account_name, type: a.account_type }));
  const operatorsReachedTS = tradeShows.length > 0
    ? db.prepare(`
        SELECT DISTINCT a.id, a.name, a.type
        FROM trade_show_attendees tsa
        JOIN accounts a ON a.id = tsa.account_id
        WHERE tsa.trade_show_id IN (${tradeShows.map(() => '?').join(',')})
      `).all(...tradeShows.map(ts => ts.id))
    : [];
  const operatorsReachedCamp = campaigns.length > 0
    ? db.prepare(`
        SELECT DISTINCT a.id, a.name, a.type
        FROM campaign_recipients cr
        JOIN accounts a ON a.id = cr.account_id
        WHERE cr.campaign_id IN (${campaigns.map(() => '?').join(',')})
      `).all(...campaigns.map(c => c.id))
    : [];

  const allOperators = [...operatorsReachedAct, ...operatorsReachedTS, ...operatorsReachedCamp];
  const uniqueOperators = Object.values(
    allOperators.reduce((acc, op) => { acc[op.id] = op; return acc; }, {})
  );

  // Summary stats
  const summary = {
    total_activities: activities.length,
    total_campaigns: campaigns.length,
    total_campaign_recipients: campaigns.reduce((s, c) => s + (c.recipient_count || 0), 0),
    total_trade_shows: tradeShows.length,
    total_trade_show_attendees: tradeShows.reduce((s, ts) => s + (ts.attendee_count || 0), 0),
    total_distributor_presentations: distributorPresentations.length,
    unique_operators_reached: uniqueOperators.length,
    products_in_line: products.length,
  };

  res.json({
    manufacturer,
    period: period || 'all',
    summary,
    products,
    activities,
    campaigns,
    opportunities,
    tradeShows,
    distributorPresentations,
    uniqueOperators,
  });
});

module.exports = router;
