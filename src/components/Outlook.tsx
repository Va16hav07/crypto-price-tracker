import { useEffect, useState, type FormEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DAILY_LIMIT, getAnalysis, getAnswer, looksLikeKey, usedToday, type AiAnalysis, type AiAnswer, type AiPoint, type AiSource } from '../api/ai';
import { getMood, getOutlook, MODELS, type Outlook as Result } from '../api/outlook';
import { formatPercent } from '../lib/money';
import { HORIZONS, horizonOf, SPECS, type Horizon } from '../lib/forecast';
import { useStore } from '../state/store';
import { useStored } from '../state/useStored';
import type { Coin } from '../types';

const clock = (seconds: number) => new Date(seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const when = (seconds: number) =>
  seconds - Date.now() / 1000 < 12 * 3600 ? clock(seconds)
    : new Date(seconds * 1000).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const percent = (share: number) => `${Math.round(share * 100)}%`;

/** The last 7 days, then the likely range opening out from the current price. */
function RangeChart({ past, now, low, high }: { past: number[]; now: number; low: number; high: number }) {
  const values = [...past, now];
  const min = Math.min(low, ...values);
  const span = Math.max(high, ...values) - min || 1;
  const y = (v: number) => 94 - ((v - min) / span) * 88;
  const line = values.map((v, i) => `${(i / (values.length - 1)) * 64},${y(v)}`).join(' ');
  return (
    <div aria-hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-40">
        <polygon points={`64,${y(now)} 100,${y(high)} 100,${y(low)}`} className="fill-accent/25" />
        <line x1="64" x2="100" y1={y(now)} y2={y(now)} className="stroke-soft" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        <polyline points={line} fill="none" className="stroke-accent" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="flex text-sm text-soft mt-1"><span className="w-[64%]">Last 7 days</span><span>Likely range</span></div>
    </div>
  );
}

export function Outlook({ coin }: { coin: Coin }) {
  const { predictions, addPrediction, price } = useStore();
  const [horizon, setHorizon] = useState<Horizon>('1h');
  const [loaded, setLoaded] = useState<{ horizon: Horizon; result?: Result | null } | null>(null);

  useEffect(() => {
    let current = true;
    const load = () =>
      getOutlook(coin, horizon).then((result) => {
        if (!current) return;
        setLoaded({ horizon, result });
        if (result) addPrediction(result.prediction);
        // A failed refresh keeps the outlook that is already on screen.
      }).catch(() => current && setLoaded((l) => (l?.horizon === horizon && l.result ? l : { horizon })));
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => {
      current = false;
      clearInterval(timer);
    };
    // The coin's price is only a sanity check, so a new price must not restart this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coin.id, horizon, addPrediction]);

  const view = loaded?.horizon === horizon ? loaded : null;
  const shown = view?.result?.prediction;
  const { label } = SPECS[horizon];
  const { test } = MODELS[horizon];
  const tracked = predictions.find((p) => p.coinId === coin.id && horizonOf(p) === horizon && p.dueAt > Date.now() / 1000);
  const up = shown && shown.up !== null ? Math.round(shown.up * 100) : null;
  const drop = shown && (1 - shown.low / shown.price) * 100;
  const rise = shown && (shown.high / shown.price - 1) * 100;

  return (
    <section className="panel p-4 sm:p-5" aria-label="Price outlook">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2>Price outlook <span className="font-normal text-soft">(experimental)</span></h2>
          <div className="seg" role="group" aria-label="Look ahead">
            {HORIZONS.map((h) => (
              <button key={h} aria-pressed={h === horizon} aria-label={SPECS[h].label} onClick={() => setHorizon(h)}>{h.toUpperCase()}</button>
            ))}
          </div>
        </div>
        {shown ? (
          <div className="grid gap-5">
            <RangeChart past={coin.sparkline_in_7d?.price ?? []} now={shown.price} low={shown.low} high={shown.high} />
            <div className="grid gap-5">
            <div>
              <p className="text-soft text-sm">Likely price in {label}, around {when(shown.dueAt)}</p>
              <p className="text-xl figure !leading-tight" data-testid="range">{price(shown.low)} to {price(shown.high)}</p>
              <p className="text-sm mt-1">Down {drop!.toFixed(1)}% to up {rise!.toFixed(1)}% from {price(shown.price)}</p>
              <p className="text-sm text-soft mt-1 max-w-prose">
                In testing, the price ended inside this range {percent(test.rangeHit)} of the time, so about 1 time in 5 it ends outside.
              </p>
            </div>
            {up !== null && (
              <div>
                <p className="text-soft text-sm">Direction, a very weak signal</p>
                <p className="text-xl figure" data-testid="chance">{up}% up, {100 - up}% down</p>
                <div className="flex gap-0.5 h-2 my-2" aria-hidden>
                  <span className="bg-up rounded-l" style={{ width: `${up}%` }} /><span className="bg-down rounded-r flex-1" />
                </div>
                <p className="text-sm text-soft">
                  In testing, the direction was right {(test.accuracy! * 100).toFixed(1)}% of the time. A coin flip gets 50%, and trading fees cost more than the difference. Do not trade on it.
                </p>
              </div>
            )}
            </div>
          </div>
        ) : (!view ? <div className="skeleton h-48" role="status" aria-label="Loading price history" /> : (
          <p className="text-soft min-h-24">
            {view.result === null ? 'There is no outlook for this coin and period, because it needs more detailed Binance price history.'
                : 'Could not load the price history. Trying again in a minute.'}
          </p>
        ))}
        {shown && (
          <p className="text-sm text-soft mt-3">
            {up === null && 'No up or down chance is shown, because direction could not be predicted this far ahead. '}
            Updated at {clock(shown.madeAt)}.{' '}
            {tracked && <>The outlook recorded at {when(tracked.madeAt)} will be checked at {when(tracked.dueAt)}. </>}
            <Link className="underline hover:text-ink" to="/scorecard">See the scorecard</Link>
          </p>
        )}
    </section>
  );
}

export function Analyst({ coin }: { coin: Coin }) {
  const { coins, coinById, priceUsd } = useStore();
  const [key, setKey] = useStored('geminiKey', '', (x) => typeof x === 'string');
  const [analysis, setAnalysis] = useState<AiAnalysis | null>(null);
  const [answer, setAnswer] = useState<(AiAnswer & { question: string }) | null>(null);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState<'analysis' | 'answer' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const facts = async (): Promise<string[]> => {
    // The AI always gets the hourly signals, whichever period is on screen.
    const [hourly, mood] = await Promise.all([getOutlook(coin, '1h').catch(() => null), getMood()]);
    const s = hourly?.signals;
    const top = coins.slice(0, 100);
    const btc = coinById.get('bitcoin');
    return [
      `Price now: ${priceUsd(coin.id)} USD`,
      `Change: 1h ${formatPercent(coin.price_change_percentage_1h_in_currency)}, 24h ${formatPercent(coin.price_change_percentage_24h_in_currency)}, 7d ${formatPercent(coin.price_change_percentage_7d_in_currency)}, 30d ${formatPercent(coin.price_change_percentage_30d_in_currency)}`,
      `Market cap rank: ${coin.market_cap_rank ?? 'unknown'}`,
      ...(s ? [
        `Hourly RSI (14): ${s.rsi.toFixed(0)}`,
        `Price vs 20-hour average: ${formatPercent(s.vsAverage20)}, vs 50-hour average: ${formatPercent(s.vsAverage50)}`,
        `Volume in the last hour: ${s.volumeRatio.toFixed(1)} times the 24-hour average`,
        `Share of last hour's volume from active buyers: ${(s.buyShare * 100).toFixed(0)}%`,
        `Typical hourly move recently: ${(s.volatility * 100).toFixed(2)}%`,
      ] : []),
      ...(btc && coin.id !== 'bitcoin' ? [`Bitcoin 24h change: ${formatPercent(btc.price_change_percentage_24h_in_currency)}`] : []),
      `Top 100 coins up in the last 24h: ${top.filter((c) => (c.price_change_percentage_24h_in_currency ?? 0) > 0).length}`,
      ...(mood ? [`Crypto Fear and Greed index: ${mood}`] : []),
    ];
  };

  const run = async (kind: 'analysis' | 'answer', work: (f: string[]) => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await work(await facts());
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(null);
  };
  const about = { id: coin.id, name: coin.name, symbol: coin.symbol };
  const explain = () => run('analysis', async (f) => setAnalysis(await getAnalysis(key, { coin: about, facts: f })));
  const ask = (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (q) void run('answer', async (f) => {
      setAnswer({ ...(await getAnswer(key, { coin: about, facts: f, question: q })), question: q });
      setQuestion('');
    });
  };

  return (
    <section className="panel p-4 sm:p-5" aria-label="AI analyst">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>What is moving {coin.name}?</h2>
        {key && (
          <button className="btn btn-main" disabled={busy !== null} onClick={() => void explain()}>
            <Sparkles size={16} aria-hidden /> {busy === 'analysis' ? 'Reading the news...' : analysis ? 'Explain again' : 'Explain with AI'}
          </button>
        )}
      </div>
      {!key && <KeyForm onSave={(k) => { setError(null); setKey(k); }} />}
      {error && <p role="alert" className="mt-3 text-down">{error}</p>}
      <div aria-live="polite">
        {analysis && (
          <div className="mt-4 grid gap-5" data-testid="analysis">
            <p className="max-w-prose">{analysis.summary}</p>
            <div className="grid gap-5 sm:grid-cols-2">
              <Points title="Could push it up" points={analysis.bullish} />
              <Points title="Could push it down" points={analysis.bearish} />
            </div>
            {analysis.watch && <p className="max-w-prose"><span className="font-semibold">Watch next:</span> {analysis.watch}</p>}
            <p className="text-sm text-soft">
              Written by AI at {clock(analysis.at / 1000)} from {analysis.headlines} recent headlines and the current market data. It can be wrong. Reused for 15 minutes to save requests.
            </p>
          </div>
        )}
        {answer && (
          <div className="mt-5 max-w-prose" data-testid="answer">
            <p className="font-semibold">{answer.question}</p>
            <p className="mt-1">{answer.answer}</p>
            <Sources items={answer.sources} />
          </div>
        )}
      </div>
      {key && (
        <>
          <form onSubmit={ask} className="flex gap-2 mt-5 max-w-xl">
            <input className="field" aria-label={`Ask about ${coin.name}`} placeholder={`Why is ${coin.symbol.toUpperCase()} moving today?`} maxLength={300} value={question} onChange={(e) => setQuestion(e.target.value)} />
            <button className="btn shrink-0" disabled={busy !== null || !question.trim()}>{busy === 'answer' ? 'Asking...' : 'Ask AI'}</button>
          </form>
          <p className="text-sm text-soft mt-2">
            {usedToday()} of {DAILY_LIMIT} AI requests used today. Your Gemini key is saved in this browser only.{' '}
            <button className="underline hover:text-ink min-h-6" onClick={() => { setKey(''); setError(null); }}>Remove key</button>
          </p>
        </>
      )}
    </section>
  );
}

function KeyForm({ onSave }: { onSave: (key: string) => void }) {
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const key = text.trim();
    if (looksLikeKey(key)) onSave(key);
    else setBad(true);
  };
  return (
    <form onSubmit={save} className="mt-2 max-w-xl">
      <p className="text-soft">
        Get a plain-English explanation from Google Gemini using your own key. You can{' '}
        <a className="underline text-ink" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">create one for free in Google AI Studio</a>.
      </p>
      <label className="label mt-4" htmlFor="gemini-key">Your Gemini API key</label>
      <div className="flex gap-2">
        <input
          id="gemini-key" className="field" type="password" autoComplete="off" spellCheck={false} aria-describedby="gemini-key-note"
          value={text} onChange={(e) => { setText(e.target.value); setBad(false); }}
        />
        <button className="btn btn-main shrink-0" disabled={!text.trim()}>Save key</button>
      </div>
      {bad && <p role="alert" className="mt-2 text-down">That does not look like a Gemini key. Copy the whole key and paste it again.</p>}
      <p id="gemini-key-note" className="text-sm text-soft mt-2">
        The key is saved in this browser only and sent only to Google, never to this site. Do not save it on a shared computer. On Google's free plan, Google may use what you ask to improve its products.
      </p>
    </form>
  );
}

function Points({ title, points }: { title: string; points: AiPoint[] }) {
  return (
    <div>
      <h3 className="font-semibold mb-2">{title}</h3>
      {points.length ? (
        <ul className="grid gap-3">{points.map((p, i) => <li key={i}>{p.text}<Sources items={p.sources} /></li>)}</ul>
      ) : <p className="text-soft">Nothing clear in the news or data.</p>}
    </div>
  );
}

function Sources({ items }: { items: AiSource[] }) {
  return (
    <>
      {items.map((s) => (
        <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="block text-sm text-soft underline hover:text-ink mt-1">{s.source}: {s.title}</a>
      ))}
    </>
  );
}
