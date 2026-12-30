import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatPercent } from '../lib/money';
import { treemap } from '../lib/treemap';
import type { Coin } from '../types';

const FULL_COLOR_AT = 6;
const change = (c: Coin) => c.price_change_percentage_24h_in_currency;
/** Coins pinned to a dollar never move, so they would only add gray tiles. */
const isStable = (c: Coin) => Math.abs((c.current_price ?? 0) - 1) < 0.03 && Math.abs(change(c) ?? 0) < 0.5;

function heat(value: number) {
  const strength = Math.round(Math.min(Math.abs(value) / FULL_COLOR_AT, 1) * 100);
  return `color-mix(in srgb, rgb(var(--heat-${value >= 0 ? 'up' : 'down'})) ${strength}%, rgb(var(--heat-flat)))`;
}

export function Heatmap({ coins }: { coins: Coin[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  const tiles = useMemo(() => {
    const list = coins
      .filter((c) => c.market_cap && change(c) !== null && !isStable(c))
      .sort((a, b) => b.market_cap! - a.market_cap!)
      .slice(0, size.w < 600 ? 18 : 40);
    // True sizes would give Bitcoin half the map and hide the rest, so differences are evened out.
    return treemap(list.map((c) => c.market_cap! ** 0.55), size.w, size.h).map((t, i) => ({ ...t, coin: list[i]! }));
  }, [coins, size]);

  return (
    <div>
      <div ref={box} className="relative h-[420px] lg:h-[612px] rounded-lg overflow-hidden">
        {tiles.map(({ coin, x, y, w, h }) => {
          const symbol = coin.symbol.toUpperCase();
          const text = Math.min(w / (Math.max(symbol.length, 3) * 0.95 + 0.6), h / 3.2, 60);
          return (
            <Link
              key={coin.id} to={`/coin/${coin.id}`} title={coin.name}
              aria-label={`${coin.name}, ${formatPercent(change(coin))} in 24 hours`}
              className="heat-tile" style={{ left: x + 1, top: y + 1, width: w - 2, height: h - 2, background: heat(change(coin)!) }}
            >
              {text >= 9 && (
                <>
                  <span className="font-extrabold leading-none" style={{ fontSize: text, fontStretch: '115%' }}>{symbol}</span>
                  {w > 48 && <span className="font-medium leading-none" style={{ fontSize: Math.max(11, text * 0.45) }}>{formatPercent(change(coin))}</span>}
                </>
              )}
            </Link>
          );
        })}
      </div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-soft mt-2">
        <span className="inline-flex items-center gap-2">
          -{FULL_COLOR_AT}%
          <span className="flex rounded-sm overflow-hidden" aria-hidden>
            {[-6, -4, -2, 0, 2, 4, 6].map((v) => <span key={v} className="w-5 h-3" style={{ background: heat(v) }} />)}
          </span>
          +{FULL_COLOR_AT}%
        </span>
        Change in 24 hours. Bigger tiles are bigger coins. Stablecoins are left out.
      </p>
    </div>
  );
}
