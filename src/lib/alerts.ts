import { convert } from './money';
import { CURRENCIES, type PriceAlert, type Rates } from '../types';

export function isMet(
  alert: Pick<PriceAlert, 'direction' | 'target' | 'currency'>,
  priceUsd: number | null,
  rates: Rates
): boolean {
  if (priceUsd === null) return false;
  const price = convert(priceUsd, 'usd', alert.currency, rates);
  if (price === null) return false;
  return alert.direction === 'above' ? price >= alert.target : price <= alert.target;
}

/** Untriggered alerts whose condition now holds. */
export function dueAlerts(
  alerts: PriceAlert[],
  priceUsd: (coinId: string) => number | null,
  rates: Rates
): PriceAlert[] {
  return alerts.filter((a) => !a.triggeredAt && isMet(a, priceUsd(a.coinId), rates));
}

export const isAlerts = (x: unknown): x is PriceAlert[] =>
  Array.isArray(x) &&
  x.every(
    (a) =>
      !!a && typeof a.id === 'string' && typeof a.coinId === 'string' && typeof a.coinName === 'string' &&
      (a.direction === 'above' || a.direction === 'below') &&
      Number.isFinite(a.target) && CURRENCIES.includes(a.currency)
  );
