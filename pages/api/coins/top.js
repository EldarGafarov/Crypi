import { getCoinImages } from '@/lib/coinImages';
import { tradableUsdtPairs, isStablecoin, byQuoteVolumeDesc, toCoin } from '@/lib/symbols';

// Fetches the top 10 USDT trading pairs from Binance sorted by 24h quote volume,
// enriched with real coin images from CoinGecko (cached server-side for 1 hour).
// Stablecoins (USDC, FDUSD, ...) are skipped: they'd fill the list with $1.00 cards.
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();

  try {
    const [tickerRes, images] = await Promise.all([
      fetch('https://api.binance.com/api/v3/ticker/24hr'),
      getCoinImages(),
    ]);

    const tickers = await tickerRes.json();

    const top10 = tradableUsdtPairs(tickers)
      .filter((t) => !isStablecoin(t.symbol))
      .sort(byQuoteVolumeDesc)
      .slice(0, 10)
      .map((t) => toCoin(t, images));

    return res.status(200).json({ coins: top10 });
  } catch (err) {
    console.error('Failed to fetch top coins:', err);
    return res.status(500).json({ error: 'Failed to fetch top coins' });
  }
}
