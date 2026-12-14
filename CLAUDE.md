# FOCUS-TOP12 - project rules (extends the global CLAUDE.md)

- Two things share this folder:
  1. **The GitHub Pages app** (public, no credentials): a static Vite/React/zustand page with the window shell from FOCUS-RR-PLANNER / FOCUS-FUTURES-EDGE. It builds to `docs\` (vite outDir, base './'). Port 8144: `start.bat` = `npm run dev`, with a dev proxy for the data routes.
  2. **Local files for the Edge Scanner "Top 12" window** (gitignored): `notes\` (plan / as-built), `generate_cheatsheet.py` + `pdf_superseded.py` (cheat sheet), and the study PDFs. The window's code lives in `edge-scanner` (scanner/top12.py, dashboard-v2/src/windows/top12).
- **Never publish the study PDFs** (`FOCUS Top 12 Study*.pdf`): they hold frames from the video. `*.pdf` is gitignored. The README credits the video as the idea only.
- **The level rules live in `src/lib/engine.ts`**, a 1:1 port of edge-scanner `scanner/top12.py`. `npm test` (`scripts/verify_top12.ts`) mirrors `tests/test_top12.py` and cross-checks against Python output in `scripts/fixture_py.json` (written by `scripts/make_fixture.py` with the edge-scanner venv). Change a rule in BOTH engines, regenerate the fixture, and run `npm test`.
- **Data**: `src/lib/data.ts`. Yahoo v8 chart (2y daily), with Stooq CSV as the fallback and Nasdaq earnings-date / earnings-forecast. Calls go through the project's own Cloudflare Worker `cf-worker-top12.js` (`top12-proxy`, deployed by the user; URL in `WORKER`). The dev proxy in `vite.config.ts` mirrors its routes. Keep the two in step.
- **Live merge**: today's price goes in only when Yahoo's `regularMarketTime` is today in ET, so a holiday never makes a fake bar.
- **Group board** = `public/board.json` (week, 12 tickers, optional note and levels shown as GROUP). Update it weekly, then build and push.
- **Storage keys**: ft12-state-v1 (list, mode, my levels, chart ticker), ft12-layout-v1, ft12-theme, ft12-chart-v1, ft12-proxy (optional worker override), ft12-alarms-v1 (armed bells, alarm sound, desktop notice), ft12-alarms-log-v1 (today's alarm log). Pop-out channel: ft12-popout-<port>.
- **Alarms (v1.1.0)**: `src/lib/top12Alarms.ts` is a 1:1 copy of edge-scanner `dashboard-v2/src/lib/top12Alarms.ts` (change a rule in BOTH). `src/lib/alarms.ts` = store, 30 s Yahoo poll (`quoteNow`, range=1d) in market hours, 5 min outside; a Yahoo trade time at or after 16:00 ET = the official close for the close check.
- **PDF**: `src/lib/exports.ts` `buildCards()`, a 1:1 port of edge-scanner `scanner/top12_pdf.py`. jsPDF is Latin-1 only, so every string goes through L1(). White page, LIGHT_GREY bands, orange left bar and rule, 3-line footer. CSV file name: `FOCUS_Top12_<Group|MyList>_<ts>.csv`.
- **Chart**: Lightweight Charts 4.2.3. Theme colours go through `css()`, which turns Daylight's oklch() into rgba(), because LWC cannot parse oklch. `rightOffset` 14 keeps the plan labels off the candles (rule 18).
- Bump `APP_VERSION` in `src/lib/version.ts` on every change. Run `npm run build` so `docs\` matches `src\`.
- **GitHub**: own public repo jachbit/FOCUS-TOP12 (nested .git in this folder). Pages = main /docs. List it in FOCUS-Projects (rule 17).
