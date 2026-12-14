import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { configuredMallLiveService, serveMallLive } from './shared/mall-live-server.mjs'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const live = configuredMallLiveService(env)
  return { plugins: [react(), {
    name: 'mall-live',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== '/api/mall/live') { next(); return }
        void serveMallLive(req, res, live).catch(next)
      })
    },
  }] }
})
