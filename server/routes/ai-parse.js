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

module.exports = router;
