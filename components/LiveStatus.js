// Small status badge for the live price connection:
//   connected     → pulsing green dot + "Live"
//   not connected → amber dot + "Connecting…" (shown while the page first connects and
//                   while lib/binanceStream.js is reconnecting after a drop)
// `live` comes from useCoinsWithPrices. Labels can be customised per page.
export default function LiveStatus({ live, liveLabel = 'Live', connectingLabel = 'Connecting…' }) {
  return live ? (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-green-700 dark:text-green-400">
      <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" aria-hidden="true" />
      {liveLabel}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
      <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
      {connectingLabel}
    </span>
  );
}
