import { responsiveImageProps } from './shared/responsive-image.mjs'
import { storefrontStructuredData, directoryStructuredData } from './shared/seo-data.mjs'
import { createPublicRenderLoader, publicDataMarkup } from './shared/public-render-data.mjs'
import { stylesheetMarkup } from './shared/render-assets.mjs'
import { renderHomepage, renderPublicStore } from './dist-server/server-render.mjs'
import { configuredLiftLedService, serveLiftLed } from './shared/mall-lift-led-server.mjs'
import { createServer } from 'node:http'
import { serveStaticMedia } from './shared/static-media.mjs'
import { createDirectoryBootstrapLoader, directoryBootstrapShowsMall } from './shared/directory-bootstrap.mjs'
import { mallOpeningMarkup, mallOpeningHead } from './shared/mall-opening.mjs'
import { createReviewHandler, reviewBackend } from './previews/company-homepage/server.mjs'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { normalizeClosedStore, renderClosedStoreDocument } from './shared/closed-storefront.mjs'
import { configuredMallLiveService, serveMallLive, serveMallBuilding } from './shared/mall-live-server.mjs'
import { getHoroscopeShareMetadata, getHoroscopeSharePath, getHoroscopeSignFromLocation } from './shared/horoscope-share.mjs'
import { COMPANY_HOMEPAGE_HOST, COMPANY_HOMEPAGE_URL, COMPANY_HOMEPAGE_IMAGE, COMPANY_HOMEPAGE_PATH, companyHomepageMetadata, getCompanyHomepageStoreSlug, hasCompanyHomepage, isCompanyHomepagePath } from './shared/company-homepage.mjs'
import { companyCopyDefaults, normalizeCompanyCopy } from './shared/company-homepage-copy.mjs'
import {
  decodePathname,
  getProductSlugFromPath,
  getStoreSlugFromHostname,
  getStoreSlugFromPath,
} from './shared/storefront-route.mjs'
import {
  formatStoreDirectoryPrice,
  getStoreDirectoryHighlights,
  getStoreDirectoryVisitUrl,
  normalizeStoreDirectoryCatalog,
  storeDirectoryExamples,
} from './shared/store-directory.mjs'
import {
  directoryStoryPath,
  directoryStorySchema,
} from './shared/directory-stories.mjs'

const root = path.dirname(fileURLToPath(import.meta.url))
const dist = path.join(root, 'dist')
const platformHost = 'poeruum.ee'
const storeDirectoryHost = `kaubamaja.${platformHost}`
const legacyKaubamajaStoreSlug = 'urgits'
const supabaseUrl = (process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || ''
const publicRenderer = createPublicRenderLoader({ url: supabaseUrl, key: supabaseKey })
const manifestPromise = readFile(path.join(dist, '.vite/manifest.json'), 'utf8').then(JSON.parse).catch(() => ({}))
const replacePublicContent = (template, content) => template.replace(/<!-- poeruum:content:start -->[\s\S]*?<!-- poeruum:content:end -->/,
  () => `<!-- poeruum:content:start -->${content}<!-- poeruum:content:end -->`)
const getDirectoryBootstrap = createDirectoryBootstrapLoader({ url: supabaseUrl, key: supabaseKey })
const port = Number(process.env.PORT || 10000)
const storeCache = new Map()
const liftLed = configuredLiftLedService(process.env)
const mallLive = configuredMallLiveService(process.env)
let storeDirectoryCache = { value: null, expires: 0 }

const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self' https://checkout.stripe.com; script-src 'self' https://challenges.cloudflare.com https://connect-js.stripe.com https://js.stripe.com; style-src 'self' https://fonts.googleapis.com; style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com; style-src-attr 'unsafe-inline'; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' blob:; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com https://connect-js.stripe.com https://api.stripe.com https://*.stripe.com https://ariregister.rik.ee https://aks.geoportaal.ee https://www.omniva.ee; frame-src 'self' https://challenges.cloudflare.com https://connect-js.stripe.com https://js.stripe.com https://*.stripe.com; worker-src 'self' blob:; manifest-src 'self'; upgrade-insecure-requests",
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}

const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
const cleanText = (value, fallback, length = 160) =>
  String(value || fallback).replace(/\s+/g, ' ').trim().slice(0, length)
const routeFromPath = (pathname) => {
  return {
    pathStore: getStoreSlugFromPath(pathname),
    product: getProductSlugFromPath(pathname),
  }
}
const absoluteImage = (value) => {
  if (!value) return null
  try { return new URL(value, `https://${platformHost}`).toString() } catch { return null }
}

async function getPublishedStories({ slug, offset = 0, sitemap = false } = {}) {
  if (!supabaseUrl || !supabaseKey) return []
  const query = new URLSearchParams({ select: sitemap ? 'slug' : 'story', is_published: 'eq.true', order: 'published_at.desc,id.desc',
    limit: slug ? '1' : sitemap ? '1000' : '12', offset: String(offset) })
  if (slug) query.set('slug', `eq.${slug}`)
  const response = await fetch(`${supabaseUrl}/rest/v1/directory_stories?${query}`, {
    headers: { apikey: supabaseKey }, signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error(`Published stories HTTP ${response.status}`)
  const rows = await response.json()
  return rows.map((row) => sitemap ? row : row.story)
}
const storiesDataMarkup = (stories) => `<script type="application/json" id="poeruum-stories-data">${JSON.stringify(stories).replaceAll('<', '\\u003c')}</script>`


async function resolveCustomDomain(hostname) {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/resolve_store_slug_for_hostname`, {
    method: 'POST',
    headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requested_hostname: hostname }),
  })
  if (!response.ok) return null
  return await response.json()
}

async function getStore(slug) {
  const cached = storeCache.get(slug)
  if (cached && cached.expires > Date.now()) return cached.value
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/storefront_seo_document`, {
    method: 'POST',
    headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requested_slug: slug }),
  })
  if (!response.ok) return null
  const value = await response.json()
  if (value) storeCache.set(slug, { value, expires: Date.now() + 30_000 })
  return value
}

async function getClosedStore(slug, hostname) {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/closed_storefront_branding`, {
    method: 'POST',
    headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requested_slug: slug || null, requested_hostname: slug ? null : hostname }),
  })
  // Allow the frontend/server rollout while the additive API is being installed.
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Poe oleku päring ebaõnnestus (${response.status}).`)
  return normalizeClosedStore(await response.json())
}

