import { getJson, getSavedJson, readSaved } from './http';
import { CURRENCIES, type Candle, type Coin, type Rates } from '../types';

const BASE = 'https://api.coingecko.com/api/v3';
const MARKETS =
  `${BASE}/coins/markets?vs_currency=usd&order=market_cap_desc&sparkline=true` +
  '&price_change_percentage=1h,24h,7d,30d';

const TOP = `${MARKETS}&per_page=250&page=1`;
export const getTopCoins = () => getSavedJson<Coin[]>(TOP, 45_000);
export const savedTopCoins = () => readSaved<Coin[]>(TOP);

export const getCoinsById = (ids: string[]) =>
  getJson<Coin[]>(`${MARKETS}&per_page=250&ids=${ids.map(encodeURIComponent).join(',')}`, 45_000);

export async function getRates(): Promise<Rates> {
  const { rates } = await getSavedJson<{ rates: Record<string, { value: number }> }>(`${BASE}/exchange_rates`, 3_600_000);
  const usd = rates.usd?.value;
  if (!usd) return { usd: 1 };
  return Object.fromEntries(CURRENCIES.flatMap((c) => (rates[c] ? [[c, rates[c].value / usd]] : [])));
}

export async function getDescription(id: string): Promise<string> {
  const data = await getJson<{ description?: { en?: string } }>(
    `${BASE}/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`,
    3_600_000
  );
  // Descriptions contain HTML. Keep only the text so nothing remote is injected into the page.
  return new DOMParser().parseFromString(data.description?.en ?? '', 'text/html').body.textContent?.trim() ?? '';
}

export async function getPriceLine(id: string, days: number): Promise<Candle[]> {
  const data = await getJson<{ prices: [number, number][]; total_volumes: [number, number][] }>(
    `${BASE}/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=${days}`,
    120_000
  );
  const out: Candle[] = [];
  data.prices.forEach(([ms, price], i) => {
    const time = Math.floor(ms / 1000);
    if (out.length && time <= out[out.length - 1]!.time) return;
    out.push({ time, open: price, high: price, low: price, close: price, volume: data.total_volumes[i]?.[1] ?? 0 });
  });
  return out;
}
