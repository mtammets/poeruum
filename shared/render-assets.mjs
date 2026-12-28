export function stylesheetMarkup(manifest, entries) {
  const visited = new Set(), styles = new Set()
  function visit(key) {
    if (visited.has(key)) return
    visited.add(key)
    const chunk = manifest[key]
    if (!chunk) return
    for (const dependency of chunk.imports || []) visit(dependency)
    for (const css of chunk.css || []) styles.add(css)
  }
  entries.forEach(visit)
  return [...styles].map(css => `<link rel="stylesheet" href="/${css}">`).join('')
}
