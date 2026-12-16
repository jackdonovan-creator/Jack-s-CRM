// Key 50: each sales rep's short list of operators they have a close
// relationship with. Pure data access; callers decide how to use the flag.

const KEY_LIMIT = 50;

function keyAccountIds(db, userId) {
  if (!userId) return new Set();
  try {
    return new Set(db.prepare('SELECT account_id FROM rep_key_accounts WHERE user_id = ?').all(userId).map(r => r.account_id));
  } catch (_) { return new Set(); } // table missing (older test DBs)
}

/** Add or remove an operator from a rep's Key 50. Throws with .status on bad input. */
function setKeyAccount(db, { userId, accountId, key }) {
  const fail = (status, message) => Object.assign(new Error(message), { status });
  const user = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
  if (!user) throw fail(404, 'Unknown user');
  if (user.role !== 'rep') throw fail(403, 'Key 50 lists belong to sales reps');
  if (!db.prepare('SELECT id FROM accounts WHERE id = ?').get(accountId)) throw fail(404, 'Operator not found');

  if (key) {
    const exists = db.prepare('SELECT 1 FROM rep_key_accounts WHERE user_id = ? AND account_id = ?').get(userId, accountId);
    if (!exists) {
      const n = db.prepare('SELECT COUNT(*) AS n FROM rep_key_accounts WHERE user_id = ?').get(userId).n;
      if (n >= KEY_LIMIT) throw fail(409, `Your Key 50 is full. Remove an operator before adding another.`);
      db.prepare('INSERT INTO rep_key_accounts (user_id, account_id) VALUES (?, ?)').run(userId, accountId);
    }
  } else {
    db.prepare('DELETE FROM rep_key_accounts WHERE user_id = ? AND account_id = ?').run(userId, accountId);
  }
  return { account_id: accountId, is_key: !!key, count: keyAccountIds(db, userId).size, limit: KEY_LIMIT };
}

/**
 * Demo data: give each Chicago rep a starting Key 50 (about 20 operators each)
 * from accounts they already call on, then fill from customers. Runs only when
 * no rep has a Key 50 yet, so real picks are never touched.
 */
function seedKeyAccounts(db, { perRep = 20 } = {}) {
  if (db.prepare('SELECT COUNT(*) AS n FROM rep_key_accounts').get().n) return 0;
  const reps = db.prepare(`SELECT id, name FROM users WHERE role = 'rep' ORDER BY id`).all();
  if (!reps.length) return 0;
  const taken = new Set();
  const insert = db.prepare('INSERT OR IGNORE INTO rep_key_accounts (user_id, account_id) VALUES (?, ?)');
  let added = 0;
  const tx = db.transaction(() => {
    for (const rep of reps) {
      // Operators this rep has visited most: a close relationship shows up as repeat calls.
      const visited = db.prepare(`
        SELECT a.id FROM sales_logs sl JOIN accounts a ON LOWER(a.name) = LOWER(sl.operator_name)
        WHERE sl.user_id = ? AND sl.stage = 'complete'
        GROUP BY a.id ORDER BY COUNT(*) DESC, a.id LIMIT ?
      `).all(rep.id, perRep * 2).map(r => r.id);
      const picks = [];
      for (const id of visited) {
        if (picks.length >= Math.ceil(perRep * 0.7)) break;
        if (!taken.has(id)) picks.push(id);
      }
      const fill = db.prepare(`
        SELECT id FROM accounts WHERE status IN ('customer','prospect') ORDER BY (id * 7919 + ?) % 1009
      `).all(rep.id * 31).map(r => r.id);
      for (const id of fill) {
        if (picks.length >= perRep) break;
        if (!taken.has(id) && !picks.includes(id)) picks.push(id);
      }
      for (const id of picks) { taken.add(id); added += insert.run(rep.id, id).changes; }
    }
  });
  tx();
  return added;
}

module.exports = { KEY_LIMIT, keyAccountIds, setKeyAccount, seedKeyAccounts };
