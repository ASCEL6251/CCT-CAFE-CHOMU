# CCT Family Restro & Cafe: immersive 3D website (prototype)

A scroll-driven 3D walkthrough of CCT, Chomu (Rajasthan), from the road-side kiosk
through the garden, the gateway and the lawn up to the rooftop tent deck, followed by
the spaces, menu, film, gallery, reviews, franchise and visit sections.

Built with **Astro** (static output), **three.js** (3D), **GSAP + ScrollTrigger** and
**Lenis** (smooth scroll). It is deployed as static files on **Cloudflare Workers**.

## Run locally

Requires Node **22.23.4 or newer** (the repo pins Node 24 in `.node-version`).

```sh
npm install
npm run dev        # http://localhost:4321
npm run build      # production build into ./dist
npm run preview    # serve ./dist locally
```

## Deploy on Cloudflare Workers (GitHub connected)

The repo already contains everything Cloudflare needs:

| File | Purpose |
| --- | --- |
| `wrangler.jsonc` | Worker name `cct-cafe`, serves `./dist` as static assets |
| `public/_headers` | Cache and security headers (copied into `dist/`) |
| `.node-version` | Build image uses Node 24 (Astro needs ≥ 22.23.4) |
| `package.json` | `wrangler` pinned as a devDependency, so the deploy step uses a known version |

### One-time setup in the Cloudflare dashboard

1. Go to **Workers & Pages → Create → Workers → Import a repository**.
2. Connect GitHub (your account) and pick **`ASCEL6251/CCT-CAFE-CHOMU`**.
3. Use these build settings:
   - **Project / Worker name:** `cct-cafe` (must match `name` in `wrangler.jsonc`)
   - **Production branch:** `main`
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
   - **Root directory:** `/` (leave empty)
4. Click **Save and Deploy**. The site goes live on `https://cct-cafe.<your-subdomain>.workers.dev`.

After that, every push to `main` builds and deploys automatically. Pull requests and
other branches get preview builds if you turn on **non-production branch builds**.

### Custom domain (optional)

Worker → **Settings → Domains & Routes → Add → Custom domain**, then enter
e.g. `cctcafe.in` (the domain must be on your Cloudflare account).

### Deploy from your machine instead (optional)

```sh
npx wrangler login
npm run deploy     # astro build && wrangler deploy
```

## Project structure

```text
public/
  3d/          optimised CC0 models, textures, trees, night HDRI and day sky photo
  media/       real photos + sped-up walkthrough video of the cafe
  _headers     Cloudflare cache/security headers
scripts/
  optimize-assets.py   recompresses raw Poly Haven downloads into public/3d
  hdr-to-sky.mjs       converts a .hdr sky into the tone-mapped day-sky JPEG
src/
  data/cafe.ts         all business details, chapters, menu, reviews, gallery
  layouts/Layout.astro head, SEO + JSON-LD, fonts
  pages/index.astro    page markup
  scripts/main.ts      UI: nav, mobile sheet, day/night switch, scroll animations
  scripts/journey.ts   camera path, scroll mapping, bloom, day/night lighting
  scripts/veil.ts      smoke-veil transition (opening reveal + day/night)
  scripts/scene/       3D world, procedural textures, asset loading
  styles/global.css    design tokens (night/day) and all styles
```

## Content still to confirm with the owner

- Menu items beyond those mentioned in reviews (momos, chilli/honey potato,
  Manchurian, pizza, shakes) are placeholders; no prices are shown.
- Reviews are short paraphrases of Google reviews.
- Franchise investment ranges and support copy are placeholders; the form only
  opens WhatsApp (no backend).

## Asset credits

3D models, textures and skies are CC0 from [Poly Haven](https://polyhaven.com);
trees were generated with [ez-tree](https://github.com/dgreenheck/ez-tree) (MIT)
and baked to GLB. Photos and video are the client's own.
