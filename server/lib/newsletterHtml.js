// Turns a newsletter's plain-text body into a designed HTML email. The same
// HTML is shown in the CRM preview and sent to contacts, so what marketing sees
// is what operators get.
//
// The body stays easy to write as plain text. A line in CAPITALS starts a
// section, and the heading picks the look:
//   THIS MONTH: ...        feature block
//   BY THE NUMBERS         stat tiles, one "5 min | to blend a batch" per line
//   RECIPE: ...            recipe card: "•" lines are ingredients, "1." lines are steps
//   MENU IDEA: ...         idea card
//   FEATURED PRODUCTS      product cards (from the issue's products)
//   ON TREND               trend cards with a picture: "Birria | what it is | how our product fits"
//   WANT TO TRY IT?        call to action with the operator's rep
// Anything else is a plain section. Email clients ignore <style>, so every style
// is inline and the layout uses tables.

const THEMES = {
  mexican:   { emoji: '🌮', ink: '#7A2412', main: '#B5371F', accent: '#F2A93B', soft: '#FFF4E6', line: '#F3D9BC' },
  pizza:     { emoji: '🍕', ink: '#6B1E14', main: '#C0392B', accent: '#3E8E41', soft: '#FFF5EF', line: '#F2D6CB' },
  coffee:    { emoji: '☕', ink: '#3B2416', main: '#6F4E37', accent: '#D9A35F', soft: '#FAF4EC', line: '#E8DACA' },
  burgers:   { emoji: '🍔', ink: '#5A2A0C', main: '#B4541A', accent: '#E8B931', soft: '#FFF7EA', line: '#F1DDBF' },
  italian:   { emoji: '🍝', ink: '#1F4A2C', main: '#2E7D46', accent: '#C8372D', soft: '#F4FAF3', line: '#D3E6D3' },
  asian:     { emoji: '🥢', ink: '#5B1620', main: '#A3202E', accent: '#E1A33B', soft: '#FFF4F2', line: '#F1D2CF' },
  bbq:       { emoji: '🔥', ink: '#3F1D10', main: '#8E3B1C', accent: '#E0782E', soft: '#FBF2EB', line: '#EBD5C4' },
  breakfast: { emoji: '🥞', ink: '#5A3B0A', main: '#C27C12', accent: '#E25D33', soft: '#FFF9EC', line: '#F3E3BF' },
};
const DEFAULT_THEME = { emoji: '🍽️', ink: '#1F3B2D', main: '#3B8060', accent: '#E0A43B', soft: '#F3F8F4', line: '#D5E6DA' };
const CATEGORY_ICON = [
  [/condiment|sauce|dressing/i, '🥫'], [/dairy|cheese|cream/i, '🧀'], [/pork|bacon/i, '🥓'], [/beef|meat|steak/i, '🥩'],
  [/poultry|chicken|turkey/i, '🍗'], [/seafood|fish/i, '🐟'], [/produce|vegetable/i, '🥬'], [/bakery|bread|bun/i, '🥖'],
  [/soup|base/i, '🍲'], [/frozen|fry|potato/i, '🍟'],
];

// How a segment reads mid-sentence: "written for pizzerias like yours".
const KITCHENS = {
  pizza: 'pizzerias', mexican: 'Mexican kitchens', coffee: 'coffee shops', burgers: 'burger bars and taverns', italian: 'Italian kitchens',
  asian: 'Asian kitchens', bbq: 'BBQ joints', breakfast: 'breakfast and brunch spots', steak_seafood: 'steak and seafood houses',
  k12: 'school kitchens', healthcare: 'healthcare and senior living kitchens', hotels: 'hotel and banquet kitchens',
};

// Pictures for trends we have art for (server/public/newsletter). Others get an emoji tile.
const TREND_ART = [
  [/birria/i, 'trend-birria.jpg'], [/elote|street corn/i, 'trend-elote.jpg'], [/swicy|hot honey|sweet.?heat/i, 'trend-swicy.jpg'],
  [/chamoy|taj[ií]n/i, 'trend-chamoy.jpg'], [/crema|aioli|house sauce/i, 'trend-crema.jpg'],
];
const HERO_SEGMENTS = new Set(['mexican', 'pizza', 'coffee', 'burgers', 'italian', 'asian', 'bbq', 'breakfast']);
const ASSET_PATH = '/newsletter-assets';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;";
const isHeading = (line) => {
  const t = line.trim();
  return t.length >= 4 && t.length <= 70 && /[A-Z]/.test(t) && t === t.toUpperCase() && !/^[•\-*\d]/.test(t);
};
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s(\-/])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase())
  .replace(/\b(And|Or|Of|The|A|An|In|On|For|To|With)\b/g, (w, _, i) => (i === 0 ? w : w.toLowerCase()));

