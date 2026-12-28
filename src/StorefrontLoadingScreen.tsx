import { useState } from 'react'
import type { PublicStoreRecord } from './lib/database'
export default function StorefrontLoadingScreen({ store, isLeaving = false }: { store: PublicStoreRecord | null; isLeaving?: boolean }) {
  const [logoFailed, setLogoFailed] = useState(false)
  const logo = typeof store?.settings.storeLogo === 'string' ? store.settings.storeLogo : ''
  const storeName = typeof store?.settings.editableStoreName === 'string' && store.settings.editableStoreName.trim()
    ? store.settings.editableStoreName.trim()
    : store?.name ?? ''

  return <main className={`storefront-loading${isLeaving ? ' is-leaving' : ''}`} aria-label={storeName ? `Laadin poodi ${storeName}` : 'Laadin poodi'} aria-busy={!isLeaving}>
    {logo && !logoFailed ? <div className="storefront-loading__brand">
      <img src={logo} alt="" fetchPriority="high" decoding="async" onError={() => setLogoFailed(true)} />
    </div> : null}
  </main>
}
