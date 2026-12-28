import StorefrontLoadingScreen from './StorefrontLoadingScreen'
import LegalPage, { type LegalDocument } from './LegalPage'
import { renderToString } from 'react-dom/server'
import PublicLanding from './PublicLanding'
import { Storefront } from './App'
import type { PublicStoreRecord } from './lib/database'
import type { Product } from './products'
import type { StoreDirectoryEntry } from '../shared/store-directory.mjs'

export function renderHomepage(data: { stores: StoreDirectoryEntry[]; store: StoreDirectoryEntry | null; storefront: PublicStoreRecord | null; products: Product[] }) {
  return renderToString(<PublicLanding featuredStores={data.stores} featuredStore={data.store}
    featuredStorefront={data.storefront} featuredProducts={data.products} />)
}

export function renderPublicStore(data: { store: PublicStoreRecord; products: Product[] }, productSlug?: string) {
  return renderToString(<div className="public-storefront-bootstrap"><Storefront storeId={data.store.id} storeSlug={data.store.slug} storeName={data.store.name}
    initialSettings={data.store.settings} initialShipping={data.store.shipping} seedProducts={data.products}
    paymentProvider={data.store.payment_provider} paymentsReady={data.store.payment_status === 'connected'}
    initialProductSlug={productSlug} /><StorefrontLoadingScreen store={data.store} /></div>)
}

export function renderLegalPage(document: LegalDocument) {
  return renderToString(<LegalPage document={document} />)
}
