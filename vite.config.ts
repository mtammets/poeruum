import { configuredLiftLedService, serveLiftLed } from './shared/mall-lift-led-server.mjs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { configuredMallLiveService, serveMallLive, serveMallBuilding } from './shared/mall-live-server.mjs'
import { configuredMallRadioService, serveMallRadio } from './shared/mall-radio-server.mjs'
import { configuredMusicAdmin } from './tools/music-admin/production.mjs'
import { serveCharacterViewer } from './tools/character-viewer/server.mjs'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const liftLed = configuredLiftLedService(env)
  const live = configuredMallLiveService(env, { localVisits: true })
  const radio = configuredMallRadioService(env)
  const publicRadioPreview = !env.MALL_RADIO_SOURCE_URL && env.MALL_RADIO_ENABLED !== 'false'
  let music: ReturnType<typeof configuredMusicAdmin> | undefined
  return { server: { fs: { deny: [
    '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
    '**/mall-building-bindings.json', '**/.private/**',
  ] }, proxy: publicRadioPreview ? {
    '/api/mall/radio': {
      target: 'https://kaubamaja.poeruum.ee', changeOrigin: true, proxyTimeout: 20000,
      configure(proxy) {
        // The development preview listens to the same public radio as visitors.
        // Local sessions and credentials must never accompany these requests.
        proxy.on('proxyReq', request => { request.removeHeader('authorization'); request.removeHeader('cookie') })
      },
    },
  } : undefined }, plugins: [react(), {
    name: 'mall-live',
    async closeBundle() { await music?.close(); await radio.close() },
    async configureServer(server) {
      music = configuredMusicAdmin(env, { development: true })
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0]
        if (path === '/tegelased' || path?.startsWith('/tegelased/')) {
          void serveCharacterViewer(req, res, path).catch(next); return
        }
        if (path === '/muusika' || path === '/muusika/') {
          res.writeHead(302, { Location: '/admin/kaubamaja?view=music', 'Cache-Control': 'no-store' }); res.end(); return
        }
        if (path === '/api/admin/music' || path?.startsWith('/api/admin/music/')) {
          void music!.handle(req, res, path).catch(next); return
        }
        if (path === '/api/mall/lift-led') { void serveLiftLed(req, res, liftLed).catch(next); return }
        if (path === '/api/mall/radio' || path?.startsWith('/api/mall/radio/')) {
          if (publicRadioPreview && ['GET', 'HEAD'].includes(req.method || '')) { next(); return }
          void serveMallRadio(req, res, radio).catch(next); return
        }
        if (path !== '/api/mall/live' && path !== '/api/mall/building') { next(); return }
        void (path === '/api/mall/building' ? serveMallBuilding : serveMallLive)(req, res, live).catch(next)
      })
    },
  }] }
})
