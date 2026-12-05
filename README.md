# Elakaya

*Cardamom auction prices, made simple.* ("Elakaya" is from ഏലക്കായ, Malayalam for cardamom.)

React web app showing published small cardamom e-auction results from the
[Spices Board of India](https://www.indianspices.com/marketing/price/domestic/daily-price-small.html):
latest-auction dashboard, auctioneer-wise results, auctioneer comparison and price history (Phase 1 of the BRD).

> These are **results published after each auction, not live bidding prices** (BR-010).
> Figures are for information only and are not investment advice.

## How it works

```
Spices Board pages ──(every 20 min)──> scripts/fetch-prices.mjs ──> public/data/auctions.json ──> React app
                                         quick check · clean ·          sync-log.json             (re-checks status.json
                                         validate · dedupe              status.json                every 5 min)
```

- The source page has no API and doesn't allow requests from browsers on other sites,
  so the browser can't read it directly. A Node script (no dependencies) fetches it on a schedule
  and writes static JSON. The app is a static site that reads that JSON, so no backend or database
  is needed for Phase 1.
- **Near-real-time checks.** Each run first reads the small "Daily Price" page (~125 KB), which lists the latest results.
  If nothing there is new, the run stops and only `status.json` is updated. If something is new, or once every 20 hours,
  it downloads the archive page (~1.5 MB), which embeds every result since 07-11-2014 with its source ID, and merges it.
  The source sends no caching headers, so this two-step approach is what keeps the load low.
- **Open pages refresh themselves.** The app re-reads `status.json` every 5 minutes while the tab is visible. When it shows
  new results, the app reloads the data and shows a "New auction results published" notice. These are still
  published results, not live bidding.
- Each record keeps the Spices Board **source record ID**. Re-syncs merge by that ID, so official corrections
  overwrite the old values and no duplicates are created (BR-006). Records that drop out of the source are kept (BR-004).
- If a fetch fails, or the source returns far fewer rows than are stored, the existing data is kept
  and the failure is written to `sync-log.json` and `status.json` (NFR-002). Check status, full downloads and
  failures appear on the **Sources** page.

### Data cleaning rules

| Source issue | Handling |
|---|---|
| Indian digit grouping / stray spaces (`1,05,313.2`, `44,677.7 `) | Parsed; record marked `cleaned` |
| Malformed decimals (`3169.59.00`, `3666..00`, `4111\t.00`) | Parsed to the intended value; marked `cleaned` |
| Price `0` or blank | Shown as **Unavailable**, never ₹0 (BR-007) |
| No average price, average above maximum, sold above arrived | Marked `invalid`; excluded from all figures (BR-005) |
| Same date, auctioneer and figures under two IDs | Later ID marked `duplicate`; excluded |

Averages across auctions are **weighted by quantity sold**.

## Languages

English and Malayalam, switched from the header button. The choice is saved in the browser; first-time visitors whose
browser is set to Malayalam get Malayalam automatically.

- All UI text lives in `src/i18n/en.ts` and `src/i18n/ml.ts`. TypeScript fails the build if a Malayalam string is missing,
  and a unit test checks every string uses the same `{placeholders}` in both languages.
- Digits, ₹ amounts and DD-MM-YYYY dates use the same Indian format in both languages; month names and units (kg/കിലോ) are translated.
- Auctioneer names, source record IDs, data-check notes and CSV column headers stay in English.
- **The Malayalam text is a first draft. Have a native speaker familiar with cardamom auction terms review `ml.ts` before release.**
- Fonts (Inter and Noto Sans Malayalam) are bundled with the app, not loaded from a third-party CDN.

## Design

Minimal, flat style in the manner of modern trading apps: white surfaces, hairline dividers, light-weight figures,
one blue accent, green/red only for price direction. Desktop has a left-hand **auctioneer watchlist** (latest average and
change vs each auctioneer's previous auction); phones get a bottom tab bar and the watchlist on the Today page.
Design tokens are in `src/index.css`.

## Light and dark mode

- Follows the device's light/dark setting by default; the sun/moon button in the header overrides it, and the choice is remembered.
- A small inline script in `index.html` sets the theme before the first paint, so dark-mode users don't see a white flash.
  If you add a Content Security Policy, allow this script by hash or move it to a file.
- Colours are tokens in `src/index.css` (light values in `@theme`, dark overrides under `[data-theme='dark']`).
  Charts read the same tokens, so new colours only need adding in one place.

## Loading experience

- **First visit:** a cardamom-sprig splash (swaying pods, popping seeds) shows for at least 0.9 s and at most 1.8 s.
  If the data is still loading after that, page-shaped **skeleton loaders** take over so the layout appears straight away.
- **Everything else:** each page and the charting library load on demand, with skeletons shaped like the page,
  the auctioneer watchlist and each chart while they load. Animations are switched off for viewers who prefer reduced motion.
- To review the loading states locally, add `?slow=5000` to the URL in `npm run dev` (delays the data by 5 s).
  This only works in development; it is removed from production builds.

## Getting started

Requires Node 20 or later.

```powershell
npm install
npm run dev            # http://localhost:5173
```

Other commands:

```powershell
npm run fetch:prices   # refresh public/data from the source
npm test               # unit tests (parser, dedupe, analytics, formatting)
npm run build          # type-check and build static site into dist/
```

## Checking for new results

### Check now and auto-fetch (app server)

`npm start` runs a small Node server (`server/index.mjs`, no extra dependencies) that serves the built app and:

- **Auto-fetches every 20 minutes**, Monday–Saturday 09:30–20:10 IST, plus a full refresh at 21:00 IST every night.
  Set `LIVE_FETCH=off` to turn automatic checks off.
- Provides **Check now**: the refresh icon in the header and the button on the Sources page ask the server to check
  the Spices Board straight away. The page then reloads the data and says what was found.
- Protects the source: only one check runs at a time, and the source is contacted **at most once every 2 minutes**
  however many people press Check now (others get the latest result and a countdown).
- Refuses Check now requests coming from other websites.

```powershell
npm run build
npm start                  # http://127.0.0.1:8080
```

Environment variables: `PORT` (default 8080), `HOST` (default 127.0.0.1), `LIVE_FETCH` (`off` to disable auto-fetch),
`DATA_DIR` (default `dist/data`). In `npm run dev`, Check now works too; auto-fetch is off unless `LIVE_FETCH=on`.

The status endpoint is `GET /api/refresh`; `POST /api/refresh` runs a check.

### Static hosting (no app server)

If the app is deployed as plain static files, the Check now controls hide themselves and the data must be refreshed by a
scheduler instead, running the same sync code:

- **Server cron, Jenkins, or an Azure/AWS scheduled job**, for a server on IST:

  ```cron
  */20 9-20 * * 1-6  cd /srv/elakka && node scripts/fetch-prices.mjs --out /srv/elakka/dist/data
  30 21 * * *        cd /srv/elakka && node scripts/fetch-prices.mjs --full --out /srv/elakka/dist/data
  ```

  (Use `*/20 4-14 * * 1-6` and `30 15 * * *` if the server clock is UTC.)
- **GitHub Pages**: `.github/workflows/deploy-pages.yml` does the checking and redeploying for you (see Deployment).

Don't run a scheduler *and* the app server's auto-fetch against the same data folder; pick one.

**Load on the source.** A quick check downloads about 125 KB; a full download about 1.5 MB. A typical auction day is
33 quick checks plus 2–3 full downloads, roughly 8–9 MB a day, plus any manual checks (at most one every 2 minutes).

## Deployment

### GitHub Pages

`.github/workflows/deploy-pages.yml` publishes the site to `https://<user>.github.io/<repo>/` and keeps the data fresh:

| When | What it does |
|---|---|
| Push to `main` | Runs the tests, builds, deploys |
| Every 20 min, 09:30–20:10 IST, Mon–Sat | Quick check; if new results arrived, commits `public/data` and redeploys |
| 21:00 IST daily | Full archive refresh (picks up corrections), commits, redeploys |
| Actions tab → *Deploy to GitHub Pages* → *Run workflow* | Check now (tick *full* for a full refresh), then redeploy |

One-time setup:

1. Push the project to a GitHub repository whose default branch is `main`.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. **Settings → Actions → General → Workflow permissions: Read and write** (so the scheduled job can commit new data).
4. Run the workflow once from the Actions tab, or push a commit.

Notes:

- The build sets the base path to `/<repo>/` automatically. For a user site (`<user>.github.io`) or a custom domain it
  uses `/`; to force a value, add a repository variable `SITE_BASE` (for example `/`).
- `404.html` is a copy of the app page, so direct links such as `/<repo>/history` work.
- Pages has no server, so the in-app **Check now** button hides itself; use *Run workflow* instead.
- Quick checks that find nothing new don't commit, so "Last checked" on the site updates when results change and at
  least nightly (the 21:00 refresh always writes the log).
- GitHub may run scheduled jobs several minutes late, and pauses schedules in repositories with no activity for 60 days
  (the data commits normally count as activity).
- GitHub Pages on a private repository needs a paid plan; on a public repository the code and data are public.
- When building locally in Git Bash on Windows, set `MSYS_NO_PATHCONV=1` before `VITE_BASE=/repo/ npm run build`;
  otherwise Git Bash rewrites the path and the build stops with a clear error.

### Own server

**With the app server (recommended):** run `npm start` under a process manager (systemd, PM2, Windows service) and put
Nginx in front for HTTPS:

```nginx
location / {
  proxy_pass http://127.0.0.1:8080;
  proxy_set_header Host $host;
}
```

**Static only:** `npm run build` produces `dist/`. The app uses client-side routing, so send unknown paths to `index.html`:

```nginx
location / {
  try_files $uri $uri/ /index.html;
}
location /data/ {
  add_header Cache-Control "no-cache";
}
```

## Project layout

```
scripts/fetch-prices.mjs      command-line sync (cron / GitHub Pages workflow)
.github/workflows/deploy-pages.yml  GitHub Pages: test, build, deploy, scheduled data refresh
scripts/lib/sync.mjs          quick check, full fetch, merge; writes status and log
server/index.mjs              production server: static app + /api/refresh + auto-fetch
server/refresh.mjs            Check now, cooldown and the 20-minute schedule
scripts/lib/normalize.mjs     parsing, validation, dedupe, merge (pure, unit-tested)
public/data/                  generated data (auctions.json, sync-log.json, status.json)
src/lib/analytics.ts          weighted aggregates, periods, comparisons
src/lib/format.ts             ₹ / en-IN / DD-MM-YYYY / IST formatting
src/i18n/                     English/Malayalam text and the t() helper
src/components/Watchlist.tsx  auctioneer watchlist
src/pages/                    Dashboard, Results, Auctioneers, History, DataStatus
```

## Known limits and open items

- **Auction centre**: the source does not name the centre (Puttady or Bodinayakanur), so figures cover all small
  cardamom e-auctions. "Puttady only" needs another source or a confirmed auctioneer-to-centre mapping (BRD open question 1).
- **Live prices**: not available publicly. Phase 3 needs an authorised feed.
- **Lot-level prices**: not in this source (BRD open question 9).
- **Admin module, price alerts, user accounts**: these need a backend and are not in this frontend-only build.
  The fetch script's validation and sync log cover the data-quality part of FR-010.
- **Usage terms**: the Spices Board website policy allows free reproduction if the material is accurate, not misleading,
  and the source is prominently acknowledged. Get **Compliance review** before public release (BRD open question 10).
