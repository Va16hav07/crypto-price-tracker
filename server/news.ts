export interface Headline {
  title: string;
  summary: string;
  url: string;
  source: string;
  /** Unix milliseconds. */
  at: number;
}

const FEEDS = [
  ['Cointelegraph', 'https://cointelegraph.com/rss'],
  ['Decrypt', 'https://decrypt.co/feed'],
  ['The Block', 'https://www.theblock.co/rss.xml'],
  ['Bitcoin Magazine', 'https://bitcoinmagazine.com/feed'],
] as const;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, e: string) => {
    if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? whole;
    const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });

function field(item: string, tag: string): string {
  const raw = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'))?.[1] ?? '';
  const text = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // Feeds escape HTML inside descriptions, so decode, drop tags, then decode what was left.
  return decode(decode(text).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export function parseFeed(xml: string, source: string): Headline[] {
  return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []).flatMap((item) => {
    const title = field(item, 'title').slice(0, 250);
    const url = field(item, 'link');
    const at = Date.parse(field(item, 'pubDate'));
    if (!title || !/^https:\/\//.test(url) || Number.isNaN(at)) return [];
    return [{ title, summary: field(item, 'description').slice(0, 400), url, source, at }];
  });
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Recent headlines about the coin first, then general market news. */
export function pickNews(all: Headline[], coin: { name: string; symbol: string }, now: number): Headline[] {
  const names = [coin.name, coin.symbol.toUpperCase()].filter((s) => s.length >= 3).map(escape);
  // Case matters: "NEAR" is a coin, "near" is a word.
  const about = names.length ? new RegExp(`(?<![\\w])(?:${names.join('|')})(?![\\w])`) : null;
  const recent = all.filter((h) => now - h.at < 48 * 3_600_000).sort((a, b) => b.at - a.at);
  const own = recent.filter((h) => about?.test(`${h.title} ${h.summary}`)).slice(0, 12);
  const other = recent.filter((h) => !own.includes(h)).slice(0, 10);
  return [...own, ...other];
}

let cached: { at: number; items: Promise<Headline[]> } | null = null;

export function loadNews(get: typeof fetch = fetch): Promise<Headline[]> {
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.items;
  const items = Promise.allSettled(
    FEEDS.map(async ([name, url]) => {
      const res = await get(url, { signal: AbortSignal.timeout(12_000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RSS reader)' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseFeed(await res.text(), name);
    })
  ).then((results) => {
    const found = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    if (!found.length) cached = null;
    return found;
  });
  cached = { at: Date.now(), items };
  return items;
}
