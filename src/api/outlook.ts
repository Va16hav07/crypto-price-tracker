import { getCandles, matchLivePrice, toPair } from './binance';
import { getJson } from './http';
import models from '../lib/forecast-model.json';
import { forecast, readSignals, SPECS, toBars, type ForecastModel, type Horizon, type Prediction, type Signals } from '../lib/forecast';
import type { Candle, Coin } from '../types';

export const MODELS: Record<Horizon, ForecastModel> = models;
const FIVE_MINUTES = 300;
const SOURCE_SECONDS = { '5m': FIVE_MINUTES, '15m': 900, '2h': 7200 };

export interface Outlook { signals: Signals; prediction: Prediction }

/** Null when Binance has no usable history for this coin. */
export async function getOutlook(
  coin: Pick<Coin, 'id' | 'name' | 'symbol' | 'current_price'>,
  horizon: Horizon
): Promise<Outlook | null> {
  const pair = toPair(coin.symbol);
  if (!pair) return null;
  const { source, perBar, seconds } = SPECS[horizon];
  let latest: Candle[];
  let history: Candle[];
  try {
    latest = await getCandles(pair, '5m', 1000);
    history = source === '5m' ? latest : await getCandles(pair, source, 1000);
  } catch (e) {
    // Browsers cannot read Binance's "no such pair" reply, so it looks like a lost connection.
    // If a pair that always exists loads, the connection is fine and this coin is not listed.
    if (pair === 'BTCUSDT') throw e;
    await getCandles('BTCUSDT', '5m', 1);
    return null;
  }
  const now = Date.now() / 1000;
  const last = latest.filter((c) => c.time + FIVE_MINUTES <= now).pop();
  if (!last || now - last.time > 1200 || matchLivePrice(last.close, coin.current_price) === null) return null;
  const closed = history.filter((c) => c.time + SOURCE_SECONDS[source] <= now);
  const signals = readSignals(toBars(closed, perBar));
  if (!signals) return null;
  const madeAt = last.time + FIVE_MINUTES;
  return {
    signals,
    prediction: {
      id: `${coin.id}-${horizon}-${madeAt}`, horizon, coinId: coin.id, coinName: coin.name, pair, madeAt, dueAt: madeAt + seconds,
      price: last.close, ...forecast(signals, last.close, MODELS[horizon]),
    },
  };
}

/** The exact closing price when the outlook ended, even if the app was closed at the time. */
export async function getResult(p: Prediction): Promise<number | null> {
  const open = (p.dueAt - FIVE_MINUTES) * 1000;
  const rows = await getJson<[number, string, string, string, string][]>(
    `https://data-api.binance.vision/api/v3/klines?symbol=${p.pair}&interval=5m&startTime=${open}&limit=1`, 1000
  );
  const row = rows[0];
  return row && row[0] === open ? Number(row[4]) : null;
}

export async function getMood(): Promise<string | null> {
  try {
    const r = await getJson<{ data: { value: string; value_classification: string }[] }>('https://api.alternative.me/fng/?limit=1', 1_800_000);
    return r.data[0] ? `${r.data[0].value} out of 100 (${r.data[0].value_classification})` : null;
  } catch {
    return null;
  }
}
