import { useEffect, useRef, useState, type RefObject } from 'react'

export default function useChristmasFullscreen(root: RefObject<HTMLElement | null>) {
  const [native, setNative] = useState(false)
  const [fallback, setFallback] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const pending = useRef(false)
  const expanded = native || fallback

  useEffect(() => {
    const element = root.current
    const change = () => setNative(document.fullscreenElement === element)
    document.addEventListener('fullscreenchange', change)
    return () => {
      document.removeEventListener('fullscreenchange', change)
      if (element && document.fullscreenElement === element) void document.exitFullscreen().catch(() => {})
    }
  }, [root])

  useEffect(() => {
    if (!expanded) return
    const oldOverflow = document.body.style.overflow
    if (fallback) document.body.style.overflow = 'hidden'
    button.current?.focus({ preventScroll: true })
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && fallback) {
        event.preventDefault()
        setFallback(false)
      } else if (event.key === 'Escape' && document.fullscreenElement === root.current) {
        void document.exitFullscreen().catch(() => {})
      }
      if (event.key !== 'Tab') return
      const controls = Array.from(root.current?.querySelectorAll<HTMLElement>('button, [role="button"][tabindex]') ?? [])
        .filter(control => control.tabIndex >= 0 && !control.matches(':disabled, [aria-disabled="true"]') && control.getClientRects().length > 0)
      if (!controls.length) return
      event.preventDefault()
      const current = controls.indexOf(document.activeElement as HTMLElement)
      controls[(current + (event.shiftKey ? -1 : 1) + controls.length) % controls.length].focus()
    }
    document.addEventListener('keydown', keydown)
    return () => {
      document.removeEventListener('keydown', keydown)
      if (fallback) document.body.style.overflow = oldOverflow
      button.current?.focus({ preventScroll: true })
    }
  }, [expanded, fallback, root])

  async function toggle() {
    const element = root.current
    if (!element || pending.current) return
    if (fallback) { setFallback(false); return }
    pending.current = true
    try {
      if (document.fullscreenElement === element) await document.exitFullscreen()
      else if (document.fullscreenEnabled && element.requestFullscreen) await element.requestFullscreen()
      else setFallback(true)
    } catch {
      // Some mobile browsers expose the API but reject non-video elements.
      // The same canvas can still fill the browser viewport without restarting.
      if (document.fullscreenElement !== element) setFallback(true)
    } finally { pending.current = false }
  }
  return { expanded, fallback, button, toggle }
}
