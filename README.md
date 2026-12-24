# where-is-hardik

A tiny site that answers one question: is Hardik flying right now?

- **Flying:** live map with his plane highlighted. Click it for route, altitude, speed, ETA (Eastern time, UTC in small text).
- **Resting:** "Hardik is resting 😴" plus his last 3 flights. Click one to see its route.
- Other planes (up to 800, from VATSIM) are dim scenery and not clickable.

Stack: Vite + TypeScript + Leaflet. No backend. Static files only.

## Run it

Node 20+ required.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # outputs dist/, ready for GitHub Pages
```

## Demo data (important)

Hardik flies on oneworld virtual, not VATSIM, so his live position has no real source yet.
Until that's sorted, the site shows a **clearly labelled demo flight** (QTR556 DOH to BOM, sped up 20x).
Use the DEMO DATA pill (or `?demo=resting`) to switch between flying and resting.

His "recent flights" come from `public/flights.json`, hand-entered from his oneworld profile. Edit it freely.

To go real:

1. Get oneworld virtual's permission and endpoint for his live data (their `robots.txt` asks bots to avoid `/pilots/` and `/flights/`).
2. Add a source next to `src/demo.ts` that returns a `LiveFlight` (see `src/types.ts`) and select it in `src/config.ts`. Remove the `demo` bar once real.
3. Replace `public/flights.json` with a daily scheduled job that writes the same shape.

## Deploying to GitHub Pages

`vite.config.ts` uses `base: './'`, so `dist/` works under `https://<user>.github.io/where-is-hardik/`.
Publish `dist/` with whichever method you prefer (Pages "GitHub Actions" source, or a `gh-pages` branch).

## Credits and data

- Map tiles: Esri World Dark Gray. Keep the attribution. If you ever get heavy traffic, switch provider in `src/config.ts`.
- Other traffic: VATSIM public data feed.
- Land dots on the loading globe: Natural Earth (public domain).
- Plane icon: Material Design icons (Apache 2.0).
