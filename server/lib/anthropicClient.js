const Anthropic = require('@anthropic-ai/sdk');

let client = null;
/** Returns a shared Anthropic client, or null when ANTHROPIC_API_KEY is not set. */
function getAnthropic() {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

module.exports = { getAnthropic };
