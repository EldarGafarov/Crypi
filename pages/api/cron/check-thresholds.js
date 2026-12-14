import { connectToDatabase } from '@/lib/mongodb';
import { sendPriceAlertEmail } from '@/lib/email';

// How alert emails are delivered without getting lost:
// 1. When an alert's target is crossed, the price is saved on the alert (crossedPrice, crossedAt).
// 2. The email is sent. Only after Resend accepts it is the alert marked triggered.
// 3. If sending fails, the alert stays active and the next run (1 minute later) tries again,
//    with exactly the same email — even if the price has moved back in the meantime.
// Every alert's email has the idempotency key `price-alert/<id>`: if Resend already got it
// (e.g. it was sent but we crashed before marking the alert), Resend won't deliver it twice.
// Resend remembers keys for 24 hours, which is also how long we keep retrying.
const RETRY_FOR_MS = 24 * 60 * 60 * 1000;
const MAX_EMAILS_PER_RUN = 40; // more than this waits for the next run, so a run stays short
const EMAILS_PER_SECOND = 5; // Resend allows 10/s for the whole account; leave room for sign-up emails

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

const isCrossed = (alert, price) =>
  price != null &&
  ((alert.direction === 'above' && price >= alert.targetPrice) ||
    (alert.direction === 'below' && price <= alert.targetPrice));

// 400/422 = Resend rejected the email itself (e.g. an invalid address). Sending the same
// email again won't help. Anything else (rate limit, Resend down, network) is worth a retry.
const isPermanentFailure = (err) => err.statusCode === 400 || err.statusCode === 422;

// One Binance call per coin; a coin that fails is skipped this round
async function fetchPrices(symbols) {
  const prices = {};
  await Promise.all(
    symbols.map(async (symbol) => {
      try {
        const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`);
        if (!response.ok) return;
        const data = await response.json();
        prices[symbol] = parseFloat(data.price);
      } catch {
        // Binance unreachable for this coin: try again next run
      }
    })
  );
  return prices;
}

// Sends one alert's email. Returns 'sent', 'failed' (will retry), 'gaveUp' or 'skipped'.
async function deliver(alerts, alert, currentPrice) {
  const now = new Date();

  // Save the triggering price the first time only, and read back what's saved, so every
  // attempt (also one from an overlapping run) sends the very same email.
  const claimed = await alerts.findOneAndUpdate(
    { _id: alert._id, triggered: false },
    [{ $set: {
      crossedPrice: { $ifNull: ['$crossedPrice', currentPrice ?? null] },
      crossedAt: { $ifNull: ['$crossedAt', now] },
    } }],
    { returnDocument: 'after' }
  );
  if (!claimed) return 'skipped'; // deleted by the user, or another run already finished it

  try {
    await sendPriceAlertEmail(
      claimed.userEmail,
      {
        symbol: claimed.symbol,
        targetPrice: claimed.targetPrice,
        direction: claimed.direction,
        price: claimed.crossedPrice,
      },
      { idempotencyKey: `price-alert/${claimed._id}` }
    );
  } catch (err) {
    const giveUp = isPermanentFailure(err) || now - claimed.crossedAt >= RETRY_FOR_MS;
    console.error(
      `Price alert ${claimed._id}: email not sent (${giveUp ? 'giving up' : 'will retry'}):`,
      err.message
    );
    await alerts.updateOne(
      { _id: claimed._id },
      {
        $inc: { emailAttempts: 1 },
        $set: {
          lastEmailError: err.message,
          ...(giveUp && { triggered: true, triggeredAt: now, emailFailed: true }),
        },
      }
    );
    return giveUp ? 'gaveUp' : 'failed';
  }

  await alerts.updateOne(
    { _id: claimed._id },
    { $set: { triggered: true, triggeredAt: now, emailSentAt: now }, $unset: { lastEmailError: '' } }
  );
  return 'sent';
}

// This route is called by cron-job.org every minute.
// It is NOT protected by JWT — instead it checks a shared secret
// so only the cron service (and us) can trigger it.
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();

  const authHeader = req.headers['authorization'] || '';
  const secret = process.env.CRON_SECRET;

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { db } = await connectToDatabase();
  const alerts = db.collection('alerts');

  // All alerts that haven't been delivered yet
  const activeAlerts = await alerts.find({ triggered: false }).toArray();

  if (activeAlerts.length === 0) {
    return res.status(200).json({ checked: 0, sent: 0, failed: 0, gaveUp: 0, waiting: 0 });
  }

  // Alerts that already crossed (their email failed before) are retried first, oldest first.
  // They don't need a price, so a Binance problem can't hold them back.
  const pending = activeAlerts
    .filter((a) => a.crossedPrice != null)
    .sort((a, b) => a.crossedAt - b.crossedAt);
  const waitingForPrice = activeAlerts.filter((a) => a.crossedPrice == null);

  const prices = await fetchPrices([...new Set(waitingForPrice.map((a) => a.symbol))]);
  const newlyCrossed = waitingForPrice.filter((a) => isCrossed(a, prices[a.symbol]));

  const due = [...pending, ...newlyCrossed];
  const thisRun = due.slice(0, MAX_EMAILS_PER_RUN);

  // Send in small groups, at most EMAILS_PER_SECOND per second
  const results = [];
  for (let i = 0; i < thisRun.length; i += EMAILS_PER_SECOND) {
    const startedAt = Date.now();
    const group = thisRun.slice(i, i + EMAILS_PER_SECOND);
    results.push(
      ...(await Promise.all(
        group.map((alert) =>
          deliver(alerts, alert, prices[alert.symbol]).catch((err) => {
            // e.g. a database error: the alert is still active, so the next run tries again
            console.error(`Price alert ${alert._id}: failed:`, err);
            return 'failed';
          })
        )
      ))
    );
    if (i + EMAILS_PER_SECOND < thisRun.length) await wait(1000 - (Date.now() - startedAt));
  }

  const count = (result) => results.filter((r) => r === result).length;
  return res.status(200).json({
    checked: activeAlerts.length,
    sent: count('sent'),
    failed: count('failed'), // tried again next run
    gaveUp: count('gaveUp'),
    waiting: due.length - thisRun.length, // over the per-run cap; sent next run
  });
}
