const { parseRecap, loadReferenceData } = require('./recapParser');
const { insertSalesLog } = require('./salesLogStore');

const MAX_TEXT = 20000;

function rowToItem(row) {
  if (!row) return null;
  let logs = [];
  try { logs = row.parsed_json ? JSON.parse(row.parsed_json).logs || [] : []; } catch { logs = []; }
  let savedIds = [];
  try { savedIds = row.saved_log_ids ? JSON.parse(row.saved_log_ids) : []; } catch { savedIds = []; }
  const { parsed_json, saved_log_ids, ...rest } = row;
  return { ...rest, logs, saved_log_ids: savedIds };
}

function getItem(db, id) {
  return rowToItem(db.prepare(`
    SELECT r.*, u.name AS rep_name FROM recap_inbox r
    LEFT JOIN users u ON u.id = r.user_id WHERE r.id = ?
  `).get(id));
}

/** Store a recap, then ask Claude to split it into draft sales logs. Never throws on AI failure. */
async function createRecap(db, client, { userId = null, source = 'app', text, sender = null, subject = null, today }) {
  const body = String(text || '').trim().slice(0, MAX_TEXT);
  if (!body) throw new Error('text is required');

  const id = db.prepare(`
    INSERT INTO recap_inbox (user_id, source, sender, subject, raw_text, status)
    VALUES (?, ?, ?, ?, ?, 'parsing')
  `).run(userId || null, source, sender, subject, body).lastInsertRowid;

  await reparseRecap(db, client, id, { today });
  return getItem(db, id);
}

async function reparseRecap(db, client, id, { today } = {}) {
  const row = db.prepare('SELECT * FROM recap_inbox WHERE id = ?').get(id);
  if (!row) throw new Error('Recap not found');
  if (!client) {
    db.prepare("UPDATE recap_inbox SET status = 'failed', error = ?, updated_at = datetime('now') WHERE id = ?")
      .run('AI features require ANTHROPIC_API_KEY to be configured.', id);
    return getItem(db, id);
  }
  try {
    const refs = loadReferenceData(db);
    const text = row.subject ? `Subject: ${row.subject}\n\n${row.raw_text}` : row.raw_text;
    const { logs } = await parseRecap({ client, text, source: row.source, refs, today });
    db.prepare(`UPDATE recap_inbox SET status = 'ready', parsed_json = ?, error = NULL, updated_at = datetime('now') WHERE id = ?`)
      .run(JSON.stringify({ logs }), id);
  } catch (err) {
    console.error(`[recap] parse failed for #${id}:`, err.message);
    db.prepare("UPDATE recap_inbox SET status = 'failed', error = ?, updated_at = datetime('now') WHERE id = ?")
      .run(err.message || 'AI parsing failed', id);
  }
  return getItem(db, id);
}

/** Save the reviewed logs as real sales logs, all or nothing. */
function saveRecap(db, id, { logs, userId }) {
  const row = db.prepare('SELECT * FROM recap_inbox WHERE id = ?').get(id);
  if (!row) throw Object.assign(new Error('Recap not found'), { status: 404 });
  if (row.status === 'saved') throw Object.assign(new Error('This recap was already saved'), { status: 409 });
  if (!Array.isArray(logs) || logs.length === 0) throw Object.assign(new Error('Nothing to save'), { status: 400 });

  const owner = userId || row.user_id;
  const save = db.transaction(() => {
    const ids = logs.map(log => {
      const notes = [log.notes, log.follow_up ? `Next step: ${log.follow_up}` : '']
        .filter(Boolean).join('\n\n');
      return insertSalesLog(db, {
        user_id: owner,
        type: log.type,
        operator_name: log.operator_name || '',
        activity_date: log.activity_date,
        distributor_id: log.distributor_id || null,
        manufacturer_id: log.manufacturer_id || null,
        stage: log.stage || 'complete',
        notes,
        clients: (log.clients || []).map((c, i) => ({
          client_number: i + 1,
          client_name: c.client_name,
          products: (c.products || []).map(p => ({
            product_name: p.product_name,
            result: p.result || 'pending',
            weekly_volume: p.weekly_volume,
          })),
        })),
      });
    });
    db.prepare(`UPDATE recap_inbox SET status = 'saved', user_id = ?, parsed_json = ?, saved_log_ids = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(owner || null, JSON.stringify({ logs }), JSON.stringify(ids.map(Number)), id);
    return ids;
  });
  save();
  return getItem(db, id);
}

/** Last 10 digits, so "+1 (312) 555-0100" and "3125550100" match. */
function normalizePhone(p) {
  const digits = String(p || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function findUserByPhone(db, phone) {
  const target = normalizePhone(phone);
  if (!target) return null;
  return db.prepare('SELECT id, name, phone FROM users WHERE phone IS NOT NULL').all()
    .find(u => normalizePhone(u.phone) === target) || null;
}

/** Pull the bare address out of "Jane Doe <jane@x.com>". */
function bareEmail(s) {
  const m = String(s || '').match(/<([^>]+)>/);
  return (m ? m[1] : String(s || '')).trim().toLowerCase();
}

function findUserByEmail(db, email) {
  const addr = bareEmail(email);
  if (!addr) return null;
  return db.prepare('SELECT id, name, email FROM users WHERE lower(email) = ?').get(addr) || null;
}

/**
 * Recap emails: sent to recap@<domain>, or with a subject that starts with "Recap".
 * Everything else keeps the original behaviour (create an opportunity).
 */
function isRecapEmail(recipient, subject) {
  const local = bareEmail(recipient).split('@')[0] || '';
  if (/^recaps?$/.test(local) || /^recap[+._-]/.test(local)) return true;
  return /^\s*((re|fwd?|fw)\s*:\s*)*recap\b/i.test(subject || '');
}

module.exports = {
  isRecapEmail,
  createRecap, reparseRecap, saveRecap, getItem, rowToItem,
  normalizePhone, findUserByPhone, bareEmail, findUserByEmail,
};
