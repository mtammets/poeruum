import {
  RESERVED_STORE_SLUGS,
  getProductSlugFromPath,
  getStoreSlugFromHostname as parseStoreSlugFromHostname,
  getStoreSlugFromPath,
  isReservedStoreSlug,
} from '../../shared/storefront-route.mjs'
import { COMPANY_HOMEPAGE_PATH, COMPANY_HOMEPAGE_URL, getCompanyHomepageStoreSlug, hasCompanyHomepage } from '../../shared/company-homepage.mjs'

const configuredRootDomain = import.meta.env.VITE_STOREFRONT_ROOT_DOMAIN?.trim().toLowerCase()

export const STOREFRONT_ROOT_DOMAIN = (configuredRootDomain || 'poeruum.ee').replace(/^\.+|\.+$/g, '')

export { RESERVED_STORE_SLUGS, isReservedStoreSlug }

export function getStoreSlugFromHostname(hostname: string, rootDomain = STOREFRONT_ROOT_DOMAIN) {
  return parseStoreSlugFromHostname(hostname, rootDomain)
}

export function isStoreDirectoryHostname(hostname: string, rootDomain = STOREFRONT_ROOT_DOMAIN) {
  const normalizedHostname = hostname.toLowerCase().replace(/\.$/, '')
  const normalizedRoot = rootDomain.toLowerCase().replace(/^\.+|\.+$/g, '')
  return normalizedHostname === `kaubamaja.${normalizedRoot}`
    || normalizedHostname === 'kaubamaja.localhost'
}

export function isPlatformHostname(hostname: string, rootDomain = STOREFRONT_ROOT_DOMAIN) {
  const normalizedHostname = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '')
  const normalizedRoot = rootDomain.toLowerCase().replace(/^\.+|\.+$/g, '')

  if (normalizedHostname === 'localhost' || normalizedHostname.endsWith('.localhost')) return true
  if (normalizedHostname === '::1' || normalizedHostname === '0:0:0:0:0:0:0:1') return true
  if (/^(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):/i.test(normalizedHostname)) return true

  const ipv4 = normalizedHostname.split('.').map(Number)
  if (ipv4.length === 4 && ipv4.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
    const [first, second] = ipv4
    return first === 10
      || first === 127
      || (first === 169 && second === 254)
      || (first === 172 && second >= 16 && second <= 31)
      || (first === 192 && second === 168)
      || (first === 0 && ipv4.every((part) => part === 0))
  }

  if (normalizedHostname === normalizedRoot || normalizedHostname === `www.${normalizedRoot}`) return true
  if (!normalizedHostname.endsWith(`.${normalizedRoot}`)) return false

  const subdomain = normalizedHostname.slice(0, -(normalizedRoot.length + 1))
  return !subdomain.includes('.') && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(subdomain)
}

type StorefrontLocation = Pick<Location, 'hostname' | 'pathname' | 'search'>

// Only Poeruum-controlled hosts share authentication. Custom shop domains keep
// their own storage and enter merchant management through the platform login.
export function getSharedAuthDomain(hostname: string, rootDomain = STOREFRONT_ROOT_DOMAIN) {
  const normalized = hostname.toLowerCase().replace(/\.$/, '')
  const root = rootDomain.toLowerCase().replace(/^\.+|\.+$/g, '')
  if (normalized === root) return root
  if (!normalized.endsWith(`.${root}`)) return null
  const subdomain = normalized.slice(0, -(root.length + 1))
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(subdomain) ? root : null
}

export function getMerchantLoginUrl(location: Pick<Location, 'hostname' | 'origin'> & Partial<Pick<Location, 'search'>>) {
  const hostname = location.hostname.toLowerCase().replace(/\.$/, '')
  const localOrigin = new URL(location.origin)
  let origin = `https://${STOREFRONT_ROOT_DOMAIN}`
  if (STOREFRONT_ROOT_DOMAIN.endsWith('.localhost') && getSharedAuthDomain(hostname)) {
    localOrigin.hostname = STOREFRONT_ROOT_DOMAIN
    origin = localOrigin.origin
  } else if (hostname.endsWith('.localhost')) {
    localOrigin.hostname = 'localhost'
    origin = localOrigin.origin
  } else if (isPlatformHostname(hostname)
    && hostname !== STOREFRONT_ROOT_DOMAIN
    && !hostname.endsWith(`.${STOREFRONT_ROOT_DOMAIN}`)) {
    origin = localOrigin.origin
  }
  const target = new URL('/?continue_setup=1', origin)
  const params = new URLSearchParams(location.search)
  for (const key of ['stripe_requirements', 'stripe_connect', 'billing']) {
    const value = params.get(key)
    if (value) target.searchParams.set(key, value)
  }
  return target.href
}

