import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type Dispatch, type ReactNode, type SetStateAction,
} from 'react';
import { matchLivePrice, streamPrices, toPair } from '../api/binance';
import { getCoinsById, getRates, getTopCoins, savedTopCoins } from '../api/coingecko';
import { getResult } from '../api/outlook';
import { horizonOf, isPredictions, type Prediction } from '../lib/forecast';
import { dueAlerts, isAlerts } from '../lib/alerts';
import { convert, formatCompact, formatPrice } from '../lib/money';
import { isHoldings } from '../lib/portfolio';
import { CURRENCIES, type Coin, type Currency, type Holding, type PriceAlert, type Rates } from '../types';
import { useStored } from './useStored';

type Theme = 'light' | 'dark';
interface Toast { id: number; text: string }

interface Store {
  coins: Coin[];
  coinById: Map<string, Coin>;
  loading: boolean;
  error: string | null;
  updatedAt: number | null;
  live: boolean;
  reload: () => void;
  /** Loads a coin outside the top list, for example from a direct link. */
  need: (id: string) => void;
  /** Requested coins that CoinGecko does not know. */
  unknown: string[];
  priceUsd: (id: string) => number | null;
  rates: Rates;
  currency: Currency;
  setCurrency: (c: Currency) => void;
  /** Formats a dollar amount in the chosen currency. */
  price: (usd: number | null | undefined) => string;
  compact: (usd: number | null | undefined) => string;
  theme: Theme;
  toggleTheme: () => void;
  favorites: string[];
  toggleFavorite: (id: string) => void;
  holdings: Holding[];
  setHoldings: Dispatch<SetStateAction<Holding[]>>;
  alerts: PriceAlert[];
  setAlerts: Dispatch<SetStateAction<PriceAlert[]>>;
  predictions: Prediction[];
  /** Records an outlook unless this coin already has one running for the same period. */
  addPrediction: (p: Prediction) => void;
  toasts: Toast[];
  toast: (text: string) => void;
}

const Ctx = createContext<Store | null>(null);

