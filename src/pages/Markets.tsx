import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Heatmap } from '../components/Heatmap';
import { News } from '../components/News';
import { Change, CoinName, FavoriteButton, LivePrice, Sparkline } from '../components/bits';
import { useStore } from '../state/store';
import type { Coin } from '../types';

const COLUMNS = {
  rank: { label: '#', get: (c: Coin) => c.market_cap_rank },
  name: { label: 'Coin', get: (c: Coin) => c.name.toLowerCase() },
  price: { label: 'Price', get: (c: Coin) => c.current_price },
  h1: { label: '1h', get: (c: Coin) => c.price_change_percentage_1h_in_currency },
  h24: { label: '24h', get: (c: Coin) => c.price_change_percentage_24h_in_currency },
  d7: { label: '7d', get: (c: Coin) => c.price_change_percentage_7d_in_currency },
  cap: { label: 'Market cap', get: (c: Coin) => c.market_cap },
  volume: { label: '24h volume', get: (c: Coin) => c.total_volume },
};
type Key = keyof typeof COLUMNS;
/** Phones show the price and the day's change; the coin page has the rest. */
const WIDE = 'hidden md:table-cell';
const onPhone = (key: Key) => key === 'name' || key === 'price' || key === 'h24';
const PAGE = 50;
const day = COLUMNS.h24.get;

/** Takes coins sorted by today's change, best first. */
function Movers({ sorted }: { sorted: Coin[] }) {
  const { priceUsd } = useStore();
  const [losers, setLosers] = useState(false);
  const coins = losers ? sorted.slice(-5).reverse() : sorted.slice(0, 5);
  return (
    <section className="panel p-4" aria-label="Biggest moves in 24 hours">
      <div className="seg mb-2">
        <button aria-pressed={!losers} onClick={() => setLosers(false)}>Top gainers</button>
        <button aria-pressed={losers} onClick={() => setLosers(true)}>Top losers</button>
      </div>
      <ul>
        {coins.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 py-1 text-sm">
            <CoinName coin={c} />
            <span className="text-right"><span className="block font-semibold"><LivePrice usd={priceUsd(c.id)} /></span><Change value={day(c)} /></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Markets() {
  const { coins, loading, favorites, priceUsd, compact } = useStore();
  const [search, setSearch] = useState('');
  const [watching, setWatching] = useState(false);
  const [sort, setSort] = useState<{ key: Key; desc: boolean }>({ key: 'rank', desc: false });
  const [shown, setShown] = useState(PAGE);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const get = COLUMNS[sort.key].get;
    return coins
      .filter((c) => (!watching || favorites.includes(c.id)) && (!q || c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q)))
      .sort((a, b) => {
        const x = get(a);
        const y = get(b);
        // Coins without a value stay at the bottom in both directions.
        if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
        return (x < y ? -1 : x > y ? 1 : 0) * (sort.desc ? -1 : 1);
      });
  }, [coins, favorites, search, watching, sort]);

  const sortBy = (key: Key) =>
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'rank' && key !== 'name' }));

  const top = coins.slice(0, 100).filter((c) => day(c) !== null);
  const moved = [...top].sort((a, b) => day(b)! - day(a)!);
  const count = (sign: number) => top.filter((c) => Math.sign(day(c)!) === sign).length;

  if (loading && !coins.length) return (
      <div className="grid gap-6" role="status" aria-label="Loading prices">
        <div className="skeleton h-9 max-w-xl" /><div className="skeleton h-[420px]" /><div className="skeleton h-11 max-w-md" /><div className="skeleton h-96" />
      </div>
    );

  return (
    <div className="grid gap-6">
      <h1>{count(1)} of the top 100 coins are up today, {count(-1)} are down</h1>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section aria-label="Market heatmap"><Heatmap coins={coins} /></section>
        <div className="grid gap-6 sm:grid-cols-2 lg:flex lg:flex-col lg:h-[640px]">
          <Movers sorted={moved} />
          <News className="max-h-[420px] lg:max-h-none lg:flex-1" />
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <input
          type="search" aria-label="Search coins" placeholder="Search by name or symbol" className="field sm:!w-72"
          value={search} onChange={(e) => { setSearch(e.target.value); setShown(PAGE); }}
        />
        <div className="seg">
          <button aria-pressed={!watching} onClick={() => setWatching(false)}>All coins</button>
          <button aria-pressed={watching} onClick={() => setWatching(true)}>Watchlist ({favorites.length})</button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-soft">
          {watching && !favorites.length ? 'Your watchlist is empty. Select the star next to any coin to add it.' : 'No coins match your search.'}
        </p>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="grid-table">
            <thead>
              <tr>
                <th><span className="sr-only">Watchlist</span></th>
                {(Object.keys(COLUMNS) as Key[]).map((key) => (
                  <th
                    key={key} className={`${key === 'name' || key === 'rank' ? 'left' : ''} ${onPhone(key) ? '' : WIDE}`}
                    aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}
                  >
                    <button className="inline-flex items-center gap-1 hover:text-ink" onClick={() => sortBy(key)}>
                      {COLUMNS[key].label}
                      {sort.key === key && (sort.desc ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
                    </button>
                  </th>
                ))}
                <th className={WIDE}>Last 7 days</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, shown).map((c) => (
                <tr key={c.id} className="hover:bg-line/30 transition-colors duration-150">
                  <td className="!px-0 !py-0"><FavoriteButton coin={c} /></td>
                  <td className={`left text-soft ${WIDE}`}>{c.market_cap_rank ?? ''}</td>
                  <td className="left"><CoinName coin={c} /></td>
                  <td className="font-semibold"><LivePrice usd={priceUsd(c.id)} /></td>
                  <td className={WIDE}><Change value={c.price_change_percentage_1h_in_currency} /></td>
                  <td><Change value={c.price_change_percentage_24h_in_currency} /></td>
                  <td className={WIDE}><Change value={c.price_change_percentage_7d_in_currency} /></td>
                  <td className={WIDE}>{compact(c.market_cap)}</td>
                  <td className={WIDE}>{compact(c.total_volume)}</td>
                  <td className={`!py-0 ${WIDE}`}><Sparkline values={c.sparkline_in_7d?.price ?? EMPTY} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > shown && (
        <button className="btn justify-self-center" onClick={() => setShown((n) => n + PAGE)}>Show 50 more</button>
      )}
    </div>
  );
}

const EMPTY: number[] = [];
