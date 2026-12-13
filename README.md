# F.O.C.U.S.© Top 12

A weekly board of 12 stocks, one trade plan per stock:

- **BUY** on a close above resistance (the lowest level above the close)
- **SELL** on a close below support (the highest level below the close)
- **BUY THE DIP** at the highest level at least 1% under support

The levels come from fixed rules: the 20 / 50 / 200-day moving averages, this week's and last week's high and low, the 20-day high and low, and the 52-week high and low. Every number shows its math.

**Live page:** https://jachbit.github.io/FOCUS-TOP12/

## What is on the page

- **Top 12**: 12 tiles showing the close, week and day %, volume against the 50-day average, the SMA 20 / 50 / 200, and the plan.
  - Type a ticker and press Enter to replace one.
  - Drag a #rank badge onto another tile to swap them.
  - **Details** opens 7 cards with the math, the next earnings date and EPS consensus, and fields for your own levels.
- **Chart**: daily candles, volume, SMA 20 / 50 / 200, EMA 8 / 21 and the BUY / SELL / DIP lines.
- **Group board / My list**:
  - The Group board (`public/board.json`) is the week's 12 for everyone.
  - My list is your own 12, kept in your browser.
  - **Share link** copies a link that opens a list.
- **Friday close / Live**: last week's close (the levels stay put all week) or today's price every 30 seconds.
- **PDF cards** (2 pages: snapshots and plans) and **CSV**.

## Data

Free public data, no account, no keys:

- Daily bars and prices: Yahoo Finance (Stooq if Yahoo fails)
- Earnings date and EPS consensus: Nasdaq

A browser page may not read those sites directly, so the page reads them through a small Cloudflare Worker, `cf-worker-top12.js`. It forwards only these 4 routes and is not an open proxy.

### Deploying the worker (once, free)

1. Go to dash.cloudflare.com → **Workers & Pages** → **Create** → **Worker**.
2. Name it `top12-proxy` and click **Deploy**.
3. Click **Edit code**, replace everything with `cf-worker-top12.js`, and click **Deploy**.
4. Check that it works: `https://top12-proxy.<your-subdomain>.workers.dev/chart/MU?interval=1d&range=5d` returns JSON.

The page expects the worker URL set in `WORKER` in `src/lib/data.ts`.

## Updating the Group board each week

Edit `public/board.json`: `week`, `tickers` (12), an optional `note`, and optional `levels` per ticker. For example:

```json
"levels": { "MU": { "resistance": 777, "support": 698, "dip": 654, "note": "by eye" } }
```

Then run `npm run build`, commit, and push. Everyone gets the new board on their next load.

## Run it locally

Run `start.bat`, or `npm install` then `npm run dev`. The page opens at http://localhost:8144, with a local proxy, so no worker is needed.

- `npm test` checks the level rules. It includes a 1:1 cross-check against the original Python engine.
- `npm run build` writes `docs\`, which GitHub Pages serves.

## Credits

The idea comes from the weekly "top 12" review by The Hostile Takeover on YouTube (https://www.youtube.com/@TheHostileTakeoverTV; the 2026-12-12 video: https://youtu.be/qWld43uUpeo). The levels here come from fixed rules, not from the video. The window shell is adapted from Edge Scanner dashboard-v2 (MIT; see `LICENSE-edge-scanner.txt` and `NOTICE-edge-scanner.txt`). Charts use TradingView Lightweight Charts (Apache-2.0).

Trading is risky. This is for personal research, not financial advice.

© 2026 Jachbit · linktr.ee/jachbit