/** Split the body into an intro (greeting + lead paragraphs), sections and a sign-off. */
function parseBody(body) {
  const lines = String(body || '').replace(/\r/g, '').split('\n');
  const intro = [];
  const sections = [];
  let cur = null;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (isHeading(line)) {
      const [label, ...rest] = line.trim().split(':');
      cur = { heading: line.trim(), label: label.trim(), title: rest.join(':').trim(), lines: [] };
      sections.push(cur);
    } else if (cur) cur.lines.push(line);
    else intro.push(line);
  }
  // A short closing line like "Kraft Heinz foodservice team" is the sign-off.
  let signoff = '';
  const last = sections[sections.length - 1] || null;
  const tail = last ? last.lines : intro;
  while (tail.length && !tail[tail.length - 1].trim()) tail.pop();
  const end = tail[tail.length - 1];
  if (end && end.trim().length < 60 && /team|cheers|thanks|regards|—/i.test(end) && tail.length > 1) {
    signoff = tail.pop().trim();
  }
  return { intro, sections, signoff };
}

const paragraphs = (lines) => lines.join('\n').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
const p = (text, style = '') => `<p style="margin:0 0 12px;${FONT}font-size:15px;line-height:1.6;color:#33302C;${style}">${esc(text).replace(/\n/g, '<br>')}</p>`;
const kicker = (text, color) => `<div style="${FONT}font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:${color};margin:0 0 6px;">${esc(text)}</div>`;
const h2 = (text, color) => `<div style="${FONT}font-size:22px;font-weight:800;line-height:1.25;color:${color};margin:0 0 10px;">${esc(text)}</div>`;
const block = (inner, style = '') => `<tr><td style="padding:0 32px 22px;${style}">${inner}</td></tr>`;

function statsBlock(sec, t) {
  const stats = sec.lines.map(l => l.trim()).filter(Boolean).map(l => {
    const [value, ...label] = l.split('|');
    return { value: value.trim(), label: label.join('|').trim() };
  }).filter(s => s.value).slice(0, 4);
  if (!stats.length) return '';
  const w = Math.floor(100 / stats.length);
  const cells = stats.map((s, i) => `<td width="${w}%" style="padding:18px 10px;text-align:center;vertical-align:top;${i ? `border-left:1px solid ${t.line};` : ''}">
      <div style="${FONT}font-size:30px;font-weight:800;color:${t.main};line-height:1.1;">${esc(s.value)}</div>
      <div style="${FONT}font-size:12px;line-height:1.4;color:#6B655E;margin-top:6px;">${esc(s.label)}</div></td>`).join('');
  return block(`${kicker(sec.title || 'By the numbers', t.main)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${t.soft};border:1px solid ${t.line};border-radius:14px;"><tr>${cells}</tr></table>`);
}

