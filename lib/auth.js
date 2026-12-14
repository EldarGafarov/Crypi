import jwt from 'jsonwebtoken';
import crypto from 'crypto';

const JWT_SECRET = process.env.JWT_SECRET;
const COOKIE_NAME = 'crypi_token';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days in seconds

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000; // verification links last 24 hours
const VERIFICATION_RESEND_COOLDOWN_MS = 2 * 60 * 1000; // at most one resend every 2 minutes

// Creates the fields for a fresh email verification link: a random 32-byte token
// and its expiry. Spread the result straight into the user document.
export function createVerificationToken() {
  return {
    verificationToken: crypto.randomBytes(32).toString('hex'),
    verificationTokenExpiry: new Date(Date.now() + VERIFICATION_TTL_MS),
  };
}

// True if this user's current verification email went out in the last couple of minutes.
// The send time is worked out from the expiry (expiry - 24h), so no extra field is needed.
// Used by login so repeated attempts don't flood the user's inbox.
export function verificationSentRecently(user) {
  if (!user.verificationTokenExpiry) return false;
  const sentAt = new Date(user.verificationTokenExpiry).getTime() - VERIFICATION_TTL_MS;
  return Date.now() - sentAt < VERIFICATION_RESEND_COOLDOWN_MS;
}

const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // reset links last 1 hour
const PASSWORD_RESET_COOLDOWN_MS = 2 * 60 * 1000; // at most one reset email every 2 minutes

// SHA-256 fingerprint of a token. Password reset links are stored ONLY as this hash, so
// someone who can read the database still can't use the links (they'd need the original).
export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// Creates a password reset link token. `token` goes in the email link (never stored);
// `fields` go into the user document.
export function createPasswordResetToken() {
  const token = crypto.randomBytes(32).toString('hex');
  return {
    token,
    fields: {
      passwordResetTokenHash: hashToken(token),
      passwordResetExpiry: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
    },
  };
}

// True if a reset email went out for this user in the last couple of minutes
// (worked out from the expiry, like verificationSentRecently). Stops double-clicks
// from sending several emails.
export function passwordResetSentRecently(user) {
  if (!user.passwordResetExpiry) return false;
  const sentAt = new Date(user.passwordResetExpiry).getTime() - PASSWORD_RESET_TTL_MS;
  return Date.now() - sentAt < PASSWORD_RESET_COOLDOWN_MS;
}

// An account is abandoned when it was never verified and its link has expired.
// Register deletes these so the email/username can be used again.
// Only matches accounts that explicitly have emailVerified: false and an expiry,
// so older accounts without those fields are never touched.
export function isAbandonedUnverifiedAccount(user) {
  return (
    user.emailVerified === false &&
    !!user.verificationTokenExpiry &&
    new Date(user.verificationTokenExpiry) < new Date()
  );
}

// Creates a signed JWT token containing the user's id, username, and a unique session id (jti).
// Returns { token, jti } — the caller must store the jti in the sessions collection.
export function signToken(payload) {
  const jti = crypto.randomUUID();
  const token = jwt.sign({ ...payload, jti }, JWT_SECRET, { expiresIn: '7d' });
  return { token, jti };
}

// Verifies that a token is genuine and not expired.
// Returns the decoded user data inside the token, or null if invalid.
export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    // jwt.verify throws if the token is fake, tampered with, or expired
    return null;
  }
}

// Builds the Set-Cookie string to send the token to the browser.
// HttpOnly = JavaScript cannot read this cookie (protects against XSS attacks)
// SameSite=Strict = the browser will not send this cookie on cross-site requests (protects against CSRF attacks)
// Secure = only sent over HTTPS (enabled in production only, so localhost still works)
export function buildCookieHeader(token) {
  const isProduction = process.env.NODE_ENV === 'production';
  const secureFlag = isProduction ? '; Secure' : '';
  return `${COOKIE_NAME}=${token}; HttpOnly; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Strict${secureFlag}`;
}

// Builds a cookie header that immediately expires — used for logout.
// Setting Max-Age=0 tells the browser to delete the cookie right away.
// The Secure flag must match what was set when the cookie was created,
// otherwise some browsers may not clear it properly in production.
export function clearCookieHeader() {
  const isProduction = process.env.NODE_ENV === 'production';
  const secureFlag = isProduction ? '; Secure' : '';
  return `${COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Strict${secureFlag}`;
}

// Reads and decodes the JWT cookie from an incoming request (no DB check).
// Used internally and for logout (to extract the jti before deleting the session).
export function getUserFromRequest(req) {
  const cookieHeader = req.headers.cookie || '';
  const match = cookieHeader.match(new RegExp(`${COOKIE_NAME}=([^;]+)`));
  if (!match) return null;
  return verifyToken(match[1]);
}

// Full auth check: decodes the JWT AND verifies the session is still active in the DB.
// Returns the decoded user if valid, or null if the token is invalid or the session was revoked.
// Use this in all protected API routes instead of getUserFromRequest.
export async function getAuthenticatedUser(req, db) {
  const decoded = getUserFromRequest(req);
  if (!decoded?.jti) return null;
  const session = await db.collection('sessions').findOne({ jti: decoded.jti });
  if (!session) return null;
  return decoded;
}
