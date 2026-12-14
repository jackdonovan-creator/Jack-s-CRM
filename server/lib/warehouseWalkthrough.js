// Monday warehouse walkthrough: the warehouse manager films the sample freezer,
// fridge and shelves; the browser pulls still frames from the video and posts
// them here. Claude looks at the frames, estimates how many of each baseline
// item it can see, and the office manager turns the gaps into sample orders.

const { getAnthropic } = require('./anthropicClient');
const { normalizeWalkthrough } = require('./samples');

const MODEL = 'claude-opus-5-5';
const MAX_FRAMES = 40;

const RESULT_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          item_id: { type: 'integer' },
          estimated_count: { type: 'integer' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          note: { type: 'string' },
        },
        required: ['item_id', 'estimated_count', 'confidence', 'note'],
        additionalProperties: false,
      },
    },
    unlisted: {
      type: 'array',
      items: {
        type: 'object',
        properties: { description: { type: 'string' } },
        required: ['description'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'items', 'unlisted'],
  additionalProperties: false,
};

function buildPrompt(items, frameCount) {
  const list = items.map(i =>
    `- item_id ${i.id}: ${i.name}${i.sku ? ` (SKU ${i.sku})` : ''}, ${i.manufacturer_name || 'unknown manufacturer'}, kept in the ${i.location}, baseline ${i.par_qty} ${i.unit}${i.par_qty === 1 ? '' : 's'}`,
  ).join('\n');
  return `These ${frameCount} images are still frames, in order, from a video walkthrough of a foodservice sales agency's sample storage: a freezer, a fridge and warehouse shelves. The agency keeps manufacturer product samples on hand to show to restaurants.

Here is the baseline: products that should always be in house, with how many of each should be there.

${list}

For every item_id on the list, estimate how many units (cases, boxes, bags) you can see across the whole video. Count each physical unit once even if it shows up in several frames. Use 0 when you can't find the item. Read labels and case markings to tell products apart; similar-looking cases from the same manufacturer are a common mix-up, so say so in the note when you're unsure. Set confidence to "low" when the view is blocked, blurry or the label can't be read.

In "unlisted", describe briefly any sample products you can see that aren't on the list. In "summary", write two or three plain sentences for the office manager: what looks short, and anything that made counting hard (for example a closed freezer door or a dark corner).`;
}

/**
 * Ask Claude to count baseline items in the frames.
 * frames: [{ media_type: 'image/jpeg', data: <base64> }]. client is injectable for tests.
 */
async function analyzeFrames({ client, frames, items }) {
  const content = [];
  frames.slice(0, MAX_FRAMES).forEach((f, i) => {
    content.push({ type: 'text', text: `Frame ${i + 1}` });
    content.push({ type: 'image', source: { type: 'base64', media_type: f.media_type, data: f.data } });
  });
  content.push({ type: 'text', text: buildPrompt(items, Math.min(frames.length, MAX_FRAMES)) });

  const message = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'high', format: { type: 'json_schema', schema: RESULT_SCHEMA } },
    // If the model declines, the API retries on a fallback model in the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{ role: 'user', content }],
  });
  if (message.stop_reason === 'refusal') {
    throw new Error('Claude declined to review this video. Try recording it again.');
  }
  if (message.stop_reason === 'max_tokens') {
    throw new Error('Claude ran out of room before finishing. Try a shorter video.');
  }
  const text = (message.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  return normalizeWalkthrough(JSON.parse(text), items);
}

// Used when ANTHROPIC_API_KEY isn't set, so the flow can still be tried:
// echoes the registry counts and says plainly that Claude didn't look.
function demoResult(items) {
  const parsed = {
    summary: '', // the page explains demo results itself
    items: items.map(i => ({ item_id: i.id, estimated_count: i.qty_on_hand, confidence: 'low', note: 'Copied from the registry.' })),
    unlisted: [],
  };
  return normalizeWalkthrough(parsed, items);
}

/** Runs the analysis for a stored walkthrough row and saves the result. */
async function runWalkthrough(db, walkthroughId, frames) {
  const items = db.prepare(`
    SELECT si.*, m.name AS manufacturer_name FROM sample_items si
    LEFT JOIN manufacturers m ON m.id = si.manufacturer_id
    WHERE si.active = 1 AND si.par_qty > 0
    ORDER BY si.location, si.name
  `).all();
  try {
    const client = getAnthropic();
    const result = client ? await analyzeFrames({ client, frames, items }) : demoResult(items);
    db.prepare(`UPDATE sample_walkthroughs SET status = 'ready', demo = ?, result_json = ?, completed_at = datetime('now') WHERE id = ?`)
      .run(client ? 0 : 1, JSON.stringify(result), walkthroughId);
  } catch (err) {
    console.error('Walkthrough analysis failed:', err.message);
    db.prepare(`UPDATE sample_walkthroughs SET status = 'failed', error = ?, completed_at = datetime('now') WHERE id = ?`)
      .run(err.message, walkthroughId);
  }
}

module.exports = { analyzeFrames, runWalkthrough, buildPrompt, demoResult, RESULT_SCHEMA, MAX_FRAMES };
