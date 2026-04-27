const express = require('express');
const router = express.Router();
const multer = require('multer');
const XLSX = require('xlsx');
const db = require('../db');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });

// Normalize a header string to a lowercase slug for matching
function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Map raw header → accounts column
function detectColumn(header) {
  const s = slug(header);
  if (/^(businessname|restaurantname|name|company|operator|establishment)/.test(s)) return 'name';
  if (/^(address|streetaddress|addr|street)/.test(s)) return 'address';
  if (/^(city)/.test(s)) return 'city';
  if (/^(state|st)$/.test(s)) return 'state';
  if (/^(zip|zipcode|postalcode|postal)/.test(s)) return 'zip';
  if (/^(phone|telephone|tel|phonenumber)/.test(s)) return 'phone';
  if (/^(email|emailaddress)/.test(s)) return 'email';
  if (/^(website|url|web)/.test(s)) return 'website';
  if (/^(annualrevenue|revenue|sales|annualsales)/.test(s)) return 'annual_revenue';
  if (/^(employees|employeecount|empcount|numberofemployees)/.test(s)) return 'employee_count';
  if (/^(notes|description|comments)/.test(s)) return 'notes';
  if (/^(type|category|cuisine|segment)/.test(s)) return 'type';
  if (/^(status)/.test(s)) return 'status';
  return null;
}

function parseSheet(buffer, mimetype, originalname) {
  const ext = originalname.split('.').pop().toLowerCase();
  const workbook = XLSX.read(buffer, { type: 'buffer', raw: false });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  return rows;
}

// POST /api/import/accounts/preview — returns columns + first 5 rows
router.post('/accounts/preview', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  try {
    const rows = parseSheet(req.file.buffer, req.file.mimetype, req.file.originalname);
    if (!rows.length) return res.status(400).json({ error: 'File is empty' });

    const headers = Object.keys(rows[0]);
    const mapping = {};
    headers.forEach(h => { const col = detectColumn(h); if (col) mapping[h] = col; });

    res.json({
      total: rows.length,
      headers,
      mapping,
      preview: rows.slice(0, 5),
    });
  } catch (e) {
    res.status(500).json({ error: 'Failed to parse file: ' + e.message });
  }
});

// POST /api/import/accounts — actually import
router.post('/accounts', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  let mapping;
  try {
    mapping = JSON.parse(req.body.mapping || '{}');
  } catch {
    return res.status(400).json({ error: 'Invalid mapping JSON' });
  }

  const clearExisting = req.body.clearExisting === 'true';

  try {
    const rows = parseSheet(req.file.buffer, req.file.mimetype, req.file.originalname);
    if (!rows.length) return res.status(400).json({ error: 'File is empty' });

    const insert = db.prepare(`
      INSERT INTO accounts (name, type, address, city, state, zip, phone, email, website, annual_revenue, employee_count, notes, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const doImport = db.transaction(() => {
      if (clearExisting) {
        db.prepare('DELETE FROM accounts').run();
      }

      let imported = 0;
      let skipped = 0;

      for (const row of rows) {
        const get = (col) => {
          const header = Object.keys(mapping).find(h => mapping[h] === col);
          return header ? String(row[header] || '').trim() : '';
        };

        const name = get('name');
        if (!name) { skipped++; continue; }

        insert.run(
          name,
          get('type') || 'restaurant',
          get('address') || null,
          get('city') || null,
          get('state') || null,
          get('zip') || null,
          get('phone') || null,
          get('email') || null,
          get('website') || null,
          get('annual_revenue') ? parseFloat(get('annual_revenue')) || null : null,
          get('employee_count') ? parseInt(get('employee_count')) || null : null,
          get('notes') || null,
          get('status') || 'prospect',
        );
        imported++;
      }

      return { imported, skipped };
    });

    const result = doImport();
    res.json({ success: true, ...result });
  } catch (e) {
    res.status(500).json({ error: 'Import failed: ' + e.message });
  }
});

module.exports = router;
