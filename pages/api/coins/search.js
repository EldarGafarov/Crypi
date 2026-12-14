import { getCoinImages } from '@/lib/coinImages';
import { getTradablePairs } from '@/lib/binanceTickers';
import { toCoin } from '@/lib/symbols';

// Searches Binance USDT pairs by a query string, with CoinGecko images.
// Results are sorted by 24h quote volume so the most popular coins appear first.
// Stablecoins are included here (unlike /api/coins/top) so users can track them.
// Uses the same 1-minute cached Binance list as /api/coins/top, so typing a search
// no longer downloads every coin from Binance.
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();

  const { q = '' } = req.query;

  try {
    const [pairs, images] = await Promise.all([getTradablePairs(), getCoinImages()]);
    const query = String(q).toUpperCase().trim();

    const results = pairs
      .filter((t) => query === '' || t.symbol.startsWith(query))
      .slice(0, 20)
      .map((t) => toCoin(t, images));

    return res.status(200).json({ coins: results });
  } catch (err) {
    console.error('Failed to search coins:', err);
    return res.status(500).json({ error: 'Failed to search coins' });
  }
}
