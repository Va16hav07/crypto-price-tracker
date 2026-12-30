import { useEffect, useState } from 'react';
import { ArrowLeft, Bell, Share2, Wallet } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { getDescription } from '../api/coingecko';
import { getHistory, RANGE_KEYS } from '../api/history';
import { Change, FavoriteButton, LivePrice } from '../components/bits';
import { Outlook } from '../components/Outlook';
import { PriceChart } from '../components/charts';
import { convert, formatCompact } from '../lib/money';
import { useStore } from '../state/store';
import type { Coin, History, Range } from '../types';

export default function CoinPage() {
  const { id = '' } = useParams();
  const { coinById, need, unknown, loading, error } = useStore();
  const coin = coinById.get(id);

  useEffect(() => {
    if (!loading && !coin) need(id);
  }, [loading, coin, need, id]);

  if (coin) return <Details key={coin.id} coin={coin} />;
  if (!unknown.includes(id)) {
    return error ? <Link to="/" className="underline">Back to all coins</Link> : <p className="text-soft">Loading coin...</p>;
  }
  return <p>No coin called "{id}" was found. <Link to="/" className="underline">See all coins</Link></p>;
}

function Details({ coin }: { coin: Coin }) {
  const { priceUsd, price, compact, currency, rates, toast } = useStore();
  const [range, setRange] = useState<Range>('7D');
  const [candles, setCandles] = useState(true);
  const [averages, setAverages] = useState(true);
  const [showRsi, setShowRsi] = useState(false);
  const [loaded, setLoaded] = useState<{ range: Range; history?: History; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [about, setAbout] = useState('');
  const [open, setOpen] = useState(false);

  const { id, symbol } = coin;
  const hasPrice = coin.current_price !== null;
  const reference = priceUsd(id);

  useEffect(() => {
    let current = true;
    const load = () =>
      getHistory({ id, symbol, current_price: coin.current_price }, range)
        .then((history) => current && setLoaded({ range, history }))
        // A failed refresh keeps the chart that is already on screen.
        .catch((e: Error) => current && setLoaded((l) => (l?.range === range && l.history ? l : { range, error: e.message })));
    void load();
    const timer = setInterval(() => void load(), 120_000);
    return () => {
      current = false;
      clearInterval(timer);
    };
    // The reference price only sanity-checks the source; a new price must not reload the chart.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, symbol, hasPrice, range, attempt]);

  useEffect(() => {
    let current = true;
    getDescription(id).then((t) => current && setAbout(t)).catch(() => undefined);
    return () => { current = false; };
  }, [id]);

  const title = `${price(reference)} ${coin.name}`;
  useEffect(() => { document.title = title; }, [title]);

  const share = async () => {
    const data = { title: `${coin.name} price`, text: `${coin.name} is at ${price(reference)}`, url: location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(data.url);
        toast('Link copied');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Could not share. Copy the address from your browser instead.');
    }
  };

  const factor = convert(1, 'usd', currency, rates) ?? 1;
  const view = loaded?.range === range ? loaded : null;
  const supply = (v: number | null) => (v === null ? 'n/a' : `${formatCompact(v)} ${symbol.toUpperCase()}`);
  const stats: [string, string][] = [
    ['Market cap', compact(coin.market_cap)],
    ['24h volume', compact(coin.total_volume)],
    ['24h low', price(coin.low_24h)],
    ['24h high', price(coin.high_24h)],
    ['In circulation', supply(coin.circulating_supply)],
    ['Maximum supply', coin.max_supply === null ? 'No limit listed' : supply(coin.max_supply)],
    ['All-time high', price(coin.ath)],
    ['Rank', coin.market_cap_rank ? `#${coin.market_cap_rank}` : 'n/a'],
  ];

  return (
    <div className="grid gap-6">
      <Link to="/" className="inline-flex items-center gap-1.5 text-soft hover:text-ink justify-self-start"><ArrowLeft size={16} /> All coins</Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <img src={coin.image} alt="" className="w-14 h-14 rounded-full bg-line" />
          <div>
            <h1>{coin.name} <span className="font-normal text-soft">{symbol.toUpperCase()}</span></h1>
            <p className="text-4xl font-bold tracking-tight" data-testid="price"><LivePrice usd={reference} /></p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FavoriteButton coin={coin} />
          <Link className="btn max-sm:[&>svg]:hidden" to={`/alerts?coin=${id}`}><Bell size={16} /> Set alert</Link>
          <Link className="btn max-sm:[&>svg]:hidden" to={`/portfolio?coin=${id}`}><Wallet size={16} /> Add purchase</Link>
          <button className="icon-btn" aria-label={`Share ${coin.name}`} onClick={() => void share()}><Share2 size={18} /></button>
        </div>
      </div>

      <dl className="flex flex-wrap gap-x-8 gap-y-2">
        {([['1 hour', coin.price_change_percentage_1h_in_currency], ['24 hours', coin.price_change_percentage_24h_in_currency],
          ['7 days', coin.price_change_percentage_7d_in_currency], ['30 days', coin.price_change_percentage_30d_in_currency]] as const).map(([l, v]) => (
          <div key={l} className="flex gap-2"><dt className="text-soft">{l}</dt><dd className="font-semibold"><Change value={v} /></dd></div>
        ))}
      </dl>

      <section className="panel p-4" aria-label="Price chart">
        <div className="flex flex-wrap gap-3 mb-3">
          <div className="seg">
            {RANGE_KEYS.map((r) => <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{r}</button>)}
          </div>
          {view?.history?.hasCandles && (
            <div className="seg">
              <button aria-pressed={candles} onClick={() => setCandles(true)}>Candles</button>
              <button aria-pressed={!candles} onClick={() => setCandles(false)}>Line</button>
            </div>
          )}
          <label className="inline-flex items-center gap-2 text-sm min-h-10"><input type="checkbox" checked={averages} onChange={(e) => setAverages(e.target.checked)} /> Moving averages</label>
          <label className="inline-flex items-center gap-2 text-sm min-h-10"><input type="checkbox" checked={showRsi} onChange={(e) => setShowRsi(e.target.checked)} /> RSI</label>
        </div>
        {view?.history ? (
          <PriceChart
            history={view.history} latest={reference === null ? null : reference * factor} factor={factor} currency={currency}
            candles={candles} averages={averages} showRsi={showRsi}
          />
        ) : view?.error ? (
          <div className="h-[408px] grid place-content-center gap-3 text-center">
            <p>{view.error}</p>
            <button className="btn justify-self-center" onClick={() => { setLoaded(null); setAttempt((n) => n + 1); }}>Try again</button>
          </div>
        ) : <div className="skeleton h-[408px]" role="status" aria-label="Loading chart" />}
        {view?.history && (
          <p className="text-sm text-soft mt-3">
            {view.history.source === 'binance' ? 'Chart from Binance.' : 'Chart from CoinGecko, which provides a price line only.'}
            {currency !== 'usd' && ` Past prices are converted at today's ${currency.toUpperCase()} rate.`}
          </p>
        )}
      </section>

      <Outlook coin={coin} />

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-4">
        {stats.map(([l, v]) => <div key={l}><dt className="text-sm text-soft">{l}</dt><dd className="font-semibold">{v}</dd></div>)}
      </dl>

      {about && (
        <section>
          <h2 className="mb-2">About {coin.name}</h2>
          <p className={`max-w-prose whitespace-pre-line leading-relaxed ${open ? '' : 'line-clamp-4'}`}>{about}</p>
          {about.length > 300 && <button className="text-accent mt-1 min-h-10" onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>}
        </section>
      )}
    </div>
  );
}
