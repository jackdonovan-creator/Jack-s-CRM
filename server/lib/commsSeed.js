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

module.exports = { seedComms };
