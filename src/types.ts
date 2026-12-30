export const CURRENCIES = ['usd', 'inr', 'eur', 'gbp', 'jpy'] as const;
export type Currency = (typeof CURRENCIES)[number];
/** Units of each currency that one US dollar buys. */
export type Rates = Partial<Record<Currency, number>>;

/** All money fields are in US dollars; conversion happens at display time. */
export interface Coin {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  total_volume: number | null;
  high_24h: number | null;
  low_24h: number | null;
  circulating_supply: number | null;
  max_supply: number | null;
  ath: number | null;
  ath_change_percentage: number | null;
  sparkline_in_7d?: { price: number[] };
  price_change_percentage_1h_in_currency: number | null;
  price_change_percentage_24h_in_currency: number | null;
  price_change_percentage_7d_in_currency: number | null;
  price_change_percentage_30d_in_currency: number | null;
}

export interface Candle {
  /** Unix seconds */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  /** Part of the volume from buyers taking the asking price, when known. */
  buyVolume?: number;
}

export type Range = '1D' | '7D' | '30D' | '1Y';

export interface History {
  source: 'binance' | 'coingecko';
  /** CoinGecko only supplies a price line, so its candles are flat. */
  hasCandles: boolean;
  candles: Candle[];
  /** Index of the first candle inside the range; earlier ones warm up indicators and show when dragging back. */
  start: number;
  /** Whether older candles can still be loaded. */
  more: boolean;
}

export interface Holding {
  id: string;
  coinId: string;
  amount: number;
  /** Price paid per coin, in `currency`. */
  price: number;
  currency: Currency;
  date: string;
}

export interface PriceAlert {
  id: string;
  coinId: string;
  coinName: string;
  direction: 'above' | 'below';
  target: number;
  currency: Currency;
  triggeredAt?: number;
}
