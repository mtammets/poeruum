import { useEffect, useState } from 'react'
import { directoryPreviewView, loadDirectoryPresentation, type DirectoryView } from './lib/directoryPresentation'
import { useDirectoryTheme } from './lib/directoryTheme'
import { supabase } from './lib/supabase'

export default function useDirectoryPresentation() {
  const { canPreview } = useDirectoryTheme()
  const preview = directoryPreviewView(window.location.search, canPreview)
  const [saved, setSaved] = useState<DirectoryView | null>(() => supabase ? null : 'standard')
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
        // Old deployments, unavailable settings and invalid data retain the
        // accessible catalogue instead of enabling a costly scene by accident.
        if (active) setSaved('standard')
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
