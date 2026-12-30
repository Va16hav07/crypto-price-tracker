import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatPercent } from '../lib/money';
import type { Coin } from '../types';

const LIMIT = 10;

/** The top 100 coins as bars above or below a zero line: the day's market at a glance. */
export function Breadth({ coins }: { coins: Coin[] }) {
  const navigate = useNavigate();
  const [active, setActive] = useState<Coin | null>(null);
  const all = coins.slice(0, 100);
  const top = all.filter((c) => c.price_change_percentage_24h_in_currency !== null);
  if (!top.length) return null;
  const up = top.filter((c) => c.price_change_percentage_24h_in_currency! > 0).length;
  const down = top.filter((c) => c.price_change_percentage_24h_in_currency! < 0).length;

  return (
    <section aria-label="Market today">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 mb-3">
        <h1>{up} of the top {all.length} coins are up today, {down} are down</h1>
        <p className="text-sm text-soft min-h-5">
          {active ? (
            <><span className="font-semibold text-ink">{active.name}</span> {formatPercent(active.price_change_percentage_24h_in_currency)}</>
          ) : 'Largest coin on the left. Bars stop at 10%.'}
        </p>
      </div>
      <div className="flex h-36" onMouseLeave={() => setActive(null)} aria-hidden>
        {top.map((c) => {
          const v = c.price_change_percentage_24h_in_currency!;
          const h = Math.max(1.5, (Math.min(Math.abs(v), LIMIT) / LIMIT) * 50);
          return (
            <div
              key={c.id}
              className={`relative flex-1 cursor-pointer ${active?.id === c.id ? 'bg-line/60' : ''}`}
              onMouseEnter={() => setActive(c)}
              onClick={() => navigate(`/coin/${c.id}`)}
            >
              <div
                className={`absolute inset-x-px ${v >= 0 ? 'bg-up rounded-t-sm' : 'bg-down rounded-b-sm'}`}
                style={v >= 0 ? { bottom: '50%', height: `${h}%` } : { top: '50%', height: `${h}%` }}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
