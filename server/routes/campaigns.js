const express = require('express');
const router = express.Router();
const db = require('../db');

// GET all campaigns
router.get('/', (req, res) => {
  const { manufacturer_id, status, type } = req.query;
  let query = `
    SELECT c.*,
      m.name as manufacturer_name,
      COUNT(DISTINCT cr.id) as recipient_count
    FROM campaigns c
    LEFT JOIN manufacturers m ON m.id = c.manufacturer_id
    LEFT JOIN campaign_recipients cr ON cr.campaign_id = c.id
    WHERE 1=1
  `;
  const params = [];

  if (manufacturer_id) { query += ` AND c.manufacturer_id = ?`; params.push(manufacturer_id); }
  if (status) { query += ` AND c.status = ?`; params.push(status); }
  if (type) { query += ` AND c.type = ?`; params.push(type); }

  query += ` GROUP BY c.id ORDER BY c.created_at DESC`;
  res.json(db.prepare(query).all(...params));
});

// GET single campaign with recipients
router.get('/:id', (req, res) => {
  const campaign = db.prepare(`
    SELECT c.*, m.name as manufacturer_name
    FROM campaigns c
    LEFT JOIN manufacturers m ON m.id = c.manufacturer_id
    WHERE c.id = ?
  `).get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

  const recipients = db.prepare(`
    SELECT cr.*, a.name as account_name, a.type as account_type,
      c.first_name || ' ' || c.last_name as contact_name, c.email as contact_email
    FROM campaign_recipients cr
    LEFT JOIN accounts a ON a.id = cr.account_id
    LEFT JOIN contacts c ON c.id = cr.contact_id
    WHERE cr.campaign_id = ?
    ORDER BY a.name
  `).all(req.params.id);

  res.json({ ...campaign, recipients });
});

// POST create campaign
router.post('/', (req, res) => {
  const { name, type, subject, description, status, sent_date, manufacturer_id } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });

  const result = db.prepare(`
    INSERT INTO campaigns (name, type, subject, description, status, sent_date, manufacturer_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(name, type || 'email', subject || null, description || null,
         status || 'draft', sent_date || null, manufacturer_id || null);

  res.status(201).json(db.prepare(`
    SELECT c.*, m.name as manufacturer_name FROM campaigns c
    LEFT JOIN manufacturers m ON m.id = c.manufacturer_id WHERE c.id = ?
  `).get(result.lastInsertRowid));
});

// PUT update campaign
router.put('/:id', (req, res) => {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

  const { name, type, subject, description, status, sent_date, manufacturer_id } = req.body;

  db.prepare(`
    UPDATE campaigns SET
      name = ?, type = ?, subject = ?, description = ?, status = ?,
      sent_date = ?, manufacturer_id = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name || campaign.name, type || campaign.type,
    subject !== undefined ? subject : campaign.subject,
    description !== undefined ? description : campaign.description,
    status || campaign.status,
    sent_date !== undefined ? sent_date : campaign.sent_date,
    manufacturer_id !== undefined ? manufacturer_id : campaign.manufacturer_id,
    req.params.id
  );

  res.json(db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id));
});

// DELETE campaign
router.delete('/:id', (req, res) => {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
  db.prepare('DELETE FROM campaigns WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// POST add recipients to campaign (bulk)
router.post('/:id/recipients', (req, res) => {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

  const { account_ids } = req.body; // array of account IDs
  if (!Array.isArray(account_ids) || account_ids.length === 0) {
    return res.status(400).json({ error: 'account_ids array is required' });
  }

  const insert = db.prepare(`
    INSERT OR IGNORE INTO campaign_recipients (campaign_id, account_id, contact_id, status, sent_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  const sentAt = new Date().toISOString();
  const insertMany = db.transaction((ids) => {
    for (const accountId of ids) {
      // Get primary contact for this account
      const contact = db.prepare(`
        SELECT id FROM contacts WHERE account_id = ? AND is_primary = 1 LIMIT 1
      `).get(accountId);
      insert.run(campaign.id, accountId, contact ? contact.id : null, 'sent', sentAt);
    }
  });

  insertMany(account_ids);

  // Update campaign status to sent if it was draft
  if (campaign.status === 'draft') {
    db.prepare(`UPDATE campaigns SET status = 'sent', sent_date = date('now'), updated_at = datetime('now') WHERE id = ?`).run(req.params.id);
  }

  const updatedCampaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  const recipients = db.prepare(`
    SELECT cr.*, a.name as account_name FROM campaign_recipients cr
    LEFT JOIN accounts a ON a.id = cr.account_id WHERE cr.campaign_id = ?
  `).all(req.params.id);

  res.json({ ...updatedCampaign, recipients });
});

// DELETE remove recipient
router.delete('/:id/recipients/:recipientId', (req, res) => {
  db.prepare('DELETE FROM campaign_recipients WHERE id = ? AND campaign_id = ?')
    .run(req.params.recipientId, req.params.id);
  res.json({ success: true });
});

module.exports = router;