function featureBlock(sec, t) {
  const paras = paragraphs(sec.lines);
  return block(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td width="5" style="background:${t.accent};border-radius:3px;"></td>
    <td style="padding:2px 0 2px 18px;">
      ${kicker(sec.label === 'THIS MONTH' ? 'This month' : titleCase(sec.label), t.main)}
      ${sec.title ? h2(titleCase(sec.title), t.ink) : ''}
      ${paras.map(x => p(x)).join('')}
    </td></tr></table>`);
}

function recipeBlock(sec, t) {
  const ingredients = [], steps = [], notes = [];
  for (const l of sec.lines.map(x => x.trim()).filter(Boolean)) {
    if (/^[•\-*]\s*/.test(l)) ingredients.push(l.replace(/^[•\-*]\s*/, ''));
    else if (/^\d+[.)]\s*/.test(l)) steps.push(l.replace(/^\d+[.)]\s*/, ''));
    else notes.push(l);
  }
  const list = ingredients.map(i => `<tr><td width="18" style="vertical-align:top;padding:3px 0;color:${t.main};${FONT}font-size:14px;">●</td><td style="padding:3px 0;${FONT}font-size:14px;line-height:1.45;color:#33302C;">${esc(i)}</td></tr>`).join('');
  const stepRows = steps.map((s, i) => `<tr><td width="34" style="vertical-align:top;padding:4px 0;">
      <div style="width:24px;height:24px;border-radius:12px;background:${t.main};color:#fff;text-align:center;line-height:24px;${FONT}font-size:12px;font-weight:700;">${i + 1}</div></td>
      <td style="padding:6px 0 4px;${FONT}font-size:14px;line-height:1.45;color:#33302C;">${esc(s)}</td></tr>`).join('');
  return block(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:2px dashed ${t.line};border-radius:16px;background:#FFFFFF;">
    <tr><td style="padding:20px 22px 6px;">${kicker('Recipe card', t.main)}${h2(titleCase(sec.title || sec.label), t.ink)}${notes.map(n => p(n)).join('')}</td></tr>
    <tr><td style="padding:0 22px 20px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        ${list ? `<td width="46%" style="vertical-align:top;padding-right:14px;">
          <div style="${FONT}font-size:12px;font-weight:700;color:#6B655E;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">You need</div>
          <table role="presentation" cellpadding="0" cellspacing="0">${list}</table></td>` : ''}
        ${stepRows ? `<td style="vertical-align:top;${list ? `border-left:1px solid ${t.line};padding-left:16px;` : ''}">
          <div style="${FONT}font-size:12px;font-weight:700;color:#6B655E;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">Steps</div>
          <table role="presentation" cellpadding="0" cellspacing="0">${stepRows}</table></td>` : ''}
      </tr></table></td></tr></table>`);
}

function ideaBlock(sec, t) {
  return block(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${t.ink};border-radius:16px;">
    <tr><td style="padding:22px 24px;">
      ${kicker('💡 Menu idea', t.accent)}
      ${sec.title ? `<div style="${FONT}font-size:20px;font-weight:800;line-height:1.3;color:#FFFFFF;margin:0 0 10px;">${esc(titleCase(sec.title))}</div>` : ''}
      ${paragraphs(sec.lines).map(x => p(x, 'color:#F4EDE4;')).join('')}
    </td></tr></table>`);
}

function productsBlock(sec, t, products) {
  const items = products.length
    ? products.map(pr => ({ name: pr.name, category: pr.category, note: pr.description || '' }))
    : sec.lines.map(l => l.trim()).filter(l => /^[•\-*]/.test(l)).map(l => ({ name: l.replace(/^[•\-*]\s*/, ''), category: '' }));
  if (!items.length) return '';
  const icon = (c, n) => (CATEGORY_ICON.find(([re]) => re.test(`${c} ${n}`)) || [null, '📦'])[1];
  const cards = [];
  for (let i = 0; i < items.length; i += 2) {
    const pair = items.slice(i, i + 2).map(it => `<td width="50%" style="padding:6px;vertical-align:top;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border:1px solid ${t.line};border-radius:14px;">
        <tr><td style="padding:16px;">
          <div style="font-size:28px;line-height:1;margin-bottom:10px;">${icon(it.category, it.name)}</div>
          <div style="${FONT}font-size:15px;font-weight:700;line-height:1.3;color:#22201D;">${esc(it.name)}</div>
          ${it.category ? `<div style="${FONT}font-size:12px;color:#8A837B;margin-top:4px;">${esc(it.category)}</div>` : ''}
          ${it.note ? `<div style="${FONT}font-size:13px;color:#4A4540;margin-top:6px;line-height:1.4;">${esc(it.note)}</div>` : ''}
          <div style="${FONT}font-size:12px;font-weight:700;color:${t.main};margin-top:10px;">Free sample →</div>
        </td></tr></table></td>`);
    if (pair.length === 1) pair.push('<td width="50%" style="padding:6px;"></td>');
    cards.push(`<tr>${pair.join('')}</tr>`);
  }
  return block(`${kicker(titleCase(sec.heading), t.main)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${t.soft};border-radius:16px;padding:6px;"><tr><td style="padding:6px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cards.join('')}</table></td></tr></table>`);
}

function ctaBlock(sec, t, { repName, replyTo, subject }) {
  const initials = (repName || '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const href = replyTo ? `mailto:${esc(replyTo)}?subject=${encodeURIComponent(`Samples: ${subject}`)}` : '#';
  return block(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${t.main};border-radius:16px;">
    <tr><td style="padding:24px;">
      <div style="${FONT}font-size:22px;font-weight:800;color:#FFFFFF;margin:0 0 8px;">${esc(titleCase(sec.heading.replace(/[?:]+$/, '')))}${/\?$/.test(sec.heading) ? '?' : ''}</div>
      ${paragraphs(sec.lines).map(x => p(x, 'color:#FFFFFF;opacity:.92;')).join('')}
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:6px;"><tr>
        <td style="background:#FFFFFF;border-radius:999px;"><a href="${href}" style="display:inline-block;padding:12px 22px;${FONT}font-size:14px;font-weight:800;color:${t.main};text-decoration:none;">Request samples</a></td>
        ${repName ? `<td style="padding-left:16px;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><div style="width:36px;height:36px;border-radius:18px;background:${t.accent};color:${t.ink};text-align:center;line-height:36px;${FONT}font-size:13px;font-weight:800;">${esc(initials)}</div></td>
            <td style="padding-left:10px;${FONT}font-size:12px;color:#FFFFFF;line-height:1.35;"><span style="opacity:.8;">Your rep</span><br><b style="font-size:14px;">${esc(repName)}</b></td>
          </tr></table></td>` : ''}
      </tr></table>
    </td></tr></table>`);
}

