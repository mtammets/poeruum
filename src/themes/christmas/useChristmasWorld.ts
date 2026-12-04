import { useEffect, useRef, useState } from 'react'
import type { createChristmasVitrine } from './christmasVitrine'
import { ChristmasAudio } from './christmasAudio'

type Vitrine = ReturnType<typeof createChristmasVitrine>

export default function useChristmasWorld(paused: boolean) {
  const root = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const audio = useRef<ChristmasAudio | null>(null)
  const [ready, setReady] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(false)
  const motion = useRef({ paused, sync: () => {} })

  useEffect(() => {
    motion.current.paused = paused
    motion.current.sync()
  }, [paused])

  useEffect(() => {
    const element = root.current
    const surface = canvas.current
    if (!element || !surface) return
    const sound = new ChristmasAudio(setSoundEnabled)
    audio.current = sound
    let world: Vitrine | null = null
    let active = true
    let frame: number | null = null
    let previous = 0
    let time = motion.current.paused ? 3 : 0
    let lastPulse = -20
    let contextLost = false
    const bounds = element.getBoundingClientRect()
    let inView = bounds.bottom > 0 && bounds.top < window.innerHeight
    const pointer = { x: 0, y: 0 }
    const target = { x: 0, y: 0 }
    const markReady = (ready: boolean) => { element.dataset.ready = String(ready); setReady(ready) }

    const draw = () => { world?.render(time, pointer) }
    const animate = (now: number) => {
      if (!active) return
      // Draw on display frames. Skipping frames against a 30 fps time threshold
      // introduces uneven 33/50 ms steps even on a steady 60 Hz screen.
      if (previous) world?.recordFrame(now - previous)
      const delta = previous ? Math.min((now - previous) / 1000, .08) : 0
      previous = now
      time += delta
      sound.update(time)
      const follow = 1 - Math.exp(-delta * 2.4)
      pointer.x += (target.x - pointer.x) * follow
      pointer.y += (target.y - pointer.y) * follow
      if (time - lastPulse > 19) { world?.pulse(); lastPulse = time }
      draw()
      frame = requestAnimationFrame(animate)
    }
    const sync = () => {
      const visible = active && !!world && !contextLost && inView && !document.hidden
      const running = visible && !motion.current.paused
      element.dataset.running = String(running)
      // Reduced motion keeps the image still, but a deliberate tap can still
      // play music. Activity sounds only advance with the animation clock.
      sound.setRunning(visible)
      if (running && frame === null) { previous = 0; frame = requestAnimationFrame(animate) }
      if (!running && frame !== null) { cancelAnimationFrame(frame); frame = null; previous = 0 }
      if (!running && world && !contextLost) draw()
    }
    motion.current.sync = sync
    const resize = () => {
      world?.resize(element.clientWidth, element.clientHeight)
      draw()
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || motion.current.paused) return
      const rect = element.getBoundingClientRect()
      target.x = Math.max(-1, Math.min(1, (event.clientX - rect.left) / rect.width * 2 - 1))
      target.y = Math.max(-1, Math.min(1, (event.clientY - rect.top) / rect.height * 2 - 1))
    }
    const leave = () => { target.x = 0; target.y = 0 }
    const pulse = (event: MouseEvent) => {
      if (event.target !== surface || motion.current.paused) return
      world?.pulse()
      lastPulse = time
    }
    const lostContext = (event: Event) => {
      event.preventDefault()
      contextLost = true
      if (frame !== null) { cancelAnimationFrame(frame); frame = null }
      markReady(false)
      element.dataset.running = 'false'
      sound.setRunning(false)
    }
    const restoredContext = () => {
      // Three.js restores its own context in the same event; render after that completes.
      queueMicrotask(() => {
        if (!active || !world) return
        contextLost = false
        resize()
        markReady(true)
        sync()
      })
    }
    const visible = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync() })
    const dimensions = new ResizeObserver(resize)
    visible.observe(element)
    dimensions.observe(element)
    element.addEventListener('pointermove', move, { passive: true })
    element.addEventListener('pointerleave', leave)
    // Click fires after a completed tap; dragging to scroll must not activate it.
    element.addEventListener('click', pulse)
    surface.addEventListener('webglcontextlost', lostContext)
    surface.addEventListener('webglcontextrestored', restoredContext)
    document.addEventListener('visibilitychange', sync)

    // Keep the 3D renderer out of the default and Black Friday page bundles.
    void import('./christmasVitrine').then(({ createChristmasVitrine }) => {
      if (!active) return
      try {
        world = createChristmasVitrine(surface)
        world.resize(element.clientWidth, element.clientHeight)
        draw()
        markReady(true)
        sync()
      } catch (error) {
        if (import.meta.env.DEV) console.error('Christmas scene could not start', error)
        // Devices without WebGL keep the poster of this same handmade scene.
        world?.dispose()
        world = null
        markReady(false)
        element.dataset.running = 'false'
      }
    }).catch(() => {
      if (active) { markReady(false); element.dataset.running = 'false' }
    })

    return () => {
      active = false
      if (frame !== null) cancelAnimationFrame(frame)
      visible.disconnect()
      dimensions.disconnect()
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerleave', leave)
      element.removeEventListener('click', pulse)
      surface.removeEventListener('webglcontextlost', lostContext)
      surface.removeEventListener('webglcontextrestored', restoredContext)
      document.removeEventListener('visibilitychange', sync)
      motion.current.sync = () => {}
      audio.current = null
      sound.dispose()
      world?.dispose()
    }
  }, [])

  return { root, canvas, ready, soundEnabled, toggleSound: () => {
    if (root.current?.dataset.ready === 'true') audio.current?.toggle()
  } }
}
