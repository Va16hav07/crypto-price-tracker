import { getCandles, matchLivePrice, toPair } from './binance';
import { getPriceLine } from './coingecko';
import type { Coin, History, Range } from '../types';

const WARMUP = 50;
const RANGES: Record<Range, { interval: string; count: number; days: number }> = {
  '1D': { interval: '15m', count: 96, days: 1 },
  '7D': { interval: '1h', count: 168, days: 7 },
  '30D': { interval: '4h', count: 180, days: 30 },
  '1Y': { interval: '1d', count: 365, days: 365 },
};
export const RANGE_KEYS = Object.keys(RANGES) as Range[];

/** Real candles when Binance lists the coin, otherwise CoinGecko's price line. */
export async function getHistory(coin: Pick<Coin, 'id' | 'symbol' | 'current_price'>, range: Range): Promise<History> {
  const { interval, count, days } = RANGES[range];
  const pair = toPair(coin.symbol);
  if (pair) {
    try {
      const candles = await getCandles(pair, interval, count + WARMUP);
      const last = candles[candles.length - 1];
      // Short histories mean a recent Binance listing; CoinGecko goes back further.
      if (candles.length >= count && matchLivePrice(last?.close, coin.current_price) !== null) {
        return { source: 'binance', hasCandles: true, candles, start: candles.length - count };
      }
    } catch {
      // Not listed on Binance, or Binance is unreachable: use CoinGecko below.
    }
  }
  return { source: 'coingecko', hasCandles: false, candles: await getPriceLine(coin.id, days), start: 0 };
}
