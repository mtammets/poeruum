import { configuredLiftLedService, serveLiftLed } from './shared/mall-lift-led-server.mjs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { configuredMallLiveService, serveMallLive, serveMallBuilding } from './shared/mall-live-server.mjs'
import { configuredMallRadioService, serveMallRadio } from './shared/mall-radio-server.mjs'
import { createMusicAdmin } from './tools/music-admin/http.mjs'
import { serveCharacterViewer } from './tools/character-viewer/server.mjs'
import { fileURLToPath } from 'node:url'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const liftLed = configuredLiftLedService(env)
  const live = configuredMallLiveService(env, { localVisits: true })
  const radio = configuredMallRadioService(env)
  let music: Awaited<ReturnType<typeof createMusicAdmin>> | undefined
  return { server: { fs: { deny: [
    '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
    '**/mall-building-bindings.json', '**/.private/**',
  ] } }, plugins: [react(), {
    name: 'mall-live',
    async closeBundle() { music?.stop(); await radio.close() },
    async configureServer(server) {
      music = await createMusicAdmin(fileURLToPath(new URL('./.private/music-admin/', import.meta.url)))
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0]
        if (path === '/tegelased' || path?.startsWith('/tegelased/')) {
          void serveCharacterViewer(req, res, path).catch(next); return
        }
        if (path === '/muusika' || path?.startsWith('/muusika/') || path?.startsWith('/api/music-admin/')) {
          void music!.handle(req, res, path).catch(next); return
        }
        if (path === '/api/mall/lift-led') { void serveLiftLed(req, res, liftLed).catch(next); return }
        if (path === '/api/mall/radio' || path?.startsWith('/api/mall/radio/')) {
          void serveMallRadio(req, res, radio).catch(next); return
        }
        if (path !== '/api/mall/live' && path !== '/api/mall/building') { next(); return }
        void (path === '/api/mall/building' ? serveMallBuilding : serveMallLive)(req, res, live).catch(next)
      })
    },
  }] }
})
