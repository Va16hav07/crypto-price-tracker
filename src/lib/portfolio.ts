import { convert } from './money';
import { CURRENCIES, type Candle, type Currency, type Holding, type Rates } from '../types';

export interface Position {
  coinId: string;
  amount: number;
  cost: number | null;
  value: number | null;
  profit: number | null;
  profitPct: number | null;
  /** Fraction of the total portfolio value, 0 to 1. */
  share: number | null;
  lots: Holding[];
}

export interface Summary {
  positions: Position[];
  value: number;
  cost: number;
  profit: number;
  profitPct: number | null;
  /** Coins left out of the totals because a price or rate is missing. */
  unpriced: string[];
}

export function summarize(
  holdings: Holding[],
  priceUsd: (coinId: string) => number | null,
  rates: Rates,
  currency: Currency
): Summary {
  const groups = new Map<string, Holding[]>();
  for (const h of holdings) groups.set(h.coinId, [...(groups.get(h.coinId) ?? []), h]);

  const positions = [...groups].map(([coinId, lots]): Position => {
    const amount = lots.reduce((s, l) => s + l.amount, 0);
    const cost = lots.reduce<number | null>((s, l) => {
      const c = convert(l.amount * l.price, l.currency, currency, rates);
      return s === null || c === null ? null : s + c;
    }, 0);
    const usd = priceUsd(coinId);
    const value = usd === null ? null : convert(amount * usd, 'usd', currency, rates);
    const profit = value === null || cost === null ? null : value - cost;
    const profitPct = profit === null || !cost ? null : (profit / cost) * 100;
    return { coinId, amount, cost, value, profit, profitPct, share: null, lots };
  });

  let value = 0;
  let cost = 0;
  const unpriced: string[] = [];
  for (const p of positions) {
    if (p.value === null || p.cost === null) unpriced.push(p.coinId);
    else {
      value += p.value;
      cost += p.cost;
    }
  }
  for (const p of positions) if (p.profit !== null && value > 0) p.share = p.value! / value;
  positions.sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  const profit = value - cost;
  return { positions, value, cost, profit, profitPct: cost ? (profit / cost) * 100 : null, unpriced };
}

export function isHolding(x: unknown): x is Holding {
  const h = x as Holding;
  return (
    !!h && typeof h === 'object' &&
    typeof h.id === 'string' && typeof h.coinId === 'string' && typeof h.date === 'string' &&
    Number.isFinite(h.amount) && h.amount > 0 &&
    Number.isFinite(h.price) && h.price >= 0 &&
    CURRENCIES.includes(h.currency)
  );
}

export const isHoldings = (x: unknown): x is Holding[] => Array.isArray(x) && x.every(isHolding);

export interface ValuePoint { time: number; value: number; cost: number }

const DAY = 86_400;

/** Daily value and money invested since the first purchase, as far back as the price history goes. */
export function valueOverTime(holdings: Holding[], daily: Record<string, Candle[]>, rates: Rates, currency: Currency): ValuePoint[] {
  const factor = convert(1, 'usd', currency, rates);
  const lots = holdings.map((h) => ({
    coinId: h.coinId, amount: h.amount, day: Date.parse(h.date) / 1000 / DAY,
    cost: convert(h.amount * h.price, h.currency, currency, rates),
  }));
  const closes = new Map(Object.entries(daily).map(([id, c]) => [id, new Map(c.map((x) => [Math.floor(x.time / DAY), x.close]))]));
  const days = [...new Set([...closes.values()].flatMap((m) => [...m.keys()]))].sort((a, b) => a - b);
  const last = new Map<string, number>();
  const out: ValuePoint[] = [];
  for (const day of days) {
    for (const [id, m] of closes) if (m.has(day)) last.set(id, m.get(day)!);
    const held = lots.filter((l) => l.day <= day);
    // A day with an unknown price or rate would look like a loss, so it is left out.
    if (!held.length || factor === null || held.some((l) => !last.has(l.coinId) || l.cost === null)) continue;
    out.push({
      time: day * DAY,
      value: held.reduce((s, l) => s + l.amount * last.get(l.coinId)! * factor, 0),
      cost: held.reduce((s, l) => s + l.cost!, 0),
    });
  }
  return out;
}
