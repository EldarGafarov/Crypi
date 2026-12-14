// Creates the MongoDB indexes the app relies on.
// Run with:  npm run db:indexes   (reads MONGO_URI and MONGO_DB_NAME from .env.local)
//
// Safe to run any number of times: an index that already exists with the same
// definition is left alone. Each index is created separately, so one failure
// (e.g. duplicate emails blocking a unique index) doesn't stop the others.
import { MongoClient } from 'mongodb';

const SEVEN_DAYS_IN_SECONDS = 60 * 60 * 24 * 7; // matches the JWT / cookie lifetime

const INDEXES = [
  // Login looks users up by email or username. Unique also makes register safe
  // against two sign-ups with the same email/username at the same moment.
  { collection: 'users', key: { email: 1 }, options: { unique: true } },
  { collection: 'users', key: { username: 1 }, options: { unique: true } },
  // /api/auth/verify-email looks users up by token. Sparse: only unverified users have one.
  { collection: 'users', key: { verificationToken: 1 }, options: { sparse: true } },
  // /api/auth/reset-password looks users up by the hash of their reset link. Sparse: only
  // users with a pending reset have one.
  { collection: 'users', key: { passwordResetTokenHash: 1 }, options: { sparse: true } },

  // Rate limit counters (lib/rateLimit.js): one document per key, deleted by MongoDB as
  // soon as its time window ends (expireAfterSeconds: 0 = delete at the `expiresAt` time).
  { collection: 'rateLimits', key: { key: 1 }, options: { unique: true } },
  { collection: 'rateLimits', key: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },

  // Every logged-in request checks its session by jti.
  { collection: 'sessions', key: { jti: 1 }, options: { unique: true } },
  // TTL: MongoDB deletes a session 7 days after createdAt, when its JWT has expired anyway.
  // Without this the sessions collection grows forever.
  { collection: 'sessions', key: { createdAt: 1 }, options: { expireAfterSeconds: SEVEN_DAYS_IN_SECONDS } },

  // One wallet and one coin list per user (both are upserted by userId).
  { collection: 'wallets', key: { userId: 1 }, options: { unique: true } },
  { collection: 'userCoins', key: { userId: 1 }, options: { unique: true } },

  // GET /api/alerts: a user's active alerts, newest first.
  { collection: 'alerts', key: { userId: 1, triggered: 1, createdAt: -1 }, options: {} },
  // The cron job reads every non-triggered alert each minute.
  { collection: 'alerts', key: { triggered: 1 }, options: {} },
];

const { MONGO_URI, MONGO_DB_NAME } = process.env;
if (!MONGO_URI || !MONGO_DB_NAME) {
  console.error('MONGO_URI and MONGO_DB_NAME must be set (in .env.local).');
  process.exit(1);
}

const client = new MongoClient(MONGO_URI);
let failures = 0;

try {
  await client.connect();
  const db = client.db(MONGO_DB_NAME);
  console.log(`Creating indexes in database "${MONGO_DB_NAME}"...\n`);

  for (const { collection, key, options } of INDEXES) {
    const label = `${collection} ${JSON.stringify(key)}${Object.keys(options).length ? ' ' + JSON.stringify(options) : ''}`;
    try {
      const name = await db.collection(collection).createIndex(key, options);
      console.log(`  ok    ${label}  ->  ${name}`);
    } catch (err) {
      failures++;
      console.error(`  FAIL  ${label}\n        ${err.message}`);
      if (err.code === 11000) {
        console.error('        Duplicate values already exist. Remove the duplicates, then run this again.');
      } else if (err.code === 85 || err.code === 86) {
        console.error('        An index on these fields already exists with different options. Drop it in Atlas, then run this again.');
      }
    }
  }
} finally {
  await client.close();
}

console.log(failures ? `\n${failures} index(es) failed.` : '\nAll indexes are in place.');
process.exit(failures ? 1 : 0);