function trendBlock(sec, t, assets) {
  const trends = sec.lines.map(l => l.trim().replace(/^[•\-*]\s*/, '')).filter(Boolean).map(l => {
    const [name, what, fit] = l.split('|').map(x => (x || '').trim());
    return { name, what, fit };
  }).filter(x => x.name).slice(0, 4);
  if (!trends.length) return '';
  const card = (tr) => {
    const art = (TREND_ART.find(([re]) => re.test(tr.name)) || [])[1];
    const pic = art
      ? `<img src="${assets}/${art}" width="100%" alt="${esc(tr.name)}" style="display:block;width:100%;height:auto;border-radius:12px 12px 0 0;">`
      : `<div style="background:${t.main};border-radius:12px 12px 0 0;text-align:center;font-size:64px;line-height:150px;height:150px;">${t.emoji}</div>`;
    return `<td width="50%" style="padding:6px;vertical-align:top;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border:1px solid ${t.line};border-radius:12px;">
        <tr><td>${pic}</td></tr>
        <tr><td style="padding:14px 14px 16px;">
          <div style="${FONT}font-size:16px;font-weight:800;color:#22201D;">${esc(tr.name)}</div>
          ${tr.what ? `<div style="${FONT}font-size:13px;line-height:1.45;color:#4A4540;margin-top:4px;">${esc(tr.what)}</div>` : ''}
          ${tr.fit ? `<div style="${FONT}font-size:13px;line-height:1.4;color:${t.main};font-weight:700;margin-top:8px;">→ ${esc(tr.fit)}</div>` : ''}
        </td></tr></table></td>`;
  };
  const rows = [];
  for (let i = 0; i < trends.length; i += 2) {
    const pair = trends.slice(i, i + 2).map(card);
    if (pair.length === 1) pair.push('<td width="50%"></td>');
    rows.push(`<tr>${pair.join('')}</tr>`);
  }
  return block(`${kicker('🔥 On trend', t.main)}${h2(sec.title ? titleCase(sec.title) : 'What guests are ordering now', t.ink)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join('')}</table>`);
}

function plainBlock(sec, t) {
  return block(`${kicker(titleCase(sec.label), t.main)}${sec.title ? h2(titleCase(sec.title), t.ink) : ''}${paragraphs(sec.lines).map(x => p(x)).join('')}`);
}

const merge = (text, person) => String(text || '')
  .replace(/\{\{\s*first_name\s*\}\}/g, person.first_name || 'there')
  .replace(/\{\{\s*rep_name\s*\}\}/g, person.rep_name || 'your rep');

