import { connectToDatabase } from '@/lib/mongodb';
import {
  signToken,
  buildCookieHeader,
  createVerificationToken,
  verificationSentRecently,
} from '@/lib/auth';
import { sendVerificationEmail } from '@/lib/email';
import { consume, isLimited, clearLimit, getClientIp, tooManyRequests } from '@/lib/rateLimit';
import bcrypt from 'bcryptjs';

// Limits (see lib/rateLimit.js):
// - 50 login attempts per 15 minutes per IP (generous: a class can share one IP)
// - 10 FAILED attempts per 15 minutes per account (email/username), then that account is
//   blocked for the rest of the window — stops password guessing. A successful login or a
//   password reset clears it.
const IP_LIMIT = { limit: 50, windowSeconds: 15 * 60 };
const FAILED_LIMIT = { limit: 10, windowSeconds: 15 * 60 };

// Decoy hash compared against when the user doesn't exist, so "no such user" takes as long
// as "wrong password" (timing attack prevention). It must be a real, valid 60-character
// bcrypt hash with the same cost (12) as stored passwords: bcryptjs returns false instantly
// for a malformed hash, which would make unknown accounts respond ~300ms faster.
const DUMMY_HASH = '$2b$12$e1OeUyk4uTInTrasl0f24ORLfbZ5HJ4qRmj0irrMxBjmiHRUGr3hK';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { identifier, password } = req.body || {}; // identifier = email or username

  if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier || !password)
    return res.status(400).json({ error: 'Email/username and password are required' });

  const { db } = await connectToDatabase();

  const ipLimit = await consume(db, `login-ip:${getClientIp(req)}`, IP_LIMIT);
  if (!ipLimit.allowed) return tooManyRequests(res, ipLimit.retryAfterSeconds, 'Too many login attempts.');

  // Keyed by what was typed (lowercased), whether or not such an account exists,
  // so being blocked reveals nothing about which accounts are real
  const failKey = `login-fail:${identifier.toLowerCase()}`;
  const blocked = await isLimited(db, failKey, FAILED_LIMIT.limit);
  if (blocked.limited)
    return tooManyRequests(res, blocked.retryAfterSeconds, 'Too many failed login attempts for this account.');

  // Look up by email (lowercase) OR by username
  const isEmail = identifier.includes('@');
  const user = await db.collection('users').findOne(
    isEmail
      ? { email: identifier.toLowerCase() }
      : { username: identifier }
  );

  // Always run bcrypt even if user not found (timing attack prevention)
  const passwordMatch = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);

  if (!user || !passwordMatch) {
    await consume(db, failKey, FAILED_LIMIT);
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  // Right password: forget earlier failed attempts
  await clearLimit(db, failKey);

  if (!user.emailVerified) {
    // The password is correct, so this is the account owner. Their original link may have
    // expired or never arrived, so send a fresh one (at most once every couple of minutes).
    if (!verificationSentRecently(user)) {
      const fresh = createVerificationToken();
      await db.collection('users').updateOne({ _id: user._id }, { $set: fresh });
      try {
        await sendVerificationEmail(user.email, user.username, fresh.verificationToken);
      } catch (err) {
        console.error('Failed to resend verification email:', err);
        return res.status(403).json({
          error: "Please verify your email before logging in. We couldn't send a new link right now. Try again in a few minutes.",
          pendingVerification: true,
        });
      }
    }

    return res.status(403).json({
      error: "Please verify your email before logging in. We've sent a verification link to your inbox (check your spam folder too).",
      pendingVerification: true,
    });
  }

  const { token, jti } = signToken({ userId: user._id.toString(), username: user.username });

  // Store the session in the DB. Logout deletes it, which immediately invalidates the token
  // even if someone copied it. Each login adds its own session, so several devices can be
  // logged in at once. Sessions are removed automatically after 7 days by a TTL index
  // (see scripts/create-indexes.mjs).
  await db.collection('sessions').insertOne({
    jti,
    userId: user._id.toString(),
    createdAt: new Date(),
  });

  res.setHeader('Set-Cookie', buildCookieHeader(token));
  res.status(200).json({ user: { userId: user._id.toString(), username: user.username } });
}
