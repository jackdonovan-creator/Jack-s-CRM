// Demo responses for the Communication Hub, so each rep's inbox has a few
// customer and manufacturer replies on a fresh database. Runs once.

const RESPONSES = [
  { intent: 'interested', subject: 'Re: {campaign}', body: "Hi,\n\nThanks for sending this over. Our chef liked the look of the featured items. Can you stop by next week and walk us through pricing? Tuesday afternoons are best.\n\nThanks,\n{first}",
    summary: 'Chef liked the featured items; wants a visit next week (Tuesday afternoon) to go over pricing.', action: 'Reply to confirm Tuesday, then add the visit to My Week.' },
  { intent: 'sample_request', subject: 'Re: {campaign}', body: "Hello,\n\nCould you drop off a sample of the items in your email? We are planning our winter menu and want to try them side by side with what we use now.\n\n{first}",
    summary: 'Wants samples to test against their current product for the winter menu.', action: 'Pull samples from the sample room and confirm a drop-off day.' },
  { intent: 'question', subject: 'Re: {campaign}', body: "Hi there,\n\nWhat is the case pack and lead time on these? And can we get them through our current distributor?\n\nThanks,\n{first}",
    summary: 'Asks about case pack, lead time, and whether their current distributor carries it.', action: 'Answer with case pack, lead time and distributor availability.' },
  { intent: 'order', subject: 'Re: {campaign}', body: "Hi,\n\nLet's do it. Put us down for about 6 cases a week starting after the holidays. Same distributor as last time.\n\n{first}",
    summary: 'Ready to buy: about 6 cases/week starting after the holidays, same distributor.', action: 'Confirm the volume and distributor, then update the deal in Pipeline.' },
  { intent: 'not_interested', subject: 'Re: {campaign}', body: "Thanks, but we are locked into our current contract through next summer. Please check back with us in June.\n\n{first}",
    summary: 'Locked into a contract until next summer; check back in June.', action: 'Thank them and set a reminder for June.' },
  { intent: 'out_of_office', subject: 'Automatic reply: {campaign}', body: "I am out of the office until January 5 with limited access to email. For urgent orders please call the restaurant.\n\n{first}",
    summary: 'Out of office until January 5.', action: 'Nothing to do now. Check back after January 5.' },
];

const MFR_RESPONSES = [
  { intent: 'question', body: "Thanks for the recap, nice week. Can you send me the list of operators who took samples? I want to share it with our regional team.\n\n{first}",
    summary: 'Liked the recap; asks for the list of operators who took samples.', action: 'Send the sample list from the Sample Room.' },
  { intent: 'other', body: "Great update, appreciate the detail on the holiday push. Keep it going!\n\n{first}",
    summary: 'Positive note on the recap; no action needed.', action: 'Read and file.' },
];

