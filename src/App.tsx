import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Alerts } from './pages/Alerts';
import { Markets } from './pages/Markets';
import { Scorecard } from './pages/Scorecard';
import { StoreProvider } from './state/store';

// The chart library is only needed on these pages.
const CoinPage = lazy(() => import('./pages/CoinPage'));
const Portfolio = lazy(() => import('./pages/Portfolio'));
const Compare = lazy(() => import('./pages/Compare'));

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Suspense fallback={<p className="p-8 text-soft">Loading...</p>}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Markets />} />
              <Route path="coin/:id" element={<CoinPage />} />
              <Route path="portfolio" element={<Portfolio />} />
              <Route path="alerts" element={<Alerts />} />
              <Route path="scorecard" element={<Scorecard />} />
              <Route path="compare" element={<Compare />} />
              <Route path="*" element={<p>This page does not exist. <Link className="underline" to="/">See all coins</Link></p>} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </StoreProvider>
  );
}
