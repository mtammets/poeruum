import { PLATFORM_BUSINESS } from './platform-business.mjs'
// Shared by the HTTP renderer and the client: neither may drop offer fields.
const absolute = (value, base) => {
  if (!value) return null
  try { const url = new globalThis.URL(value, base); return /^https?:$/.test(url.protocol) ? url.href : null } catch { return null }
}
const text = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()
const money = value => value == null || value === '' ? Number.NaN : Number(value)

export function storefrontStructuredData({ storeName, storeUrl, settings = {}, product = null }) {
  const name = settings.editableStoreName || storeName
  const returnDays = String(settings.returnsText || '').match(/\b(\d+)\s+päeva\s+jooksul/i)?.[1]
  const returnPolicy = returnDays ? {
    '@type': 'MerchantReturnPolicy', applicableCountry: 'EE',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays: Number(returnDays),
  } : null
  if (!product) return {
    '@context': 'https://schema.org', '@type': 'OnlineStore', name, url: storeUrl,
    description: text(settings.seoDescription || settings.storeDescription || `${name} e-pood.`),
    ...(absolute(settings.storeLogo, storeUrl) ? { logo: absolute(settings.storeLogo, storeUrl) } : {}),
    ...(settings.contactEmail ? { email: settings.contactEmail } : {}),
    ...(settings.contactPhone ? { telephone: settings.contactPhone } : {}),
    ...(returnPolicy ? { hasMerchantReturnPolicy: returnPolicy } : {}),
  }
  const url = new globalThis.URL(`toode/${encodeURIComponent(product.slug || product.id)}/`, storeUrl).href
  const price = money(product.price)
  const sale = product.sale_price ?? product.salePrice
  const amount = Number.isFinite(money(sale)) && money(sale) >= 0 && money(sale) < price ? money(sale) : price
  const available = product.stock == null || Number(product.stock) > 0
  const delivery = settings.deliverySettings || {}
  const rates = Object.values(delivery.parcelProviders || {}).filter(item => item?.enabled)
    .map(item => money(item.price)).filter(value => Number.isFinite(value) && value >= 0)
  if (delivery.courierEnabled && Number.isFinite(money(delivery.courierPrice)) && money(delivery.courierPrice) >= 0) rates.push(money(delivery.courierPrice))
  const shipping = rates.length ? (Number(delivery.freeShippingFrom) > 0 && amount >= Number(delivery.freeShippingFrom) ? 0 : Math.min(...rates)) : null
  return {
    '@context': 'https://schema.org', '@type': 'Product', name: product.name,
    description: text(product.description || `${product.name} e-poes ${name}.`),
    image: [...new Set([product.image_url || product.image, ...(product.gallery || [])].map(image => absolute(image, storeUrl)).filter(Boolean))],
    sku: product.id, url, brand: { '@type': 'Brand', name: settings.productBrand || name },
    ...(Number.isFinite(amount) && amount >= 0 ? { offers: {
      '@type': 'Offer', priceCurrency: 'EUR', price: amount.toFixed(2),
      availability: `https://schema.org/${available ? 'InStock' : 'OutOfStock'}`, url,
      itemCondition: 'https://schema.org/NewCondition',
      seller: {
        '@type': settings.sellerType === 'entrepreneur' ? 'Person' : 'Organization',
        name: (settings.sellerType === 'entrepreneur' && text(`${settings.sellerFirstName || ''} ${settings.sellerLastName || ''}`)) || settings.businessName || name,
        ...(returnPolicy ? { hasMerchantReturnPolicy: returnPolicy } : {}),
      },
      ...(shipping === null ? {} : { shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', value: shipping.toFixed(2), currency: 'EUR' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'EE' },
      } }),
    } } : {}),
  }
}

export function homepageStructuredData(description) {
  const origin = 'https://poeruum.ee/'
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', '@id': `${origin}#organization`, name: 'Poeruum', legalName: PLATFORM_BUSINESS.name, url: origin, email: PLATFORM_BUSINESS.email },
    { '@type': 'WebSite', '@id': `${origin}#website`, url: origin, name: 'Poeruum', description, inLanguage: 'et',
      publisher: { '@id': `${origin}#organization` },
      hasPart: [
        { '@type': 'AboutPage', name: 'Mis on Poeruum ja kellele see sobib?', url: `${origin}mis-on-poeruum/` },
        { '@type': 'CollectionPage', name: 'Kaubamaja', url: 'https://kaubamaja.poeruum.ee/' },
      ] },
    { '@type': 'SoftwareApplication', '@id': `${origin}#software`, url: origin, name: 'Poeruum', description,
      applicationCategory: 'BusinessApplication', operatingSystem: 'Web browser', inLanguage: 'et',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR', description: 'Paindlik pakett kuutasuta; tehingutasu rakendub müügilt.' },
      publisher: { '@id': `${origin}#organization` }, isPartOf: { '@id': `${origin}#website` } },
  ] }
}

export function directoryStructuredData(stores, description, url = 'https://kaubamaja.poeruum.ee/') {
  const origin = 'https://kaubamaja.poeruum.ee/'
  return {
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Poeruumi Kaubamaja',
    description, url, inLanguage: 'et',
    isPartOf: { '@type': 'WebSite', '@id': `${origin}#website`, name: 'Poeruumi Kaubamaja', url: origin,
      publisher: { '@id': 'https://poeruum.ee/#organization', '@type': 'Organization', name: 'Poeruum', url: 'https://poeruum.ee/' } },
    mainEntity: { '@type': 'ItemList', numberOfItems: stores.length,
      itemListElement: stores.map((store, index) => ({ '@type': 'ListItem', position: index + 1, name: store.name, url: store.url })) },
  }
}
