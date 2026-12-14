import { connectToDatabase } from '@/lib/mongodb';
import { createVerificationToken, isAbandonedUnverifiedAccount } from '@/lib/auth';
import { sendVerificationEmail } from '@/lib/email';
import { consume, getClientIp, tooManyRequests } from '@/lib/rateLimit';
import bcrypt from 'bcryptjs';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { username, email, password } = req.body || {};

  // --- Input validation ---
  if (typeof username !== 'string' || typeof email !== 'string' || typeof password !== 'string' ||
      !username || !email || !password)
    return res.status(400).json({ error: 'All fields are required' });
  if (username.length < 3 || username.length > 30)
    return res.status(400).json({ error: 'Username must be 3–30 characters' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ error: 'Invalid email format' });
  if (password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters' });

  const emailLower = email.toLowerCase();
  const { db } = await connectToDatabase();
  const users = db.collection('users');

  // Every sign-up sends an email, so cap them: 10 per hour per IP (generous, since a
  // class can share one IP). Counted after the basic checks, so form typos don't count.
  const ipLimit = await consume(db, `register-ip:${getClientIp(req)}`, { limit: 10, windowSeconds: 60 * 60 });
  if (!ipLimit.allowed) return tooManyRequests(res, ipLimit.retryAfterSeconds, 'Too many sign-ups from your network.');

  const conflicts = await users
    .find({ $or: [{ email: emailLower }, { username }] })
    .toArray();

  // Accounts that were never verified and whose link has expired are abandoned.
  // Delete them so the email/username is free again; otherwise the person would be
  // told "already taken" forever. (Unverified users can't log in, so these accounts
  // have no sessions, wallet, coins or alerts to clean up.)
  const abandoned = conflicts.filter(isAbandonedUnverifiedAccount);
  const active = conflicts.filter((u) => !isAbandonedUnverifiedAccount(u));

  const emailOwner = active.find((u) => u.email === emailLower);
  if (emailOwner && !emailOwner.emailVerified) {
    return res.status(409).json({
      error: 'This email is waiting for verification. Check your inbox, or log in to get a new link.',
    });
  }
  if (active.length > 0) {
    const field = emailOwner ? 'email' : 'username';
    return res.status(409).json({ error: `That ${field} is already taken` });
  }

  if (abandoned.length > 0) {
    await users.deleteMany({ _id: { $in: abandoned.map((u) => u._id) } });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const verification = createVerificationToken(); // { verificationToken, verificationTokenExpiry } (24h)

  try {
    await users.insertOne({
      username,
      email: emailLower,
      passwordHash,
      emailVerified: false,
      ...verification,
      createdAt: new Date(),
    });
  } catch (err) {
    // Two sign-ups with the same email/username at the same moment: the unique indexes
    // (scripts/create-indexes.mjs) reject the second one with a duplicate key error.
    if (err.code === 11000) {
      const field = err.keyPattern?.email ? 'email' : 'username';
      return res.status(409).json({ error: `That ${field} is already taken` });
    }
    throw err;
  }

  // Send verification email — if it fails, still return success so the user
  // knows the account was created. Logging in later sends a fresh link.
  try {
    await sendVerificationEmail(emailLower, username, verification.verificationToken);
  } catch (err) {
    console.error('Failed to send verification email:', err);
    return res.status(201).json({
      pendingVerification: true,
      warning: "Account created, but we couldn't send the verification email. Log in in a few minutes and we'll send you a new link.",
    });
  }

  // Do NOT log the user in yet — they must verify their email first
  res.status(201).json({ pendingVerification: true });
}
