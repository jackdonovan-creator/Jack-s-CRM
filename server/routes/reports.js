const express = require('express');
const router = express.Router();
const db = require('../db');
const Anthropic = require('@anthropic-ai/sdk');
const PptxGenJS = require('pptxgenjs');
const fs = require('fs');
const path = require('path');

// GET manufacturer client report
router.get('/manufacturer/:id', (req, res) => {
  const { period } = req.query; // optional filter e.g. "2026" or "2026-03"
  const mfrId = req.params.id;

  const manufacturer = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(mfrId);
  if (!manufacturer) return res.status(404).json({ error: 'Client not found' });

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

// ── Account PPTX Report ──────────────────────────────────────────────────────

// Fallback insights when no API key is set
function sampleInsights(account, opps, activities) {
  const wonOpps    = opps.filter(o => o.stage === 'won');
  const activeOpps = opps.filter(o => o.stage === 'in_process');
  const planOpps   = opps.filter(o => o.stage === 'planning');
  const totalCases = opps.reduce((s, o) => s + (Number(o.annual_cases) || 0), 0);
  const recent     = activities[0];
  return {
    executive_summary: `${account.name} is a ${account.type || 'foodservice'} account${account.city ? ` in ${account.city}` : ''}. ${wonOpps.length ? `${wonOpps.length} deal${wonOpps.length > 1 ? 's' : ''} closed — ${totalCases.toLocaleString()} annual cases committed.` : activeOpps.length ? `${activeOpps.length} active opportunit${activeOpps.length > 1 ? 'ies' : 'y'} in the pipeline.` : 'Account is in early development.'} Add ANTHROPIC_API_KEY to server/.env for AI-generated insights.`,
    relationship_health: account.status === 'customer' ? 'Strong' : account.status === 'prospect' ? 'Growing' : 'Needs Attention',
    recent_highlights: [
      wonOpps.length  ? `${wonOpps.length} closed deal${wonOpps.length > 1 ? 's' : ''} — ${totalCases.toLocaleString()} cases/yr` : 'Account in active development',
      recent          ? `Last activity: ${recent.type?.replace(/_/g,' ')} on ${recent.activity_date}` : 'No activities logged yet',
      planOpps.length ? `${planOpps.length} planning-stage opportunit${planOpps.length > 1 ? 'ies' : 'y'} in queue` : 'No planning-stage opportunities',
      account.annual_revenue ? `Est. annual revenue: $${Number(account.annual_revenue).toLocaleString()}` : 'Revenue data not recorded',
    ],
    pipeline_analysis: `${opps.length ? `${opps.length} total opportunit${opps.length > 1 ? 'ies' : 'y'} on record representing ~${totalCases.toLocaleString()} annual cases.` : 'No formal opportunities on record yet.'} ${activeOpps.length ? `${activeOpps.length} in-process.` : ''} ⚠ Sample — add ANTHROPIC_API_KEY for real analysis.`,
    recommended_next_steps: [
      'Schedule next touchpoint with primary contact',
      'Review current assortment and identify upsell opportunities',
      activeOpps.length ? `Follow up on: ${activeOpps[0].title}` : 'Open a new opportunity to track active selling',
      'Update account notes with latest conversation insights',
    ],
    talking_points: [
      'Product line updates and seasonal items',
      'Pricing competitiveness review',
      account.type === 'hotel' ? 'Banquet / catering program' : 'Menu development support',
    ],
  };
}

// Build PPTX — returns a PptxGenJS instance
function buildAccountPptx(account, contacts, opps, activities, initiatives, distributor, ins, preparedBy) {
  const prs = new PptxGenJS();
  // Colors
  const NAVY = '1E3A5F', BLUE = '2563EB', WHITE = 'FFFFFF', DARK = '111827',
        MID   = '374151', GRAY = '6B7280', LGRAY = 'F3F4F6',
        GREEN = '059669', AMBER = 'D97706', RED = 'DC2626';

  const HEALTH_COLOR = { Strong: GREEN, Growing: BLUE, 'Needs Attention': AMBER, 'At Risk': RED };
  const STAGE_COLOR  = { won: GREEN, in_process: BLUE, planning: AMBER, lost: RED };

  // ── Slide 1: Cover ──────────────────────────────────────────────────────────
  const cover = prs.addSlide();
  cover.background = { color: NAVY };
  cover.addShape(prs.ShapeType.rect, { x: 0, y: 0, w: 0.12, h: '100%', fill: { color: BLUE } });
  cover.addText('CLIENT ACCOUNT REPORT', {
    x: 0.5, y: 1.8, w: 9, h: 0.45,
    fontSize: 11, bold: true, color: '93C5FD', charSpacing: 3,
  });
  cover.addText(account.name, {
    x: 0.5, y: 2.3, w: 9, h: 1.4,
    fontSize: 46, bold: true, color: WHITE, fontFace: 'Calibri',
  });
  const subtitle = [
    account.type?.replace(/\b\w/g, l => l.toUpperCase()),
    account.city ? `${account.city}, ${account.state}` : null,
    distributor ? `via ${distributor.name}` : null,
  ].filter(Boolean).join('  ·  ');
  cover.addText(subtitle, {
    x: 0.5, y: 3.75, w: 9, h: 0.45,
    fontSize: 16, color: '93C5FD',
  });
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  cover.addText(`${today}${preparedBy ? '  ·  Prepared by ' + preparedBy : ''}`, {
    x: 0.5, y: 6.85, w: 9, h: 0.35,
    fontSize: 9.5, color: '93C5FD',
  });

  // ── Slide 2: Account Overview ───────────────────────────────────────────────
  const ov = prs.addSlide();
  ov.background = { color: WHITE };
  ov.addShape(prs.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.78, fill: { color: BLUE } });
  ov.addText('ACCOUNT OVERVIEW', { x: 0.4, y: 0.15, w: 9.2, h: 0.48, fontSize: 15, bold: true, color: WHITE });

  const primary = contacts.find(c => c.is_primary) || contacts[0] || null;
  const facts = [
    ['Status',   (account.status || '—').replace(/_/g, ' ')],
    ['Type',     (account.type   || '—').replace(/_/g, ' ')],
    primary ? ['Primary Contact', `${primary.first_name} ${primary.last_name}`] : null,
    primary?.title ? ['Title', primary.title] : null,
    primary?.phone ? ['Phone', primary.phone] : null,
    primary?.email ? ['Email', primary.email] : null,
    account.city ? ['Location', `${account.city}, ${account.state}${account.zip ? ' ' + account.zip : ''}`] : null,
    account.annual_revenue ? ['Est. Revenue', `$${Number(account.annual_revenue).toLocaleString()}`] : null,
    account.employee_count ? ['Employees', String(account.employee_count)] : null,
    distributor ? ['Distributor', distributor.name] : null,
  ].filter(Boolean);

  const factRows = facts.map(([lbl, val]) => [
    { text: lbl, options: { bold: true, fontSize: 9, color: GRAY } },
    { text: val,  options: { fontSize: 9, color: DARK } },
  ]);
  ov.addTable(factRows, {
    x: 0.4, y: 1.0, w: 4.4, colW: [1.5, 2.9],
    rowH: 0.31, border: { type: 'none' }, valign: 'middle',
  });

  // Health badge
  const health = ins.relationship_health || 'Growing';
  ov.addShape(prs.ShapeType.roundRect, {
    x: 5.3, y: 1.05, w: 2.2, h: 0.38,
    fill: { color: HEALTH_COLOR[health] || BLUE },
    line: { type: 'none' }, rectRadius: 0.07,
  });
  ov.addText(`● ${health}`, {
    x: 5.3, y: 1.05, w: 2.2, h: 0.38,
    fontSize: 11, bold: true, color: WHITE, align: 'center', valign: 'middle',
  });
  ov.addText('Relationship Health', {
    x: 7.65, y: 1.1, w: 2.0, h: 0.3, fontSize: 8, color: GRAY,
  });

  ov.addText('Executive Summary', {
    x: 5.3, y: 1.65, w: 4.3, h: 0.35, fontSize: 11, bold: true, color: NAVY,
  });
  ov.addText(ins.executive_summary || '', {
    x: 5.3, y: 2.05, w: 4.3, h: 2.2,
    fontSize: 10, color: MID, wrap: true, valign: 'top',
  });

  if (account.notes) {
    ov.addShape(prs.ShapeType.rect, { x: 0.4, y: 5.5, w: 9.2, h: 0.03, fill: { color: 'E5E7EB' } });
    ov.addText('Account Notes', { x: 0.4, y: 5.6, w: 2, h: 0.3, fontSize: 8.5, bold: true, color: GRAY });
    ov.addText(account.notes, {
      x: 0.4, y: 5.95, w: 9.2, h: 1.0,
      fontSize: 8.5, color: GRAY, wrap: true, valign: 'top',
    });
  }

  // ── Slide 3: Pipeline ───────────────────────────────────────────────────────
  const pip = prs.addSlide();
  pip.background = { color: WHITE };
  pip.addShape(prs.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.78, fill: { color: BLUE } });
  pip.addText('PIPELINE', { x: 0.4, y: 0.15, w: 9.2, h: 0.48, fontSize: 15, bold: true, color: WHITE });

  if (opps.length === 0) {
    pip.addText('No opportunities on record.', { x: 0.4, y: 1.5, w: 9, h: 0.5, fontSize: 12, color: GRAY });
  } else {
    const hdr = [[
      { text: 'Title',         options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
      { text: 'Stage',         options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
      { text: 'Cases / yr',    options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID, align: 'right' } },
      { text: 'Close Date',    options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
      { text: 'Notes',         options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
    ]];
    const rows = opps.slice(0, 7).map(o => [
      { text: o.title || '—',                          options: { fontSize: 8, color: DARK } },
      { text: (o.stage||'').replace(/_/g,' '),          options: { fontSize: 8, bold: true, color: STAGE_COLOR[o.stage] || GRAY } },
      { text: o.annual_cases ? Number(o.annual_cases).toLocaleString() : '—', options: { fontSize: 8, color: MID, align: 'right' } },
      { text: o.expected_close_date || '—',             options: { fontSize: 8, color: MID } },
      { text: (o.notes||'').slice(0,60) + ((o.notes||'').length>60?'…':''), options: { fontSize: 7.5, color: GRAY } },
    ]);
    pip.addTable([...hdr, ...rows], {
      x: 0.4, y: 1.0, w: 9.2, colW: [2.8, 1.15, 1.1, 1.0, 3.15],
      rowH: 0.38, border: { color: 'E5E7EB', pt: 0.5 }, valign: 'middle',
    });

    if (ins.pipeline_analysis) {
      const yNote = 1.0 + 0.42 + rows.length * 0.38 + 0.25;
      pip.addShape(prs.ShapeType.rect, { x: 0.4, y: yNote, w: 0.06, h: 0.75, fill: { color: BLUE } });
      pip.addText(ins.pipeline_analysis, {
        x: 0.62, y: yNote, w: 9.0, h: 0.75,
        fontSize: 9, color: MID, italic: true, wrap: true, valign: 'top',
      });
    }
  }

  // ── Slide 4: Recent Activity ────────────────────────────────────────────────
  const act = prs.addSlide();
  act.background = { color: WHITE };
  act.addShape(prs.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.78, fill: { color: NAVY } });
  act.addText('RECENT ACTIVITY', { x: 0.4, y: 0.15, w: 9.2, h: 0.48, fontSize: 15, bold: true, color: WHITE });

  if (activities.length === 0) {
    act.addText('No activities on record.', { x: 0.4, y: 1.5, w: 9, h: 0.5, fontSize: 12, color: GRAY });
  } else {
    const TYPE_LABEL = {
      phone_call:'Phone Call', email:'Email', site_visit:'Site Visit',
      demo:'Demo', follow_up:'Follow-Up', trade_show:'Trade Show',
      presentation:'Presentation', other:'Other',
    };
    const hdr = [[
      { text: 'Date',    options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
      { text: 'Type',    options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
      { text: 'Contact', options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
      { text: 'Subject', options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
      { text: 'Outcome', options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
    ]];
    const rows = activities.slice(0, 8).map(a => [
      { text: a.activity_date || '—',                                    options: { fontSize: 8, color: GRAY } },
      { text: TYPE_LABEL[a.type] || a.type || '—',                       options: { fontSize: 8, bold: true, color: NAVY } },
      { text: a.contact_name || '—',                                     options: { fontSize: 8, color: MID } },
      { text: (a.subject||'').slice(0,55)  + ((a.subject||'').length>55?'…':''),  options: { fontSize: 8, color: DARK } },
      { text: (a.outcome||'').slice(0,55)  + ((a.outcome||'').length>55?'…':''),  options: { fontSize: 7.5, color: GRAY, italic: true } },
    ]);
    act.addTable([...hdr, ...rows], {
      x: 0.4, y: 1.0, w: 9.2, colW: [1.0, 1.35, 1.55, 2.7, 2.6],
      rowH: 0.38, border: { color: 'E5E7EB', pt: 0.5 }, valign: 'middle',
    });
  }

  // ── Slide 5: Insights & Next Steps ─────────────────────────────────────────
  const ins5 = prs.addSlide();
  ins5.background = { color: WHITE };
  ins5.addShape(prs.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.78, fill: { color: NAVY } });
  ins5.addText('INSIGHTS & NEXT STEPS', { x: 0.4, y: 0.15, w: 9.2, h: 0.48, fontSize: 15, bold: true, color: WHITE });

  // Left: highlights
  ins5.addText('Key Highlights', { x: 0.4, y: 1.0, w: 4.5, h: 0.4, fontSize: 11, bold: true, color: NAVY });
  (ins.recent_highlights || []).slice(0, 4).forEach((hl, i) => {
    ins5.addShape(prs.ShapeType.ellipse, {
      x: 0.4, y: 1.56 + i * 0.85, w: 0.16, h: 0.16, fill: { color: BLUE },
    });
    ins5.addText(hl, {
      x: 0.7, y: 1.5 + i * 0.85, w: 4.1, h: 0.5,
      fontSize: 9.5, color: MID, wrap: true,
    });
  });

  // Right: next steps
  ins5.addText('Recommended Next Steps', { x: 5.3, y: 1.0, w: 4.3, h: 0.4, fontSize: 11, bold: true, color: NAVY });
  (ins.recommended_next_steps || []).slice(0, 4).forEach((step, i) => {
    ins5.addShape(prs.ShapeType.ellipse, {
      x: 5.3, y: 1.56 + i * 0.85, w: 0.3, h: 0.3, fill: { color: NAVY },
    });
    ins5.addText(String(i + 1), {
      x: 5.3, y: 1.56 + i * 0.85, w: 0.3, h: 0.3,
      fontSize: 9, bold: true, color: WHITE, align: 'center', valign: 'middle',
    });
    ins5.addText(step, {
      x: 5.72, y: 1.5 + i * 0.85, w: 3.88, h: 0.5,
      fontSize: 9.5, color: MID, wrap: true,
    });
  });

  // Talking points strip
  if (ins.talking_points?.length) {
    ins5.addShape(prs.ShapeType.rect, { x: 0, y: 6.2, w: 10, h: 1.3, fill: { color: LGRAY } });
    ins5.addText('Talking Points for Next Meeting', {
      x: 0.4, y: 6.3, w: 9.2, h: 0.35, fontSize: 9, bold: true, color: NAVY,
    });
    ins5.addText(ins.talking_points.join('  ·  '), {
      x: 0.4, y: 6.65, w: 9.2, h: 0.65,
      fontSize: 8.5, color: MID, wrap: true,
    });
  }

  return prs;
}

// POST /api/reports/account/:id/pptx
router.post('/account/:id/pptx', async (req, res) => {
  const { prepared_by } = req.body;
  const accountId = req.params.id;

  const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const contacts = db.prepare(
    'SELECT * FROM contacts WHERE account_id = ? ORDER BY is_primary DESC, last_name'
  ).all(accountId);

  const opps = db.prepare(`
    SELECT o.*, c.first_name || ' ' || c.last_name as contact_name
    FROM opportunities o
    LEFT JOIN contacts c ON c.id = o.contact_id
    WHERE o.account_id = ?
    ORDER BY CASE o.stage WHEN 'in_process' THEN 0 WHEN 'planning' THEN 1 WHEN 'won' THEN 2 ELSE 3 END, o.expected_close_date
  `).all(accountId);

  const activities = db.prepare(`
    SELECT a.*, c.first_name || ' ' || c.last_name as contact_name
    FROM activities a
    LEFT JOIN contacts c ON c.id = a.contact_id
    WHERE a.account_id = ?
    ORDER BY a.activity_date DESC
    LIMIT 10
  `).all(accountId);

  const initiatives = db.prepare(`
    SELECT oct.*, m.name as manufacturer_name
    FROM operator_call_targets oct
    JOIN manufacturers m ON m.id = oct.manufacturer_id
    WHERE LOWER(oct.operator_name) = LOWER(?)
    ORDER BY oct.due_date DESC LIMIT 6
  `).all(account.name);

  const distributor = account.distributor_id
    ? db.prepare('SELECT * FROM distributors WHERE id = ?').get(account.distributor_id)
    : null;

  // Build Claude context
  const lines = [
    `ACCOUNT: ${account.name}`,
    `TYPE: ${account.type || '—'} | STATUS: ${account.status || '—'}`,
    account.city ? `LOCATION: ${account.city}, ${account.state}` : null,
    account.annual_revenue ? `ANNUAL REVENUE: $${Number(account.annual_revenue).toLocaleString()}` : null,
    account.employee_count ? `EMPLOYEES: ${account.employee_count}` : null,
    distributor ? `DISTRIBUTOR: ${distributor.name}` : null,
    account.notes ? `NOTES: ${account.notes}` : null,
    '',
    `CONTACTS (${contacts.length}):`,
    ...contacts.map(c => `• ${c.first_name} ${c.last_name}${c.title ? ` — ${c.title}` : ''}${c.is_primary ? ' [Primary]' : ''}`),
    '',
    `OPPORTUNITIES (${opps.length}):`,
    ...opps.map(o => `• ${o.title} | Stage: ${o.stage} | ${o.annual_cases ? o.annual_cases + ' cs/yr' : ''} | Close: ${o.expected_close_date || '?'} | ${o.notes || ''}`),
    '',
    `RECENT ACTIVITIES (${activities.length}):`,
    ...activities.map(a => `• ${a.activity_date} | ${a.type?.replace(/_/g,' ')} | ${a.subject || ''} | Outcome: ${a.outcome || '—'}`),
    initiatives.length ? '' : null,
    initiatives.length ? `ACTIVE INITIATIVES (${initiatives.length}):` : null,
    ...initiatives.map(i => `• ${i.manufacturer_name} | ${i.notes || ''} | Due: ${i.due_date || '?'}`),
  ].filter(l => l !== null);

  let insights;

  if (!process.env.ANTHROPIC_API_KEY) {
    insights = sampleInsights(account, opps, activities);
  } else {
    try {
      const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const stream = anthropic.messages.stream({
        model: 'claude-opus-4-6',
        max_tokens: 4000,
        thinking: { type: 'adaptive' },
        system: `You are a senior foodservice sales analyst preparing a concise PowerPoint account brief. In every string you write, call manufacturers "clients" (the agency's word for them). Given CRM data, return ONLY a valid JSON object — no markdown fences, no extra text. Use this exact schema:
{
  "executive_summary": "2-3 sentence overview of the account relationship and status",
  "relationship_health": "Strong|Growing|Needs Attention|At Risk",
  "recent_highlights": ["3-4 concise bullet strings about wins, activity, or key facts"],
  "pipeline_analysis": "2-3 sentences analyzing the opportunity pipeline",
  "recommended_next_steps": ["4 actionable next steps as strings"],
  "talking_points": ["3 specific talking points for the next sales call"]
}
Be concrete and specific. Use the account name, product names, and real data from the context.`,
        messages: [{ role: 'user', content: lines.join('\n') }],
      });
      const msg = await stream.finalMessage();
      const raw = msg.content.find(b => b.type === 'text')?.text || '{}';
      insights = JSON.parse(raw.replace(/```json\s*|\s*```/g, '').trim());
    } catch (err) {
      console.error('Claude API error for account report:', err.message);
      insights = sampleInsights(account, opps, activities);
    }
  }

  const pptx = buildAccountPptx(account, contacts, opps, activities, initiatives, distributor, insights, prepared_by);
  const buffer = await pptx.write({ outputType: 'nodebuffer' });
  const safeName = account.name.replace(/[^a-z0-9]/gi, '_').replace(/_+/g, '_');
  const filename = `${safeName}_Report_${new Date().toISOString().slice(0, 10)}.pptx`;

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
});

// ── Manufacturer PPTX Report ─────────────────────────────────────────────────

function sampleMfrInsights(mfr, opps, campaigns, tradeShows) {
  const wonOpps    = opps.filter(o => o.stage === 'won');
  const activeOpps = opps.filter(o => o.stage === 'in_process');
  const totalCases = opps.reduce((s, o) => s + (Number(o.annual_cases) || 0), 0);
  return {
    executive_summary: `${mfr.name} has ${opps.length} pipeline opportunit${opps.length !== 1 ? 'ies' : 'y'}${wonOpps.length ? `, including ${wonOpps.length} won` : ''}. ${campaigns.length} email campaign${campaigns.length !== 1 ? 's' : ''} and ${tradeShows.length} trade show${tradeShows.length !== 1 ? 's' : ''} were executed. Add ANTHROPIC_API_KEY for AI-generated insights.`,
    pipeline_health: wonOpps.length > activeOpps.length ? 'Strong' : activeOpps.length > 0 ? 'Growing' : 'Needs Attention',
    recent_highlights: [
      wonOpps.length ? `${wonOpps.length} won deal${wonOpps.length > 1 ? 's' : ''} — ${totalCases.toLocaleString()} total cases/yr` : 'No won deals yet in this period',
      campaigns.length ? `${campaigns.length} email campaign${campaigns.length > 1 ? 's' : ''} executed` : 'No campaigns in this period',
      tradeShows.length ? `${tradeShows.length} trade show${tradeShows.length > 1 ? 's' : ''} participated` : 'No trade shows in this period',
      activeOpps.length ? `${activeOpps.length} in-process opportunit${activeOpps.length > 1 ? 'ies' : 'y'} in pipeline` : 'No active opportunities',
    ],
    pipeline_analysis: `${opps.length} total opportunities representing ~${totalCases.toLocaleString()} annual cases. ${wonOpps.length ? `${wonOpps.length} won.` : ''} ${activeOpps.length ? `${activeOpps.length} in progress.` : ''} ⚠ Sample data — add ANTHROPIC_API_KEY for real analysis.`,
    recommended_next_steps: [
      'Review in-process opportunities and set follow-up dates',
      'Schedule distributor presentations for key product lines',
      'Plan next operator-focused campaign',
      'Update pipeline forecasts with latest close date estimates',
    ],
    talking_points: [
      'Q2 product line updates and new SKUs',
      'Operator success stories and case studies',
      'Pricing and promotional calendar review',
    ],
    rep_highlights: [],
  };
}

// Avatar palette — one color per rep slot
const AVATAR_COLORS = ['2563EB', '059669', '7C3AED', 'D97706', 'DC2626', '0891B2', 'BE185D', '65A30D'];

/**
 * Draw a rep avatar circle (initials fallback or photo if file exists) on a slide.
 * @param {object} slide - pptxgenjs slide
 * @param {object} prs   - pptxgenjs instance (for ShapeType)
 * @param {number} x,y   - top-left position (inches)
 * @param {number} size  - diameter (inches)
 * @param {string} name  - rep full name
 * @param {string} color - hex color (no #)
 * @param {string|null} photoFile - optional file path (server-relative)
 */
function addRepAvatar(slide, prs, x, y, size, name, color, photoFile) {
  const avatarsDir = path.join(__dirname, '../public/avatars');
  const fullPath = photoFile ? path.join(avatarsDir, photoFile) : null;

  if (fullPath && fs.existsSync(fullPath)) {
    slide.addImage({ path: fullPath, x, y, w: size, h: size, rounding: true });
  } else {
    // Colored circle with initials
    slide.addShape(prs.ShapeType.ellipse, {
      x, y, w: size, h: size,
      fill: { color }, line: { type: 'none' },
    });
    const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    slide.addText(initials, {
      x, y, w: size, h: size,
      fontSize: Math.round(size * 24), bold: true, color: 'FFFFFF',
      align: 'center', valign: 'middle',
    });
  }
}

function buildManufacturerPptx(mfr, summary, products, opps, campaigns, tradeShows, topReps, ins, period, preparedBy) {
  const prs = new PptxGenJS();
  const NAVY = '1E3A5F', BLUE = '2563EB', WHITE = 'FFFFFF', DARK = '111827',
        MID   = '374151', GRAY = '6B7280', LGRAY = 'F3F4F6',
        GREEN = '059669', AMBER = 'D97706';

  const HEALTH_COLOR = { Strong: GREEN, Growing: BLUE, 'Needs Attention': AMBER, 'At Risk': 'DC2626' };
  const STAGE_COLOR  = { won: GREEN, in_process: BLUE, planning: AMBER, lost: 'DC2626' };

  // ── Slide 1: Cover ──────────────────────────────────────────────────────────
  const cover = prs.addSlide();
  cover.background = { color: NAVY };
  cover.addShape(prs.ShapeType.rect, { x: 0, y: 0, w: 0.12, h: '100%', fill: { color: BLUE } });
  cover.addText('CLIENT REPORT', {
    x: 0.5, y: 1.8, w: 9, h: 0.45, fontSize: 11, bold: true, color: '93C5FD', charSpacing: 3,
  });
  cover.addText(mfr.name, {
    x: 0.5, y: 2.3, w: 9, h: 1.4, fontSize: 46, bold: true, color: WHITE, fontFace: 'Calibri',
  });
  const periodLabel = period && period !== 'all' ? period : 'All Time';
  cover.addText(`Activity Report — ${periodLabel}`, {
    x: 0.5, y: 3.75, w: 9, h: 0.45, fontSize: 16, color: '93C5FD',
  });
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  cover.addText(`${today}${preparedBy ? '  ·  Prepared by ' + preparedBy : ''}`, {
    x: 0.5, y: 6.85, w: 9, h: 0.35, fontSize: 9.5, color: '93C5FD',
  });

  // ── Slide 2: Summary Overview ───────────────────────────────────────────────
  const ov = prs.addSlide();
  ov.background = { color: WHITE };
  ov.addShape(prs.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.78, fill: { color: BLUE } });
  ov.addText('ACTIVITY OVERVIEW', { x: 0.4, y: 0.15, w: 9.2, h: 0.48, fontSize: 15, bold: true, color: WHITE });

  const stats = [
    { label: 'Opportunities', value: opps.length, sub: `${opps.filter(o => o.stage === 'won').length} won` },
    { label: 'Email Campaigns', value: summary.total_campaigns, sub: `${summary.total_campaign_recipients} recipients` },
    { label: 'Trade Shows', value: summary.total_trade_shows, sub: `${summary.total_trade_show_attendees} attendees` },
    { label: 'Operators Reached', value: summary.unique_operators_reached, sub: '' },
    { label: 'Products in Line', value: summary.products_in_line, sub: '' },
  ];
  stats.forEach((s, i) => {
    const x = 0.4 + i * 1.88;
    ov.addShape(prs.ShapeType.roundRect, { x, y: 1.0, w: 1.78, h: 1.2, fill: { color: LGRAY }, line: { type: 'none' }, rectRadius: 0.1 });
    ov.addText(String(s.value), { x, y: 1.1, w: 1.78, h: 0.55, fontSize: 28, bold: true, color: NAVY, align: 'center' });
    ov.addText(s.label, { x, y: 1.65, w: 1.78, h: 0.3, fontSize: 8, color: GRAY, align: 'center' });
    if (s.sub) ov.addText(s.sub, { x, y: 1.95, w: 1.78, h: 0.2, fontSize: 7.5, color: BLUE, align: 'center' });
  });

  const health = ins.pipeline_health || 'Growing';
  ov.addShape(prs.ShapeType.roundRect, {
    x: 0.4, y: 2.45, w: 2.2, h: 0.38, fill: { color: HEALTH_COLOR[health] || BLUE }, line: { type: 'none' }, rectRadius: 0.07,
  });
  ov.addText(`● ${health}`, {
    x: 0.4, y: 2.45, w: 2.2, h: 0.38, fontSize: 11, bold: true, color: WHITE, align: 'center', valign: 'middle',
  });
  ov.addText('Pipeline Health', { x: 2.75, y: 2.5, w: 2.5, h: 0.3, fontSize: 8, color: GRAY });

  ov.addText('Executive Summary', { x: 0.4, y: 3.1, w: 9.2, h: 0.35, fontSize: 11, bold: true, color: NAVY });
  ov.addText(ins.executive_summary || '', {
    x: 0.4, y: 3.5, w: 9.2, h: 1.6, fontSize: 10, color: MID, wrap: true, valign: 'top',
  });

  if (products.length > 0) {
    ov.addText('Product Line', { x: 0.4, y: 5.2, w: 9.2, h: 0.3, fontSize: 9.5, bold: true, color: NAVY });
    ov.addText(products.slice(0, 12).map(p => p.name).join('  ·  '), {
      x: 0.4, y: 5.55, w: 9.2, h: 1.1, fontSize: 8.5, color: GRAY, wrap: true,
    });
  }

  // ── Slide 3: Pipeline ───────────────────────────────────────────────────────
  const pip = prs.addSlide();
  pip.background = { color: WHITE };
  pip.addShape(prs.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.78, fill: { color: BLUE } });
  pip.addText('PIPELINE OPPORTUNITIES', { x: 0.4, y: 0.15, w: 9.2, h: 0.48, fontSize: 15, bold: true, color: WHITE });

  if (opps.length === 0) {
    pip.addText('No opportunities on record.', { x: 0.4, y: 1.5, w: 9, h: 0.5, fontSize: 12, color: GRAY });
  } else {
    const hdr = [[
      { text: 'Title',      options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
      { text: 'Account',    options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
      { text: 'Stage',      options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
      { text: 'Cases / yr', options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID, align: 'right' } },
      { text: 'Close Date', options: { bold: true, fontSize: 8.5, color: WHITE, fill: MID } },
    ]];
    const rows = opps.slice(0, 8).map(o => [
      { text: o.title || '—',                          options: { fontSize: 8, color: DARK } },
      { text: o.account_name || '—',                   options: { fontSize: 8, color: MID } },
      { text: (o.stage || '').replace(/_/g, ' '),       options: { fontSize: 8, bold: true, color: STAGE_COLOR[o.stage] || GRAY } },
      { text: o.annual_cases ? Number(o.annual_cases).toLocaleString() : '—', options: { fontSize: 8, color: MID, align: 'right' } },
      { text: o.expected_close_date || '—',             options: { fontSize: 8, color: MID } },
    ]);
    pip.addTable([...hdr, ...rows], {
      x: 0.4, y: 1.0, w: 9.2, colW: [2.8, 2.2, 1.15, 1.1, 1.95],
      rowH: 0.38, border: { color: 'E5E7EB', pt: 0.5 }, valign: 'middle',
    });
    if (ins.pipeline_analysis) {
      const yNote = 1.0 + 0.42 + Math.min(opps.length, 8) * 0.38 + 0.25;
      pip.addShape(prs.ShapeType.rect, { x: 0.4, y: yNote, w: 0.06, h: 0.75, fill: { color: BLUE } });
      pip.addText(ins.pipeline_analysis, {
        x: 0.62, y: yNote, w: 9.0, h: 0.75, fontSize: 9, color: MID, italic: true, wrap: true, valign: 'top',
      });
    }
  }

  // ── Slide 4: Campaigns & Trade Shows ───────────────────────────────────────
  const actSlide = prs.addSlide();
  actSlide.background = { color: WHITE };
  actSlide.addShape(prs.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.78, fill: { color: NAVY } });
  actSlide.addText('CAMPAIGNS & TRADE SHOWS', { x: 0.4, y: 0.15, w: 9.2, h: 0.48, fontSize: 15, bold: true, color: WHITE });

  let yPos = 1.0;
  if (campaigns.length > 0) {
    actSlide.addText('Email Campaigns', { x: 0.4, y: yPos, w: 9.2, h: 0.3, fontSize: 10, bold: true, color: NAVY });
    yPos += 0.35;
    const campHdr = [[
      { text: 'Campaign Name', options: { bold: true, fontSize: 8, color: WHITE, fill: MID } },
      { text: 'Status',        options: { bold: true, fontSize: 8, color: WHITE, fill: MID } },
      { text: 'Recipients',    options: { bold: true, fontSize: 8, color: WHITE, fill: MID, align: 'right' } },
      { text: 'Sent Date',     options: { bold: true, fontSize: 8, color: WHITE, fill: MID } },
    ]];
    const campRows = campaigns.slice(0, 4).map(c => [
      { text: c.name || '—', options: { fontSize: 8, color: DARK } },
      { text: c.status || '—', options: { fontSize: 8, color: c.status === 'sent' ? GREEN : GRAY } },
      { text: String(c.recipient_count || 0), options: { fontSize: 8, color: MID, align: 'right' } },
      { text: c.sent_date || '—', options: { fontSize: 8, color: MID } },
    ]);
    actSlide.addTable([...campHdr, ...campRows], {
      x: 0.4, y: yPos, w: 9.2, colW: [4.0, 1.5, 1.5, 2.2],
      rowH: 0.36, border: { color: 'E5E7EB', pt: 0.5 }, valign: 'middle',
    });
    yPos += 0.4 + campRows.length * 0.36 + 0.4;
  }

  if (tradeShows.length > 0) {
    actSlide.addText('Trade Shows', { x: 0.4, y: yPos, w: 9.2, h: 0.3, fontSize: 10, bold: true, color: NAVY });
    yPos += 0.35;
    const tsHdr = [[
      { text: 'Show Name',   options: { bold: true, fontSize: 8, color: WHITE, fill: MID } },
      { text: 'Date',        options: { bold: true, fontSize: 8, color: WHITE, fill: MID } },
      { text: 'Distributor', options: { bold: true, fontSize: 8, color: WHITE, fill: MID } },
      { text: 'Attendees',   options: { bold: true, fontSize: 8, color: WHITE, fill: MID, align: 'right' } },
    ]];
    const tsRows = tradeShows.slice(0, 4).map(ts => [
      { text: ts.name || '—', options: { fontSize: 8, color: DARK } },
      { text: ts.show_date || '—', options: { fontSize: 8, color: MID } },
      { text: ts.distributor_name || '—', options: { fontSize: 8, color: MID } },
      { text: String(ts.attendee_count || 0), options: { fontSize: 8, color: MID, align: 'right' } },
    ]);
    actSlide.addTable([...tsHdr, ...tsRows], {
      x: 0.4, y: yPos, w: 9.2, colW: [3.5, 1.5, 2.5, 1.7],
      rowH: 0.36, border: { color: 'E5E7EB', pt: 0.5 }, valign: 'middle',
    });
  }

  if (campaigns.length === 0 && tradeShows.length === 0) {
    actSlide.addText('No campaigns or trade shows on record.', { x: 0.4, y: 1.5, w: 9, h: 0.5, fontSize: 12, color: GRAY });
  }

  // ── Slide 5: Insights & Next Steps ─────────────────────────────────────────
  const ins5 = prs.addSlide();
  ins5.background = { color: WHITE };
  ins5.addShape(prs.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.78, fill: { color: NAVY } });
  ins5.addText('INSIGHTS & NEXT STEPS', { x: 0.4, y: 0.15, w: 9.2, h: 0.48, fontSize: 15, bold: true, color: WHITE });

  ins5.addText('Key Highlights', { x: 0.4, y: 1.0, w: 4.5, h: 0.4, fontSize: 11, bold: true, color: NAVY });
  (ins.recent_highlights || []).slice(0, 4).forEach((hl, i) => {
    ins5.addShape(prs.ShapeType.ellipse, { x: 0.4, y: 1.56 + i * 0.85, w: 0.16, h: 0.16, fill: { color: BLUE } });
    ins5.addText(hl, { x: 0.7, y: 1.5 + i * 0.85, w: 4.1, h: 0.5, fontSize: 9.5, color: MID, wrap: true });
  });

  ins5.addText('Recommended Next Steps', { x: 5.3, y: 1.0, w: 4.3, h: 0.4, fontSize: 11, bold: true, color: NAVY });
  (ins.recommended_next_steps || []).slice(0, 4).forEach((step, i) => {
    ins5.addShape(prs.ShapeType.ellipse, { x: 5.3, y: 1.56 + i * 0.85, w: 0.3, h: 0.3, fill: { color: NAVY } });
    ins5.addText(String(i + 1), { x: 5.3, y: 1.56 + i * 0.85, w: 0.3, h: 0.3, fontSize: 9, bold: true, color: WHITE, align: 'center', valign: 'middle' });
    ins5.addText(step, { x: 5.72, y: 1.5 + i * 0.85, w: 3.88, h: 0.5, fontSize: 9.5, color: MID, wrap: true });
  });

  if (ins.talking_points?.length) {
    ins5.addShape(prs.ShapeType.rect, { x: 0, y: 6.2, w: 10, h: 1.3, fill: { color: LGRAY } });
    ins5.addText('Talking Points for Next Meeting', { x: 0.4, y: 6.3, w: 9.2, h: 0.35, fontSize: 9, bold: true, color: NAVY });
    ins5.addText(ins.talking_points.join('  ·  '), { x: 0.4, y: 6.65, w: 9.2, h: 0.65, fontSize: 8.5, color: MID, wrap: true });
  }

  // ── Slide 6: Top Sales Reps ─────────────────────────────────────────────────
  if (topReps && topReps.length > 0) {
    const repsSlide = prs.addSlide();
    repsSlide.background = { color: WHITE };
    repsSlide.addShape(prs.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.78, fill: { color: BLUE } });
    repsSlide.addText('TOP SALES REPS', { x: 0.4, y: 0.15, w: 9.2, h: 0.48, fontSize: 15, bold: true, color: WHITE });

    // Positions for 2-column, up-to-2-row grid
    const CARD_W = 4.35, CARD_H = 2.8, GAP_X = 0.9, START_Y = 0.95;
    const positions = [
      { cx: 0.4,           cy: START_Y },
      { cx: 0.4 + CARD_W + GAP_X, cy: START_Y },
      { cx: 0.4,           cy: START_Y + CARD_H + 0.2 },
      { cx: 0.4 + CARD_W + GAP_X, cy: START_Y + CARD_H + 0.2 },
    ];

    topReps.slice(0, 4).forEach((rep, i) => {
      const { cx, cy } = positions[i];
      const color = AVATAR_COLORS[i % AVATAR_COLORS.length];
      const repHighlight = (ins.rep_highlights || []).find(r => r.name === rep.name);

      // Card background
      repsSlide.addShape(prs.ShapeType.roundRect, {
        x: cx, y: cy, w: CARD_W, h: CARD_H,
        fill: { color: LGRAY }, line: { pt: 0.75, color: 'E5E7EB' }, rectRadius: 0.12,
      });

      // Avatar circle (0.95" diameter)
      const AVATAR_SIZE = 0.95;
      addRepAvatar(repsSlide, prs, cx + 0.15, cy + 0.15, AVATAR_SIZE, rep.name, color, rep.photo || null);

      // Name + title to right of avatar
      repsSlide.addText(rep.name, {
        x: cx + 1.25, y: cy + 0.18, w: CARD_W - 1.4, h: 0.36,
        fontSize: 11, bold: true, color: NAVY,
      });
      repsSlide.addText(rep.title || 'Sales Representative', {
        x: cx + 1.25, y: cy + 0.56, w: CARD_W - 1.4, h: 0.28,
        fontSize: 8.5, color: GRAY,
      });

      // Stats badges
      const totalInits = (rep.op_initiatives || 0) + (rep.dist_initiatives || 0);
      const statParts = [];
      if (rep.op_initiatives > 0) statParts.push(`${rep.op_initiatives} operator init.`);
      if (rep.dist_initiatives > 0) statParts.push(`${rep.dist_initiatives} distributor init.`);
      if (statParts.length === 0) statParts.push(`${totalInits} initiatives`);

      repsSlide.addShape(prs.ShapeType.roundRect, {
        x: cx + 1.25, y: cy + 0.9, w: CARD_W - 1.4, h: 0.28,
        fill: { color }, line: { type: 'none' }, rectRadius: 0.05,
      });
      repsSlide.addText(statParts.join('  ·  '), {
        x: cx + 1.25, y: cy + 0.9, w: CARD_W - 1.4, h: 0.28,
        fontSize: 8, bold: true, color: WHITE, align: 'center', valign: 'middle',
      });

      // Divider
      repsSlide.addShape(prs.ShapeType.rect, {
        x: cx + 0.1, y: cy + 1.3, w: CARD_W - 0.2, h: 0.02,
        fill: { color: 'E5E7EB' }, line: { type: 'none' },
      });

      // Insight or operator list
      const insightText = repHighlight?.highlight
        || (rep.operators ? `Operators engaged: ${rep.operators}` : 'Active on this line');
      repsSlide.addText(insightText, {
        x: cx + 0.15, y: cy + 1.38, w: CARD_W - 0.3, h: 1.3,
        fontSize: 8.5, color: MID, wrap: true, valign: 'top', italic: !repHighlight,
      });
    });
  }

  return prs;
}

// POST /api/reports/manufacturer/:id/pptx
router.post('/manufacturer/:id/pptx', async (req, res) => {
  const { prepared_by, period } = req.body;
  const mfrId = req.params.id;

  const manufacturer = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(mfrId);
  if (!manufacturer) return res.status(404).json({ error: 'Client not found' });

  const products = db.prepare(
    'SELECT * FROM products WHERE manufacturer_id = ? AND active = 1 ORDER BY category, name'
  ).all(mfrId);

  let oppQuery = `
    SELECT DISTINCT o.*, a.name as account_name, GROUP_CONCAT(DISTINCT p.name) as products
    FROM opportunities o
    JOIN opportunity_products op ON op.opportunity_id = o.id
    JOIN products p ON p.id = op.product_id AND p.manufacturer_id = ?
    LEFT JOIN accounts a ON a.id = o.account_id
    WHERE 1=1
  `;
  const oppParams = [mfrId];
  if (period) {
    if (/^\d{4}$/.test(period)) { oppQuery += ` AND (o.stage = 'planning' OR strftime('%Y', o.expected_close_date) = ?)`; oppParams.push(period); }
    else if (/^\d{4}-\d{2}$/.test(period)) { oppQuery += ` AND (o.stage = 'planning' OR strftime('%Y-%m', o.expected_close_date) = ?)`; oppParams.push(period); }
  }
  oppQuery += ` GROUP BY o.id ORDER BY CASE o.stage WHEN 'planning' THEN 1 WHEN 'in_process' THEN 2 WHEN 'won' THEN 3 WHEN 'lost' THEN 4 END, o.expected_close_date ASC`;
  const opps = db.prepare(oppQuery).all(...oppParams);

  let campQuery = `SELECT c.*, COUNT(cr.id) as recipient_count FROM campaigns c LEFT JOIN campaign_recipients cr ON cr.campaign_id = c.id WHERE c.manufacturer_id = ?`;
  const campParams = [mfrId];
  if (period) {
    if (/^\d{4}$/.test(period)) { campQuery += ` AND (c.sent_date IS NULL OR strftime('%Y', c.sent_date) = ?)`; campParams.push(period); }
    else if (/^\d{4}-\d{2}$/.test(period)) { campQuery += ` AND (c.sent_date IS NULL OR strftime('%Y-%m', c.sent_date) = ?)`; campParams.push(period); }
  }
  campQuery += ` GROUP BY c.id ORDER BY c.created_at DESC`;
  const campaigns = db.prepare(campQuery).all(...campParams);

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
    if (/^\d{4}$/.test(period)) { tsQuery += ` AND strftime('%Y', ts.show_date) = ?`; tsParams.push(period); }
    else if (/^\d{4}-\d{2}$/.test(period)) { tsQuery += ` AND strftime('%Y-%m', ts.show_date) = ?`; tsParams.push(period); }
  }
  tsQuery += ` GROUP BY ts.id ORDER BY ts.show_date DESC`;
  const tradeShows = db.prepare(tsQuery).all(...tsParams);

  const summary = {
    total_campaigns: campaigns.length,
    total_campaign_recipients: campaigns.reduce((s, c) => s + (c.recipient_count || 0), 0),
    total_trade_shows: tradeShows.length,
    total_trade_show_attendees: tradeShows.reduce((s, ts) => s + (ts.attendee_count || 0), 0),
    unique_operators_reached: [...new Set(opps.filter(o => o.account_name).map(o => o.account_name))].length,
    products_in_line: products.length,
  };

  // Top reps by initiative count for this manufacturer
  const topReps = db.prepare(`
    SELECT * FROM (
      SELECT
        u.id, u.name, u.title, u.photo,
        (SELECT COUNT(*) FROM operator_call_targets WHERE user_id = u.id AND manufacturer_id = ?) as op_initiatives,
        (SELECT COUNT(*) FROM distributor_initiatives WHERE user_id = u.id AND manufacturer_id = ?) as dist_initiatives,
        (SELECT GROUP_CONCAT(DISTINCT operator_name) FROM operator_call_targets WHERE user_id = u.id AND manufacturer_id = ?) as operators
      FROM users u
      WHERE u.role = 'rep'
    ) sub
    WHERE (op_initiatives + dist_initiatives) > 0
    ORDER BY (op_initiatives + dist_initiatives) DESC
    LIMIT 4
  `).all(mfrId, mfrId, mfrId);

  const lines = [
    `MANUFACTURER: ${manufacturer.name}`,
    `PERIOD: ${period || 'All Time'}`,
    `PRODUCTS (${products.length}): ${products.map(p => p.name).join(', ')}`,
    '',
    `OPPORTUNITIES (${opps.length}):`,
    ...opps.map(o => `• ${o.title} | Account: ${o.account_name || '?'} | Stage: ${o.stage} | ${o.annual_cases ? o.annual_cases + ' cs/yr' : ''} | Close: ${o.expected_close_date || '?'}`),
    '',
    `EMAIL CAMPAIGNS (${campaigns.length}):`,
    ...campaigns.map(c => `• ${c.name} | Status: ${c.status} | ${c.recipient_count} recipients${c.sent_date ? ' | Sent: ' + c.sent_date : ''}`),
    '',
    `TRADE SHOWS (${tradeShows.length}):`,
    ...tradeShows.map(ts => `• ${ts.name} | ${ts.show_date || '?'} | ${ts.distributor_name || ''} | ${ts.attendee_count} attendees`),
    '',
    `TOP SALES REPS (${topReps.length}):`,
    ...topReps.map(r => `• ${r.name}${r.title ? ' (' + r.title + ')' : ''} | ${r.op_initiatives} operator + ${r.dist_initiatives} distributor initiatives${r.operators ? ' | Operators: ' + r.operators : ''}`),
  ];

  let insights;
  if (!process.env.ANTHROPIC_API_KEY) {
    insights = sampleMfrInsights(manufacturer, opps, campaigns, tradeShows);
  } else {
    try {
      const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const stream = anthropic.messages.stream({
        model: 'claude-opus-4-6',
        max_tokens: 5000,
        thinking: { type: 'adaptive' },
        system: `You are a senior foodservice sales analyst preparing a manufacturer activity brief for a PowerPoint presentation. In every string you write, call the manufacturer the "client" (the agency's word for it). Given CRM data, return ONLY a valid JSON object — no markdown fences, no extra text. Use this exact schema:
{
  "executive_summary": "2-3 sentence overview of the manufacturer's activity and pipeline status",
  "pipeline_health": "Strong|Growing|Needs Attention|At Risk",
  "recent_highlights": ["3-4 concise bullet strings about wins, campaigns, trade shows, or key facts"],
  "pipeline_analysis": "2-3 sentences analyzing the opportunity pipeline",
  "recommended_next_steps": ["4 actionable next steps as strings"],
  "talking_points": ["3 specific talking points for the next manufacturer review meeting"],
  "rep_highlights": [
    { "name": "Rep Full Name", "highlight": "1-2 sentence description of their specific contributions and results for this manufacturer" }
  ]
}
The rep_highlights array should have one entry per top sales rep listed in the context. Be concrete — mention specific operators, products, and initiative counts from the data.`,
        messages: [{ role: 'user', content: lines.join('\n') }],
      });
      const msg = await stream.finalMessage();
      const raw = msg.content.find(b => b.type === 'text')?.text || '{}';
      insights = JSON.parse(raw.replace(/```json\s*|\s*```/g, '').trim());
    } catch (err) {
      console.error('Claude API error for client report:', err.message);
      insights = sampleMfrInsights(manufacturer, opps, campaigns, tradeShows);
    }
  }

  const pptx = buildManufacturerPptx(manufacturer, summary, products, opps, campaigns, tradeShows, topReps, insights, period || 'all', prepared_by);
  const buffer = await pptx.write({ outputType: 'nodebuffer' });
  const safeName = manufacturer.name.replace(/[^a-z0-9]/gi, '_').replace(/_+/g, '_');
  const filename = `${safeName}_Client_Report_${new Date().toISOString().slice(0, 10)}.pptx`;

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
});

module.exports = router;
