const crypto = require('crypto');

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

/**
 * Mailgun signs each webhook with HMAC-SHA256(signingKey, timestamp + token).
 * Returns true when no key is configured (keeps local dev working).
 */
function verifyMailgun(body, signingKey = process.env.MAILGUN_WEBHOOK_SIGNING_KEY) {
  if (!signingKey) return true;
  const sig = body?.signature && typeof body.signature === 'object' ? body.signature : body || {};
  const { timestamp, token, signature } = sig;
  if (!timestamp || !token || !signature) return false;
  // Reject stale requests (older than 15 minutes) to limit replays.
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 15 * 60) return false;
  const expected = crypto.createHmac('sha256', signingKey).update(String(timestamp) + String(token)).digest('hex');
  return safeEqual(expected, signature);
}

/**
 * Twilio signs with base64(HMAC-SHA1(authToken, fullUrl + sorted(key+value)...)).
 * Returns true when no token is configured.
 */
function verifyTwilio(url, params, headerSignature, authToken = process.env.TWILIO_AUTH_TOKEN) {
  if (!authToken) return true;
  if (!headerSignature) return false;
  const data = Object.keys(params || {}).sort().reduce((acc, k) => acc + k + params[k], url);
  const expected = crypto.createHmac('sha1', authToken).update(Buffer.from(data, 'utf-8')).digest('base64');
  return safeEqual(expected, headerSignature);
}

/** The public URL Twilio called, honouring PUBLIC_URL or the proxy headers Render sets. */
function requestUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '') + req.originalUrl;
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  return `${proto}://${req.headers.host}${req.originalUrl}`;
}

module.exports = { verifyMailgun, verifyTwilio, requestUrl };