export function isMerchantManagementLocation(location: Pick<Location, 'hostname' | 'pathname'> & Partial<Pick<Location, 'search'>>) {
  const params = new URLSearchParams(location.search)
  const isPaymentReturn = location.pathname === '/'
    && getStoreSlugFromHostname(location.hostname) !== null
    && ['billing', 'stripe_connect', 'stripe_requirements'].some((key) => params.has(key))
  return getSharedAuthDomain(location.hostname) !== null
    && (/^\/haldus\/?$/.test(location.pathname) || isPaymentReturn)
}

export function getMerchantStoreUrl(storeSlug: string, location: Pick<Location, 'hostname' | 'origin' | 'search'>) {
  // Plain localhost and isolated previews stay on their current origin.
  if (!getSharedAuthDomain(location.hostname)) return null
  if (getStoreSlugFromHostname(`${storeSlug}.${STOREFRONT_ROOT_DOMAIN}`) !== storeSlug) return null
  const target = new URL(`https://${storeSlug}.${STOREFRONT_ROOT_DOMAIN}/haldus`)
  if (STOREFRONT_ROOT_DOMAIN.endsWith('.localhost')) {
    const source = new URL(location.origin)
    target.protocol = source.protocol
    target.port = source.port
  }
  const params = new URLSearchParams(location.search)
  for (const key of ['stripe_requirements', 'stripe_connect', 'billing']) {
    const value = params.get(key)
    if (value) target.searchParams.set(key, value)
  }
  return target.href
}

export function getRequestedStoreSlug(location: StorefrontLocation) {
  const companySlug = getCompanyHomepageStoreSlug(location.hostname)
  if (companySlug) return companySlug
  const hostnameSlug = getStoreSlugFromHostname(location.hostname)
  if (hostnameSlug) return hostnameSlug

  const pathSlug = getStoreSlugFromPath(location.pathname)
  if (pathSlug) return pathSlug
  const requestedSlug = new URLSearchParams(location.search).get('store')
  if (!requestedSlug) return null

  try {
    const decodedSlug = decodeURIComponent(requestedSlug).toLowerCase()
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(decodedSlug) ? decodedSlug : null
  } catch {
    return null
  }
}

export function getRequestedProductSlug(location: Pick<Location, 'pathname'>) {
  return getProductSlugFromPath(location.pathname)
}

export const getProductUrlSlug = (product: { id: string; slug?: string }) => product.slug || product.id

export function isDedicatedStorefrontHostname(hostname: string, rootDomain = STOREFRONT_ROOT_DOMAIN) {
  const normalized = hostname.toLowerCase().replace(/\.$/, '')
  return getStoreSlugFromHostname(normalized, rootDomain) !== null
    || !isPlatformHostname(normalized, rootDomain)
}

export function getStorefrontCanonicalUrl(
  storeSlug: string,
  product?: { id: string; slug?: string },
  hostname = `${storeSlug}.${STOREFRONT_ROOT_DOMAIN}`,
) {
  const normalizedHostname = hostname.toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.$/, '')
  const base = `https://${normalizedHostname}`
  return product ? `${base}/toode/${encodeURIComponent(getProductUrlSlug(product))}/` : `${base}/`
}

export function getStorefrontPath(storeSlug: string, product?: { id: string; slug?: string }) {
  const storePath = `/p/${encodeURIComponent(storeSlug)}`
  return product ? `${storePath}/toode/${encodeURIComponent(getProductUrlSlug(product))}/` : `${storePath}/`
}

// Owners edit on the shop origin, where their authenticated session is available.
export function getCompanyHomepageEditorPath(storeSlug: string, hostname = typeof window === 'undefined' ? `${storeSlug}.${STOREFRONT_ROOT_DOMAIN}` : window.location.hostname) {
  return isDedicatedStorefrontHostname(hostname)
    ? COMPANY_HOMEPAGE_PATH
    : `/p/${encodeURIComponent(storeSlug)}${COMPANY_HOMEPAGE_PATH}`
}

export function getCompanyHomepagePath(storeSlug: string, hostname = typeof window === 'undefined' ? `${storeSlug}.${STOREFRONT_ROOT_DOMAIN}` : window.location.hostname) {
  const local = /^(localhost|127\.0\.0\.1|.*\.localhost)$/.test(hostname)
  return hasCompanyHomepage(storeSlug) && !local ? COMPANY_HOMEPAGE_URL : getCompanyHomepageEditorPath(storeSlug, hostname)
}
