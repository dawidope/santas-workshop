# Santa's Workshop

A cooperative Christmas game for a family: phones write letters, a tablet packs gifts, a TV shows the North Pole board.
Vite + React SPA, Netlify Server (Hono, WebSockets), Netlify Blobs.

## Running locally

```
npm install
npm run dev     # netlify dev --port 8892 (app + server + local Blobs)
npm test        # vitest run
npm run build   # tsc -b && vite build
```

Ports: Netlify dev on 8892, Vite on 5174 (8888 is taken by Docker/WSL on the dev machine).

## Deploy rule

The repository is NOT connected to Netlify. Every push to `main` would be a production deploy (15 credits), so GitHub only stores code.
Deploy from the CLI only:

- `netlify deploy --build` for draft deploys used for testing (0 credits).
- `netlify deploy --build --prod` for production, at most 3 times in total.

Never run `netlify init` or enable continuous deployment.

Production deploys used: 0
