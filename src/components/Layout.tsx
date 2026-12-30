import { useEffect } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useStore } from '../state/store';
import { CURRENCIES, type Currency } from '../types';

const LINKS = [['/', 'Markets'], ['/portfolio', 'Portfolio'], ['/alerts', 'Alerts'], ['/compare', 'Compare'], ['/scorecard', 'Scorecard']] as const;

export function Layout() {
  const { theme, toggleTheme, currency, setCurrency, rates, live, updatedAt, error, reload, toasts } = useStore();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    // Coin pages set their own title with the live price.
    const page = LINKS.find(([to]) => to === pathname);
    if (page) document.title = `${page[1]} | CryptoTracker`;
  }, [pathname]);
  const time = updatedAt && new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="min-h-screen flex flex-col">
      <a href="#main" className="btn btn-main sr-only focus:not-sr-only focus:absolute focus:z-20 focus:m-2">Skip to content</a>
      <header className="topbar">
        <div className="max-w-[1400px] w-full mx-auto px-4 py-2 flex flex-wrap items-center gap-x-6 gap-y-1">
          <Link to="/" className="inline-flex items-center gap-2 font-extrabold text-lg" style={{ fontStretch: '120%' }}>
            <img src="/icon.svg" alt="" className="w-7 h-7 hidden sm:block" />CryptoTracker</Link>
          <nav aria-label="Main" className="order-last sm:order-none w-full sm:w-auto flex justify-between sm:justify-start -mx-1.5 sm:mx-0">
            {LINKS.map(([to, label]) => (
              <NavLink
                key={to} to={to} end={to === '/'}
                className={({ isActive }) =>
                  `px-1.5 sm:px-3 py-2 rounded-md text-[15px] sm:text-base ${isActive ? 'font-bold text-accent sm:bg-line/50' : 'text-soft hover:text-ink'}`}
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <select
              aria-label="Currency" className="field !w-auto" value={currency}
              onChange={(e) => setCurrency(e.target.value as Currency)}
            >
              {CURRENCIES.map((c) => <option key={c} value={c} disabled={!rates[c]}>{c.toUpperCase()}</option>)}
            </select>
            <button className="icon-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="outline-none max-w-[1400px] w-full mx-auto px-4 py-6 flex-1">
        {error && (
          <div role="alert" className="panel p-3 mb-5 flex flex-wrap items-center justify-between gap-3">
            <span>{error}{time && ` Showing prices from ${time}.`}</span>
            <button className="btn" onClick={reload}>Try again</button>
          </div>
        )}
        <div key={pathname} className="page-in"><Outlet /></div>
      </main>

      <footer className="max-w-[1400px] w-full mx-auto px-4 py-6 text-sm text-soft flex flex-wrap justify-between gap-2">
        <span>
          {live ? 'Live prices from Binance where available.' : 'Prices refresh every minute.'}
          {time && ` Market data updated ${time}.`}
        </span>
        <a className="underline hover:text-ink" href="https://www.coingecko.com" target="_blank" rel="noreferrer">Data provided by CoinGecko</a>
      </footer>

      <div aria-live="polite" className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-80 grid gap-2 z-20">
        {toasts.map((t) => (
          <div key={t.id} className="bg-ink text-page rounded-md px-4 py-3 font-medium">{t.text}</div>
        ))}
      </div>
    </div>
  );
}
