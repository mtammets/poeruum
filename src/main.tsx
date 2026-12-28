import { readPublicBootstrap } from './lib/publicBootstrap'
import { lazy, StrictMode, Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ErrorBoundary } from './ErrorBoundary'
import type { LegalDocument } from './LegalPage'
import { applySeoMetadata } from './lib/seo'
import { homepageStructuredData } from '../shared/seo-data.mjs'
import { registerGlobalErrorMonitoring } from './lib/errorMonitoring'
import { readReceiptLocation } from './lib/orderReceipt'
import { getRequestedStoreSlug, getStoreSlugFromHostname, isPlatformHostname, isStoreDirectoryHostname } from './lib/storefrontUrl'
import { isSupabaseConfigured, requireSupabase } from './lib/supabase'
import { loadPublicShowcase } from './lib/showcase'
import './styles.css'
import './brand.css'
import './storeDirectory.css'
import './directoryStories.css'
import './aboutPoeruum.css'

const AboutPoeruumPage = lazy(() => import('./AboutPoeruumPage'))
const AdminApp = lazy(() => import('./AdminApp'))
const LegalPage = lazy(() => import('./LegalPage'))
const UnsubscribeNotice = lazy(() => import('./UnsubscribeNotice'))
const PlatformApp = lazy(() => import('./PlatformApp'))
const Kaubamaja = lazy(() => import('./Kaubamaja'))
const SupportCenter = lazy(() => import('./SupportCenter'))
const WithdrawalPage = lazy(() => import('./WithdrawalPage'))
const OrderReceiptPage = lazy(() => import('./OrderReceiptPage'))
const CampaignStoreFrame = lazy(() => import('./campaigns/CampaignStoreFrame'))
const StorefrontPreviewFrame = lazy(() => import('./StorefrontPreviewFrame'))
const StripeConnectReturn = lazy(() => import('./StripeConnectReturn'))
const StoryInterview = lazy(() => import('./StoryInterview'))
const isStoryInterview = /^\/lugu\/?$/.test(window.location.pathname)
const isStripeConnectReturn = window.location.pathname === '/stripe/connect/return'
if (isStripeConnectReturn || isStoryInterview) {
  const referrer = document.createElement('meta')
  referrer.name = 'referrer'
  referrer.content = 'no-referrer'
  document.head.appendChild(referrer)
}
const isEmbeddedStorePreview = window.parent !== window && document.documentElement.dataset.storefrontPreview === 'true'

