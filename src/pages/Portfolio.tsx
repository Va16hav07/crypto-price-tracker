import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Change, CoinName, CoinPicker } from '../components/bits';
import { convert, formatPrice } from '../lib/money';
import { isHoldings, summarize } from '../lib/portfolio';
import { useStore } from '../state/store';

const today = () => new Date().toLocaleDateString('en-CA');

export function Portfolio() {
  const { holdings, setHoldings, priceUsd, rates, currency, coinById, loading, toast } = useStore();
  const [params] = useSearchParams();
  const [coinId, setCoinId] = useState(params.get('coin') ?? '');
  const [amount, setAmount] = useState('');
  const [paid, setPaid] = useState('');
  const [date, setDate] = useState(today);
  const file = useRef<HTMLInputElement>(null);
  const money = (v: number | null) => formatPrice(v, currency);
  const s = useMemo(() => summarize(holdings, priceUsd, rates, currency), [holdings, priceUsd, rates, currency]);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const holding = { id: crypto.randomUUID(), coinId, amount: Number(amount), price: Number(paid), currency, date };
    if (!isHoldings([holding])) return toast('Enter an amount above zero and the price you paid.');
    setHoldings((h) => [...h, holding]);
    setAmount('');
    setPaid('');
    toast('Purchase added');
  };

  const remove = (id: string) => {
    const lot = holdings.find((h) => h.id === id);
    if (lot && confirm(`Delete this purchase of ${lot.amount} ${coinById.get(lot.coinId)?.name ?? lot.coinId}?`)) {
      setHoldings((h) => h.filter((x) => x.id !== id));
    }
  };

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(holdings, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `portfolio-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const data: unknown = JSON.parse(await f.text());
      if (!isHoldings(data)) throw new Error();
      // Merge by id, so importing the same backup twice changes nothing.
      const have = new Set(holdings.map((h) => h.id));
      const fresh = data.filter((h) => !have.has(h.id) && have.add(h.id));
      setHoldings((h) => [...h, ...fresh]);
      toast(`Imported ${fresh.length} new purchase${fresh.length === 1 ? '' : 's'}`);
    } catch {
      toast('That file is not a portfolio backup. Nothing was changed.');
    }
    if (file.current) file.current.value = '';
  };

  const currentPrice = coinId ? priceUsd(coinId) : null;

  return (
    <div className="grid gap-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="mb-1">Portfolio</h1>
          {holdings.length > 0 ? (
            loading && !coinById.size ? <p className="text-soft">Loading prices...</p> : (
              <>
                <p className="text-4xl font-bold" data-testid="total">{money(s.value)}</p>
                <p className="mt-1 text-soft">
                  <span className={s.profit >= 0 ? 'text-up' : 'text-down'}>
                    {money(Math.abs(s.profit))} {s.profit >= 0 ? 'profit' : 'loss'}
                  </span>{' '}
                  on {money(s.cost)} invested <Change value={s.profitPct} />
                </p>
                {s.unpriced.length > 0 && (
                  <p className="mt-1 text-sm text-soft">Not included, no price available: {s.unpriced.join(', ')}</p>
                )}
              </>
            )
          ) : (
            <p className="text-soft max-w-prose">Add what you bought to see what it is worth now. Your purchases stay in this browser and are never uploaded.</p>
          )}
        </div>
        <div className="flex gap-2">
          <button className="btn" onClick={exportFile} disabled={!holdings.length}>Export backup</button>
          <button className="btn" onClick={() => file.current?.click()}>Import backup</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void importFile(e.target.files?.[0])} />
        </div>
      </section>

      <form onSubmit={add} className="panel p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1.3fr_1fr_auto] items-end">
        <div><label className="label" htmlFor="p-coin">Coin</label><CoinPicker id="p-coin" value={coinId} onChange={setCoinId} /></div>
        <div>
          <label className="label" htmlFor="p-amount">Amount bought</label>
          <input id="p-amount" className="field" type="number" min="0" step="any" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div>
          <div className="flex justify-between">
            <label className="label" htmlFor="p-price">Price per coin ({currency.toUpperCase()})</label>
            {currentPrice !== null && (
              <button type="button" className="text-sm text-accent mb-1" onClick={() => setPaid(String(+convert(currentPrice, 'usd', currency, rates)!.toPrecision(8)))}>Use current</button>
            )}
          </div>
          <input id="p-price" className="field" type="number" min="0" step="any" required value={paid} onChange={(e) => setPaid(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="p-date">Date</label>
          <input id="p-date" className="field" type="date" max={today()} required value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <button className="btn btn-main">Add purchase</button>
      </form>

      {holdings.length > 0 && (
        <>
          <section>
            <h2 className="mb-3">Holdings</h2>
            <div className="panel overflow-x-auto">
              <table className="grid-table">
                <thead><tr><th className="left">Coin</th><th>Amount</th><th>Average cost</th><th>Price now</th><th>Value</th><th>Profit or loss</th><th className="left">Share of portfolio</th></tr></thead>
                <tbody>
                  {s.positions.map((p) => {
                    const coin = coinById.get(p.coinId);
                    const usd = priceUsd(p.coinId);
                    return (
                      <tr key={p.coinId}>
                        <td className="left">{coin ? <CoinName coin={coin} /> : p.coinId}</td>
                        <td>{p.amount.toLocaleString(undefined, { maximumFractionDigits: 8 })}</td>
                        <td>{money(p.cost === null ? null : p.cost / p.amount)}</td>
                        <td>{money(usd === null ? null : convert(usd, 'usd', currency, rates))}</td>
                        <td className="font-semibold">{money(p.value)}</td>
                        <td>{money(p.profit)} <Change value={p.profitPct} /></td>
                        <td className="left">
                          {p.share !== null && (
                            <span className="inline-flex items-center gap-2">
                              <span className="block w-24 h-2 rounded-r bg-line"><span className="block h-2 rounded-r bg-accent" style={{ width: `${p.share * 100}%` }} /></span>
                              {(p.share * 100).toFixed(1)}%
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <section>
            <h2 className="mb-3">Purchases</h2>
            <div className="panel overflow-x-auto">
              <table className="grid-table">
                <thead><tr><th className="left">Date</th><th className="left">Coin</th><th>Amount</th><th>Price paid</th><th><span className="sr-only">Delete</span></th></tr></thead>
                <tbody>
                  {[...holdings].sort((a, b) => b.date.localeCompare(a.date)).map((h) => (
                    <tr key={h.id}>
                      <td className="left">{h.date}</td>
                      <td className="left">{coinById.get(h.coinId)?.name ?? h.coinId}</td>
                      <td>{h.amount.toLocaleString(undefined, { maximumFractionDigits: 8 })}</td>
                      <td>{formatPrice(h.price, h.currency)}</td>
                      <td className="!py-0"><button className="icon-btn" aria-label="Delete purchase" onClick={() => remove(h.id)}><Trash2 size={16} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-sm text-soft">Purchases made in another currency are converted at today's exchange rate.</p>
          </section>
        </>
      )}
    </div>
  );
}
