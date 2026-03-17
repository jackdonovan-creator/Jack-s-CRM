const express = require('express');
const router = express.Router();
const db = require('../db');
const Anthropic = require('@anthropic-ai/sdk');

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
  const { name, type, subject, description, goal, status, sent_date, manufacturer_id } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });

  const result = db.prepare(`
    INSERT INTO campaigns (name, type, subject, description, goal, status, sent_date, manufacturer_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name, type || 'email', subject || null, description || null, goal || null,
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

  const { name, type, subject, description, goal, status, sent_date, manufacturer_id } = req.body;

  db.prepare(`
    UPDATE campaigns SET
      name = ?, type = ?, subject = ?, description = ?, goal = ?, status = ?,
      sent_date = ?, manufacturer_id = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name || campaign.name, type || campaign.type,
    subject !== undefined ? subject : campaign.subject,
    description !== undefined ? description : campaign.description,
    goal !== undefined ? goal : campaign.goal,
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

/**
 * POST /api/campaigns/:id/generate-emails
 * Body: { user_id, account_ids: [number] }
 *   user_id    — which rep will send the emails
 *   account_ids — accounts to target (primary contact per account is used)
 *
 * Generates one personalized email per account in parallel batches of 10.
 * Saves results to campaign_emails table.
 */
router.post('/:id/generate-emails', async (req, res) => {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

  const { user_id, account_ids } = req.body;
  if (!Array.isArray(account_ids) || account_ids.length === 0) {
    return res.status(400).json({ error: 'account_ids array is required' });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ error: 'AI features require ANTHROPIC_API_KEY to be configured.' });
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const rep = user_id ? db.prepare('SELECT * FROM users WHERE id = ?').get(user_id) : null;
  const repName = rep ? rep.name : 'Your Sales Representative';

  // Build enriched context per account
  const enriched = account_ids.map(accountId => {
    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId);
    if (!account) return null;

    const contact = db.prepare(
      'SELECT * FROM contacts WHERE account_id = ? ORDER BY is_primary DESC, id ASC LIMIT 1'
    ).get(accountId);

    const distributor = account.distributor_id
      ? db.prepare('SELECT name FROM distributors WHERE id = ?').get(account.distributor_id)
      : null;

    const activities = db.prepare(`
      SELECT type, subject, outcome, activity_date FROM activities
      WHERE account_id = ? ORDER BY activity_date DESC LIMIT 3
    `).all(accountId);

    const opps = db.prepare(`
      SELECT title, stage, notes FROM opportunities
      WHERE account_id = ? AND stage NOT IN ('lost') LIMIT 2
    `).all(accountId);

    return { account, contact, distributor, activities, opps };
  }).filter(Boolean);

  // Process in parallel batches of 10
  const BATCH_SIZE = 10;
  const batches = [];
  for (let i = 0; i < enriched.length; i += BATCH_SIZE) {
    batches.push(enriched.slice(i, i + BATCH_SIZE));
  }

  const insert = db.prepare(`
    INSERT INTO campaign_emails
      (campaign_id, user_id, account_id, contact_id, distributor_id, to_email, to_name, subject, body)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  async function processBatch(batch) {
    const contactsBlock = batch.map((r, idx) => {
      const parts = [`[${idx}] Account: ${r.account.name}`];
      if (r.account.type) parts.push(`    Type: ${r.account.type}`);
      if (r.account.city) parts.push(`    City: ${r.account.city}`);
      if (r.contact) {
        const cname = `${r.contact.first_name} ${r.contact.last_name}`;
        const ctitle = r.contact.title ? ` (${r.contact.title})` : '';
        const cemail = r.contact.email ? ` <${r.contact.email}>` : '';
        parts.push(`    Contact: ${cname}${ctitle}${cemail}`);
      }
      if (r.distributor) parts.push(`    Distributor: ${r.distributor.name}`);
      if (r.activities.length) {
        parts.push(`    Recent activity: ${r.activities.map(a =>
          `${a.type} on ${a.activity_date}${a.outcome ? ' → ' + a.outcome : ''}`
        ).join('; ')}`);
      }
      if (r.opps.length) {
        parts.push(`    Pipeline: ${r.opps.map(o => `${o.title} (${o.stage})`).join('; ')}`);
      }
      return parts.join('\n');
    }).join('\n\n');

    const prompt = `You are ${repName}, a foodservice sales rep. Generate personalized outreach emails for each of the following customers as part of this campaign.

Campaign goal: ${campaign.goal || campaign.name}

For each contact, write a genuine, specific, conversational email — not a form letter. Reference the account, the distributor relationship if present, any recent activity history, and open opportunities where relevant. Sound like a real person who knows this customer.

Contacts:
${contactsBlock}

Return ONLY valid JSON (no markdown fences):
[
  {
    "index": 0,
    "subject": "concise subject line",
    "body": "full email body"
  },
  ...
]

Rules:
- One entry per contact (indices 0 through ${batch.length - 1}).
- Sign each email with "${repName}".
- Keep emails concise: 3-5 short paragraphs. No bullet points. Conversational tone.
- If you have recent activity context, weave it in naturally.
- If you have distributor context, you can reference the distributor relationship.
- Return only the JSON array, nothing else.`;

    const message = await anthropic.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    });

    const raw = message.content[0]?.text?.trim() || '[]';
    const clean = raw.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(clean);
    } catch {
      throw new Error(`AI returned unparseable JSON for batch`);
    }

    const results = [];
    for (const item of parsed) {
      const r = batch[item.index];
      if (!r) continue;
      const row = insert.run(
        campaign.id,
        user_id || null,
        r.account.id,
        r.contact?.id || null,
        r.account.distributor_id || null,
        r.contact?.email || '',
        r.contact ? `${r.contact.first_name} ${r.contact.last_name}` : r.account.name,
        item.subject || '',
        item.body || '',
      );
      results.push(row.lastInsertRowid);
    }
    return results;
  }

  try {
    const allResults = await Promise.all(batches.map(processBatch));
    const allIds = allResults.flat();
    res.status(201).json({ created: allIds.length, email_ids: allIds });
  } catch (err) {
    console.error('Campaign email generation error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
