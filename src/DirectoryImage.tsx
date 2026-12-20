import { useEffect, useRef, useState, type ImgHTMLAttributes } from 'react'

type Props = ImgHTMLAttributes<HTMLImageElement> & { src: string; product?: boolean }

export default function DirectoryImage({ src, product = false, onError, ...props }: Props) {
  const ref = useRef<HTMLImageElement>(null)
  const [visible, setVisible] = useState(false)
  const [failedSource, setFailedSource] = useState<string | null>(null)
  let preferred = src
  if (product) {
    try {
      const url = new URL(src)
      if (url.protocol === 'https:' && url.hostname.endsWith('.supabase.co') && !url.search &&
        /^\/storage\/v1\/object\/public\/product-images\/[^/]+\/[^/]+\/master\.(webp|jpe?g|png)$/i.test(url.pathname)) {
        url.pathname = url.pathname.replace(/\/master\./i, '/medium.')
        preferred = url.href
      }
    } catch { /* Relative and external images keep their published URL. */ }
  }
  useEffect(() => {
    if (!ref.current) return
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return }
    // Native lazy loading may fetch several screens ahead. Keep lower cards
    // from competing with the opening view, then load shortly before scrolling.
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect() }
    }, { rootMargin: '120px' })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return <img {...props} ref={ref} src={visible ? (failedSource === src ? src : preferred) : undefined}
    loading="lazy" decoding="async" onError={event => {
      if (preferred !== src && failedSource !== src) setFailedSource(src)
      else onError?.(event)
    }} />
}
