import { useEffect, type RefObject } from 'react'
import { startMallReadingPresence } from './mallJourney'
import { supabase } from './supabase'

// Mounting a horoscope below the fold is not a reading visit. The content has
// to remain in the visible page for a moment; leaving it clears the same visit.
export function observeMallReading(element: HTMLElement, start = startMallReadingPresence) {
  let inView = false, disposed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let finish: (() => void) | undefined
  const update = () => {
    clearTimeout(timer)
    if (!inView || document.visibilityState !== 'visible') {
      finish?.(); finish = undefined
    } else if (!finish) {
      timer = setTimeout(() => { if (!disposed) finish = start() }, 1000)
    }
  }
  const observer = new IntersectionObserver(entries => {
    inView = entries.some(entry => entry.target === element && entry.isIntersecting)
    update()
  }, { rootMargin: '-15% 0px -15% 0px', threshold: 0 })
  observer.observe(element)
  document.addEventListener('visibilitychange', update)
  return () => {
    disposed = true; clearTimeout(timer); observer.disconnect()
    document.removeEventListener('visibilitychange', update)
    finish?.()
  }
}

export function useMallReading(ref: RefObject<HTMLElement | null>, enabled = true) {
  useEffect(() => {
    if (!enabled || !ref.current || !supabase || location.hostname !== 'kaubamaja.poeruum.ee') return
    const element = ref.current
    let disposed = false, stop: (() => void) | undefined
    const allow = (admin: boolean) => {
      if (disposed) return
      if (admin) { stop?.(); stop = undefined }
      else if (!stop) stop = observeMallReading(element)
    }
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!error) allow(data.session?.user.app_metadata?.role === 'admin')
    }).catch(() => undefined)
    const auth = supabase.auth.onAuthStateChange((_event, session) => allow(session?.user.app_metadata?.role === 'admin'))
    return () => { disposed = true; stop?.(); auth.data.subscription.unsubscribe() }
  }, [ref, enabled])
}
