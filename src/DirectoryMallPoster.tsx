import { useLayoutEffect, useRef, type RefObject } from 'react'
import { mallOpeningMarkup } from '../shared/mall-opening.mjs'
import { getMallOpening, type MallOpening } from '../public/kaubamaja3d/atrium/opening.js'
import { removeDirectoryBootstrap } from './lib/directoryBootstrap'
import '../public/kaubamaja3d/atrium/opening.css'

export default function DirectoryMallPoster({ opening, playing, released }: {
  opening: RefObject<MallOpening | null>; playing: boolean; released: boolean
}) {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const host = root.current!
    let element = document.querySelector<HTMLElement>('#poeruum-directory-opening .directory-mall__opening')
      ?? host.querySelector<HTMLElement>('.directory-mall__opening')
    if (!element) {
      const template = document.createElement('template')
      template.innerHTML = mallOpeningMarkup()
      element = template.content.firstElementChild as HTMLElement
    }
    host.append(element)
    const controller = getMallOpening(element)
    controller.adopt()
    opening.current = controller
    removeDirectoryBootstrap()
    return () => { controller.dispose(); if (opening.current === controller) opening.current = null }
  }, [opening])
  useLayoutEffect(() => {
    if (released) opening.current?.release()
    else opening.current?.setPlaying(playing)
  }, [opening, playing, released])
  return <div ref={root} className="directory-mall__poster" aria-hidden="true" />
}
