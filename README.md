# Santa's Workshop

A cooperative Christmas game for a family: phones write letters, a tablet packs gifts, a TV shows the North Pole board.
Vite + React SPA, Netlify Server (Hono, WebSockets), Netlify Blobs.

## Running locally

```
npm install
npm run dev     # netlify dev --port 8893 (Netlify Server + local Blobs sandbox, Vite started on 5174)
npm test        # vitest run
npm run build   # tsc -b && vite build
```

Open **http://localhost:5174** (Vite), not 8893. `netlify dev` (CLI 27) sends every path that is not a static file in `dist` to the Netlify Server handler, so on 8893 the UI and deep links (`/w/PINE-427`, `/demo`, `/lab`) return the server's 404. Vite serves the SPA and its fallback for deep links on 5174, and `vite.config.ts` proxies `/api` and `/ws` (WebSockets included) to the real server on 8893 (override with `NETLIFY_DEV_URL`). The production rewrites in `netlify.toml` are unaffected.

Ports: 8888 and 8892 are held by Docker/WSL on the dev machine, hence `--port 8893`; Vite uses 5174.

## Deploy rule

The repository is NOT connected to Netlify. Every push to `main` would be a production deploy (15 credits), so GitHub only stores code.
Deploy from the CLI only:

- `netlify deploy --build` for draft deploys used for testing (0 credits).
- `netlify deploy --build --prod` for production, at most 3 times in total.

Never run `netlify init` or enable continuous deployment.

## Netlify site

- Site name: `santas-workshop-north-pole` (`santas-workshop` was taken)
- Site id: `<site id>`
- Production URL: https://santas-workshop-north-pole.netlify.app (not deployed yet)
- Admin: https://app.netlify.com/projects/santas-workshop-north-pole
- Linked locally via `netlify link --id <siteId>` (`.netlify/` is gitignored); no Git connection.

Draft procedure (0 credits):

```
netlify deploy --build        # prints the Draft URL
BASE=<draft-url> node scripts/smoke.mjs   # expects SMOKE PASSED
```

If the draft returns 401, Netlify login protection (`sso_login`) is on for the team; it must be turned off in the Netlify UI.

Production deploys used: 1 (2026-12-05) - https://santas-workshop-north-pole.netlify.app
