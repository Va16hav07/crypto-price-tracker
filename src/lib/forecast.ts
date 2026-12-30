import type { Candle } from '../types.ts';
import { rsi, sma } from './indicators.ts';

export const HORIZONS = ['1h', '4h', '1d', '7d', '30d'] as const;
export type Horizon = (typeof HORIZONS)[number];

interface HorizonSpec {
  label: string;
  /** Length in seconds. */
  seconds: number;
  /** Bars the signals are read from, and how many of them the outlook spans. */
  bar: '1h' | '4h' | '1d';
  steps: number;
  /** Short candles that are merged into those bars, so bars can end at any time. */
  source: '5m' | '15m' | '2h';
  perBar: number;
  /** Whether testing found any direction signal at all. */
  direction: boolean;
}

export const SPECS: Record<Horizon, HorizonSpec> = {
  '1h': { label: '1 hour', seconds: 3600, bar: '1h', steps: 1, source: '5m', perBar: 12, direction: true },
  '4h': { label: '4 hours', seconds: 14_400, bar: '4h', steps: 1, source: '15m', perBar: 16, direction: true },
  '1d': { label: '1 day', seconds: 86_400, bar: '1d', steps: 1, source: '2h', perBar: 12, direction: false },
  '7d': { label: '7 days', seconds: 7 * 86_400, bar: '1d', steps: 7, source: '2h', perBar: 12, direction: false },
  '30d': { label: '30 days', seconds: 30 * 86_400, bar: '1d', steps: 30, source: '2h', perBar: 12, direction: false },
};

export interface ForecastModel {
  /** Null when direction could not be predicted in testing. */
  weights: number[] | null;
  /** Half-width of the 80% range, in units of recent volatility per bar. */
  rangeWidth: number;
  /** Results on periods the model had not seen. */
  test: {
    outlooks: number;
    accuracy: number | null;
    rangeHit: number;
    /** Range result on coins that were never used for training. */
    otherCoinsRangeHit: number;
    from: string;
    to: string;
  };
}

export interface Signals {
  /** Volatility per bar as a log return. */
  volatility: number;
  rsi: number;
  /** Price relative to its 20- and 50-bar averages, in percent. */
  vsAverage20: number;
  vsAverage50: number;
  /** Last bar's volume divided by the 24-bar average. */
  volumeRatio: number;
  /** Share of the last bar's volume from buyers taking the asking price. */
  buyShare: number;
  inputs: number[];
}

/** Bars of history the signals need. */
export const MIN_BARS = 60;

/** Merges short candles into bars, the last of which ends with the newest candle. */
export function toBars(candles: Candle[], perBar: number): Candle[] {
  const out: Candle[] = [];
  for (let end = candles.length; end >= perBar; end -= perBar) {
    const g = candles.slice(end - perBar, end);
    out.push({
      time: g[0]!.time,
      open: g[0]!.open,
      high: Math.max(...g.map((c) => c.high)),
      low: Math.min(...g.map((c) => c.low)),
      close: g[g.length - 1]!.close,
      volume: g.reduce((s, c) => s + c.volume, 0),
      buyVolume: g.reduce((s, c) => s + (c.buyVolume ?? c.volume / 2), 0),
    });
  }
  return out.reverse();
}

/** Signals from the last bar, using only that bar and earlier ones. */
export function readSignals(bars: Candle[]): Signals | null {
  if (bars.length < MIN_BARS) return null;
  const recent = bars.slice(-MIN_BARS);
  const close = recent.map((c) => c.close);
  const n = close.length - 1;
  const move = (back: number) => Math.log(close[n]! / close[n - back]!);
  const returns = close.slice(1).map((c, i) => Math.log(c / close[i]!));

  // Recent bars count more, because volatility comes in clusters.
  let variance = 0;
  let total = 0;
  returns.forEach((r, i) => {
    const w = 0.94 ** (returns.length - 1 - i);
    variance += w * r * r;
    total += w;
  });
  const volatility = Math.sqrt(variance / total);
  if (!(volatility > 0)) return null;

  const last = recent[n]!;
  const averageVolume = recent.slice(-24).reduce((s, c) => s + c.volume, 0) / 24;
  const volumeRatio = averageVolume > 0 ? last.volume / averageVolume : 1;
  const buyShare = last.volume > 0 ? (last.buyVolume ?? last.volume / 2) / last.volume : 0.5;
  const strength = rsi(close)[n]!;
  const a20 = sma(close, 20)[n]!;
  const a50 = sma(close, 50)[n]!;
  const inputs = [
    1,
    move(1) / volatility,
    (move(2) - move(1)) / volatility,
    move(4) / volatility / 2,
    move(24) / volatility / 5,
    (strength - 50) / 25,
    Math.log(close[n]! / a20) / volatility / 3,
    Math.log(a20 / a50) / volatility / 4,
    Math.log(Math.max(volumeRatio, 0.01)),
    (buyShare - 0.5) * 10,
  ].map((x) => Math.max(-4, Math.min(4, x)));

  return {
    volatility, rsi: strength, volumeRatio, buyShare, inputs,
    vsAverage20: (close[n]! / a20 - 1) * 100,
    vsAverage50: (close[n]! / a50 - 1) * 100,
  };
}

export const probabilityUp = (inputs: number[], weights: number[]) =>
  1 / (1 + Math.exp(-inputs.reduce((s, x, i) => s + x * (weights[i] ?? 0), 0)));

export interface Forecast {
  /** Null for periods where direction could not be predicted. */
  up: number | null;
  low: number;
  high: number;
}

export function forecast(signals: Signals, price: number, model: ForecastModel): Forecast {
  const spread = signals.volatility * model.rangeWidth;
  return {
    up: model.weights && probabilityUp(signals.inputs, model.weights),
    low: price * Math.exp(-spread),
    high: price * Math.exp(spread),
  };
}

export interface Prediction extends Forecast {
  id: string;
  /** Missing on outlooks saved before other periods existed; those are 1 hour. */
  horizon?: Horizon;
  coinId: string;
  coinName: string;
  pair: string;
  /** Unix seconds. */
  madeAt: number;
  dueAt: number;
  /** Dollar prices when made, and at the end once known. */
  price: number;
  result?: number;
}

export const horizonOf = (p: Prediction): Horizon => p.horizon ?? '1h';

export const directionRight = (p: Prediction): boolean | null =>
  p.up === null || p.result === undefined || p.result === p.price ? null : p.up > 0.5 === p.result > p.price;

export const insideRange = (p: Prediction): boolean | null =>
  p.result === undefined ? null : p.result >= p.low && p.result <= p.high;

export interface Score {
  checked: number;
  inRange: number;
  /** Outlooks that named a direction and where the price then moved. */
  called: number;
  correct: number;
}

export function score(predictions: Prediction[]): Score {
  return {
    checked: predictions.filter((p) => p.result !== undefined).length,
    inRange: predictions.filter(insideRange).length,
    called: predictions.filter((p) => directionRight(p) !== null).length,
    correct: predictions.filter(directionRight).length,
  };
}

export const isPredictions = (x: unknown): x is Prediction[] =>
  Array.isArray(x) &&
  x.every(
    (p) =>
      !!p && typeof p.id === 'string' && typeof p.coinId === 'string' && typeof p.coinName === 'string' &&
      typeof p.pair === 'string' &&
      (p.up === null || Number.isFinite(p.up)) &&
      (p.horizon === undefined || HORIZONS.includes(p.horizon)) &&
      [p.low, p.high, p.madeAt, p.dueAt, p.price].every(Number.isFinite) &&
      (p.result === undefined || Number.isFinite(p.result))
  );
