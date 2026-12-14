import { connectToDatabase } from '@/lib/mongodb';
import { hashToken } from '@/lib/auth';
import { consume, clearLimit, getClientIp, tooManyRequests } from '@/lib/rateLimit';
import bcrypt from 'bcryptjs';

// Sets a new password using the one-time link from the reset email.
//
// - The link's token is looked up by its SHA-256 hash (only the hash is stored).
// - Works once: the token is removed in the same update that changes the password, and
//   that update only matches while the token is still there, so two simultaneous uses
//   can't both succeed.
// - Logs the user out everywhere (deletes all their sessions), in case someone else
//   was logged in with the old password.
// - Also marks the email as verified: opening the link proves the user owns it.
// - Limit: 10 attempts per 15 minutes per IP.
const INVALID_LINK = 'This reset link is invalid or has expired. Please request a new one.';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { token, password } = req.body || {};
  if (typeof token !== 'string' || !token)
    return res.status(400).json({ error: INVALID_LINK, invalidLink: true });
  if (typeof password !== 'string' || password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters' });

  const { db } = await connectToDatabase();

  const ipLimit = await consume(db, `reset-ip:${getClientIp(req)}`, { limit: 10, windowSeconds: 15 * 60 });
  if (!ipLimit.allowed) return tooManyRequests(res, ipLimit.retryAfterSeconds);

  const users = db.collection('users');
  const tokenHash = hashToken(token);
  const user = await users.findOne({ passwordResetTokenHash: tokenHash });

  if (!user || !user.passwordResetExpiry || new Date(user.passwordResetExpiry) < new Date())
    return res.status(400).json({ error: INVALID_LINK, invalidLink: true });

  const passwordHash = await bcrypt.hash(password, 12);

  const result = await users.updateOne(
    { _id: user._id, passwordResetTokenHash: tokenHash },
    {
      $set: { passwordHash, emailVerified: true },
      $unset: {
        passwordResetTokenHash: '',
        passwordResetExpiry: '',
        verificationToken: '',
        verificationTokenExpiry: '',
      },
    }
  );
  if (result.modifiedCount === 0)
    return res.status(400).json({ error: INVALID_LINK, invalidLink: true });

  // Log out every device, and let the user log in straight away even if they had
  // run into the failed-login limit before resetting.
  await db.collection('sessions').deleteMany({ userId: user._id.toString() });
  await clearLimit(db, `login-fail:${user.email.toLowerCase()}`);
  await clearLimit(db, `login-fail:${user.username.toLowerCase()}`);

  return res.status(200).json({ message: 'Password changed' });
}
