import { configuredLiftLedService, serveLiftLed } from './shared/mall-lift-led-server.mjs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { configuredMallLiveService, serveMallLive, serveMallBuilding } from './shared/mall-live-server.mjs'
import { configuredMallRadioService, serveMallRadio } from './shared/mall-radio-server.mjs'
import { withLocalPreviewRadio } from './shared/mall-local-radio-server.mjs'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const liftLed = configuredLiftLedService(env)
  const live = configuredMallLiveService(env, { localVisits: true })
  const radio = withLocalPreviewRadio(configuredMallRadioService(env), env)
  return { server: { fs: { deny: [
    '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
    '**/mall-building-bindings.json',
  ] } }, plugins: [react(), {
    name: 'mall-live',
    closeBundle() { return radio.close() },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0]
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
