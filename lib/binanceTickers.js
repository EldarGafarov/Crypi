import { tradableUsdtPairs, byQuoteVolumeDesc } from '@/lib/symbols';

// Binance's 24h ticker for ALL coins is a heavy request: weight 80 of the 6000 per minute
// Binance allows per IP address — and on Vercel that IP is shared. /api/coins/top and
// /api/coins/search used to download it (~3,000 coins) on every guest visit and every
// search. Now one copy is kept for a minute and shared by both routes. It only decides
// WHICH coins are listed and their order; the prices on the page come from elsewhere
// (live WebSocket), so a minute-old copy changes nothing for users.
const TICKERS_URL = 'https://api.binance.com/api/v3/ticker/24hr';
const FRESH_FOR_MS = 60 * 1000;

let pairs = null; // tradable USDT pairs, highest 24h volume first: [{ symbol, quoteVolume }]
let fetchedAt = 0;
let download = null; // the Binance request in progress, shared by every request waiting for it
let pausedUntil = 0; // after Binance says "too many requests", don't call it again before this

async function downloadPairs() {
  const res = await fetch(TICKERS_URL);

  // 429 = slow down, 418 = this IP is banned for a while. Calling again before Retry-After
  // makes Binance ban the IP for longer, so stop calling and use the saved copy meanwhile.
  if (res.status === 429 || res.status === 418) {
    const seconds = parseInt(res.headers.get('retry-after'), 10) || 60;
    pausedUntil = Date.now() + seconds * 1000;
    throw new Error(`Binance rate limit (${res.status}), not calling it for ${seconds}s`);
  }
  if (!res.ok) throw new Error(`Binance returned ${res.status}`);

  const tickers = await res.json();
  if (!Array.isArray(tickers)) throw new Error('Unexpected answer from Binance');

  pairs = tradableUsdtPairs(tickers)
    .sort(byQuoteVolumeDesc)
    .map(({ symbol, quoteVolume }) => ({ symbol, quoteVolume }));
  fetchedAt = Date.now();
  return pairs;
}

// The USDT pairs that are trading (see tradableUsdtPairs), highest volume first.
// If Binance fails, the last good copy is used; throws only if there's no copy at all.
export async function getTradablePairs() {
  if (pairs && Date.now() - fetchedAt < FRESH_FOR_MS) return pairs;

  if (Date.now() < pausedUntil) {
    if (pairs) return pairs;
    throw new Error('Binance asked us to slow down and there is no saved copy yet');
  }

  // Many visitors at the same moment -> still only one request to Binance
  download ??= downloadPairs().finally(() => { download = null; });

  try {
    return await download;
  } catch (err) {
    if (!pairs) throw err;
    console.warn(`Binance tickers failed (${err.message}); using the copy from ${Math.round((Date.now() - fetchedAt) / 1000)}s ago`);
    return pairs;
  }
}
