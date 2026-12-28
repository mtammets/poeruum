import { productFromRow } from './public-product.mjs'

export const emptyShowcase = () => ({ stores: [], store: null, storefront: null, products: [] })

// Only the same public views and product columns used by the browser. Never
// query the private stores table or include authentication in the bootstrap.
export function createPublicRenderLoader({ url, key, fetcher = globalThis.fetch }) {
  async function get(resource, params) {
    if (!url || !key) return []
    const response = await fetcher(`${url}/rest/v1/${resource}?${new globalThis.URLSearchParams(params)}`, {
      headers: { apikey: key }, signal: globalThis.AbortSignal.timeout(5000),
    })
    if (!response.ok) throw new Error(`Public render data HTTP ${response.status}`)
    return response.json()
  }
  async function store(slug) {
    const rows = await get('public_storefronts', { select: 'id,name,slug,is_published,payment_provider,payment_status,shipping,settings', slug: `eq.${slug}`, limit: '1' })
    const value = rows?.[0]
    if (!value?.is_published) return null
    const products = await get('products', { select: 'id,category_id,name,image_url,gallery,alt,description,price,sale_price,object_position,slug,image_transforms,image_variants,seo_title,search_visible,stock,one_of_a_kind,options', store_id: `eq.${value.id}`, order: 'sort_order.asc,created_at.desc,id.asc' })
    return { store: value, products: products.filter(product => {
      try { const image = new globalThis.URL(product.image_url); return image.origin === new globalThis.URL(url).origin && image.pathname.startsWith('/storage/v1/object/public/product-images/') } catch { return false }
    }).map(productFromRow) }
  }
  async function homepage(catalog) {
    const rows = await get('platform_settings', { select: 'homepage_store_ids,seo_title,seo_description,social_title,social_description,search_indexing_enabled,social_image_path', id: 'eq.homepage' })
    const settings = rows?.[0] || {}
    const eligible = catalog.map(store => ({ ...store, products: store.products.filter(product => product.imageUrl && product.price !== null && product.stock !== 0) }))
      .filter(store => store.products.length)
    const slugs = ['moreamoreceramics', 'kruk-kruk', 'urgits']
    const showcase = emptyShowcase()
    showcase.stores = [...slugs.flatMap(slug => eligible.filter(store => store.slug === slug)), ...eligible.filter(store => !slugs.includes(store.slug))].slice(0, 3)
    const shuffled = values => {
      const result = [...values]
      for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]] }
      return result
    }
    const candidates = shuffled(eligible.filter(store => settings.homepage_store_ids?.includes(store.id)))
    for (const candidate of candidates) {
      const data = await store(candidate.slug)
      const products = data?.products.filter(product => product.image && product.searchVisible !== false && product.price !== undefined
        && Number.isFinite(product.price) && product.price >= 0 && (product.stock === undefined || product.stock > 0)) || []
      if (!data || !products.length) continue
      Object.assign(showcase, { store: candidate, storefront: data.store, products: shuffled(products) })
      break
    }
    return { showcase, settings }
  }
  async function images(catalog) {
    const ids = [...new Set(catalog.flatMap(store => store.products.map(product => product.id)))]
    if (!ids.length) return catalog
    const assets = new Map()
    for (let offset = 0; offset < ids.length; offset += 100) {
      const rows = await get('products', { select: 'id,image_variants', id: `in.(${ids.slice(offset, offset + 100).map(id => JSON.stringify(id)).join(',')})` })
      for (const row of rows || []) if (row.image_variants) assets.set(row.id, row.image_variants)
    }
    return catalog.map(store => ({ ...store,
      imageVariants: Object.assign({}, ...store.products.map(product => assets.get(product.id) || {})),
      products: store.products.map(product => ({ ...product, imageVariants: assets.get(product.id) })),
    }))
  }
  return { store, homepage, images }
}

export const publicDataMarkup = (id, value) => `<script type="application/json" id="${id}">${JSON.stringify(value).replaceAll('<', '\\u003c')}</script>`