function seedComms(db) {
  if (db.prepare('SELECT COUNT(*) AS n FROM email_replies').get().n > 0) return;
  const reps = db.prepare("SELECT id, name FROM users WHERE role = 'rep' ORDER BY id").all();
  if (!reps.length) return;
  const campaigns = db.prepare("SELECT id, name, subject FROM campaigns WHERE status = 'sent' ORDER BY sent_date DESC LIMIT 6").all();
  const contacts = db.prepare(`SELECT co.*, a.name AS account_name FROM contacts co JOIN accounts a ON a.id = co.account_id
    WHERE co.email IS NOT NULL AND co.email != '' ORDER BY co.id`).all();
  if (!contacts.length) return;
  const ins = db.prepare(`INSERT INTO email_replies (user_id, from_email, from_name, subject, body, kind, account_id, contact_id, manufacturer_id,
    campaign_id, email_draft_id, intent, summary, suggested_action, status, received_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))`);
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

  let n = 0;
  reps.forEach((rep, ri) => {
    RESPONSES.forEach((r, i) => {
      if ((ri + i) % 3 === 2 && i > 1) return; // not every rep gets every kind
      const co = contacts[(ri * 7 + i * 3) % contacts.length];
      const camp = campaigns.length ? campaigns[(ri + i) % campaigns.length] : null;
      const subject = fill(r.subject, { campaign: camp?.subject || 'Menu ideas for the new year' });
      const handled = i === 4 && ri % 2 === 0;
      ins.run(rep.id, co.email.toLowerCase(), `${co.first_name} ${co.last_name}`, subject, fill(r.body, { first: co.first_name }), 'customer',
        co.account_id, co.id, null, camp?.id || null, null, r.intent, r.summary, r.action, handled ? 'handled' : 'new', `-${2 + ri * 3 + i * 9} hours`);
      n++;
    });
  });

  // Manufacturers answer the weekly recaps, which the manager signs.
  const manager = db.prepare("SELECT id FROM users WHERE role = 'manager' ORDER BY id LIMIT 1").get();
  const recaps = db.prepare(`SELECT ed.*, m.contact_name, m.contact_email FROM email_drafts ed JOIN manufacturers m ON m.id = ed.manufacturer_id
    WHERE ed.status = 'sent' AND m.contact_email IS NOT NULL ORDER BY ed.sent_at DESC LIMIT 2`).all();
  recaps.forEach((ed, i) => {
    const r = MFR_RESPONSES[i % MFR_RESPONSES.length];
    const first = (ed.contact_name || '').split(' ')[0] || 'Thanks';
    // Each rep sees one manufacturer reply too: the recaps cover their calls.
    for (const owner of [manager, ...reps.slice(0, 3)].filter(Boolean)) {
      ins.run(owner.id, ed.contact_email.toLowerCase(), ed.contact_name || ed.contact_email, `Re: ${ed.subject}`, fill(r.body, { first }), 'manufacturer',
        null, null, ed.manufacturer_id, null, ed.id, r.intent, r.summary, r.action, 'new', `-${20 + i * 26} hours`);
      n++;
    }
  });
  console.log(`[seed] ${n} demo email responses for the Communication Hub`);
}

