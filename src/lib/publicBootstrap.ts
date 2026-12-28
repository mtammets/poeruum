export function readPublicBootstrap<T>(id: string): T | null {
  if (typeof document === 'undefined') return null
  const element = document.getElementById(id)
  if (element?.tagName !== 'SCRIPT' || element.getAttribute('type') !== 'application/json') return null
  try { return JSON.parse(element.textContent || '') as T } catch { return null }
}
