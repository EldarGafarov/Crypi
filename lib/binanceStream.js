// A Binance WebSocket connection that reconnects by itself.
//
// Binance closes every connection after 24 hours, and Wi-Fi drops, laptop sleep or a
// network change can kill it at any time. A plain `new WebSocket()` then just stops
// sending prices and the page silently shows stale numbers. This helper:
//   - reconnects whenever the connection closes, waiting 1s, 2s, 4s ... up to 30s
//     between attempts (so a Binance outage isn't hammered), back to 1s once it works
//   - reconnects straight away when the device comes back online, or when the tab
//     becomes visible again after the connection went quiet (e.g. after laptop sleep)
//   - reports whether it's currently connected, so the UI can say "Reconnecting..."
//
// Used by hooks/useCoinsWithPrices.js (dashboard + wallet) and components/CoinInfo.js.
// (PriceChart.js has its own reconnect logic for its candle stream.)

const BINANCE_WS = 'wss://stream.binance.com:9443';
const MAX_RETRY_DELAY = 30_000;
// If nothing arrived for this long when the tab comes back, assume the connection is dead
const QUIET_LIMIT = 60_000;

/**
 * @param {string} path  e.g. "/ws/btcusdt@ticker" or "/stream?streams=btcusdt@miniTicker/ethusdt@miniTicker"
 * @param {{ onMessage: (data: any) => void, onStatusChange?: (connected: boolean) => void }} handlers
 * @returns {() => void} stop — closes the connection for good (call it on unmount)
 */
export function openBinanceStream(path, { onMessage, onStatusChange }) {
  let ws = null;
  let stopped = false;
  let attempt = 0;
  let retryTimer = null;
  let lastMessageAt = Date.now();

  const detach = (socket) => {
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
  };

  const connect = () => {
    if (stopped) return;
    const socket = new WebSocket(BINANCE_WS + path);
    ws = socket;

    socket.onopen = () => {
      attempt = 0;
      lastMessageAt = Date.now();
      onStatusChange?.(true);
    };
    socket.onmessage = (event) => {
      lastMessageAt = Date.now();
      onMessage(JSON.parse(event.data));
    };
    // An error is always followed by a close event, which does the retry
    socket.onerror = () => {};
    socket.onclose = () => {
      onStatusChange?.(false);
      if (stopped) return;
      const delay = Math.min(MAX_RETRY_DELAY, 1000 * 2 ** attempt);
      attempt++;
      retryTimer = setTimeout(connect, delay);
    };
  };

  // Drop the current connection (if any) and open a fresh one immediately
  const reconnectNow = () => {
    if (stopped) return;
    clearTimeout(retryTimer);
    if (ws) {
      detach(ws);
      ws.close();
    }
    attempt = 0;
    onStatusChange?.(false);
    connect();
  };

  const isHealthy = () =>
    ws && ws.readyState === WebSocket.OPEN && Date.now() - lastMessageAt < QUIET_LIMIT;

  const handleOnline = () => {
    if (!isHealthy()) reconnectNow();
  };
  const handleVisible = () => {
    if (document.visibilityState === 'visible' && !isHealthy()) reconnectNow();
  };

  window.addEventListener('online', handleOnline);
  document.addEventListener('visibilitychange', handleVisible);
  connect();

  return function stop() {
    stopped = true;
    clearTimeout(retryTimer);
    window.removeEventListener('online', handleOnline);
    document.removeEventListener('visibilitychange', handleVisible);
    if (ws) {
      detach(ws);
      ws.close();
    }
  };
}
