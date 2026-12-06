# Santa's Workshop

A cooperative Christmas game for a family: phones write letters, a tablet packs gifts, a TV shows the North Pole board.
Vite + React SPA, Netlify Server (Hono, WebSockets), Netlify Blobs.

## Running locally

```
npm install
npm run dev     # netlify dev --port 8893 (Netlify Server + local Blobs sandbox, Vite started on 5174)
npm test        # vitest run
npm run build   # tsc -b && vite build
BASE=http://localhost:8893 node scripts/smoke.mjs   # one full round over HTTP and WebSockets: SMOKE PASSED
```

Dev workflow: run `npm run dev` once and leave it running. It starts `netlify dev` on **8893** (the Netlify Server
entry `netlify/server/index.ts`, the WebSocket hub and a local Blobs sandbox), which starts Vite on **5174**
(`[dev]` in `netlify.toml`). Open **http://localhost:5174** (Vite), not 8893. `netlify dev` (CLI 27) sends every path that is not a static file in `dist` to the Netlify Server handler, so on 8893 the UI and deep links (`/w/PINE-427`, `/demo`, `/lab`) return the server's 404. Vite serves the SPA and its fallback for deep links on 5174, and `vite.config.ts` proxies `/api` and `/ws` (WebSockets included) to the real server on 8893 (override with `NETLIFY_DEV_URL`). The production rewrites in `netlify.toml` are unaffected.

Ports: 8888 and 8892 are held by Docker/WSL on the dev machine, hence `--port 8893`; Vite uses 5174. The 8893 is
written once, in the `dev` script of `package.json`; `vite.config.ts` reads it from there for its proxy.

Front-end edits reload through Vite. `netlify dev` may not pick up an edit under `server/` or `shared/` by itself:
touch `netlify/server/index.ts` (change its modification time, not its content) to make it load the server again.

## Workshop codes

A workshop code is a Christmas word and three digits, `WORD-ddd`, for example `PINE-427`: 24 words and the digits
2 to 9 (never 0 or 1), so 12,288 codes. A code is typed in any case, with a dash, a space or
nothing between the word and the digits. Workshops opened before codes grew a third digit (`PINE-42`) still open
until they expire. A family workshop expires 7 days after its last change, a demo after 2 hours; an expired one is
deleted when its code is looked up, and every running instance also sweeps the store at start and every 6 hours.

## Deploy rule

The repository is NOT connected to Netlify. Every push to `main` would be a production deploy (15 credits), so GitHub only stores code.
Deploy from the CLI only:

- `netlify deploy --build` for draft deploys used for testing (0 credits).
- `netlify deploy --build --prod` for production, at most 3 times in total.

Never run `netlify init` or enable continuous deployment.

## Netlify site

- Site name: `santas-workshop-north-pole` (`santas-workshop` was taken)
- Site id: `<site id>`
- Production URL: https://santas-workshop-north-pole.netlify.app (production deploy #2, 2026-12-06, commit 4995833)
- Admin: https://app.netlify.com/projects/santas-workshop-north-pole
- Linked locally via `netlify link --id <siteId>` (`.netlify/` is gitignored); no Git connection.

Draft procedure (0 credits):

```
netlify deploy --build        # prints the Draft URL
BASE=<draft-url> node scripts/smoke.mjs   # expects SMOKE PASSED
```

If the draft returns 401, Netlify login protection (`sso_login`) is on for the team; it must be turned off in the Netlify UI.

Production deploys used: 2 of 3 (#1 2026-12-05; #2 2026-12-06, commit 4995833, smoke and pilot smoke passed on production).
No production deploys after the hackathon deadline (Tue 8.12, 08:59 Polish time) until winners are announced on 18.12.
