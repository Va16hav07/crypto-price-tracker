import { describe, expect, it } from 'vitest';
import { rsi, sma } from './indicators';
import { convert, formatPercent, formatPrice } from './money';
import { treemap } from './treemap';
import { isHoldings, summarize, valueOverTime } from './portfolio';
import { dueAlerts } from './alerts';
import { indexSeries, mergeHistory } from './series';
import { matchLivePrice, toPair } from '../api/binance';
import type { Candle, Holding, PriceAlert } from '../types';

const rates = { usd: 1, inr: 80, eur: 0.5 };
const lot = (o: Partial<Holding>): Holding => ({
  id: 'x', coinId: 'btc', amount: 1, price: 100, currency: 'usd', date: '2026-01-01', ...o,
});
const candle = (time: number, close: number): Candle => ({ time, open: close, high: close, low: close, close, volume: 0 });

describe('indicators', () => {
  it('averages the last n values', () => {
    expect(sma([1, 2, 3, 4], 2)).toEqual([null, 1.5, 2.5, 3.5]);
  });
  it('matches the published Wilder RSI example', () => {
    const closes = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.0];
    const out = rsi(closes);
    expect(out[13]).toBeNull();
    expect(out[14]).toBeCloseTo(70.46, 1);
    expect(out[15]).toBeCloseTo(66.25, 1);
  });
  it('is neutral when the price never moves', () => {
    expect(rsi(Array(20).fill(5))[19]).toBe(50);
  });
});

describe('money', () => {
  it('converts through dollars and refuses missing rates', () => {
    expect(convert(160, 'inr', 'eur', rates)).toBe(1);
    expect(convert(1, 'usd', 'gbp', rates)).toBeNull();
    expect(convert(7, 'gbp', 'gbp', {})).toBe(7);
  });
  it('keeps detail on tiny prices', () => {
    expect(formatPrice(0.00001234, 'usd')).toBe('$0.00001234');
    expect(formatPrice(0.99996, 'usd')).toBe('$1.0000');
    expect(formatPrice(0.9, 'usd')).toBe('$0.9000');
    expect(formatPrice(1234.5, 'usd')).toBe('$1,234.50');
    expect(formatPrice(null, 'usd')).toBe('n/a');
    expect(formatPercent(1)).toBe('+1.00%');
    expect(formatPercent(-0.001)).toBe('0.00%');
  });
});

describe('portfolio', () => {
  it('combines lots bought in different currencies', () => {
    const s = summarize([lot({}), lot({ price: 16000, currency: 'inr' })], () => 300, rates, 'usd');
    expect(s).toMatchObject({ cost: 300, value: 600, profit: 300, profitPct: 100 });
    expect(s.positions[0]!.share).toBe(1);
  });
  it('leaves unpriced coins out of the totals instead of counting a loss', () => {
    const s = summarize([lot({}), lot({ coinId: 'gone' })], (id) => (id === 'btc' ? 150 : null), rates, 'usd');
    expect(s).toMatchObject({ cost: 100, value: 150, profit: 50, unpriced: ['gone'] });
  });
  it('follows value and cost by day, and skips days without a price', () => {
    const D = 86_400;
    const start = Date.parse('2026-01-01') / 1000;
    const daily = { btc: [candle(start - D, 90), candle(start, 100), candle(start + D, 120), candle(start + 2 * D, 130)], eth: [candle(start + 2 * D, 10)] };
    const held = [lot({}), lot({ coinId: 'eth', amount: 2, price: 8, date: '2026-01-02' })];
    expect(valueOverTime(held, daily, rates, 'usd')).toEqual([
      { time: start, value: 100, cost: 100 },
      { time: start + 2 * D, value: 150, cost: 116 },
    ]);
  });
  it('rejects malformed backups', () => {
    expect(isHoldings([lot({})])).toBe(true);
    expect(isHoldings([lot({ amount: -1 })])).toBe(false);
    expect(isHoldings([null])).toBe(false);
    expect(isHoldings({})).toBe(false);
  });
});

describe('alerts', () => {
  const alert = (o: Partial<PriceAlert>): PriceAlert => ({
    id: 'a', coinId: 'btc', coinName: 'Bitcoin', direction: 'above', target: 100, currency: 'usd', ...o,
  });
  it('fires on reaching the target, once, in the alert currency', () => {
    const list = [
      alert({ id: 'hit' }),
      alert({ id: 'below', direction: 'below' }),
      alert({ id: 'inr', target: 8001, currency: 'inr' }),
      alert({ id: 'done', triggeredAt: 1 }),
    ];
    expect(dueAlerts(list, () => 100, rates).map((a) => a.id)).toEqual(['hit', 'below']);
    expect(dueAlerts(list, () => null, rates)).toEqual([]);
  });
});

describe('comparison', () => {
  it('starts every coin at zero on the shared window', () => {
    const [a, b] = indexSeries([[candle(0, 50), candle(10, 100), candle(20, 200)], [candle(10, 1), candle(20, 0.5)]], 2);
    expect(a!.map((p) => p.value)).toEqual([0, 0, 100]);
    expect(b!.map((p) => p.value)).toEqual([0, 0, -50]);
  });
});

describe('chart history', () => {
  const history = (from: number, to: number, start: number, more = true) =>
    ({ source: 'binance' as const, hasCandles: true, candles: Array.from({ length: to - from }, (_, i) => candle(from + i, to)), start, more });
  it('keeps older candles through a refresh, with no gaps or repeats', () => {
    const h = mergeHistory(history(0, 20, 12, false), history(11, 21, 2));
    expect(h.candles.map((c) => c.time)).toEqual(Array.from({ length: 21 }, (_, i) => i));
    expect(h.candles[11]!.close).toBe(21);
    expect(h.candles[h.start]!.time).toBe(13);
    expect(h.more).toBe(false);
  });
  it('starts over when the two do not overlap', () => {
    const fresh = history(30, 40, 2);
    expect(mergeHistory(history(0, 20, 5), fresh)).toBe(fresh);
  });
});

describe('heatmap', () => {
  it('fills the space exactly, in proportion, without spilling out', () => {
    const t = treemap([50, 25, 15, 10], 200, 100);
    expect(t.map((r) => Math.round(r.w * r.h))).toEqual([10000, 5000, 3000, 2000]);
    for (const r of t) {
      expect(r.x + r.w).toBeLessThanOrEqual(200.001);
      expect(r.y + r.h).toBeLessThanOrEqual(100.001);
    }
    expect(treemap([], 10, 10)).toEqual([]);
  });
});

describe('Binance pairs', () => {
  it('prices Tether in dollars and everything else in Tether', () => {
    expect(toPair('btc')).toBe('BTCUSDT');
    expect(toPair('usdt')).toBe('USDTUSD');
    expect(toPair('a-b')).toBeNull();
  });
});

describe('live price matching', () => {
  it('ignores a different coin that shares the ticker', () => {
    expect(matchLivePrice(101, 100)).toBe(101);
    expect(matchLivePrice(5, 100)).toBeNull();
    expect(matchLivePrice(undefined, 100)).toBeNull();
    expect(matchLivePrice(5, null)).toBeNull();
  });
});
