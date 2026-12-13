import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Static app, no server: built into docs/ so GitHub Pages can serve it from the repo's /docs folder.
// base './' keeps every asset path relative, so it works on localhost:8144 and under /FOCUS-TOP12/.

/** `npm run dev` only: the same routes as cf-worker-top12.js under /px, so the page has data before the worker is deployed. */
function devProxy(): Plugin {
  const SYM = /^[A-Z0-9.\-^=]{1,12}$/
  return {
    name: 'ft12-dev-proxy',
    configureServer(server) {
      server.middlewares.use('/px', async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://x')
        const [route, raw] = url.pathname.split('/').filter(Boolean)
        const sym = decodeURIComponent(raw ?? '').toUpperCase()
        const targets: Record<string, string> = {
          chart: `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=${url.searchParams.get('interval') ?? '1d'}&range=${url.searchParams.get('range') ?? '2y'}&includePrePost=false`,
          stooq: `https://stooq.com/q/d/l/?s=${encodeURIComponent(sym.toLowerCase().replace(/\./g, '-'))}.us&i=d`,
          earnings: `https://api.nasdaq.com/api/analyst/${encodeURIComponent(sym)}/earnings-date`,
          forecast: `https://api.nasdaq.com/api/analyst/${encodeURIComponent(sym)}/earnings-forecast`,
        }
        const target = SYM.test(sym) ? targets[route] : undefined
        if (!target) { res.statusCode = 400; res.end('{"error":"bad request"}'); return }
        try {
          const r = await fetch(target, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json, text/plain, text/csv, */*' } })
          res.statusCode = r.status
          res.setHeader('Content-Type', route === 'stooq' ? 'text/csv' : 'application/json')
          res.end(await r.text())
        } catch {
          res.statusCode = 502; res.end('{"error":"upstream failed"}')
        }
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), devProxy()],
  build: { outDir: 'docs', emptyOutDir: true },
  server: { port: 8144, strictPort: true },
  preview: { port: 8144, strictPort: true },
})
