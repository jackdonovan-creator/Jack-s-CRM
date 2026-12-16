const nodemailer = require('nodemailer');

/**
 * Send an email (plain text, plus HTML when given) through SMTP_* settings. Without SMTP configured the
 * send is only logged and { simulated: true } is returned.
 */
async function sendMail({ to, subject, text, html }) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!(SMTP_HOST && SMTP_USER && SMTP_PASS)) {
    console.log(`[mailer] SMTP not configured; would send "${subject}" to ${to}`);
    return { simulated: true };
  }
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 587,
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  await transporter.sendMail({ from: SMTP_FROM || SMTP_USER, to, subject, text, ...(html ? { html } : {}) });
  return { simulated: false };
}

module.exports = { sendMail };
