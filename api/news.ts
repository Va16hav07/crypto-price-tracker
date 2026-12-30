// Vercel runs this file as a small server function, because news sites do not let browsers read their feeds.
// Keep it self-contained: Vercel does not resolve imports of other project files without extensions.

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

let cached: { at: number; items: Promise<Headline[]> } | null = null;

export function loadNews(get: typeof fetch = fetch): Promise<Headline[]> {
  if (cached && Date.now() - cached.at < 4 * 60_000) return cached.items;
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

/** Recent headlines, newest first. It takes no input, so every visitor shares one cached reply. */
export async function GET(): Promise<Response> {
  const recent = (await loadNews()).filter((h) => Date.now() - h.at < 48 * 3_600_000).sort((a, b) => b.at - a.at).slice(0, 120);
  if (!recent.length) return Response.json({ error: 'The news sites could not be reached.' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  return Response.json(recent, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' } });
}
