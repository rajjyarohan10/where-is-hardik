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

## How live data works

```
browser (GitHub Pages) --every 60s--> relay Worker (Cloudflare, free) --at most 1/75s--> oneworld virtual
```

oneworld virtual asked for **no more than one request a minute**, and their live feed is a stream the browser
can't read directly (no CORS). So `worker/` is a tiny Cloudflare Worker that:

- reads their stream once (at most every 75 seconds, however many people visit), keeps only Hardik's flight, and closes it;
- logs his flights as they start and finish (a cron checks every 5 minutes even when nobody has the site open), so "last 3 flights" is real;
- answers `GET /live` with his flight and history. It never exposes his name, passengers or anyone else's flights.

Between updates the site estimates the plane's position from its heading and ground speed, and eases into each
real position when it arrives. If data is more than 5 minutes old it says "Can't reach live data" instead of guessing.

### Deploy the relay (one time)

You need a free Cloudflare account. No credit card required.

```bash
cd worker
npm install
npx wrangler login       # opens a browser
npm run deploy           # prints https://where-is-hardik-relay.<you>.workers.dev
```

Then put that URL in `.env.production` at the repo root, commit, and push:

```
VITE_RELAY_URL=https://where-is-hardik-relay.<you>.workers.dev
```

Without `VITE_RELAY_URL` the site runs in **demo mode** with a clearly labelled pretend flight
(use the DEMO DATA pill, or `?demo=resting`).

`public/flights.json` is only a fallback: it tops up the recent-flights list until the relay has logged three real ones.
Settings (pilot ID, allowed websites) are in `worker/wrangler.toml`.

### Tests

```bash
cd worker && npm test    # stream parser + flight log
npm run typecheck
```

## Deploying to GitHub Pages

`vite.config.ts` uses `base: './'`, so `dist/` works under `https://<user>.github.io/where-is-hardik/`.
Publish `dist/` with whichever method you prefer (Pages "GitHub Actions" source, or a `gh-pages` branch).

## Credits and data

- Map tiles: Esri World Dark Gray. Keep the attribution. If you ever get heavy traffic, switch provider in `src/config.ts`.
- Other traffic: VATSIM public data feed.
- Land dots on the loading globe: Natural Earth (public domain).
- Aircraft photos: Wikimedia Commons, credited under each photo (list in `src/aircraft.ts`).
- Qatar Airways logo: a trademark of Qatar Airways, used here by a fan. This site is not affiliated with the airline.
- Plane icon: Material Design icons (Apache 2.0).
