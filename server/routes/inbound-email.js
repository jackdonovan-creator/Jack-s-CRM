const express = require('express');
const router = express.Router();
const Anthropic = require('@anthropic-ai/sdk');
const multer = require('multer');
const db = require('../db');
const { getAnthropic } = require('../lib/anthropicClient');
const { createRecap, findUserByEmail, bareEmail, isRecapEmail } = require('../lib/recapInbox');
const { verifyMailgun } = require('../lib/webhookAuth');
const { captureReply } = require('../lib/comms');

// Mailgun posts multipart/form-data when the email has attachments. We only read the text fields.
const multipart = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 20 } }).any();


const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * POST /api/inbound-email
 * Mailgun Inbound Parse webhook.
 * Sales reps forward emails here; Claude extracts opportunity info and creates records.
 *
 * Mailgun posts multipart/form-data with fields:
 *   sender, recipient, subject, body-plain, body-html, stripped-text, From, To, Date
 *
 * Emails to recap@<domain> (or with a "Recap" subject) go to the Recap My Day inbox
 * as draft sales logs for the rep to review. Other emails create an opportunity.
 */
router.post('/', express.urlencoded({ extended: true }), multipart, async (req, res) => {
  if (!verifyMailgun(req.body)) {
    console.warn('[inbound-email] Bad or missing Mailgun signature, rejecting.');
    return res.status(406).json({ error: 'invalid signature' });
  }

  // Acknowledge immediately so Mailgun doesn't retry
  res.status(200).json({ received: true });

  const subject = req.body['subject'] || '';
  const bodyPlain = req.body['stripped-text'] || req.body['body-plain'] || '';
  const sender = req.body['sender'] || req.body['From'] || '';
  const originalFrom = req.body['From'] || sender;

  if (!bodyPlain && !subject) {
    console.log('[inbound-email] Empty email received, skipping.');
    return;
  }

  if (isRecapEmail(req.body['recipient'] || req.body['To'], subject)) {
    const user = findUserByEmail(db, sender);
    if (!user) {
      console.warn('[inbound-email] Recap from an address that is not a CRM user, ignoring.');
      return;
    }
    // Prefer the full body for recaps: a forwarded thread lives below the "stripped" part.
    const text = req.body['body-plain'] || bodyPlain;
    try {
      const item = await createRecap(db, getAnthropic(), { userId: user.id, source: 'email', text, sender: bareEmail(sender), subject });
      console.log(`[inbound-email] Recap #${item.id} for user ${user.id}: ${item.status}, ${item.logs.length} draft log(s).`);
    } catch (err) {
      console.error('[inbound-email] Recap error:', err.message);
    }
    return;
  }

  // A response from someone we know (a contact, a manufacturer, or the address
  // of something we sent) goes to the rep's Communication Hub inbox.
  try {
    const reply = await captureReply(db, getAnthropic(), {
      from: originalFrom, to: req.body['recipient'] || req.body['To'], subject, body: bodyPlain,
    });
    if (reply) {
      console.log(`[inbound-email] Response #${reply.id} for user ${reply.user_id}: ${reply.intent}.`);
      return;
    }
  } catch (err) {
    console.error('[inbound-email] Response capture error:', err.message);
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('[inbound-email] ANTHROPIC_API_KEY not set — cannot parse email.');
    return;
  }

  // Load CRM context for matching
  const accounts = db.prepare('SELECT id, name FROM accounts WHERE status != ? ORDER BY name').all('inactive');
  const contacts = db.prepare('SELECT id, first_name, last_name, email, account_id FROM contacts ORDER BY last_name').all();
  const products = db.prepare('SELECT id, name FROM products WHERE active = 1 ORDER BY name').all();

  const accountList = accounts.map(a => `${a.name} (id:${a.id})`).join(', ') || 'none';
  const contactList = contacts.map(c => `${c.first_name} ${c.last_name} (id:${c.id}, account_id:${c.account_id})`).join(', ') || 'none';
  const productList = products.map(p => `${p.name} (id:${p.id})`).join(', ') || 'none';

  const prompt = `You are helping a food-service sales CRM automatically create an opportunity from a forwarded email.

A sales rep forwarded the following email to the CRM system:

Subject: ${subject}
From: ${originalFrom}

Email body:
"""
${bodyPlain.slice(0, 3000)}
"""

Known CRM accounts: ${accountList}
Known CRM contacts: ${contactList}
Known CRM products: ${productList}

Your job is to extract opportunity information from this email and return ONLY valid JSON (no markdown fences, no explanation):

{
  "account_name": "name of the business/account this opportunity is with (from the email content, not the forwarder)",
  "account_id": <matched numeric id from known accounts, or null if no match>,
  "contact_name": "full name of the decision maker or contact at the account",
  "contact_id": <matched numeric id from known contacts, or null if no match>,
  "contact_email": "email address of the prospect/contact if found in the email",
  "title": "short opportunity title summarizing the deal (e.g. 'Menu placement at Acme Bistro')",
  "stage": "planning" | "in_process" | "won" | "lost",
  "notes": "summary of the opportunity: what products, what the prospect said, next steps, key context",
  "products": [
    {
      "product_id": <numeric id from known products or null>,
      "product_name": "product name as mentioned in the email",
      "cases_per_week": <number of cases per week as an integer, or null if not mentioned>
    }
  ],
  "expected_close_date": "YYYY-MM-DD or null",
  "should_create": true | false
}

Rules:
- Set should_create to false if the email is clearly not about a sales opportunity (e.g. spam, internal note, admin email).
- For stage: use 'planning' if this is early interest or an intro; 'in_process' if they are evaluating or trialing; 'won' if a deal was closed; 'lost' if they declined.
- Match account and contact names to known CRM records using fuzzy/partial matching. If the account appears in the known list, use its id.
- If no products are mentioned, return an empty array.
- For cases_per_week: extract any quantity mentioned (e.g. "25 cases/week", "10 cases a week", "5 cs/wk"). Convert to a weekly number if given differently (e.g. "100 cases/month" = 23).
- title should be concise and descriptive. If cases/week is known, include it (e.g. 'Cream cheese at Acme Bistro – 25 cs/wk').
- notes should capture the full context a rep would want to know.
- Return only the JSON object, nothing else.`;

  let parsed;
  try {
    const message = await client.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    });

    const raw = message.content[0]?.text?.trim() || '{}';
    const clean = raw.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim();
    parsed = JSON.parse(clean);
  } catch (err) {
    console.error('[inbound-email] Claude parse error:', err.message);
    return;
  }

  if (!parsed.should_create) {
    console.log('[inbound-email] Claude determined this is not an opportunity email. Skipping.');
    return;
  }

  try {
    // Resolve or create account
    let accountId = parsed.account_id || null;
    if (!accountId && parsed.account_name) {
      const existing = db.prepare('SELECT id FROM accounts WHERE name LIKE ? LIMIT 1')
        .get(`%${parsed.account_name}%`);
      if (existing) {
        accountId = existing.id;
      } else {
        const result = db.prepare(
          'INSERT INTO accounts (name, status) VALUES (?, ?)'
        ).run(parsed.account_name, 'prospect');
        accountId = result.lastInsertRowid;
        console.log(`[inbound-email] Created new account: ${parsed.account_name} (id:${accountId})`);
      }
    }

    if (!accountId) {
      console.error('[inbound-email] Could not determine account — skipping opportunity creation.');
      return;
    }

    // Resolve or create contact
    let contactId = parsed.contact_id || null;
    if (!contactId && parsed.contact_name) {
      const parts = parsed.contact_name.trim().split(/\s+/);
      const firstName = parts[0] || '';
      const lastName = parts.slice(1).join(' ') || '';
      const existing = db.prepare(
        'SELECT id FROM contacts WHERE first_name LIKE ? AND last_name LIKE ? LIMIT 1'
      ).get(`%${firstName}%`, `%${lastName}%`);
      if (existing) {
        contactId = existing.id;
      } else if (firstName) {
        const result = db.prepare(
          'INSERT INTO contacts (account_id, first_name, last_name, email) VALUES (?, ?, ?, ?)'
        ).run(accountId, firstName, lastName, parsed.contact_email || null);
        contactId = result.lastInsertRowid;
        console.log(`[inbound-email] Created new contact: ${parsed.contact_name} (id:${contactId})`);
      }
    }

    // Compute annual_cases from products' cases_per_week
    let totalCasesPerWeek = 0;
    if (Array.isArray(parsed.products)) {
      for (const p of parsed.products) {
        if (p.cases_per_week) totalCasesPerWeek += parseInt(p.cases_per_week) || 0;
      }
    }
    const annualCases = totalCasesPerWeek > 0 ? totalCasesPerWeek * 52 : null;

    // Create the opportunity
    const title = parsed.title || `Opportunity from forwarded email: ${subject}`;
    const oppResult = db.prepare(`
      INSERT INTO opportunities (account_id, contact_id, title, stage, notes, expected_close_date, opening_date, annual_cases)
      VALUES (?, ?, ?, ?, ?, ?, date('now'), ?)
    `).run(
      accountId,
      contactId || null,
      title,
      parsed.stage || 'planning',
      parsed.notes || '',
      parsed.expected_close_date || null,
      annualCases
    );

    const opportunityId = oppResult.lastInsertRowid;
    console.log(`[inbound-email] Created opportunity: "${title}" (id:${opportunityId})`);

    // Link matched products
    if (Array.isArray(parsed.products)) {
      for (const p of parsed.products) {
        if (p.product_id) {
          try {
            const qty = p.cases_per_week ? parseInt(p.cases_per_week) || 0 : 0;
            db.prepare(
              'INSERT OR IGNORE INTO opportunity_products (opportunity_id, product_id, quantity) VALUES (?, ?, ?)'
            ).run(opportunityId, p.product_id, qty);
          } catch (e) {
            console.warn(`[inbound-email] Could not link product ${p.product_id}:`, e.message);
          }
        }
      }
    }

    // Log it as an activity
    db.prepare(`
      INSERT INTO activities (account_id, contact_id, opportunity_id, type, subject, description, activity_date)
      VALUES (?, ?, ?, 'email', ?, ?, date('now'))
    `).run(
      accountId,
      contactId || null,
      opportunityId,
      `Forwarded email: ${subject}`,
      `Email forwarded to CRM by rep. Original from: ${originalFrom}\n\n${bodyPlain.slice(0, 1000)}`
    );

    console.log(`[inbound-email] Done. Opportunity id:${opportunityId} created for account id:${accountId}`);
  } catch (err) {
    console.error('[inbound-email] Database error:', err.message);
  }
});

module.exports = router;
