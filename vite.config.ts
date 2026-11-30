import { defineConfig, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

// Dev only: the app lives under /ippms-redesign/. Without this, reloading or opening the bare
// "/ippms-redesign" address (which the Home link produces) shows Vite's "did you mean…" page.
function redirectBareBase(): Plugin {
  return {
    name: 'redirect-bare-base',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/ippms-redesign') { res.statusCode = 302; res.setHeader('Location', '/ippms-redesign/'); res.end(); return }
        next()
      })
    },
  }
}

// Dev only: keeps accounts and other prototype data in .data/store.json so every browser profile shares them.
// Local machine only (loopback requests). This file holds password hashes and personal data: it is git-ignored.
function sharedStore(): Plugin {
  const file = path.resolve('.data/store.json')
  type Store = { rev: number; data: Record<string, string> }
  const read = (): Store => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return { rev: 0, data: {} } } }
  const handler: Connect.NextHandleFunction = (req, res, next) => {
    const url = (req.url ?? '').split('?')[0]
    if (url !== '/ippms-redesign/__store') return next()
    const ip = req.socket.remoteAddress ?? ''
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip)) { res.statusCode = 403; res.end('local only'); return }
    res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store')
    if (req.method === 'GET') { res.end(JSON.stringify(read())); return }
    if (req.method === 'PUT') {
      let body = ''
      req.on('data', (c) => { body += c; if (body.length > 20_000_000) req.destroy() })
      req.on('end', () => {
        try {
          const { set = {}, del = [] } = JSON.parse(body) as { set?: Record<string, string>; del?: string[] }
          const s = read()
          for (const [k, v] of Object.entries(set)) if (k.startsWith('ippms_')) s.data[k] = String(v)
          for (const k of del) delete s.data[k]
          s.rev += 1
          fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(s))
          res.end(JSON.stringify({ rev: s.rev }))
        } catch { res.statusCode = 400; res.end('{}') }
      })
      return
    }
    res.statusCode = 405; res.end('{}')
  }
  return { name: 'shared-store', configureServer(s) { s.middlewares.use(handler) }, configurePreviewServer(s) { s.middlewares.use(handler) } }
}

export default defineConfig({
  plugins: [react(), redirectBareBase(), sharedStore()],
  base: '/ippms-redesign/',
})
