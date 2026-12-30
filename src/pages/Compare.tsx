import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { getHistory, RANGE_KEYS } from '../api/history';
import { Change, CoinName, CoinPicker } from '../components/bits';
import { CompareChart, Key, type CompareLine } from '../components/charts';
import { indexSeries } from '../lib/series';
import { useStore } from '../state/store';
import type { Candle, Range } from '../types';

const SLOTS = 4;

export default function Compare() {
  const { coinById, coins, priceUsd, price, compact } = useStore();
  const [params, setParams] = useSearchParams({ coins: 'bitcoin,ethereum' });
  const [range, setRange] = useState<Range>('30D');
  const [data, setData] = useState<{ key: string; series: Record<string, Candle[]>; failed: string[] } | null>(null);

  // A coin keeps its slot, and so its color, when another one is removed.
  const slots = useMemo(() => {
    const ids = (params.get('coins') ?? '').split(',').slice(0, SLOTS);
    return Array.from({ length: SLOTS }, (_, i) => (ids.indexOf(ids[i] ?? '') === i ? ids[i]! : ''));
  }, [params]);
  const set = (i: number, id: string) =>
    setParams({ coins: slots.map((s, j) => (j === i ? id : s)).join(',') }, { replace: true });

  const ready = coins.length > 0;
  const ids = slots.filter((s) => s && coinById.has(s));
  const key = `${range}:${ids.join(',')}`;

  useEffect(() => {
    if (!ready) return;
    let current = true;
    const wanted = key.slice(key.indexOf(':') + 1).split(',').filter(Boolean);
    void Promise.allSettled(wanted.map((id) => getHistory(coinById.get(id)!, range))).then((results) => {
      if (!current) return;
      const series: Record<string, Candle[]> = {};
      const failed: string[] = [];
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') series[wanted[i]!] = r.value.candles.slice(r.value.start);
        else failed.push(wanted[i]!);
      });
      setData({ key, series, failed });
    });
    return () => { current = false; };
    // Reload for a new selection or range, not on every price refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key]);

  const lines = useMemo<CompareLine[]>(() => {
    if (!data) return [];
    const have = Object.keys(data.series);
    const indexed = indexSeries(have.map((id) => data.series[id]!));
    return have.map((id, i) => ({ id, name: coinById.get(id)?.name ?? id, slot: slots.indexOf(id), points: indexed[i]! }))
      .filter((l) => l.slot >= 0 && l.points.length);
    // Names do not change between price refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, slots]);

  const name = (id: string) => coinById.get(id)?.name ?? id;
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="mb-1">Compare coins</h1>
        <p className="text-soft">Percentage change since the start of the period, so coins at any price can be compared.</p>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {slots.map((id, i) => (
          <div key={i}>
            <label className="label" htmlFor={`c${i}`}><Key color={`var(--s${i + 1})`} text={`Coin ${i + 1}`} /></label>
            <div className="flex">
              <CoinPicker id={`c${i}`} value={id} onChange={(v) => set(i, v)} exclude={slots} />
              {id && <button className="icon-btn shrink-0" aria-label={`Remove ${name(id)}`} onClick={() => set(i, '')}><X size={16} /></button>}
            </div>
          </div>
        ))}
      </div>
      <section className="panel p-4" aria-label="Comparison chart">
        <div className="seg mb-3">{RANGE_KEYS.map((r) => <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{r}</button>)}</div>
        {data?.failed.length ? <p role="alert" className="mb-3">Could not load {data.failed.map(name).join(', ')}. Try again in a minute.</p> : null}
        {ids.length === 0 ? <p className="text-soft">{ready ? 'Choose a coin above to start.' : 'Loading...'}</p>
          : data?.key !== key ? <div className="skeleton h-[428px]" role="status" aria-label="Loading chart" />
            : lines.length ? <CompareChart lines={lines} />
              : <p className="text-soft">No price history is available for this selection.</p>}
      </section>
      {ids.length > 0 && (
        <div className="panel overflow-x-auto">
          <table className="grid-table">
            <thead><tr><th className="left">Coin</th><th>Price</th><th>Change, {range}</th><th>Market cap</th><th>24h volume</th><th>From all-time high</th></tr></thead>
            <tbody>
              {ids.map((id) => {
                const c = coinById.get(id)!;
                const line = data?.key === key ? lines.find((l) => l.id === id) : undefined;
                return (
                  <tr key={id}>
                    <td className="left"><CoinName coin={c} /></td>
                    <td className="font-semibold">{price(priceUsd(id))}</td>
                    <td><Change value={line?.points[line.points.length - 1]?.value} /></td>
                    <td>{compact(c.market_cap)}</td><td>{compact(c.total_volume)}</td>
                    <td><Change value={c.ath_change_percentage} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
