/**
 * Recap My Day parser.
 *
 * Turns free-form text (typed, dictated in the car, forwarded by email, or texted)
 * into structured sales-log drafts that the rep reviews before anything is saved.
 */

const MODEL = 'claude-opus-5-5';

const LOG_TYPES = ['operator_call', 'distributor_call', 'trade_show'];
const STAGES = ['planning', 'in_process', 'complete'];
const RESULTS = ['pending', 'sale', 'no_sale'];

const SOURCE_HINT = {
  app: 'The rep typed or dictated this recap in the app.',
  voice: 'The rep dictated this recap by voice (expect speech-to-text errors and run-on sentences).',
  email: 'The rep emailed or forwarded this to the CRM. It may be a recap they wrote, or a forwarded email thread with a buyer, chef or distributor. Ignore signatures, disclaimers and quoted boilerplate. A forwarded thread usually counts as one interaction with that account.',
  sms: 'The rep texted this to the CRM, so it may be terse and use abbreviations (cs = cases, wk = week, DSR = distributor sales rep).',
};

function loadReferenceData(db) {
  return {
    accounts: db.prepare("SELECT id, name FROM accounts WHERE status IS NULL OR status != 'inactive' ORDER BY name").all(),
    distributors: db.prepare('SELECT id, name FROM distributors ORDER BY name').all(),
    manufacturers: db.prepare('SELECT id, name FROM manufacturers ORDER BY name').all(),
    products: db.prepare('SELECT name FROM products WHERE active = 1 ORDER BY name').all(),
  };
}

function buildPrompt({ text, source = 'app', refs, today }) {
  const { accounts = [], distributors = [], manufacturers = [], products = [] } = refs || {};
  return `You are helping a food-service sales rep log their calls into a CRM with as little typing as possible.

${SOURCE_HINT[source] || SOURCE_HINT.app}

What the rep sent:
"""
${text}
"""

Reference data:
Known operator/account names: ${accounts.slice(0, 300).map(a => `${a.name} (id:${a.id})`).join(', ') || 'none'}
Known distributors: ${distributors.map(d => `${d.name} (id:${d.id})`).join(', ') || 'none'}
Known manufacturers: ${manufacturers.map(m => `${m.name} (id:${m.id})`).join(', ') || 'none'}
Known products: ${products.slice(0, 300).map(p => p.name).join(', ') || 'none'}
Today's date: ${today}

Extract each individual sales call or event and return ONLY valid JSON (no markdown fences):
{
  "logs": [
    {
      "type": "operator_call" | "distributor_call" | "trade_show",
      "operator_name": "name of the operator, restaurant, hotel, school, or distributor visited",
      "activity_date": "YYYY-MM-DD",
      "distributor_id": <numeric id from known distributors or null>,
      "manufacturer_id": <numeric id from known manufacturers or null; only for trade shows>,
      "stage": "planning" | "in_process" | "complete",
      "notes": "summary of the visit: what was discussed, outcomes, next steps",
      "follow_up": "the next step the rep committed to, with a date if one was given, or \\"\\"",
      "clients": [
        {
          "client_name": "manufacturer or brand name being represented",
          "products": [
            { "product_name": "product name", "result": "pending" | "sale" | "no_sale", "weekly_volume": <cases per week or ""> }
          ]
        }
      ]
    }
  ]
}

Rules:
- One log entry per distinct operator, distributor or event. If nothing in the text is a sales interaction, return {"logs": []}.
- type: "operator_call" for restaurants, hotels, schools, hospitals and other operators; "distributor_call" for distributor reps, buyers or category managers; "trade_show" for shows and events.
- Put the manufacturers/brands and products discussed in clients[]. If no products were named, clients can be empty.
- stage: default to "complete" for things that already happened; "planning" for visits the rep says are coming up.
- Dates: use today (${today}) unless another day is given. Work out relative dates ("this morning", "yesterday", "Tuesday") from today.
- Match names to the reference lists with fuzzy matching and use the exact listed names and numeric ids when they match.
- weekly_volume is cases per week. Convert other rates (e.g. 100 cases a month is about 23 a week).
- Return only the JSON object.`;
}

function extractJson(raw) {
  const clean = (raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(clean);
  } catch {
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(clean.slice(start, end + 1));
    throw new Error('AI returned unparseable JSON');
  }
}

/** Make the model output safe to show and save: valid enums, ids that exist, numbers as numbers. */
function normalizeLogs(parsed, refs, today) {
  const distIds = new Set((refs?.distributors || []).map(d => Number(d.id)));
  const mfrIds = new Set((refs?.manufacturers || []).map(m => Number(m.id)));
  const logs = Array.isArray(parsed?.logs) ? parsed.logs : [];

  return logs
    .filter(l => l && typeof l === 'object')
    .map(l => {
      const distributorId = Number(l.distributor_id);
      const manufacturerId = Number(l.manufacturer_id);
      const vol = (v) => {
        if (v === '' || v == null) return '';
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 ? n : '';
      };
      return {
        type: LOG_TYPES.includes(l.type) ? l.type : 'operator_call',
        operator_name: String(l.operator_name || '').trim(),
        activity_date: /^\d{4}-\d{2}-\d{2}$/.test(l.activity_date || '') ? l.activity_date : today,
        distributor_id: distIds.has(distributorId) ? distributorId : null,
        manufacturer_id: mfrIds.has(manufacturerId) ? manufacturerId : null,
        stage: STAGES.includes(l.stage) ? l.stage : 'complete',
        notes: String(l.notes || '').trim(),
        follow_up: String(l.follow_up || '').trim(),
        clients: (Array.isArray(l.clients) ? l.clients : [])
          .filter(c => c && String(c.client_name || '').trim())
          .map(c => ({
            client_name: String(c.client_name).trim(),
            products: (Array.isArray(c.products) ? c.products : [])
              .filter(p => p && String(p.product_name || '').trim())
              .map(p => ({
                product_name: String(p.product_name).trim(),
                result: RESULTS.includes(p.result) ? p.result : 'pending',
                weekly_volume: vol(p.weekly_volume),
              })),
          })),
      };
    });
}

/**
 * Parse a recap with Claude. `client` is an Anthropic SDK client (injectable for tests).
 * Returns { logs }.
 */
async function parseRecap({ client, text, source, refs, today }) {
  const day = today || new Date().toISOString().slice(0, 10);
  const message = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{ role: 'user', content: buildPrompt({ text, source, refs, today: day }) }],
  });

  if (message.stop_reason === 'refusal') {
    throw new Error('The AI declined to read this recap. Try rewording it or log the calls by hand.');
  }
  const textBlock = (message.content || []).find(b => b.type === 'text');
  const parsed = extractJson(textBlock?.text || '{}');
  return { logs: normalizeLogs(parsed, refs, day) };
}

module.exports = { parseRecap, buildPrompt, normalizeLogs, extractJson, loadReferenceData, MODEL };