async function getStoreDirectory() {
  if (storeDirectoryCache.value && storeDirectoryCache.expires > Date.now()) {
    return storeDirectoryCache.value
  }
  if (!supabaseUrl || !supabaseKey) return storeDirectoryCache.value || []

  try {
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/storefront_seo_catalog`, {
      method: 'POST',
      headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    if (!response.ok) throw new Error(`Poodide kataloog vastas staatusega ${response.status}.`)
    let value = normalizeStoreDirectoryCatalog(await response.json())
    value = await publicRenderer.images(value).catch(() => value)
    storeDirectoryCache = { value, expires: Date.now() + 60_000 }
    return value
  } catch (error) {
    if (storeDirectoryCache.value) return storeDirectoryCache.value
    throw error
  }
}

const seoBlock = ({ title, description, canonical, socialUrl = canonical, image, imageWidth, imageHeight, imageType, imageAlt = title, type, noIndex, schema, verification }) => {
  const resolvedImage = absoluteImage(image)
  return `<!-- poeruum:seo:start -->
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="${noIndex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:type" content="${type}" />
    ${socialUrl ? `<meta property="og:url" content="${escapeHtml(socialUrl)}" />` : ''}
    <meta property="og:locale" content="et_EE" />
    <meta property="og:site_name" content="${escapeHtml(schema?.brand?.name || schema?.isPartOf?.name || schema?.name || 'Poeruum')}" />
    ${resolvedImage ? `<meta property="og:image" content="${escapeHtml(resolvedImage)}" />
    <meta property="og:image:secure_url" content="${escapeHtml(resolvedImage)}" />
    <meta property="og:image:alt" content="${escapeHtml(imageAlt)}" />
    ${imageType ? `<meta property="og:image:type" content="${escapeHtml(imageType)}" />` : ''}
    ${Number.isInteger(imageWidth) && imageWidth > 0 && Number.isInteger(imageHeight) && imageHeight > 0 ? `<meta property="og:image:width" content="${imageWidth}" />
    <meta property="og:image:height" content="${imageHeight}" />` : ''}` : ''}
    <meta name="twitter:card" content="${resolvedImage ? 'summary_large_image' : 'summary'}" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    ${resolvedImage ? `<meta name="twitter:image" content="${escapeHtml(resolvedImage)}" />` : ''}
    ${canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}" />` : ''}
    ${verification ? `<meta name="google-site-verification" content="${escapeHtml(verification)}" />` : ''}
    <script type="application/ld+json" data-poeruum-structured-data>${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>
    <!-- poeruum:seo:end -->`
}

async function loadCompanyHomepageStore(store) {
  // Read fresh public copy; the cached SEO document deliberately omits it.
  const query = new URLSearchParams({ select: 'settings', slug: `eq.${store.store_slug}`, limit: '1' })
  const response = await fetch(`${supabaseUrl}/rest/v1/public_storefronts?${query}`, {
    headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` }, signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error('Company homepage settings unavailable')
  const [homepage] = await response.json()
  return homepage ? { ...store, settings: homepage.settings } : null
}

function renderCompanyHomepage(template, store) {
  const settings = store.settings || {}
  const copy = { ...companyCopyDefaults(settings, store.store_name), ...normalizeCompanyCopy(settings.companyHomepage) }
  const name = copy.brand
  const { title, description } = companyHomepageMetadata(name, copy)
  const canonical = COMPANY_HOMEPAGE_URL
  const logo = absoluteImage(settings.storeLogo)
  const schema = {
    '@context': 'https://schema.org', '@type': 'Organization', name: copy.company || name,
    url: canonical, description, ...(logo ? { logo } : {}),
    ...(copy.email ? { email: copy.email } : {}),
    ...(copy.phone ? { telephone: copy.phone } : {}),
  }
  const fallback = `<main class="seo-fallback"><div><span>${escapeHtml(name)}</span><h1>${escapeHtml(`${copy.heroTitle} ${copy.heroAccent}`)}</h1><p>${escapeHtml(description)}</p><a href="https://${escapeHtml(store.primary_hostname)}/">${escapeHtml(copy.heroShop)}</a>${copy.email ? `<p>${escapeHtml(copy.navContact)}: <a href="mailto:${escapeHtml(copy.email)}">${escapeHtml(copy.email)}</a></p>` : ''}</div></main>`
  return template
    .replace(/<!-- poeruum:seo:start -->[\s\S]*?<!-- poeruum:seo:end -->/, seoBlock({
      title, description, canonical, image: COMPANY_HOMEPAGE_IMAGE,
      type: 'website', schema, verification: settings.searchConsoleVerification,
    }))
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(/<!-- poeruum:content:start -->[\s\S]*?<!-- poeruum:content:end -->/, `<!-- poeruum:content:start -->${fallback}<!-- poeruum:content:end -->`)
}

function renderStorefront(template, store, product) {
  const settings = store.settings || {}
  const host = store.primary_hostname
  const base = `https://${host}`
  const canonical = product ? `${base}/toode/${encodeURIComponent(product.slug)}/` : `${base}/`
  const title = product
    ? product.seo_title || `${product.name} – ${store.store_name}`
    : settings.seoTitle || `${store.store_name} – e-pood`
  const description = product
    ? cleanText(product.description, `${product.name} e-poes ${store.store_name}.`)
    : cleanText(settings.seoDescription || settings.storeDescription, `${store.store_name} e-pood.`)
  const image = product?.image_url || settings.socialImage || settings.storeLogo || store.products?.[0]?.image_url
  const schema = storefrontStructuredData({ storeName: store.store_name, storeUrl: `${base}/`, settings, product })
  const links = !product
    ? `<nav aria-label="Tooted">${(store.products || []).filter((item) => item.search_visible).map((item) =>
      `<a href="/toode/${escapeHtml(item.slug)}/">${escapeHtml(item.name)}</a>`).join('')}</nav>`
    : `<a href="/">Tagasi poodi ${escapeHtml(store.store_name)}</a>`
  const fallback = `<main class="seo-fallback"><div><span>${escapeHtml(product ? store.store_name : 'E-pood')}</span><h1>${escapeHtml(product?.name || store.store_name)}</h1><p>${escapeHtml(description)}</p>${links}</div></main>`
  return template
    .replace('<html lang="et" data-app-surface="platform">', '<html lang="et" data-app-surface="storefront">')
    .replace('<meta name="theme-color" content="#f4f2e9" />', '<meta name="theme-color" content="#000000" />')
    .replace(/<!-- poeruum:seo:start -->[\s\S]*?<!-- poeruum:seo:end -->/, seoBlock({
      title, description, canonical, image, type: product ? 'product' : 'website',
      noIndex: product?.search_visible === false, schema, verification: settings.searchConsoleVerification,
    }))
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(/<!-- poeruum:content:start -->[\s\S]*?<!-- poeruum:content:end -->/, `<!-- poeruum:content:start -->${fallback}<!-- poeruum:content:end -->`)
}

const brand = `<div class="platform-brand" aria-label="Poeruum"><span class="platform-brand__mark" aria-hidden="true"><svg viewBox="0 0 40 40"><rect x="1" y="1" width="38" height="38" rx="11"></rect><path d="M10 16.5h20l-1.7 15H11.7L10 16.5Z"></path><path d="M14.8 18v-3.2C14.8 11.3 16.9 9 20 9s5.2 2.3 5.2 5.8V18"></path><path d="M15.5 22.2h9"></path></svg></span><strong>Poe<span>ruum</span></strong></div>`
const arrowUpRight = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 15 15 5M7 5h8v8"></path></svg>'

const directoryNavigationMarkup = (isStory = false) => `<nav class="store-directory__nav" aria-label="Poeruumi Kaubamaja"><a class="store-directory__brand" href="${isStory ? '/' : `https://${platformHost}/`}" aria-label="${isStory ? 'Kaubamaja avaleht' : 'Poeruumi avaleht'}">${brand}<span class="store-directory__brand-rule" aria-hidden="true"></span><span class="store-directory__brand-edition">Kaubamaja</span></a><div class="store-directory__merchant-entry"><a class="store-directory__manage" href="https://${platformHost}/?continue_setup=1">Minu poe haldus</a><a class="store-directory__create" href="https://${platformHost}/#hind" aria-label="Loo oma e-pood"><span class="store-directory__create-full" aria-hidden="true">Loo oma e-pood</span><span class="store-directory__create-short" aria-hidden="true">Loo e-pood</span>${arrowUpRight}</a></div></nav>`
const directoryFooterMarkup = `<footer class="store-directory__footer"><span>© 2026 Poeruum</span><div><a href="https://${platformHost}/mis-on-poeruum/">Mis on Poeruum?</a><a href="https://${platformHost}/kasutustingimused/">Kasutustingimused</a><a href="https://${platformHost}/privaatsus/">Privaatsus</a><a href="https://${platformHost}/#hind">Loo oma pood ${arrowUpRight}</a></div></footer>`

const storyArrowMarkup = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"></path></svg>'

function renderDirectoryStoryHero(story, isOnlyStory) {
  return `<article class="store-directory__hero directory-story-hero"${isOnlyStory ? ' id="poeruumi-lood"' : ''} aria-labelledby="featured-story-title">
    <div class="directory-story-hero__preview">
      <header class="directory-story-hero__intro">
        ${story.storeName ? `<p class="directory-story-hero__byline">${escapeHtml(story.storeName)}</p>` : ''}
        <h1 id="featured-story-title">${escapeHtml(story.title)}</h1>
        <p class="directory-story-hero__excerpt">${escapeHtml(story.intro)}</p>
        <a class="store-directory__browse directory-story-hero__toggle" href="${directoryStoryPath(story)}">Loe edasi ${storyArrowMarkup}</a>
      </header>
      <figure class="directory-story-hero__figure"><img src="${escapeHtml(story.image)}" alt="${escapeHtml(story.imageAlt)}" width="1536" height="2048" fetchpriority="high" decoding="async">${story.imageCaption ? `<figcaption>${escapeHtml(story.imageCaption)}</figcaption>` : ''}</figure>
    </div>
  </article>`
}

function renderDirectoryStoryTeaser(stories) {
  if (!stories.length) return ''
  return `<section class="directory-stories" id="poeruumi-lood" aria-labelledby="directory-stories-heading">
    <header class="directory-stories__heading"><h2 id="directory-stories-heading">Poeruumi lood</h2></header>
    ${stories.map((story) => `<article class="directory-stories__feature"><a class="directory-stories__link" href="${directoryStoryPath(story)}" aria-labelledby="story-title-${story.slug} story-read-${story.slug}">
      <div class="directory-stories__image"><img src="${escapeHtml(story.image)}" alt="${escapeHtml(story.imageAlt)}" width="1536" height="2048" loading="lazy" decoding="async"></div>
      <div class="directory-stories__copy"><h3 id="story-title-${story.slug}">${escapeHtml(story.title)}</h3><p>${escapeHtml(story.intro)}</p><span class="directory-stories__read" id="story-read-${story.slug}">Loe lugu ${storyArrowMarkup}</span></div>
    </a></article>`).join('')}
  </section>`
}

function renderDirectoryStory(template, story) {
  const title = `${story.title} — Poeruumi lood`
  const canonical = `https://${storeDirectoryHost}${directoryStoryPath(story)}`
  const paragraphs = (items) => items.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('')
  const photo = story.bodyImage ? `<figure class="directory-story-page__body-image"><img src="${escapeHtml(story.bodyImage.src)}" alt="${escapeHtml(story.bodyImage.alt)}" loading="lazy" decoding="async">${story.bodyImage.caption ? `<figcaption>${escapeHtml(story.bodyImage.caption)}</figcaption>` : ''}</figure>` : ''
  const content = `<main class="store-directory">${directoryNavigationMarkup(true)}
    <div class="directory-story-page">
      <a class="directory-story-page__back" href="/#poeruumi-lood">${storyArrowMarkup} Tagasi Poeruumi lugude juurde</a>
      <article>
        <header class="directory-story-page__header">
          <h1>${escapeHtml(story.title)}</h1><p class="directory-story-page__intro">${escapeHtml(story.intro)}</p>
          <p class="directory-story-page__byline">Poeruumi lood <span aria-hidden="true">/</span> ${escapeHtml(story.author)}</p>
        </header>
        <figure class="directory-story-page__figure"><img src="${escapeHtml(story.image)}" alt="${escapeHtml(story.imageAlt)}" width="1536" height="2048" fetchpriority="high" decoding="async"><figcaption>${escapeHtml(story.imageCaption)}</figcaption></figure>
        <div class="directory-story-page__body">
          ${paragraphs(story.opening)}${story.quote ? `<blockquote>${escapeHtml(story.quote)}</blockquote>` : ''}
          ${!story.sections.length ? photo : ''}
          ${story.sections.map((section, index) => `${index === Math.floor(story.sections.length / 2) ? photo : ''}<section><h2>${escapeHtml(section.title)}</h2>${paragraphs(section.paragraphs)}</section>`).join('')}
          ${story.storeSlug ? `<aside class="directory-story-page__discover"${story.storeName ? ' aria-labelledby="story-discover-heading"' : ''}>
            ${story.storeName ? `<h2 id="story-discover-heading">${escapeHtml(story.storeName)}</h2>` : ''}
            <a class="directory-stories__read" href="https://${escapeHtml(story.storeSlug)}.poeruum.ee/?from=kaubamaja">Külasta poodi ${storyArrowMarkup}</a>
          </aside>` : ''}
        </div>
      </article>
    </div>${directoryFooterMarkup}</main>`
  return template
    .replace(/<!-- poeruum:seo:start -->[\s\S]*?<!-- poeruum:seo:end -->/, seoBlock({
      title, description: story.intro, canonical,
      image: new URL(story.image, `https://${storeDirectoryHost}`).href,
      imageWidth: story.imageWidth, imageHeight: story.imageHeight, imageType: story.imageType, imageAlt: story.imageAlt,
      type: 'article', noIndex: false, schema: directoryStorySchema(story),
    }))
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace('</head>', `${storiesDataMarkup([story])}</head>`)
    .replace(/<!-- poeruum:content:start -->[\s\S]*?<!-- poeruum:content:end -->/, `<!-- poeruum:content:start -->${content}<!-- poeruum:content:end -->`)
}

const directoryImageAttributes = (url, variants, sizes) => {
  const props = responsiveImageProps(url, variants, 'medium')
  return `src="${escapeHtml(props.src)}"${props.srcSet ? ` srcset="${escapeHtml(props.srcSet)}" sizes="${escapeHtml(sizes)}"` : ''}`
}

function renderStoreDirectory(template, stores, sharedHoroscope = null, publishedStories = [], bootstrap = null) {
  const showOpening = directoryBootstrapShowsMall(bootstrap)
  const canonical = sharedHoroscope?.url || `https://${storeDirectoryHost}/`
  const title = 'Poeruumi Kaubamaja – avasta Eesti väikeettevõtjate e-poode'
  const heading = 'Avasta Poeruumis loodud Eesti e-poode'
  const description = 'Poeruumi Kaubamaja koondab ühte kohta Eesti ettevõtjate e-poed. Sirvi valikut ja leia uusi poode, tooteid ning tegijaid.'
  const highlightSeed = Math.floor(Math.random() * 2 ** 32)
  const selectedProducts = getStoreDirectoryHighlights(stores, highlightSeed)
  const heroProducts = selectedProducts.slice(0, 4)
  const featuredStory = publishedStories[0]
  const heroImage = featuredStory ? new URL(featuredStory.image, `https://${storeDirectoryHost}`).href : heroProducts[0]?.product.imageUrl || `https://${storeDirectoryHost}/images/poeruum-email-logo.png`
  const schema = directoryStructuredData(stores, description, canonical)
  const cards = [
    ...stores.map((store) => ({ ...store, isExample: false })),
    ...storeDirectoryExamples.map((store) => ({ ...store, isExample: true })),
  ].map((store, index) => {
    const cardDescription = store.description || 'Avasta poe valikut.'
    const visitUrl = store.isExample ? store.url : getStoreDirectoryVisitUrl(store)
    const label = store.isExample ? `${store.name} – loo oma pood Poeruumis` : `Ava pood ${store.name}`
    const cta = store.isExample ? 'Loo oma pood' : 'Ava pood'
    const isInvitation = store.isExample && !store.imageUrl
    const media = isInvitation
      ? '<div class="store-directory__invitation" aria-hidden="true"><span class="store-directory__invitation-plus">+</span><span class="store-directory__invitation-message">Siin võiks olla<strong>sinu pood.</strong></span></div>'
      : `${store.imageUrl ? `<img class="store-directory__cover" ${directoryImageAttributes(store.imageUrl, store.imageVariants, "(max-width: 760px) 100vw, (max-width: 1100px) 50vw, 400px")} alt="" loading="${!showOpening && index < 2 ? 'eager' : 'lazy'}"${!showOpening && index === 0 ? ' fetchpriority="high"' : ''} decoding="async">` : ''}<span class="store-directory__card-shade" aria-hidden="true"></span>`
    const logo = `<span class="store-directory__identity-mark" aria-hidden="true"><b>${store.isExample ? '+' : escapeHtml(store.name.charAt(0).toLocaleUpperCase('et'))}</b>${store.logoUrl ? `<img src="${escapeHtml(store.logoUrl)}" alt="" loading="lazy" decoding="async">` : ''}</span>`
    return `<article class="store-directory__card"><a class="store-directory__card-link" href="${escapeHtml(visitUrl)}" aria-label="${escapeHtml(label)}"><div class="store-directory__media${isInvitation ? ' store-directory__media--invitation' : ''}">${media}</div><div class="store-directory__card-copy"><div class="store-directory__identity">${logo}<div><h3>${escapeHtml(store.name)}</h3><p>${escapeHtml(cardDescription)}</p></div></div><span class="store-directory__card-cta" aria-hidden="true">${cta}${arrowUpRight}</span></div></a></article>`
  }).join('')
  const heroMedia = heroProducts.length ? `<div class="store-directory__hero-media"><a class="store-directory__hero-photo is-active" href="${escapeHtml(getStoreDirectoryVisitUrl(heroProducts[0].store, heroProducts[0].product))}" aria-label="${escapeHtml(`${heroProducts[0].product.name} – ${heroProducts[0].store.name}`)}"><img src="${escapeHtml(heroProducts[0].product.imageUrl)}" alt="" fetchpriority="high" decoding="async"></a></div>` : ''
  const products = selectedProducts.map(({ store, product }) => `<article class="store-directory__product store-directory__product--highlight"><a href="${escapeHtml(getStoreDirectoryVisitUrl(store, product))}" aria-label="${escapeHtml(`${product.name} – ${store.name}`)}"><div class="store-directory__product-media"><img ${directoryImageAttributes(product.imageUrl, product.imageVariants, "(max-width: 760px) 50vw, (max-width: 1200px) 25vw, 300px")} alt="" loading="lazy" decoding="async"></div><div class="store-directory__product-copy"><span class="store-directory__product-store">${escapeHtml(store.name)}</span><h3>${escapeHtml(product.name)}</h3><p class="store-directory__product-price"><strong>${escapeHtml(formatStoreDirectoryPrice(product.salePrice ?? product.price))}</strong>${product.salePrice !== null ? `<del>${escapeHtml(formatStoreDirectoryPrice(product.price))}</del>` : ''}</p><span class="store-directory__product-action" aria-hidden="true">Vaata toodet ${arrowUpRight}</span></div></a></article>`).join('')
  const highlights = products ? `<section class="store-directory__highlights" aria-labelledby="directory-products-heading"><div class="store-directory__section-head"><div><h2 id="directory-products-heading">Parimad kingiideed</h2><p class="store-directory__highlights-intro">Valik tooteid Eesti e-poodidest.</p></div></div><div class="store-directory__product-grid">${products}</div></section>` : ''
  const hero = featuredStory ? renderDirectoryStoryHero(featuredStory, publishedStories.length === 1)
    : `<header class="store-directory__hero${heroProducts.length ? '' : ' store-directory__hero--text-only'}"><div class="store-directory__intro"><h1>${heading}</h1><p>${description}</p></div>${heroMedia}</header>`
  // Without validated settings, let the client resolve the campaign before
  // showing a theme. Keep the catalogue accessible when JavaScript is absent.
  const loading = '<main class="platform-loading" data-directory-loading aria-label="Laadin Kaubamaja" aria-busy="true"><span></span></main>'
  const bootstrapStyles = '<style>[data-directory-bootstrap]{display:none}</style><noscript><style>[data-directory-bootstrap]{display:block}[data-directory-loading]{display:none}</style></noscript>'
  const directoryBody = `${highlights}<section class="store-directory__stores" aria-labelledby="store-directory-heading"><div class="store-directory__section-head"><h2 id="store-directory-heading">Leia oma uus lemmikpood</h2></div><div class="store-directory__grid">${cards}</div>${renderDirectoryStoryTeaser(publishedStories.slice(showOpening ? 0 : 1))}</section>${directoryFooterMarkup}`
  const content = showOpening ? '' : `${loading}<main class="store-directory" data-directory-bootstrap>${directoryNavigationMarkup()}${hero}${directoryBody}</main>`
  const opening = showOpening ? `<main id="poeruum-directory-opening" class="store-directory" data-directory-theme="default">${directoryNavigationMarkup()}<section class="directory-mall" aria-label="Poeruumi kaubamaja"><div class="directory-mall__poster">${mallOpeningMarkup()}</div><button class="directory-mall__opening-toggle" type="button" aria-label="Peata kaubamaja vaade" aria-pressed="false" hidden><span aria-hidden="true">Ⅱ</span></button></section>${directoryBody}</main>` : ''
  const settings = bootstrap ? `<script type="application/json" id="poeruum-directory-settings">${JSON.stringify(bootstrap).replaceAll('<', '\\u003c')}</script>` : ''
  const initialData = JSON.stringify(stores).replace(/</g, '\\u003c')

  return template
    .replace(/<!-- poeruum:seo:start -->[\s\S]*?<!-- poeruum:seo:end -->/, seoBlock({
      title: sharedHoroscope?.title || title,
      description: sharedHoroscope?.description || description,
      canonical,
      socialUrl: sharedHoroscope?.url || canonical,
      image: sharedHoroscope?.image || heroImage,
      imageWidth: sharedHoroscope?.imageWidth,
      imageHeight: sharedHoroscope?.imageHeight,
      imageType: sharedHoroscope?.imageType,
      type: 'website',
      noIndex: false,
      schema,
    }))
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(sharedHoroscope?.title || title)}</title>`)
    .replace(/(<meta name="viewport"[^>]*>)/, (_, viewport) => viewport + (showOpening ? mallOpeningHead() : ''))
    .replace('</head>', `${bootstrapStyles}${settings}<script type="application/json" id="poeruum-store-directory-data" data-highlight-seed="${highlightSeed}">${initialData}</script>${storiesDataMarkup(publishedStories)}</head>`)
    .replace(/<!-- poeruum:content:start -->[\s\S]*?<!-- poeruum:content:end -->/, `<!-- poeruum:content:start -->${content}<!-- poeruum:content:end -->`)
    .replace('<div id="root">', `${opening}<div id="root">`)
}

const mime = { '.html': 'text/html; charset=utf-8', '.ogg': 'audio/ogg', '.webmanifest': 'application/manifest+json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4' }
const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { ...securityHeaders, ...headers })
  res.end(body)
}

const templatePromise = readFile(path.join(dist, 'index.html'), 'utf8')
let companyReviewHandler
const server = createServer(async (req, res) => {
  try {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || platformHost).split(',')[0].trim().toLowerCase().split(':')[0]
    const url = new URL(req.url || '/', `https://${host}`)
    // Render probes a custom domain, so its root can be a database-backed shop.
    // Check this process and its built app without making other services a
    // prerequisite for serving the mall or its cached media.
    if (url.pathname === '/healthz') {
      const headers = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
      if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405, null, { ...headers, Allow: 'GET, HEAD' })
      await templatePromise
      return send(res, 200, req.method === 'HEAD' ? null : 'ok\n', headers)
    }
    if (url.pathname === '/muusika' || url.pathname === '/muusika/') return send(res, 302, null, { Location: '/admin/kaubamaja?view=music', 'Cache-Control': 'no-store' })
    if (url.pathname === '/api/mall/lift-led') {
      for (const [name, value] of Object.entries(securityHeaders)) res.setHeader(name, value)
      return await serveLiftLed(req, res, liftLed)
    }
    if (url.pathname === '/api/mall/live' || url.pathname === '/api/mall/building') {
      for (const [name, value] of Object.entries(securityHeaders)) res.setHeader(name, value)
      return await (url.pathname.endsWith('/building') ? serveMallBuilding : serveMallLive)(req, res, mallLive)
    }
    const companySlug = getCompanyHomepageStoreSlug(host)
    if (companySlug && host !== COMPANY_HOMEPAGE_HOST) return send(res, 308, null, { Location: `https://${COMPANY_HOMEPAGE_HOST}${url.pathname}${url.search}` })
    if (!companySlug && (url.pathname === '/eelvaade/kruk-kruk' || url.pathname.startsWith('/eelvaade/kruk-kruk/'))) {
      companyReviewHandler ??= createReviewHandler({
        basePath: '/eelvaade/kruk-kruk/', passwordHash: process.env.COMPANY_REVIEW_PASSWORD_HASH,
        sessionSecret: process.env.COMPANY_REVIEW_ACCESS_KEY,
        ...reviewBackend({ ...process.env, SUPABASE_URL: supabaseUrl, SUPABASE_ANON_KEY: supabaseKey }),
      })
      return companyReviewHandler(req, res)
    }
    const decodedPathname = decodePathname(url.pathname)
    if (decodedPathname === null) {
      return send(res, 400, 'Vigane veebiaadress.', {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Robots-Tag': 'noindex',
      })
    }
    const assetPath = path.normalize(decodedPathname).replace(/^(\.\.(\/|\\|$))+/, '')
    const file = path.join(dist, assetPath)
    const isStaticAsset = ['/assets/', '/images/', '/data/', '/campaigns/', '/fonts/', '/audio/', '/kaubamaja3d/'].some((prefix) => url.pathname.startsWith(prefix))
      || ['/favicon.ico', '/manifest.webmanifest', '/admin.webmanifest', '/admin-push-sw.js', '/closed-storefront.js'].includes(url.pathname)
    if (isStaticAsset && !url.pathname.endsWith('/') && file.startsWith(dist)) {
      const fileStat = await stat(file).catch(() => null)
      if (fileStat?.isFile()) {
        if (/^\/kaubamaja3d\/atrium\/media\/(?:(?:christmas-facade|poeruum-panorama)-v\d+|opening-v\d+-(?:mobile|desktop))\.mp4$/.test(url.pathname)
          || /^\/audio\/kaubamaja\/[a-z0-9-]+-[a-f0-9]{16}\.m4a$/.test(url.pathname)) {
          for (const [name, value] of Object.entries(securityHeaders)) res.setHeader(name, value)
          return await serveStaticMedia(req, res, file, fileStat, mime[path.extname(file)])
        }
        const body = await readFile(file)
        const revalidateAsset = url.pathname === '/admin-push-sw.js' || /^\/kaubamaja3d\/atrium\/(?:index\.html|entry\.js|mall-cinema-worker\.js|opening-boot\.js|opening\.css)$/.test(url.pathname)
        const immutableAsset = url.pathname.startsWith('/assets/') || /^\/kaubamaja3d\/atrium\/media\/opening-v\d+-(?:mobile|desktop)\.webp$/.test(url.pathname)
        return send(res, 200, req.method === 'HEAD' ? null : body, {
          'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
          ...(url.pathname === '/kaubamaja3d/atrium/index.html' ? {
            'Content-Security-Policy': securityHeaders['Content-Security-Policy'].replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
            'X-Frame-Options': 'SAMEORIGIN', 'X-Robots-Tag': 'noindex',
          } : {}),
          'Cache-Control': revalidateAsset ? 'no-cache' : immutableAsset ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
        })
      }
    }

    if (companySlug) {
      const noStore = { 'Cache-Control': 'private, no-store' }
      if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405, null, { ...noStore, Allow: 'GET, HEAD' })
      const closedStore = await getClosedStore(companySlug, host)
      if (closedStore) {
        const closedHeaders = { ...noStore, 'X-Robots-Tag': 'noindex, nofollow' }
        if (url.pathname === '/robots.txt') return send(res, 200, req.method === 'HEAD' ? null : 'User-agent: *\nDisallow: /\n', { ...closedHeaders, 'Content-Type': 'text/plain; charset=utf-8' })
        if (url.pathname === '/sitemap.xml') return send(res, 404, null, closedHeaders)
        return send(res, 200, req.method === 'HEAD' ? null : renderClosedStoreDocument(closedStore), { ...closedHeaders, 'Content-Type': 'text/html; charset=utf-8' })
      }
      const store = await getStore(companySlug)
      if (!store) return send(res, 404, 'Lehte ei leitud.', { ...noStore, 'X-Robots-Tag': 'noindex' })
      if (url.pathname === '/robots.txt') return send(res, 200, req.method === 'HEAD' ? null : `User-agent: *\nAllow: /\nSitemap: ${COMPANY_HOMEPAGE_URL}sitemap.xml\n`, { ...noStore, 'Content-Type': 'text/plain; charset=utf-8' })
      if (url.pathname === '/sitemap.xml') return send(res, 200, req.method === 'HEAD' ? null : `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${COMPANY_HOMEPAGE_URL}</loc></url></urlset>`, { ...noStore, 'Content-Type': 'application/xml; charset=utf-8' })
      if (isCompanyHomepagePath(url.pathname)) return send(res, 301, null, { Location: `${COMPANY_HOMEPAGE_URL}${url.search}` })
      if (getProductSlugFromPath(url.pathname)) return send(res, 302, null, { Location: `https://${store.primary_hostname}${url.pathname}${url.search}` })
      if (url.pathname !== '/') return send(res, 404, req.method === 'HEAD' ? null : 'Lehte ei leitud.', { ...noStore, 'X-Robots-Tag': 'noindex' })
      const homepage = await loadCompanyHomepageStore(store)
      if (!homepage) return send(res, 404, 'Lehte ei leitud.', { ...noStore, 'X-Robots-Tag': 'noindex' })
      return send(res, 200, req.method === 'HEAD' ? null : renderCompanyHomepage(await templatePromise, homepage), { ...noStore, 'Content-Type': 'text/html; charset=utf-8' })
    }

    if (/^\/lugu\/?$/.test(url.pathname)) {
      const html = (await templatePromise).replace(/<title>[\s\S]*?<\/title>/, '<title>Intervjuu — Poeruum</title>')
        .replace(/<!-- poeruum:seo:start -->[\s\S]*?<!-- poeruum:seo:end -->/, seoBlock({
          title: 'Intervjuu — Poeruum', description: '', noIndex: true, type: 'website', schema: null,
        })).replace(/<!-- poeruum:content:start -->[\s\S]*?<!-- poeruum:content:end -->/, '<!-- poeruum:content:start --><!-- poeruum:content:end -->')
      return send(res, 200, req.method === 'HEAD' ? null : html, { 'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' })
    }
    if (url.pathname === '/stripe/connect/return' || url.pathname === '/taganemine') {
      return send(res, 200, req.method === 'HEAD' ? null : await templatePromise, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow',
      })
    }

    // Receipt access is verified by the Edge endpoint. Serve only the shell
    // here, before store lookup/SEO redirects can discard the return state.
    // This also keeps receipts available after a shop is unpublished.
    if (url.searchParams.has('checkout')) {
      const html = (await templatePromise).replace(/<title>[\s\S]*?<\/title>/, '<title>Tellimuse ülevaade</title>')
        .replace(/<!-- poeruum:seo:start -->[\s\S]*?<!-- poeruum:seo:end -->/, seoBlock({
        title: 'Tellimuse ülevaade', description: 'Sinu tellimuse makseolek ja andmed.',
        canonical: `https://${host}${url.pathname}`, noIndex: true, type: 'website', schema: null,
      }))
      return send(res, 200, req.method === 'HEAD' ? null : html, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow',
      })
    }

    if (host === storeDirectoryHost) {
      if (/^\/toode\//i.test(url.pathname)) {
        const legacyUrl = new URL(url.pathname, `https://${legacyKaubamajaStoreSlug}.${platformHost}`)
        legacyUrl.search = url.search
        return send(res, 301, null, { Location: legacyUrl.toString() })
      }
      if (url.pathname === '/robots.txt') {
        return send(res, 200, `User-agent: *\nAllow: /\nSitemap: https://${storeDirectoryHost}/sitemap.xml\n`, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        })
      }
      if (url.pathname === '/sitemap.xml') {
        const published = []
        for (let offset = 0; ; offset += 1000) {
          const page = await getPublishedStories({ sitemap: true, offset })
          published.push(...page)
          if (page.length < 1000) break
        }
        const entries = ['/', ...published.map(directoryStoryPath)]
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.map((entry) => `  <url><loc>https://${storeDirectoryHost}${escapeHtml(entry)}</loc></url>`).join('\n')}\n</urlset>\n`
        return send(res, 200, xml, {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        })
      }
      const storySlug = /^\/lood\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(url.pathname)?.[1]
      const story = storySlug ? (await getPublishedStories({ slug: storySlug }))[0] : undefined
      if (story) {
        if (url.pathname !== directoryStoryPath(story)) {
          return send(res, 301, null, { Location: `${directoryStoryPath(story)}${url.search}` })
        }
        const html = renderDirectoryStory(await templatePromise, story)
        return send(res, 200, req.method === 'HEAD' ? null : html, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=0, s-maxage=300',
        })
      }
      const horoscopeSign = getHoroscopeSignFromLocation(url)
      if (horoscopeSign && url.pathname !== '/' && url.pathname !== getHoroscopeSharePath(horoscopeSign)) {
        return send(res, 301, null, { Location: `${getHoroscopeSharePath(horoscopeSign)}${url.search}` })
      }
      if (url.pathname !== '/' && !horoscopeSign) {
        return send(res, 404, 'Lehte ei leitud.', {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Robots-Tag': 'noindex',
        })
      }
      const sharedHoroscope = getHoroscopeShareMetadata(horoscopeSign)
      const [stores, publishedStories, bootstrap] = await Promise.all([getStoreDirectory(), getPublishedStories().catch(() => []), getDirectoryBootstrap()])
      const html = renderStoreDirectory(await templatePromise, stores, sharedHoroscope, publishedStories, bootstrap)
      return send(res, 200, req.method === 'HEAD' ? null : html, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': bootstrap ? 'no-cache' : 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
      })
    }

    const { pathStore, product: productSlug } = routeFromPath(url.pathname)
    // Management must boot even for an unpublished shop. This serves only the
    // app shell; Supabase authenticates the owner before any private data loads.
    const isMerchantReturn = url.pathname === '/'
      && ['billing', 'stripe_connect', 'stripe_requirements'].some((key) => url.searchParams.has(key))
    if ((/^\/haldus\/?$/.test(url.pathname) || isMerchantReturn)
      && (host === platformHost || host === `www.${platformHost}` || getStoreSlugFromHostname(host, platformHost))) {
      return send(res, 200, req.method === 'HEAD' ? null : await templatePromise, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      })
    }
    if (pathStore === 'kaubamaja') {
      const legacyPath = productSlug ? `/toode/${encodeURIComponent(productSlug)}/` : '/'
      return send(res, 301, null, { Location: `https://${legacyKaubamajaStoreSlug}.${platformHost}${legacyPath}${url.search}` })
    }
    const queryStore = url.searchParams.has('store') ? getStoreSlugFromPath(`/p/${encodeURIComponent(url.searchParams.get('store'))}`) : null
    let slug = pathStore || queryStore || getStoreSlugFromHostname(host, platformHost)
    const isCustomStoreHost = host !== platformHost && host !== `www.${platformHost}` && !host.endsWith('.onrender.com')
    if (slug || isCustomStoreHost) {
      // Check publication afresh, before cached SEO can expose a just-hidden shop.
      const closedStore = await getClosedStore(slug, host)
      if (closedStore) {
        const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }
        if (url.pathname === '/robots.txt') return send(res, 200, req.method === 'HEAD' ? null : 'User-agent: *\nDisallow: /\n', { ...headers, 'Content-Type': 'text/plain; charset=utf-8' })
        if (url.pathname === '/sitemap.xml') return send(res, 404, null, headers)
        return send(res, 200, req.method === 'HEAD' ? null : renderClosedStoreDocument(closedStore), { ...headers, 'Content-Type': 'text/html; charset=utf-8' })
      }
    }
    if (!slug && isCustomStoreHost) {
      slug = await resolveCustomDomain(host)
    }
    if (!slug) {
      const isPlatformRequest = host === platformHost || host === `www.${platformHost}` || host.endsWith('.onrender.com')
      if (isPlatformRequest) {
        const isAdminRequest = /^\/admin(?:\/(?:analytics|homepage|seo|leads|users|support|kaubamaja|payments|campaigns|musta-rahni|settings))?\/?$/i.test(url.pathname)
        const isUnsubscribeRequest = /^\/loobu\/?$/i.test(url.pathname)
        if (isAdminRequest || isUnsubscribeRequest) {
          const body = await templatePromise
          return send(res, 200, req.method === 'HEAD' ? null : body, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'private, no-store',
            'X-Robots-Tag': isAdminRequest ? 'noindex, nofollow' : 'noindex',
          })
        }
        const slashPages = new Set(['/mis-on-poeruum', '/kasutustingimused', '/privaatsus'])
        if (slashPages.has(url.pathname)) return send(res, 301, null, { Location: `${url.pathname}/${url.search}` })
        const relative = url.pathname === '/' ? 'index.html' : path.join(url.pathname.replace(/^\/+|\/+$/g, ''), 'index.html')
        const platformFile = path.join(dist, relative)
        const platformStat = await stat(platformFile).catch(() => null)
        if (platformStat?.isFile()) {
          let body = await readFile(platformFile)
          if (url.pathname === '/' && supabaseUrl && supabaseKey && !url.searchParams.has('continue_setup')) {
            const data = await publicRenderer.homepage(await getStoreDirectory()).catch(error => {
              console.warn('Public homepage data unavailable:', error.message)
              return null
            })
            if (data) body = replacePublicContent(body.toString(), renderHomepage(data.showcase)).replace('</head>',
              `${stylesheetMarkup(await manifestPromise, ['src/PlatformApp.tsx'])}${publicDataMarkup('poeruum-homepage-showcase', data.showcase)}</head>`)
          }
          return send(res, 200, req.method === 'HEAD' ? null : body, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'public, max-age=0, s-maxage=300',
          })
        }
        if (['/robots.txt', '/sitemap.xml'].includes(url.pathname)) {
          const body = await readFile(path.join(dist, url.pathname.slice(1))).catch(() => null)
          if (body) return send(res, 200, req.method === 'HEAD' ? null : body, {
            'Content-Type': url.pathname.endsWith('.xml') ? 'application/xml; charset=utf-8' : 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=0, s-maxage=300',
          })
        }
      }
      const template = await templatePromise
      return send(res, 404, req.method === 'HEAD' ? null : template, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=300', 'X-Robots-Tag': 'noindex' })
    }

    const store = await getStore(slug)
    if (!store) return send(res, 404, 'Poodi ei leitud.', { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' })
    const primaryHost = String(store.primary_hostname).toLowerCase()
    const isCompanyPage = isCompanyHomepagePath(url.pathname)
    if (isCompanyPage && !hasCompanyHomepage(slug)) return send(res, 404, 'Lehte ei leitud.', { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' })
    const canonicalPath = isCompanyPage ? COMPANY_HOMEPAGE_PATH : productSlug ? `/toode/${encodeURIComponent(productSlug)}/` : '/'
    const contentPath = pathStore ? url.pathname.slice(`/p/${pathStore}`.length) || '/' : url.pathname
    const validContentPath = contentPath === '/' || /^\/toode\/[^/]+\/?$/.test(contentPath) && productSlug
      || isCompanyPage || ['/robots.txt', '/sitemap.xml'].includes(contentPath)
    if (!validContentPath) return send(res, 404, req.method === 'HEAD' ? null : 'Lehte ei leitud.', {
      'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex',
    })
    if (host !== primaryHost || pathStore) {
      return send(res, 301, null, { Location: `https://${primaryHost}${canonicalPath}${url.search}` })
    }
    if (productSlug && !url.pathname.endsWith('/')) return send(res, 301, null, { Location: `${canonicalPath}${url.search}` })
    if (isCompanyPage) {
      if (url.pathname !== COMPANY_HOMEPAGE_PATH) return send(res, 301, null, { Location: `${COMPANY_HOMEPAGE_PATH}${url.search}` })
      const homepage = await loadCompanyHomepageStore(store)
      if (!homepage) return send(res, 404, 'Poodi ei leitud.', { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' })
      return send(res, 200, req.method === 'HEAD' ? null : renderCompanyHomepage(await templatePromise, homepage), {
        'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store',
      })
    }
    if (url.pathname === '/robots.txt') {
      return send(res, 200, `User-agent: *\nAllow: /\nDisallow: /*?checkout=\nSitemap: https://${primaryHost}/sitemap.xml\n`, { 'Content-Type': 'text/plain; charset=utf-8' })
    }
    if (url.pathname === '/sitemap.xml') {
      const entries = [`https://${primaryHost}/`, ...(store.products || []).filter((item) => item.search_visible).map((item) => `https://${primaryHost}/toode/${encodeURIComponent(item.slug)}/`)]
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.map((entry) => `  <url><loc>${escapeHtml(entry)}</loc></url>`).join('\n')}\n</urlset>\n`
      return send(res, 200, xml, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=30, s-maxage=60' })
    }
    let product = null
    if (productSlug) {
      product = (store.products || []).find((item) => String(item.slug).toLowerCase() === productSlug)
      if (!product) {
        const history = (store.url_history || []).find((item) => item.old_slug === productSlug)
        if (history?.status === 'redirect' && history.new_slug) {
          return send(res, 301, null, { Location: `https://${primaryHost}/toode/${encodeURIComponent(history.new_slug)}/${url.search}` })
        }
        return send(res, history?.status === 'gone' ? 410 : 404, 'Toodet ei leitud.', { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' })
      }
    }
    let html = renderStorefront(await templatePromise, store, product)
    const data = await publicRenderer.store(slug).catch(error => {
      console.warn('Public storefront data unavailable:', error.message)
      return null
    })
    if (data) {
      // Use the complete public settings and product data for both rendering
      // and the graph; this is also the browser's first state.
      const productData = product ? data.products.find(item => item.id === product.id) : null
      if (product && !productData) return send(res, 404, req.method === 'HEAD' ? null : 'Toodet ei leitud.', {
        'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'private, no-store',
      })
      html = renderStorefront(await templatePromise, { ...store, store_name: data.store.settings?.editableStoreName || data.store.name, settings: data.store.settings }, productData ? {
        ...productData, image_url: productData.image, seo_title: productData.seoTitle,
        search_visible: productData.searchVisible, sale_price: productData.salePrice,
      } : null)
      html = replacePublicContent(html, renderPublicStore(data, productSlug || undefined)).replace('</head>',
        `${stylesheetMarkup(await manifestPromise, ['src/PlatformApp.tsx', 'src/App.tsx'])}${publicDataMarkup('poeruum-public-store', data)}<noscript><style>.storefront-loading{display:none}</style></noscript></head>`)
    }
    return send(res, 200, req.method === 'HEAD' ? null : html, {
      'Content-Type': 'text/html; charset=utf-8',
      // Recheck publication on every document request, including at the CDN.
      'Cache-Control': 'private, no-store',
      ...(product?.search_visible === false ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}),
    })
  } catch (error) {
    console.error(error)
    send(res, 500, 'Lehe laadimine ebaõnnestus.', { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' })
  }
}).listen(port, '0.0.0.0', () => console.log(`Poeruum server kuulab pordil ${port}.`))

// Drain active media responses during a rolling deploy.
let stopping = false
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => {
  if (stopping) return
  stopping = true
  const deadline = setTimeout(() => process.exit(0), 12000); deadline.unref()
  server.close(() => process.exit(0))
  server.closeIdleConnections()
})
