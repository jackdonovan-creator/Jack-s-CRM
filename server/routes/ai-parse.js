const express = require('express');
const router = express.Router();
const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * POST /api/ai/parse-sales-log
 * Body:
 *   transcript   string   — what the rep spoke
 *   type         string   — operator_call | distributor_call | trade_show
 *   distributors [{id, name}]
 *   manufacturers [{id, name}]
 *   accounts     [name]
 *   contacts     [name]
 *   products     [name]
 *   today        string   — YYYY-MM-DD
 *
 * Returns a partial form object matching NewSalesLog state shape.
 */
router.post('/parse-sales-log', async (req, res) => {
  const { transcript, type, distributors = [], manufacturers = [], accounts = [], contacts = [], products = [], today } = req.body;

  if (!transcript) return res.status(400).json({ error: 'transcript is required' });
  if (!type) return res.status(400).json({ error: 'type is required' });

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ error: 'AI features require ANTHROPIC_API_KEY to be configured.' });
  }

  const typeLabel = { operator_call: 'Operator Sales Call', distributor_call: 'Distributor Sales Call', trade_show: 'Trade Show' }[type] || type;

  const contextLists = `
Available distributors: ${distributors.map(d => `${d.name} (id:${d.id})`).join(', ') || 'none'}
Available manufacturers: ${manufacturers.map(m => `${m.name} (id:${m.id})`).join(', ') || 'none'}
Known account/operator names: ${accounts.slice(0, 40).join(', ') || 'none'}
Known contact names: ${contacts.slice(0, 40).join(', ') || 'none'}
Known product names: ${products.slice(0, 60).join(', ') || 'none'}
Today's date: ${today || new Date().toISOString().slice(0, 10)}
`.trim();

  const isCallType = type === 'operator_call' || type === 'distributor_call';

  const schema = isCallType ? `
{
  "activity_date": "YYYY-MM-DD",
  "operator_name": "name of the operator or distributor contact visited",
  "distributor_id": <id number or null>,
  "stage": "planning" | "in_process" | "complete",
  "outcome": "sale" | "no_sale" | null,
  "notes": "any extra context, follow-ups, next steps",
  "clients": [
    {
      "client_name": "name",
      "products": [
        {
          "product_name": "name",
          "result": "pending" | "sale" | "no_sale",
          "weekly_volume": <number or "">
        }
      ]
    }
  ]
}` : `
{
  "activity_date": "YYYY-MM-DD",
  "distributor_id": <id number or null>,
  "manufacturer_id": <id number or null>,
  "stage": "planning" | "in_process" | "complete",
  "outcome": "sale" | "no_sale" | null,
  "notes": "full description of the trade show — operators met, products shown, outcomes, follow-ups"
}`;

  const prompt = `You are helping a food-service sales rep log a ${typeLabel} into a CRM.

The rep has dictated the following description:
"""
${transcript}
"""

${contextLists}

Extract the information from the transcript and return ONLY valid JSON matching this schema (no explanation, no markdown fences):
${schema}

Rules:
- Match names to known lists using fuzzy/partial matching; use exact names from the lists when possible.
- For distributor_id and manufacturer_id, output the numeric id (from the lists above) or null if not mentioned.
- If stage is not mentioned, infer from context: if outcomes are discussed it is likely "complete", if planning use "planning", otherwise "in_process".
- outcome is only set when stage is "complete". If the rep mentions a sale or placement, use "sale". If they say no sale/not interested, use "no_sale". Otherwise null.
- For clients array: each distinct operator or contact the rep visited gets one entry. Each product pitched to them is in their products array.
- weekly_volume should be a number (cases per week) if mentioned, else "".
- If a field isn't mentioned, use null or "" as appropriate.
- Return only the JSON object, nothing else.`;

  try {
    const message = await client.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    });

    const raw = message.content[0]?.text?.trim() || '{}';

    // Strip any accidental markdown fences
    const clean = raw.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(clean);
    } catch {
      return res.status(500).json({ error: 'AI returned unparseable JSON', raw });
    }

    res.json(parsed);
  } catch (err) {
    console.error('AI parse error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ai/parse-day-recap
 * Body:
 *   recap      string   — free-form day/week recap from the rep
 *   accounts   [{id, name}]
 *   contacts   [{id, name}]
 *   today      string   — YYYY-MM-DD
 *
 * Returns { activities: [ { type, subject, description, outcome, activity_date, account_id, contact_id, duration_minutes } ] }
 */
router.post('/parse-day-recap', async (req, res) => {
  const { recap, accounts = [], contacts = [], today } = req.body;

  if (!recap) return res.status(400).json({ error: 'recap is required' });

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ error: 'AI features require ANTHROPIC_API_KEY to be configured.' });
  }

  const todayStr = today || new Date().toISOString().slice(0, 10);

  const prompt = `You are helping a food-service sales rep log their daily or weekly activities into a CRM.

The rep has written the following recap:
"""
${recap}
"""

Known account names: ${accounts.slice(0, 60).map(a => `${a.name} (id:${a.id})`).join(', ') || 'none'}
Known contact names: ${contacts.slice(0, 60).map(c => `${c.name} (id:${c.id})`).join(', ') || 'none'}
Today's date: ${todayStr}

Extract individual activities from the recap and return ONLY valid JSON (no markdown fences):
{
  "activities": [
    {
      "type": "call" | "visit" | "email" | "demo" | "other",
      "subject": "short subject line",
      "description": "details about the activity",
      "outcome": "result or next step",
      "activity_date": "YYYY-MM-DD",
      "account_id": <numeric id or null>,
      "contact_id": <numeric id or null>,
      "duration_minutes": <number or null>
    }
  ]
}

Rules:
- Create one activity entry per distinct interaction or event mentioned.
- Match account and contact names to the known lists using fuzzy/partial matching; use the numeric id if matched, null otherwise.
- If a date is not specified, use today (${todayStr}). If relative ("yesterday", "Monday") compute from today.
- type: 'visit' for in-person meetings, 'call' for phone/video calls, 'email' for emails, 'demo' for product demos, 'other' for everything else.
- subject should be concise, e.g. "Visit with Acme Diner" or "Follow-up call with John Smith".
- description should capture key details: products discussed, people met, topics covered.
- outcome should state the result or next step if mentioned (e.g. "Sent proposal", "Will follow up next week"). Use "" if none.
- duration_minutes: extract if mentioned, otherwise null.
- Return only the JSON object, nothing else.`;

  try {
    const message = await client.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 2048,
      messages: [{ role: 'user', content: prompt }],
    });

    const raw = message.content[0]?.text?.trim() || '{}';
    const clean = raw.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(clean);
    } catch {
      return res.status(500).json({ error: 'AI returned unparseable JSON', raw });
    }

    res.json(parsed);
  } catch (err) {
    console.error('AI parse-day-recap error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ai/parse-sales-day-recap
 * Parses a free-form day recap into multiple structured sales log entries.
 * Body:
 *   recap         string  — stream-of-consciousness recap of the day
 *   accounts      [{id, name}]
 *   distributors  [{id, name}]
 *   manufacturers [{id, name}]
 *   products      [{name}]
 *   today         string  — YYYY-MM-DD
 *
 * Returns { logs: [ { type, operator_name, activity_date, distributor_id, manufacturer_id,
 *                     stage, notes, clients: [{client_name, products: [{product_name, result, weekly_volume}]}] } ] }
 */
router.post('/parse-sales-day-recap', async (req, res) => {
  const { recap, accounts = [], distributors = [], manufacturers = [], products = [], today } = req.body;

  if (!recap) return res.status(400).json({ error: 'recap is required' });
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ error: 'AI features require ANTHROPIC_API_KEY to be configured.' });
  }

  const todayStr = today || new Date().toISOString().slice(0, 10);

  const prompt = `You are helping a food-service sales rep log an entire day of calls into a CRM.

The rep has described their day:
"""
${recap}
"""

Reference data:
Known operator/account names: ${accounts.slice(0, 60).map(a => `${a.name} (id:${a.id})`).join(', ') || 'none'}
Known distributors: ${distributors.map(d => `${d.name} (id:${d.id})`).join(', ') || 'none'}
Known manufacturers: ${manufacturers.map(m => `${m.name} (id:${m.id})`).join(', ') || 'none'}
Known products: ${products.slice(0, 60).map(p => p.name).join(', ') || 'none'}
Today's date: ${todayStr}

Extract each individual sales call or event and return ONLY valid JSON (no markdown fences):
{
  "logs": [
    {
      "type": "operator_call" | "distributor_call" | "trade_show",
      "operator_name": "name of the operator, restaurant, hotel, school, or distributor visited",
      "activity_date": "YYYY-MM-DD",
      "distributor_id": <numeric id from known distributors or null>,
      "manufacturer_id": <numeric id from known manufacturers or null — only for trade shows>,
      "stage": "planning" | "in_process" | "complete",
      "notes": "summary of the visit — what was discussed, outcomes, next steps",
      "clients": [
        {
          "client_name": "manufacturer or brand name being represented",
          "products": [
            {
              "product_name": "product name",
              "result": "pending" | "sale" | "no_sale",
              "weekly_volume": <number of cases per week or "">
            }
          ]
        }
      ]
    }
  ]
}

Rules:
- Create one log entry per distinct location/operator/distributor visited or event attended.
- type: use "operator_call" for restaurants, hotels, schools, and other food operators; "distributor_call" for distributor reps/buyers; "trade_show" for events/shows.
- For operator_call and distributor_call, populate clients[] with any manufacturers/brands and products discussed. If no specific products mentioned, clients can be an empty array.
- stage: since this is an end-of-day recap, default to "complete" unless the rep says they are planning to visit or it's in progress.
- If a date is not specified for a particular call, use today (${todayStr}). If relative ("this morning", "yesterday") compute from today.
- Match names to known lists using fuzzy/partial matching; use exact names and numeric ids from the lists when possible.
- notes should capture the key details: who was met, what was discussed, any outcomes or follow-ups.
- Return only the JSON object, nothing else.`;

  try {
    const message = await client.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 3000,
      messages: [{ role: 'user', content: prompt }],
    });

    const raw = message.content[0]?.text?.trim() || '{}';
    const clean = raw.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(clean);
    } catch {
      return res.status(500).json({ error: 'AI returned unparseable JSON', raw });
    }

    res.json(parsed);
  } catch (err) {
    console.error('AI parse-sales-day-recap error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/draft-initiative-email', async (req, res) => {
  const { rep_name, operator_name, contact_name, manufacturer_name, clients = [] } = req.body;
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ error: 'AI features require ANTHROPIC_API_KEY to be configured.' });
  }

  const allProducts = clients
    .flatMap(c => c.opp_products || [])
    .map(p => p.product_name)
    .filter(Boolean);
  const uniqueProducts = [...new Set(allProducts)];

  const clientNames = clients.map(c => c.client_name || c.account_name).filter(Boolean);

  const productList = uniqueProducts.length > 0
    ? uniqueProducts.map(p => `- ${p}`).join('\n')
    : '(no specific products listed)';

  const clientContext = clientNames.length > 0
    ? `The accounts this initiative covers: ${clientNames.join(', ')}.`
    : '';

  const prompt = `You are a food service sales rep named ${rep_name || 'the rep'} writing a short, natural email to ${contact_name || 'a buyer'} at ${operator_name || 'an account'} about products from ${manufacturer_name || 'a manufacturer'}.

${clientContext}

Products to highlight:
${productList}

Write a brief, conversational email asking to schedule a 20–30 minute meeting. Sound like a real person — warm, direct, not overly formal or salesy. Avoid filler phrases like "I hope this email finds you well" or "I'm reaching out to..." Start with a casual greeting using their first name. Keep it under 150 words.

Return a JSON object with exactly two fields:
- "subject": a short, natural subject line (no "Meeting Request –" prefix, just something simple and human)
- "body": the full email body text (plain text, no HTML)

Return only valid JSON, no markdown fences.`;

  try {
    const message = await client.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 600,
      messages: [{ role: 'user', content: prompt }],
    });

    const raw = message.content[0].text.trim();
    const clean = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    let parsed;
    try {
      parsed = JSON.parse(clean);
    } catch {
      return res.status(500).json({ error: 'AI returned unparseable JSON', raw });
    }
    res.json(parsed);
  } catch (err) {
    console.error('AI draft-initiative-email error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/draft-opportunity-email', async (req, res) => {
  const { rep_name, account_name, contact_name, contact_email, products = [] } = req.body;
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ error: 'AI features require ANTHROPIC_API_KEY to be configured.' });
  }

  // Summarise the stage mix so Claude can tailor the message
  const stages = products.map(p => p.stage || 'planning');
  const hasWon        = stages.some(s => s === 'won');
  const hasInProcess  = stages.some(s => s === 'in_process');
  const allPlanning   = stages.every(s => s === 'planning');
  const allLost       = stages.length > 0 && stages.every(s => s === 'lost');

  const stageContext = allPlanning
    ? 'These products have been identified as a good fit but not yet presented. The goal is to schedule a tasting, presentation, or menu walk.'
    : hasWon
    ? 'Some products have been approved. The goal is to confirm placement details, discuss volume, and offer help with menu integration.'
    : hasInProcess
    ? 'These products are currently being evaluated. The goal is to follow up on the evaluation, answer any questions, and move toward a placement decision.'
    : allLost
    ? 'A previous presentation did not close. The goal is a warm follow-up — checking in, addressing concerns, and keeping the door open for a future conversation.'
    : 'Products are at various stages of the sales process. The goal is to advance each toward placement.';

  const productLines = products.length > 0
    ? products.map(p => `- ${p.product_name}${p.manufacturer_name ? ` (${p.manufacturer_name})` : ''}${p.quantity ? ` — ${p.quantity} cs wkly target` : ''} · ${p.stage || 'planning'}`).join('\n')
    : '(no specific SKUs listed)';

  const prompt = `You are a food service sales rep named ${rep_name || 'the rep'} writing a follow-up email to ${contact_name || 'the buyer'} at ${account_name || 'the account'}.

Products in discussion:
${productLines}

Context: ${stageContext}

Write a short, natural follow-up email that moves this deal forward. Sound like a real person — warm, direct, specific to the products. Under 200 words. No filler openers. Address them by first name.

Return a JSON object with exactly two fields:
- "subject": a concise, natural subject line
- "body": the full email body (plain text, no HTML)

Return only valid JSON, no markdown fences.`;

  try {
    const message = await client.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 700,
      messages: [{ role: 'user', content: prompt }],
    });
    const raw = message.content[0].text.trim();
    const clean = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    let parsed;
    try { parsed = JSON.parse(clean); }
    catch { return res.status(500).json({ error: 'AI returned unparseable JSON', raw }); }
    res.json(parsed);
  } catch (err) {
    console.error('AI draft-opportunity-email error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/draft-distributor-email', async (req, res) => {
  const { rep_name, distributor_name, contact_name, contact_title, manufacturer_name, products = [] } = req.body;
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ error: 'AI features require ANTHROPIC_API_KEY to be configured.' });
  }

  const productList = products.length > 0
    ? products.map(p => `- ${p.product_name}${p.target_volume ? ` (target: ${p.target_volume} cases)` : ''}`).join('\n')
    : '(no specific products listed)';

  const contactDesc = contact_name
    ? `${contact_name}${contact_title ? `, ${contact_title}` : ''}`
    : 'the category manager';

  const prompt = `You are a food service sales rep named ${rep_name || 'the rep'} writing a short, natural email to ${contactDesc} at ${distributor_name || 'a distributor'} about products from ${manufacturer_name || 'a manufacturer'}.

Products you want to present/get on their line card:
${productList}

Write a brief, conversational email asking to schedule a product presentation or line review meeting. Sound like a real person — warm, direct, not overly formal or salesy. The tone should be that of a sales rep who knows the distributor world (DSRs, line reviews, rack slots, etc.). Keep it under 150 words.

Return a JSON object with exactly two fields:
- "subject": a short, natural subject line (simple and human, no templates)
- "body": the full email body text (plain text, no HTML)

Return only valid JSON, no markdown fences.`;

  try {
    const message = await client.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 600,
      messages: [{ role: 'user', content: prompt }],
    });

    const raw = message.content[0].text.trim();
    const clean = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    let parsed;
    try {
      parsed = JSON.parse(clean);
    } catch {
      return res.status(500).json({ error: 'AI returned unparseable JSON', raw });
    }
    res.json(parsed);
  } catch (err) {
    console.error('AI draft-distributor-email error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── Draft Text Message (iMessage / SMS) ──────────────────────────────────────
const TEXT_TEMPLATES = {
  followup: ({ contactFirst, manufacturer }) =>
    `Hi ${contactFirst}, just following up on our ${manufacturer} conversation. Do you have a few minutes to connect this week?`,
  appointment: ({ contactFirst, manufacturer }) =>
    `Hi ${contactFirst}, confirming our appointment to review ${manufacturer} products. Looking forward to it!`,
  sample: ({ contactFirst, manufacturer }) =>
    `Hi ${contactFirst}, wanted to check in — did you get a chance to try those ${manufacturer} samples? Would love to hear your thoughts.`,
  checkin: ({ contactFirst }) =>
    `Hi ${contactFirst}, just checking in — anything you need from us this week? Happy to swing by.`,
};

router.post('/draft-text', async (req, res) => {
  const { rep_name, contact_name, operator_name, manufacturer_name, products = [], template, clients = [] } = req.body;
  const contactFirst = (contact_name || '').split(' ')[0] || 'there';

  // If a template is requested and no API key, use the template
  if (template && TEXT_TEMPLATES[template]) {
    const message = TEXT_TEMPLATES[template]({ contactFirst, manufacturer: manufacturer_name || 'our', rep: rep_name });
    return res.json({ message, template: true });
  }

  // AI-generated text
  if (!process.env.ANTHROPIC_API_KEY) {
    // Fallback to a smart template if no API key
    const message = TEXT_TEMPLATES.followup({ contactFirst, manufacturer: manufacturer_name || 'our' });
    return res.json({ message, template: true });
  }

  const allProducts = [
    ...products.map(p => p.product_name || p.name).filter(Boolean),
    ...clients.flatMap(c => (c.opp_products || []).map(p => p.product_name)).filter(Boolean),
  ];
  const uniqueProducts = [...new Set(allProducts)].slice(0, 5);
  const productContext = uniqueProducts.length > 0
    ? `Products being discussed: ${uniqueProducts.join(', ')}.`
    : '';

  const prompt = `You are a food service sales rep named ${rep_name || 'a rep'} writing a TEXT MESSAGE (iMessage/SMS) to ${contact_name || 'a contact'} at ${operator_name || 'an account'} about ${manufacturer_name || 'products'}.

${productContext}

Write a very short, casual text message (2-3 sentences max, under 160 characters if possible). Sound like a real person texting — friendly, brief, no formal salutations. Use their first name. The goal is to schedule a quick meeting or follow up on products.

Return a JSON object with exactly one field:
- "message": the text message content

Return only valid JSON, no markdown fences.`;

  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 200,
      messages: [{ role: 'user', content: prompt }],
    });

    const raw = message.content[0].text.trim();
    const clean = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    try {
      const parsed = JSON.parse(clean);
      res.json(parsed);
    } catch {
      res.json({ message: raw.replace(/[{}"\n]/g, '').trim() });
    }
  } catch (err) {
    console.error('AI draft-text error:', err.message);
    // Fallback to template on error
    const message = TEXT_TEMPLATES.followup({ contactFirst, manufacturer: manufacturer_name || 'our' });
    res.json({ message, template: true });
  }
});

module.exports = router;
