import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { configuredMallLiveService, serveMallLive } from './shared/mall-live-server.mjs'
import { configuredMallRadioService, serveMallRadio } from './shared/mall-radio-server.mjs'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const live = configuredMallLiveService(env)
  const radio = configuredMallRadioService(env)
  return { plugins: [react(), {
    name: 'mall-live',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0]
        if (path === '/api/mall/radio' || path?.startsWith('/api/mall/radio/')) {
          void serveMallRadio(req, res, radio).catch(next); return
        }
        if (req.url?.split('?')[0] !== '/api/mall/live') { next(); return }
        void serveMallLive(req, res, live).catch(next)
      })
    },
  }] }
})