// Demo follow-ups so every role's hub has something on a fresh database:
// replies the reps answered with no word back, emails written from the hub by
// the client manager, CEO, office manager and marketing, and a few responses
// for the roles that had none. Runs once.
function seedFollowUps(db) {
  const exists = (t) => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t);
  if (!exists('hub_emails') || db.prepare('SELECT COUNT(*) AS n FROM hub_emails').get().n > 0) return;
  const user = (role) => db.prepare('SELECT id, name FROM users WHERE role = ? ORDER BY id LIMIT 1').get(role);
  // Clients that haven't written in, so the emails below are still waiting on an answer.
  const mfrs = db.prepare(`SELECT id, name, contact_name, contact_email FROM manufacturers WHERE contact_email LIKE '%@%'
    AND lower(contact_email) NOT IN (SELECT lower(from_email) FROM email_replies) ORDER BY id`).all();
  const hub = db.prepare(`INSERT INTO hub_emails (user_id, to_email, to_name, subject, body, account_id, contact_id, manufacturer_id, prospect_id, simulated, sent_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now', ?))`);
  const reply = db.prepare(`INSERT INTO email_replies (user_id, from_email, from_name, subject, body, kind, account_id, contact_id, manufacturer_id,
    intent, summary, suggested_action, status, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', datetime('now', ?))`);
  const first = (n) => String(n || '').split(' ')[0] || 'there';
  let n = 0;

  // Reps: one answered response each (first four reps) that has gone quiet.
  const answered = db.prepare(`SELECT r.id, r.user_id, r.from_name, r.subject, u.name AS rep FROM email_replies r JOIN users u ON u.id = r.user_id
    WHERE u.role = 'rep' AND r.intent IN ('interested','question','sample_request') AND r.status = 'new' GROUP BY r.user_id ORDER BY r.user_id LIMIT 4`).all();
  for (const [i, r] of answered.entries()) {
    db.prepare(`UPDATE email_replies SET status = 'handled', received_at = datetime('now', ?), replied_at = datetime('now', ?), reply_simulated = 1,
      reply_subject = ?, reply_body = ? WHERE id = ?`)
      .run(`-${6 + i} days`, `-${4 + i} days`, /^re:/i.test(r.subject) ? r.subject : `Re: ${r.subject}`,
        `Hi ${first(r.from_name)},\n\nThanks for getting back to me. I can stop by Tuesday or Thursday afternoon with samples and pricing. Which works better?\n\nThanks,\n${r.rep}`, r.id);
    n++;
  }

  const cm = user('client_manager');
  if (cm && mfrs.length > 2) {
    const [a, b] = [mfrs[0], mfrs[2]];
    hub.run(cm.id, a.contact_email.toLowerCase(), a.contact_name, `Q1 plan for Mexican kitchens`,
      `Hi ${first(a.contact_name)},\n\nAttached is our Q1 plan for Mexican restaurants: 54 operators, a January newsletter and a rep follow-up to each one. Can we get 15 minutes next week to agree on the featured products?\n\nThanks,\n${cm.name}`,
      null, null, a.id, null, '-5 days');
    hub.run(cm.id, b.contact_email.toLowerCase(), b.contact_name, `December numbers and January focus`,
      `Hi ${first(b.contact_name)},\n\nQuick recap of December so far and what we plan to push in January. Anything you want us to add?\n\nThanks,\n${cm.name}`,
      null, null, b.id, null, '-1 days');
    reply.run(cm.id, mfrs[1].contact_email.toLowerCase(), mfrs[1].contact_name, 'Re: Q4 activity report',
      `Hi ${first(cm.name)},\n\nThanks for the report. Can you break out the pizza operators separately? Our regional VP wants to see that segment on its own.\n\n${first(mfrs[1].contact_name)}`,
      'manufacturer', null, null, mfrs[1].id, 'question', 'Wants the pizza operators broken out separately for their regional VP.',
      'Send a pizza-only view of the activity report.', '-30 hours');
    n += 3;
  }

  const ceo = user('ceo');
  if (ceo && mfrs.length) {
    hub.run(ceo.id, mfrs[0].contact_email.toLowerCase(), mfrs[0].contact_name, '2027 partnership review',
      `Hi ${first(mfrs[0].contact_name)},\n\nAs we close out the year I'd like to set up our annual partnership review in January. Do you have an hour the week of the 12th?\n\nBest,\n${ceo.name}`,
      null, null, mfrs[0].id, null, '-6 days');
    n++;
  }

  const om = user('office_manager');
  if (om && mfrs.length > 3) {
    const m = mfrs[3];
    hub.run(om.id, m.contact_email.toLowerCase(), m.contact_name, 'Short shipment on our last sample order',
      `Hi ${first(m.contact_name)},\n\nOur last sample shipment arrived two cases short. Could you send the rest, or let me know if it's back-ordered?\n\nThanks,\n${om.name}`,
      null, null, m.id, null, '-4 days');
    n++;
  }

  const mkt = user('marketing');
  const contact = db.prepare(`SELECT co.*, a.name AS account_name FROM contacts co JOIN accounts a ON a.id = co.account_id WHERE co.email LIKE '%@%' ORDER BY co.id DESC LIMIT 1`).get();
  if (mkt && contact) {
    reply.run(mkt.id, contact.email.toLowerCase(), `${contact.first_name} ${contact.last_name}`, 'Re: The pizza issue',
      `Hi,\n\nLoved the recipe in this month's newsletter. Where can I get the sauce you featured? Is it available through Sysco?\n\n${contact.first_name}`,
      'customer', contact.account_id, contact.id, null, 'question', 'Liked the newsletter recipe; asks if the featured sauce is available through Sysco.',
      'Answer, and let their rep know they asked.', '-28 hours');
    n++;
  }

  const bd = user('business_developer');
  const prospect = exists('bd_prospects') && db.prepare("SELECT * FROM bd_prospects WHERE stage = 'proposal' AND contact_email LIKE '%@%' ORDER BY id LIMIT 1").get();
  if (bd && prospect) {
    const id = reply.run(bd.id, prospect.contact_email.toLowerCase(), prospect.contact_name, `Re: ${prospect.company} and our Chicago team`,
      `Hi ${first(bd.name)},\n\nThanks for the proposal. Our team is reviewing it this week. One question: what commission would apply to existing distributor accounts we already have in Chicago?\n\n${first(prospect.contact_name)}`,
      'other', null, null, null, 'question', 'Reviewing the proposal; asks what commission applies to their existing Chicago distributor accounts.',
      'Answer the commission question and suggest a call to walk through it.', '-26 hours').lastInsertRowid;
    try { db.prepare('UPDATE email_replies SET prospect_id = ? WHERE id = ?').run(prospect.id, id); } catch (_) {}
    n++;
  }
  console.log(`[seed] ${n} demo follow-ups and responses for every role's hub`);
}

module.exports = { seedComms, seedFollowUps };
