const test = require('node:test');
const assert = require('node:assert');
const { shortfalls, orderEmail, normalizeWalkthrough, locationForCategory, consolidate, consolidatedEmail } = require('../lib/samples');
const { analyzeFrames } = require('../lib/warehouseWalkthrough');

const items = [
  { id: 1, name: 'Ketchup', qty_on_hand: 4, par_qty: 4, location: 'warehouse', unit: 'case', manufacturer_id: 1 },
  { id: 2, name: 'Salmon', qty_on_hand: 1, par_qty: 3, location: 'freezer', unit: 'case', manufacturer_id: 2 },
  { id: 3, name: 'Butter', qty_on_hand: 0, par_qty: 2, location: 'fridge', unit: 'case', manufacturer_id: 3 },
  { id: 4, name: 'Pretzel buns', qty_on_hand: 0, par_qty: 0, location: 'freezer', unit: 'case', manufacturer_id: 4 },
];

test('shortfalls lists only baseline items below par, out of stock first, net of open orders', () => {
  const s = shortfalls(items, { 2: 1 });
  assert.deepStrictEqual(s.map(i => i.id), [3, 2]);
  assert.strictEqual(s[1].gap, 2);
  assert.strictEqual(s[1].on_order, 1);
  assert.strictEqual(s[1].reorder_qty, 1);
  assert.strictEqual(shortfalls(items, { 3: 5 })[0].reorder_qty, 0);
});

test('locationForCategory sends frozen and proteins to the freezer, dairy and produce to the fridge', () => {
  assert.strictEqual(locationForCategory('Seafood'), 'freezer');
  assert.strictEqual(locationForCategory('Frozen'), 'freezer');
  assert.strictEqual(locationForCategory('Dairy'), 'fridge');
  assert.strictEqual(locationForCategory('Condiments'), 'warehouse');
  assert.strictEqual(locationForCategory(undefined), 'warehouse');
});

test('orderEmail addresses the rep by first name and lists each line', () => {
  const { subject, body } = orderEmail({
    manufacturer: { name: 'Blue Harbor', contact_name: 'Derek Malone' },
    lines: [{ name: 'Salmon', sku: 'BH-1', qty: 2 }, { name: 'Cod', qty: 1, unit: 'box' }],
    accountName: 'The Golden Fork', neededBy: '2026-12-18', senderName: 'Maria Lopez', shipTo: '1 Main St',
  });
  assert.strictEqual(subject, 'Sample request: Blue Harbor for The Golden Fork');
  assert.match(body, /^Hi Derek,/);
  assert.match(body, /- 2 cases Salmon \(BH-1\)/);
  assert.match(body, /- 1 box Cod/);
  assert.match(body, /Friday, December 18/);
  assert.match(body, /ship to:\n1 Main St/);
  assert.match(body, /Maria Lopez$/);
});

test('normalizeWalkthrough drops unknown ids, fills unseen items as missing and grades against par', () => {
  const r = normalizeWalkthrough({
    summary: 'ok',
    items: [
      { item_id: 1, estimated_count: 5, confidence: 'high', note: '' },
      { item_id: 2, estimated_count: 1.6, confidence: 'weird', note: '' },
      { item_id: 99, estimated_count: 3 },
    ],
    unlisted: [{ description: 'Mystery box' }],
  }, items.filter(i => i.par_qty > 0));
  assert.deepStrictEqual(r.items.map(i => [i.item_id, i.estimated_count, i.status]), [[1, 5, 'ok'], [2, 2, 'low'], [3, 0, 'missing']]);
  assert.strictEqual(r.items[1].confidence, 'low');
  assert.deepStrictEqual(r.unlisted, ['Mystery box']);
});

test('analyzeFrames sends every frame as an image and parses the JSON answer', async () => {
  let sent;
  const client = { beta: { messages: { create: async (req) => {
    sent = req;
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ summary: 's', items: [{ item_id: 2, estimated_count: 3, confidence: 'high', note: '' }], unlisted: [] }) }] };
  } } } };
  const frames = [{ media_type: 'image/jpeg', data: 'AAA' }, { media_type: 'image/jpeg', data: 'BBB' }];
  const r = await analyzeFrames({ client, frames, items: items.filter(i => i.par_qty > 0) });
  assert.strictEqual(sent.messages[0].content.filter(b => b.type === 'image').length, 2);
  assert.strictEqual(sent.output_config.format.type, 'json_schema');
  assert.strictEqual(r.items.find(i => i.item_id === 2).status, 'ok');
  assert.strictEqual(r.items.find(i => i.item_id === 3).status, 'missing');
});

test('analyzeFrames reports a refusal instead of parsing it', async () => {
  const client = { beta: { messages: { create: async () => ({ stop_reason: 'refusal', content: [] }) } } };
  await assert.rejects(analyzeFrames({ client, frames: [], items }), /declined/);
});

test('consolidate adds the standing order to reps\' requests, net of what was already sent', () => {
  const regItems = [
    { id: 1, product_id: 11, name: 'Salmon', unit: 'case', qty_on_hand: 1, par_qty: 4, sent_qty: 1 }, // standing 2
    { id: 2, product_id: 12, name: 'Cod', unit: 'case', qty_on_hand: 3, par_qty: 3, sent_qty: 0 },    // stocked
    { id: 3, product_id: 13, name: 'Shrimp', unit: 'case', qty_on_hand: 0, par_qty: 2, sent_qty: 0 },  // standing 2
  ];
  const requests = [
    { order_id: 7, item_id: 1, name: 'Salmon', qty: 2, source: 'manual', requested_by_name: 'Mattie', account_name: 'Golden Fork' },
    { order_id: 8, item_id: 2, name: 'Cod', qty: 1, source: 'manual', requested_by_name: 'Carlos', account_name: 'Stadium Grill' },
    { order_id: 9, product_id: 14, name: 'Lobster', qty: 1, source: 'manual', requested_by_name: 'Carlos', account_name: 'Stadium Grill' },
    { order_id: 10, item_id: 3, name: 'Shrimp', qty: 3, source: 'walkthrough' }, // walkthrough reorder replaces, doesn't stack
  ];
  const lines = consolidate(regItems, requests);
  const by = Object.fromEntries(lines.map(l => [l.name, [l.standing_qty, l.requested_qty, l.total]]));
  assert.deepStrictEqual(by, { Salmon: [2, 2, 4], Cod: [0, 1, 1], Lobster: [0, 1, 1], Shrimp: [3, 0, 3] });
});

test('consolidatedEmail sends one list with the ship-to and names the accounts', () => {
  const { subject, body } = consolidatedEmail({
    manufacturer: { name: 'Blue Harbor', contact_name: 'Derek Malone' },
    lines: [{ name: 'Salmon', sku: 'BH-1', qty: 4, standing_qty: 2, accounts: ['Golden Fork'] }, { name: 'Cod', qty: 1, accounts: ['Stadium Grill', 'Golden Fork'] }],
    senderName: 'Demetra', shipTo: '4300 Di Paolo Center\nGlenview, IL 60025',
  });
  assert.strictEqual(subject, 'Sample order: Blue Harbor');
  assert.match(body, /- 4 cases Salmon \(BH-1\)\n- 1 case Cod/);
  assert.match(body, /presentations at Golden Fork and Stadium Grill; the rest restock/);
  assert.match(body, /Please ship to:\n4300 Di Paolo Center\nGlenview, IL 60025/);
  assert.match(body, /Demetra$/);
});
