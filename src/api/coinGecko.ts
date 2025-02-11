import axios from 'axios';
import { Coin, CoinDetail } from '../types';

const BASE_URL = 'https://api.coingecko.com/api/v3';
const CACHE_DURATION = 60 * 1000; // 1 minute

interface CacheItem<T> {
  data: T;
  timestamp: number;
}

const cache: Map<string, CacheItem<any>> = new Map();

function isCacheValid(timestamp: number): boolean {
  return Date.now() - timestamp < CACHE_DURATION;
}

async function fetchWithCache<T>(
  url: string,
  fetcher: () => Promise<T>
): Promise<T> {
  const cached = cache.get(url);
  if (cached && isCacheValid(cached.timestamp)) {
    return cached.data;
  }

  const data = await fetcher();
  cache.set(url, { data, timestamp: Date.now() });
  return data;
}

export async function getCoins(): Promise<Coin[]> {
  return fetchWithCache('/coins/markets', () =>
    axios
      .get(`${BASE_URL}/coins/markets`, {
        params: {
          vs_currency: 'usd',
          order: 'market_cap_desc',
          per_page: 100,
          sparkline: false,
        },
      })
      .then((res) => res.data)
  );
}

export async function getCoinDetails(id: string): Promise<CoinDetail> {
  return fetchWithCache(`/coins/${id}`, () =>
    axios
      .get(`${BASE_URL}/coins/${id}`, {
        params: {
          localization: false,
          tickers: false,
          market_data: true,
          community_data: false,
          developer_data: false,
        },
      })
      .then((res) => res.data)
  );
}