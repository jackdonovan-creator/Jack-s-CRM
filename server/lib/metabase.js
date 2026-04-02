/**
 * Metabase API client
 *
 * Connects to a Metabase instance via API key to run saved questions
 * and native queries against the underlying data warehouse.
 *
 * Required env vars:
 *   METABASE_URL        – e.g. https://metabase.yourcompany.com
 *   METABASE_API_KEY    – API key (Admin > Settings > Authentication > API Keys)
 *   METABASE_DATABASE_ID – The numeric ID of the database in Metabase (default: 1)
 */

const METABASE_URL = () => (process.env.METABASE_URL || '').replace(/\/$/, '');
const METABASE_API_KEY = () => process.env.METABASE_API_KEY || '';
const METABASE_DATABASE_ID = () => Number(process.env.METABASE_DATABASE_ID) || 1;

function headers() {
  return {
    'Content-Type': 'application/json',
    'x-api-key': METABASE_API_KEY(),
  };
}

function isConfigured() {
  return !!(METABASE_URL() && METABASE_API_KEY());
}

/**
 * Run a saved Metabase question (card) by ID, optionally with parameter values.
 * @param {number} cardId
 * @param {object} parameters – { param_slug: value }
 * @returns {Promise<{columns: string[], rows: any[][]}>}
 */
async function runCard(cardId, parameters = {}) {
  const url = `${METABASE_URL()}/api/card/${cardId}/query`;
  const body = { parameters: Object.entries(parameters).map(([id, value]) => ({ id, value })) };

  const res = await fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify(body) });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Metabase card ${cardId} query failed (${res.status}): ${err}`);
  }
  const data = await res.json();
  return formatResult(data);
}

/**
 * Run a native SQL/BigQuery query against the Metabase database.
 * @param {string} query – Native query string
 * @param {object} templateTags – Template tag values for parameterized queries
 * @returns {Promise<{columns: string[], rows: any[][]}>}
 */
async function runNativeQuery(query, templateTags = {}) {
  const url = `${METABASE_URL()}/api/dataset`;
  const body = {
    database: METABASE_DATABASE_ID(),
    type: 'native',
    native: { query, 'template-tags': templateTags },
  };

  const res = await fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify(body) });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Metabase native query failed (${res.status}): ${err}`);
  }
  const data = await res.json();
  return formatResult(data);
}

/**
 * List available saved questions (cards).
 * @returns {Promise<Array<{id: number, name: string, description: string}>>}
 */
async function listCards() {
  const res = await fetch(`${METABASE_URL()}/api/card`, { headers: headers() });
  if (!res.ok) throw new Error(`Failed to list Metabase cards: ${res.status}`);
  const cards = await res.json();
  return cards.map(c => ({ id: c.id, name: c.name, description: c.description, collection: c.collection?.name }));
}

/**
 * Get database schema info (tables and columns) for building queries.
 * @returns {Promise<Array<{schema: string, name: string}>>}
 */
async function getDatabaseMetadata() {
  const res = await fetch(`${METABASE_URL()}/api/database/${METABASE_DATABASE_ID()}/metadata?include_hidden=false`, { headers: headers() });
  if (!res.ok) throw new Error(`Failed to get database metadata: ${res.status}`);
  const data = await res.json();
  return (data.tables || []).map(t => ({
    schema: t.schema,
    name: t.name,
    columns: (t.fields || []).map(f => ({ name: f.name, type: f.database_type, description: f.description })),
  }));
}

function formatResult(data) {
  const cols = (data.data?.cols || []).map(c => c.name);
  const rows = data.data?.rows || [];
  return { columns: cols, rows, row_count: data.data?.row_count || rows.length };
}

module.exports = { isConfigured, runCard, runNativeQuery, listCards, getDatabaseMetadata, METABASE_URL, METABASE_DATABASE_ID };
