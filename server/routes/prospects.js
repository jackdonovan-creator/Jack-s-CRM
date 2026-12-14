// Business development pipeline: manufacturers the agency is trying to sign.
const express = require('express');
const router = express.Router();
const db = require('../db');
const { STAGES, STAGE_KEYS, SOURCES, EDIT_ROLES, enrich, summarize } = require('../lib/bizdev');

const getUser = (id) => (id ? db.prepare('SELECT id, name, role FROM users WHERE id = ?').get(id) : null);

function requireEditor(req, res) {
  const user = getUser(req.body?.user_id || req.query.user_id);
  if (!user) { res.status(400).json({ error: 'user_id is required' }); return null; }
  if (!EDIT_ROLES.includes(user.role)) { res.status(403).json({ error: 'Only business development, the CEO or a manager can change prospects.' }); return null; }
  return user;
}

const chicagoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const today = () => process.env.DEMO_AS_OF || chicagoToday();

const SELECT = `
  SELECT p.*, u.name AS owner_name, m.name AS manufacturer_name
  FROM bd_prospects p
  LEFT JOIN users u ON u.id = p.owner_id
  LEFT JOIN manufacturers m ON m.id = p.manufacturer_id`;

const FIELDS = ['company', 'category', 'hq_city', 'website', 'contact_name', 'contact_title', 'contact_email', 'contact_phone',
  'annual_revenue', 'est_agency_sales', 'commission_rate', 'stage', 'probability', 'owner_id', 'source', 'next_step',
  'next_step_date', 'expected_close', 'last_contact_at', 'lost_reason', 'notes'];
const NUMERIC = ['annual_revenue', 'est_agency_sales', 'commission_rate', 'probability', 'owner_id'];

function clean(body) {
  const out = {};
  for (const f of FIELDS) {
    if (!(f in body)) continue;
    let v = body[f];
    if (typeof v === 'string') v = v.trim();
    if (v === '' || v === undefined) v = null;
    if (v != null && NUMERIC.includes(f)) {
      v = Number(String(v).replace(/[$,%\s]/g, ''));
      if (!Number.isFinite(v)) v = null;
    }
    out[f] = v;
  }
  if (out.commission_rate === null) delete out.commission_rate; // keep the column default
  return out;
}

const getOne = (id) => {
  const p = db.prepare(`${SELECT} WHERE p.id = ?`).get(id);
  return p ? enrich(p, today()) : null;
};

router.get('/meta', (req, res) => {
  res.json({ stages: STAGES, sources: SOURCES, edit_roles: EDIT_ROLES });
});

router.get('/summary', (req, res) => {
  const rows = db.prepare(SELECT).all();
  res.json(summarize(rows, { year: req.query.year, quarter: req.query.quarter, today: today() }));
});

router.get('/', (req, res) => {
  const where = [];
  const params = [];
  if (req.query.stage) { where.push('p.stage = ?'); params.push(req.query.stage); }
  if (req.query.owner_id) { where.push('p.owner_id = ?'); params.push(req.query.owner_id); }
  const rows = db.prepare(`${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.annual_revenue DESC`).all(...params);
  const t = today();
  res.json(rows.map(p => enrich(p, t)));
});

router.get('/:id', (req, res) => {
  const p = getOne(req.params.id);
  if (!p) return res.status(404).json({ error: 'Prospect not found' });
  res.json(p);
});

router.post('/', (req, res) => {
  const user = requireEditor(req, res);
  if (!user) return;
  const data = clean(req.body);
  if (!data.company) return res.status(400).json({ error: 'Company name is required' });
  if (data.stage && !STAGE_KEYS.includes(data.stage)) return res.status(400).json({ error: 'Unknown stage' });
  if (data.owner_id == null) data.owner_id = user.role === 'business_developer' ? user.id : null;
  const cols = Object.keys(data);
  const r = db.prepare(`INSERT INTO bd_prospects (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map(c => data[c]));
  res.status(201).json(getOne(r.lastInsertRowid));
});

router.put('/:id', (req, res) => {
  const user = requireEditor(req, res);
  if (!user) return;
  const existing = db.prepare('SELECT * FROM bd_prospects WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Prospect not found' });
  const data = clean(req.body);
  if ('company' in data && !data.company) return res.status(400).json({ error: 'Company name is required' });
  if (data.stage && !STAGE_KEYS.includes(data.stage)) return res.status(400).json({ error: 'Unknown stage' });
  // Moving between stages resets a typed probability to the new stage's default
  // unless a new probability came with the change.
  if (data.stage && data.stage !== existing.stage && !('probability' in data)) data.probability = null;
  if (data.stage === 'lost' && existing.stage !== 'lost') data.lost_at = today();
  if (data.stage && data.stage !== 'lost') data.lost_at = null;
  if (data.stage && data.stage !== 'signed') data.signed_at = null;
  if (data.stage === 'signed' && existing.stage !== 'signed') data.signed_at = today();
  const cols = Object.keys(data);
  if (cols.length) {
    db.prepare(`UPDATE bd_prospects SET ${cols.map(c => `${c} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`)
      .run(...cols.map(c => data[c]), req.params.id);
  }
  res.json(getOne(req.params.id));
});

// Signing a prospect: mark it signed and, if asked, add it to Manufacturers
// with the chosen tier so reps can start working the line.
router.post('/:id/sign', (req, res) => {
  const user = requireEditor(req, res);
  if (!user) return;
  const p = db.prepare('SELECT * FROM bd_prospects WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Prospect not found' });
  const tier = ['KH', '1', '2', '3'].includes(String(req.body.tier)) ? String(req.body.tier) : '3';
  const signedAt = /^\d{4}-\d{2}-\d{2}$/.test(req.body.signed_at || '') ? req.body.signed_at : today();
  db.transaction(() => {
    let manufacturerId = p.manufacturer_id;
    if (req.body.add_manufacturer !== false && !manufacturerId) {
      const existing = db.prepare('SELECT id FROM manufacturers WHERE lower(name) = lower(?)').get(p.company);
      manufacturerId = existing ? existing.id : db.prepare(`
        INSERT INTO manufacturers (name, tier, contact_name, contact_email, contact_phone, website, notes, active)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).run(p.company, tier, p.contact_name, p.contact_email, p.contact_phone, p.website,
        `Signed by business development on ${signedAt}.${p.category ? ' ' + p.category + '.' : ''}`).lastInsertRowid;
    }
    db.prepare(`UPDATE bd_prospects SET stage = 'signed', probability = NULL, signed_at = ?, lost_at = NULL, manufacturer_id = ?,
      next_step = NULL, next_step_date = NULL, updated_at = datetime('now') WHERE id = ?`).run(signedAt, manufacturerId, p.id);
  })();
  res.json(getOne(p.id));
});

router.delete('/:id', (req, res) => {
  const user = requireEditor(req, res);
  if (!user) return;
  db.prepare('DELETE FROM bd_prospects WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
