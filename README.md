# CryptoTracker

A minimal crypto dashboard that runs in the browser. Free, with no account needed.

**Live site:** https://crpt-mu.vercel.app

![Markets page with a heatmap, top gainers and news](docs/screenshot.png)

## Features

- **Markets:** a heatmap, top gainers and losers, and the top 250 coins with live prices, sorting, search and a watchlist
- **Coin pages:** candlestick charts from 1 day to 1 year that load older prices as you drag, with volume and optional moving averages and RSI
- **News:** recent headlines for each coin and the whole market
- **Portfolio:** purchases, profit or loss, value over time and allocation, with backup export and import
- **Price alerts:** work while the app is open in a tab
- **Compare:** up to four coins by percentage change
- **Price outlook (experimental):** the likely price range from 1 hour to 30 days ahead, with a scorecard that keeps the misses
- **AI explanations (optional):** Gemini reads recent headlines and market data, and links its sources
- USD, INR, EUR, GBP and JPY, with dark and light themes

## Run it

```bash
npm install
npm run dev
```

Other commands: `npm test`, `npm run lint`, `npm run build`.

## AI explanations (optional)

Each visitor uses their own Gemini key, so the site needs no login and AI costs its owner nothing. Create a key in [Google AI Studio](https://aistudio.google.com/apikey), which has a free plan, and paste it on any coin page.

The key is saved in that browser only and sent only to Google. The app stops at 50 AI requests a day per browser. If billing is on for the key, also set a budget with Google.

## The outlook is not a trading signal

On periods it had never seen, the price ended inside the predicted range about 80% of the time, on the 8 training coins and on 8 others. Up or down was right about 52% of the time for 1 and 4 hours, which is too little to cover trading fees. Longer periods were no better than guessing, so the app shows no direction for them.

`npm run train` rebuilds and tests the model on fresh Binance data. Nothing here is financial advice.

## Where the data comes from

- [CoinGecko](https://www.coingecko.com) public API: coin list, market data, exchange rates, and price lines, without candles, for coins Binance does not list
- Binance public market data: live prices and candles
- News feeds from Cointelegraph, Decrypt, The Block and Bitcoin Magazine, and the Fear and Greed index from alternative.me

All are free without a key, and CoinGecko limits how many requests you can make per minute.

Watchlist, purchases and alerts are saved in this browser's storage. Clearing site data deletes them, so export a backup from the Portfolio page.

## Put it online

The project is set up for [Vercel](https://vercel.com): import the GitHub repository and deploy, with no settings or secret keys to add. `vercel.json` holds the page routing and security rules, and `api/news.ts` runs as a small server function, because news sites do not let browsers read their feeds.

On a host without functions, everything works except the news and AI explanations. If you add a new data source, also add its address to the `Content-Security-Policy` line in `vercel.json`.
