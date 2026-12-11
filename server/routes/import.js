const express = require('express');
const router = express.Router();
const multer = require('multer');
const db = require('../db');
const { readSheet, autoMapping, isPivot, buildAccounts } = require('../lib/accountImport');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });

function parseMapping(raw) {
  if (!raw) return null;
  const m = JSON.parse(raw);
  if (!m || typeof m !== 'object' || Array.isArray(m)) throw new Error('mapping must be an object');
  return m;
}

// POST /api/import/accounts/preview
// Returns headers, the auto-detected mapping, and the accounts that would be imported.
// Send an optional `mapping` field to re-run the preview with an edited mapping.
router.post('/accounts/preview', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  try {
    const { headers, rows } = readSheet(req.file.buffer);
    if (!rows.length) return res.status(400).json({ error: 'File is empty' });

    let mapping;
    try { mapping = parseMapping(req.body.mapping) || autoMapping(headers); }
    catch { return res.status(400).json({ error: 'Invalid mapping JSON' }); }

    const { accounts, skipped, pivot } = buildAccounts(headers, rows, mapping);

    res.json({
      total: rows.length,
      accountCount: accounts.length,
      skipped,
      format: isPivot(headers) ? 'pivot' : 'flat',
      groupedByCuisine: pivot,
      headers,
      mapping,
      preview: rows.slice(0, 5),
      accountsPreview: accounts.slice(0, 8),
    });
  } catch (e) {
    res.status(500).json({ error: 'Failed to parse file: ' + e.message });
  }
});

// POST /api/import/accounts
// Fields: file, mapping (JSON), clearExisting ('true' to delete all accounts first).
// Accounts whose name already exists (case-insensitive) are updated instead of duplicated.
router.post('/accounts', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  let mapping;
  try { mapping = parseMapping(req.body.mapping); }
  catch { return res.status(400).json({ error: 'Invalid mapping JSON' }); }

  const clearExisting = req.body.clearExisting === 'true';

  try {
    const { headers, rows } = readSheet(req.file.buffer);
    if (!rows.length) return res.status(400).json({ error: 'File is empty' });
    if (!mapping) mapping = autoMapping(headers);
    if (!Object.values(mapping).includes('name')) {
      return res.status(400).json({ error: 'Map one column to Name' });
    }

    const { accounts, skipped } = buildAccounts(headers, rows, mapping);
    if (!accounts.length) return res.status(400).json({ error: 'No accounts found in file' });

    const insert = db.prepare(`
      INSERT INTO accounts (name, type, cuisine, segment, unit_count, purchase_potential,
        address, city, state, zip, phone, email, website, annual_revenue, employee_count,
        notes, status, distributor_id)
      VALUES (@name, @type, @cuisine, @segment, @unit_count, @purchase_potential,
        @address, @city, @state, @zip, @phone, @email, @website, @annual_revenue, @employee_count,
        @notes, @status, @distributor_id)
    `);
    // Re-imports refresh spreadsheet fields but never blank out data already in the CRM.
    const update = db.prepare(`
      UPDATE accounts SET
        cuisine = COALESCE(@cuisine, cuisine),
        segment = COALESCE(@segment, segment),
        unit_count = COALESCE(@unit_count, unit_count),
        purchase_potential = COALESCE(@purchase_potential, purchase_potential),
        address = COALESCE(@address, address),
        city = COALESCE(@city, city),
        state = COALESCE(@state, state),
        zip = COALESCE(@zip, zip),
        phone = COALESCE(@phone, phone),
        email = COALESCE(@email, email),
        website = COALESCE(@website, website),
        annual_revenue = COALESCE(@annual_revenue, annual_revenue),
        employee_count = COALESCE(@employee_count, employee_count),
        distributor_id = COALESCE(@distributor_id, distributor_id),
        updated_at = datetime('now')
      WHERE id = @id
    `);
    const findAccount = db.prepare('SELECT id FROM accounts WHERE lower(name) = lower(?) LIMIT 1');
    const findDistributor = db.prepare('SELECT id FROM distributors WHERE lower(name) = lower(?) LIMIT 1');
    const hasContact = db.prepare('SELECT 1 FROM contacts WHERE account_id = ? LIMIT 1');
    const insertContact = db.prepare(`
      INSERT INTO contacts (account_id, first_name, last_name, email, phone, is_primary)
      VALUES (?, ?, ?, ?, ?, 1)
    `);

    const doImport = db.transaction(() => {
      if (clearExisting) db.prepare('DELETE FROM accounts').run();

      let imported = 0;
      let updated = 0;
      let contactsCreated = 0;
      const unmatchedDistributors = new Set();

      for (const a of accounts) {
        let distributor_id = null;
        if (a.distributor) {
          const d = findDistributor.get(a.distributor);
          if (d) distributor_id = d.id; else unmatchedDistributors.add(a.distributor);
        }
        const params = { ...a, distributor_id };
        delete params.distributor;
        delete params.contact_name;

        let accountId;
        const existing = findAccount.get(a.name);
        if (existing) {
          update.run({ ...params, id: existing.id });
          accountId = existing.id;
          updated++;
        } else {
          accountId = insert.run(params).lastInsertRowid;
          imported++;
        }

        if (a.contact_name && !hasContact.get(accountId)) {
          const parts = a.contact_name.split(/\s+/);
          const first = parts.shift();
          insertContact.run(accountId, first, parts.join(' ') || '', a.email, a.phone);
          contactsCreated++;
        }
      }

      return { imported, updated, contactsCreated, unmatchedDistributors: [...unmatchedDistributors] };
    });

    const result = doImport();
    res.json({ success: true, skipped, ...result });
  } catch (e) {
    res.status(500).json({ error: 'Import failed: ' + e.message });
  }
});

module.exports = router;
