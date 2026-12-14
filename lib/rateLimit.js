// Rate limits ("too many attempts") stored in MongoDB, collection `rateLimits`.
//
// Why the database: on Vercel each request can run on a different server instance, so a
// counter kept in memory would only see a fraction of the attempts.
//
// Each limit is a counter per key, e.g. "login-ip:1.2.3.4" or "login-fail:ann@example.com",
// counting attempts in a fixed time window. When the window ends the count starts again.
// Documents: { key, count, expiresAt }. Indexes (scripts/create-indexes.mjs): unique `key`,
// and a TTL index on `expiresAt` so MongoDB deletes finished windows by itself.

const COLLECTION = 'rateLimits';

// The visitor's IP address. On Vercel these headers are set by Vercel itself.
export function getClientIp(req) {
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp) return realIp;
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded) return forwarded.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

const secondsUntil = (date) => Math.max(1, Math.ceil((new Date(date).getTime() - Date.now()) / 1000));

/**
 * Counts one attempt for `key`.
 * Returns { allowed, count, retryAfterSeconds } — allowed is false once more than `limit`
 * attempts happened in the current window.
 *
 * One atomic database operation (an update pipeline with upsert): it starts a new window
 * if there's no counter or the old window has ended, otherwise adds 1. So two requests at
 * the same moment can't both slip through.
 */
export async function consume(db, key, { limit, windowSeconds }) {
  const now = new Date();
  const windowEnd = new Date(now.getTime() + windowSeconds * 1000);
  const doc = await db.collection(COLLECTION).findOneAndUpdate(
    { key },
    [
      {
        $set: {
          count: { $cond: [{ $gt: ['$expiresAt', now] }, { $add: ['$count', 1] }, 1] },
          expiresAt: { $cond: [{ $gt: ['$expiresAt', now] }, '$expiresAt', windowEnd] },
        },
      },
    ],
    { upsert: true, returnDocument: 'after' }
  );
  return {
    allowed: doc.count <= limit,
    count: doc.count,
    retryAfterSeconds: secondsUntil(doc.expiresAt),
  };
}

/**
 * Checks a limit WITHOUT counting an attempt (e.g. "has this account had too many
 * failed logins?" before even checking the password).
 */
export async function isLimited(db, key, limit) {
  const doc = await db.collection(COLLECTION).findOne({ key, expiresAt: { $gt: new Date() } });
  if (!doc || doc.count < limit) return { limited: false };
  return { limited: true, retryAfterSeconds: secondsUntil(doc.expiresAt) };
}

// Resets a counter (e.g. failed logins after a successful login)
export async function clearLimit(db, key) {
  await db.collection(COLLECTION).deleteOne({ key });
}

// Sends the standard "too many attempts" response (HTTP 429 + Retry-After header)
export function tooManyRequests(res, retryAfterSeconds, message = 'Too many attempts.') {
  const minutes = Math.ceil(retryAfterSeconds / 60);
  res.setHeader('Retry-After', String(retryAfterSeconds));
  return res.status(429).json({
    error: `${message} Please try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
    retryAfterSeconds,
  });
}
