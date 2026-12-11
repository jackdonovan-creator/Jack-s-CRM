const express = require('express');
const router = express.Router();
const db = require('../db');
const { getAnthropic } = require('../lib/anthropicClient');
const { createRecap, findUserByPhone } = require('../lib/recapInbox');
const { verifyTwilio, requestUrl } = require('../lib/webhookAuth');

function twiml(message) {
  const esc = String(message).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${message ? `<Message>${esc}</Message>` : ''}</Response>`;
}

/**
 * POST /api/inbound-sms
 * Twilio Messaging webhook. A rep texts their recap to the CRM number; we match the
 * sender's phone to a user, draft the sales logs, and reply with a count.
 * Nothing is saved as a sales log until the rep reviews it in the app.
 */
router.post('/', express.urlencoded({ extended: false }), async (req, res) => {
  res.type('text/xml');
  if (!verifyTwilio(requestUrl(req), req.body, req.headers['x-twilio-signature'])) {
    return res.status(403).send(twiml(''));
  }

  const from = req.body.From || '';
  const body = (req.body.Body || '').trim();
  if (!body) return res.send(twiml(''));

  const user = findUserByPhone(db, from);
  if (!user) {
    console.warn('[inbound-sms] Text from unknown number, ignoring.');
    return res.send(twiml("This number isn't linked to a CRM user yet. Add your mobile number on the Recap My Day page, then text again."));
  }

  // Reply right away (Twilio gives up after 15 seconds), then draft in the background.
  res.send(twiml('Got it. Your calls will be ready to review in Recap My Day in a minute.'));
  createRecap(db, getAnthropic(), { userId: user.id, source: 'sms', text: body, sender: from })
    .catch(err => console.error('[inbound-sms] error:', err.message));
});

module.exports = router;
