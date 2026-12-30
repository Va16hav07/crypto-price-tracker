import { getJson } from './http';
import type { Candle } from '../types';

const REST = 'https://data-api.binance.vision/api/v3';
const STREAM = 'wss://data-stream.binance.vision/stream';

/** Binance pair for a ticker, or null when the ticker cannot be one. */
export function toPair(symbol: string): string | null {
  const s = symbol.toUpperCase();
  // Other coins are priced in Tether, so Tether itself needs its dollar pair.
  if (s === 'USDT') return 'USDTUSD';
  return /^[A-Z0-9]{1,15}$/.test(s) ? `${s}USDT` : null;
}

/**
 * Different coins can share a ticker. A Binance price only counts when it is
 * within 10% of CoinGecko's price for the coin we mean.
 */
export function matchLivePrice(live: number | undefined, reference: number | null): number | null {
  if (!live || !reference) return null;
  return Math.abs(live / reference - 1) <= 0.1 ? live : null;
}

type Kline = [number, string, string, string, string, string, number, string, number, string, string, ...unknown[]];

/** The latest candles, or the ones just before a time in Unix seconds. */
export async function getCandles(pair: string, interval: string, limit: number, before?: number): Promise<Candle[]> {
  const rows = await getJson<Kline[]>(`${REST}/klines?symbol=${pair}&interval=${interval}&limit=${limit}${before ? `&endTime=${before * 1000 - 1}` : ''}`, 30_000);
  return rows.map((k) => ({
    time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[7], buyVolume: +k[10],
  }));
}

/** Streams last prices, reconnecting on its own. Returns a function that stops it. */
export function streamPrices(
  pairs: string[],
  onPrices: (batch: Record<string, number>) => void,
  onStatus: (connected: boolean) => void
): () => void {
  let socket: WebSocket | null = null;
  let stopped = false;
  let attempts = 0;
  let lastMessage = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let batch: Record<string, number> = {};
  const url = `${STREAM}?streams=${pairs.map((p) => `${p.toLowerCase()}@miniTicker`).join('/')}`;

  const connect = () => {
    lastMessage = Date.now();
    const ws = new WebSocket(url);
    socket = ws;
    let ended = false;
    ws.onmessage = (e) => {
      if (stopped || ended) return;
      const { data } = JSON.parse(e.data as string) as { data?: { s: string; c: string } };
      if (!data) return;
      lastMessage = Date.now();
      attempts = 0;
      batch[data.s] = +data.c;
    };
    const end = () => {
      if (stopped || ended) return;
      ended = true;
      batch = {};
      onStatus(false);
      retry = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempts++));
    };
    ws.onclose = end;
    ws.addEventListener('stale', end);
  };

  // Hand prices to React once a second rather than on every tick.
  const flush = setInterval(() => {
    if (Object.keys(batch).length) {
      onPrices(batch);
      onStatus(true);
      batch = {};
    } else if (socket && socket.readyState <= WebSocket.OPEN && Date.now() - lastMessage > 30_000) {
      // A dead connection may never report closing, so give up on it here.
      const dead = socket;
      dead.dispatchEvent(new Event('stale'));
      dead.close();
    }
  }, 1000);

  connect();
  return () => {
    stopped = true;
    clearInterval(flush);
    clearTimeout(retry);
    socket?.close();
  };
}