const receiptLocation = readReceiptLocation(window.location.href)
if (receiptLocation) {
  const access = receiptLocation.access
  // Preserve the private link across reloads without query-string credentials.
  const fragment = access ? new URLSearchParams('token' in access ? { receipt: access.token } : { session_id: access.sessionId }).toString() : ''
  window.history.replaceState({}, '', `${receiptLocation.storePath}?checkout=status${fragment ? `#${fragment}` : ''}`)
  const referrer = document.createElement('meta')
  referrer.name = 'referrer'
  referrer.content = 'no-referrer'
  document.head.appendChild(referrer)
  applySeoMetadata({ title: 'Tellimuse ülevaade', description: 'Sinu tellimuse makseolek ja andmed.', canonicalUrl: `${window.location.origin}${receiptLocation.storePath}`, noIndex: true })
}

const canReuseHomepage = isPlatformHostname(window.location.hostname)
  && !isStoreDirectoryHostname(window.location.hostname)
  && window.location.pathname === '/' && !getRequestedStoreSlug(window.location)
  && !['continue_setup', 'billing', 'checkout', 'stripe_requirements', 'stripe_connect']
    .some(key => new URLSearchParams(window.location.search).has(key))
const initialHomepageMarkup = canReuseHomepage ? document.querySelector('.platform-landing')?.outerHTML : undefined
const LoadingScreen = () => initialHomepageMarkup ? <div dangerouslySetInnerHTML={{ __html: initialHomepageMarkup }} /> : document.documentElement.dataset.appSurface === 'storefront'
  ? <main className="storefront-loading" aria-label="Laadin poodi" aria-busy="true" />
  : <main className="platform-loading" aria-label="Laadin Poeruumi"><span /></main>
const PlatformWithSupport = () => <Suspense fallback={<LoadingScreen />}>
  <SupportCenter><PlatformApp /></SupportCenter>
</Suspense>

const hasAppReturnState = ['billing', 'checkout', 'stripe_requirements']
  .some((key) => new URLSearchParams(window.location.search).has(key))
const isDeindexedTestStorePath = /^\/p\/test(?:\/|$)/i.test(window.location.pathname)

if (isDeindexedTestStorePath) {
  applySeoMetadata({
    title: 'Lehte ei leitud — Poeruum',
    description: 'Seda e-poodi ei ole avalikult saadaval.',
    canonicalUrl: `https://poeruum.ee${window.location.pathname}`,
    noIndex: true,
  })
}

const isPoeruumHomepage = /^(?:www\.)?poeruum\.ee$/i.test(window.location.hostname)
  && window.location.pathname === '/' && !hasAppReturnState
const isStoreDirectorySurface = isStoreDirectoryHostname(window.location.hostname)
  // A LAN IP has no Kaubamaja subdomain; allow the local phone preview explicitly.
  || (import.meta.env.DEV && window.location.pathname === '/'
    && new URLSearchParams(window.location.search).get('preview') === 'kaubamaja')
const isStorefrontSubdomain = getStoreSlugFromHostname(window.location.hostname) !== null
const isPlatformSurface = isStoreDirectorySurface
  || (isPlatformHostname(window.location.hostname) && !isStorefrontSubdomain)
// Start alongside the lazy platform chunk, before the landing page mounts.
if (isSupabaseConfigured && isPlatformSurface && !isStoreDirectorySurface
  && window.location.pathname === '/' && !hasAppReturnState && !getRequestedStoreSlug(window.location)) {
  void loadPublicShowcase().catch(() => { /* The landing page can retry a failed preload. */ })
}
const appSurface = isPlatformSurface ? 'platform' : 'storefront'
document.documentElement.dataset.appSurface = appSurface
document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  ?.setAttribute('content', appSurface === 'platform' ? '#f4f2e9' : '#000000')
const isRemovedAdminPath = isPlatformSurface && !isStoreDirectorySurface && /^\/admin\/(?:homepage|payments|leads)\/?$/i.test(window.location.pathname)
if (isRemovedAdminPath) {
  window.history.replaceState({}, '', `/admin${window.location.search}${window.location.hash}`)
}
const isAdminPath = isPlatformSurface && !isStoreDirectorySurface && /^\/admin(?:\/(?:analytics|seo|users|support|business-card|kaubamaja|campaigns|musta-rahni|settings))?\/?$/i.test(window.location.pathname)
if (isPlatformSurface && !getRequestedStoreSlug(window.location)) {
  const icon = document.createElement('link')
  icon.rel = 'apple-touch-icon'; icon.sizes = '180x180'; icon.href = isAdminPath ? '/images/admin-icon-180.png' : '/images/poeruum-app-icon-180.png'
  const favicon = document.createElement('link')
  favicon.rel = 'icon'; favicon.type = 'image/svg+xml'; favicon.href = isAdminPath ? '/images/admin-app-icon.svg' : '/images/poeruum-app-icon.svg'
  const name = document.createElement('meta')
  name.name = 'apple-mobile-web-app-title'; name.content = isAdminPath ? 'Poeruum Admin' : isStoreDirectorySurface ? 'Kaubamaja' : 'Poeruum'
  document.head.append(icon, favicon, name)
}
const isUnsubscribeNoticePath = isPlatformSurface && !isStoreDirectorySurface && /^\/loobu\/?$/i.test(window.location.pathname)
const isAboutPoeruumPath = isPlatformSurface && !isStoreDirectorySurface && /^\/mis-on-poeruum\/?$/i.test(window.location.pathname)
const legalDocument: LegalDocument | null = isPlatformSurface && !isStoreDirectorySurface
  ? /^\/kasutustingimused\/?$/i.test(window.location.pathname)
    ? 'terms'
    : /^\/(?:privaatsus|privaatsuspoliitika)\/?$/i.test(window.location.pathname)
      ? 'privacy'
      : null
  : null

function Homepage() {
  const [homepageSettings, setHomepageSettings] = useState<{
    seoTitle: string
    seoDescription: string
    socialTitle: string
    socialDescription: string
    searchIndexingEnabled: boolean
    socialImagePath: string | null
  }>(() => readPublicBootstrap('poeruum-homepage-settings') ?? ({
    seoTitle: 'Poeruum – loo Eesti e-pood 10 minutiga',
    seoDescription: 'Loo professionaalne e-pood umbes 10 minutiga. Lisa tooted telefonist, võta vastu makseid ning halda tellimusi ja tarnet ühest lihtsast keskkonnast.',
    socialTitle: 'Lihtne e-pood Eesti väikeettevõtjale',
    socialDescription: 'Lisa tooted, võta vastu makseid ja halda tellimusi ühest kohast.',
    searchIndexingEnabled: true,
    socialImagePath: null,
  }))

  useEffect(() => {
    if (!isSupabaseConfigured) return

    let active = true
    const client = requireSupabase()
    client.from('platform_settings')
      .select('seo_title,seo_description,social_title,social_description,search_indexing_enabled,social_image_path')
      .eq('id', 'homepage')
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) return
        setHomepageSettings({
          seoTitle: data.seo_title,
          seoDescription: data.seo_description,
          socialTitle: data.social_title,
          socialDescription: data.social_description,
          searchIndexingEnabled: data.search_indexing_enabled,
          socialImagePath: data.social_image_path,
        })
      })

    const channel = client.channel('public-homepage-settings')
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'platform_settings',
        filter: 'id=eq.homepage',
      }, (payload) => {
        if (!active) return
        setHomepageSettings((current) => ({
          seoTitle: typeof payload.new.seo_title === 'string' ? payload.new.seo_title : current.seoTitle,
          seoDescription: typeof payload.new.seo_description === 'string' ? payload.new.seo_description : current.seoDescription,
          socialTitle: typeof payload.new.social_title === 'string' ? payload.new.social_title : current.socialTitle,
          socialDescription: typeof payload.new.social_description === 'string' ? payload.new.social_description : current.socialDescription,
          searchIndexingEnabled: typeof payload.new.search_indexing_enabled === 'boolean' ? payload.new.search_indexing_enabled : current.searchIndexingEnabled,
          socialImagePath: typeof payload.new.social_image_path === 'string' ? payload.new.social_image_path : payload.new.social_image_path === null ? null : current.socialImagePath,
        }))
      })
      .subscribe()

    return () => {
      active = false
      void client.removeChannel(channel)
    }
  }, [])

  useEffect(() => {
    const supabaseOrigin = import.meta.env.VITE_SUPABASE_URL?.trim()?.replace(/\/$/, '')
    const imageVersion = homepageSettings.socialImagePath
    applySeoMetadata({
      title: homepageSettings.seoTitle,
      description: homepageSettings.seoDescription,
      socialTitle: homepageSettings.socialTitle,
      socialDescription: homepageSettings.socialDescription,
      canonicalUrl: 'https://poeruum.ee/',
      imageUrl: supabaseOrigin && imageVersion
        ? `${supabaseOrigin}/functions/v1/homepage-social-image?v=${encodeURIComponent(imageVersion)}`
        : undefined,
      imageWidth: imageVersion ? 1200 : undefined,
      imageHeight: imageVersion ? 630 : undefined,
      imageType: imageVersion ? (imageVersion.endsWith('.webp') ? 'image/webp' : 'image/png') : undefined,
      noIndex: !homepageSettings.searchIndexingEnabled,
      structuredData: homepageStructuredData(homepageSettings.seoDescription),
    })
  }, [homepageSettings])

  return <PlatformWithSupport />
}

