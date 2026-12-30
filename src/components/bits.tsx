import { memo, useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatPercent } from '../lib/money';
import { useStore } from '../state/store';
import type { Coin } from '../types';

export function Change({ value }: { value: number | null | undefined }) {
  if (value == null) return <span className="text-soft">n/a</span>;
  if (Math.abs(value) < 0.005) return <span className="text-soft">0.00%</span>;
  const up = value > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span className={`inline-flex align-bottom items-center gap-0.5 ${up ? 'text-up' : 'text-down'}`}>
      <Icon size={14} aria-hidden />
      {formatPercent(value)}
    </span>
  );
}

/** A price that briefly turns green or red when it moves. */
export function LivePrice({ usd }: { usd: number | null }) {
  const { price } = useStore();
  const el = useRef<HTMLSpanElement>(null);
  const last = useRef(usd);
  useEffect(() => {
    if (usd !== null && last.current !== null && usd !== last.current) {
      el.current?.animate([{ color: `rgb(var(--${usd > last.current ? 'up' : 'down'}))` }, {}], 900);
    }
    last.current = usd;
  }, [usd]);
  return <span ref={el}>{price(usd)}</span>;
}

export function CoinName({ coin }: { coin: Coin }) {
  return (
    <Link to={`/coin/${coin.id}`} className="inline-flex align-middle items-center gap-2 sm:gap-2.5 hover:text-accent">
      <img src={coin.image} alt="" width={28} height={28} loading="lazy" className="w-7 h-7 rounded-full bg-line" />
      <span className="sm:inline-flex sm:gap-2.5">
        <span className="block font-semibold max-w-20 sm:max-w-40 truncate">{coin.name}</span>
        <span className="block text-soft">{coin.symbol.toUpperCase()}</span>
      </span>
    </Link>
  );
}

export function FavoriteButton({ coin }: { coin: Coin }) {
  const { favorites, toggleFavorite } = useStore();
  const on = favorites.includes(coin.id);
  return (
    <button
      className="icon-btn"
      aria-pressed={on}
      aria-label={`${on ? 'Remove' : 'Add'} ${coin.name} ${on ? 'from' : 'to'} watchlist`}
      onClick={() => toggleFavorite(coin.id)}
    >
      <Star size={18} className={on ? 'fill-current text-accent' : ''} />
    </button>
  );
}

export const Sparkline = memo(function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const points = values
    .filter((_, i) => i % 4 === 0 || i === values.length - 1)
    .map((v, i, a) => `${((i / (a.length - 1)) * 96 + 2).toFixed(1)},${(26 - ((v - min) / span) * 22).toFixed(1)}`)
    .join(' ');
  return (
    <svg width="100" height="28" aria-hidden className="inline-block text-soft">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
});

export function CoinPicker({ value, onChange, id, exclude = [] }: {
  value: string; onChange: (coinId: string) => void; id: string; exclude?: string[];
}) {
  const { coins } = useStore();
  return (
    <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)} required>
      <option value="">Choose a coin</option>
      {coins.filter((c) => c.id === value || !exclude.includes(c.id)).map((c) => (
        <option key={c.id} value={c.id}>{c.name} ({c.symbol.toUpperCase()})</option>
      ))}
    </select>
  );
}