/**
 * The designed email for one contact. nl needs manufacturer_name, segment,
 * segment_label, subject, key_message, body, products and a send or sent date.
 */
function renderNewsletterHtml(nl, person = {}, { replyTo, assetBase = '' } = {}) {
  const assets = `${assetBase.replace(/\/$/, '')}${ASSET_PATH}`;
  const t = THEMES[nl.segment] || DEFAULT_THEME;
  const { intro, sections, signoff } = parseBody(merge(nl.body, person));
  const date = String(nl.sent_at || nl.send_date || '').slice(0, 10);
  const issue = date ? new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  const introParas = paragraphs(intro);
  const greeting = introParas.length > 1 || /^(hi|hello|hey|dear)\b/i.test(introParas[0] || '') ? introParas.shift() : '';

  const body = sections.map(sec => {
    const L = sec.label;
    if (/^BY THE NUMBERS/.test(L)) return statsBlock(sec, t);
    if (/^RECIPE/.test(L)) return recipeBlock(sec, t);
    if (/^MENU IDEA/.test(L)) return ideaBlock(sec, t);
    if (/TREND/.test(L)) return trendBlock(sec, t, assets);
    if (/PRODUCT/.test(L)) return productsBlock(sec, t, nl.products || []);
    if (/TRY IT|SAMPLE|NEXT STEP|GET STARTED/.test(L)) return ctaBlock(sec, t, { repName: person.rep_name, replyTo, subject: nl.subject });
    if (/^THIS MONTH/.test(L)) return featureBlock(sec, t);
    return plainBlock(sec, t);
  }).join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(merge(nl.subject, person))}</title></head>
<body style="margin:0;padding:0;background:#EFEAE4;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(nl.key_message)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EFEAE4;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:#FFFFFF;border-radius:20px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.06);">
  <tr><td style="background:${t.ink};padding:12px 32px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="${FONT}font-size:12px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#FFFFFF;">${esc(nl.manufacturer_name)} <span style="color:${t.accent};">Foodservice</span></td>
      <td align="right" style="${FONT}font-size:12px;color:#FFFFFF;opacity:.75;">${esc(issue)}</td>
    </tr></table></td></tr>
  <tr><td style="background:${t.main};padding:34px 32px 30px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="vertical-align:top;">
        <div style="display:inline-block;background:${t.accent};color:${t.ink};border-radius:999px;padding:5px 12px;${FONT}font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;">For ${esc(KITCHENS[nl.segment] || `${nl.segment_label} operators`)}</div>
        <div style="${FONT}font-size:34px;font-weight:900;line-height:1.1;color:#FFFFFF;margin:14px 0 12px;letter-spacing:-0.5px;">${esc(merge(nl.subject, person))}</div>
        <div style="${FONT}font-size:16px;line-height:1.5;color:#FFFFFF;opacity:.9;">${esc(nl.key_message)}</div>
      </td>
    </tr></table></td></tr>
  <tr><td style="background:${t.main};line-height:0;font-size:0;"><img src="${assets}/hero-${HERO_SEGMENTS.has(nl.segment) ? nl.segment : 'default'}.gif" width="640" alt="" style="display:block;width:100%;height:auto;"></td></tr>
  <tr><td style="height:8px;background:${t.accent};line-height:8px;font-size:0;">&nbsp;</td></tr>
  <tr><td style="padding:28px 32px 8px;">
    ${greeting ? p(greeting, 'font-weight:700;font-size:16px;color:#22201D;') : ''}
    ${introParas.map(x => p(x, 'font-size:17px;line-height:1.55;color:#22201D;')).join('')}
  </td></tr>
  ${body}
  ${signoff ? `<tr><td style="padding:0 32px 28px;${FONT}font-size:15px;color:#33302C;">${esc(signoff)}</td></tr>` : ''}
  <tr><td style="background:${t.soft};border-top:1px solid ${t.line};padding:18px 32px;${FONT}font-size:12px;line-height:1.5;color:#8A837B;">
    You get this because you work with our team on ${esc(nl.manufacturer_name)} products. Reply “unsubscribe” and we will take you off the list.
  </td></tr>
</table></td></tr></table></body></html>`;
}

module.exports = { renderNewsletterHtml, parseBody, THEMES, KITCHENS };
