import axios from 'axios';

const BASE_URL = 'https://api.coingecko.com/api/v3';
const CACHE_DURATION = 60 * 1000; // 1 minute

const cache = new Map();

function isCacheValid(timestamp) {
  return Date.now() - timestamp < CACHE_DURATION;
}

async function fetchWithCache(url, fetcher) {
  const cached = cache.get(url);
  if (cached && isCacheValid(cached.timestamp)) {
    return cached.data;
  }

  const data = await fetcher();
  cache.set(url, { data, timestamp: Date.now() });
  return data;
}

export async function getCoins() {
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

export async function getCoinDetails(id) {
  return fetchWithCache(`/coins/${id}`, () =>
    axios
      .get(`${BASE_URL}/coins/${id}`, {
        params: {
          localization: false,
          tickers: true,
          market_data: true,
          community_data: false,
          developer_data: false,
          sparkline: true,
        },
      })
      .then((res) => res.data)
  );
}