# Base Dashboard — basedashboard.me

Standalone static website (plain HTML/CSS/JS, no build step) for David's
domain **basedashboard.me**. All data is fetched live in the visitor's browser:

- growthepie public API — transactions, active addresses, TVL, stablecoins,
  chain fees, median tx cost, gas per second, app fees, chain comparison
  (`https://api.growthepie.xyz/v1/metrics/chains/{chain}/{metric}.json`)
- DefiLlama — top apps by fees, DEX volume
  (`https://api.llama.fi/overview/fees/base`, `.../overview/dexs/base`)
- Base public RPC — latest block, gas, live transaction counting
  (`https://mainnet.base.org`)
- Official Base brand assets in `assets/` (exact files from David's brand kit)

## Files

- `index.html`, `style.css`, `app.js` — the whole site
- `assets/` — official Base square / Basemark logos (SVG + PNG)
- `CNAME` — contains `basedashboard.me` (GitHub Pages custom domain)
- `preview/` — local test notes

## Run locally

```bash
cd website
python3 -m http.server 8765
# open http://localhost:8765/
```

## Deploy (GitHub Pages + Namecheap) — NOT done yet

1. Create a public GitHub repo (suggested name: `basedashboard`) under
   `sagorroy844` and push the contents of this `website/` folder to the
   `main` branch root (so `index.html` and `CNAME` sit at repo root).
2. Repo → Settings → Pages → Source: **Deploy from a branch**, Branch:
   `main`, folder `/ (root)`. Save.
3. In the same Pages settings, Custom domain: `basedashboard.me` → Save
   (the `CNAME` file already contains this).
4. In Namecheap (account `dwad19`) → Domain List → `basedashboard.me` →
   Manage → Advanced DNS, remove the default parking records, then add:
   - A record, Host `@`, Value `185.199.108.153`
   - A record, Host `@`, Value `185.199.109.153`
   - A record, Host `@`, Value `185.199.110.153`
   - A record, Host `@`, Value `185.199.111.153`
   - CNAME record, Host `www`, Value `sagorroy844.github.io.`
   (Optional IPv6 AAAA records for `@`: `2606:50c0:8000::153`,
   `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`.)
5. Wait for DNS to propagate (minutes to a few hours). Back in GitHub
   Pages settings, wait until the DNS check passes and the HTTPS
   certificate is issued, then tick **Enforce HTTPS**.
6. Open https://basedashboard.me and check on phone + desktop: live strip,
   hero counter, charts 2D/3D, apps orbit, copy post, poster download.

Notes:
- Auto-renew for basedashboard.me is OFF (verified in Namecheap). The free
  student year expires Dec 30, 2027; renew manually before then if wanted.
- The separate free SSL offer from the Student Pack is not needed if GitHub
  Pages HTTPS is used.
- No API keys are needed. growthepie asks for at most ~10 calls/minute per
  client; this page makes ~14 calls on load and none on a timer except the
  Base RPC live strip (every 4 seconds).
