import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

// The Resend library never throws: a failed send (bad address, rate limit, Resend down,
// no internet...) comes back as { error }. Turn that into a thrown error, so callers'
// "couldn't send" code actually runs instead of the failure going unnoticed.
async function send(payload, options) {
  const { data, error } = await resend.emails.send(payload, options);
  if (error) {
    const err = new Error(`Email not sent: ${error.message || error.name || 'unknown error'}`);
    err.statusCode = error.statusCode; // e.g. 422 bad address, 429 rate limit; null = network
    throw err;
  }
  return data;
}

// `price` is the price that triggered the alert. `idempotencyKey`: if the same key is sent
// again within 24 hours, Resend doesn't deliver the email a second time.
export async function sendPriceAlertEmail(toEmail, { symbol, targetPrice, direction, price }, { idempotencyKey } = {}) {
  const coinName = symbol.replace('USDT', '');
  const directionWord = direction === 'above' ? 'risen above' : 'fallen below';
  const formatPrice = (p) =>
    p >= 1 ? p.toLocaleString('en-US', { maximumFractionDigits: 2 }) : p.toPrecision(4);

  await send({
    from: 'Crypi <noreply@crypi.live>',
    to: toEmail,
    subject: `Price Alert: ${coinName} hit $${formatPrice(price)}`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px;background:#111827;color:#f9fafb;border-radius:12px">
        <h2 style="color:#22d3ee;margin-top:0">Price Alert Triggered</h2>
        <p style="color:#d1d5db;font-size:16px">
          <strong style="color:#f9fafb">${coinName}</strong> has ${directionWord} your target price.
        </p>
        <div style="background:#1f2937;border-radius:8px;padding:20px;margin:24px 0">
          <div style="display:flex;justify-content:space-between;margin-bottom:12px">
            <span style="color:#9ca3af">Price when triggered</span>
            <span style="color:#22d3ee;font-weight:700;font-size:18px">$${formatPrice(price)}</span>
          </div>
          <div style="display:flex;justify-content:space-between">
            <span style="color:#9ca3af">Your target</span>
            <span style="color:#f9fafb">$${formatPrice(targetPrice)} (${direction})</span>
          </div>
        </div>
        <p style="color:#6b7280;font-size:13px">
          This alert has been deactivated. You can set a new one anytime from your Crypi wallet.
        </p>
      </div>
    `,
  }, { idempotencyKey });
}

// Usernames are chosen by whoever signs up, so they must be escaped before going into
// email HTML — otherwise a "username" containing HTML (e.g. a fake link) would appear
// inside a real email from noreply@crypi.live.
const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

export async function sendVerificationEmail(toEmail, username, token) {
  const base = process.env.BASE_URL || 'http://localhost:3000';
  const link = `${base}/api/auth/verify-email?token=${token}`;
  username = escapeHtml(username);

  await send({
    from: 'Crypi <noreply@crypi.live>',
    to: toEmail,
    subject: 'Verify your Crypi account',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px;background:#111827;color:#f9fafb;border-radius:12px">
        <h2 style="color:#22d3ee;margin-top:0">Welcome to Crypi, ${username}!</h2>
        <p style="color:#d1d5db">Click the button below to verify your email address. The link expires in <strong>24 hours</strong>.</p>
        <a href="${link}"
           style="display:inline-block;margin:24px 0;padding:12px 28px;background:#22d3ee;color:#000;font-weight:700;border-radius:8px;text-decoration:none">
          Verify Email
        </a>
        <p style="color:#6b7280;font-size:13px">If you didn't create an account, you can ignore this email.</p>
        <p style="color:#374151;font-size:12px;margin-top:32px;border-top:1px solid #374151;padding-top:16px">
          Or copy this link: <span style="color:#22d3ee">${link}</span>
        </p>
      </div>
    `,
  });
}

export async function sendPasswordResetEmail(toEmail, username, token) {
  const base = process.env.BASE_URL || 'http://localhost:3000';
  const link = `${base}/reset-password?token=${token}`;
  const name = escapeHtml(username);

  await send({
    from: 'Crypi <noreply@crypi.live>',
    to: toEmail,
    subject: 'Reset your Crypi password',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px;background:#111827;color:#f9fafb;border-radius:12px">
        <h2 style="color:#22d3ee;margin-top:0">Reset your password</h2>
        <p style="color:#d1d5db">Hi ${name}, we got a request to reset the password for your Crypi account.
          Click the button below to choose a new one. The link works <strong>once</strong> and expires in <strong>1 hour</strong>.</p>
        <a href="${link}"
           style="display:inline-block;margin:24px 0;padding:12px 28px;background:#22d3ee;color:#000;font-weight:700;border-radius:8px;text-decoration:none">
          Reset Password
        </a>
        <p style="color:#6b7280;font-size:13px">If you didn't ask to reset your password, you can ignore this email — your password won't change.</p>
        <p style="color:#374151;font-size:12px;margin-top:32px;border-top:1px solid #374151;padding-top:16px">
          Or copy this link: <span style="color:#22d3ee">${link}</span>
        </p>
      </div>
    `,
  });
}
