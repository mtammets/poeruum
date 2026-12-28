import { configuredLiftLedService, serveLiftLed } from './shared/mall-lift-led-server.mjs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { configuredMallLiveService, createPublicMallLiveService, serveMallLive, serveMallBuilding } from './shared/mall-live-server.mjs'
import { serveCharacterViewer } from './tools/character-viewer/server.mjs'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const liftLed = configuredLiftLedService(env)
  const live = env.MALL_LIVE_DISPLAY_TOKEN
    ? configuredMallLiveService(env, { localVisits: true })
    : createPublicMallLiveService()
  return { build: { manifest: true }, server: { fs: { deny: [
    '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
    '**/mall-building-bindings.json', '**/.private/**',
  ] } }, plugins: [react(), {
    name: 'mall-live',
    async configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0]
        if (path === '/tegelased' || path?.startsWith('/tegelased/')) {
          void serveCharacterViewer(req, res, path).catch(next); return
        }
        if (path === '/muusika' || path === '/muusika/') {
          res.writeHead(302, { Location: '/admin/kaubamaja?view=music', 'Cache-Control': 'no-store' }); res.end(); return
        }
        if (path === '/api/mall/lift-led') { void serveLiftLed(req, res, liftLed).catch(next); return }
        if (path !== '/api/mall/live' && path !== '/api/mall/building') { next(); return }
        void (path === '/api/mall/building' ? serveMallBuilding : serveMallLive)(req, res, live).catch(next)
      })
    },
  }] }
})
