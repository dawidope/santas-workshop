import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// `netlify dev` (CLI 27) sends every non-static path to the Netlify Server handler, so the UI is
// served by Vite on 5174 and /api and /ws are proxied to the real server on the netlify dev port.
// That port is set in one place, package.json's "dev" script (`netlify dev --port 8893`), and read from there.
function netlifyDevPort(): string {
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { scripts?: { dev?: string } }
  const port = /--port[=\s]+(\d+)/.exec(pkg.scripts?.dev ?? '')?.[1]
  if (!port) throw new Error('package.json: the "dev" script must run `netlify dev --port <port>`')
  return port
}

const netlifyDev = process.env.NETLIFY_DEV_URL ?? `http://localhost:${netlifyDevPort()}`

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': netlifyDev,
      '/ws': { target: netlifyDev, ws: true },
    },
  },
})
