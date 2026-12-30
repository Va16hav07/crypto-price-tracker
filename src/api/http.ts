export class ApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

const cache = new Map<string, { at: number; data: Promise<unknown> }>();

/** GET JSON, sharing one request between callers for `ttl` milliseconds. */
export function getJson<T>(url: string, ttl: number): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.data as Promise<T>;
  const data = request<T>(url);
  cache.set(url, { at: Date.now(), data });
  data.catch(() => cache.delete(url));
  return data;
}

interface Saved<T> { at: number; data: T }

/** The last reply kept in this browser, however old. */
export function readSaved<T>(url: string): Saved<T> | null {
  try {
    const saved = JSON.parse(localStorage.getItem(`cache:${url}`) ?? 'null') as Saved<T> | null;
    return saved && typeof saved.at === 'number' && saved.at <= Date.now() ? saved : null;
  } catch {
    return null;
  }
}

/**
 * Like getJson, but reloads and other tabs reuse the reply too. The free API
 * allows only a handful of requests per minute, which plain reloads can use up.
 */
export async function getSavedJson<T>(url: string, ttl: number): Promise<T> {
  const saved = readSaved<T>(url);
  if (saved && Date.now() - saved.at < ttl) return saved.data;
  const data = await getJson<T>(url, Math.min(ttl, 5_000));
  try {
    localStorage.setItem(`cache:${url}`, JSON.stringify({ at: Date.now(), data }));
  } catch {
    // Storage is full or blocked: carry on without saving.
  }
  return data;
}

async function request<T>(url: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(25_000) });
  } catch {
    // CoinGecko's rate-limit replies can lack CORS headers, which also lands here.
    throw new ApiError('Could not reach the price service. Check your connection, or wait a minute if you have been loading a lot.');
  }
  if (res.status === 429) throw new ApiError('The free price service is limiting requests. Try again in a minute.', 429);
  if (!res.ok) throw new ApiError(`The price service returned an error (${res.status}).`, res.status);
  return res.json() as Promise<T>;
}
