import type { Candle, History } from '../types';

export interface Point { time: number; value: number }

/**
 * Puts several price histories on one shared time grid as % change from the first
 * shared moment, so coins from different sources and price levels are comparable.
 */
export function indexSeries(series: Candle[][], steps = 150): Point[][] {
  if (series.length === 0 || series.some((s) => s.length < 2)) return series.map(() => []);
  const from = Math.max(...series.map((s) => s[0]!.time));
  const to = Math.min(...series.map((s) => s[s.length - 1]!.time));
  if (to <= from) return series.map(() => []);
  const grid = Array.from({ length: steps + 1 }, (_, i) => Math.round(from + ((to - from) * i) / steps));
  return series.map((s) => {
    let j = 0;
    let base = 0;
    return grid.map((time, i) => {
      while (j + 1 < s.length && s[j + 1]!.time <= time) j++;
      const close = s[j]!.close;
      if (i === 0) base = close;
      return { time, value: (close / base - 1) * 100 };
    });
  });
}

/** Refreshes the newest candles and keeps older ones that were loaded by dragging back. */
export function mergeHistory(old: History, fresh: History): History {
  const from = fresh.candles[0]?.time;
  const last = old.candles[old.candles.length - 1]?.time;
  // Without an overlap there would be a hidden gap between the two.
  if (from === undefined || last === undefined || last < from || old.source !== fresh.source) return fresh;
  const kept = old.candles.filter((c) => c.time < from);
  return kept.length ? { ...fresh, candles: [...kept, ...fresh.candles], start: kept.length + fresh.start, more: old.more } : fresh;
}