const isStrings = (x: unknown) => Array.isArray(x) && x.every((s) => typeof s === 'string');
const isRates = (x: unknown) => !!x && typeof x === 'object' && (x as Rates).usd === 1;
const REFRESH = 60_000;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useStored<Theme>('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', (x) => x === 'light' || x === 'dark');
  const [chosen, setCurrency] = useStored<Currency>('currency', 'usd', (x) => CURRENCIES.includes(x as Currency));
  const [favorites, setFavorites] = useStored<string[]>('favorites', [], isStrings);
  const [holdings, setHoldings] = useStored<Holding[]>('holdings', [], isHoldings);
  const [alerts, setAlerts] = useStored<PriceAlert[]>('alerts', [], isAlerts);
  const [predictions, setPredictions] = useStored<Prediction[]>('predictions', [], isPredictions);
  const [rates, setRates] = useStored<Rates>('rates', { usd: 1 }, isRates);
  const [requested, setRequested] = useState<string[]>([]);
  const [coins, setCoins] = useState<Coin[]>(() => savedTopCoins()?.data ?? []);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<number | null>(() => savedTopCoins()?.at ?? null);
  const [ticks, setTicks] = useState<Record<string, number>>({});
  const [live, setLive] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Without a rate we cannot convert, so show dollars rather than wrong numbers.
  const currency: Currency = rates[chosen] ? chosen : 'usd';

  // Runs before the charts' own effects, which read their colors from the page.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
  }, []);

  // Coins the user depends on may sit outside the top 250.
  const wantedKey = useMemo(
    () =>
      [...new Set([...favorites, ...holdings.map((h) => h.coinId),
        ...alerts.filter((a) => !a.triggeredAt).map((a) => a.coinId), ...requested])].sort().join(','),
    [favorites, holdings, alerts, requested]
  );
  const wantedRef = useRef(wantedKey);
  wantedRef.current = wantedKey;

  const load = useCallback(async () => {
    try {
      const top = await getTopCoins();
      const have = new Set(top.map((c) => c.id));
      const missing = wantedRef.current.split(',').filter((id) => id && !have.has(id)).slice(0, 250);
      let extra: Coin[] = [];
      let problem: string | null = null;
      if (missing.length) {
        try {
          extra = await getCoinsById(missing);
        } catch (e) {
          problem = (e as Error).message;
        }
      }
      setCoins((old) => {
        const fresh = new Set([...have, ...extra.map((c) => c.id)]);
        return [...top, ...extra, ...(problem ? old.filter((c) => !fresh.has(c.id) && missing.includes(c.id)) : [])];
      });
      if (!problem) setUnknown(missing.filter((id) => !extra.some((c) => c.id === id)));
      setUpdatedAt(savedTopCoins()?.at ?? Date.now());
      setError(problem);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, wantedKey]);

  useEffect(() => {
    const refreshRates = () => getRates().then(setRates).catch(() => undefined);
    void refreshRates();
    const a = setInterval(() => void load(), REFRESH);
    const b = setInterval(() => void refreshRates(), 15 * 60_000);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, [load, setRates]);

  const coinById = useMemo(() => new Map(coins.map((c) => [c.id, c])), [coins]);

  // Stream the largest coins plus anything the user follows.
  const pairKey = useMemo(() => {
    const follow = new Set(wantedKey.split(','));
    const pairs = coins.filter((c, i) => i < 100 || follow.has(c.id)).map((c) => toPair(c.symbol));
    return [...new Set(pairs.filter((p): p is string => p !== null))].sort().slice(0, 300).join(',');
  }, [coins, wantedKey]);

  useEffect(() => {
    if (!pairKey) return;
    const stop = streamPrices(
      pairKey.split(','),
      (batch) => setTicks((t) => ({ ...t, ...batch })),
      (connected) => {
        setLive(connected);
        if (!connected) setTicks({});
      }
    );
    return () => {
      stop();
      setLive(false);
      setTicks({});
    };
  }, [pairKey]);

  const priceUsd = useCallback(
    (id: string) => {
      const coin = coinById.get(id);
      if (!coin) return null;
      const pair = toPair(coin.symbol);
      const tick = pair ? ticks[pair] : undefined;
      // Pairs are quoted in USDT, which can drift slightly from a dollar.
      const usdt = coinById.get('tether')?.current_price ?? 1;
      return matchLivePrice(tick && tick * usdt, coin.current_price) ?? coin.current_price;
    },
    [coinById, ticks]
  );

  const price = useCallback(
    (usd: number | null | undefined) => formatPrice(usd == null ? null : convert(usd, 'usd', currency, rates), currency),
    [currency, rates]
  );
  const compact = useCallback(
    (usd: number | null | undefined) => formatCompact(usd == null ? null : convert(usd, 'usd', currency, rates), currency),
    [currency, rates]
  );

  const fired = useRef(new Set<string>());
  useEffect(() => {
    const due = dueAlerts(alerts, priceUsd, rates).filter((a) => !fired.current.has(a.id));
    if (!due.length) return;
    for (const a of due) {
      fired.current.add(a.id);
      const text = `${a.coinName} is ${a.direction} ${formatPrice(a.target, a.currency)}`;
      toast(text);
      try {
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification(text, { body: `Now ${price(priceUsd(a.coinId))}`, tag: a.id });
        }
      } catch {
        // Some mobile browsers forbid this constructor; the in-page message still shows.
      }
    }
    const ids = new Set(due.map((a) => a.id));
    setAlerts((all) => all.map((a) => (ids.has(a.id) ? { ...a, triggeredAt: Date.now() } : a)));
  }, [alerts, priceUsd, rates, price, toast, setAlerts]);

  const addPrediction = useCallback(
    (p: Prediction) =>
      setPredictions((all) =>
        all.some((x) => x.coinId === p.coinId && horizonOf(x) === horizonOf(p) && x.dueAt > p.madeAt) ? all : [...all.slice(-999), p]),
    [setPredictions]
  );

  // Look up what really happened, including for outlooks that ended while the app was closed.
  const checking = useRef(false);
  useEffect(() => {
    const check = async () => {
      const now = Date.now() / 1000;
      const due = predictions.filter((p) => p.result === undefined && p.dueAt + 15 < now && now - p.dueAt < 30 * 86_400).slice(0, 8);
      if (!due.length || checking.current) return;
      checking.current = true;
      const found = new Map<string, number>();
      await Promise.allSettled(due.map(async (p) => {
        const result = await getResult(p);
        if (result !== null) found.set(p.id, result);
      }));
      checking.current = false;
      if (found.size) setPredictions((all) => all.map((p) => (found.has(p.id) ? { ...p, result: found.get(p.id)! } : p)));
    };
    void check();
    const timer = setInterval(() => void check(), REFRESH);
    return () => clearInterval(timer);
  }, [predictions, setPredictions]);

  const toggleTheme = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), [setTheme]);
  const toggleFavorite = useCallback(
    (id: string) => setFavorites((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id])),
    [setFavorites]
  );
  const need = useCallback((id: string) => setRequested((r) => (r.includes(id) ? r : [...r, id])), []);
  const reload = useCallback(() => void load(), [load]);

  const value: Store = {
    coins, coinById, loading, error, updatedAt, live, reload, need, unknown, priceUsd, rates, currency, setCurrency,
    price, compact, theme, toggleTheme, favorites, toggleFavorite, holdings, setHoldings, alerts, setAlerts,
    predictions, addPrediction, toasts, toast,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const store = useContext(Ctx);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}
