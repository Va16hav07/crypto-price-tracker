import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { CoinPicker } from '../components/bits';
import { isMet } from '../lib/alerts';
import { formatPrice } from '../lib/money';
import { useStore } from '../state/store';
import type { PriceAlert } from '../types';

const permissionNow = () => ('Notification' in window ? Notification.permission : 'unsupported');

export function Alerts() {
  const { alerts, setAlerts, coinById, priceUsd, price, currency, rates, toast } = useStore();
  const [params] = useSearchParams();
  const [coinId, setCoinId] = useState(params.get('coin') ?? '');
  const [direction, setDirection] = useState<PriceAlert['direction']>('above');
  const [target, setTarget] = useState('');
  const [permission, setPermission] = useState<string>(permissionNow);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const coin = coinById.get(coinId);
    const value = Number(target);
    if (!coin || !(value > 0)) return toast('Choose a coin and a price above zero.');
    const alert: PriceAlert = { id: crypto.randomUUID(), coinId, coinName: coin.name, direction, target: value, currency };
    if (isMet(alert, priceUsd(coinId), rates)) {
      return toast(`${coin.name} is already ${direction} ${formatPrice(value, currency)}. Choose another price.`);
    }
    setAlerts((a) => [...a, alert]);
    setTarget('');
    toast('Alert created');
  };

  const list = (items: PriceAlert[]) => (
    <ul className="panel divide-y divide-line">
      {items.map((a) => (
        <li key={a.id} className="flex items-center gap-4 px-4 py-2">
          <span className="flex-1">
            <span className="font-semibold">{a.coinName}</span> {a.direction} {formatPrice(a.target, a.currency)}
            <span className="block text-sm text-soft">
              {a.triggeredAt ? `Reached ${new Date(a.triggeredAt).toLocaleString()}` : `Now ${price(priceUsd(a.coinId))}`}
            </span>
          </span>
          <button className="icon-btn" aria-label={`Delete ${a.coinName} alert`} onClick={() => setAlerts((all) => all.filter((x) => x.id !== a.id))}>
            <Trash2 size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
  const active = alerts.filter((a) => !a.triggeredAt);
  const reached = alerts.filter((a) => a.triggeredAt).sort((a, b) => b.triggeredAt! - a.triggeredAt!);

  return (
    <div className="grid gap-8 max-w-3xl">
      <section>
        <h1 className="mb-1">Price alerts</h1>
        <p className="text-soft max-w-prose">Alerts work while CryptoTracker is open in a tab, including in the background. They stop when you close it.</p>
        {permission === 'default' && (
          <button className="btn mt-3" onClick={() => void Notification.requestPermission().then(setPermission)}>Turn on desktop notifications</button>
        )}
        {(permission === 'denied' || permission === 'unsupported') && (
          <p className="mt-3 text-sm text-soft">
            {permission === 'denied' ? 'Notifications are blocked in your browser settings, so' : 'This browser has no notifications, so'} alerts only show inside this page.
          </p>
        )}
      </section>
      <form onSubmit={add} className="panel p-4 grid gap-3 sm:grid-cols-[2fr_1fr_1.3fr_auto] items-end">
        <div><label className="label" htmlFor="a-coin">Coin</label><CoinPicker id="a-coin" value={coinId} onChange={setCoinId} /></div>
        <div>
          <label className="label" htmlFor="a-dir">When price is</label>
          <select id="a-dir" className="field" value={direction} onChange={(e) => setDirection(e.target.value as PriceAlert['direction'])}>
            <option value="above">above</option><option value="below">below</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="a-target">Price ({currency.toUpperCase()})</label>
          <input id="a-target" className="field" type="number" min="0" step="any" required value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
        <button className="btn btn-main">Create alert</button>
        {coinId && <p className="text-sm text-soft sm:col-span-4">Price now: {price(priceUsd(coinId))}</p>}
      </form>
      {alerts.length === 0 && (
        <p className="text-soft max-w-prose">No alerts yet. Choose a coin and a price above, and you will hear about it when the price gets there.</p>
      )}
      {active.length > 0 && <section><h2 className="mb-3">Waiting</h2>{list(active)}</section>}
      {reached.length > 0 && <section><h2 className="mb-3">Reached</h2>{list(reached)}</section>}
    </div>
  );
}
