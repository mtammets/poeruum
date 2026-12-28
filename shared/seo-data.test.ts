import { describe, expect, it } from 'vitest'
import { directoryStructuredData, homepageStructuredData, storefrontStructuredData } from './seo-data.mjs'

const product = { id: 'cup', slug: 'tass', name: 'Tass', description: 'Olemasolev täiskirjeldus. '.repeat(20), image_url: '/cup.webp', gallery: ['/cup.webp', '/detail.webp'], price: 24, sale_price: 20, stock: 0 }
const settings = { businessName: 'Päris müüja', returnsText: 'Kaubast saab 14 päeva jooksul taganeda.', deliverySettings: { parcelProviders: { omniva: { enabled: true, price: 2.9 }, dpd: { enabled: false, price: 0 } } } }
const graph = (item: Record<string, unknown> = product, overrides: Record<string, unknown> = settings) => storefrontStructuredData({ storeName: 'Pood', storeUrl: 'https://pood.ee/', product: item, settings: overrides }) as any

describe('shared public SEO data', () => {
  it('keeps the complete description, real seller and delivery in the offer', () => {
    const data = graph()
    expect(data.description).toBe(product.description.trim())
    expect(data.offers.price).toBe('20.00')
    expect(data.offers.availability).toBe('https://schema.org/OutOfStock')
    expect(data.offers.seller.name).toBe('Päris müüja')
    expect(data.offers.seller.hasMerchantReturnPolicy.merchantReturnDays).toBe(14)
    expect(data.offers.shippingDetails.shippingRate.value).toBe('2.90')
    expect(data.image).toEqual(['https://pood.ee/cup.webp', 'https://pood.ee/detail.webp'])
  })
  it('produces the same graph from database and browser product representations', () => {
    const { image_url, sale_price, ...rest } = product
    expect(graph({ ...rest, image: image_url, salePrice: sale_price })).toEqual(graph())
  })
  it('does not advertise a sold one-off item as available', () => {
    expect(graph({ ...product, oneOfAKind: true }).offers.availability).toContain('OutOfStock')
    expect(graph({ ...product, stock: null }).offers.availability).toContain('InStock')
  })
  it('does not invent a return window or shipping rate from absent settings', () => {
    expect(graph(product, {}).offers.seller).not.toHaveProperty('hasMerchantReturnPolicy')
    expect(graph(product, {}).offers).not.toHaveProperty('shippingDetails')
  })
  it('does not turn a missing price into a free product or a missing shipping price into free shipping', () => {
    expect(graph({ ...product, price: null, sale_price: null })).not.toHaveProperty('offers')
    expect(graph(product, { deliverySettings: { courierEnabled: true, courierPrice: null } }).offers).not.toHaveProperty('shippingDetails')
    expect(graph({ ...product, price: 0, sale_price: null }).offers.price).toBe('0.00')
  })
  it('uses the existing personal seller name for an entrepreneur', () => {
    expect(graph(product, { sellerType: 'entrepreneur', sellerFirstName: 'Mari', sellerLastName: 'Mets' }).offers.seller).toEqual({ '@type': 'Person', name: 'Mari Mets' })
  })
  it('uses the existing free-shipping threshold and valid enabled rates', () => {
    const data = graph(product, { deliverySettings: { freeShippingFrom: 20, courierEnabled: true, courierPrice: 5 } })
    expect(data.offers.shippingDetails.shippingRate.value).toBe('0.00')
    expect(graph(product, { deliverySettings: { courierEnabled: true, courierPrice: -5 } }).offers).not.toHaveProperty('shippingDetails')
  })
  it('retains the platform identity and gives the mall its own website name', () => {
    expect((homepageStructuredData('Kirjeldus')['@graph'] as any[]).map(node => node['@type'])).toEqual(['Organization', 'WebSite', 'SoftwareApplication'])
    const mall = directoryStructuredData([{ name: 'Pood', url: 'https://pood.ee/' }], 'Kirjeldus') as any
    expect(mall.isPartOf.url).toBe('https://kaubamaja.poeruum.ee/')
    expect(mall.mainEntity.itemListElement[0].url).toBe('https://pood.ee/')
  })
})
