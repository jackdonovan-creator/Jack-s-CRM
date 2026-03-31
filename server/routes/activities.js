const express = require('express');
const router = express.Router();
const db = require('../db');

// GET all activities
router.get('/', (req, res) => {
  const { account_id, contact_id, opportunity_id, type, manufacturer_id, limit, user_id, calendar } = req.query;

  let activities = [];

  // Calendar mode: skip old activities table, only return sales_logs as events
  if (calendar !== '1') {
  let query = `
    SELECT a.*,
      acc.name as account_name,
      c.first_name || ' ' || c.last_name as contact_name,
      o.title as opportunity_title
    FROM activities a
    LEFT JOIN accounts acc ON acc.id = a.account_id
    LEFT JOIN contacts c ON c.id = a.contact_id
    LEFT JOIN opportunities o ON o.id = a.opportunity_id
    WHERE 1=1
  `;
  const params = [];

  if (account_id) { query += ` AND a.account_id = ?`; params.push(account_id); }
  if (contact_id) { query += ` AND a.contact_id = ?`; params.push(contact_id); }
  if (opportunity_id) { query += ` AND a.opportunity_id = ?`; params.push(opportunity_id); }
  if (type) { query += ` AND a.type = ?`; params.push(type); }
  if (manufacturer_id) {
    query += ` AND a.id IN (
      SELECT DISTINCT ap.activity_id FROM activity_products ap
      JOIN products p ON p.id = ap.product_id WHERE p.manufacturer_id = ?
    )`;
    params.push(manufacturer_id);
  }

  query += ` ORDER BY a.activity_date DESC, a.created_at DESC`;
  if (limit) { query += ` LIMIT ?`; params.push(parseInt(limit)); }

  activities = db.prepare(query).all(...params);

  // Attach products shown for each activity
  const activityIds = activities.map(a => a.id);
  if (activityIds.length > 0) {
    const productsShown = db.prepare(`
      SELECT ap.activity_id, p.id as product_id, p.name as product_name,
        p.sku, p.category, m.name as manufacturer_name, ap.notes,
        op.id as opp_product_id, op.stage as opp_stage, op.loss_reason as opp_loss_reason,
        op.quantity as opp_quantity, op.opportunity_id as opportunity_id
      FROM activity_products ap
      JOIN products p ON p.id = ap.product_id
      LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
      LEFT JOIN activities act ON act.id = ap.activity_id
      LEFT JOIN opportunity_products op ON op.product_id = p.id
        AND op.opportunity_id IN (
          SELECT o.id FROM opportunities o WHERE o.account_id = act.account_id
        )
      WHERE ap.activity_id IN (${activityIds.map(() => '?').join(',')})
    `).all(...activityIds);

    const productsByActivity = productsShown.reduce((acc, p) => {
      if (!acc[p.activity_id]) acc[p.activity_id] = [];
      acc[p.activity_id].push(p);
      return acc;
    }, {});

    activities.forEach(a => { a.products_shown = productsByActivity[a.id] || []; });
  } else {
    activities.forEach(a => { a.products_shown = []; });
  }
  } // end calendar !== '1'

  // Merge all sales_logs (planning/in_process/complete) as calendar events, filtered by user when provided.
  // Only include when no narrow filters are active so planned calls don't pollute sub-queries.
  if (!account_id && !contact_id && !opportunity_id && !manufacturer_id) {
    let slQuery = `
      SELECT
        'sl_' || sl.id  AS id,
        CASE
          WHEN sl.stage = 'planning' THEN 'planned_call'
          WHEN sl.type  = 'trade_show' THEN 'trade_show'
          ELSE 'call'
        END AS type,
        CASE sl.type
          WHEN 'operator_call'    THEN 'Sales Call at '    || COALESCE(sl.operator_name,    '')
          WHEN 'distributor_call' THEN 'Sales Call at ' || COALESCE(sl.distributor_name, '')
          ELSE 'Scheduled Call'
        END AS subject,
        sl.activity_date,
        a.id   AS account_id,
        NULL   AS contact_id,
        NULL   AS opportunity_id,
        NULL   AS duration_minutes,
        NULL   AS outcome,
        m.name AS description,
        COALESCE(sl.operator_name, sl.distributor_name) AS account_name,
        NULL   AS opportunity_title,
        sl.id  AS sales_log_id,
        sl.type AS call_type,
        u.name  AS rep_name,
        m.name  AS manufacturer_name,
        -- Operator / account details
        a.address AS account_address,
        a.city    AS account_city,
        a.state   AS account_state,
        a.phone   AS account_phone,
        -- Primary contact for operator
        con.first_name || ' ' || con.last_name AS contact_name,
        con.title  AS contact_title,
        con.phone  AS contact_phone,
        con.mobile AS contact_mobile,
        con.email  AS contact_email,
        -- Distributor details
        d.contact_name  AS dist_contact_name,
        d.contact_phone AS dist_contact_phone,
        d.contact_email AS dist_contact_email,
        d.address AS dist_address,
        d.city    AS dist_city,
        d.state   AS dist_state
      FROM sales_logs sl
      LEFT JOIN manufacturers m   ON m.id   = sl.manufacturer_id
      LEFT JOIN users u           ON u.id   = sl.user_id
      LEFT JOIN accounts a        ON LOWER(a.name) = LOWER(sl.operator_name)
      LEFT JOIN contacts con      ON con.account_id = a.id AND con.is_primary = 1
      LEFT JOIN distributors d    ON d.id   = sl.distributor_id
      WHERE sl.stage IN ('planning', 'in_process', 'complete')
    `;
    const slParams = [];
    if (user_id) { slQuery += ' AND sl.user_id = ?'; slParams.push(user_id); }
    // Only Tue(2), Wed(3), Thu(4) — business call days
    slQuery += ` AND CAST(strftime('%w', sl.activity_date) AS INTEGER) IN (2, 3, 4)`;
    slQuery += ' ORDER BY sl.activity_date ASC';

    const plannedCalls = db.prepare(slQuery).all(...slParams);

    // For each planned operator call, attach pipeline products for that account
    const pipelineProductsStmt = db.prepare(`
      SELECT p.id AS product_id, p.name AS product_name, p.sku, p.category,
        m2.name AS manufacturer_name,
        op.id AS opp_product_id, op.stage AS opp_stage, op.loss_reason AS opp_loss_reason,
        op.quantity AS opp_quantity, op.opportunity_id AS opportunity_id
      FROM opportunities o
      JOIN opportunity_products op ON op.opportunity_id = o.id
      JOIN products p              ON p.id = op.product_id
      LEFT JOIN manufacturers m2   ON m2.id = p.manufacturer_id
      WHERE o.account_id = ? AND o.stage IN ('planning','in_process')
      ORDER BY m2.name, p.name
    `);

    // For distributor calls, attach distributor initiative products
    const distProductsStmt = db.prepare(`
      SELECT DISTINCT dip.product_name, di.distributor_name AS manufacturer_name, '' AS category
      FROM distributor_initiatives di
      JOIN distributor_initiative_products dip ON dip.initiative_id = di.id
      WHERE di.distributor_id = ? AND dip.stage NOT IN ('won','lost')
      ORDER BY dip.product_name
    `);

    plannedCalls.forEach(p => {
      if (p.call_type === 'operator_call' && p.account_id) {
        p.products_shown = pipelineProductsStmt.all(p.account_id);
      } else if (p.call_type === 'distributor_call') {
        // get distributor_id from original sales_log
        const sl = db.prepare('SELECT distributor_id FROM sales_logs WHERE id = ?').get(p.sales_log_id);
        p.products_shown = sl?.distributor_id ? distProductsStmt.all(sl.distributor_id) : [];
      } else {
        p.products_shown = [];
      }
    });

    activities.push(...plannedCalls);
  }

  res.json(activities);
});

