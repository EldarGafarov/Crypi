import { useState, useEffect } from 'react';
import { openBinanceStream } from '@/lib/binanceStream';

// How often collected live price updates are applied (one redraw per interval)
const PRICE_FLUSH_INTERVAL = 1000;

// Fetches the user's coin list (or top-10 for guests), loads Binance REST snapshot
// prices, then keeps prices live via WebSocket. Exposes addCoin/removeCoin which
// persist changes to /api/coins/user. `live` is true while the price stream is connected.
export function useCoinsWithPrices(user, authLoading) {
  const [coins, setCoins] = useState([]);
  const [prices, setPrices] = useState({});
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);

  // Load coin list + REST snapshot when auth state resolves.
  useEffect(() => {
    if (authLoading) return;

    const load = async () => {
      setLoading(true);

      // 1. Fetch coin list
      let coinList = [];
      if (!user) {
        const res = await fetch('/api/coins/top');
        const data = await res.json();
        coinList = data.coins || [];
      } else {
        const res = await fetch('/api/coins/user');
        const data = await res.json();

        if (data.coins && data.coins.length > 0) {
          coinList = data.coins;
        } else {
          // First visit: seed with top 10 so the page isn't empty
          const topRes = await fetch('/api/coins/top');
          const topData = await topRes.json();
          coinList = topData.coins || [];
        }
      }

      // 2. Fetch REST snapshot so prices are correct on first render.
      //    WebSocket will keep them live after this.
      if (coinList.length > 0) {
        try {
          const symbols = JSON.stringify(coinList.map((c) => c.symbol));
          const priceRes = await fetch(`https://api.binance.com/api/v3/ticker/price?symbols=${symbols}`);
          const priceData = await priceRes.json();
          const priceMap = {};
          priceData.forEach((d) => { priceMap[d.symbol] = parseFloat(d.price); });
          setPrices(priceMap);
        } catch {
          // REST failed — WebSocket will populate prices as trades arrive
        }
      }

      setCoins(coinList);
      setLoading(false);
    };

    load();
  }, [user, authLoading]);

  // Live prices, re-opened whenever the coin list changes.
  // - Uses Binance's @miniTicker stream: about one update per coin per second. (The old
  //   @trade stream sent a message for every single trade — dozens a second for BTC —
  //   and each one redrew the whole page.)
  // - Updates are collected and applied together once a second, so the page redraws at
  //   most once a second however many coins there are.
  // - openBinanceStream reconnects by itself when Binance (every 24h) or the network drops
  //   the connection; before, prices silently froze.
  useEffect(() => {
    if (coins.length === 0) return;

    let pending = {};
    const streams = coins.map((c) => `${c.symbol.toLowerCase()}@miniTicker`).join('/');
    const stop = openBinanceStream(`/stream?streams=${streams}`, {
      // Combined-stream message: { stream, data: { s: "BTCUSDT", c: "<last price>", ... } }
      onMessage: ({ data }) => {
        if (data?.s && data.c) pending[data.s] = parseFloat(data.c);
      },
      onStatusChange: setLive,
    });

    const flush = setInterval(() => {
      if (Object.keys(pending).length === 0) return;
      const updates = pending;
      pending = {};
      setPrices((prev) => ({ ...prev, ...updates }));
    }, PRICE_FLUSH_INTERVAL);

    return () => {
      stop();
      clearInterval(flush);
    };
  }, [coins]);

  const saveCoinList = async (newCoins) => {
    await fetch('/api/coins/user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ coins: newCoins }),
    });
  };

  const addCoin = async (coin) => {
    if (coins.find((c) => c.symbol === coin.symbol)) return;
    const newCoins = [...coins, coin];
    setCoins(newCoins);
    await saveCoinList(newCoins);
  };

  const removeCoin = async (symbol) => {
    const newCoins = coins.filter((c) => c.symbol !== symbol);
    setCoins(newCoins);
    await saveCoinList(newCoins);
  };

  return { coins, prices, loading, live, addCoin, removeCoin };
}
