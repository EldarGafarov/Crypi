// Shared price formatting for coin prices (dashboard cards, wallet, coin page, alerts).
//   $1,000 and up -> 2 decimals with commas   ($96,123.45)
//   $1 to $1,000  -> 2 to 4 decimals          ($145.12, $1.2345)
//   below $1      -> 4 significant digits     ($0.1523, $0.00001234)
// The significant-digit rule matters for cheap coins like PEPE or SHIB,
// which toFixed(2) would show as $0.00.
export function formatPrice(n) {
  if (n == null) return '—';
  const num = typeof n === 'number' ? n : parseFloat(n);
  if (!Number.isFinite(num)) return '—';

  if (num >= 1) {
    return `$${num.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: num >= 1000 ? 2 : 4,
    })}`;
  }

  return `$${num.toLocaleString('en-US', {
    minimumSignificantDigits: 2,
    maximumSignificantDigits: 4,
  })}`;
}