// GET single activity
router.get('/:id', (req, res) => {
  const activity = db.prepare(`
    SELECT a.*,
      acc.name as account_name,
      c.first_name || ' ' || c.last_name as contact_name,
      o.title as opportunity_title
    FROM activities a
    LEFT JOIN accounts acc ON acc.id = a.account_id
    LEFT JOIN contacts c ON c.id = a.contact_id
    LEFT JOIN opportunities o ON o.id = a.opportunity_id
    WHERE a.id = ?
  `).get(req.params.id);

  if (!activity) return res.status(404).json({ error: 'Activity not found' });

  activity.products_shown = db.prepare(`
    SELECT ap.*, p.name as product_name, p.category, p.sku, m.name as manufacturer_name
    FROM activity_products ap
    JOIN products p ON p.id = ap.product_id
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE ap.activity_id = ?
  `).all(req.params.id);

  res.json(activity);
});

// POST create activity
router.post('/', (req, res) => {
  const { account_id, contact_id, opportunity_id, type, subject, description, outcome, activity_date, duration_minutes, product_ids } = req.body;
  if (!subject) return res.status(400).json({ error: 'Subject is required' });

  const result = db.prepare(`
    INSERT INTO activities (account_id, contact_id, opportunity_id, type, subject, description, outcome, activity_date, duration_minutes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    account_id || null, contact_id || null, opportunity_id || null,
    type || 'call', subject, description, outcome,
    activity_date || new Date().toISOString().slice(0, 10),
    duration_minutes || null
  );

  const activityId = result.lastInsertRowid;

  // Link products if provided
  if (Array.isArray(product_ids) && product_ids.length > 0) {
    const insertProduct = db.prepare(`INSERT INTO activity_products (activity_id, product_id) VALUES (?, ?)`);
    const insertMany = db.transaction((ids) => { ids.forEach(pid => insertProduct.run(activityId, pid)); });
    insertMany(product_ids);
  }

  const activity = db.prepare(`
    SELECT a.*, acc.name as account_name, c.first_name || ' ' || c.last_name as contact_name
    FROM activities a
    LEFT JOIN accounts acc ON acc.id = a.account_id
    LEFT JOIN contacts c ON c.id = a.contact_id
    WHERE a.id = ?
  `).get(activityId);

  activity.products_shown = db.prepare(`
    SELECT ap.*, p.name as product_name, p.category, m.name as manufacturer_name
    FROM activity_products ap JOIN products p ON p.id = ap.product_id
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id WHERE ap.activity_id = ?
  `).all(activityId);

  res.status(201).json(activity);
});

// PUT update activity
router.put('/:id', (req, res) => {
  const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: 'Activity not found' });

  const { account_id, contact_id, opportunity_id, type, subject, description, outcome, activity_date, duration_minutes, product_ids } = req.body;

  db.prepare(`
    UPDATE activities SET
      account_id = ?, contact_id = ?, opportunity_id = ?, type = ?,
      subject = ?, description = ?, outcome = ?, activity_date = ?, duration_minutes = ?
    WHERE id = ?
  `).run(
    account_id !== undefined ? account_id : activity.account_id,
    contact_id !== undefined ? contact_id : activity.contact_id,
    opportunity_id !== undefined ? opportunity_id : activity.opportunity_id,
    type || activity.type,
    subject || activity.subject,
    description !== undefined ? description : activity.description,
    outcome !== undefined ? outcome : activity.outcome,
    activity_date || activity.activity_date,
    duration_minutes !== undefined ? duration_minutes : activity.duration_minutes,
    req.params.id
  );

  // Update products if provided
  if (Array.isArray(product_ids)) {
    db.prepare('DELETE FROM activity_products WHERE activity_id = ?').run(req.params.id);
    if (product_ids.length > 0) {
      const insertProduct = db.prepare(`INSERT INTO activity_products (activity_id, product_id) VALUES (?, ?)`);
      const insertMany = db.transaction((ids) => { ids.forEach(pid => insertProduct.run(req.params.id, pid)); });
      insertMany(product_ids);
    }
  }

  const updated = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  updated.products_shown = db.prepare(`
    SELECT ap.*, p.name as product_name, p.category, m.name as manufacturer_name
    FROM activity_products ap JOIN products p ON p.id = ap.product_id
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id WHERE ap.activity_id = ?
  `).all(req.params.id);

  res.json(updated);
});

// POST add product to activity
router.post('/:id/products', (req, res) => {
  const { product_id } = req.body;
  if (!product_id) return res.status(400).json({ error: 'product_id required' });
  const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: 'Activity not found' });
  db.prepare('INSERT INTO activity_products (activity_id, product_id) VALUES (?, ?)').run(req.params.id, product_id);
  res.status(201).json({ success: true });
});

// DELETE activity
router.delete('/:id', (req, res) => {
  const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: 'Activity not found' });
  db.prepare('DELETE FROM activities WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
