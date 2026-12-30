/**
 * Rebuilds src/lib/forecast-model.json from Binance's free price history.
 * Run: npm run train
 *
 * Results come from walking forward through time: each stretch is predicted by a
 * model built only from earlier data. The saved model is then built from all of it.
 */
import { writeFileSync } from 'node:fs';
import { HORIZONS, MIN_BARS, probabilityUp, readSignals, SPECS, type ForecastModel, type Horizon } from '../src/lib/forecast.ts';
import type { Candle } from '../src/types.ts';

const pairs = (s: string) => s.split(' ').map((x) => `${x}USDT`);
const TRAINING = pairs('BTC ETH SOL XRP DOGE BNB ADA LINK');
const OTHERS = pairs('AVAX LTC DOT UNI NEAR TRX SHIB PEPE');
const PAGES = { '1h': 18, '4h': 12, '1d': 3 };
const SECONDS = { '1h': 3600, '4h': 14_400, '1d': 86_400 };
type Bar = keyof typeof PAGES;

let active = 0;
const waiting: (() => void)[] = [];
async function limited<T>(work: () => Promise<T>): Promise<T> {
  if (active >= 12) await new Promise<void>((r) => waiting.push(r));
  else active++;
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

async function page(pair: string, bar: Bar, k: number): Promise<Candle[]> {
  const size = SECONDS[bar] * 1000;
  const end = Math.floor(Date.now() / size) * size - k * 1000 * size - 1;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${pair}&interval=${bar}&limit=1000&endTime=${end}`, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return ((await res.json()) as (string | number)[][]).map((r) => ({
        time: Number(r[0]) / 1000, open: Number(r[1]), high: Number(r[2]), low: Number(r[3]),
        close: Number(r[4]), volume: Number(r[7]), buyVolume: Number(r[10]),
      }));
    } catch (e) {
      if (attempt === 3) throw e;
    }
  }
}

interface Row { time: number; x: number[]; up: number; moved: boolean; size: number }

function rowsFrom(history: Candle[][], steps: number): Row[] {
  const rows: Row[] = [];
  for (const c of history) {
    for (let i = MIN_BARS - 1; i + steps < c.length; i++) {
      const s = readSignals(c.slice(i - MIN_BARS + 1, i + 1));
      const r = Math.log(c[i + steps]!.close / c[i]!.close);
      if (s) rows.push({ time: c[i]!.time, x: s.inputs, up: r > 0 ? 1 : 0, moved: r !== 0, size: Math.abs(r) / s.volatility });
    }
  }
  return rows.sort((a, b) => a.time - b.time);
}

/** Strong regularization: the signals are weak, so large weights would be noise. */
function fitWeights(rows: Row[]): number[] {
  const stride = Math.max(1, Math.floor(rows.length / 20_000));
  const used = rows.filter((r, i) => i % stride === 0 && r.moved);
  const w = Array<number>(10).fill(0);
  for (let step = 0; step < 200; step++) {
    const g = w.map(() => 0);
    for (const r of used) {
      const e = probabilityUp(r.x, w) - r.up;
      for (let j = 0; j < w.length; j++) g[j]! += e * r.x[j]!;
    }
    for (let j = 0; j < w.length; j++) w[j]! -= 0.2 * (g[j]! / used.length + 0.02 * w[j]!);
  }
  return w;
}

function fitWidth(rows: Row[]): number {
  const sizes = rows.map((r) => r.size).sort((a, b) => a - b);
  return sizes[Math.floor(sizes.length * 0.8)]!;
}

const share = (hits: number, total: number) => Number((hits / total).toFixed(3));
const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);

const history = Object.fromEntries(await Promise.all((Object.keys(PAGES) as Bar[]).map(async (bar) => {
  const load = (list: string[]) => Promise.all(list.map(async (pair) =>
    (await Promise.all(Array.from({ length: PAGES[bar] }, (_, k) => limited(() => page(pair, bar, k))))).reverse().flat()));
  return [bar, { training: await load(TRAINING), others: await load(OTHERS) }];
}))) as Record<Bar, { training: Candle[][]; others: Candle[][] }>;

const models = {} as Record<Horizon, ForecastModel>;
for (const horizon of HORIZONS) {
  const spec = SPECS[horizon];
  const rows = rowsFrom(history[spec.bar].training, spec.steps);
  const others = rowsFrom(history[spec.bar].others, spec.steps);
  const first = rows[0]!.time;
  const last = rows[rows.length - 1]!.time;
  const start = first + (last - first) * 0.4;
  const length = (last - start) / 8;
  let tested = 0, inside = 0, moved = 0, right = 0, otherTested = 0, otherInside = 0;
  for (let k = 0; k < 8; k++) {
    const from = start + k * length;
    const until = k === 7 ? Infinity : from + length;
    // Leave out rows whose outcome was not yet known when the test stretch began.
    const known = rows.filter((r) => r.time + spec.seconds + SECONDS[spec.bar] <= from);
    const width = fitWidth(known);
    const weights = spec.direction ? fitWeights(known) : null;
    const within = (r: Row) => r.time >= from && r.time < until;
    for (const r of rows.filter(within)) {
      tested++;
      if (r.size <= width) inside++;
      if (weights && r.moved) {
        moved++;
        if (probabilityUp(r.x, weights) > 0.5 === (r.up === 1)) right++;
      }
    }
    for (const r of others.filter(within)) {
      otherTested++;
      if (r.size <= width) otherInside++;
    }
  }
  models[horizon] = {
    weights: spec.direction ? fitWeights(rows).map((w) => Number(w.toFixed(5))) : null,
    rangeWidth: Number(fitWidth(rows).toFixed(3)),
    test: {
      outlooks: tested, accuracy: moved ? share(right, moved) : null, rangeHit: share(inside, tested),
      otherCoinsRangeHit: share(otherInside, otherTested), from: day(start), to: day(last),
    },
  };
}
console.table(Object.fromEntries(HORIZONS.map((h) => [h, { rangeWidth: models[h].rangeWidth, ...models[h].test }])));
writeFileSync(new URL('../src/lib/forecast-model.json', import.meta.url), JSON.stringify(models, null, 2) + '\n');