function Root() {
  const [activeReceiptLocation, setActiveReceiptLocation] = useState(receiptLocation)
  useEffect(() => {
    const syncReceipt = () => setActiveReceiptLocation(readReceiptLocation(window.location.href))
    window.addEventListener('hashchange', syncReceipt)
    window.addEventListener('popstate', syncReceipt)
    return () => {
      window.removeEventListener('hashchange', syncReceipt)
      window.removeEventListener('popstate', syncReceipt)
    }
  }, [])
  useLayoutEffect(() => {
    let readinessFrame = 0
    let revealFrame = 0
    let cancelled = false

    const reveal = () => {
      revealFrame = window.requestAnimationFrame(() => {
        revealFrame = window.requestAnimationFrame(() => {
          if (!cancelled) document.documentElement.classList.add('app-ready')
        })
      })
    }

    const waitForStyles = () => {
      if (cancelled) return
      const stylesReady = window.getComputedStyle(document.documentElement)
        .getPropertyValue('--poeruum-css-ready')
        .trim() === '1'

      if (stylesReady) {
        reveal()
        return
      }

      readinessFrame = window.requestAnimationFrame(waitForStyles)
    }

    const beginReadinessCheck = () => waitForStyles()

    if (document.readyState === 'complete') beginReadinessCheck()
    else window.addEventListener('load', beginReadinessCheck, { once: true })

    return () => {
      cancelled = true
      window.removeEventListener('load', beginReadinessCheck)
      window.cancelAnimationFrame(readinessFrame)
      window.cancelAnimationFrame(revealFrame)
    }
  }, [])

  if (isStripeConnectReturn) return <Suspense fallback={<LoadingScreen />}><StripeConnectReturn /></Suspense>
  if (isStoryInterview) return <Suspense fallback={<LoadingScreen />}><StoryInterview /></Suspense>
  if (window.location.pathname === '/taganemine') return <Suspense fallback={<LoadingScreen />}><WithdrawalPage /></Suspense>
  if (activeReceiptLocation) return <Suspense fallback={<LoadingScreen />}><OrderReceiptPage key={JSON.stringify(activeReceiptLocation.access)} location={activeReceiptLocation} /></Suspense>
  if (isStoreDirectorySurface) return <Suspense fallback={<LoadingScreen />}><Kaubamaja /></Suspense>
  if (isAdminPath) return <Suspense fallback={<LoadingScreen />}><AdminApp /></Suspense>
  if (isUnsubscribeNoticePath) return <Suspense fallback={<LoadingScreen />}><UnsubscribeNotice /></Suspense>
  if (isAboutPoeruumPath) return <Suspense fallback={<LoadingScreen />}><AboutPoeruumPage /></Suspense>
  if (legalDocument) return <Suspense fallback={<LoadingScreen />}><LegalPage document={legalDocument} /></Suspense>
  return isPoeruumHomepage ? <Homepage /> : <PlatformWithSupport />
}

if (!isEmbeddedStorePreview && !isStripeConnectReturn && !isStoryInterview) registerGlobalErrorMonitoring()

createRoot(document.getElementById('root')!).render(
  <StrictMode><ErrorBoundary>{isEmbeddedStorePreview
    ? <Suspense fallback={null}>{document.documentElement.dataset.campaignCapture === 'true' ? <CampaignStoreFrame /> : <StorefrontPreviewFrame />}</Suspense>
    : <Root />}</ErrorBoundary></StrictMode>,
)
