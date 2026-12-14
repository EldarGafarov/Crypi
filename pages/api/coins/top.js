import { getCoinImages } from '@/lib/coinImages';
import { getTradablePairs } from '@/lib/binanceTickers';
import { isStablecoin, toCoin } from '@/lib/symbols';

// The top 10 USDT trading pairs on Binance by 24h quote volume, with CoinGecko images.
// Both lists are cached server-side (Binance pairs 1 minute, CoinGecko 1 hour).
// Stablecoins (USDC, FDUSD, ...) are skipped: they'd fill the list with $1.00 cards.
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();

  try {
    const [pairs, images] = await Promise.all([getTradablePairs(), getCoinImages()]);

    const top10 = pairs
      .filter((t) => !isStablecoin(t.symbol))
      .slice(0, 10)
      .map((t) => toCoin(t, images));

    return res.status(200).json({ coins: top10 });
  } catch (err) {
    console.error('Failed to fetch top coins:', err);
    return res.status(500).json({ error: 'Failed to fetch top coins' });
  }
}
