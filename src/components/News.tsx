import { useEffect, useState } from 'react';
import { getNews, splitNews, type Headline } from '../api/news';
import type { Coin } from '../types';

const MINUTE = 60_000;

function ago(at: number) {
  const minutes = Math.max(0, Math.floor((Date.now() - at) / MINUTE));
  if (minutes < 1) return 'just now';
  return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)}h ago`;
}

function List({ items }: { items: Headline[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((s) => (
        <li key={s.url}>
          <a href={s.url} target="_blank" rel="noreferrer" className="group block py-3">
            <span className="block font-semibold leading-snug group-hover:text-accent group-hover:underline">{s.title}</span>
            <span className="block text-sm text-soft mt-1">{s.source}, {ago(s.at)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Headlines about one coin and then the market, or only the market without a coin. */
export function News({ coin, className = '' }: { coin?: Coin; className?: string }) {
  const [all, setAll] = useState<Headline[] | null>(null);
  const [failed, setFailed] = useState(false);
  const name = coin?.name;
  const stories = all && splitNews(all, { name: name ?? '', symbol: coin?.symbol ?? '' }, Date.now());

  useEffect(() => {
    let current = true;
    const load = () =>
      getNews()
        .then((s) => { if (current) { setAll(s); setFailed(false); } })
        .catch(() => current && setFailed(true));
    void load();
    // The server decides when to ask the news sites again, so this is cheap.
    const timer = setInterval(() => void load(), MINUTE);
    return () => { current = false; clearInterval(timer); };
  }, []);

  return (
    <section className={`panel p-4 flex flex-col min-h-0 ${className}`} aria-label="News">
      <h2>{name ? `${name} news` : 'Latest news'}</h2>
      <p className="text-sm text-soft mb-1">Checked every 5 minutes</p>
      {stories ? (
        <div className="overflow-y-auto min-h-0 -mr-2 pr-2">
          {name && (stories.own.length ? <List items={stories.own} /> : <p className="py-3">No stories about {name} in the last 2 days.</p>)}
          {name && stories.other.length > 0 && <h3 className="font-bold mt-3 pt-3 border-t border-line">Market news</h3>}
          <List items={stories.other} />
        </div>
      ) : failed ? (
        <p role="alert" className="py-3">News could not be loaded. Check your connection. It tries again every minute.</p>
      ) : <div className="skeleton h-48 mt-2" role="status" aria-label="Loading news" />}
    </section>
  );
}
