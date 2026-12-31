# Base Dashboard — basedashboard.me

Standalone static website (plain HTML/CSS/JS, no build step), live at
https://basedashboard.me on GitHub Pages (repo `sagorroy844/basedashboard`,
branch `main`, root folder, custom domain from the `CNAME` file).

All data is fetched live in the visitor's browser:

- growthepie public API — transactions, active addresses, TVL, stablecoins,
  chain fees, median tx cost, gas per second, app fees, chain comparison
  (`https://api.growthepie.xyz/v1/metrics/chains/{chain}/{metric}.json`)
- DefiLlama — top apps by fees, DEX volume
  (`https://api.llama.fi/overview/fees/base`, `.../overview/dexs/base`)
- Base public RPC — latest block, gas, live transaction counting
  (`https://mainnet.base.org`)
- Official Base brand assets in `assets/` (exact files from the brand kit;
  the blue fill is the brand blue `#0052FF`)

## Files

- `index.html`, `style.css`, `app.js` — the whole site
- `assets/` — official Base square / Basemark logos (SVG), favicon,
  apple-touch-icon and Open Graph preview image (PNG)
- `CNAME` — contains `basedashboard.me` (GitHub Pages custom domain)

## Run locally

```bash
cd website
python3 -m http.server 8765
# open http://localhost:8765/
```

## Deploy an update

Push the contents of this folder to the `main` branch root of the repo
(`index.html` and `CNAME` at repo root). GitHub Pages rebuilds automatically.
CSS/JS are versioned with a `?v=` query in `index.html`; bump it when they
change so returning visitors do not run stale code.

DNS for the custom domain (at the registrar): A records for `@` pointing to
GitHub Pages (`185.199.108.153`, `185.199.109.153`, `185.199.110.153`,
`185.199.111.153`) and a CNAME for `www` pointing to
`sagorroy844.github.io.`. Enforce HTTPS is on in the repo Pages settings.

Notes:

- No API keys are needed.
- Daily data refreshes hourly in an open tab and when the tab becomes
  visible again after 30 minutes; the live block/gas strip polls the Base
  RPC every 4 seconds.
