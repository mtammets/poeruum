import { build } from 'vite'
import react from '@vitejs/plugin-react'

// Render the existing public components with supplied data, without browser auth.
await build({
  configFile: false, publicDir: false, plugins: [react()],
  define: { 'import.meta.env.VITE_SUPABASE_URL': '""', 'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '""' },
  build: {
    ssr: 'src/server-render.tsx', outDir: 'dist-server', emptyOutDir: true,
    rolldownOptions: { output: { entryFileNames: 'server-render.mjs' } },
  },
})
