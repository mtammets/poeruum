import { parseDirectoryBootstrap } from '../../shared/directory-bootstrap.mjs'
import { getMallOpening } from '../../public/kaubamaja3d/atrium/opening.js'

export function readDirectoryBootstrap() {
  try { return parseDirectoryBootstrap(JSON.parse(document.getElementById('poeruum-directory-settings')?.textContent || 'null')) }
  catch { return null }
}

export function removeDirectoryBootstrap() {
  const bootstrap = document.getElementById('poeruum-directory-opening')
  if (!bootstrap) return
  // The mall adopts its opening element first. Other themes stop the unused
  // bootstrap media when a freshly resolved setting selects a different view.
  const media = bootstrap.querySelector<HTMLElement>('.directory-mall__opening')
  if (media) getMallOpening(media).dispose()
  bootstrap.remove()
}
