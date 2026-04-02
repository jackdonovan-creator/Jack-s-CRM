const express = require('express');
const router = express.Router();
const Anthropic = require('@anthropic-ai/sdk');
const metabase = require('../lib/metabase');

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// ── Middleware: check Metabase is configured ──────────────────
function requireMetabase(req, res, next) {
  if (!metabase.isConfigured()) {
    return res.status(503).json({ error: 'Metabase is not configured. Set METABASE_URL and METABASE_API_KEY.' });
  }
  next();
}

// ── GET /api/lead-targeting/config ────────────────────────────
// Returns connection status and available schema info
router.get('/config', async (req, res) => {
  try {
    const configured = metabase.isConfigured();
    if (!configured) return res.json({ configured: false });

    // Fetch schema metadata so the frontend knows what filters are available
    let tables = [];
    try {
      tables = await metabase.getDatabaseMetadata();
    } catch (e) {
      console.error('Metabase metadata fetch failed:', e.message);
    }

    res.json({ configured: true, tables });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── GET /api/lead-targeting/cards ─────────────────────────────
// List saved Metabase questions that reps can use
router.get('/cards', requireMetabase, async (req, res) => {
  try {
    const cards = await metabase.listCards();
    res.json(cards);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/lead-targeting/query ────────────────────────────
// Run a saved card or native query with filters
// body: { cardId?: number, query?: string, parameters?: {} }
router.post('/query', requireMetabase, async (req, res) => {
  try {
    const { cardId, query, parameters = {} } = req.body;

    let result;
    if (cardId) {
      result = await metabase.runCard(cardId, parameters);
    } else if (query) {
      result = await metabase.runNativeQuery(query);
    } else {
      return res.status(400).json({ error: 'Provide cardId or query' });
    }

    // Convert rows to objects for easier frontend consumption
    const records = result.rows.map(row =>
      Object.fromEntries(result.columns.map((col, i) => [col, row[i]]))
    );

    res.json({ columns: result.columns, records, row_count: result.row_count });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/lead-targeting/search ───────────────────────────
// Structured search with predefined filters
// body: { segment, state, city, zip, cuisine, min_revenue, max_revenue,
//         menu_keywords, purchasing_manufacturer, limit }
router.post('/search', requireMetabase, async (req, res) => {
  try {
    const {
      segment, state, city, zip, cuisine,
      min_revenue, max_revenue,
      menu_keywords, purchasing_manufacturer,
      sort_by = 'revenue', sort_dir = 'DESC',
      limit = 50, offset = 0,
    } = req.body;

    // Build a dynamic native query based on filters
    // This template should be customized to match your actual Metabase schema
    const conditions = [];
    if (segment) conditions.push(`segment = '${sanitize(segment)}'`);
    if (state) conditions.push(`state = '${sanitize(state)}'`);
    if (city) conditions.push(`LOWER(city) = LOWER('${sanitize(city)}')`);
    if (zip) conditions.push(`zip = '${sanitize(zip)}'`);
    if (cuisine) conditions.push(`LOWER(cuisine_type) LIKE LOWER('%${sanitize(cuisine)}%')`);
    if (min_revenue) conditions.push(`annual_revenue >= ${Number(min_revenue)}`);
    if (max_revenue) conditions.push(`annual_revenue <= ${Number(max_revenue)}`);
    if (menu_keywords) conditions.push(`LOWER(menu_items) LIKE LOWER('%${sanitize(menu_keywords)}%')`);
    if (purchasing_manufacturer) conditions.push(`LOWER(purchasing_data) LIKE LOWER('%${sanitize(purchasing_manufacturer)}%')`);

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderBy = sort_by ? `ORDER BY ${sanitize(sort_by)} ${sort_dir === 'ASC' ? 'ASC' : 'DESC'}` : '';

    // NOTE: Update this query to match your actual table/column names in BigQuery
    const query = `
      SELECT *
      FROM operators
      ${where}
      ${orderBy}
      LIMIT ${Number(limit)}
      OFFSET ${Number(offset)}
    `;

    const result = await metabase.runNativeQuery(query);
    const records = result.rows.map(row =>
      Object.fromEntries(result.columns.map((col, i) => [col, row[i]]))
    );

    res.json({ columns: result.columns, records, row_count: result.row_count });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/lead-targeting/agent ────────────────────────────
// AI agent: natural language → Metabase query → scored leads
router.post('/agent', requireMetabase, async (req, res) => {
  try {
    const { message, history = [] } = req.body;
    if (!message) return res.status(400).json({ error: 'message is required' });

    if (!process.env.ANTHROPIC_API_KEY) {
      return res.status(503).json({ error: 'AI features require ANTHROPIC_API_KEY.' });
    }

    // Fetch schema for context
    let schemaContext = '';
    try {
      const tables = await metabase.getDatabaseMetadata();
      schemaContext = tables.map(t =>
        `Table: ${t.schema ? t.schema + '.' : ''}${t.name}\n  Columns: ${t.columns.map(c => `${c.name} (${c.type})`).join(', ')}`
      ).join('\n\n');
    } catch (e) {
      schemaContext = '(Schema unavailable — query may need to be adjusted)';
    }

    // Also fetch available saved questions
    let cardsContext = '';
    try {
      const cards = await metabase.listCards();
      if (cards.length > 0) {
        cardsContext = '\n\nAvailable saved questions in Metabase:\n' +
          cards.slice(0, 30).map(c => `  - ID ${c.id}: ${c.name}${c.description ? ` — ${c.description}` : ''}`).join('\n');
      }
    } catch (e) { /* ignore */ }

    const systemPrompt = `You are a lead targeting assistant for a foodservice sales agency. You help sales reps find high-potential restaurant, school, healthcare, and other foodservice operator leads.

You have access to a Metabase data warehouse with ~1.2 million operator accounts across the US, including:
- Operator information (name, address, segment/type, cuisine, revenue, employee count)
- Menu data for many operators
- Real purchasing data for some clients

DATABASE SCHEMA:
${schemaContext}
${cardsContext}

You can run queries by responding with a JSON tool call. You have two tools:

1. run_query: Run a native SQL query against the data warehouse
   Parameters: { "query": "SELECT ..." }

2. run_card: Run a saved Metabase question by ID
   Parameters: { "cardId": 123, "parameters": {} }

IMPORTANT GUIDELINES:
- When the user asks for leads, build a SQL query to find matching operators
- Always LIMIT results (default 50, max 200) to keep responses manageable
- Score and rank leads when possible (e.g., by revenue, by menu match, by purchasing patterns)
- Explain your targeting rationale
- If the query returns results, summarize the top leads and explain why they're good targets
- If you're unsure about table/column names, check the schema above
- For BigQuery SQL syntax: use backticks for table names if needed
- Be conversational but data-driven`;

    const messages = [
      ...history.map(h => ({ role: h.role, content: h.content })),
      { role: 'user', content: message },
    ];

    // First Claude call: decide what to query
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system: systemPrompt,
      messages,
      tools: [
        {
          name: 'run_query',
          description: 'Run a native SQL query against the Metabase data warehouse to find operator leads.',
          input_schema: {
            type: 'object',
            properties: {
              query: { type: 'string', description: 'The SQL query to execute' },
            },
            required: ['query'],
          },
        },
        {
          name: 'run_card',
          description: 'Run a saved Metabase question (card) by its ID.',
          input_schema: {
            type: 'object',
            properties: {
              cardId: { type: 'number', description: 'The Metabase card/question ID' },
              parameters: { type: 'object', description: 'Parameter values for the saved question' },
            },
            required: ['cardId'],
          },
        },
      ],
    });

    // Process tool calls if any
    let toolResults = [];
    let queryData = null;
    const textParts = [];

    for (const block of response.content) {
      if (block.type === 'text') {
        textParts.push(block.text);
      } else if (block.type === 'tool_use') {
        try {
          let result;
          if (block.name === 'run_query') {
            result = await metabase.runNativeQuery(block.input.query);
          } else if (block.name === 'run_card') {
            result = await metabase.runCard(block.input.cardId, block.input.parameters || {});
          }

          const records = result.rows.slice(0, 200).map(row =>
            Object.fromEntries(result.columns.map((col, i) => [col, row[i]]))
          );
          queryData = { columns: result.columns, records, row_count: result.row_count };

          toolResults.push({
            type: 'tool_result',
            tool_use_id: block.id,
            content: JSON.stringify({ row_count: result.row_count, columns: result.columns, sample_rows: result.rows.slice(0, 10) }),
          });
        } catch (e) {
          toolResults.push({
            type: 'tool_result',
            tool_use_id: block.id,
            content: JSON.stringify({ error: e.message }),
            is_error: true,
          });
        }
      }
    }

    // If there were tool calls, get Claude's summary of the results
    let summary = textParts.join('\n');
    if (toolResults.length > 0) {
      const followUp = await anthropic.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 4096,
        system: systemPrompt,
        messages: [
          ...messages,
          { role: 'assistant', content: response.content },
          { role: 'user', content: toolResults },
        ],
      });
      summary = followUp.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
    }

    res.json({
      message: summary,
      data: queryData,
      stop_reason: response.stop_reason,
    });
  } catch (e) {
    console.error('Lead targeting agent error:', e);
    res.status(500).json({ error: e.message });
  }
});

// Simple sanitization to prevent SQL injection in dynamic queries
function sanitize(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/'/g, "''").replace(/;/g, '').replace(/--/g, '');
}

module.exports = router;
