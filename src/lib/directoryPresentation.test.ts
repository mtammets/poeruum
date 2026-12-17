import { describe, expect, it, vi } from 'vitest'
import { normalizeStoreDirectoryCatalog } from '../../shared/store-directory.mjs'
import { directoryPreviewView, parseDirectoryPresentation, publicMallCatalog } from './directoryPresentation'

vi.mock('./supabase', () => ({ requireSupabase: () => { throw new Error('No network in unit tests') } }))

describe('directory presentation', () => {
  it('does not let public query parameters enable or disable a saved view', () => {
    expect(directoryPreviewView('?mall=3d', false)).toBeNull()
    expect(directoryPreviewView('?mall=standard', false)).toBeNull()
    expect(directoryPreviewView('?mall=3d&theme=christmas', true)).toBe('3d')
    expect(directoryPreviewView('?mall=standard', true)).toBe('standard')
    expect(directoryPreviewView('?mall=unknown', true)).toBeNull()
  })

  it('rejects invalid settings so the page can retain the catalogue', () => {
    for (const data of [null, [], {}, { view: '3d', revision: -1 }, { view: '3d', revision: 1.5 }, { view: 'other', revision: 0 }]) {
      expect(() => parseDirectoryPresentation(data)).toThrow()
    }
    expect(parseDirectoryPresentation({ view: '3d', revision: 4 })).toEqual({ view: '3d', revision: 4 })
  })

  it('passes only bounded public shop and product fields to the scene', () => {
    const stores = normalizeStoreDirectoryCatalog([{
      store_id: 'store-1', store_name: 'Keraamika', store_slug: 'keraamika',
      owner_email: 'private@example.invalid', visitors: [{ session: 'private-session' }],
      products: Array.from({ length: 100 }, (_, index) => ({ id: `p-${index}`, name: `Toode ${index}`, image_url: 'https://example.invalid/product.webp', price: 99, sale_price: 79 })),
    }])
    const [shop] = publicMallCatalog(stores)
    expect(shop.products).toHaveLength(80)
    expect(shop.product_count).toBe(80)
    expect(Object.keys(shop).sort()).toEqual(['id', 'slug', 'name', 'status', 'logo', 'product_count', 'products'].sort())
    expect(Object.keys(shop.products[0]).sort()).toEqual(['id', 'name', 'image', 'price', 'salePrice'].sort())
    expect(shop.products[0]).toMatchObject({ price: 99, salePrice: 79 })
    expect(JSON.stringify(shop)).not.toContain('private')
  })

  it('rejects non-public image schemes and protocol-relative URLs', () => {
    const stores = normalizeStoreDirectoryCatalog([{ store_id: 's', store_name: 'Pood', store_slug: 'pood', products: [{ id: 'p', name: 'Toode', price: 1 }] }])
    for (const imageUrl of ['javascript:alert(1)', 'data:text/html,test', '//unknown.example/image', 'http://localhost/private']) {
      stores[0].logoUrl = imageUrl
      stores[0].products[0].imageUrl = imageUrl
      const [shop] = publicMallCatalog(stores)
      expect(shop.logo).toBeNull()
      expect(shop.products[0].image).toBeNull()
    }
  })
})
