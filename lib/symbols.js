// Helpers for filtering Binance tickers into the coins we show.
// Used by /api/coins/top and /api/coins/search.

// Stablecoins and fiat tokens trade at ~$1, so they're excluded from the "Top 10" list
// even though their volume is huge. They can still be found via search
// (e.g. to track USDC holdings in the wallet).
const STABLECOINS = new Set([
  'USDC', 'FDUSD', 'TUSD', 'USDP', 'DAI', 'BUSD', 'USDE', 'PYUSD',
  'USD1', 'RLUSD', 'BFUSD', 'XUSD', 'EUR', 'EURI', 'AEUR',
]);

// Binance's old leveraged tokens are named <base><UP|DOWN|BULL|BEAR>USDT
// (BTCUPUSDT, ETHBEARUSDT). Some still report a little volume, so name them explicitly.
const LEVERAGED = /^(.+)(UP|DOWN|BULL|BEAR)USDT$/;

// "BTCUSDT" -> "BTC"
export const baseOf = (symbol) => symbol.replace(/USDT$/, '');

export const isStablecoin = (symbol) => STABLECOINS.has(baseOf(symbol));

// Only a leveraged token if <base>USDT also exists (BTCUPUSDT -> BTCUSDT).
// A plain substring check like includes('UPUSDT') also removes real coins
// such as JUPUSDT and SYRUPUSDT.
const isLeveragedToken = (symbol, allSymbols) => {
  const match = symbol.match(LEVERAGED);
  return !!match && allSymbols.has(`${match[1]}USDT`);
};

// The USDT pairs that are actually trading: drops delisted pairs (zero 24h volume)
// and leveraged tokens.
export function tradableUsdtPairs(tickers) {
  const usdt = tickers.filter((t) => t.symbol.endsWith('USDT'));
  const allSymbols = new Set(usdt.map((t) => t.symbol));
  return usdt.filter(
    (t) => parseFloat(t.quoteVolume) > 0 && !isLeveragedToken(t.symbol, allSymbols)
  );
}

// Highest 24h quote volume first
export const byQuoteVolumeDesc = (a, b) => parseFloat(b.quoteVolume) - parseFloat(a.quoteVolume);

// Ticker -> the coin shape the frontend uses, with the CoinGecko image if we have one
export const toCoin = (ticker, images) => {
  const base = baseOf(ticker.symbol);
  return {
    symbol: ticker.symbol,
    name: base,
    image: images[base.toLowerCase()] || '',
  };
};
