import type { Currency, Rates } from '../types';

const LOCALE: Record<Currency, string> = {
  usd: 'en-US', inr: 'en-IN', eur: 'en-IE', gbp: 'en-GB', jpy: 'ja-JP',
};

/** Converts at today's rate. Null when a rate is unavailable. */
export function convert(value: number, from: Currency, to: Currency, rates: Rates): number | null {
  if (from === to) return value;
  const a = rates[from];
  const b = rates[to];
  return a && b ? (value / a) * b : null;
}

export function formatPrice(value: number | null | undefined, currency: Currency): string {
  if (value == null || !Number.isFinite(value)) return 'n/a';
  const size = Math.abs(value);
  return new Intl.NumberFormat(LOCALE[currency], {
    style: 'currency',
    currency,
    ...(size === 0 || size >= 1 ? { maximumFractionDigits: 2 }
      : size >= 0.01 ? { minimumFractionDigits: 4, maximumFractionDigits: 4 }
        : { maximumSignificantDigits: 4 }),
  }).format(value);
}

export function formatCompact(value: number | null | undefined, currency?: Currency): string {
  if (value == null || !Number.isFinite(value)) return 'n/a';
  return new Intl.NumberFormat(currency ? LOCALE[currency] : 'en-US', {
    notation: 'compact',
    maximumFractionDigits: 2,
    ...(currency ? { style: 'currency' as const, currency } : {}),
  }).format(value);
}

export function formatPercent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return 'n/a';
  const text = value.toFixed(2);
  if (Number(text) === 0) return '0.00%';
  return `${value > 0 ? '+' : ''}${text}%`;
}
