import { getCoinImages } from '@/lib/coinImages';
import { tradableUsdtPairs, byQuoteVolumeDesc, toCoin } from '@/lib/symbols';

// Searches Binance USDT pairs by a query string, enriched with CoinGecko images.
// Results are sorted by 24h quote volume so the most popular coins appear first.
// Stablecoins are included here (unlike /api/coins/top) so users can track them.
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();

  const { q = '' } = req.query;

  try {
    const [tickerRes, images] = await Promise.all([
      fetch('https://api.binance.com/api/v3/ticker/24hr'),
      getCoinImages(),
    ]);

    const tickers = await tickerRes.json();
    const query = q.toUpperCase().trim();

    const results = tradableUsdtPairs(tickers)
      .filter((t) => query === '' || t.symbol.startsWith(query))
      .sort(byQuoteVolumeDesc)
      .slice(0, 20)
      .map((t) => toCoin(t, images));

    return res.status(200).json({ coins: results });
  } catch (err) {
    console.error('Failed to search coins:', err);
    return res.status(500).json({ error: 'Failed to search coins' });
  }
}
