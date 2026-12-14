import { connectToDatabase } from '@/lib/mongodb';
import { createPasswordResetToken, passwordResetSentRecently } from '@/lib/auth';
import { sendPasswordResetEmail } from '@/lib/email';
import { consume, getClientIp, tooManyRequests } from '@/lib/rateLimit';

// "Forgot password?" — emails a one-time reset link (valid 1 hour) if the account exists.
//
// The answer is the same whether or not an account exists for the email, so this form
// can't be used to find out which emails are registered.
//
// Limits: 10 requests per hour per IP, 3 per hour per email address (so nobody can flood
// someone's inbox), plus at most one email every 2 minutes per account (double-clicks).
const GENERIC_ANSWER =
  "If an account exists for that email, we've sent a link to reset your password.";

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { email } = req.body || {};
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    return res.status(400).json({ error: 'Please enter a valid email address' });
  const emailLower = email.trim().toLowerCase();

  const { db } = await connectToDatabase();

  const ipLimit = await consume(db, `forgot-ip:${getClientIp(req)}`, { limit: 10, windowSeconds: 60 * 60 });
  if (!ipLimit.allowed) return tooManyRequests(res, ipLimit.retryAfterSeconds);

  // Counted for every email, registered or not — so hitting this limit reveals nothing
  const emailLimit = await consume(db, `forgot-email:${emailLower}`, { limit: 3, windowSeconds: 60 * 60 });
  if (!emailLimit.allowed)
    return tooManyRequests(res, emailLimit.retryAfterSeconds, 'Too many reset requests for this email.');

  const users = db.collection('users');
  const user = await users.findOne({ email: emailLower });

  if (user && !passwordResetSentRecently(user)) {
    const { token, fields } = createPasswordResetToken();
    await users.updateOne({ _id: user._id }, { $set: fields });
    try {
      await sendPasswordResetEmail(user.email, user.username, token);
    } catch (err) {
      // Still give the same answer; the user can ask again in a couple of minutes
      console.error('Failed to send password reset email:', err);
    }
  }

  return res.status(200).json({ message: GENERIC_ANSWER });
}
