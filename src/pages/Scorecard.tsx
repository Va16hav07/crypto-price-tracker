import { useMemo } from 'react';
import { Check, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MODELS } from '../api/outlook';
import { directionRight, HORIZONS, horizonOf, insideRange, score, SPECS } from '../lib/forecast';
import { useStore } from '../state/store';

const ENOUGH = 100;
const others = HORIZONS.map((h) => Math.round(MODELS[h].test.otherCoinsRangeHit * 100));
const low = Math.min(...others);
const high = Math.max(...others);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : 'None yet');

function Mark({ ok }: { ok: boolean | null }) {
  if (ok === null) return null;
  return ok ? <span className="inline-flex items-center gap-1 text-up"><Check size={14} aria-hidden />Yes</span>
    : <span className="inline-flex items-center gap-1 text-down"><X size={14} aria-hidden />No</span>;
}

export function Scorecard() {
  const { predictions, price } = useStore();
  const results = useMemo(
    () => HORIZONS.map((h) => ({ horizon: h, ...score(predictions.filter((p) => horizonOf(p) === h)) })),
    [predictions]
  );
  const rows = useMemo(() => [...predictions].sort((a, b) => b.madeAt - a.madeAt).slice(0, 100), [predictions]);
  return (
    <div className="grid gap-8">
      <section className="max-w-prose">
        <h1 className="mb-1">Outlook scorecard</h1>
        <p className="text-soft">
          When you view a coin's outlook, the first one for each period is recorded here. It is checked against the real price when the period ends, and misses are kept.
        </p>
      </section>
      <div className="panel overflow-x-auto" tabIndex={0} role="region" aria-label="Results by period">
        <table className="grid-table">
          <thead>
            <tr>
              <th className="left">Looking ahead</th><th>Your outlooks checked</th><th>Inside range</th><th>Inside range, in testing</th>
              <th>Direction right</th><th>Direction right, in testing</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => {
              const { test } = MODELS[r.horizon];
              return (
                <tr key={r.horizon}>
                  <td className="left font-semibold">{SPECS[r.horizon].label}</td>
                  <td data-testid={`checked-${r.horizon}`}>{r.checked}</td>
                  <td>{pct(r.inRange, r.checked)}</td>
                  <td>{(test.rangeHit * 100).toFixed(1)}%</td>
                  <td>{test.accuracy === null ? <span className="text-soft">Not predicted</span> : pct(r.correct, r.called)}</td>
                  <td>{test.accuracy === null ? <span className="text-soft">Not predicted</span> : `${(test.accuracy * 100).toFixed(1)}%`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-soft max-w-prose -mt-4">
        The range aims for 80%. Direction would need to be well above 50% to be useful, and it is not.
        {results.some((r) => r.checked < ENOUGH) && ` Until a row has about ${ENOUGH} results, your own numbers are mostly luck.`}{' '}
        Testing used 8 coins. The ranges were also right {low}% to {high}% of the time on 8 other coins.
      </p>
      {rows.length === 0 ? <p>No outlooks yet. <Link className="underline" to="/">Open a coin</Link> to record the first one.</p> : (
        <section>
          <h2 className="mb-3">Latest outlooks</h2>
          <div className="panel overflow-x-auto">
            <table className="grid-table">
              <thead><tr><th className="left">Made</th><th className="left">Coin</th><th className="left">Period</th><th>Chance of up</th><th>Price then</th><th>Likely range</th><th>Price at the end</th><th>Direction right</th><th>Inside range</th></tr></thead>
              <tbody>
                {rows.map((p) => {
                  const done = p.result !== undefined;
                  return (
                    <tr key={p.id}>
                      <td className="left">{new Date(p.madeAt * 1000).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                      <td className="left"><Link className="font-semibold hover:text-accent" to={`/coin/${p.coinId}`}>{p.coinName}</Link></td>
                      <td className="left">{SPECS[horizonOf(p)].label}</td>
                      <td>{p.up !== null && `${Math.round(p.up * 100)}%`}</td>
                      <td>{price(p.price)}</td>
                      <td>{price(p.low)} to {price(p.high)}</td>
                      <td>{done ? price(p.result) : <span className="text-soft">Waiting</span>}</td>
                      <td><Mark ok={directionRight(p)} /></td>
                      <td><Mark ok={insideRange(p)} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
