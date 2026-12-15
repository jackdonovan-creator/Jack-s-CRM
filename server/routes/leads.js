const express = require('express');
const router = express.Router();
const db = require('../db');
const { getAnthropic } = require('../lib/anthropicClient');
const leadGen = require('../lib/leadGen');

function period(req) {
  const cur = leadGen.currentQuarter();
  const year = parseInt(req.query.year ?? req.body?.year) || cur.year;
  const q = parseInt(req.query.quarter ?? req.body?.quarter);
  return { year, quarter: [1, 2, 3, 4].includes(q) ? q : cur.quarter };
}

// GET /api/leads?user_id=&year=&quarter= — the rep's leads plus their target gaps
router.get('/', (req, res) => {
  const userId = parseInt(req.query.user_id);
  if (!userId) return res.status(400).json({ error: 'user_id is required' });
  const { year, quarter } = period(req);
  try {
    const rows = db.prepare(`
      SELECT l.*, o.stage AS opportunity_stage
      FROM leads l LEFT JOIN opportunities o ON o.id = l.opportunity_id
      WHERE l.user_id = ? AND l.year = ? AND l.quarter = ?
      ORDER BY CASE l.status WHEN 'new' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END, l.id
    `).all(userId, year, quarter);
    const gaps = leadGen.loadGaps(db, { userId, year, quarter });
    res.json({
      year, quarter,
      ai_enabled: !!process.env.ANTHROPIC_API_KEY,
      gaps: gaps.gaps.filter(g => g.call_target || g.case_target || g.open_initiatives.length),
      days_left: gaps.days_left,
      leads: rows.map(leadGen.hydrateLead),
    });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

function dayRequest(req, res) {
  const userId = parseInt(req.body?.user_id);
  const date = String(req.body?.date || '');
  if (!userId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { res.status(400).json({ error: 'user_id and date are required' }); return null; }
  const user = db.prepare('SELECT role FROM users WHERE id = ?').get(userId);
  if (!user) { res.status(404).json({ error: 'Unknown user' }); return null; }
  if (user.role !== 'rep') { res.status(403).json({ error: 'Generate Leads is for sales reps' }); return null; }
  return { userId, date };
}

// POST /api/leads/day-options { user_id, date } — five suggested operators for one day on My Week (not saved)
router.post('/day-options', async (req, res) => {
  const r = dayRequest(req, res);
  if (!r) return;
  try {
    res.json(await leadGen.proposeDayLeads(db, { ...r, client: getAnthropic() }));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// POST /api/leads/day { user_id, date, lead } — add the option the rep picked to that day
router.post('/day', (req, res) => {
  const r = dayRequest(req, res);
  if (!r) return;
  try {
    res.status(201).json(leadGen.addDayLead(db, { ...r, lead: req.body?.lead }));
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
});

// POST /api/leads/generate { user_id, year?, quarter? }
router.post('/generate', async (req, res) => {
  const userId = parseInt(req.body?.user_id);
  if (!userId) return res.status(400).json({ error: 'user_id is required' });
  const user = db.prepare('SELECT role FROM users WHERE id = ?').get(userId);
  if (!user) return res.status(404).json({ error: 'Unknown user' });
  if (user.role !== 'rep') return res.status(403).json({ error: 'Generate Leads is for sales reps' });
  const { year, quarter } = period(req);
  try {
    const result = await leadGen.generateLeads(db, { userId, year, quarter, client: getAnthropic() });
    res.json(result);
  } catch (e) {
    console.error('[leads] generate failed:', e);
    res.status(500).json({ error: e.message });
  }
});

// POST /api/leads/:id/accept { lines?: [{manufacturer_id, est_annual_cases}], title? }
router.post('/:id/accept', (req, res) => {
  try {
    res.json(leadGen.acceptLead(db, parseInt(req.params.id), { lines: req.body?.lines, title: req.body?.title }));
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// POST /api/leads/:id/dismiss { reason? }
router.post('/:id/dismiss', (req, res) => {
  const r = db.prepare(`
    UPDATE leads SET status = 'dismissed', dismiss_reason = ?, updated_at = datetime('now')
    WHERE id = ? AND status = 'new'
  `).run(req.body?.reason || null, req.params.id);
  if (!r.changes) return res.status(409).json({ error: 'Lead not found or already reviewed' });
  res.json({ ok: true });
});

module.exports = router;
