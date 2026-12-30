import type { Headline } from '../../api/news';

export type { Headline };

export async function getNews(): Promise<Headline[]> {
  const res = await fetch('/api/news', { signal: AbortSignal.timeout(30_000) }).catch(() => null);
  // A plain static host answers unknown paths with the page itself.
  if (!res?.ok || !res.headers.get('content-type')?.includes('json')) throw new Error('The news could not be loaded. Try again in a minute.');
  return res.json() as Promise<Headline[]>;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Recent headlines, newest first: those about the coin, and general market news. */
export function splitNews(all: Headline[], coin: { name: string; symbol: string }, now: number): { own: Headline[]; other: Headline[] } {
  const names = [coin.name, coin.symbol.toUpperCase()].filter((s) => s.length >= 3).map(escape);
  // Case matters: "NEAR" is a coin, "near" is a word.
  const about = names.length ? new RegExp(`(?<![\\w])(?:${names.join('|')})(?![\\w])`) : null;
  const recent = all.filter((h) => now - h.at < 48 * 3_600_000).sort((a, b) => b.at - a.at);
  const own = recent.filter((h) => about?.test(`${h.title} ${h.summary}`)).slice(0, 12);
  const other = recent.filter((h) => !own.includes(h)).slice(0, 10);
  return { own, other };
}

export function pickNews(...args: Parameters<typeof splitNews>): Headline[] {
  const { own, other } = splitNews(...args);
  return [...own, ...other];
}
