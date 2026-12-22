import { useEffect, useState } from 'react'
import { directoryPreviewView, loadDirectoryPresentation, type DirectoryView } from './lib/directoryPresentation'
import { useDirectoryTheme } from './lib/directoryTheme'
import { supabase } from './lib/supabase'
import { readDirectoryBootstrap } from './lib/directoryBootstrap'

export default function useDirectoryPresentation() {
  const { canPreview } = useDirectoryTheme()
  const preview = directoryPreviewView(window.location.search, canPreview)
  const [saved, setSaved] = useState<DirectoryView | null>(() => readDirectoryBootstrap()?.presentation.view ?? (supabase ? null : 'standard'))
  useEffect(() => {
    if (preview || !supabase) return
    let active = true
    let controller: AbortController | null = null
    async function refresh() {
      if (controller || document.hidden) return
      controller = new AbortController()
      const timeout = window.setTimeout(() => controller?.abort(), 5000)
      try {
        const settings = await loadDirectoryPresentation(controller.signal)
        if (active) setSaved(settings.view)
      } catch {
        // A temporary refresh failure must not tear down the server's valid
        // opening view. Without a known setting, retain the catalogue fallback.
        if (active) setSaved(previous => previous ?? 'standard')
      } finally { window.clearTimeout(timeout); controller = null }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 30000)
    const wake = () => { void refresh() }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('focus', wake)
    return () => {
      active = false; controller?.abort(); window.clearInterval(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('focus', wake)
    }
  }, [preview])
  return preview ?? saved
}
