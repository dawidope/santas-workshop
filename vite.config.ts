import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// `netlify dev` (CLI 27) sends every non-static path to the Netlify Server handler, so the UI is
// served by Vite on 5174 and /api and /ws are proxied to the real server on the netlify dev port.
const netlifyDev = process.env.NETLIFY_DEV_URL ?? 'http://localhost:8893'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': netlifyDev,
      '/ws': { target: netlifyDev, ws: true },
    },
  },
})
