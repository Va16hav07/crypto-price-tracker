import { describe, expect, it } from 'vitest';
import models from './forecast-model.json';
import { forecast, HORIZONS, isPredictions, readSignals, score, SPECS, toBars, type Prediction } from './forecast';
import type { Candle } from '../types';

const candle = (i: number, close: number): Candle => ({ time: i * 300, open: close, high: close + 1, low: close - 1, close, volume: 10, buyVolume: 5 });
const wave = Array.from({ length: 1000 }, (_, i) => candle(i, 100 + 5 * Math.sin(i / 40)));

describe('outlook', () => {
  it('builds bars that end with the newest candle', () => {
    const h = toBars(wave.slice(0, 30), 12);
    expect(h).toHaveLength(2);
    expect(h[1]).toMatchObject({ time: 18 * 300, close: wave[29]!.close, volume: 120, buyVolume: 60 });
  });
  it('stays modest and centers the range on the price', () => {
    const s = readSignals(toBars(wave, 12))!;
    const f = forecast(s, 100, models['1h']);
    expect(f.up).toBeGreaterThan(0.3);
    expect(f.up).toBeLessThan(0.7);
    expect(Math.sqrt(f.low * f.high)).toBeCloseTo(100, 6);
  });
  it('gives nothing without enough history or movement', () => {
    expect(readSignals(toBars(wave.slice(0, 200), 12))).toBeNull();
    expect(readSignals(Array.from({ length: 80 }, (_, i) => candle(i, 5)))).toBeNull();
  });
  it('scores direction and range, ignoring open and unchanged ones', () => {
    const p = (o: Partial<Prediction>): Prediction => ({ id: '', coinId: '', coinName: '', pair: '', madeAt: 0, dueAt: 0, price: 100, up: 0.6, low: 95, high: 105, ...o });
    expect(score([p({ result: 101 }), p({ result: 90 }), p({ up: 0.4, result: 99 }), p({}), p({ result: 100 })])).toEqual({ checked: 4, inRange: 3, called: 3, correct: 2 });
    expect(score([p({ up: null, result: 101 })])).toEqual({ checked: 1, inRange: 1, called: 0, correct: 0 });
  });
  it('widens the range with time and names a direction only where testing found one', () => {
    const s = readSignals(toBars(wave, 12))!;
    const f = HORIZONS.map((h) => forecast(s, 100, models[h]));
    expect(f.map((x) => x.up !== null)).toEqual([true, true, false, false, false]);
    expect(f[4]!.high).toBeGreaterThan(f[3]!.high);
    expect(f[3]!.high).toBeGreaterThan(f[2]!.high);
  });
  it('gets enough bars for every period from one request of 1000 candles', () => {
    for (const h of HORIZONS) expect(Math.floor(999 / SPECS[h].perBar)).toBeGreaterThanOrEqual(60);
  });
  it('still reads outlooks saved before periods existed', () => {
    const old = { id: 'a', coinId: 'b', coinName: 'B', pair: 'BUSDT', madeAt: 1, dueAt: 2, price: 1, up: 0.5, low: 1, high: 2 };
    expect(isPredictions([old, { ...old, horizon: '7d', up: null }])).toBe(true);
    expect(isPredictions([{ ...old, horizon: '2h' }])).toBe(false);
  });
});
