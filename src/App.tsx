import { storefrontStructuredData } from '../shared/seo-data.mjs'
import { useWoodpeckerTracking, trackWoodpecker } from './lib/woodpeckerTracking'
import WithdrawalDialog from './WithdrawalDialog'
import StoreTermsSettings from './StoreTermsSettings'
import StoreTermsContent from './StoreTermsContent'
import StoreSellerSettings from './StoreSellerSettings'
import { sellerSettings, type SellerSettings } from '../shared/seller-settings'
import { hasSellerDetails, normalizeSellerSettings, sellerType as getSellerType, type SellerType } from '../shared/seller'
import { getAccountEmailStatus } from './lib/accountEmail'
import { hasCompletedStoreSetup } from './lib/onboarding'
import { createRandomId } from './lib/randomId'
import StoreOrders from './StoreOrders'
import StoreSettingsDrawer from './StoreSettingsDrawer'
import StoreDirectorySettings from './StoreDirectorySettings'
import PlatformInvoiceList from './PlatformInvoiceList'
import { estonianBillingMonth } from '../shared/platform-business.mjs'
import { lazy, Suspense, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ClipboardEvent as ReactClipboardEvent, CSSProperties, ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { products, type Product, type ProductImageAsset, type ProductImageTransform } from './products'
import { cancelStripeBilling, createProductCategory, createProductCategorySlug, listOrders, listProductCategories, listProducts, manageCustomDomain, openStripeBillingPortal, refundStripeOrder, removeProduct, removeStoredProductImages, saveProduct, setStorePublication, saveStoreSellerDetails, startStripeBillingCheckout, updateOrderStatus, updateStore, uploadImages, uploadProductImages, type CustomDomainRecord, type ImageUploadPhase, type ProductCategory, type StoreRecord } from './lib/database'
import { isSupabaseConfigured, requireSupabase } from './lib/supabase'
import { getPasswordPolicyError, PASSWORD_MIN_LENGTH, PASSWORD_REQUIREMENTS_TEXT } from './lib/passwordPolicy'
import { getPasswordResetRedirectUrl } from './lib/passwordRecovery'
import { getMerchantLoginUrl, getProductUrlSlug, getStorefrontCanonicalUrl, getStorefrontPath, isDedicatedStorefrontHostname, STOREFRONT_ROOT_DOMAIN } from './lib/storefrontUrl'
import { applySeoMetadata, isLocalSeoPreview } from './lib/seo'
import { formatDispatchTime, getDispatchTimeError, type DispatchTime } from './lib/dispatchTime'
import {
  DEFAULT_RETURNS_TEXT,
  FIXED_PLAN_MONTHLY_FEE,
  FIXED_PLAN_MONTHLY_TOTAL,
  FIXED_PLAN_TRIAL_DAYS,
  formatPricingEuro,
  PLATFORM_FEE_GROSS_CAP,
  PLATFORM_FEE_NET_CAP,
  PLATFORM_FEE_RATE,
  VAT_RATE,
  type PricingPlan,
} from './storefrontConfig'
import BillingPlanDialog from './BillingPlanDialog'
import ModalCloseButton from './ModalCloseButton'
import ProductDescriptionGenerator from './ProductDescriptionGenerator'
import ProductImageTray from './ProductImageTray'
import StoreName from './StoreName'
import { hasCompanyHomepage } from '../shared/company-homepage.mjs'
import { getCompanyHomepageEditorPath, getCompanyHomepagePath } from './lib/storefrontUrl'
import useProductTitleFit from './useProductTitleFit'
import PasswordInput from './PasswordInput'
import { getCaptchaRequiredMessage, isCaptchaConfigured, Turnstile } from './Turnstile'
import { SETTINGS_SECTIONS, SettingsSectionIcon } from './StorefrontSettingsNav'
import { SupportContext } from './SupportContext'
import StorefrontCart from './StorefrontCart'
import { useStoreAnalyticsTracking } from './lib/storeAnalyticsTracking'
import {
  formatStripeRequirementDeadline,
  stripeRequirementIssueCopies,
  stripeRequirementsNeedAction,
  type StripeRequirementSummary,
} from './lib/stripeRequirements'
import './storefrontPreview.css'
import {
  createCartItem,
  createCartKey,
  getDefaultProductOptions,
  getProductPrice,
  getProductStockLimit,
  getResponsiveImageProps,
  SHIPPING_PROVIDERS,
  SHIPPING_PROVIDER_LABELS,
  type AnnouncementDirection,
  type AnnouncementSpeed,
  type BuyButtonSize,
  type CartItem,
  type CustomDomainStatus,
  type DeliverySettings,
  type PaymentProvider,
  type SaleBadgeStyle,
  type SettingsSection,
  type StoreOrder,
  type StoreTheme,
} from './storefrontModel'

const StorePayouts = lazy(() => import('./StorePayouts'))
const StoreQrDialog = lazy(() => import('./StoreQrDialog'))
const StoreAnalytics = lazy(() => import('./StoreAnalytics'))
const formatEuro = (value: number) => `${value.toFixed(2).replace('.', ',')} €`
const DEMO_SELLER = {
  businessName: 'Poeruumi Näidispood',
  registryCode: 'Näidisandmed',
  businessAddress: 'Näidise 1, Tallinn',
  contactEmail: 'naidis@poeruum.ee',
  contactPhone: 'Näidisandmed',
}
const DEFAULT_IMAGE_TRANSFORM: ProductImageTransform = { x: 0, y: 0, scale: 1 }
const clampImageScale = (scale: number) => Math.min(3, Math.max(1, scale))
const clampImageOffset = (offset: number, scale: number) => {
  const limit = scale <= 1 ? 0 : (scale - 1) * 50 / scale
  return Math.min(limit, Math.max(-limit, offset))
}
const isImageFile = (file: File) => file.type.startsWith('image/') || /\.(?:heic|heif)$/i.test(file.name)
const copyTextToClipboard = async (text: string) => {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // HTTP previews on a local IP are not a secure clipboard context.
    }
  }

  const focusedElement = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const scrollX = window.scrollX
  const scrollY = window.scrollY
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.readOnly = true
  textarea.setAttribute('aria-hidden', 'true')
  Object.assign(textarea.style, {
    position: 'fixed',
    top: '0',
    left: '-9999px',
    width: '1px',
    height: '1px',
    padding: '0',
    border: '0',
    opacity: '0',
    fontSize: '16px',
  })
  document.body.appendChild(textarea)
  textarea.focus({ preventScroll: true })
  textarea.select()
  textarea.setSelectionRange(0, textarea.value.length)
  document.execCommand('copy')
  textarea.remove()
  focusedElement?.focus({ preventScroll: true })

  if (window.scrollX !== scrollX || window.scrollY !== scrollY) {
    window.scrollTo({ top: scrollY, left: scrollX, behavior: 'auto' })
  }
}

const selectEditableContents = (element: HTMLElement) => {
  window.requestAnimationFrame(() => {
    if (!element.isConnected) return
    const range = document.createRange()
    range.selectNodeContents(element)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  })
}

const pastePlainText = (event: ReactClipboardEvent<HTMLElement>, singleLine = false) => {
  event.preventDefault()
  const clipboardText = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')
  const text = singleLine ? clipboardText.replace(/\s+/g, ' ').trim() : clipboardText
  const selection = window.getSelection()
  if (!selection?.rangeCount) return
  const range = selection.getRangeAt(0)
  range.deleteContents()
  const textNode = document.createTextNode(text)
  range.insertNode(textNode)
  range.setStartAfter(textNode)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}

const getReadableTextColor = (hex: string) => {
  const channels = hex.slice(1).match(/.{2}/g)?.map((channel) => Number.parseInt(channel, 16) / 255) ?? [1, 1, 1]
  const [red, green, blue] = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue
  return luminance > 0.179 ? '#111111' : '#ffffff'
}

const ACCENT_PRESETS = ['#e5f25a', '#ff7a59', '#73e2a7', '#77d4ff', '#d3a6ff', '#ff8fbd']
const EMPTY_PRODUCT_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 900 1200'%3E%3Crect width='900' height='1200' fill='%2315171a'/%3E%3Cg fill='none' stroke='%236b7682' stroke-width='18' stroke-linecap='round' stroke-linejoin='round' opacity='.8'%3E%3Crect x='310' y='460' width='280' height='220' rx='32'/%3E%3Cpath d='m342 638 82-82 62 62 38-38 38 38'/%3E%3Ccircle cx='506' cy='526' r='24'/%3E%3C/g%3E%3C/svg%3E"

const MAX_PRODUCT_IMAGES = 5
const SETTINGS_AUTOSAVE_DELAY_MS = 1800
const getProductImageUploadProgress = (imageCount: number, index: number, phase: ImageUploadPhase, completed = 0, total = 1) => {
  const phaseProgress = phase === 'preparing' ? .08 : .35 + .6 * completed / Math.max(1, total)
  return Math.min(95, Math.round(8 + 87 * (index + phaseProgress) / Math.max(1, imageCount)))
}
type EditImageUpload = {
  id: string
  file: File
  previewUrl: string
  mode: 'add' | 'replace'
  previousUrl?: string
  phase: ImageUploadPhase | 'error'
  slow: boolean
  error?: string
}

export function OrderItemThumbnail({ item, currentProduct }: { item: CartItem; currentProduct?: Product }) {
  const fallbackProduct = currentProduct && currentProduct.image !== item.image ? currentProduct : null
  const [sourceStage, setSourceStage] = useState(0)

  const sourceProduct = sourceStage === 0
    ? item
    : sourceStage === 1 && fallbackProduct
      ? fallbackProduct
      : { ...item, image: EMPTY_PRODUCT_IMAGE, imageVariants: {} }
  const sourceImage = sourceStage === 0
    ? item.image
    : sourceStage === 1 && fallbackProduct
      ? fallbackProduct.image
      : EMPTY_PRODUCT_IMAGE
  const finalStage = fallbackProduct ? 2 : 1

  return <img
    {...getResponsiveImageProps(sourceProduct, sourceImage, 'thumb')}
    sizes="4rem"
    alt=""
    loading="lazy"
    decoding="async"
    onError={() => setSourceStage((stage) => Math.min(finalStage, stage + 1))}
  />
}
export type { PaymentProvider } from './storefrontModel'

const normalizeSearch = (value: string) => value
  .toLocaleLowerCase('et')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')

const createUrlSlug = (value: string) => normalizeSearch(value)
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '')
  .slice(0, 60)

const normalizeExternalUrl = (value: string) => {
  const url = value.trim()
  if (!url) return ''
  return /^https?:\/\//i.test(url) ? url : `https://${url}`
}

const STORE_DIRECTORY_SOURCE = 'kaubamaja'
const getStoreDirectorySessionKey = (storeSlug: string) => `poeruum:directory-return:${storeSlug}`
const isStoreDirectoryHostname = (hostname: string) => {
  const normalized = hostname.toLowerCase().replace(/\.$/, '')
  return normalized === `kaubamaja.${STOREFRONT_ROOT_DOMAIN}` || normalized === 'kaubamaja.localhost'
}
const getStoreDirectoryReturnUrl = () => {
  const hostname = typeof window === 'undefined' ? '' : window.location.hostname.toLowerCase().replace(/\.$/, '')
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost')
  if (isLocal) {
    const port = window.location.port ? `:${window.location.port}` : ''
    return `${window.location.protocol}//kaubamaja.localhost${port}/#store-directory-heading`
  }
  return `https://kaubamaja.${STOREFRONT_ROOT_DOMAIN}/#store-directory-heading`
}
const hasStoreDirectoryVisitContext = (storeSlug: string) => {
  if (typeof window === 'undefined') return false
  if (new URLSearchParams(window.location.search).get('from') === STORE_DIRECTORY_SOURCE) return true
  try {
    if (document.referrer && isStoreDirectoryHostname(new URL(document.referrer).hostname)) return true
  } catch {
    // A malformed or privacy-filtered referrer should not block the storefront.
  }
  try {
    return window.sessionStorage.getItem(getStoreDirectorySessionKey(storeSlug)) === '1'
  } catch {
    return false
  }
}

type ProductCategoryPickerProps = {
  categories: ProductCategory[]
  value: string
  onChange: (categoryId: string) => void
  onCreate: (name: string) => Promise<ProductCategory>
}

function ProductCategoryPicker({ categories, value, onChange, onCreate }: ProductCategoryPickerProps) {
  const [isCreating, setIsCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const saveCategory = async () => {
    if (isSaving) return
    setIsSaving(true)
    setError('')
    try {
      const category = await onCreate(newName)
      onChange(category.id)
      setNewName('')
      setIsCreating(false)
    } catch (categoryError) {
      setError(categoryError instanceof Error ? categoryError.message : 'Kategooria loomine ebaõnnestus.')
    } finally {
      setIsSaving(false)
    }
  }

  return <div className="product-category-picker">
    <span>Kategooria <small>valikuline</small></span>
    <div className="product-category-picker__select">
      <select aria-label="Toote kategooria" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Kategooriata</option>
        {categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
      </select>
      <button type="button" onClick={() => { setIsCreating((open) => !open); setError('') }}>+ Uus</button>
    </div>
    {isCreating && <div className="product-category-picker__create">
      <input autoFocus maxLength={60} value={newName} onChange={(event) => { setNewName(event.target.value); setError('') }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void saveCategory() } }} placeholder="Näiteks Ehted" aria-label="Uue kategooria nimi" />
      <button type="button" disabled={isSaving || !newName.trim()} onClick={() => void saveCategory()}>{isSaving ? 'Loon…' : 'Loo'}</button>
    </div>}
    {error && <small className="product-category-picker__error" role="alert">{error}</small>}
  </div>
}

export type StorefrontProps = {
  storeId?: string
  seedProducts?: Product[]
  seedCategories?: ProductCategory[]
  storeName?: string
  storeSlug?: string
  theme?: StoreTheme
  paymentProvider?: PaymentProvider
  paymentsReady?: boolean
  paymentSetupError?: string | null
  sellerTypeLocked?: boolean
  initialShipping?: string[]
  initialPublished?: boolean
  merchantMode?: boolean
  adminShowcaseMode?: boolean
  embeddedPreview?: boolean
  previewSellerDetailsComplete?: boolean
  previewImageSelection?: { productId: string; index: number } | null
  previewSearch?: { query: string; selectedProductId?: string } | null
  pricingPlan?: PricingPlan
  fixedPlanTrialStartedAt?: string | null
  stripeSubscriptionStatus?: string | null
  stripeAccountMode?: 'test' | 'live' | null
  stripeRequirements?: StripeRequirementSummary | null
  billingGraceEndsAt?: string | null
  billingInvoiceUrl?: string | null
  billingDowngradedAt?: string | null
  initialProductSlug?: string | null
  onConnectPaymentProvider?: (provider: PaymentProvider, purpose?: 'requirements' | 'management') => void
  onStoreChange?: (store: StoreRecord) => void
  onAccountDeleted?: () => void
  ownerEmail?: string
  accountEmailNotice?: ReactNode
  onOwnerLogin?: (email: string, password: string, captchaToken?: string) => Promise<void>
  onBackToSetup?: () => void
  onContinueSetup?: () => Promise<void> | void
  onInitialVisualReady?: () => void
  onExit?: () => void
  initialSettings?: Record<string, unknown>
  initialSettingsSection?: SettingsSection | null
  onInitialSettingsSectionOpened?: () => void
}

export function Storefront({ storeId, seedProducts = products, seedCategories, storeName = 'POERUUM', storeSlug, theme = 'midnight', paymentProvider = 'stripe', paymentsReady = true, paymentSetupError = null, sellerTypeLocked = false, initialShipping, initialPublished = true, merchantMode = false, adminShowcaseMode = false, embeddedPreview = false, previewSellerDetailsComplete, previewImageSelection = null, previewSearch = null, pricingPlan = 'flexible', fixedPlanTrialStartedAt: initialFixedPlanTrialStartedAt, stripeSubscriptionStatus = null, stripeAccountMode = 'live', stripeRequirements = null, billingGraceEndsAt = null, billingInvoiceUrl = null, billingDowngradedAt = null, initialProductSlug = null, onConnectPaymentProvider, onStoreChange, onAccountDeleted, ownerEmail = '', accountEmailNotice, onOwnerLogin, onBackToSetup, onContinueSetup, onInitialVisualReady, onExit, initialSettings = {}, initialSettingsSection = null, onInitialSettingsSectionOpened }: StorefrontProps = {}) {
  const [initialSetupDraft] = useState<Product | null>(() => merchantMode && onContinueSetup && !seedProducts.length
    ? { id: createRandomId(), name: '', description: '', image: EMPTY_PRODUCT_IMAGE, gallery: [], alt: '', searchVisible: true }
    : null)
  const support = useContext(SupportContext)
  const isShowcasePreview = Boolean(onExit && !merchantMode)
  const isDemoExperience = isShowcasePreview || initialSettings.isDemoStore === true
  const hasPreviewBar = Boolean(onExit && (!merchantMode || adminShowcaseMode))
  const isSeoStorefront = Boolean(storeSlug && !merchantMode && !isShowcasePreview)
  const shouldOpenInitialSettings = merchantMode && Boolean(initialSettingsSection)
  const trackRef = useRef<HTMLDivElement>(null)
  const navigationIndexRef = useRef(0)
  const initialVisualReadyReportedRef = useRef(false)
  const storeLogoObjectUrlRef = useRef<string | null>(null)
  const storeAboutImageObjectUrlRef = useRef<string | null>(null)
  const directoryCoverObjectUrlRef = useRef<string | null>(null)
  const storeDescriptionInputRef = useRef<HTMLTextAreaElement>(null)
  const initialSettingsSectionOpenedRef = useRef<SettingsSection | null>(null)
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, seedProducts.findIndex(product => initialProductSlug && (getProductUrlSlug(product).toLowerCase() === initialProductSlug.toLowerCase() || product.id.toLowerCase() === initialProductSlug.toLowerCase()))))
  const [isProductVisualActive, setIsProductVisualActive] = useState(() => typeof window === 'undefined' || window.scrollY <= 24)
  const [mayLoadNonCriticalImages, setMayLoadNonCriticalImages] = useState(false)
  const [productRouteSlug, setProductRouteSlug] = useState<string | null>(initialProductSlug)
  const [cart, setCart] = useState<CartItem[]>([])
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [cartStep, setCartStep] = useState<'cart' | 'checkout'>('cart')
  const [addedProductId, setAddedProductId] = useState<string | null>(null)
  const [isScreensaverActive, setIsScreensaverActive] = useState(false)
  const [selectedImages, setSelectedImages] = useState<Record<string, number>>({})
  const [selectedProductOptions, setSelectedProductOptions] = useState<Record<string, Record<string, string>>>({})
  const [isLoginOpen, setIsLoginOpen] = useState(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('owner_login') === '1')
  const [loginEmail, setLoginEmail] = useState(ownerEmail)
  const [loginCaptchaToken, setLoginCaptchaToken] = useState('')
  const [loginCaptchaResetKey, setLoginCaptchaResetKey] = useState(0)
  const [isOwnerLoginBusy, setIsOwnerLoginBusy] = useState(false)
  const [loginRecoveryMessage, setLoginRecoveryMessage] = useState('')
  const [isLoggedIn, setIsLoggedIn] = useState(merchantMode)
  const [isCustomerPreview, setIsCustomerPreview] = useState(false)
  const [showStoreDirectoryReturn, setShowStoreDirectoryReturn] = useState(() =>
    Boolean(isSeoStorefront && storeSlug && hasStoreDirectoryVisitContext(storeSlug)))
  const [isSettingsOpen, setIsSettingsOpen] = useState(shouldOpenInitialSettings)
  const [isStoreQrOpen, setIsStoreQrOpen] = useState(false)
  const [isSettingsHome, setIsSettingsHome] = useState(!shouldOpenInitialSettings)
  const [settingsSaveStatus, setSettingsSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [isPublicationBusy, setIsPublicationBusy] = useState(false)
  const [isSellerSaving, setIsSellerSaving] = useState(false)
  const [isTermsSaving, setIsTermsSaving] = useState(false)
  const [isSetupContinuationBusy, setIsSetupContinuationBusy] = useState(false)
  const [settingsHydrated, setSettingsHydrated] = useState(!storeId)
  const initialSettingsRef = useRef(initialSettings)
  const savedSettingsSnapshotRef = useRef('')
  const settingsSaveChainRef = useRef<Promise<void>>(Promise.resolve())
  const settingsSaveRequestIdRef = useRef(0)
  const settingsAutosaveTimerRef = useRef<number | null>(null)
  const settingsCompositionRef = useRef(false)
  const [settingsCompositionRevision, setSettingsCompositionRevision] = useState(0)
  const [isAboutOpen, setIsAboutOpen] = useState(false)
  const [isSetupChecklistOpen, setIsSetupChecklistOpen] = useState(false)
  const [settingsSection, setSettingsSection] = useState<SettingsSection>(initialSettingsSection ?? 'store')
  const [isOrdersOpen, setIsOrdersOpen] = useState(false)
  const [isStatisticsOpen, setIsStatisticsOpen] = useState(false)
  const [orders, setOrders] = useState<StoreOrder[]>([])
  const [storeTheme, setStoreTheme] = useState<StoreTheme>(() => initialSettings.storeTheme ? initialSettings.storeTheme as StoreTheme : (theme))
  const [storeAccent, setStoreAccent] = useState(() => initialSettings.storeAccent ? initialSettings.storeAccent as string : ('#e5f25a'))
  const [buyButtonSize, setBuyButtonSize] = useState<BuyButtonSize>(() => initialSettings.buyButtonSize ? initialSettings.buyButtonSize as BuyButtonSize : ('medium'))
  const [saleBadgeStyle, setSaleBadgeStyle] = useState<SaleBadgeStyle>(() => initialSettings.saleBadgeStyle ? initialSettings.saleBadgeStyle as SaleBadgeStyle : ('quirky'))
  const [announcementEnabled, setAnnouncementEnabled] = useState(() => typeof initialSettings.announcementEnabled === 'boolean' ? initialSettings.announcementEnabled as boolean : (false))
  const [announcementText, setAnnouncementText] = useState(() => initialSettings.announcementText != null ? initialSettings.announcementText as string : ('Tasuta tarne alates 50 €'))
  const [announcementLink, setAnnouncementLink] = useState(() => initialSettings.announcementLink != null ? initialSettings.announcementLink as string : (''))
  const [announcementSpeed, setAnnouncementSpeed] = useState<AnnouncementSpeed>(() => initialSettings.announcementSpeed ? initialSettings.announcementSpeed as AnnouncementSpeed : ('normal'))
  const [announcementDirection, setAnnouncementDirection] = useState<AnnouncementDirection>(() => initialSettings.announcementDirection ? initialSettings.announcementDirection as AnnouncementDirection : ('left'))
  const [announcementBackground, setAnnouncementBackground] = useState(() => initialSettings.announcementBackground ? initialSettings.announcementBackground as string : ('#e5f25a'))
  const [announcementColor, setAnnouncementColor] = useState(() => initialSettings.announcementColor ? initialSettings.announcementColor as string : ('#111111'))
  const [storeLogo, setStoreLogo] = useState<string | null>(() => initialSettings.storeLogo != null ? initialSettings.storeLogo as string | null : (null))
  const [editableStoreName, setEditableStoreName] = useState(() => initialSettings.editableStoreName ? initialSettings.editableStoreName as string : (storeName))
  const [storeDescription, setStoreDescription] = useState(() => initialSettings.storeDescription != null ? initialSettings.storeDescription as string : (storeSlug ? '' : 'Hoolikalt valitud esemed, mis muudavad argipäeva natuke põnevamaks.'))
  const [storeSeoTitle, setStoreSeoTitle] = useState(() => initialSettings.seoTitle != null ? initialSettings.seoTitle as string : (''))
  const [storeSeoDescription, setStoreSeoDescription] = useState(() => initialSettings.seoDescription != null ? initialSettings.seoDescription as string : (''))
  const [productBrand, setProductBrand] = useState(() => initialSettings.productBrand != null ? initialSettings.productBrand as string : (''))
  const [searchConsoleVerification, setSearchConsoleVerification] = useState(() => initialSettings.searchConsoleVerification != null ? initialSettings.searchConsoleVerification as string : (''))
  const [storeAboutImage, setStoreAboutImage] = useState<string | null>(() => initialSettings.storeAboutImage != null ? initialSettings.storeAboutImage as string | null : (null))
  const [directoryCover, setDirectoryCover] = useState<string | null>(() => initialSettings.directoryCover != null ? initialSettings.directoryCover as string | null : (null))
  const [directoryDescription, setDirectoryDescription] = useState(() => initialSettings.directoryDescription != null ? initialSettings.directoryDescription as string : (''))
  const [directoryVisible, setDirectoryVisible] = useState(initialSettings.directoryVisible !== false)
  const [isStoreVisible, setIsStoreVisible] = useState(initialPublished)
  const setupComplete = hasCompletedStoreSetup({ is_published: initialPublished || isStoreVisible, settings: initialSettings })
  const [contactEmail, setContactEmail] = useState(() => initialSettings.contactEmail != null ? initialSettings.contactEmail as string : (''))
  const [contactPhone, setContactPhone] = useState(() => initialSettings.contactPhone != null ? initialSettings.contactPhone as string : (''))
  const [instagramUrl, setInstagramUrl] = useState(() => initialSettings.instagramUrl != null ? initialSettings.instagramUrl as string : (''))
  const [facebookUrl, setFacebookUrl] = useState(() => initialSettings.facebookUrl != null ? initialSettings.facebookUrl as string : (''))
  const [tiktokUrl, setTiktokUrl] = useState(() => initialSettings.tiktokUrl != null ? initialSettings.tiktokUrl as string : (''))
  const [activePaymentProvider, setActivePaymentProvider] = useState<PaymentProvider>(() => initialSettings.activePaymentProvider ? initialSettings.activePaymentProvider as PaymentProvider : (paymentProvider))
  const [deliverySettings, setDeliverySettings] = useState<DeliverySettings>(() => {
    if (initialSettings.deliverySettings) return initialSettings.deliverySettings as DeliverySettings
    const selectedShipping = new Set(initialShipping ?? [...SHIPPING_PROVIDERS, 'courier', 'pickup'])
    return {
      parcelProviders: {
        omniva: { enabled: selectedShipping.has('omniva'), price: 2.9 },
        dpd: { enabled: selectedShipping.has('dpd'), price: 2.9 },
        smartposti: { enabled: selectedShipping.has('smartposti'), price: 2.9 },
      },
      courierEnabled: selectedShipping.has('courier'),
      pickupEnabled: selectedShipping.has('pickup'),
      courierPrice: 4.9,
      freeShippingFrom: 50,
      pickupAddress: 'Paldiski mnt 25, 10612 Tallinn',
    }
  })
  const [sellerType, setSellerType] = useState<SellerType>(() => getSellerType(initialSettings))
  const [sellerFirstName, setSellerFirstName] = useState(() => String(initialSettings.sellerFirstName ?? ''))
  const [sellerLastName, setSellerLastName] = useState(() => String(initialSettings.sellerLastName ?? ''))
  const [entrepreneurPayoutConfirmed, setEntrepreneurPayoutConfirmed] = useState(initialSettings.entrepreneurPayoutConfirmed === true)
  const [businessName, setBusinessName] = useState(() => initialSettings.businessName != null ? initialSettings.businessName as string : (''))
  const [registryCode, setRegistryCode] = useState(() => initialSettings.registryCode != null ? initialSettings.registryCode as string : (''))
  const [businessAddress, setBusinessAddress] = useState(() => initialSettings.businessAddress != null ? initialSettings.businessAddress as string : (''))
  const [vatRegistered, setVatRegistered] = useState(() => typeof initialSettings.vatRegistered === 'boolean' ? initialSettings.vatRegistered as boolean : (false))
  const [vatNumber, setVatNumber] = useState(() => initialSettings.vatNumber != null ? initialSettings.vatNumber as string : (''))
  const [isWithdrawalOpen, setIsWithdrawalOpen] = useState(false)
  const [returnsText, setReturnsText] = useState(() => initialSettings.returnsText != null ? initialSettings.returnsText as string : (DEFAULT_RETURNS_TEXT))
  const [legalView, setLegalView] = useState<'seller' | 'terms' | null>(null)
  const [orderNotificationEmail, setOrderNotificationEmail] = useState(() => initialSettings.orderNotificationEmail != null ? initialSettings.orderNotificationEmail as string : (''))
  const [billingPlan, setBillingPlan] = useState<PricingPlan>(pricingPlan)
  const [fixedPlanTrialStartedAt] = useState<Date | null>(() => pricingPlan === 'fixed' ? new Date(initialFixedPlanTrialStartedAt ?? Date.now()) : null)
  const [isBillingCardOpen, setIsBillingCardOpen] = useState(false)
  const [isBillingPortalBusy, setIsBillingPortalBusy] = useState(false)
  const [sellerNotifications, setSellerNotifications] = useState(() => typeof initialSettings.sellerNotifications === 'boolean' ? initialSettings.sellerNotifications as boolean : (true))
  const [customerConfirmations, setCustomerConfirmations] = useState(() => typeof initialSettings.customerConfirmations === 'boolean' ? initialSettings.customerConfirmations as boolean : (true))
  const [customDomain, setCustomDomain] = useState('')
  const [customDomainStatus, setCustomDomainStatus] = useState<CustomDomainStatus>('idle')
  const [customDomainRecord, setCustomDomainRecord] = useState<CustomDomainRecord | null>(null)

  useEffect(() => {
    if (!isSeoStorefront || !storeSlug) {
      setShowStoreDirectoryReturn(false)
      return
    }

    const currentUrl = new URL(window.location.href)
    const cameFromQuery = currentUrl.searchParams.get('from') === STORE_DIRECTORY_SOURCE
    let cameFromReferrer = false
    try {
      cameFromReferrer = Boolean(document.referrer && isStoreDirectoryHostname(new URL(document.referrer).hostname))
    } catch {
      // Ignore a malformed or unavailable referrer.
    }
    let remembered = false
    try {
      const sessionKey = getStoreDirectorySessionKey(storeSlug)
      remembered = window.sessionStorage.getItem(sessionKey) === '1'
      if (cameFromQuery || cameFromReferrer) window.sessionStorage.setItem(sessionKey, '1')
    } catch {
      // sessionStorage can be disabled; the query and referrer still work.
    }

    setShowStoreDirectoryReturn(cameFromQuery || cameFromReferrer || remembered)
    if (!cameFromQuery) return
    currentUrl.searchParams.delete('from')
    window.history.replaceState(window.history.state, '', `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`)
  }, [isSeoStorefront, storeSlug])

  useEffect(() => {
    if (!merchantMode || !initialSettingsSection) {
      initialSettingsSectionOpenedRef.current = null
      return
    }
    // The merchant storefront can already be mounted when an authenticated
    // return link is resolved. Initial state alone would miss that late target,
    // so actively open the requested settings section as well.
    setSettingsSection(initialSettingsSection)
    setIsSettingsHome(false)
    setIsSettingsOpen(true)
  }, [initialSettingsSection, merchantMode])

  useEffect(() => {
    if (!merchantMode || !initialSettingsSection
      || !isSettingsOpen || isSettingsHome || settingsSection !== initialSettingsSection
      || initialSettingsSectionOpenedRef.current === initialSettingsSection) return
    initialSettingsSectionOpenedRef.current = initialSettingsSection
    onInitialSettingsSectionOpened?.()
  }, [initialSettingsSection, isSettingsHome, isSettingsOpen, merchantMode, onInitialSettingsSectionOpened, settingsSection])
  const [customDomainError, setCustomDomainError] = useState('')
  const [isCustomDomainBusy, setIsCustomDomainBusy] = useState(false)
  const [autoSwipeEnabled, setAutoSwipeEnabled] = useState(() => typeof initialSettings.autoSwipeEnabled === 'boolean' ? initialSettings.autoSwipeEnabled as boolean : (typeof localStorage === 'undefined' || localStorage.getItem('autoSwipeEnabled') !== 'false'))
  const [autoSwipeDelay, setAutoSwipeDelay] = useState(() => initialSettings.autoSwipeDelay ? initialSettings.autoSwipeDelay as number : (typeof localStorage === 'undefined' ? 30 : Number(localStorage.getItem('autoSwipeDelay')) || 30))
  const [autoSwipeSpeed, setAutoSwipeSpeed] = useState(() => initialSettings.autoSwipeSpeed ? initialSettings.autoSwipeSpeed as number : (typeof localStorage === 'undefined' ? 10 : Number(localStorage.getItem('autoSwipeSpeed')) || 10))
  const [isEditOpen, setIsEditOpen] = useState(Boolean(initialSetupDraft))
  const [isSavingProduct, setIsSavingProduct] = useState(false)
  const productSaveLockRef = useRef(false)
  const [isDescriptionGenerating, setIsDescriptionGenerating] = useState(false)
  const [isExitAttentionActive, setIsExitAttentionActive] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [isPasswordChangeOpen, setIsPasswordChangeOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newPasswordConfirmation, setNewPasswordConfirmation] = useState('')
  const [isChangingPassword, setIsChangingPassword] = useState(false)
  const [passwordChangeError, setPasswordChangeError] = useState('')
  const [accountEmail, setAccountEmail] = useState('')
  const [isEmailChangeOpen, setIsEmailChangeOpen] = useState(false)
  const [newAccountEmail, setNewAccountEmail] = useState('')
  const [emailChangePassword, setEmailChangePassword] = useState('')
  const [isChangingEmail, setIsChangingEmail] = useState(false)
  const [emailChangeError, setEmailChangeError] = useState('')
  const [accountCaptchaToken, setAccountCaptchaToken] = useState('')
  const [accountCaptchaResetKey, setAccountCaptchaResetKey] = useState(0)
  const [isSessionActionBusy, setIsSessionActionBusy] = useState(false)
  const [isAccountDeleteOpen, setIsAccountDeleteOpen] = useState(false)
  const [accountDeleteConfirmation, setAccountDeleteConfirmation] = useState('')
  const [isDeletingAccount, setIsDeletingAccount] = useState(false)
  const [accountDeleteError, setAccountDeleteError] = useState('')
  const [showAddedToast, setShowAddedToast] = useState(false)
  const [showDeletedToast, setShowDeletedToast] = useState(false)
  const [showCopiedToast, setShowCopiedToast] = useState(false)
  const [authToast, setAuthToast] = useState<string | null>(null)
  const [shareUrl, setShareUrl] = useState('')
  const [isShareOpen, setIsShareOpen] = useState(false)
  const [shareDragY, setShareDragY] = useState(0)
  const [isShareDragging, setIsShareDragging] = useState(false)
  const shareDragStartRef = useRef<number | null>(null)
  const editProductNameRef = useRef<HTMLHeadingElement>(null)
  const saveProductButtonRef = useRef<HTMLButtonElement>(null)
  const measureBuyButton = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return
    const stage = button.parentElement
    const updateWidth = () => stage?.style.setProperty('--buy-button-width', `${button.offsetWidth}px`)
    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(button)
    return () => observer.disconnect()
  }, [])
  const exitAttentionTimerRef = useRef<number | null>(null)
  const editProductDescriptionRef = useRef<HTMLParagraphElement>(null)
  const editProductPriceRef = useRef<HTMLInputElement>(null)
  const editProductSalePriceRef = useRef<HTMLInputElement>(null)
  const [editProductPrice, setEditProductPrice] = useState('')
  const [editProductSalePrice, setEditProductSalePrice] = useState('')
  const editProductImageInputRef = useRef<HTMLInputElement>(null)
  const editProductImageModeRef = useRef<'add' | 'replace'>('add')
  const imageGesturePointersRef = useRef(new Map<number, { x: number; y: number }>())
  const imageGestureStartRef = useRef<{ centroid: { x: number; y: number }; distance: number; transform: ProductImageTransform } | null>(null)
  const imageGestureLastTapRef = useRef(0)
  const editImageTransformsRef = useRef<Record<string, ProductImageTransform>>({})
  const editSessionImageUrlsRef = useRef<Set<string>>(new Set())
  const committedEditImageUrlsRef = useRef<Set<string>>(new Set())
  const uploadedDuringEditRef = useRef<Set<string>>(new Set())
  const editImageUploadTimersRef = useRef(new Map<string, number>())
  const [editProductImages, setEditProductImages] = useState<string[]>([])
  const [editImageTransforms, setEditImageTransforms] = useState<Record<string, ProductImageTransform>>({})
  const [editProductImageVariants, setEditProductImageVariants] = useState<Record<string, ProductImageAsset>>({})
  const [editImageUploads, setEditImageUploads] = useState<EditImageUpload[]>([])
  const [editProductStock, setEditProductStock] = useState(initialSetupDraft ? '1' : '')
  const [editProductOneOfAKind, setEditProductOneOfAKind] = useState(Boolean(initialSetupDraft))
  const [editProductCategoryId, setEditProductCategoryId] = useState('')
  const [editProductName, setEditProductName] = useState('')
  const [editProductSeoTitle, setEditProductSeoTitle] = useState('')
  const [editProductSlug, setEditProductSlug] = useState('')
  const [isEditProductSlugCustom, setIsEditProductSlugCustom] = useState(false)
  const [editProductAlt, setEditProductAlt] = useState('')
  const [editProductSearchVisible, setEditProductSearchVisible] = useState(true)
  const [editProductOptionType, setEditProductOptionType] = useState<'none' | 'Suurus' | 'Värv'>('none')
  const [editProductOptionValues, setEditProductOptionValues] = useState('')
  const [isCustomProductOptionOpen, setIsCustomProductOptionOpen] = useState(false)
  const [customProductOption, setCustomProductOption] = useState('')
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [addProductStep, setAddProductStep] = useState<'source' | 'details'>('source')
  const [addProductImages, setAddProductImages] = useState<string[]>([])
  const [imageUpload, setImageUpload] = useState<{ images: string[]; progress: number; phase: 'preparing' | 'uploading' | 'ready'; slow?: boolean } | null>(null)
  const [addProductName, setAddProductName] = useState('')
  const [addProductDescription, setAddProductDescription] = useState('')
  const [addProductCategoryId, setAddProductCategoryId] = useState('')
  const [addProductPrice, setAddProductPrice] = useState('')
  const [addProductSalePrice, setAddProductSalePrice] = useState('')
  const [addProductSeoTitle, setAddProductSeoTitle] = useState('')
  const [addProductSlug, setAddProductSlug] = useState('')
  const [isAddProductSlugCustom, setIsAddProductSlugCustom] = useState(false)
  const [isAddProductSearchVisible, setIsAddProductSearchVisible] = useState(true)
  const [addProductError, setAddProductError] = useState('')
  const [isProductDropActive, setIsProductDropActive] = useState(false)
  const addProductSubmitLockRef = useRef(false)
  const productDropDepthRef = useRef(0)
  const editorOriginScrollRef = useRef(0)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const moreCameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const desktopGalleryInputRef = useRef<HTMLInputElement>(null)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const isSearchVisible = isSearchOpen || (embeddedPreview && previewSearch !== null)
  const displayedSearchQuery = embeddedPreview && previewSearch ? previewSearch.query : searchQuery
  const [searchCategoryId, setSearchCategoryId] = useState('')
  const [addedProducts, setAddedProducts] = useState<Product[]>(initialSetupDraft ? [initialSetupDraft] : [])
  const [persistedProducts, setPersistedProducts] = useState<Product[]>(seedProducts)
  const [productCategories, setProductCategories] = useState<ProductCategory[]>(seedCategories ?? [])
  const [draftProductId, setDraftProductId] = useState<string | null>(initialSetupDraft?.id ?? null)
  const [deletedProductIds, setDeletedProductIds] = useState<string[]>([])
  const [productEdits, setProductEdits] = useState<Record<string, Partial<Product>>>({})
  const dispatchTime: DispatchTime = deliverySettings.dispatchTime ?? { enabled: false, min: null, max: null, unit: 'business_days' }
  const dispatchTimeError = getDispatchTimeError(deliverySettings.dispatchTime)
  const entrepreneurPayoutAdminException = initialSettings.entrepreneurPayoutAdminException === true
  const settingsSnapshot = JSON.stringify(normalizeSellerSettings({
    onboardingStep: setupComplete ? 'complete' : initialSettings.onboardingStep,
    sellerType, sellerFirstName, sellerLastName, entrepreneurPayoutConfirmed, entrepreneurPayoutAdminException,
    storeTheme, storeAccent, buyButtonSize, saleBadgeStyle, announcementEnabled, announcementText, announcementLink,
    announcementSpeed, announcementDirection, announcementBackground, announcementColor, storeLogo, editableStoreName, storeDescription, storeAboutImage,
    directoryCover, directoryDescription, directoryVisible,
    seoTitle: storeSeoTitle, seoDescription: storeSeoDescription, productBrand, searchConsoleVerification,
    contactEmail, contactPhone, instagramUrl, facebookUrl, tiktokUrl, activePaymentProvider,
    deliverySettings, businessName, registryCode, businessAddress, vatRegistered, vatNumber, returnsText, orderNotificationEmail,
    billingPlan, sellerNotifications, customerConfirmations,
    autoSwipeEnabled, autoSwipeDelay, autoSwipeSpeed,
  }))
  const currentSettingsSnapshotRef = useRef(settingsSnapshot)
  currentSettingsSnapshotRef.current = settingsSnapshot
  const hasUnsavedSettings = isSettingsOpen && Boolean(savedSettingsSnapshotRef.current) && savedSettingsSnapshotRef.current !== settingsSnapshot

  useEffect(() => {
    if (!storeId) { setSettingsHydrated(true); return }
    setSettingsHydrated(false)
    const value = initialSettingsRef.current as Record<string, any>
    if (value.storeTheme) setStoreTheme(value.storeTheme)
    if (value.storeAccent) setStoreAccent(value.storeAccent)
    if (value.buyButtonSize) setBuyButtonSize(value.buyButtonSize)
    if (value.saleBadgeStyle) setSaleBadgeStyle(value.saleBadgeStyle)
    if (typeof value.announcementEnabled === 'boolean') setAnnouncementEnabled(value.announcementEnabled)
    if (value.announcementText != null) setAnnouncementText(value.announcementText)
    if (value.announcementLink != null) setAnnouncementLink(value.announcementLink)
    if (value.announcementSpeed) setAnnouncementSpeed(value.announcementSpeed)
    if (value.announcementDirection) setAnnouncementDirection(value.announcementDirection)
    if (value.announcementBackground) setAnnouncementBackground(value.announcementBackground)
    if (value.announcementColor) setAnnouncementColor(value.announcementColor)
    if ('storeLogo' in value) setStoreLogo(value.storeLogo)
    if (value.editableStoreName) setEditableStoreName(value.editableStoreName)
    if (value.storeDescription != null) setStoreDescription(value.storeDescription)
    if (value.seoTitle != null) setStoreSeoTitle(value.seoTitle)
    if (value.seoDescription != null) setStoreSeoDescription(value.seoDescription)
    if (value.productBrand != null) setProductBrand(value.productBrand)
    if (value.searchConsoleVerification != null) setSearchConsoleVerification(value.searchConsoleVerification)
    if ('storeAboutImage' in value) setStoreAboutImage(value.storeAboutImage)
    if ('directoryCover' in value) setDirectoryCover(value.directoryCover)
    if (value.directoryDescription != null) setDirectoryDescription(value.directoryDescription)
    setDirectoryVisible(value.directoryVisible !== false)
    if (value.contactEmail != null) setContactEmail(value.contactEmail)
    if (value.contactPhone != null) setContactPhone(value.contactPhone)
    if (value.instagramUrl != null) setInstagramUrl(value.instagramUrl)
    if (value.facebookUrl != null) setFacebookUrl(value.facebookUrl)
    if (value.tiktokUrl != null) setTiktokUrl(value.tiktokUrl)
    if (value.activePaymentProvider) setActivePaymentProvider(value.activePaymentProvider)
    if (value.deliverySettings) setDeliverySettings(value.deliverySettings)
    setSellerType(getSellerType(value))
    setSellerFirstName(String(value.sellerFirstName ?? ''))
    setSellerLastName(String(value.sellerLastName ?? ''))
    setEntrepreneurPayoutConfirmed(value.entrepreneurPayoutConfirmed === true)
    if (value.businessName != null) setBusinessName(value.businessName)
    if (value.registryCode != null) setRegistryCode(value.registryCode)
    if (value.businessAddress != null) setBusinessAddress(value.businessAddress)
    if (typeof value.vatRegistered === 'boolean') setVatRegistered(value.vatRegistered)
    if (value.vatNumber != null) setVatNumber(value.vatNumber)
    if (value.returnsText != null) setReturnsText(value.returnsText)
    if (value.orderNotificationEmail != null) setOrderNotificationEmail(value.orderNotificationEmail)
    if (typeof value.sellerNotifications === 'boolean') setSellerNotifications(value.sellerNotifications)
    if (typeof value.customerConfirmations === 'boolean') setCustomerConfirmations(value.customerConfirmations)
    if (typeof value.autoSwipeEnabled === 'boolean') setAutoSwipeEnabled(value.autoSwipeEnabled)
    if (value.autoSwipeDelay) setAutoSwipeDelay(value.autoSwipeDelay)
    if (value.autoSwipeSpeed) setAutoSwipeSpeed(value.autoSwipeSpeed)
    setSettingsHydrated(true)
  }, [storeId])

  useEffect(() => setPersistedProducts(seedProducts), [seedProducts])
  useEffect(() => setProductCategories(seedCategories ?? []), [seedCategories])

  useEffect(() => {
    if (!storeId || !merchantMode) return
    let active = true
    setIsCustomDomainBusy(true)
    manageCustomDomain('status', storeId).then((domain) => {
      if (!active) return
      setCustomDomainRecord(domain)
      setCustomDomain(domain?.hostname ?? '')
      setCustomDomainStatus(domain?.status ?? 'idle')
      setCustomDomainError(domain?.error ?? '')
    }).catch((error) => {
      if (active) setCustomDomainError(error instanceof Error ? error.message : 'Domeeni oleku laadimine ebaõnnestus.')
    }).finally(() => {
      if (active) setIsCustomDomainBusy(false)
    })
    return () => { active = false }
  }, [storeId, merchantMode])

  useEffect(() => {
    if (!storeId || !customDomainRecord || !['pending_dns', 'verifying'].includes(customDomainStatus)) return
    const interval = window.setInterval(() => {
      manageCustomDomain('status', storeId).then((domain) => {
        setCustomDomainRecord(domain)
        setCustomDomain(domain?.hostname ?? '')
        setCustomDomainStatus(domain?.status ?? 'idle')
        if (domain?.error) setCustomDomainError(domain.error)
      }).catch(() => undefined)
    }, 15_000)
    return () => window.clearInterval(interval)
  }, [storeId, customDomainRecord?.id, customDomainStatus])

  useEffect(() => {
    if (!storeId || embeddedPreview) return
    let active = true
    const refreshProducts = () => listProducts(storeId)
      .then((nextProducts) => { if (active) setPersistedProducts(nextProducts) })
      .catch((error) => { if (active) setAuthToast(error instanceof Error ? error.message : 'Toodete laadimine ebaõnnestus') })
    refreshProducts()
    window.addEventListener('focus', refreshProducts)
    return () => { active = false; window.removeEventListener('focus', refreshProducts) }
  }, [storeId, embeddedPreview])

  useEffect(() => {
    if (!storeId || embeddedPreview) return
    let active = true
    const refreshCategories = () => listProductCategories(storeId)
      .then((nextCategories) => { if (active) setProductCategories(nextCategories) })
      .catch((error) => { if (active) setAuthToast(error instanceof Error ? error.message : 'Kategooriate laadimine ebaõnnestus') })
    refreshCategories()
    window.addEventListener('focus', refreshCategories)
    return () => { active = false; window.removeEventListener('focus', refreshCategories) }
  }, [storeId, embeddedPreview])

  const hasPendingRefund = orders.some((order) => ['requested', 'pending'].includes(order.refundStatus ?? ''))
  useEffect(() => {
    if (!storeId || !merchantMode) return
    let active = true
    const refreshOrders = () => listOrders(storeId, stripeAccountMode ?? 'live').then((rows) => { if (active) setOrders(rows.map((row) => ({
      id: row.order_number, hasInvoice: Boolean(row.invoice_snapshot), items: row.items as CartItem[], customerName: row.customer_name,
      customerEmail: row.customer_email, customerPhone: row.customer_phone, delivery: row.delivery, productSubtotal: Number(row.product_subtotal),
      total: Number(row.total), createdAt: row.created_at, status: row.status,
      stripeProcessingFee: Number(row.stripe_processing_fee_cents) / 100,
      stripePlatformFee: Number(row.stripe_platform_fee_cents) / 100,
      stripePlatformFeeNet: Number(row.stripe_platform_fee_net_cents ?? row.stripe_platform_fee_cents) / 100,
      stripePlatformFeeVat: Number(row.stripe_platform_fee_vat_cents ?? 0) / 100,
      stripeSellerNet: Number(row.stripe_seller_net_cents) / 100,
      refundStatus: row.stripe_refund_status,
      paymentIssue: row.stripe_payment_issue,
    }))) }).catch((error) => { if (active) setAuthToast(error instanceof Error ? error.message : 'Tellimuste laadimine ebaõnnestus') })
    void refreshOrders()
    const interval = hasPendingRefund ? window.setInterval(refreshOrders, 15_000) : undefined
    window.addEventListener('focus', refreshOrders)
    return () => { active = false; window.clearInterval(interval); window.removeEventListener('focus', refreshOrders) }
  }, [storeId, merchantMode, hasPendingRefund, stripeAccountMode])

  useEffect(() => setActivePaymentProvider(paymentProvider), [paymentProvider])
  useEffect(() => setBillingPlan(pricingPlan), [pricingPlan])
  useEffect(() => setIsStoreVisible(initialPublished), [initialPublished])
  useEffect(() => { editImageTransformsRef.current = editImageTransforms }, [editImageTransforms])
  useEffect(() => {
    if (ownerEmail && !loginEmail.trim()) setLoginEmail(ownerEmail)
  }, [ownerEmail])

  useEffect(() => {
    if (!merchantMode || !isSupabaseConfigured) return
    requireSupabase().auth.getUser().then(({ data }) => setAccountEmail(data.user?.email ?? ''))
  }, [merchantMode])

  useEffect(() => {
    if (settingsHydrated && !savedSettingsSnapshotRef.current) savedSettingsSnapshotRef.current = settingsSnapshot
  }, [settingsHydrated, settingsSnapshot])

  const persistSettings = async (snapshot: string) => {
    if (!storeId) return
    const settings = JSON.parse(snapshot) as {
      editableStoreName: string
      activePaymentProvider: PaymentProvider
      deliverySettings: DeliverySettings
    }
    const dispatchError = getDispatchTimeError(settings.deliverySettings.dispatchTime)
    if (dispatchError) throw new Error(dispatchError)
    const enabledShipping = [
      ...SHIPPING_PROVIDERS.filter((provider) => settings.deliverySettings.parcelProviders[provider].enabled),
      ...(settings.deliverySettings.courierEnabled ? ['courier'] : []),
      ...(settings.deliverySettings.pickupEnabled ? ['pickup'] : []),
    ]
    const savedStore = await updateStore(storeId, {
      settings,
      name: settings.editableStoreName,
      payment_provider: settings.activePaymentProvider,
      shipping: enabledShipping,
    })
    onStoreChange?.(savedStore)
  }

  const persistSettingsInOrder = (snapshot: string) => {
    const save = settingsSaveChainRef.current.catch(() => undefined).then(() => persistSettings(snapshot))
    settingsSaveChainRef.current = save
    return save
  }

  const saveSellerDetails = async (next: SellerSettings, expected: SellerSettings) => {
    setIsSellerSaving(true)
    if (settingsAutosaveTimerRef.current !== null) {
      window.clearTimeout(settingsAutosaveTimerRef.current)
      settingsAutosaveTimerRef.current = null
    }
    try {
      await settingsSaveChainRef.current.catch(() => undefined)
      const saved = storeId ? await saveStoreSellerDetails(storeId, next, expected) : null
      const value = saved ? sellerSettings(saved.settings) : next
      setSellerType(value.sellerType); setSellerFirstName(value.sellerFirstName); setSellerLastName(value.sellerLastName)
      setEntrepreneurPayoutConfirmed(value.entrepreneurPayoutConfirmed)
      setBusinessName(value.businessName); setRegistryCode(value.registryCode); setBusinessAddress(value.businessAddress)
      setContactEmail(value.contactEmail); setVatRegistered(value.vatRegistered); setVatNumber(value.vatNumber)
      if (saved) {
        if (savedSettingsSnapshotRef.current) savedSettingsSnapshotRef.current = JSON.stringify({ ...JSON.parse(savedSettingsSnapshotRef.current), ...value })
        onStoreChange?.(saved)
      }
    } finally { setIsSellerSaving(false) }
  }

  const saveReturnsText = async (text: string) => {
    setIsTermsSaving(true)
    if (settingsAutosaveTimerRef.current !== null) {
      window.clearTimeout(settingsAutosaveTimerRef.current)
      settingsAutosaveTimerRef.current = null
    }
    try {
      await settingsSaveChainRef.current.catch(() => undefined)
      const snapshot = JSON.stringify({ ...JSON.parse(currentSettingsSnapshotRef.current), returnsText: text })
      await persistSettingsInOrder(snapshot)
      savedSettingsSnapshotRef.current = snapshot
      setReturnsText(text)
    } finally { setIsTermsSaving(false) }
  }

  const saveSettings = async () => {
    if (!hasUnsavedSettings || settingsSaveStatus === 'saving' || isSellerSaving || isTermsSaving) return
    if (settingsAutosaveTimerRef.current !== null) {
      window.clearTimeout(settingsAutosaveTimerRef.current)
      settingsAutosaveTimerRef.current = null
    }
    const snapshot = settingsSnapshot
    const requestId = ++settingsSaveRequestIdRef.current
    setSettingsSaveStatus('saving')
    try {
      await persistSettingsInOrder(snapshot)
      savedSettingsSnapshotRef.current = snapshot
      if (requestId === settingsSaveRequestIdRef.current) setSettingsSaveStatus(currentSettingsSnapshotRef.current === snapshot ? 'saved' : 'idle')
    } catch (error) {
      if (requestId === settingsSaveRequestIdRef.current) {
        setSettingsSaveStatus('idle')
        setAuthToast(error instanceof Error ? error.message : 'Seadete salvestamine ebaõnnestus')
      }
    }
  }

  useEffect(() => {
    if (!storeId || !merchantMode || !settingsHydrated || dispatchTimeError || isSellerSaving || isTermsSaving) return
    if (!savedSettingsSnapshotRef.current || savedSettingsSnapshotRef.current === settingsSnapshot) return
    if (settingsCompositionRef.current) return
    setSettingsSaveStatus((current) => current === 'saving' ? current : 'idle')
    const snapshot = settingsSnapshot
    const timeout = window.setTimeout(() => {
      settingsAutosaveTimerRef.current = null
      const requestId = ++settingsSaveRequestIdRef.current
      setSettingsSaveStatus('saving')
      persistSettingsInOrder(snapshot).then(() => {
        savedSettingsSnapshotRef.current = snapshot
        if (requestId === settingsSaveRequestIdRef.current) setSettingsSaveStatus(currentSettingsSnapshotRef.current === snapshot ? 'saved' : 'idle')
      }).catch((error) => {
        if (requestId === settingsSaveRequestIdRef.current) {
          setSettingsSaveStatus('idle')
          setAuthToast(error instanceof Error ? error.message : 'Automaatne salvestamine ebaõnnestus')
        }
      })
    }, SETTINGS_AUTOSAVE_DELAY_MS)
    settingsAutosaveTimerRef.current = timeout
    return () => {
      window.clearTimeout(timeout)
      if (settingsAutosaveTimerRef.current === timeout) settingsAutosaveTimerRef.current = null
    }
  }, [settingsSnapshot, settingsHydrated, storeId, merchantMode, settingsCompositionRevision, dispatchTimeError, isSellerSaving, isTermsSaving])

  useEffect(() => {
    if (settingsSaveStatus !== 'saved') return
    const timeout = window.setTimeout(() => setSettingsSaveStatus('idle'), 1500)
    return () => window.clearTimeout(timeout)
  }, [settingsSaveStatus])

  useEffect(() => {
    // Keep iOS Safari's browser chrome stable. The store theme is scoped to
    // .app-shell; changing the document color lets Safari tint its bottom bar
    // from bright controls near the viewport edge.
    const browserChromeColor = '#000000'
    const previousHtmlBackground = document.documentElement.style.backgroundColor
    const previousBodyBackground = document.body.style.backgroundColor
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const previousThemeColor = themeMeta?.content
    document.documentElement.style.backgroundColor = browserChromeColor
    document.body.style.backgroundColor = browserChromeColor
    if (themeMeta) themeMeta.content = browserChromeColor
    return () => {
      document.documentElement.style.backgroundColor = previousHtmlBackground
      document.body.style.backgroundColor = previousBodyBackground
      if (themeMeta && previousThemeColor) themeMeta.content = previousThemeColor
    }
  }, [])

  useEffect(() => () => {
    if (storeLogoObjectUrlRef.current) URL.revokeObjectURL(storeLogoObjectUrlRef.current)
    if (storeAboutImageObjectUrlRef.current) URL.revokeObjectURL(storeAboutImageObjectUrlRef.current)
    if (directoryCoverObjectUrlRef.current) URL.revokeObjectURL(directoryCoverObjectUrlRef.current)
    editSessionImageUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    committedEditImageUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    if (exitAttentionTimerRef.current !== null) window.clearTimeout(exitAttentionTimerRef.current)
  }, [])

  useEffect(() => {
    if (isEditOpen) return
    setIsExitAttentionActive(false)
    if (exitAttentionTimerRef.current !== null) window.clearTimeout(exitAttentionTimerRef.current)
    exitAttentionTimerRef.current = null
  }, [isEditOpen])

  useEffect(() => {
    if (!isShowcasePreview) return
    setIsLoggedIn(false)
    setIsLoginOpen(false)
    setIsCustomerPreview(false)
    setIsSettingsOpen(false)
    setIsOrdersOpen(false)
    setIsEditOpen(false)
  }, [isShowcasePreview])

  useEffect(() => {
    if (!isShowcasePreview || !onExit) return
    const exitShowcaseOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onExit()
    }
    window.addEventListener('keydown', exitShowcaseOnEscape)
    return () => window.removeEventListener('keydown', exitShowcaseOnEscape)
  }, [isShowcasePreview, onExit])

  const changeStoreLogo = async (file: File | undefined) => {
    if (!file || !isImageFile(file)) return
    if (storeId) {
      let uploadedUrl = ''
      const previousUrl = storeLogo
      try {
        uploadedUrl = (await uploadImages(storeId, [file], undefined, { maximumSide: 512, quality: .86 }))[0]
        setStoreLogo(uploadedUrl)
        const snapshot = JSON.stringify({ ...JSON.parse(currentSettingsSnapshotRef.current), storeLogo: uploadedUrl })
        const requestId = ++settingsSaveRequestIdRef.current
        await persistSettingsInOrder(snapshot)
        savedSettingsSnapshotRef.current = snapshot
        if (requestId === settingsSaveRequestIdRef.current) setSettingsSaveStatus('saved')
        if (previousUrl) void removeStoredProductImages(undefined, [previousUrl]).catch(() => undefined)
        return
      }
      catch (error) {
        setStoreLogo(previousUrl)
        if (uploadedUrl) void removeStoredProductImages(undefined, [uploadedUrl]).catch(() => undefined)
        setAuthToast(error instanceof Error ? error.message : 'Logo üleslaadimine ebaõnnestus'); return
      }
    }
    if (storeLogoObjectUrlRef.current) URL.revokeObjectURL(storeLogoObjectUrlRef.current)
    const objectUrl = URL.createObjectURL(file)
    storeLogoObjectUrlRef.current = objectUrl
    setStoreLogo(objectUrl)
  }

  const removeStoreLogo = async () => {
    if (storeLogoObjectUrlRef.current) URL.revokeObjectURL(storeLogoObjectUrlRef.current)
    storeLogoObjectUrlRef.current = null
    const previousUrl = storeLogo
    if (storeId) {
      setStoreLogo(null)
      const snapshot = JSON.stringify({ ...JSON.parse(currentSettingsSnapshotRef.current), storeLogo: null })
      const requestId = ++settingsSaveRequestIdRef.current
      try {
        await persistSettingsInOrder(snapshot); savedSettingsSnapshotRef.current = snapshot
        if (requestId === settingsSaveRequestIdRef.current) setSettingsSaveStatus('saved')
        if (previousUrl) void removeStoredProductImages(undefined, [previousUrl]).catch(() => undefined)
      }
      catch (error) { setStoreLogo(previousUrl); setAuthToast(error instanceof Error ? error.message : 'Logo eemaldamine ebaõnnestus') }
    } else setStoreLogo(null)
  }

  const changeStoreAboutImage = async (file: File | undefined) => {
    if (!file || !isImageFile(file)) return
    if (storeId) {
      let uploadedUrl = ''
      const previousUrl = storeAboutImage
      try {
        uploadedUrl = (await uploadImages(storeId, [file], undefined, { maximumSide: 1600, quality: .82 }))[0]
        setStoreAboutImage(uploadedUrl)
        const snapshot = JSON.stringify({ ...JSON.parse(currentSettingsSnapshotRef.current), storeAboutImage: uploadedUrl })
        const requestId = ++settingsSaveRequestIdRef.current
        await persistSettingsInOrder(snapshot)
        savedSettingsSnapshotRef.current = snapshot
        if (requestId === settingsSaveRequestIdRef.current) setSettingsSaveStatus('saved')
        if (previousUrl) void removeStoredProductImages(undefined, [previousUrl]).catch(() => undefined)
        return
      }
      catch (error) {
        setStoreAboutImage(previousUrl)
        if (uploadedUrl) void removeStoredProductImages(undefined, [uploadedUrl]).catch(() => undefined)
        setAuthToast(error instanceof Error ? error.message : 'Pildi üleslaadimine ebaõnnestus'); return
      }
    }
    if (storeAboutImageObjectUrlRef.current) URL.revokeObjectURL(storeAboutImageObjectUrlRef.current)
    const objectUrl = URL.createObjectURL(file)
    storeAboutImageObjectUrlRef.current = objectUrl
    setStoreAboutImage(objectUrl)
  }

  const removeStoreAboutImage = async () => {
    if (storeAboutImageObjectUrlRef.current) URL.revokeObjectURL(storeAboutImageObjectUrlRef.current)
    storeAboutImageObjectUrlRef.current = null
    const previousUrl = storeAboutImage
    if (storeId) {
      setStoreAboutImage(null)
      const snapshot = JSON.stringify({ ...JSON.parse(currentSettingsSnapshotRef.current), storeAboutImage: null })
      const requestId = ++settingsSaveRequestIdRef.current
      try {
        await persistSettingsInOrder(snapshot); savedSettingsSnapshotRef.current = snapshot
        if (requestId === settingsSaveRequestIdRef.current) setSettingsSaveStatus('saved')
        if (previousUrl) void removeStoredProductImages(undefined, [previousUrl]).catch(() => undefined)
      }
      catch (error) { setStoreAboutImage(previousUrl); setAuthToast(error instanceof Error ? error.message : 'Pildi eemaldamine ebaõnnestus') }
    } else setStoreAboutImage(null)
  }

  const changeDirectoryCover = async (file: File | undefined) => {
    if (!file || !isImageFile(file)) return
    if (storeId) {
      let uploadedUrl = ''
      const previousUrl = directoryCover
      try {
        uploadedUrl = (await uploadImages(storeId, [file], undefined, { maximumSide: 1800, quality: .84 }))[0]
        setDirectoryCover(uploadedUrl)
        const snapshot = JSON.stringify({ ...JSON.parse(currentSettingsSnapshotRef.current), directoryCover: uploadedUrl })
        const requestId = ++settingsSaveRequestIdRef.current
        await persistSettingsInOrder(snapshot)
        savedSettingsSnapshotRef.current = snapshot
        if (requestId === settingsSaveRequestIdRef.current) setSettingsSaveStatus('saved')
        if (previousUrl) void removeStoredProductImages(undefined, [previousUrl]).catch(() => undefined)
        return
      } catch (error) {
        setDirectoryCover(previousUrl)
        if (uploadedUrl) void removeStoredProductImages(undefined, [uploadedUrl]).catch(() => undefined)
        setAuthToast(error instanceof Error ? error.message : 'Kaubamaja kaanepildi üleslaadimine ebaõnnestus')
        return
      }
    }
    if (directoryCoverObjectUrlRef.current) URL.revokeObjectURL(directoryCoverObjectUrlRef.current)
    const objectUrl = URL.createObjectURL(file)
    directoryCoverObjectUrlRef.current = objectUrl
    setDirectoryCover(objectUrl)
  }

  const removeDirectoryCover = async () => {
    if (directoryCoverObjectUrlRef.current) URL.revokeObjectURL(directoryCoverObjectUrlRef.current)
    directoryCoverObjectUrlRef.current = null
    const previousUrl = directoryCover
    if (storeId) {
      setDirectoryCover(null)
      const snapshot = JSON.stringify({ ...JSON.parse(currentSettingsSnapshotRef.current), directoryCover: null })
      const requestId = ++settingsSaveRequestIdRef.current
      try {
        await persistSettingsInOrder(snapshot)
        savedSettingsSnapshotRef.current = snapshot
        if (requestId === settingsSaveRequestIdRef.current) setSettingsSaveStatus('saved')
        if (previousUrl) void removeStoredProductImages(undefined, [previousUrl]).catch(() => undefined)
      } catch (error) {
        setDirectoryCover(previousUrl)
        setAuthToast(error instanceof Error ? error.message : 'Kaubamaja kaanepildi eemaldamine ebaõnnestus')
      }
    } else setDirectoryCover(null)
  }

  const addProductCategory = async (name: string) => {
    const normalizedName = name.trim().replace(/\s+/g, ' ')
    const slug = createProductCategorySlug(normalizedName)
    if (!normalizedName) throw new Error('Lisa kategooria nimi.')
    if (!slug) throw new Error('Kategooria nimes peab olema vähemalt üks täht või number.')

    const existing = productCategories.find((category) => category.slug === slug)
    if (existing) return existing
    const category = storeId
      ? await createProductCategory(storeId, normalizedName, productCategories.length)
      : { id: `category-${Date.now()}`, storeId: '', name: normalizedName, slug, sortOrder: productCategories.length }
    setProductCategories((current) => current.some((item) => item.id === category.id) ? current : [...current, category])
    return category
  }

  const openEditProduct = () => {
    if (!activeProduct) return
    const automaticSlug = createUrlSlug(activeProduct.name)
    uploadedDuringEditRef.current.clear()
    setEditProductImages([...(activeProduct.gallery ?? [activeProduct.image])])
    setEditImageTransforms(activeProduct.imageTransforms ?? {})
    setEditProductImageVariants(activeProduct.imageVariants ?? {})
    setEditProductStock(activeProduct.stock === undefined ? '' : String(activeProduct.stock))
    setEditProductOneOfAKind(Boolean(activeProduct.oneOfAKind))
    setEditProductCategoryId(activeProduct.categoryId ?? '')
    setEditProductName(activeProduct.name)
    setEditProductPrice(activeProduct.price === undefined ? '' : String(activeProduct.price))
    setEditProductSalePrice(activeProduct.salePrice === undefined ? '' : String(activeProduct.salePrice))
    setEditProductSeoTitle(activeProduct.seoTitle ?? '')
    setEditProductSlug(activeProduct.slug || automaticSlug)
    setIsEditProductSlugCustom(Boolean(activeProduct.slug && activeProduct.slug !== automaticSlug))
    setEditProductAlt(activeProduct.alt && activeProduct.alt !== activeProduct.name ? activeProduct.alt : '')
    setEditProductSearchVisible(activeProduct.searchVisible !== false)
    const option = activeProduct.options?.[0]
    setEditProductOptionType(option?.name === 'Suurus' || option?.name === 'Värv' ? option.name : 'none')
    setEditProductOptionValues(option?.values.join(', ') ?? '')
    setIsCustomProductOptionOpen(false)
    setCustomProductOption('')
    setIsEditOpen(true)
  }

  const closeEditProduct = () => {
    if (productSaveLockRef.current) return
    if (editImageUploads.some((upload) => upload.phase !== 'error')) {
      setAuthToast('Oota, kuni pilt on üles laaditud')
      return
    }
    if (draftProductId) {
      editProductImages.forEach((url) => {
        committedEditImageUrlsRef.current.delete(url)
        URL.revokeObjectURL(url)
      })
      setAddedProducts((current) => current.filter((product) => product.id !== draftProductId))
      setProductEdits((current) => {
        const next = { ...current }
        delete next[draftProductId]
        return next
      })
      setActiveIndex(0)
      setDraftProductId(null)
    }
    if (storeId && uploadedDuringEditRef.current.size) {
      void removeStoredProductImages(editProductImageVariants, [...uploadedDuringEditRef.current])
        .catch(() => setAuthToast('Kasutamata pildifailide eemaldamine ebaõnnestus'))
    }
    uploadedDuringEditRef.current.clear()
    editSessionImageUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    editSessionImageUrlsRef.current.clear()
    editImageUploadTimersRef.current.forEach((timer) => window.clearTimeout(timer))
    editImageUploadTimersRef.current.clear()
    setEditImageUploads([])
    setEditProductImages([])
    setEditImageTransforms({})
    setEditProductImageVariants({})
    imageGesturePointersRef.current.clear()
    imageGestureStartRef.current = null
    setEditProductStock('')
    setEditProductOneOfAKind(false)
    setEditProductCategoryId('')
    setEditProductName('')
    setEditProductSeoTitle('')
    setEditProductSlug('')
    setIsEditProductSlugCustom(false)
    setEditProductAlt('')
    setEditProductSearchVisible(true)
    setEditProductOptionType('none')
    setEditProductOptionValues('')
    setIsCustomProductOptionOpen(false)
    setCustomProductOption('')
    setIsEditOpen(false)
    if (onContinueSetup && !persistedProducts.length) onBackToSetup?.()
  }

  const requestExit = () => {
    if (!onExit) return
    if (!adminShowcaseMode || !isEditOpen) {
      onExit()
      return
    }

    setIsExitAttentionActive(false)
    if (exitAttentionTimerRef.current !== null) window.clearTimeout(exitAttentionTimerRef.current)
    window.requestAnimationFrame(() => {
      setIsExitAttentionActive(true)
      saveProductButtonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      exitAttentionTimerRef.current = window.setTimeout(() => {
        setIsExitAttentionActive(false)
        exitAttentionTimerRef.current = null
      }, 1800)
    })
  }

  const toggleProductOptionValue = (value: string) => {
    setEditProductOptionValues((current) => {
      const values = current.split(',').map((item) => item.trim()).filter(Boolean)
      const next = values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
      return next.join(', ')
    })
  }

  const addCustomProductOption = () => {
    const value = customProductOption.trim()
    if (!value) return
    setEditProductOptionValues((current) => {
      const values = current.split(',').map((item) => item.trim()).filter(Boolean)
      return values.includes(value) ? current : [...values, value].join(', ')
    })
    setCustomProductOption('')
    setIsCustomProductOptionOpen(false)
  }

  const updateEditImageUpload = (id: string, changes: Partial<EditImageUpload>) => {
    setEditImageUploads((current) => current.map((upload) => upload.id === id ? { ...upload, ...changes } : upload))
  }

  const startEditImageUpload = async (upload: EditImageUpload) => {
    if (!storeId) return
    updateEditImageUpload(upload.id, { phase: 'preparing', slow: false, error: undefined })
    const previousTimer = editImageUploadTimersRef.current.get(upload.id)
    if (previousTimer) window.clearTimeout(previousTimer)
    editImageUploadTimersRef.current.set(upload.id, window.setTimeout(() => updateEditImageUpload(upload.id, { slow: true }), 6500))
    try {
      const [uploaded] = await uploadProductImages(storeId, [upload.file], (_index, phase) => updateEditImageUpload(upload.id, { phase }))
      const uploadedUrl = uploaded.url
      const transform = editImageTransformsRef.current[upload.previewUrl] ?? DEFAULT_IMAGE_TRANSFORM
      setEditProductImages((current) => current.map((image) => image === upload.previewUrl ? uploadedUrl : image))
      setEditImageTransforms((current) => {
        const next = { ...current, [uploadedUrl]: transform }
        delete next[upload.previewUrl]
        if (upload.previousUrl) delete next[upload.previousUrl]
        return next
      })
      setEditProductImageVariants((current) => {
        const next = { ...current, [uploadedUrl]: uploaded.asset }
        delete next[upload.previewUrl]
        if (upload.previousUrl) delete next[upload.previousUrl]
        return next
      })
      uploadedDuringEditRef.current.add(uploadedUrl)
      editSessionImageUrlsRef.current.delete(upload.previewUrl)
      URL.revokeObjectURL(upload.previewUrl)
      setEditImageUploads((current) => current.filter((item) => item.id !== upload.id))
    } catch (error) {
      updateEditImageUpload(upload.id, { phase: 'error', slow: false, error: error instanceof Error ? error.message : 'Üleslaadimine ebaõnnestus' })
    } finally {
      const timer = editImageUploadTimersRef.current.get(upload.id)
      if (timer) window.clearTimeout(timer)
      editImageUploadTimersRef.current.delete(upload.id)
    }
  }

  const dismissEditImageUpload = (upload: EditImageUpload) => {
    setEditImageUploads((current) => current.filter((item) => item.id !== upload.id))
    setEditProductImages((current) => upload.mode === 'replace' && upload.previousUrl
      ? current.map((image) => image === upload.previewUrl ? upload.previousUrl! : image)
      : current.filter((image) => image !== upload.previewUrl))
    setEditImageTransforms((current) => {
      const next = { ...current }
      delete next[upload.previewUrl]
      return next
    })
    setEditProductImageVariants((current) => {
      const next = { ...current }
      delete next[upload.previewUrl]
      return next
    })
    editSessionImageUrlsRef.current.delete(upload.previewUrl)
    URL.revokeObjectURL(upload.previewUrl)
  }

  const chooseEditProductImages = (files: FileList | null) => {
    if (!activeProduct || editImageUploads.length) return
    const mode = editProductImageModeRef.current
    const available = mode === 'replace' ? 1 : Math.max(0, MAX_PRODUCT_IMAGES - editProductImages.length)
    const imageFiles = Array.from(files ?? []).filter(isImageFile).slice(0, available)
    if (!imageFiles.length) return
    if (!storeId) {
      const urls = imageFiles.map((file) => URL.createObjectURL(file))
      urls.forEach((url) => editSessionImageUrlsRef.current.add(url))
      if (mode === 'replace') {
        const index = Math.min(selectedImages[activeProduct.id] ?? 0, Math.max(0, editProductImages.length - 1))
        setEditProductImages((current) => current.map((image, imageIndex) => imageIndex === index ? urls[0] : image))
      } else setEditProductImages((current) => [...current, ...urls])
      return
    }

    const selectedIndex = Math.min(selectedImages[activeProduct.id] ?? 0, Math.max(0, editProductImages.length - 1))
    const uploads = imageFiles.map((file, index): EditImageUpload => {
      const previewUrl = URL.createObjectURL(file)
      editSessionImageUrlsRef.current.add(previewUrl)
      return {
        id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl,
        mode,
        previousUrl: mode === 'replace' ? editProductImages[selectedIndex] : undefined,
        phase: 'preparing',
        slow: false,
      }
    })
    setEditImageUploads((current) => [...current, ...uploads])
    setEditImageTransforms((current) => ({ ...current, ...Object.fromEntries(uploads.map((upload) => [upload.previewUrl, DEFAULT_IMAGE_TRANSFORM])) }))
    if (mode === 'replace') {
      setEditProductImages((current) => current.map((image, index) => index === selectedIndex ? uploads[0].previewUrl : image))
    } else {
      setEditProductImages((current) => [...current, ...uploads.map((upload) => upload.previewUrl)])
      setSelectedImages((current) => ({ ...current, [activeProduct.id]: editProductImages.length }))
    }
    uploads.forEach((upload) => { startEditImageUpload(upload) })
  }

  const reorderEditProductImages = (images: string[], selectedImage?: string) => {
    if (!activeProduct) return
    const currentImage = editProductImages[selectedImages[activeProduct.id] ?? 0]
    const nextSelection = selectedImage ?? (images[0] !== editProductImages[0] ? images[0] : currentImage)
    setEditProductImages(images)
    setSelectedImages((current) => ({ ...current, [activeProduct.id]: Math.max(0, images.indexOf(nextSelection)) }))
  }

  const removeEditProductImage = (index: number) => {
    if (!activeProduct) return
    const removed = editProductImages[index]
    if (editSessionImageUrlsRef.current.has(removed)) {
      URL.revokeObjectURL(removed)
      editSessionImageUrlsRef.current.delete(removed)
    }
    const next = editProductImages.filter((_, imageIndex) => imageIndex !== index)
    setEditProductImages(next)
    setEditImageTransforms((current) => {
      const nextTransforms = { ...current }
      delete nextTransforms[removed]
      return nextTransforms
    })
    setEditProductImageVariants((current) => {
      const nextVariants = { ...current }
      delete nextVariants[removed]
      return nextVariants
    })
    setSelectedImages((current) => ({ ...current, [activeProduct.id]: Math.max(0, Math.min(current[activeProduct.id] ?? 0, next.length - 1)) }))
  }

  const closeAddProduct = () => {
    addProductImages.forEach((image) => URL.revokeObjectURL(image))
    setIsAddOpen(false)
    setAddProductStep('source')
    setAddProductImages([])
    setAddProductName('')
    setAddProductDescription('')
    setAddProductCategoryId('')
    setAddProductPrice('')
    setAddProductSalePrice('')
    setAddProductSeoTitle('')
    setAddProductSlug('')
    setIsAddProductSlugCustom(false)
    setIsAddProductSearchVisible(true)
    setAddProductError('')
  }

  const chooseAddProductImages = async (files: FileList | null) => {
    const imageFiles = Array.from(files ?? []).filter(isImageFile).slice(0, MAX_PRODUCT_IMAGES)
    if (!imageFiles.length) return
    addProductImages.forEach((image) => URL.revokeObjectURL(image))
    const previews = imageFiles.map((file) => URL.createObjectURL(file))
    setIsAddOpen(false)
    setAddProductStep('source')
    setAddProductImages([])
    setAddProductError('')
    setImageUpload({ images: previews, progress: 8, phase: 'preparing' })
    const slowTimer = window.setTimeout(() => setImageUpload((current) => current ? { ...current, slow: true } : null), 6500)
    let images: string[]
    let imageVariants: Record<string, ProductImageAsset> = {}
    try {
      if (storeId) {
        const uploaded = await uploadProductImages(storeId, imageFiles, (index, phase, step) => setImageUpload((current) => current ? {
          ...current,
          phase,
          progress: Math.max(current.progress, getProductImageUploadProgress(imageFiles.length, index, phase, step?.completed, step?.total)),
        } : null))
        images = uploaded.map((item) => item.url)
        imageVariants = Object.fromEntries(uploaded.map((item) => [item.url, item.asset]))
      } else images = previews
      window.clearTimeout(slowTimer)
      if (storeId) previews.forEach((preview) => URL.revokeObjectURL(preview))
      setImageUpload({ images, progress: 100, phase: 'ready' })
      await new Promise((resolve) => window.setTimeout(resolve, 350))
      const id = `product-${Date.now()}`
      images.forEach((url) => committedEditImageUrlsRef.current.add(url))
      if (storeId) images.forEach((url) => uploadedDuringEditRef.current.add(url))
      setAddedProducts((current) => [{
        id,
        name: '',
        description: '',
        image: images[0],
        gallery: images,
        imageVariants,
        alt: 'Uue toote pilt',
        searchVisible: true,
      }, ...current])
      setActiveIndex(0)
      setSelectedImages((current) => ({ ...current, [id]: 0 }))
      setEditProductImages(images)
      setEditImageTransforms({})
      setEditProductImageVariants(imageVariants)
      setEditProductStock('1')
      setEditProductOneOfAKind(true)
      setEditProductCategoryId('')
      setEditProductName('')
      setEditProductPrice('')
      setEditProductSalePrice('')
      setEditProductSeoTitle('')
      setEditProductSlug('')
      setIsEditProductSlugCustom(false)
      setEditProductAlt('')
      setEditProductSearchVisible(true)
      setEditProductOptionType('none')
      setEditProductOptionValues('')
      setDraftProductId(id)
      setImageUpload(null)
      setIsEditOpen(true)
    } catch (error) {
      window.clearTimeout(slowTimer)
      previews.forEach((preview) => URL.revokeObjectURL(preview))
      setImageUpload(null)
      setIsAddOpen(true)
      setAddProductStep('source')
      setAuthToast(error instanceof Error ? error.message : 'Piltide üleslaadimine ebaõnnestus')
    }
  }

  const addCameraProductImage = (files: FileList | null) => {
    const file = files?.[0]
    if (!file || addProductImages.length >= MAX_PRODUCT_IMAGES) return
    setAddProductImages((images) => [...images, URL.createObjectURL(file)].slice(0, MAX_PRODUCT_IMAGES))
  }

  const openAddProductChooser = () => {
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      desktopGalleryInputRef.current?.click()
      return
    }
    setAddProductStep('source')
    setIsAddOpen(true)
  }

  const displayProducts = [...addedProducts, ...persistedProducts]
    .filter((product) => !deletedProductIds.includes(product.id))
    .map((product) => ({ ...product, ...(productEdits[product.id] ?? {}) }))
  const singleProductId = displayProducts.length === 1 ? displayProducts[0].id : null
  const singleProductImageCount = displayProducts.length === 1 ? (displayProducts[0].gallery?.length || 1) : 0
  // Embedded previews drive their own product/gallery tour.
  const isGalleryNavigation = singleProductImageCount > 1 && !isEditOpen && !embeddedPreview
  const galleryImageIndex = singleProductId === null ? 0 : Math.min(selectedImages[singleProductId] ?? 0, singleProductImageCount - 1)
  const navigationIndex = isGalleryNavigation ? galleryImageIndex : activeIndex
  navigationIndexRef.current = navigationIndex
  const navigationSlides = isGalleryNavigation
    ? displayProducts[0].gallery!.map((_, imageIndex) => ({ product: displayProducts[0], imageIndex }))
    : displayProducts.map((product) => ({ product, imageIndex: undefined }))
  const navigationCount = navigationSlides.length
  const renderedSlides = navigationCount
    ? typeof window === 'undefined' ? [navigationSlides[navigationIndex]] : [navigationSlides[navigationCount - 1], ...navigationSlides, navigationSlides[0]]
    : []
  const isAdminMode = isLoggedIn && !isCustomerPreview

  useEffect(() => {
    if (!initialProductSlug || !displayProducts.length) return
    const index = displayProducts.findIndex((product) =>
      getProductUrlSlug(product).toLowerCase() === initialProductSlug.toLowerCase()
      || product.id.toLowerCase() === initialProductSlug.toLowerCase(),
    )
    if (index < 0) return
    navigationIndexRef.current = isGalleryNavigation ? galleryImageIndex : index
    setActiveIndex(index)
    const frame = window.requestAnimationFrame(() => {
      const track = trackRef.current
      track?.scrollTo({ left: (navigationIndexRef.current + 1) * track.clientWidth, behavior: 'auto' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [initialProductSlug, displayProducts.length])

  useEffect(() => {
    const track = trackRef.current
    if (!track || !navigationCount) return
    let frame = 0
    let normalizeTimeout: number | undefined
    const normalizePosition = () => {
      const width = Math.max(track.clientWidth, 1)
      const physicalIndex = Math.round(track.scrollLeft / width)
      const snappedPosition = physicalIndex * width
      const loopTarget = physicalIndex === 0
        ? navigationCount * width
        : physicalIndex === navigationCount + 1
          ? width
          : null

      if (loopTarget === null) {
        if (Math.abs(track.scrollLeft - snappedPosition) > 1) {
          track.scrollTo({ left: snappedPosition, behavior: 'smooth' })
        }
        return
      }

      const previousSnap = track.style.scrollSnapType
      track.style.scrollSnapType = 'none'
      track.scrollLeft = loopTarget
      void track.offsetWidth
      requestAnimationFrame(() => {
        requestAnimationFrame(() => { track.style.scrollSnapType = previousSnap })
      })
    }
    const syncIndex = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const width = Math.max(track.clientWidth, 1)
        const position = track.scrollLeft / width
        const physicalIndex = Math.round(position)
        const logicalIndex = physicalIndex <= 0
          ? navigationCount - 1
          : physicalIndex >= navigationCount + 1
            ? 0
            : physicalIndex - 1
        if (isGalleryNavigation && singleProductId !== null) {
          setSelectedImages((current) => current[singleProductId] === logicalIndex
            ? current : { ...current, [singleProductId]: logicalIndex })
        } else setActiveIndex(logicalIndex)

        if (normalizeTimeout !== undefined) window.clearTimeout(normalizeTimeout)
        normalizeTimeout = window.setTimeout(normalizePosition, 180)
      })
    }
    const alignPosition = () => track.scrollTo({ left: (navigationIndexRef.current + 1) * track.clientWidth, behavior: 'auto' })
    track.addEventListener('scroll', syncIndex, { passive: true })
    track.addEventListener('scrollend', normalizePosition)
    window.addEventListener('resize', alignPosition)
    requestAnimationFrame(alignPosition)
    return () => {
      cancelAnimationFrame(frame)
      if (normalizeTimeout !== undefined) window.clearTimeout(normalizeTimeout)
      track.removeEventListener('scroll', syncIndex)
      track.removeEventListener('scrollend', normalizePosition)
      window.removeEventListener('resize', alignPosition)
    }
  }, [navigationCount, isGalleryNavigation, singleProductId])

  useEffect(() => {
    if (!isLoginOpen && !isEditOpen && !isAddOpen && !imageUpload && !isSearchVisible && !isDeleteOpen && !isPasswordChangeOpen && !isEmailChangeOpen && !isAccountDeleteOpen && !isShareOpen && !isSettingsOpen && !isOrdersOpen && !isStatisticsOpen && !isAboutOpen && !legalView && !isBillingCardOpen) return
    // On phones the product details editor is a regular document page. Let the
    // browser own vertical scrolling instead of combining a fixed body with a
    // nested fixed scroller (an unreliable combination in iOS Safari).
    if (isEditOpen || (isAddOpen && addProductStep === 'details')) return
    const scrollY = window.scrollY
    const previous = {
      position: document.body.style.position,
      top: document.body.style.top,
      width: document.body.style.width,
      overflow: document.body.style.overflow,
    }
    document.body.style.position = 'fixed'
    document.body.style.top = `-${scrollY}px`
    document.body.style.width = '100%'
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.position = previous.position
      document.body.style.top = previous.top
      document.body.style.width = previous.width
      document.body.style.overflow = previous.overflow
      window.scrollTo(0, scrollY)
    }
  }, [isLoginOpen, isEditOpen, isAddOpen, Boolean(imageUpload), addProductStep, isSearchVisible, isDeleteOpen, isPasswordChangeOpen, isEmailChangeOpen, isAccountDeleteOpen, isShareOpen, isSettingsOpen, isOrdersOpen, isStatisticsOpen, isAboutOpen, legalView, isBillingCardOpen])

  useEffect(() => {
    const isProductEditorOpen = isAddOpen && addProductStep === 'details'
    if (!isProductEditorOpen || !window.matchMedia('(max-width: 599px)').matches) return
    const originScroll = window.scrollY
    editorOriginScrollRef.current = originScroll
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    return () => {
      window.requestAnimationFrame(() => window.scrollTo({ top: originScroll, left: 0, behavior: 'auto' }))
    }
  }, [isAddOpen, addProductStep])

  useEffect(() => {
    if (embeddedPreview) return
    localStorage.setItem('autoSwipeEnabled', String(autoSwipeEnabled))
    localStorage.setItem('autoSwipeDelay', String(autoSwipeDelay))
    localStorage.setItem('autoSwipeSpeed', String(autoSwipeSpeed))
  }, [autoSwipeEnabled, autoSwipeDelay, autoSwipeSpeed, embeddedPreview])

  useEffect(() => {
    if (!showAddedToast) return
    const timeout = window.setTimeout(() => setShowAddedToast(false), 2400)
    return () => window.clearTimeout(timeout)
  }, [showAddedToast])

  useEffect(() => {
    if (!showDeletedToast) return
    const timeout = window.setTimeout(() => setShowDeletedToast(false), 2400)
    return () => window.clearTimeout(timeout)
  }, [showDeletedToast])

  useEffect(() => {
    if (!showCopiedToast) return
    const timeout = window.setTimeout(() => setShowCopiedToast(false), 2400)
    return () => window.clearTimeout(timeout)
  }, [showCopiedToast])

  useEffect(() => {
    if (!authToast) return
    const timeout = window.setTimeout(() => setAuthToast(null), 2400)
    return () => window.clearTimeout(timeout)
  }, [authToast])

  useEffect(() => {
    let frame = 0
    const syncProductVisualActivity = () => {
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(() => setIsProductVisualActive(window.scrollY <= 24))
    }
    window.addEventListener('scroll', syncProductVisualActivity, { passive: true })
    syncProductVisualActivity()
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', syncProductVisualActivity)
    }
  }, [])

  useEffect(() => {
    if (!autoSwipeEnabled || isEditOpen || productRouteSlug || (displayProducts.length < 2 && singleProductImageCount < 2)) {
      setIsScreensaverActive(false)
      return
    }
    let idleTimeout: number | undefined
    let autoplayInterval: number | undefined

    const stopScreensaver = () => {
      if (idleTimeout !== undefined) window.clearTimeout(idleTimeout)
      if (autoplayInterval !== undefined) window.clearInterval(autoplayInterval)
      idleTimeout = undefined
      autoplayInterval = undefined
      setIsScreensaverActive(false)
    }

    const showNextSlide = () => {
      const track = trackRef.current
      if (!track || !navigationCount) return
      const physicalIndex = Math.round(track.scrollLeft / Math.max(track.clientWidth, 1))
      if (physicalIndex >= navigationCount + 1) {
        const previousSnap = track.style.scrollSnapType
        track.style.scrollSnapType = 'none'
        track.scrollTo({ left: track.clientWidth, behavior: 'auto' })
        void track.offsetWidth
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            track.style.scrollSnapType = previousSnap
            track.scrollTo({
              left: 2 * track.clientWidth,
              behavior: 'smooth',
            })
          })
        })
        return
      }
      track.scrollTo({
        left: (physicalIndex + 1) * track.clientWidth,
        behavior: 'smooth',
      })
    }

    const startScreensaver = () => {
      if (document.hidden || isCartOpen || !isProductVisualActive) return
      setIsScreensaverActive(true)
      showNextSlide()
      autoplayInterval = window.setInterval(showNextSlide, autoSwipeSpeed * 1000)
    }

    const scheduleScreensaver = () => {
      stopScreensaver()
      if (!document.hidden && !isCartOpen && isProductVisualActive) {
        idleTimeout = window.setTimeout(startScreensaver, autoSwipeDelay * 1000)
      }
    }

    const handleVisibility = () => scheduleScreensaver()
    const activityEvents: Array<keyof WindowEventMap> = ['pointerdown', 'touchstart', 'mousemove', 'wheel', 'keydown']
    activityEvents.forEach((eventName) => window.addEventListener(eventName, scheduleScreensaver, { passive: true }))
    document.addEventListener('visibilitychange', handleVisibility)
    scheduleScreensaver()

    return () => {
      stopScreensaver()
      activityEvents.forEach((eventName) => window.removeEventListener(eventName, scheduleScreensaver))
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [isCartOpen, isEditOpen, isProductVisualActive, displayProducts.length, navigationCount, singleProductImageCount, autoSwipeEnabled, autoSwipeDelay, autoSwipeSpeed, productRouteSlug])

  const selectProductImage = (productId: string, imageIndex: number) => {
    if (isGalleryNavigation) {
      const track = trackRef.current
      track?.scrollTo({ left: (imageIndex + 1) * track.clientWidth, behavior: 'smooth' })
    } else setSelectedImages((current) => ({ ...current, [productId]: imageIndex }))
  }

  const goToProduct = (index: number) => {
    if (!displayProducts.length) return
    const track = trackRef.current
    // Adjacent clone slides keep the last/first transition moving one step.
    track?.scrollTo({ left: ((isGalleryNavigation ? galleryImageIndex : index) + 1) * track.clientWidth, behavior: 'smooth' })
    const product = displayProducts[(index + displayProducts.length) % displayProducts.length]
    if (embeddedPreview || !isSeoStorefront || !storeSlug || !product) return
    const nextSlug = getProductUrlSlug(product)
    const nextPath = isDedicatedStorefrontHostname(window.location.hostname)
      ? `/toode/${encodeURIComponent(nextSlug)}/`
      : getStorefrontPath(storeSlug, product)
    window.history.pushState({}, '', `${nextPath}${window.location.search}`)
    setProductRouteSlug(nextSlug)
  }

  const getSelectionsForProduct = (product: Product) => ({
    ...getDefaultProductOptions(product),
    ...(selectedProductOptions[product.id] ?? {}),
  })

  const addToCart = (product: Product) => {
    const stockLimit = getProductStockLimit(product)
    if (stockLimit <= 0) return
    const quantityInCart = cart.filter(item => item.id === product.id).reduce((sum, item) => sum + item.quantity, 0)
    if (quantityInCart >= stockLimit) return
    if (storeSlug === 'kruk-kruk') trackWoodpecker({ event_name: 'add_to_cart', product_id: product.id, placement: 'store' })
    const selections = getSelectionsForProduct(product)
    const cartKey = createCartKey(product.id, selections)
    setCart((items) => {
      const productQuantity = items.filter((item) => item.id === product.id).reduce((sum, item) => sum + item.quantity, 0)
      if (productQuantity >= stockLimit) return items
      const existing = items.find((item) => item.cartKey === cartKey)
      return existing
        ? items.map((item) => item.cartKey === cartKey ? { ...item, quantity: item.quantity + 1 } : item)
        : [...items, createCartItem(product, 1, selections)]
    })
    setAddedProductId(product.id)
    setCartStep('cart')
    setIsCartOpen(true)
    window.setTimeout(() => setAddedProductId((id) => id === product.id ? null : id), 1600)
  }

  const openOwnerLogin = () => {
    if (storeId && isSupabaseConfigured && !merchantMode) {
      window.location.assign(getMerchantLoginUrl(window.location))
      return
    }
    // A stale modal must never sit above the login dialog and capture taps.
    setIsCartOpen(false)
    setIsAboutOpen(false)
    setIsSettingsOpen(false)
    setIsOrdersOpen(false)
    setIsAddOpen(false)
    setIsEditOpen(false)
    setIsDeleteOpen(false)
    setIsPasswordChangeOpen(false)
    setIsEmailChangeOpen(false)
    setIsAccountDeleteOpen(false)
    setIsShareOpen(false)
    setIsSearchOpen(false)
    setIsBillingCardOpen(false)
    setLoginRecoveryMessage('')
    setIsLoginOpen(true)
  }

  const reportInitialVisualReady = useCallback(() => {
    if (!onInitialVisualReady || initialVisualReadyReportedRef.current) return
    initialVisualReadyReportedRef.current = true
    window.requestAnimationFrame(() => window.requestAnimationFrame(onInitialVisualReady))
  }, [onInitialVisualReady])

  const activeProduct = displayProducts[activeIndex]
  useStoreAnalyticsTracking(storeId, Boolean(isSeoStorefront && !isLoggedIn && !merchantMode && !embeddedPreview && !adminShowcaseMode && !isShowcasePreview), activeProduct?.id)
  const campaignTrackingEnabled = storeSlug === 'kruk-kruk' && isSeoStorefront && !isLoggedIn && !merchantMode && !embeddedPreview && !adminShowcaseMode && !isShowcasePreview
  useWoodpeckerTracking('store', campaignTrackingEnabled)
  useEffect(() => {
    if (!campaignTrackingEnabled || !activeProduct?.id) return
    const timer = setTimeout(() => { if (!document.hidden) trackWoodpecker({ event_name: 'product_view', product_id: activeProduct.id }) }, 900)
    return () => clearTimeout(timer)
  }, [campaignTrackingEnabled, activeProduct?.id])
  useProductTitleFit(editProductNameRef, activeProduct?.name, isEditOpen)
  const activeProductHasSale = activeProduct !== undefined && activeProduct.salePrice !== undefined && activeProduct.price !== undefined && activeProduct.salePrice < activeProduct.price
  const activeProductDiscount = activeProductHasSale ? Math.round((1 - activeProduct.salePrice! / activeProduct.price!) * 100) : 0
  const activeProductSelections = activeProduct ? getSelectionsForProduct(activeProduct) : {}
  const activeProductCartKey = activeProduct ? createCartKey(activeProduct.id, activeProductSelections) : ''
  const activeProductCartItem = cart.find((item) => item.cartKey === activeProductCartKey)
  const isActiveProductInCart = Boolean(activeProductCartItem)
  const activeProductStockLimit = activeProduct ? getProductStockLimit(activeProduct) : 0
  const activeProductCartQuantity = activeProduct ? cart.filter((item) => item.id === activeProduct.id).reduce((sum, item) => sum + item.quantity, 0) : 0
  const isActiveProductSoldOut = activeProductStockLimit <= 0
  const isActiveProductAtCartLimit = activeProductCartQuantity >= activeProductStockLimit
  const hasActiveProductStock = Boolean(activeProduct?.oneOfAKind || activeProduct?.stock !== undefined)
  const dispatchTimeText = formatDispatchTime(deliverySettings.dispatchTime)

  useEffect(() => {
    if (!activeProduct) reportInitialVisualReady()
  }, [activeProduct, reportInitialVisualReady])

  useEffect(() => {
    if (embeddedPreview || !isSeoStorefront || !storeSlug) return
    const routedProduct = productRouteSlug
      ? displayProducts.find((product) =>
        getProductUrlSlug(product).toLowerCase() === productRouteSlug.toLowerCase()
        || product.id.toLowerCase() === productRouteSlug.toLowerCase())
      : null
    const seoProduct = routedProduct ?? null
    const description = seoProduct
      ? (seoProduct.description || `${seoProduct.name} e-poes ${editableStoreName}.`).trim().slice(0, 160)
      : (storeDescription || `${editableStoreName} e-pood Poeruumis.`).trim().slice(0, 160)
    const canonicalHostname = isDedicatedStorefrontHostname(window.location.hostname)
      ? window.location.hostname
      : `${storeSlug}.${STOREFRONT_ROOT_DOMAIN}`
    const canonicalUrl = getStorefrontCanonicalUrl(storeSlug, seoProduct ?? undefined, canonicalHostname)
    applySeoMetadata({
      title: seoProduct ? (seoProduct.seoTitle || `${seoProduct.name} – ${editableStoreName}`) : (storeSeoTitle || `${editableStoreName} – e-pood`),
      description: seoProduct ? description : (storeSeoDescription || description),
      canonicalUrl,
      imageUrl: seoProduct?.image || storeLogo || undefined,
      type: seoProduct ? 'product' : 'website',
      noIndex: isLocalSeoPreview() || seoProduct?.searchVisible === false,
      searchConsoleVerification: searchConsoleVerification || undefined,
      structuredData: storefrontStructuredData({
        storeName: editableStoreName,
        storeUrl: `https://${canonicalHostname}/`,
        product: seoProduct,
        settings: { ...initialSettings, editableStoreName, storeDescription, seoDescription: storeSeoDescription,
          storeLogo, productBrand, contactEmail, contactPhone, businessName, sellerType,
          deliverySettings: initialSettings.deliverySettings ? deliverySettings : undefined,
          returnsText: initialSettings.returnsText != null ? returnsText : undefined },
      }),
    })
  }, [
    embeddedPreview, isSeoStorefront, storeSlug, productRouteSlug, displayProducts, editableStoreName,
    storeDescription, storeLogo, storeSeoTitle, storeSeoDescription, productBrand, searchConsoleVerification,
    initialSettings, contactEmail, contactPhone, businessName, sellerType, deliverySettings, returnsText,
  ])
  const editOptionValues = editProductOptionValues.split(',').map((value) => value.trim()).filter(Boolean)
  const editOptionPresets = editProductOptionType === 'Suurus' ? ['XS', 'S', 'M', 'L', 'XL'] : ['Must', 'Valge', 'Sinine', 'Roheline', 'Punane']
  const editCustomOptionValues = editOptionValues.filter((value) => !editOptionPresets.includes(value))
  const editColorSwatches: Record<string, string> = { Must: '#242424', Valge: '#f5f2e9', Sinine: '#6caef0', Roheline: '#70bd8d', Punane: '#ed766f' }
  const getSelectedImageIndex = (product: Product) => embeddedPreview && previewImageSelection?.productId === product.id
    ? previewImageSelection.index : selectedImages[product.id] ?? 0
  const getDisplayedProductImage = (product: Product, imageIndex?: number) => {
    if (isEditOpen && activeProduct?.id === product.id) {
      return editProductImages[Math.min(selectedImages[product.id] ?? 0, Math.max(0, editProductImages.length - 1))] ?? EMPTY_PRODUCT_IMAGE
    }
    const images = product.gallery?.length ? product.gallery : [product.image]
    return images[Math.min(imageIndex ?? getSelectedImageIndex(product), images.length - 1)]
  }

  const getDisplayedProductImageProps = (product: Product, preferred: 'thumb' | 'medium' | 'large' = 'large', imageIndex?: number) => {
    const image = getDisplayedProductImage(product, imageIndex)
    const sourceProduct = isEditOpen && activeProduct?.id === product.id
      ? { ...product, imageVariants: editProductImageVariants }
      : product
    return getResponsiveImageProps(sourceProduct, image, preferred)
  }

  const handleInitialProductImageSettled = () => {
    setMayLoadNonCriticalImages(true)
    reportInitialVisualReady()
  }

  const getDisplayedImageTransform = (product: Product, imageIndex?: number) => {
    const image = getDisplayedProductImage(product, imageIndex)
    return isEditOpen && activeProduct?.id === product.id
      ? editImageTransforms[image] ?? DEFAULT_IMAGE_TRANSFORM
      : product.imageTransforms?.[image] ?? DEFAULT_IMAGE_TRANSFORM
  }

  const activeEditImage = activeProduct && isEditOpen && editProductImages.length ? getDisplayedProductImage(activeProduct) : null
  const activeEditImageTransform = activeEditImage ? editImageTransforms[activeEditImage] ?? DEFAULT_IMAGE_TRANSFORM : DEFAULT_IMAGE_TRANSFORM
  const setActiveEditImageTransform = (transform: ProductImageTransform) => {
    if (!activeEditImage) return
    const normalized = {
      scale: clampImageScale(transform.scale),
      x: clampImageOffset(transform.x, clampImageScale(transform.scale)),
      y: clampImageOffset(transform.y, clampImageScale(transform.scale)),
    }
    setEditImageTransforms((current) => ({ ...current, [activeEditImage]: normalized }))
  }

  const getGestureGeometry = () => {
    const points = [...imageGesturePointersRef.current.values()]
    if (!points.length) return null
    const centroid = {
      x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
      y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
    }
    const distance = points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0
    return { centroid, distance }
  }

  const beginImageGesture = () => {
    const geometry = getGestureGeometry()
    if (!geometry || !activeEditImage) { imageGestureStartRef.current = null; return }
    imageGestureStartRef.current = {
      ...geometry,
      transform: editImageTransformsRef.current[activeEditImage] ?? DEFAULT_IMAGE_TRANSFORM,
    }
  }

  const handleImagePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch') event.preventDefault()
    const now = Date.now()
    if (event.pointerType === 'touch' && imageGesturePointersRef.current.size === 0 && now - imageGestureLastTapRef.current < 280) {
      imageGestureLastTapRef.current = 0
      setActiveEditImageTransform(activeEditImageTransform.scale > 1.05 ? DEFAULT_IMAGE_TRANSFORM : { x: 0, y: 0, scale: 2 })
      return
    }
    imageGestureLastTapRef.current = now
    if (event.pointerType !== 'touch') event.currentTarget.setPointerCapture(event.pointerId)
    imageGesturePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    beginImageGesture()
  }

  const handleImagePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!imageGesturePointersRef.current.has(event.pointerId) || !imageGestureStartRef.current) return
    if (event.pointerType === 'touch' && imageGesturePointersRef.current.size < 2) return
    event.preventDefault()
    imageGesturePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const geometry = getGestureGeometry()
    if (!geometry) return
    const start = imageGestureStartRef.current
    const rect = event.currentTarget.getBoundingClientRect()
    const scale = clampImageScale(start.distance > 0 && geometry.distance > 0 ? start.transform.scale * geometry.distance / start.distance : start.transform.scale)
    setActiveEditImageTransform({
      scale,
      x: start.transform.x + (geometry.centroid.x - start.centroid.x) / Math.max(rect.width, 1) * 100,
      y: start.transform.y + (geometry.centroid.y - start.centroid.y) / Math.max(rect.height, 1) * 100,
    })
  }

  const endImagePointer = (event: React.PointerEvent<HTMLDivElement>) => {
    imageGesturePointersRef.current.delete(event.pointerId)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    beginImageGesture()
  }

  const handleImageWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault()
    setActiveEditImageTransform({ ...activeEditImageTransform, scale: activeEditImageTransform.scale + (event.deltaY < 0 ? .12 : -.12) })
  }

  const saveEditedProduct = async () => {
    if (!activeProduct || productSaveLockRef.current) return
    if (isDescriptionGenerating) { setAuthToast('Oota, kuni kirjeldus on valmis.'); return }
    if (editImageUploads.length) {
      setAuthToast(editImageUploads.some((upload) => upload.phase === 'error') ? 'Paranda ebaõnnestunud pildi üleslaadimine' : 'Oota, kuni pildid on üles laaditud')
      return
    }
    const name = editProductNameRef.current?.textContent?.trim() ?? ''
    const description = editProductDescriptionRef.current?.innerText.trim() ?? ''
    const parsePrice = (value: string) => {
      const normalized = value.replace(/\s/g, '').replace(',', '.')
      return normalized ? Number(normalized) : Number.NaN
    }
    const price = parsePrice(editProductPrice)
    const salePriceText = editProductSalePrice.trim()
    const salePrice = salePriceText ? parsePrice(salePriceText) : undefined
    if (!name) {
      setAuthToast('Lisa toote nimi')
      editProductNameRef.current?.focus()
      return
    }
    if (!Number.isFinite(price) || price < 0) {
      setAuthToast('Lisa korrektne tavahind. Allahindluse eemaldamiseks jäta soodushind tühjaks.')
      editProductPriceRef.current?.focus()
      return
    }
    if (salePrice !== undefined && (!Number.isFinite(salePrice) || salePrice < 0 || salePrice >= price)) {
      setAuthToast('Soodushind peab olema vähemalt 0 ja tavahinnast väiksem. Allahindluse eemaldamiseks jäta see tühjaks.')
      editProductSalePriceRef.current?.focus()
      return
    }
    if (!editProductImages.length) {
      setAuthToast('Lisa vähemalt üks tootepilt')
      return
    }
    const stock = editProductStock.trim() === '' ? undefined : Number(editProductStock)
    if (stock !== undefined && (!Number.isInteger(stock) || stock < 0)) {
      setAuthToast('Laoseis peab olema positiivne täisarv või 0')
      return
    }
    const optionValues = editProductOptionValues.split(',').map((value) => value.trim()).filter(Boolean)
    const changes: Partial<Product> = {
      name,
      categoryId: editProductCategoryId || undefined,
      description,
      price,
      salePrice,
      image: editProductImages[0] ?? activeProduct.image,
      gallery: editProductImages.length ? editProductImages : (activeProduct.gallery ?? [activeProduct.image]),
      imageTransforms: Object.fromEntries(editProductImages.flatMap((image) => editImageTransforms[image] ? [[image, editImageTransforms[image]]] : [])),
      imageVariants: Object.fromEntries(editProductImages.flatMap((image) => editProductImageVariants[image] ? [[image, editProductImageVariants[image]]] : [])),
      slug: createUrlSlug(editProductSlug) || createUrlSlug(name) || activeProduct.slug || activeProduct.id,
      seoTitle: editProductSeoTitle.trim() || undefined,
      alt: editProductAlt.trim() || name,
      searchVisible: editProductSearchVisible,
      stock: editProductOneOfAKind ? 1 : stock,
      oneOfAKind: editProductOneOfAKind,
      options: editProductOptionType !== 'none' && optionValues.length ? [{ name: editProductOptionType, values: optionValues }] : [],
    }
    const saved = { ...activeProduct, ...changes }
    productSaveLockRef.current = true
    setIsSavingProduct(true)
    try {
      const persisted = storeId ? await saveProduct(storeId, saved) : saved
      if (storeId) {
        setPersistedProducts((current) => {
          const exists = current.some((product) => product.id === persisted.id)
          return exists ? current.map((product) => product.id === persisted.id ? persisted : product) : [persisted, ...current]
        })
        setAddedProducts((current) => current.filter((product) => product.id !== activeProduct.id && product.id !== persisted.id))
        setProductEdits((current) => {
          const next = { ...current }
          delete next[activeProduct.id]
          delete next[persisted.id]
          return next
        })
        // A committed image can be part of an immutable order snapshot. Keep
        // replaced files; account-level retention cleanup removes the prefix later.
        const abandonedUploads = [...uploadedDuringEditRef.current].filter((image) => !editProductImages.includes(image))
        if (abandonedUploads.length) void removeStoredProductImages(editProductImageVariants, abandonedUploads).catch(() => undefined)
        uploadedDuringEditRef.current.clear()
      } else {
        setProductEdits((current) => ({ ...current, [activeProduct.id]: changes }))
      }
      editSessionImageUrlsRef.current.forEach((url) => committedEditImageUrlsRef.current.add(url))
      editSessionImageUrlsRef.current.clear()
      if (draftProductId === activeProduct.id) {
        setDraftProductId(null)
        if (!onContinueSetup) setShowAddedToast(true)
      }
      if (onContinueSetup) {
        try { await onContinueSetup() }
        catch (error) { setAuthToast(error instanceof Error ? error.message : 'Seadistamise jätkamine ebaõnnestus'); return }
      }
      setEditProductImages([])
      setEditProductImageVariants({})
      setEditProductStock('')
      setEditProductOneOfAKind(false)
      setEditProductCategoryId('')
      setEditProductName('')
      setEditProductSeoTitle('')
      setEditProductSlug('')
      setIsEditProductSlugCustom(false)
      setEditProductAlt('')
      setEditProductSearchVisible(true)
      setEditProductOptionType('none')
      setEditProductOptionValues('')
      setIsEditOpen(false)
      setAuthToast(null)
    } catch (error) {
      setAuthToast(error instanceof Error ? error.message : 'Toote salvestamine ebaõnnestus')
    } finally {
      productSaveLockRef.current = false
      setIsSavingProduct(false)
    }
  }

  useEffect(() => {
    // Existing products enter edit mode without forcing iOS to open the
    // keyboard and resize the page. A new draft still starts in the name field.
    if (onContinueSetup || !isEditOpen || !activeProduct || draftProductId !== activeProduct.id) return
    const frame = window.requestAnimationFrame(() => {
      const nameField = editProductNameRef.current
      if (!nameField) return
      nameField.focus()
      if (!nameField.textContent?.trim()) return
      const range = document.createRange()
      range.selectNodeContents(nameField)
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [isEditOpen, activeProduct?.id, draftProductId, onContinueSetup])

  const buyNow = () => {
    if (!activeProduct || isActiveProductSoldOut) return
    addToCart(activeProduct)
    setCartStep('checkout')
    setIsCartOpen(true)
  }

  const showStoreAsCustomer = () => {
    setIsLoggedIn(false)
    setIsCustomerPreview(false)
    setIsLoginOpen(false)
    setIsCartOpen(false)
    setIsAboutOpen(false)
    setIsSettingsOpen(false)
    setIsOrdersOpen(false)
    setIsAddOpen(false)
    setIsEditOpen(false)
    setIsDeleteOpen(false)
    setIsPasswordChangeOpen(false)
    setIsEmailChangeOpen(false)
    setIsAccountDeleteOpen(false)
    setIsShareOpen(false)
    setIsSearchOpen(false)
    setIsBillingCardOpen(false)
  }

  const leaveAfterLogout = () => {
    if (merchantMode && onExit) {
      onExit()
      return
    }
    showStoreAsCustomer()
  }

  const logOut = async () => {
    if (isSupabaseConfigured) await requireSupabase().auth.signOut({ scope: 'local' })
    leaveAfterLogout()
  }

  const requestLoginPasswordReset = async () => {
    setLoginRecoveryMessage('')
    if (!loginEmail.trim()) { setAuthToast('Sisesta esmalt e-posti aadress'); return }
    if (isCaptchaConfigured && !loginCaptchaToken) {
      setAuthToast(getCaptchaRequiredMessage())
      return
    }
    try {
      if (!isSupabaseConfigured) throw new Error('Supabase ei ole seadistatud.')
      const { error } = await requireSupabase().auth.resetPasswordForEmail(loginEmail.trim(), {
        redirectTo: getPasswordResetRedirectUrl(window.location),
        captchaToken: loginCaptchaToken || undefined,
      })
      if (error) throw error
      setLoginRecoveryMessage('Taastamislink on saadetud sinu e-postile.')
    } catch (error) {
      setAuthToast(error instanceof Error ? error.message : 'Taastamislingi saatmine ebaõnnestus')
    } finally {
      setLoginCaptchaToken('')
      setLoginCaptchaResetKey((value) => value + 1)
    }
  }

  const logOutOtherSessions = async () => {
    if (!isSupabaseConfigured || isSessionActionBusy) return
    setIsSessionActionBusy(true)
    const { error } = await requireSupabase().auth.signOut({ scope: 'others' })
    setIsSessionActionBusy(false)
    setAuthToast(error ? error.message : 'Teised seadmed on välja logitud')
  }

  const logOutEverywhere = async () => {
    if (!isSupabaseConfigured || isSessionActionBusy) return
    setIsSessionActionBusy(true)
    await requireSupabase().auth.signOut({ scope: 'global' })
    setIsSessionActionBusy(false)
    leaveAfterLogout()
  }

  const openAccountDeletion = () => {
    setAccountDeleteConfirmation('')
    setAccountDeleteError('')
    setIsAccountDeleteOpen(true)
  }

  const openPasswordChange = () => {
    setCurrentPassword('')
    setNewPassword('')
    setNewPasswordConfirmation('')
    setPasswordChangeError('')
    setAccountCaptchaToken('')
    setIsPasswordChangeOpen(true)
  }

  const openEmailChange = () => {
    setNewAccountEmail('')
    setEmailChangePassword('')
    setEmailChangeError('')
    setAccountCaptchaToken('')
    setIsEmailChangeOpen(true)
  }

  const changeEmail = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isChangingEmail) return
    const nextEmail = newAccountEmail.trim().toLowerCase()
    if (!nextEmail || nextEmail === accountEmail.toLowerCase()) { setEmailChangeError('Sisesta praegusest erinev e-posti aadress.'); return }
    setIsChangingEmail(true)
    setEmailChangeError('')
    try {
      if (!isSupabaseConfigured) throw new Error('Supabase ei ole seadistatud.')
      if (isCaptchaConfigured && !accountCaptchaToken) throw new Error(getCaptchaRequiredMessage())
      const supabase = requireSupabase()
      const { error: verificationError } = await supabase.auth.signInWithPassword({
        email: accountEmail,
        password: emailChangePassword,
        options: { captchaToken: accountCaptchaToken || undefined },
      })
      if (verificationError) throw new Error('Praegune parool ei ole õige.')
      const emailStatus = await getAccountEmailStatus(nextEmail)
      if (emailStatus.candidate_is_disposable) throw new Error('Poe konto jaoks kasuta püsivat e-posti aadressi.')
      const { error: updateError } = await supabase.auth.updateUser({ email: nextEmail }, { emailRedirectTo: window.location.origin })
      if (updateError) throw updateError
      setIsEmailChangeOpen(false)
      setAuthToast('Kinnituskiri on saadetud uuele e-postile')
    } catch (error) {
      setEmailChangeError(error instanceof Error ? error.message : 'E-posti muutmine ebaõnnestus.')
    } finally {
      setIsChangingEmail(false)
      setAccountCaptchaToken('')
      setAccountCaptchaResetKey((value) => value + 1)
    }
  }

  const changePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isChangingPassword) return
    const passwordError = getPasswordPolicyError(newPassword)
    if (passwordError) { setPasswordChangeError(passwordError); return }
    if (newPassword !== newPasswordConfirmation) { setPasswordChangeError('Uued paroolid ei ühti.'); return }
    if (currentPassword === newPassword) { setPasswordChangeError('Uus parool peab erinema praegusest paroolist.'); return }
    setIsChangingPassword(true)
    setPasswordChangeError('')
    try {
      if (!isSupabaseConfigured) throw new Error('Supabase ei ole seadistatud.')
      if (isCaptchaConfigured && !accountCaptchaToken) throw new Error(getCaptchaRequiredMessage())
      const supabase = requireSupabase()
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError || !user?.email) throw new Error('Sessioon on aegunud. Logi uuesti sisse.')
      const { error: verificationError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
        options: { captchaToken: accountCaptchaToken || undefined },
      })
      if (verificationError) throw new Error('Praegune parool ei ole õige.')
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
      if (updateError) throw updateError
      setIsPasswordChangeOpen(false)
      setCurrentPassword('')
      setNewPassword('')
      setNewPasswordConfirmation('')
      setAuthToast('Parool on muudetud')
    } catch (error) {
      setPasswordChangeError(error instanceof Error ? error.message : 'Parooli muutmine ebaõnnestus.')
    } finally {
      setIsChangingPassword(false)
      setAccountCaptchaToken('')
      setAccountCaptchaResetKey((value) => value + 1)
    }
  }

  const deleteAccount = async () => {
    if (accountDeleteConfirmation !== 'KUSTUTA' || isDeletingAccount) return
    setIsDeletingAccount(true)
    setAccountDeleteError('')
    try {
      if (!isSupabaseConfigured) throw new Error('Supabase ei ole seadistatud.')
      const { error } = await requireSupabase().functions.invoke('delete-account', {
        body: { confirmation: accountDeleteConfirmation },
      })
      if (error) throw error
      await requireSupabase().auth.signOut({ scope: 'local' })
      setIsAccountDeleteOpen(false)
      setIsSettingsOpen(false)
      setIsLoggedIn(false)
      onAccountDeleted?.()
    } catch (error) {
      setAccountDeleteError(error instanceof Error ? error.message : 'Konto kustutamine ebaõnnestus.')
    } finally {
      setIsDeletingAccount(false)
    }
  }

  const shareActiveProduct = async () => {
    if (!activeProduct) return
    const url = new URL(storeSlug
      ? getStorefrontCanonicalUrl(
        storeSlug,
        activeProduct,
        isDedicatedStorefrontHostname(window.location.hostname)
          ? window.location.hostname
          : customDomainStatus === 'active' && customDomain
            ? customDomain
            : `${storeSlug}.${STOREFRONT_ROOT_DOMAIN}`,
      )
      : window.location.href)
    const shareData = { title: activeProduct.name, url: url.toString() }
    if (navigator.share) {
      try { await navigator.share(shareData); return } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    setShareUrl(url.toString())
    setIsShareOpen(true)
  }

  const copyShareUrl = async () => {
    await copyTextToClipboard(shareUrl)
    setIsShareOpen(false)
    setShowCopiedToast(true)
  }

  const storePublicUrl = customDomainStatus === 'active' && customDomain
    ? customDomain
    : `${storeSlug || createUrlSlug(editableStoreName) || 'minu-pood'}.poeruum.ee`
  const copyStoreUrl = async () => {
    const url = `https://${storePublicUrl}`
    await copyTextToClipboard(url)
    setShowCopiedToast(true)
  }

  const normalizeCustomDomain = (value: string) => value.trim().toLocaleLowerCase('et')
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/\.$/, '')

  const applyCustomDomainRecord = (domain: CustomDomainRecord | null) => {
    setCustomDomainRecord(domain)
    setCustomDomain(domain?.hostname ?? '')
    setCustomDomainStatus(domain?.status ?? 'idle')
    setCustomDomainError(domain?.error ?? '')
  }

  const startCustomDomainConnection = async () => {
    if (!storeId || isCustomDomainBusy) return
    const domain = normalizeCustomDomain(customDomain)
    if (!/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
      setCustomDomainError('Sisesta kehtiv domeen, näiteks www.sinupood.ee.')
      return
    }
    if (domain.endsWith('.poeruum.ee')) {
      setCustomDomainError('Poeruumi aadress on sul juba olemas. Siia lisa enda domeen.')
      return
    }
    setIsCustomDomainBusy(true)
    setCustomDomainError('')
    try {
      applyCustomDomainRecord(await manageCustomDomain('create', storeId, domain))
    } catch (error) {
      setCustomDomainError(error instanceof Error ? error.message : 'Domeeni lisamine ebaõnnestus.')
    } finally {
      setIsCustomDomainBusy(false)
    }
  }

  const refreshCustomDomain = async (verify = false, silent = false) => {
    if (!storeId || isCustomDomainBusy) return
    if (!silent) setIsCustomDomainBusy(true)
    setCustomDomainError('')
    try {
      if (verify) setCustomDomainStatus('verifying')
      applyCustomDomainRecord(await manageCustomDomain(verify ? 'verify' : 'status', storeId))
    } catch (error) {
      if (!silent) setCustomDomainError(error instanceof Error ? error.message : 'Domeeni kontrollimine ebaõnnestus.')
    } finally {
      if (!silent) setIsCustomDomainBusy(false)
    }
  }

  const removeCustomDomain = async () => {
    if (!storeId || isCustomDomainBusy) return
    setIsCustomDomainBusy(true)
    setCustomDomainError('')
    try {
      applyCustomDomainRecord(await manageCustomDomain('delete', storeId))
    } catch (error) {
      setCustomDomainError(error instanceof Error ? error.message : 'Domeeni eemaldamine ebaõnnestus.')
    } finally {
      setIsCustomDomainBusy(false)
    }
  }

  const copyDomainRecord = async (value: string) => {
    await copyTextToClipboard(value)
    setShowCopiedToast(true)
  }

  const endShareDrag = (clientY: number) => {
    const distance = shareDragStartRef.current === null ? 0 : Math.max(0, clientY - shareDragStartRef.current)
    if (distance > 80) setIsShareOpen(false)
    setShareDragY(0)
    setIsShareDragging(false)
    shareDragStartRef.current = null
  }

  const deleteActiveProduct = async () => {
    if (!activeProduct) return
    try {
      if (storeId) {
        // Product rows may be deleted, but paid orders still need their image snapshot.
        await removeProduct(activeProduct.id)
      }
    }
    catch (error) { setAuthToast(error instanceof Error ? error.message : 'Toote kustutamine ebaõnnestus'); return }
    setPersistedProducts((current) => current.filter((product) => product.id !== activeProduct.id))
    setAddedProducts((current) => current.filter((product) => product.id !== activeProduct.id))
    setDeletedProductIds((ids) => [...ids, activeProduct.id])
    setCart((items) => items.filter((item) => item.id !== activeProduct.id))
    setActiveIndex(0)
    setIsDeleteOpen(false)
    setShowDeletedToast(true)
  }

  const changeOrderStatus = async (orderNumber: string, status: StoreOrder['status']) => {
    try {
      if (storeId && status === 'refunded' && activePaymentProvider === 'stripe') {
        const result = await refundStripeOrder(storeId, orderNumber)
        if (!result.refunded) {
          setOrders((current) => current.map((item) => item.id === orderNumber ? { ...item, refundStatus: 'pending' } : item))
          setAuthToast('Tagastus on algatatud. Tellimuse olek uueneb pärast Stripe’i kinnitust.')
          return
        }
      }
      else if (storeId) await updateOrderStatus(storeId, orderNumber, status)
      setOrders((current) => current.map((item) => item.id === orderNumber ? { ...item, status } : item))
    } catch (error) { setAuthToast(error instanceof Error ? error.message : 'Tellimuse uuendamine ebaõnnestus') }
  }

  const searchableCategories = productCategories
    .map((category) => ({
      ...category,
      productCount: displayProducts.filter((product) => product.categoryId === category.id).length,
    }))
    .filter((category) => category.productCount > 0)
  const normalizedSearchQuery = normalizeSearch(displayedSearchQuery.trim())
  const searchResults = displayProducts.filter((product) =>
    (!searchCategoryId || product.categoryId === searchCategoryId)
    && normalizeSearch(`${product.name} ${product.description ?? ''}`).includes(normalizedSearchQuery),
  )
  const storeInitial = editableStoreName.trim().charAt(0).toLocaleUpperCase('et') || 'P'
  const displayedContactEmail = isDemoExperience ? DEMO_SELLER.contactEmail : contactEmail
  const sellerDetailsComplete = embeddedPreview && previewSellerDetailsComplete !== undefined
    ? previewSellerDetailsComplete : isDemoExperience || hasSellerDetails(JSON.parse(settingsSnapshot))
  const changeStorePublication = async (published: boolean) => {
    if (!storeId || isPublicationBusy) return
    if (published && !sellerDetailsComplete) {
      setAuthToast('Enne poe avaldamist lisa täielikud müüja andmed')
      setSettingsSection('business')
      setIsSettingsHome(false)
      return
    }

    setIsPublicationBusy(true)
    try {
      const savedStore = await setStorePublication(storeId, published)
      setIsStoreVisible(savedStore.is_published)
      onStoreChange?.(savedStore)
      setAuthToast(savedStore.is_published ? 'Pood on avalik' : 'Pood on peidetud')
    } catch (error) {
      setAuthToast(error instanceof Error ? error.message : published ? 'Poe avaldamine ebaõnnestus' : 'Poe peitmine ebaõnnestus')
    } finally {
      setIsPublicationBusy(false)
    }
  }
  const newOrderCount = orders.filter((order) => order.status === 'new').length
  const now = new Date()
  const currentMonthOrders = orders.filter((order) => {
    return estonianBillingMonth(order.createdAt) === estonianBillingMonth(now)
  })
  const monthlyProductSales = currentMonthOrders.reduce((sum, order) => order.status === 'refunded' ? sum : sum + order.productSubtotal, 0)
  const fixedPlanTrialEndsAt = fixedPlanTrialStartedAt ? new Date(fixedPlanTrialStartedAt) : null
  fixedPlanTrialEndsAt?.setDate(fixedPlanTrialEndsAt.getDate() + FIXED_PLAN_TRIAL_DAYS)
  const isFixedPlanTrialActive = billingPlan === 'fixed' && Boolean(fixedPlanTrialEndsAt && now < fixedPlanTrialEndsAt)
  const fixedPlanTrialDaysLeft = fixedPlanTrialEndsAt ? Math.max(0, Math.ceil((fixedPlanTrialEndsAt.getTime() - now.getTime()) / 86_400_000)) : 0
  const fixedPlanTrialEndLabel = fixedPlanTrialEndsAt?.toLocaleDateString('et-EE', { day: 'numeric', month: 'long', year: 'numeric' })
  const billingGraceDate = billingGraceEndsAt ? new Date(billingGraceEndsAt) : null
  const isBillingDelinquent = billingPlan === 'fixed' && ['past_due', 'unpaid'].includes(String(stripeSubscriptionStatus))
  const isBillingGraceActive = isBillingDelinquent && Boolean(billingGraceDate && now < billingGraceDate)
  const billingGraceHoursLeft = billingGraceDate ? Math.max(0, Math.ceil((billingGraceDate.getTime() - now.getTime()) / 3_600_000)) : 0
  const billingGraceLabel = billingGraceDate?.toLocaleDateString('et-EE', { day: 'numeric', month: 'long', year: 'numeric' })
  const effectiveBillingPlan: PricingPlan = isBillingDelinquent && !isBillingGraceActive ? 'flexible' : billingPlan
  const recordedMonthlyFees = currentMonthOrders.reduce((sum, order) => {
    if (order.status === 'refunded') return sum
    // Keep each payment's recorded tax rounding; deriving net from the monthly
    // gross changes the fee split when several small payments are combined.
    return {
      net: sum.net + Math.round((order.stripePlatformFeeNet ?? 0) * 100),
      vat: sum.vat + Math.round((order.stripePlatformFeeVat ?? 0) * 100),
    }
  }, { net: 0, vat: 0 })
  const estimatedFlexibleFeeNet = Math.min(monthlyProductSales * PLATFORM_FEE_RATE, PLATFORM_FEE_NET_CAP)
  const monthlyPlatformFeeNet = effectiveBillingPlan === 'fixed'
    ? isFixedPlanTrialActive ? 0 : FIXED_PLAN_MONTHLY_FEE
    : storeId ? recordedMonthlyFees.net / 100 : estimatedFlexibleFeeNet
  const monthlyPlatformFeeVat = effectiveBillingPlan === 'flexible' && storeId
    ? recordedMonthlyFees.vat / 100 : Math.round(monthlyPlatformFeeNet * 100 * VAT_RATE) / 100
  const monthlyPlatformFee = monthlyPlatformFeeNet + monthlyPlatformFeeVat
  const remainingPlatformFee = effectiveBillingPlan === 'fixed' ? 0 : Math.max(0, Math.min(
    PLATFORM_FEE_GROSS_CAP - monthlyPlatformFee, (PLATFORM_FEE_NET_CAP - monthlyPlatformFeeNet) * (1 + VAT_RATE),
  ))
  const platformFeeProgress = effectiveBillingPlan === 'fixed' ? isFixedPlanTrialActive ? 0 : 100 : Math.min(100, Math.max(
    monthlyPlatformFee / PLATFORM_FEE_GROSS_CAP, monthlyPlatformFeeNet / PLATFORM_FEE_NET_CAP,
  ) * 100)
  const billingMonth = now.toLocaleDateString('et-EE', { month: 'long', year: 'numeric', timeZone: 'Europe/Tallinn' })
  const manageBilling = async () => {
    if (billingInvoiceUrl) {
      window.location.assign(billingInvoiceUrl)
      return
    }
    setIsBillingPortalBusy(true)
    try {
      window.location.assign(await openStripeBillingPortal())
    } catch (error) {
      setAuthToast(error instanceof Error ? error.message : 'Arveldusportaali avamine ebaõnnestus')
      setIsBillingPortalBusy(false)
    }
  }
  const selectBillingPlan = async (plan: PricingPlan) => {
    if (plan === 'fixed' && billingPlan !== 'fixed') {
      setIsBillingCardOpen(true)
      return
    }
    if (plan === 'flexible' && billingPlan === 'fixed' && storeId) {
      try {
        const result = await cancelStripeBilling()
        if (result.effectiveImmediately) setBillingPlan('flexible')
        setAuthToast(result.effectiveImmediately
          ? 'Paindlik pakett on aktiivne.'
          : `Paindlik pakett rakendub ${result.cancelAt ? new Date(result.cancelAt).toLocaleDateString('et-EE') : 'praeguse arveldusperioodi lõpus'}.`)
      } catch (error) { setAuthToast(error instanceof Error ? error.message : 'Paketi muutmine ebaõnnestus') }
      return
    }
    setBillingPlan(plan)
  }
  const needsPayoutConfirmation = sellerType === 'entrepreneur' && !entrepreneurPayoutConfirmed && !entrepreneurPayoutAdminException
  const stripeActionRequired = stripeRequirementsNeedAction(stripeRequirements)
  const stripeRequirementDeadline = formatStripeRequirementDeadline(stripeRequirements?.currentDeadline)
  const stripeIssueCopies = stripeRequirementIssueCopies(stripeRequirements)
  const stripePaymentsRestricted = Boolean(stripeRequirements?.pastDue || stripeRequirements?.disabledReason)
  const paymentNeedsAttention = stripeActionRequired || needsPayoutConfirmation || Boolean(paymentSetupError)
  const showActivePayments = activePaymentProvider === 'stripe' && paymentsReady && !paymentNeedsAttention
  const stripeManagementLabel = stripeActionRequired
    ? 'Kinnita müüja andmed'
    : paymentsReady ? 'Konto ja väljamaksete seaded' : 'Jätka Stripe’i seadistamist'
  const setupChecklist = [
    { id: 'store', label: 'Poe põhiandmed', done: Boolean(editableStoreName.trim()), section: 'store' as const },
    { id: 'payments', label: 'Maksed ühendatud', done: paymentsReady, section: 'payments' as const },
    { id: 'delivery', label: 'Tarneviis valitud', done: SHIPPING_PROVIDERS.some((provider) => deliverySettings.parcelProviders[provider].enabled) || deliverySettings.courierEnabled || deliverySettings.pickupEnabled, section: 'delivery' as const },
    { id: 'product', label: 'Esimene toode lisatud', done: displayProducts.length > 0, section: null },
    { id: 'business', label: 'Müüja andmed', done: sellerDetailsComplete, section: 'business' as const },
    ...(!onContinueSetup ? [{ id: 'visible', label: 'Pood avalikustatud', done: isStoreVisible, section: 'store' as const }] : []),
  ]
  const completedSetupSteps = setupChecklist.filter((item) => item.done).length
  const setupProgress = Math.round(completedSetupSteps / setupChecklist.length * 100)
  const showSetupProgress = merchantMode && !setupComplete && setupProgress < 100
  const showHiddenStoreNotice = merchantMode && isAdminMode && !adminShowcaseMode && setupComplete && !isStoreVisible && !isEditOpen
  const availableSettingsSections = SETTINGS_SECTIONS.filter((section) => {
    if (section.parent) return false
    if (section.id === 'directory') return merchantMode && !adminShowcaseMode
    return !adminShowcaseMode || !['payments', 'business', 'terms', 'notifications', 'billing', 'account'].includes(section.id)
  })
  const activeSettingsSection = SETTINGS_SECTIONS.find((section) => section.id === settingsSection) ?? availableSettingsSections[0]
  const settingsSectionStatus = (section: SettingsSection) => {
    if (section === 'store' && !isStoreVisible) return 'Peidetud'
    if (section === 'payments') return stripeActionRequired ? 'Vajab tegevust' : paymentsReady ? null : 'Seadista'
    if (section === 'delivery' && setupChecklist.some((item) => item.id === 'delivery' && !item.done)) return 'Seadista'
    if (section === 'business' && !sellerDetailsComplete) return 'Lisa andmed'
    if (section === 'billing' && isBillingDelinquent && isBillingGraceActive) return 'Makse ootel'
    return null
  }

  const openSetupItem = (item: (typeof setupChecklist)[number]) => {
    setIsSetupChecklistOpen(false)
    if (item.id === 'product') {
      setIsSettingsOpen(false)
      openAddProductChooser()
      return
    }
    if (item.section) {
      setSettingsSection(item.section)
      setIsSettingsHome(false)
      setIsSettingsOpen(true)
    }
  }

  const openStoreDescriptionSettings = () => {
    // Commit the settings view during the user's tap so iOS permits the
    // newly mounted textarea to receive focus and open the keyboard.
    flushSync(() => {
      setSettingsSection('store')
      setIsSettingsHome(false)
      setIsSetupChecklistOpen(false)
      setIsSettingsOpen(true)
    })
    const field = storeDescriptionInputRef.current
    if (!field) return
    field.focus({ preventScroll: true })
    field.scrollIntoView({ block: 'center', behavior: 'auto' })
    window.requestAnimationFrame(() => field.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }

  const saveNewProduct = async () => {
    if (addProductSubmitLockRef.current) return
    const name = addProductName.trim()
    const price = Number(addProductPrice)
    if (!name || addProductPrice.trim() === '' || !Number.isFinite(price) || price < 0) {
      setAddProductError(!name ? 'Lisa toote nimi.' : 'Lisa korrektne hind.')
      return
    }
    if (!addProductImages.length) {
      setAddProductError('Lisa vähemalt üks tootepilt.')
      return
    }
    addProductSubmitLockRef.current = true
    const product: Product = {
      id: `product-${Date.now()}`,
      name,
      categoryId: addProductCategoryId || undefined,
      description: addProductDescription.trim(),
      price,
      salePrice: addProductSalePrice.trim() ? Number(addProductSalePrice) : undefined,
      image: addProductImages[0],
      gallery: addProductImages,
      alt: name,
      slug: addProductSlug || createUrlSlug(name),
      seoTitle: addProductSeoTitle.trim() || undefined,
      searchVisible: isAddProductSearchVisible,
    }
    try {
      if (storeId) {
        const persisted = await saveProduct(storeId, product)
        setPersistedProducts((current) => [persisted, ...current])
      } else {
        setAddedProducts((current) => [product, ...current])
      }
    } catch (error) {
      addProductSubmitLockRef.current = false
      setAddProductError(error instanceof Error ? error.message : 'Toote salvestamine ebaõnnestus')
      return
    }
    setActiveIndex(0)
    setIsAddOpen(false)
    setAddProductStep('source')
    setAddProductImages([])
    setAddProductName('')
    setAddProductDescription('')
    setAddProductCategoryId('')
    setAddProductPrice('')
    setAddProductSalePrice('')
    setAddProductSeoTitle('')
    setAddProductSlug('')
    setIsAddProductSlugCustom(false)
    setIsAddProductSearchVisible(true)
    setAddProductError('')
    setShowAddedToast(true)
    window.setTimeout(() => { addProductSubmitLockRef.current = false }, 300)
  }

  const continueProductOnboarding = async () => {
    if (!onContinueSetup || !persistedProducts.length || isEditOpen || isSetupContinuationBusy) return
    setIsSetupContinuationBusy(true)
    try {
      await onContinueSetup()
    } catch (error) {
      setAuthToast(error instanceof Error ? error.message : 'Seadistamise jätkamine ebaõnnestus')
      setIsSetupContinuationBusy(false)
    }
  }

  const announcementTrack = <div className="announcement-bar__track">
    {[0, 1].map((group) => <span className="announcement-bar__group" aria-hidden={group === 1 ? 'true' : undefined} key={group}>
      {[0, 1, 2, 3].map((item) => <span key={item}><b>{announcementText}</b><i>✦</i></span>)}
    </span>)}
  </div>
  const storeDirectoryReturnUrl = getStoreDirectoryReturnUrl()
  const hasCompanyPage = Boolean(storeSlug && hasCompanyHomepage(storeSlug))
  const storeBrandHref = isSeoStorefront && !isAdminMode && !embeddedPreview && storeSlug
    ? hasCompanyPage ? getCompanyHomepagePath(storeSlug)
      : (typeof window === 'undefined' || isDedicatedStorefrontHostname(window.location.hostname)) ? '/' : getStorefrontPath(storeSlug)
    : null
  const storeBrand = <>
    <span className="story-brand__logo" aria-hidden="true">
      {storeLogo ? <img src={storeLogo} alt="" /> : <span className="story-logo-fallback">{storeInitial}</span>}
    </span>
    <StoreName name={editableStoreName} />
  </>

  return (
    <main className="app-shell" style={{ '--store-accent': storeAccent, '--store-accent-ink': getReadableTextColor(storeAccent), '--announcement-bg': announcementBackground, '--announcement-color': announcementColor } as CSSProperties} data-screensaver={isScreensaverActive ? 'active' : 'idle'} data-store-theme={storeTheme} data-buy-button-size={buyButtonSize} data-announcement={announcementEnabled && announcementText.trim() && !isEditOpen ? 'true' : 'false'} data-announcement-speed={announcementSpeed} data-announcement-direction={announcementDirection} data-store-empty={activeProduct ? 'false' : 'true'} data-photo-empty={isEditOpen && !editProductImages.length ? 'true' : 'false'} data-setup-editing={onContinueSetup && isEditOpen ? 'true' : 'false'} data-inline-editing={isEditOpen ? 'true' : 'false'} data-merchant={merchantMode ? 'true' : 'false'} data-store-hidden={showHiddenStoreNotice ? 'true' : 'false'} data-preview={hasPreviewBar ? 'true' : 'false'} data-editing={isAdminMode ? 'true' : 'false'} data-product-editor={isAddOpen && addProductStep === 'details' ? 'true' : 'false'}>
      {showHiddenStoreNotice && <aside className="merchant-store-notice" aria-label="Poe nähtavus">
        <div><strong>Pood on peidetud</strong><span>Külastajad näevad sulgemisteadet.</span></div>
        <button type="button" disabled={isPublicationBusy} onClick={() => void changeStorePublication(true)}>{isPublicationBusy ? 'Avaldan…' : 'Avalda uuesti'}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5" /></svg></button>
      </aside>}
      {isSeoStorefront && storeSlug && <nav className="storefront-product-links" aria-label="Kõik poe tooted">
        <a href="/">Poe avaleht</a>
        {displayProducts.filter((product) => product.searchVisible !== false).map((product) =>
          <a href={`/toode/${encodeURIComponent(getProductUrlSlug(product))}/`} key={product.id}>{product.name}</a>)}
      </nav>}
      <input ref={desktopGalleryInputRef} className="source-file-input" type="file" aria-label="Lisa tootepildid" accept="image/*" multiple onChange={(event) => { chooseAddProductImages(event.target.files); event.target.value = '' }} />
      <section className="story-stage">
        {hasPreviewBar && onExit && <div className={`platform-preview-bar${isExitAttentionActive ? ' is-exit-blocked' : ''}`}>
          <button type="button" onClick={requestExit} aria-label={adminShowcaseMode && isEditOpen ? 'Salvesta muudatused enne administraatori töölauale naasmist' : adminShowcaseMode ? 'Tagasi administraatori töölauale' : 'Välju näidispoest ja mine tagasi Poeruumi avalehele'}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 7-5 5 5 5M5 12h14" /></svg>
            <span className="platform-preview-bar__exit-long">{adminShowcaseMode ? 'Tagasi admini' : 'Välju näidispoest'}</span>
            <span className="platform-preview-bar__exit-short">{adminShowcaseMode ? 'Admin' : 'Välju'}</span>
            {!adminShowcaseMode && <kbd>Esc</kbd>}
          </button>
          <div><span>Poeruum</span><i aria-hidden="true" />{adminShowcaseMode ? 'Näidispoe haldus' : 'Näidispood'}</div>
        </div>}
        {merchantMode && isCustomerPreview && <button className="merchant-preview-return" type="button" onClick={() => { setIsLoggedIn(true); setIsCustomerPreview(false) }} aria-label="Tagasi poe muutmisvaatesse">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16-1 5 5-1L19 9l-4-4L4 16Z"/><path d="m13 7 4 4"/></svg>
        </button>}
        {showStoreDirectoryReturn && !isAdminMode && <a className="store-directory-return" href={storeDirectoryReturnUrl} aria-label="Tagasi Poeruumi Kaubamajja">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 7-5 5 5 5M5 12h14" /></svg>
          <span>Kaubamajja</span>
        </a>}
        <nav className="story-progress" aria-label="Tooted">
          {displayProducts.map((product, index) => (
            <button key={product.id} className={index === activeIndex ? 'is-active' : ''} onClick={() => goToProduct(index)} aria-label={`Toode ${index + 1}`}>
              <span />
            </button>
          ))}
        </nav>

        <header className="story-header">
          {storeBrandHref ? <a className="story-brand" href={storeBrandHref}
            aria-label={`${editableStoreName} ${hasCompanyPage ? 'koduleht' : 'poe avaleht'}`}
            onClick={event => {
              if (hasCompanyPage || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              event.preventDefault()
              // Return within this storefront so the customer's cart survives.
              navigationIndexRef.current = 0
              setActiveIndex(0)
              const firstProduct = displayProducts[0]
              if (firstProduct) setSelectedImages(current => ({ ...current, [firstProduct.id]: 0 }))
              const track = trackRef.current
              track?.scrollTo({ left: track.clientWidth, behavior: 'instant' })
              window.history.pushState({}, '', storeBrandHref)
              setProductRouteSlug(null)
              window.scrollTo({ top: 0, behavior: 'instant' })
            }}>{storeBrand}</a> : <div className="story-brand">{storeBrand}</div>}
          {!isEditOpen && <div className="header-actions">
            {storeSlug && hasCompanyHomepage(storeSlug) && isAdminMode && merchantMode && !embeddedPreview && <a className="store-homepage-link" href={getCompanyHomepageEditorPath(storeSlug)}>Muuda kodulehte <span aria-hidden="true">↗</span></a>}
            <button className="search-button" onClick={() => setIsSearchOpen(true)} aria-label="Otsi ja sirvi kategooriaid"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/></svg></button>
            {isAdminMode ? !adminShowcaseMode && <button className="logout-button" onClick={logOut} aria-label="Logi välja">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5H5v14h5M14 8l4 4-4 4m4-4H9" /></svg>
            </button> : <button className={`cart-button${addedProductId ? ' is-bumping' : ''}`} onClick={() => { setCartStep('cart'); setIsCartOpen(true) }} aria-label={`Ostukorv, ${cart.reduce((sum, item) => sum + item.quantity, 0)} toodet`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2 11h10l2-8H6"/><circle cx="9" cy="19" r="1"/><circle cx="17" cy="19" r="1"/></svg>
              <span>{cart.reduce((sum, item) => sum + item.quantity, 0)}</span>
            </button>}
          </div>}
        </header>

        {announcementEnabled && announcementText.trim() && !isEditOpen && <div className="announcement-bar" aria-label={announcementText}>
          {announcementLink.trim()
            ? <a href={normalizeExternalUrl(announcementLink)} target="_blank" rel="noreferrer">{announcementTrack}</a>
            : <div>{announcementTrack}</div>}
        </div>}

        <div className="story-track" ref={trackRef}>
          {renderedSlides.map(({ product, imageIndex }, index) => {
            const isActiveSlide = typeof window === 'undefined' || index === navigationIndex + 1
            const imageProps = isActiveSlide || mayLoadNonCriticalImages
              ? getDisplayedProductImageProps(product, 'large', imageIndex)
              : { src: EMPTY_PRODUCT_IMAGE }
            return <article className="story-slide" key={`${product.id}-${index}`}>
              <img {...imageProps} sizes="100vw" alt={product.alt} style={{ objectPosition: product.objectPosition, transform: `translate3d(${getDisplayedImageTransform(product, imageIndex).x}%, ${getDisplayedImageTransform(product, imageIndex).y}%, 0) scale(${getDisplayedImageTransform(product, imageIndex).scale})`, transformOrigin: 'center' }} loading={isActiveSlide ? 'eager' : 'lazy'} fetchPriority={isActiveSlide ? 'high' : 'low'} decoding="async" onLoad={isActiveSlide ? handleInitialProductImageSettled : undefined} onError={isActiveSlide ? handleInitialProductImageSettled : undefined} />
              <div className="story-shade" />
            </article>
          })}
        </div>

        {!activeProduct && <div className={`empty-storefront${isAdminMode ? ' is-admin' : ''}`}>
          {!isAdminMode && <header className="empty-storefront__header">
            <div className="empty-storefront__identity"><span>{storeInitial}</span><div><strong>{editableStoreName}</strong><button type="button" onClick={copyStoreUrl} aria-label={`Kopeeri poe aadress ${storePublicUrl}`}>{storePublicUrl}<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button></div></div>
          </header>}
          {isAdminMode && <>
            {onBackToSetup && !onContinueSetup && !setupComplete && <button className="empty-storefront__back" type="button" onClick={onBackToSetup} aria-label="Tagasi poe seadistusviisardisse"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/><path d="M8 12h11"/></svg></button>}
            {!onContinueSetup && <button className="empty-storefront__settings" type="button" onClick={() => { setIsSettingsHome(true); setIsSettingsOpen(true) }} aria-label="Seaded"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1A7 7 0 0 0 15 6l-.3-2.6h-4L10.4 6A7 7 0 0 0 8.5 7L6.1 6 4 9.5 6.1 11a7 7 0 0 0 0 2L4 14.5 6.1 18l2.4-1a7 7 0 0 0 1.9 1l.3 2.6h4L15 18a7 7 0 0 0 1.5-1l2.4 1 2-3.5-2-1.5a7 7 0 0 0 .1-1Z"/></svg></button>}
            {support && !adminShowcaseMode && <button className="empty-storefront__help" type="button" onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); support.openSupport() }} aria-label="Abi ja tugi" aria-haspopup="dialog">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 .5c0 1.5-2.5 2-2.5 3.5M12 16.5v.1"/></svg><span>Abi</span>
            </button>}
          </>}
          {isAdminMode ? <div className="empty-storefront__content">
            <section className="empty-storefront__intro">
              <h1>Lisa esimene toode</h1>
              <p>Pildista või vali foto galeriist.</p>
              {merchantMode && storeId && !adminShowcaseMode && <button className="empty-storefront__statistics" type="button" onClick={() => setIsOrdersOpen(true)}>Tellimused</button>}
              {merchantMode && storeId && !onContinueSetup && !adminShowcaseMode && <button className="empty-storefront__statistics" type="button" onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); setIsStatisticsOpen(true) }}>Poe statistika</button>}
            </section>
            <button
              className={`empty-storefront__product-card${isProductDropActive ? ' is-drop-active' : ''}`}
              type="button"
              onClick={openAddProductChooser}
              onDragEnter={(event) => { event.preventDefault(); productDropDepthRef.current += 1; setIsProductDropActive(true) }}
              onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy' }}
              onDragLeave={(event) => { event.preventDefault(); productDropDepthRef.current = Math.max(0, productDropDepthRef.current - 1); if (productDropDepthRef.current === 0) setIsProductDropActive(false) }}
              onDrop={(event) => { event.preventDefault(); productDropDepthRef.current = 0; setIsProductDropActive(false); chooseAddProductImages(event.dataTransfer.files) }}
            >
              <span className="empty-storefront__product-visual"><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="11" width="34" height="27" rx="5"/><path d="m11 33 9-9 6 6 4-4 7 7"/><circle cx="31.5" cy="19" r="3"/></svg><i>+</i></span>
              <span className="empty-storefront__product-copy"><strong>{isProductDropActive ? 'Lase fotod lahti' : 'Lisa tootefoto'}</strong><em className="empty-storefront__drop-copy">Vali arvutist või lohista fotod siia</em></span>
              <svg className="empty-storefront__arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M14 7l5 5-5 5"/></svg>
            </button>
          </div> : <div className="empty-storefront__customer"><h1>Tooteid veel pole</h1>{isSeoStorefront && <a className="empty-storefront__directory-link" href={storeDirectoryReturnUrl}>Avasta teisi poode →</a>}{!isCustomerPreview && <button className="empty-storefront__owner-login" type="button" onClick={openOwnerLogin}>Poe omanik? Logi sisse</button>}</div>}
        </div>}

        {activeProduct && isEditOpen && <div className={`product-image-editor${!editProductImages.length ? ' is-empty' : ''}`}>
          {editImageUploads.length > 0 && <div className={`product-image-editor__upload-status${editImageUploads.some((upload) => upload.phase === 'error') ? ' is-error' : ''}`} role="status" aria-live="polite">
            {editImageUploads.some((upload) => upload.phase === 'error') ? <span>!</span> : <i />}
            <div><strong>{editImageUploads.some((upload) => upload.phase === 'error') ? 'Pildi üleslaadimine ebaõnnestus' : editImageUploads.some((upload) => upload.phase === 'preparing') ? 'Valmistan fotot ette…' : 'Laen pilti üles…'}</strong><small>{editImageUploads.some((upload) => upload.phase === 'error') ? 'Proovi pisipildi juures uuesti.' : editImageUploads.some((upload) => upload.slow) ? 'Läheb tavapärasest veidi kauem…' : 'Võid oodata — aken jääb avatuks.'}</small></div>
          </div>}
          {!editProductImages.length ? <button className={`product-image-editor__empty${isProductDropActive ? ' is-drop-active' : ''}`} type="button"
            onClick={() => { editProductImageModeRef.current = 'add'; editProductImageInputRef.current?.click() }}
            onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setIsProductDropActive(true) }}
            onDragLeave={() => setIsProductDropActive(false)}
            onDrop={(event) => { event.preventDefault(); setIsProductDropActive(false); editProductImageModeRef.current = 'add'; chooseEditProductImages(event.dataTransfer.files) }}>
            <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="11" width="34" height="27" rx="5"/><path d="m11 33 9-9 6 6 4-4 7 7"/><circle cx="31.5" cy="19" r="3"/></svg>
            <span>Lisa foto</span>
          </button> :
          <><div className="product-image-editor__gesture-area" aria-label="Tootepildi paigutamine" onPointerDown={handleImagePointerDown} onPointerMove={handleImagePointerMove} onPointerUp={endImagePointer} onPointerCancel={endImagePointer} onWheel={handleImageWheel} onDoubleClick={() => setActiveEditImageTransform(activeEditImageTransform.scale > 1.05 ? DEFAULT_IMAGE_TRANSFORM : { x: 0, y: 0, scale: 2 })} />
          <ProductImageTray images={editProductImages} selectedImage={editProductImages[selectedImages[activeProduct.id] ?? 0]}
            disabled={editImageUploads.length > 0} onReorder={reorderEditProductImages}
            itemClassName={(image, index) => {
              const upload = editImageUploads.find((item) => item.previewUrl === image)
              return `${(selectedImages[activeProduct.id] ?? 0) === index ? 'is-active' : ''}${upload ? ` is-upload-${upload.phase}` : ''}`
            }}
            renderImage={(image, index, interactionProps) => {
              const upload = editImageUploads.find((item) => item.previewUrl === image)
              return <>
              <button type="button" {...interactionProps} onClick={() => setSelectedImages((current) => ({ ...current, [activeProduct.id]: index }))} aria-label={`Vali pilt ${index + 1}`}><img draggable={false} {...getResponsiveImageProps({ ...activeProduct, imageVariants: editProductImageVariants }, image, 'thumb')} sizes="5rem" alt="" /></button>
              {upload && <span className="product-image-editor__thumbnail-status">{upload.phase === 'error' ? '!' : <i />}</span>}
              {upload?.phase === 'error' ? <><button className="product-image-editor__retry" type="button" onClick={() => startEditImageUpload(upload)}>Proovi uuesti</button><button className="product-image-editor__remove" type="button" aria-label="Eemalda ebaõnnestunud pilt" onClick={() => dismissEditImageUpload(upload)}>×</button></> : !upload && <button className="product-image-editor__remove" type="button" title="Eemalda pilt" aria-label={`Eemalda pilt ${index + 1}`} onClick={() => removeEditProductImage(index)}>×</button>}
              {!upload && (selectedImages[activeProduct.id] ?? 0) === index && <button className="product-image-editor__replace" type="button" title="Vaheta valitud pilt" aria-label="Vaheta valitud pilt" onClick={() => { editProductImageModeRef.current = 'replace'; editProductImageInputRef.current?.click() }}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5"/><path d="M18.2 16.4A7 7 0 1 1 19.5 9L20 12"/></svg>
              </button>}
            </>
            }}>
            {editProductImages.length < MAX_PRODUCT_IMAGES && <button className="product-image-editor__add" type="button" title="Lisa pilt" aria-label="Lisa pilt" disabled={editImageUploads.length > 0} onClick={() => { editProductImageModeRef.current = 'add'; editProductImageInputRef.current?.click() }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>}
          </ProductImageTray></>}
          <input ref={editProductImageInputRef} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(event) => { chooseEditProductImages(event.target.files); event.target.value = '' }} />
        </div>}

        {activeProduct && !isEditOpen && (activeProduct.gallery?.length ?? 1) > 1 && (
          <div className="gallery-thumbnails" aria-label="Toote pildid">
            {(activeProduct.gallery ?? [activeProduct.image]).map((image, index) => (
              <button
                key={image}
                className={getSelectedImageIndex(activeProduct) === index ? 'is-active' : ''}
                onClick={() => selectProductImage(activeProduct.id, index)}
                aria-label={`Pilt ${index + 1}`}
              >
                <img {...(mayLoadNonCriticalImages ? getResponsiveImageProps(activeProduct, image, 'thumb') : { src: EMPTY_PRODUCT_IMAGE })} sizes="5rem" alt="" loading="lazy" decoding="async" />
              </button>
            ))}
          </div>
        )}

        {activeProductHasSale && saleBadgeStyle !== 'price' && <div className={`sale-badge sale-badge--${saleBadgeStyle}`} aria-label={`Soodushind, ${activeProductDiscount}% odavam`}>
          {saleBadgeStyle === 'quirky' && <strong aria-hidden="true"><i>S</i><i>o</i><i>o</i><i>d</i><i>u</i><i>k</i><i>a</i><i>s</i></strong>}
          {saleBadgeStyle === 'classic' && <span className="sale-badge__classic" aria-hidden="true">−{activeProductDiscount}%</span>}
          {saleBadgeStyle === 'elegant' && <span className="sale-badge__elegant" aria-hidden="true">Eripakkumine</span>}
          {saleBadgeStyle === 'minimal' && <span className="sale-badge__minimal" aria-hidden="true">Soodus · −{activeProductDiscount}%</span>}
        </div>}
        {activeProduct && <button ref={measureBuyButton} disabled={isActiveProductSoldOut} className={`buy-now${activeProductHasSale ? ' has-sale' : ''}${activeProductHasSale && saleBadgeStyle === 'price' ? ' has-inline-sale-price' : ''}${isActiveProductSoldOut ? ' is-sold-out' : ''}`} onClick={buyNow}>
          <span>{isActiveProductSoldOut ? 'Välja müüdud' : activeProductHasSale ? 'Osta kohe' : 'Osta'}</span>
          <strong>{activeProductHasSale && saleBadgeStyle === 'price' ? <><s>{activeProduct.price} €</s><span>{activeProduct.salePrice} €</span></> : `${getProductPrice(activeProduct)} €`}</strong>
        </button>}

        {isAdminMode && activeProduct && (
          <div className="admin-global-actions">
            {activeProduct && <button className="admin-add-product" onClick={openAddProductChooser} aria-label="Lisa toode">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            </button>}
            <button className="admin-settings" onClick={() => { setIsSettingsHome(true); setIsSettingsOpen(true) }} aria-label={showSetupProgress ? `Seaded, ${setupChecklist.length - completedSetupSteps} sammu lõpetamata` : 'Seaded'}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.5 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09A1.65 1.65 0 0 0 19.4 15Z" />
              </svg>
              {showSetupProgress && <span className="admin-settings__incomplete" />}
            </button>
            {!adminShowcaseMode && activeProduct && <button className="admin-orders" type="button" onClick={() => setIsOrdersOpen(true)} aria-label={`Tellimused${newOrderCount ? `, ${newOrderCount} uut` : ''}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/></svg>
              {newOrderCount > 0 && <span>{newOrderCount}</span>}
            </button>}
            {merchantMode && storeId && !adminShowcaseMode && <button className="admin-statistics" type="button" onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); setIsStatisticsOpen(true) }} aria-label="Poe statistika" title="Statistika" aria-haspopup="dialog">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v16h16"/><path d="m7 14 4-4 4 2 5-7"/></svg>
            </button>}
            {merchantMode && activeProduct && <button className="admin-preview" type="button" onClick={() => { setIsLoggedIn(false); setIsCustomerPreview(true) }} aria-label="Vaata poodi kliendina">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>
            </button>}
            {support && !adminShowcaseMode && <button className="admin-help" type="button" onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); support.openSupport() }} aria-label="Abi ja tugi" title="Abi ja tugi" aria-haspopup="dialog">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 8a3.5 3.5 0 0 1 7 1c0 2-3.5 2.5-3.5 5M12 18v.1"/></svg>
              {support.unread > 0 && <span className="admin-help__unread" aria-label={`${support.unread} lugemata`} />}
            </button>}
          </div>
        )}

        {activeProduct && <div className="desktop-arrows" aria-label={isGalleryNavigation ? 'Pildi vahetamine' : 'Toote vahetamine'}>
          <button onClick={() => isGalleryNavigation ? selectProductImage(activeProduct.id, galleryImageIndex - 1) : goToProduct(activeIndex - 1)} disabled={navigationCount < 2} aria-label={isGalleryNavigation ? 'Eelmine pilt' : 'Eelmine toode'}>←</button>
          <button onClick={() => isGalleryNavigation ? selectProductImage(activeProduct.id, galleryImageIndex + 1) : goToProduct(activeIndex + 1)} disabled={navigationCount < 2} aria-label={isGalleryNavigation ? 'Järgmine pilt' : 'Järgmine toode'}>→</button>
        </div>}

      </section>

      {activeProduct && <section className={`product-details${isEditOpen ? ' is-inline-editing' : ''}`} aria-label={isEditOpen ? 'Muuda toodet' : 'Eseme info'}>
        <div className="product-details__heading">
          <h1
            key={isEditOpen ? 'editing-name' : 'viewing-name'}
            ref={editProductNameRef}
            contentEditable={isEditOpen}
            suppressContentEditableWarning
            role={isEditOpen ? 'textbox' : undefined}
            aria-label={isEditOpen ? 'Toote nimi' : undefined}
            data-placeholder={isEditOpen && activeProduct.id === draftProductId ? 'Toote nimi' : undefined}
            spellCheck={isEditOpen}
            onInput={(event) => {
              const name = event.currentTarget.textContent ?? ''
              setEditProductName(name)
              if (!isEditProductSlugCustom) setEditProductSlug(createUrlSlug(name))
            }}
            onPaste={(event) => pastePlainText(event, true)}
            onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
          >{activeProduct.name}</h1>
          <div className="product-heading-actions">
            <button className="share-product" disabled={isEditOpen} onClick={shareActiveProduct} tabIndex={isEditOpen ? -1 : 0} aria-label={isEditOpen ? 'Jaga toodet pärast muudatuste salvestamist' : 'Jaga toodet'}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.5M8.2 13.2l7.6 4.5"/></svg></button>
            {isAdminMode && <div className="admin-actions">
              {isEditOpen ? <>
                <button onClick={closeEditProduct} disabled={isSavingProduct} tabIndex={onContinueSetup ? 0 : -1} aria-label="Loobu muudatustest" title="Loobu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
                {!onContinueSetup && <button ref={saveProductButtonRef} className={`save-product-edit${isExitAttentionActive ? ' is-exit-target' : ''}`} disabled={isSavingProduct || editImageUploads.length > 0 || isDescriptionGenerating} onClick={saveEditedProduct} tabIndex={-1} aria-label="Salvesta muudatused" title="Salvesta"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg></button>}
              </> : <>
                <button onClick={openEditProduct} aria-label="Muuda toodet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16-1 5 5-1L19 9l-4-4L4 16Zm9-9 4 4" /></svg></button>
                <button onClick={() => setIsDeleteOpen(true)} aria-label="Kustuta toode"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" /></svg></button>
              </>}
            </div>}
          </div>
        </div>
        <div>
          <div className="product-description-heading">
            <span>Kirjeldus</span>
            {isEditOpen && isAdminMode && storeId && isSupabaseConfigured && activeEditImage && <ProductDescriptionGenerator
              key={`${storeId}:${activeProduct.id}:${activeEditImage}`}
              storeId={storeId}
              imageUrl={editProductImageVariants[activeEditImage]?.variants.medium.url ?? activeEditImage}
              disabled={editImageUploads.length > 0}
              getDetails={() => ({ name: editProductNameRef.current?.textContent ?? '', description: editProductDescriptionRef.current?.innerText ?? '' })}
              onGenerated={(description) => { if (editProductDescriptionRef.current) editProductDescriptionRef.current.textContent = description }}
              onNotice={setAuthToast}
              onBusyChange={setIsDescriptionGenerating}
            />}
          </div>
          <p
            className="product-description"
            key={isEditOpen ? 'editing-description' : 'viewing-description'}
            ref={isEditOpen ? editProductDescriptionRef : undefined}
            contentEditable={isEditOpen ? 'plaintext-only' : false}
            suppressContentEditableWarning
            role={isEditOpen ? 'textbox' : undefined}
            aria-multiline={isEditOpen || undefined}
            aria-label={isEditOpen ? 'Toote kirjeldus' : undefined}
            data-placeholder={isEditOpen && activeProduct.id === draftProductId ? 'Lisa toote kirjeldus' : undefined}
            spellCheck={isEditOpen}
            onFocus={(event) => selectEditableContents(event.currentTarget)}
            onPaste={pastePlainText}
          >{activeProduct.description || (activeProduct.id === draftProductId ? '' : '—')}</p>
        </div>
        <div className="product-price">
          {isEditOpen ? <div className="product-price-editor">
            <label>
              <span>Tavahind</span>
              <div className="product-price-editor__input"><input ref={editProductPriceRef} type="text" inputMode="decimal" aria-label="Toote tavahind" value={editProductPrice} onChange={(event) => { setEditProductPrice(event.target.value); setAuthToast(null) }} placeholder="Lisa hind" /><span aria-hidden="true">€</span></div>
            </label>
            <label>
              <span>Soodushind <small>valikuline</small></span>
              <div className="product-price-editor__input"><input ref={editProductSalePriceRef} type="text" inputMode="decimal" aria-label="Toote soodushind" value={editProductSalePrice} onChange={(event) => { setEditProductSalePrice(event.target.value); setAuthToast(null) }} placeholder="Puudub" /><span aria-hidden="true">€</span></div>
            </label>
            {editProductSalePrice !== '' && <button className="product-price-editor__remove" type="button" onClick={() => { setEditProductSalePrice(''); setAuthToast(null); editProductSalePriceRef.current?.focus() }}>Eemalda allahindlus</button>}
          </div> : <>
            <span>Hind</span>
            <div className="price-value">
              {activeProductHasSale ? <><del>{activeProduct.price} €</del><strong>{activeProduct.salePrice} €</strong></> : <strong>{activeProduct.price !== undefined ? `${activeProduct.price} €` : '—'}</strong>}
            </div>
          </>}
        </div>
        {isEditOpen && <ProductCategoryPicker categories={productCategories} value={editProductCategoryId} onChange={setEditProductCategoryId} onCreate={addProductCategory} />}
        {isEditOpen && <div className="product-inventory-editor product-inventory-editor--compact">
          <div className="product-inventory-editor__compact-top">
            <label className={editProductOneOfAKind ? 'is-active' : ''}><span><strong>Unikaalne</strong><small>Ainult 1 tk</small></span><input type="checkbox" checked={editProductOneOfAKind} onChange={(event) => { setEditProductOneOfAKind(event.target.checked); if (event.target.checked) setEditProductStock('1') }} /><i aria-hidden="true"><b /></i></label>
            <div className={editProductOneOfAKind ? 'is-disabled' : ''}><span><strong>Laoseis</strong><small>{editProductOneOfAKind ? '1 tk' : editProductStock === '' ? 'Piiramata' : `${editProductStock} tk`}</small></span><div className="product-inventory-editor__stepper"><button type="button" disabled={editProductOneOfAKind || Number(editProductStock || 0) <= 0} onClick={() => setEditProductStock(String(Math.max(0, Number(editProductStock || 0) - 1)))} aria-label="Vähenda laoseisu">−</button><input type="number" aria-label="Laoseis" inputMode="numeric" min="0" step="1" disabled={editProductOneOfAKind} value={editProductStock} onChange={(event) => setEditProductStock(event.target.value)} placeholder="∞" /><button type="button" disabled={editProductOneOfAKind} onClick={() => setEditProductStock(String(Number(editProductStock || 0) + 1))} aria-label="Suurenda laoseisu">+</button></div></div>
          </div>
          <div className="product-inventory-editor__compact-type"><span>Valikud</span><div role="radiogroup" aria-label="Valiku tüüp">{(['none', 'Suurus', 'Värv'] as const).map((type) => <button className={editProductOptionType === type ? 'is-selected' : ''} data-option-type={type} type="button" role="radio" aria-checked={editProductOptionType === type} onClick={() => { if (editProductOptionType !== type) setEditProductOptionValues(''); setEditProductOptionType(type); setIsCustomProductOptionOpen(false) }} key={type}>{type === 'none' ? 'Puuduvad' : type}</button>)}</div></div>
          {editProductOptionType !== 'none' && <div className={`product-inventory-editor__presets is-${editProductOptionType.toLowerCase()}`}>
            {editOptionPresets.map((value) => <button className={editOptionValues.includes(value) ? 'is-selected' : ''} type="button" aria-pressed={editOptionValues.includes(value)} onClick={() => toggleProductOptionValue(value)} key={value}>{editProductOptionType === 'Värv' && <i style={{ background: editColorSwatches[value] }} />}{value}</button>)}
            {editCustomOptionValues.map((value) => <button className="is-selected is-custom" type="button" aria-label={`Eemalda valik ${value}`} onClick={() => toggleProductOptionValue(value)} key={value}>{value}<span aria-hidden="true">×</span></button>)}
            <button className="is-add" type="button" onClick={() => setIsCustomProductOptionOpen((open) => !open)}>+ Muu</button>
            {isCustomProductOptionOpen && <div><input autoFocus value={customProductOption} onChange={(event) => setCustomProductOption(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCustomProductOption() } }} placeholder="Lisa valik" /><button type="button" onClick={addCustomProductOption} aria-label="Lisa valik">+</button></div>}
          </div>}
        </div>}
        {isEditOpen && <details className="product-inline-seo">
          <summary><span><strong>Google ja jagamine</strong><small>Pealkiri, aadress ja nähtavus</small></span><b>Muuda</b></summary>
          <div>
            <label>Otsingu pealkiri<input value={editProductSeoTitle} maxLength={60} onChange={(event) => setEditProductSeoTitle(event.target.value)} placeholder={`${editProductName.trim() || 'Toote nimi'} – ${editableStoreName}`} /></label>
            <label>Lehe aadress<span className="product-inline-seo__slug">/toode/<input value={editProductSlug} onChange={(event) => { setEditProductSlug(createUrlSlug(event.target.value)); setIsEditProductSlugCustom(true) }} onBlur={() => { if (!editProductSlug) { setEditProductSlug(createUrlSlug(editProductName)); setIsEditProductSlugCustom(false) } }} placeholder="toote-nimi" /></span></label>
            <label>Pildi kirjeldus<input value={editProductAlt} maxLength={160} onChange={(event) => setEditProductAlt(event.target.value)} placeholder={editProductName.trim() || 'Kirjelda tootepilti'} /></label>
            <label className="settings-toggle"><span><strong>Nähtav otsingumootorites</strong><small>Peitmisel eemaldatakse toode sitemap’ist ja lisatakse noindex.</small></span><input type="checkbox" checked={editProductSearchVisible} onChange={(event) => setEditProductSearchVisible(event.target.checked)} /><i /></label>
          </div>
        </details>}
        {!isEditOpen && activeProduct.options?.map((option) => <fieldset className="product-option" key={option.name}>
          <legend><span>{option.name}</span><small>{activeProductSelections[option.name]}</small></legend>
          <div>{option.values.map((value) => <button
            type="button"
            className={activeProductSelections[option.name] === value ? 'is-selected' : ''}
            aria-pressed={activeProductSelections[option.name] === value}
            onClick={() => setSelectedProductOptions((current) => ({ ...current, [activeProduct.id]: { ...getDefaultProductOptions(activeProduct), ...(current[activeProduct.id] ?? {}), [option.name]: value } }))}
            key={value}
          >{value}</button>)}</div>
        </fieldset>)}
        {!isEditOpen && (hasActiveProductStock || dispatchTimeText) && <div className={`product-availability${isActiveProductSoldOut ? ' is-sold-out' : activeProduct.oneOfAKind || activeProduct.stock === 1 ? ' is-last' : ' is-available'}`}>
          <i aria-hidden="true" />
          <span>
            {hasActiveProductStock && <strong>{isActiveProductSoldOut ? 'Välja müüdud' : activeProduct.oneOfAKind ? 'Ainueksemplar' : activeProduct.stock === 1 ? 'Viimane eksemplar' : 'Laos olemas'}</strong>}
            {isActiveProductSoldOut ? <small>Hetkel pole tellitav</small> : dispatchTimeText && <small>{dispatchTimeText}</small>}
          </span>
        </div>}
        <button
          disabled={isEditOpen ? isSavingProduct || editImageUploads.length > 0 || isDescriptionGenerating : isActiveProductSoldOut || Boolean(storeSlug && !sellerDetailsComplete)}
          className={`product-details__buy${isEditOpen ? ' is-publish' : `${isActiveProductInCart ? ' is-in-cart' : ''}${addedProductId === activeProduct.id ? ' is-added' : ''}${isActiveProductSoldOut ? ' is-sold-out' : ''}`}`}
          onClick={() => {
            if (isEditOpen) {
              saveEditedProduct()
              return
            }
            if (storeSlug && !sellerDetailsComplete) return
            if (isActiveProductInCart) {
              setCartStep('cart')
              setIsCartOpen(true)
              return
            }
            addToCart(activeProduct)
          }}
        >
          {isEditOpen ? <span>{isSavingProduct ? 'Salvestan…' : onContinueSetup ? 'Salvesta ja jätka' : 'Salvesta ja avalda'}</span> : storeSlug && !sellerDetailsComplete ? <span>Müük pole veel avatud</span> : isActiveProductSoldOut ? <span>Välja müüdud</span> : isActiveProductInCart ? (
            <span>Ostukorvis · {activeProductCartItem?.quantity} tk</span>
          ) : isActiveProductAtCartLimit ? <span>Saadaval kogus on ostukorvis</span> : <span>Lisa ostukorvi</span>}
        </button>
        <footer className="site-footer">
          {storeSlug && hasCompanyHomepage(storeSlug) && !embeddedPreview && <a className="store-homepage-footer-link" href={getCompanyHomepagePath(storeSlug)}>Tutvu meie looga <span aria-hidden="true">↗</span></a>}
          {isAdminMode && !storeDescription.trim() && <button className="store-description-missing" type="button" onClick={openStoreDescriptionSettings}>
            <span aria-hidden="true">＋</span>
            <span><strong>Poe tutvustus on puudu</strong><small>Lisa lühike kirjeldus, mida ostja näeb poe jaluses.</small></span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M14 7l5 5-5 5" /></svg>
          </button>}
          {(storeDescription.trim() || storeAboutImage) && <div className={`site-footer__about${storeAboutImage ? ' has-image' : ''}`}>
            {storeAboutImage && <button className="site-footer__about-image" type="button" onClick={() => setIsAboutOpen(true)} aria-label="Ava poe tutvustus"><img src={!activeProduct || mayLoadNonCriticalImages ? storeAboutImage : EMPTY_PRODUCT_IMAGE} alt="" loading="lazy" decoding="async" /></button>}
            <div>{storeDescription.trim() && <p>{storeDescription}</p>}
            {(storeAboutImage || storeDescription.trim().length > 110) && <button type="button" onClick={() => setIsAboutOpen(true)}>Vaata tutvustust →</button>}</div>
          </div>}
          {(!storeSlug || instagramUrl.trim() || facebookUrl.trim() || tiktokUrl.trim()) && <div className="site-footer__top">
            {!storeSlug && <a className="site-footer__address" href="https://www.google.com/maps/place//data=!4m2!3m1!1s0x4692948419d85985:0x11a43bd7c43d6ee3?sa=X&ved=1t:8290&ictx=111" target="_blank" rel="noreferrer">
              <strong>Mavi Stuudio</strong><small>Paldiski mnt 25, Tallinn</small>
            </a>}
            {(instagramUrl.trim() || facebookUrl.trim() || tiktokUrl.trim()) && <div className="social-links" aria-label="Sotsiaalmeedia">
              {instagramUrl.trim() && <a href={normalizeExternalUrl(instagramUrl)} target="_blank" rel="noreferrer" aria-label="Instagram">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" className="social-dot"/></svg>
              </a>}
              {facebookUrl.trim() && <a href={normalizeExternalUrl(facebookUrl)} target="_blank" rel="noreferrer" aria-label="Facebook">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 21v-8h3l.5-3H14V8.5c0-1 .4-1.5 1.7-1.5H18V4.2c-.7-.1-1.7-.2-2.8-.2C12.5 4 11 5.6 11 8.3V10H8v3h3v8"/></svg>
              </a>}
              {tiktokUrl.trim() && <a href={normalizeExternalUrl(tiktokUrl)} target="_blank" rel="noreferrer" aria-label="TikTok">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4v10.3a4.2 4.2 0 1 1-3.3-4.1"/><path d="M14 4c.5 2.7 2.1 4.3 4.8 4.8"/></svg>
              </a>}
            </div>}
          </div>}
          {storeSlug && <nav className="site-footer__legal" aria-label="Poe õiguslik teave">
            <button type="button" onClick={() => setLegalView('seller')}>Müüja andmed</button>
            <button type="button" onClick={() => setLegalView('terms')}>Müügitingimused</button>
            {storeId && !isDemoExperience && <button type="button" onClick={() => setIsWithdrawalOpen(true)}>Taganen lepingust</button>}
            <a href="https://poeruum.ee/privaatsus/" target="_blank" rel="noreferrer">Poeruumi privaatsus</a>
          </nav>}
          <div className="site-footer__bottom">
            <span>© 2026 {editableStoreName}</span>
            <div className="site-footer__meta">
              {isSeoStorefront && !isAdminMode
                ? <a className="site-footer__directory-link" href={storeDirectoryReturnUrl}>Avasta teisi poode →</a>
                : storeSlug ? <span>{storeSlug}.poeruum.ee</span> : <a href="https://poeruum.ee">poeruum.ee</a>}
              {!isLoggedIn && !isCustomerPreview && <><i aria-hidden="true" /><button type="button" onClick={openOwnerLogin} aria-label="Poe omanikule: ava poe halduse sisselogimine">Poe haldus →</button></>}
            </div>
          </div>
        </footer>
      </section>}

      {isAboutOpen && <div className="overlay login-overlay store-about-overlay" onMouseDown={(event) => event.target === event.currentTarget && setIsAboutOpen(false)}>
        <section className="login-sheet store-about-sheet" role="dialog" aria-modal="true" aria-label={`Poest ${editableStoreName}`}>
          <ModalCloseButton onClose={() => setIsAboutOpen(false)} />
          {storeAboutImage && <img className="store-about-sheet__image" src={storeAboutImage} alt={`${editableStoreName} tutvustus`} />}
          <span>POEST</span>
          <h2>{editableStoreName}</h2>
          {storeDescription.trim() && <p>{storeDescription}</p>}
        </section>
      </div>}

      {legalView && <div className="overlay login-overlay store-about-overlay" onMouseDown={(event) => event.target === event.currentTarget && setLegalView(null)}>
        <section className="login-sheet store-about-sheet store-legal-sheet" role="dialog" aria-modal="true" aria-label={legalView === 'seller' ? 'Müüja andmed' : 'Müügitingimused'}>
          <ModalCloseButton onClose={() => setLegalView(null)} />
          <span>{legalView === 'seller' ? 'KELLELT SA OSTAD' : 'OSTUINFO'}</span>
          <h2>{legalView === 'seller' ? 'Müüja andmed' : 'Müügitingimused'}</h2>
          {isDemoExperience && <p className="store-legal-sheet__demo-notice">See on näidispood. Müüja, toodete ja kontaktide andmed on väljamõeldud ning tellimusi päriselt ei täideta.</p>}
          {legalView === 'seller' ? isDemoExperience ? <dl>
            <div><dt>Ettevõte</dt><dd>{DEMO_SELLER.businessName}</dd></div>
            <div><dt>Registrikood</dt><dd>{DEMO_SELLER.registryCode}</dd></div>
            <div><dt>Aadress</dt><dd>{DEMO_SELLER.businessAddress}</dd></div>
            <div><dt>E-post</dt><dd>{DEMO_SELLER.contactEmail}</dd></div>
            <div><dt>Telefon</dt><dd>{DEMO_SELLER.contactPhone}</dd></div>
          </dl> : <dl>
            <div><dt>{sellerType === 'entrepreneur' ? 'Müüja' : 'Ettevõte'}</dt><dd>{sellerType === 'entrepreneur' ? `${sellerFirstName} ${sellerLastName}`.trim() || businessName : businessName || editableStoreName}</dd></div>
            {sellerType === 'company' && registryCode && <div><dt>Registrikood</dt><dd>{registryCode} · Eesti äriregister</dd></div>}
            {sellerType === 'company' && vatRegistered && vatNumber && <div><dt>KMKR number</dt><dd>{vatNumber}</dd></div>}
            {businessAddress && <div><dt>Aadress</dt><dd>{businessAddress}</dd></div>}
            {contactEmail && <div><dt>E-post</dt><dd><a href={`mailto:${contactEmail}`}>{contactEmail}</a></dd></div>}
            {contactPhone && <div><dt>Telefon</dt><dd><a href={`tel:${contactPhone.replace(/\s/g, '')}`}>{contactPhone}</a></dd></div>}
          </dl> : <div className="store-legal-sheet__terms">
            <StoreTermsContent returnsText={returnsText} contactEmail={displayedContactEmail} />
            {storeId && !isDemoExperience && <button type="button" onClick={() => setIsWithdrawalOpen(true)}>Taganen lepingust</button>}
            <button type="button" onClick={() => setLegalView('seller')}>Vaata müüja andmeid →</button>
          </div>}
        </section>
      </div>}

      {isWithdrawalOpen && storeId && <WithdrawalDialog store={{ storeId }} storeName={editableStoreName} onClose={() => setIsWithdrawalOpen(false)} />}
      {isCartOpen && <StorefrontCart storeId={storeId} items={cart} initialStep={cartStep} returnsText={returnsText} contactEmail={displayedContactEmail} paymentProvider={activePaymentProvider} paymentsReady={paymentsReady} deliverySettings={deliverySettings} vatRegistered={vatRegistered} onRemove={(cartKey) => setCart((items) => items.filter((item) => item.cartKey !== cartKey))} onQuantityChange={(cartKey, quantity) => setCart((items) => {
        const target = items.find((item) => item.cartKey === cartKey)
        if (!target || quantity <= 0) return items.filter((item) => item.cartKey !== cartKey)
        const otherQuantity = items.filter((item) => item.id === target.id && item.cartKey !== cartKey).reduce((sum, item) => sum + item.quantity, 0)
        const allowedQuantity = Math.max(1, Math.min(quantity, getProductStockLimit(target) - otherQuantity))
        return items.map((item) => item.cartKey === cartKey ? { ...item, quantity: allowedQuantity } : item)
      })} onClose={() => setIsCartOpen(false)} />}
      {isOrdersOpen && <StoreOrders orders={orders} storeId={storeId} sellerType={sellerType}
        renderThumbnail={(item) => <OrderItemThumbnail item={item} currentProduct={displayProducts.find((product) => product.id === item.id)} />}
        onChangeStatus={changeOrderStatus} onClose={() => setIsOrdersOpen(false)} />}
      {isSettingsOpen && <StoreSettingsDrawer
        storeName={editableStoreName}
        storeLogo={storeLogo}
        title={isSettingsHome ? 'Seaded' : activeSettingsSection.label}
        section={isSettingsHome ? 'home' : settingsSection}
        onBack={isSettingsHome ? undefined : () => settingsSection === 'payouts' ? setSettingsSection('payments') : setIsSettingsHome(true)}
        backLabel={settingsSection === 'payouts' ? 'Tagasi maksete juurde' : 'Kõik seaded'}
        parentLabel={settingsSection === 'payouts' ? 'Maksed' : 'Seaded'}
        onClose={() => { setIsSettingsOpen(false); setIsSettingsHome(true) }}
        onCompositionStart={() => { settingsCompositionRef.current = true }}
        onCompositionEnd={() => { settingsCompositionRef.current = false; setSettingsCompositionRevision((revision) => revision + 1) }}
        saveAction={(hasUnsavedSettings || settingsSaveStatus === 'saving' || settingsSaveStatus === 'saved') ? <button className={`settings-save-button is-${settingsSaveStatus}${hasUnsavedSettings ? ' has-changes' : ''}`} type="button" disabled={!hasUnsavedSettings || settingsSaveStatus === 'saving' || isSellerSaving || isTermsSaving || Boolean(dispatchTimeError)} onClick={saveSettings}>
              {settingsSaveStatus === 'saving' ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.35-5.65"/></svg> : settingsSaveStatus === 'saved' && !hasUnsavedSettings ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg> : null}
              <span>{settingsSaveStatus === 'saving' ? 'Salvestan…' : settingsSaveStatus === 'saved' && !hasUnsavedSettings ? 'Salvestatud' : 'Salvesta'}</span>
            </button> : undefined}
      >
          {isSettingsHome ? <div className="settings-home">
            <div>{onContinueSetup && <button type="button" data-section="setup" disabled={!persistedProducts.length || isEditOpen || isSetupContinuationBusy} onClick={() => void continueProductOnboarding()}>
              <span className="settings-home__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></span>
              <strong>{isSetupContinuationBusy ? 'Salvestan…' : 'Jätka poe seadistamist'}</strong>
              <svg className="settings-home__arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
            </button>}</div>
            {[...new Set(availableSettingsSections.map((section) => section.group))].map((group) => <section className="settings-home__group" key={group} aria-label={group}>
              <h3>{group}</h3>
              {availableSettingsSections.filter((section) => section.group === group).map((section) => {
              const status = settingsSectionStatus(section.id)
              return <button type="button" data-section={section.id} aria-label={section.label} aria-describedby={`settings-nav-description-${section.id}${status ? ` settings-nav-status-${section.id}` : ''}`} onClick={() => { setSettingsSection(section.id); setIsSettingsHome(false) }} key={section.id}>
                <span className="settings-home__icon"><SettingsSectionIcon section={section.id} /></span>
                <span className="settings-home__copy"><strong>{section.label}</strong><small id={`settings-nav-description-${section.id}`}>{section.description}</small></span>
                {status && <em id={`settings-nav-status-${section.id}`}>{status}</em>}
                <svg className="settings-home__arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
              </button>
            })}</section>)}
            <div className="settings-home__tools">
              {storeId && storeSlug && isLoggedIn && !adminShowcaseMode && <button type="button" data-section="qr" aria-haspopup="dialog" onClick={() => setIsStoreQrOpen(true)}>
                <span className="settings-home__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h-2zM21 15v6h-6M3 12h6M12 3v6M12 15v6M15 12h6" /></svg></span>
                <strong>QR-kood</strong>
                <svg className="settings-home__arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
              </button>}
              {support && isLoggedIn && !adminShowcaseMode && <button type="button" data-section="support" aria-haspopup="dialog" onClick={() => { setIsSettingsOpen(false); support.openSupport() }}>
                <span className="settings-home__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.5h14v10H9l-4 3v-13Z" /><path d="M9 9h6M9 12h4" /></svg></span>
                <strong>Abi ja tugi</strong>
                {support.unread > 0 && <em>{support.unread} lugemata</em>}
                <svg className="settings-home__arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
              </button>}
            </div>
          </div> : null}
          {!isSettingsHome && settingsSection === 'store' && <div className="settings-panel settings-store">
            {accountEmailNotice}
            {showSetupProgress && <div className={`settings-onboarding${isSetupChecklistOpen ? ' is-open' : ''}`}>
              <button className="settings-onboarding__summary" type="button" aria-expanded={isSetupChecklistOpen} onClick={() => setIsSetupChecklistOpen((open) => !open)}>
                <span><strong>Poe seadistus</strong><small>{completedSetupSteps}/{setupChecklist.length} tehtud</small></span>
                <b>{setupProgress}%</b>
                <i><span style={{ width: `${setupProgress}%` }} /></i>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 10 4 4 4-4" /></svg>
              </button>
              {isSetupChecklistOpen && <div className="settings-onboarding__list">
                {[...setupChecklist].sort((first, second) => Number(first.done) - Number(second.done)).map((item) => <button type="button" className={item.done ? 'is-done' : 'is-next'} onClick={() => !item.done && openSetupItem(item)} key={item.id}>
                  <i>{item.done ? '✓' : ''}</i><span>{item.label}{!item.done && <small>Järgmine samm</small>}</span>{!item.done && <b>Alusta <span aria-hidden="true">→</span></b>}
                </button>)}
              </div>}
            </div>}
            <div className={`settings-store-presence${isStoreVisible ? ' is-public' : ''}`}>
              {!adminShowcaseMode && !onContinueSetup && <label className="settings-toggle settings-visibility"><span><strong>{isStoreVisible ? 'Pood on avalik' : 'Pood on peidetud'}</strong><small>{isPublicationBusy ? 'Muudan poe nähtavust…' : isStoreVisible ? 'Kliendid saavad sinu poodi külastada' : sellerDetailsComplete ? 'Külastajad näevad sulgemisteadet' : 'Lisa enne avaldamist müüja andmed'}</small></span><input type="checkbox" aria-label="Pood on avalik" checked={isStoreVisible} disabled={isPublicationBusy} onChange={(event) => void changeStorePublication(event.target.checked)} /><i /></label>}
              <div className="settings-store-address">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2" /></svg>
                <span><strong title={storePublicUrl}>{storePublicUrl}</strong></span>
                <button type="button" onClick={copyStoreUrl} aria-label={`Kopeeri poe aadress ${storePublicUrl}`} title="Kopeeri poe aadress"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button>
              </div>
            </div>
            <section className="settings-store-section" aria-labelledby="store-content-heading">
              <h3 id="store-content-heading">Poe sisu</h3>
              <div className="settings-fields">
                <label>Poe nimi<input value={editableStoreName} onChange={(event) => setEditableStoreName(event.target.value)} placeholder="Minu pood" /></label>
                <label className="settings-store-description">Poe tutvustus<textarea ref={storeDescriptionInputRef} rows={6} maxLength={600} value={storeDescription} aria-describedby="store-description-note" onChange={(event) => setStoreDescription(event.target.value)} placeholder="Kirjuta lühidalt, mida sinu poest leiab." /></label>
                <div className="settings-store-field-meta"><span id="store-description-note">Kuvatakse poe jaluses</span><span>{storeDescription.length} / 600</span></div>
                <div className="settings-about-image">
                  <span className="settings-section-label">Tutvustuse pilt <small>valikuline</small></span>
                  <div className={`settings-store-image${storeAboutImage ? ' has-image' : ''}`}>
                    <label className="settings-about-image__upload">
                      <span className="settings-about-image__preview">{storeAboutImage ? <img src={storeAboutImage} alt="Tutvustuse pildi eelvaade" /> : <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m5 17 5-5 3 3 2-2 4 4"/><circle cx="16.5" cy="9.5" r="1.5"/></svg>}</span>
                      <span className="settings-about-image__copy"><strong>{storeAboutImage ? 'Vaheta pilti' : 'Lisa pilt'}</strong><small>JPG, PNG või WebP</small></span>
                      <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Tutvustuse pilt" onChange={(event) => { changeStoreAboutImage(event.target.files?.[0]); event.target.value = '' }} />
                    </label>
                    {storeAboutImage && <button className="settings-about-image__remove" type="button" onClick={removeStoreAboutImage} aria-label="Eemalda tutvustuse pilt" title="Eemalda pilt"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></svg></button>}
                  </div>
                </div>
              </div>
            </section>
            <section className="settings-store-section" aria-labelledby="store-contact-heading">
              <h3 id="store-contact-heading">Kontaktid</h3>
              <div className="settings-fields settings-store-contacts"><label>Kontakt-e-post<input type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} placeholder="tere@minupood.ee" /></label><label>Telefon<input type="tel" value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} placeholder="+372 5555 5555" /></label></div>
            </section>
            <section className="settings-store-section settings-store-web" aria-labelledby="store-web-heading">
              <h3 id="store-web-heading">Veebis nähtavus</h3>
              <details className="settings-seo-editor settings-store-disclosure">
                <summary><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg><span><strong>Google ja jagamine</strong><small>Otsingutulemuse pealkiri ja kirjeldus</small></span><svg className="settings-store-disclosure__arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></summary>
                <div className="settings-fields">
                  <p className="settings-store-disclosure__note">Vaikimisi kasutame poe nime ja tutvustust.</p>
                  <label>Otsingu pealkiri<input value={storeSeoTitle} maxLength={70} onChange={(event) => setStoreSeoTitle(event.target.value)} placeholder={`${editableStoreName} – e-pood`} /><small>{(storeSeoTitle || `${editableStoreName} – e-pood`).length}/60 soovituslikku tähemärki</small></label>
                  <label>Meta kirjeldus<textarea rows={3} value={storeSeoDescription} maxLength={200} onChange={(event) => setStoreSeoDescription(event.target.value)} placeholder={storeDescription || `${editableStoreName} e-pood.`} /><small>{(storeSeoDescription || storeDescription).length}/160 soovituslikku tähemärki</small></label>
                  <label>Toodete vaikimisi bränd<input value={productBrand} maxLength={120} onChange={(event) => setProductBrand(event.target.value)} placeholder={editableStoreName} /><small>Kui müüd enda valmistatud tooteid, kasuta oma brändi nime.</small></label>
                  <label>Google Search Console’i kinnituskood<input value={searchConsoleVerification} maxLength={200} onChange={(event) => setSearchConsoleVerification(event.target.value.trim())} placeholder="Google’i HTML tagi content-väärtus" /><small>Valikuline. Kleebi ainult meta tagi content-väärtus.</small></label>
                </div>
              </details>
              <details className="settings-store-disclosure" open={customDomainStatus !== 'idle' || Boolean(customDomainError)}>
                <summary><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18" /></svg><span><strong>Oma domeen</strong><small>{customDomainStatus === 'active' ? customDomain : 'Kasuta poe jaoks oma veebiaadressi'}</small></span><svg className="settings-store-disclosure__arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></summary>
                <div className="settings-domain-flow" data-status={customDomainStatus}>
                  <div className="settings-domain-flow__heading">
                    <span><small>Ühenda domeen, mille oled ostnud Zone’ist, Veebimajutusest või mujalt.</small></span>
                    {customDomainStatus !== 'idle' && <b>{customDomainStatus === 'pending_dns' ? 'Ootan DNS-i' : customDomainStatus === 'verifying' ? 'HTTPS loomisel' : customDomainStatus === 'active' ? 'Ühendatud' : 'Vajab tähelepanu'}</b>}
                  </div>
                  {customDomainStatus === 'idle' && <div className="settings-domain-connect">
                    <div className="settings-domain-flow__start">
                      <label>Sinu olemasolev domeen<input value={customDomain} onChange={(event) => { setCustomDomain(event.target.value); setCustomDomainError('') }} onKeyDown={(event) => event.key === 'Enter' && startCustomDomainConnection()} placeholder="www.sinupood.ee" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
                      {customDomainError && <p role="alert">{customDomainError}</p>}
                      <button type="button" disabled={isCustomDomainBusy} onClick={() => void startCustomDomainConnection()}>{isCustomDomainBusy ? 'Lisan domeeni…' : 'Alusta ühendamist'} <span>→</span></button>
                      <small>Domeen jääb sinu praeguse registripidaja juurde. Poeruum annab järgmises sammus vajaliku DNS-kirje.</small>
                    </div>
                  </div>}

                  {customDomainRecord && customDomainStatus !== 'active' && <div className="settings-domain-connect">
                    <div className="settings-domain-flow__steps" aria-label="Domeeni ühendamise edenemine">
                      <span className="is-done"><i>1</i><small>Domeen</small></span>
                      <span className={customDomainStatus === 'pending_dns' ? 'is-active' : 'is-done'}><i>2</i><small>DNS</small></span>
                      <span className={customDomainStatus === 'verifying' ? 'is-active' : ''}><i>3</i><small>HTTPS</small></span>
                    </div>
                    {customDomainRecord.dnsRecord && <div className="settings-domain-flow__dns">
                      <div className="settings-domain-flow__intro"><span>2</span><p><strong>Lisa domeenihalduris järgmine DNS-kirje</strong><small>Ava teenus, kust domeeni ostsid, ja sisesta täpselt need väärtused.</small></p></div>
                      <div className="settings-domain-record"><b>{customDomainRecord.dnsRecord.type}</b><span><small>Nimi / host</small><code>{customDomainRecord.dnsRecord.name}</code></span><span><small>Väärtus</small><code>{customDomainRecord.dnsRecord.value}</code></span><button type="button" onClick={() => copyDomainRecord(customDomainRecord.dnsRecord!.value)} aria-label="Kopeeri DNS-kirje väärtus"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button></div>
                      <p className="settings-domain-flow__notice"><span>i</span>Ära muuda MX-kirjeid ega nimeservereid. DNS-i levimine võib võtta mõnest minutist kuni 48 tunnini.</p>
                      {customDomainStatus === 'verifying' && <div className="settings-domain-flow__checking" role="status"><i /><strong>DNS on leitud</strong><p>Render loob domeenile turvalist HTTPS-sertifikaati.</p><small>Kontrollime olekut automaatselt iga 15 sekundi järel.</small></div>}
                      <div className="settings-domain-flow__actions"><button type="button" disabled={isCustomDomainBusy} onClick={() => void removeCustomDomain()}>Eemalda</button><button type="button" disabled={isCustomDomainBusy} onClick={() => void refreshCustomDomain(true)}>{isCustomDomainBusy ? 'Kontrollin…' : 'Kontrolli ühendust'} <span>→</span></button></div>
                    </div>}
                    {customDomainError && <p className="settings-domain-error" role="alert">{customDomainError}</p>}
                    {customDomainStatus === 'error' && <div className="settings-domain-flow__actions"><button type="button" disabled={isCustomDomainBusy} onClick={() => void removeCustomDomain()}>Eemalda</button><button type="button" disabled={isCustomDomainBusy} onClick={() => void startCustomDomainConnection()}>Proovi uuesti <span>→</span></button></div>}
                  </div>}

                  {customDomainStatus === 'active' && <div className="settings-domain-flow__connected">
                    <div className="settings-domain-connected__summary">
                      <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg></span>
                      <div><small>DNS JA HTTPS AKTIIVSED</small><strong>{customDomain}</strong><p>Domeen suunab turvaliselt sinu Poeruumi poodi.</p></div>
                    </div>
                    <a className="settings-domain-open" href={`https://${customDomain}`} target="_blank" rel="noreferrer">Ava pood <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5M19 5l-9 9"/><path d="M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg></a>
                    {customDomainError && <p className="settings-domain-error" role="alert">{customDomainError}</p>}
                    <button className="settings-domain-remove" type="button" disabled={isCustomDomainBusy} onClick={() => void removeCustomDomain()}>{isCustomDomainBusy ? 'Eemaldan…' : 'Eemalda ühendus'}</button>
                  </div>}
                </div>
              </details>
            </section>
          </div>}
          {!isSettingsHome && settingsSection === 'directory' && merchantMode && !adminShowcaseMode && <StoreDirectorySettings
            storeName={editableStoreName} logo={storeLogo} cover={directoryCover}
            productImage={displayProducts.find((product) => product.searchVisible !== false && product.image)?.image}
            description={directoryDescription} storeDescription={storeDescription} published={isStoreVisible}
            visible={directoryVisible} onVisibilityChange={setDirectoryVisible}
            onDescriptionChange={setDirectoryDescription} onCoverChange={changeDirectoryCover} onCoverRemove={removeDirectoryCover}
          />}
          {!isSettingsHome && settingsSection === 'appearance' && <div className="settings-panel appearance-panel">
            <div className="settings-logo">
              <span className="settings-section-label">Poe logo</span>
              <div>
                <label className="settings-logo__upload">
                  <span className="settings-logo__preview">{storeLogo ? <img src={storeLogo} alt="Poe logo eelvaade" /> : <b>{storeInitial}</b>}</span>
                  <span className="settings-logo__copy"><strong>{storeLogo ? 'Vaheta logo' : 'Lisa logo'}</strong><small>PNG, JPG, WebP või SVG</small></span>
                  <span className="settings-logo__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5M8 9l4-4 4 4"/><path d="M5 14v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4"/></svg></span>
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(event) => { changeStoreLogo(event.target.files?.[0]); event.target.value = '' }} />
                </label>
                {storeLogo && <button className="settings-logo__remove" type="button" onClick={removeStoreLogo} aria-label="Eemalda poe logo">×</button>}
              </div>
            </div>
            <div className="settings-theme">
              <span>Kujundus</span>
              <div>{([
                ['midnight', 'Öö'], ['paper', 'Paber'], ['pop', 'Popp'],
              ] as Array<[StoreTheme, string]>).map(([id, label]) => <button type="button" aria-pressed={storeTheme === id} className={`settings-theme__choice settings-theme__choice--${id}${storeTheme === id ? ' is-selected' : ''}`} onClick={() => setStoreTheme(id)} key={id}>
                <span className="settings-theme__preview">{displayProducts.find((product) => product.image)?.image && <img src={displayProducts.find((product) => product.image)!.image} alt="" loading="lazy" />}<i /><em>{storeInitial}</em><b>32 €</b></span>
                <span className="settings-theme__meta"><strong>{label}</strong></span>
                <span className="settings-theme__check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m6 12 4 4 8-9" /></svg></span>
              </button>)}</div>
            </div>
            <div className="settings-accent">
              <span className="settings-section-label">Aktsentvärv</span>
              <div className="settings-accent__choices">
                {ACCENT_PRESETS.map((color) => <button type="button" className={storeAccent.toLowerCase() === color ? 'is-selected' : ''} style={{ backgroundColor: color }} aria-label={`Vali aktsentvärv ${color}`} aria-pressed={storeAccent.toLowerCase() === color} onClick={() => setStoreAccent(color)} key={color}><span>✓</span></button>)}
                <label className="settings-accent__custom" aria-label="Vali oma aktsentvärv">
                  <input type="color" value={storeAccent} onChange={(event) => setStoreAccent(event.target.value)} />
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>
                </label>
              </div>
              <div className="settings-accent__preview" data-size={buyButtonSize}><span>Osta <strong>32 €</strong></span><small>{storeAccent.toUpperCase()}</small></div>
              <div className="settings-buy-size">
                <span><strong>Ostunupu suurus</strong></span>
                <div role="group" aria-label="Osta nupu suurus">
                  {([['small', 'Väike'], ['medium', 'Tavaline'], ['large', 'Suur']] as Array<[BuyButtonSize, string]>).map(([size, label]) => <button type="button" className={buyButtonSize === size ? 'is-selected' : ''} aria-pressed={buyButtonSize === size} onClick={() => setBuyButtonSize(size)} key={size}>{label}</button>)}
                </div>
              </div>
            </div>
            <div className="settings-sale-style">
              <span className="settings-section-label">Soodushinna stiil</span>
              <div>{([
                ['quirky', 'Soodukas', 'Soodukas'],
                ['classic', 'Klassikaline', '−30%'],
                ['price', 'Hinnasilt', '18 €|12 €'],
                ['elegant', 'Elegantne', 'Eripakkumine'],
                ['minimal', 'Minimalistlik', 'Soodus · −30%'],
              ] as Array<[SaleBadgeStyle, string, string]>).map(([style, label, preview]) => <button type="button" className={saleBadgeStyle === style ? 'is-selected' : ''} aria-pressed={saleBadgeStyle === style} onClick={() => setSaleBadgeStyle(style)} key={style}>
                <span className={`settings-sale-style__preview is-${style}`}>{style === 'price' ? <><s>18 €</s><b>12 €</b></> : preview.split('\n').map((line) => <i key={line}>{line}</i>)}</span>
                <strong>{label}</strong>
                <em aria-hidden="true">✓</em>
              </button>)}</div>
            </div>
            <div className={`settings-announcement${announcementEnabled ? ' is-enabled' : ''}`}>
              <label className="settings-toggle"><span><strong>Liikuv teateriba</strong><small>Kuvatakse poe päise all</small></span><input type="checkbox" checked={announcementEnabled} onChange={(event) => setAnnouncementEnabled(event.target.checked)} /><i /></label>
              {announcementEnabled && <div className="settings-announcement__content">
                <div className="settings-announcement__preview" style={{ '--announcement-bg': announcementBackground, '--announcement-color': announcementColor } as CSSProperties}>{announcementTrack}</div>
                <label>Teade<input value={announcementText} maxLength={120} onChange={(event) => setAnnouncementText(event.target.value)} placeholder="Tasuta tarne alates 50 €" /></label>
                <label>Link <small>valikuline</small><input type="url" value={announcementLink} onChange={(event) => setAnnouncementLink(event.target.value)} placeholder="https://minupood.ee/pakkumine" /></label>
                <div className="settings-announcement__option"><span>Kiirus</span><div>{([['slow', 'Aeglane'], ['normal', 'Tavaline'], ['fast', 'Kiire']] as Array<[AnnouncementSpeed, string]>).map(([speed, label]) => <button type="button" className={announcementSpeed === speed ? 'is-selected' : ''} aria-pressed={announcementSpeed === speed} onClick={() => setAnnouncementSpeed(speed)} key={speed}>{label}</button>)}</div></div>
                <div className="settings-announcement__option is-direction"><span>Suund</span><div>{([['left', '← Vasakule'], ['right', 'Paremale →']] as Array<[AnnouncementDirection, string]>).map(([direction, label]) => <button type="button" className={announcementDirection === direction ? 'is-selected' : ''} aria-pressed={announcementDirection === direction} onClick={() => setAnnouncementDirection(direction)} key={direction}>{label}</button>)}</div></div>
                <div className="settings-announcement__colors"><span>Värvid</span><div><label aria-label="Teateriba taustavärv"><input type="color" value={announcementBackground} onChange={(event) => setAnnouncementBackground(event.target.value)} /><i style={{ background: announcementBackground }} /></label><label aria-label="Teateriba tekstivärv"><input type="color" value={announcementColor} onChange={(event) => setAnnouncementColor(event.target.value)} /><i style={{ background: announcementColor }} /></label></div></div>
              </div>}
            </div>
            <label className="settings-toggle"><span><strong>Automaatne vahetamine</strong><small>Vahetab tegevuseta olekus tooteid, ühe toote korral selle pilte</small></span><input type="checkbox" checked={autoSwipeEnabled} onChange={(event) => setAutoSwipeEnabled(event.target.checked)} /><i /></label>
            <fieldset disabled={!autoSwipeEnabled}>
              <label>Käivitub pärast<select value={autoSwipeDelay} onChange={(event) => setAutoSwipeDelay(Number(event.target.value))}><option value="15">15 sekundit</option><option value="30">30 sekundit</option><option value="60">1 minut</option></select></label>
              <label>Vahetamise kiirus<select value={autoSwipeSpeed} onChange={(event) => setAutoSwipeSpeed(Number(event.target.value))}><option value="5">5 sekundit</option><option value="10">10 sekundit</option><option value="15">15 sekundit</option></select></label>
            </fieldset>
          </div>}
          {!isSettingsHome && settingsSection === 'payments' && <div className="settings-panel payments-panel">
            {accountEmailNotice}
            {needsPayoutConfirmation ? <div className="settings-payment-requirement" role="alert"><div><strong>Kinnita ettevõtluskonto kasutamine</strong><p>Märgi müüja andmetes, et kasutad enda aktiivset ettevõtluskontot ja suunad Stripe’i väljamaksed sellele.</p><button type="button" className="settings-secondary-action" onClick={() => setSettingsSection('business')}>Ava müüja andmed</button></div></div>
              : paymentSetupError && <div className="settings-payment-requirement" role="alert"><div><strong>Maksed vajavad andmete parandamist</strong><p>{paymentSetupError}</p></div></div>}
            <section className="settings-payment-card" aria-labelledby="settings-payments-title">
              <div className="settings-payment-card__provider">
                <img src="/images/stripe-wordmark.svg" width="72" height="30" alt="Stripe" />
                <span className={`settings-payment-card__status${paymentNeedsAttention ? ' is-warning' : showActivePayments ? '' : ' is-pending'}`}>
                  {showActivePayments && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12 4 4 8-9" /></svg>}
                  {activePaymentProvider !== 'stripe' ? 'Ühendamata' : paymentNeedsAttention ? 'Vajab tegevust' : showActivePayments ? 'Ühendatud' : 'Kontrollimisel'}
                </span>
              </div>
              <div className="settings-payment-card__overview">
                <h3 id="settings-payments-title">{showActivePayments ? 'Maksed on aktiivsed' : paymentNeedsAttention ? 'Täienda maksete andmeid' : activePaymentProvider === 'stripe' ? 'Maksete seadistus' : 'Ühenda poe maksed'}</h3>
                <p>{showActivePayments ? 'Kliendid saavad ostude eest tasuda sinu poes.' : paymentNeedsAttention ? 'Vaata allpool, millised andmed vajavad kinnitamist.' : activePaymentProvider === 'stripe' ? 'Makseid saab vastu võtta pärast andmete kinnitamist.' : 'Stripe võimaldab klientidel sinu poes turvaliselt maksta.'}</p>
              </div>
              <div className="settings-payment-card__methods">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M3 10h18M7 15h3" /></svg>
                <span>Kaart <span aria-hidden="true">·</span> Apple Pay <span aria-hidden="true">·</span> Google Pay</span>
              </div>
              {merchantMode && storeId && sellerTypeLocked && <button className="settings-payment-card__manage" type="button" onClick={() => setSettingsSection('payouts')}>
                <span>Väljamaksed<small>Saldo, graafik ja ajalugu</small></span>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
              </button>}
              {showActivePayments && <button className="settings-payment-card__manage" type="button" onClick={() => onConnectPaymentProvider ? onConnectPaymentProvider('stripe', 'management') : setAuthToast('Stripe’i andmete haldamine on saadaval kaupmehe vaates')}>
                <span>Stripe’i konto<small>Ettevõte ja pangakonto</small></span>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10" /></svg>
              </button>}
              {activePaymentProvider !== 'stripe' && <button className="settings-payment-card__manage" type="button" onClick={() => onConnectPaymentProvider ? onConnectPaymentProvider('stripe') : setAuthToast('Makseteenuse ühendamine on saadaval kaupmehe vaates')}>
                <span>Ühenda Stripe<small>Seadista maksed Stripe’is</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10" /></svg>
              </button>}
            </section>
            {stripeActionRequired && <div className="settings-payment-requirement" role="alert">
              <span aria-hidden="true">!</span>
              <div>
                <strong>{stripeIssueCopies.length ? 'Kontrolli andmeid' : 'Maksete jätkamiseks kinnita müüja andmed'}</strong>
                {stripeIssueCopies.length ? <ul>{stripeIssueCopies.map((issue, index) => <li key={`${issue.title}-${index}`}><b>{issue.title}</b><small>{issue.detail}</small></li>)}</ul> : <p>{stripePaymentsRestricted
                  ? 'Maksed ja väljamaksed on andmete kinnitamiseni piiratud.'
                  : stripeRequirementDeadline
                    ? `Kinnita andmed enne ${stripeRequirementDeadline}.`
                    : 'Ava vorm ja kinnita küsitud andmed.'}</p>}
                {stripeIssueCopies.length > 0 && <p>{stripePaymentsRestricted
                  ? 'Maksed ja väljamaksed on kuni parandatud andmete kinnitamiseni piiratud.'
                  : stripeRequirementDeadline
                    ? `Paranda andmed enne ${stripeRequirementDeadline}.`
                    : 'Ava allolevast nupust turvaline Stripe’i vorm ja esita parandatud andmed.'}</p>}
              </div>
            </div>}
            {!stripeActionRequired && stripeRequirements?.pendingVerification && <div className="settings-payment-requirement is-reviewing" role="status">
              <span aria-hidden="true">✓</span>
              <div><strong>Andmeid kontrollitakse</strong></div>
            </div>}
            {activePaymentProvider === 'stripe' && !showActivePayments && <button className={`settings-secondary-action${stripeActionRequired ? ' is-warning' : ''}`} type="button" onClick={() => onConnectPaymentProvider ? onConnectPaymentProvider('stripe', stripeActionRequired ? 'requirements' : 'management') : setAuthToast('Stripe’i andmete haldamine on saadaval kaupmehe vaates')}>
              <span>{stripeManagementLabel}</span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
            </button>}
            {activePaymentProvider === 'stripe' && stripeActionRequired && <button className="settings-secondary-action" type="button" onClick={() => onConnectPaymentProvider ? onConnectPaymentProvider('stripe', 'management') : setAuthToast('Stripe’i andmete haldamine on saadaval kaupmehe vaates')}>
              <span>Halda Stripe’i kontot</span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
            </button>}
          </div>}
          {!isSettingsHome && settingsSection === 'payouts' && merchantMode && storeId && sellerTypeLocked && <Suspense fallback={<p role="status">Laadin väljamakseid…</p>}><StorePayouts key={storeId} storeId={storeId} /></Suspense>}
          {!isSettingsHome && settingsSection === 'delivery' && <div className="settings-panel delivery-panel">
            <div className="settings-dispatch">
              <div className="settings-dispatch__row">
                <label className="settings-delivery-name" htmlFor="dispatch-time-enabled">Väljasaatmine</label>
                {dispatchTime.enabled && <div className="settings-dispatch-time" role="group" aria-label="Väljasaatmise ajavahemik" aria-describedby={dispatchTimeError ? 'dispatch-time-error' : undefined}>
                  <input aria-label="Alates" type="number" inputMode="numeric" min="1" step="1" placeholder="1" value={dispatchTime.min ?? ''} aria-invalid={Boolean(dispatchTimeError)} onChange={(event) => setDeliverySettings((current) => ({ ...current, dispatchTime: { ...dispatchTime, min: event.target.value === '' ? null : event.target.valueAsNumber } }))} />
                  <span aria-hidden="true">–</span>
                  <input aria-label="Kuni" type="number" inputMode="numeric" min="1" step="1" placeholder="2" value={dispatchTime.max ?? ''} aria-invalid={Boolean(dispatchTimeError)} onChange={(event) => setDeliverySettings((current) => ({ ...current, dispatchTime: { ...dispatchTime, max: event.target.value === '' ? null : event.target.valueAsNumber } }))} />
                  <select aria-label="Ühik" value={dispatchTime.unit} onChange={(event) => setDeliverySettings((current) => ({ ...current, dispatchTime: { ...dispatchTime, unit: event.target.value as DispatchTime['unit'] } }))}><option value="business_days">tööpäeva</option><option value="weeks">nädalat</option></select>
                </div>}
                <label className="settings-toggle settings-delivery-switch"><input id="dispatch-time-enabled" aria-label="Näita väljasaatmise aega" type="checkbox" checked={dispatchTime.enabled} onChange={(event) => setDeliverySettings((current) => ({ ...current, dispatchTime: { ...dispatchTime, enabled: event.target.checked } }))} /><i aria-hidden="true" /></label>
              </div>
              {dispatchTime.enabled && dispatchTimeError && <small id="dispatch-time-error" className="settings-dispatch-error" role="alert">{dispatchTimeError}</small>}
            </div>
            <section className="settings-delivery-methods" aria-labelledby="parcel-methods-title">
              <h3 id="parcel-methods-title" className="settings-group-title"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M4 10h16M12 3v18M8 6v1m8-1v1M8 14v3m8-3v3" /></svg>Pakiautomaadid</h3>
              <div className="settings-delivery-list">
                {SHIPPING_PROVIDERS.map((provider) => {
                  const providerSettings = deliverySettings.parcelProviders[provider]
                  const otherParcelProviderEnabled = SHIPPING_PROVIDERS.some((item) => item !== provider && deliverySettings.parcelProviders[item].enabled)
                  return <div className={`settings-delivery-row${providerSettings.enabled ? '' : ' is-off'}`} key={provider}>
                    <label className="settings-delivery-name" htmlFor={`delivery-${provider}`}>{SHIPPING_PROVIDER_LABELS[provider]}</label>
                    <label className="settings-delivery-money"><input aria-label={`${SHIPPING_PROVIDER_LABELS[provider]} tarne hind`} type="number" inputMode="decimal" min="0" step="0.1" disabled={!providerSettings.enabled} value={providerSettings.price} onChange={(event) => setDeliverySettings((current) => ({ ...current, parcelProviders: { ...current.parcelProviders, [provider]: { ...current.parcelProviders[provider], price: Number(event.target.value) } } }))} /><span aria-hidden="true">€</span></label>
                    <label className="settings-toggle settings-delivery-switch"><input id={`delivery-${provider}`} aria-label={`${SHIPPING_PROVIDER_LABELS[provider]} pakiautomaat`} type="checkbox" checked={providerSettings.enabled} disabled={providerSettings.enabled && !otherParcelProviderEnabled && !deliverySettings.courierEnabled && !deliverySettings.pickupEnabled} onChange={(event) => setDeliverySettings((current) => ({ ...current, parcelProviders: { ...current.parcelProviders, [provider]: { ...current.parcelProviders[provider], enabled: event.target.checked } } }))} /><i aria-hidden="true" /></label>
                  </div>
                })}
              </div>
              <div className="settings-delivery-list settings-delivery-list--other">
                <div className={`settings-delivery-row${deliverySettings.courierEnabled ? '' : ' is-off'}`}>
                  <label className="settings-delivery-name" htmlFor="delivery-courier"><SettingsSectionIcon section="delivery" />Kuller</label>
                  <label className="settings-delivery-money"><input aria-label="Kulleri tarne hind" type="number" inputMode="decimal" min="0" step="0.1" disabled={!deliverySettings.courierEnabled} value={deliverySettings.courierPrice} onChange={(event) => setDeliverySettings((current) => ({ ...current, courierPrice: Number(event.target.value) }))} /><span aria-hidden="true">€</span></label>
                  <label className="settings-toggle settings-delivery-switch"><input id="delivery-courier" aria-label="Kuller" type="checkbox" checked={deliverySettings.courierEnabled} disabled={deliverySettings.courierEnabled && !SHIPPING_PROVIDERS.some((provider) => deliverySettings.parcelProviders[provider].enabled) && !deliverySettings.pickupEnabled} onChange={(event) => setDeliverySettings((current) => ({ ...current, courierEnabled: event.target.checked }))} /><i aria-hidden="true" /></label>
                </div>
                <div className={`settings-delivery-row${deliverySettings.pickupEnabled ? '' : ' is-off'}`}>
                  <label className="settings-delivery-name" htmlFor="delivery-pickup"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" /></svg>Tulen ise järele</label>
                  <span className="settings-delivery-free">0 €</span>
                  <label className="settings-toggle settings-delivery-switch"><input id="delivery-pickup" aria-label="Tulen ise järele" type="checkbox" checked={deliverySettings.pickupEnabled} disabled={deliverySettings.pickupEnabled && !SHIPPING_PROVIDERS.some((provider) => deliverySettings.parcelProviders[provider].enabled) && !deliverySettings.courierEnabled} onChange={(event) => setDeliverySettings((current) => ({ ...current, pickupEnabled: event.target.checked }))} /><i aria-hidden="true" /></label>
                </div>
                {deliverySettings.pickupEnabled && <label className="settings-delivery-address">Järeletulemise aadress<input autoComplete="street-address" value={deliverySettings.pickupAddress} onChange={(event) => setDeliverySettings((current) => ({ ...current, pickupAddress: event.target.value }))} /></label>}
              </div>
            </section>
            <div className="settings-delivery-threshold">
              <label className="settings-delivery-name" htmlFor="free-shipping-from">Tasuta tarne alates</label>
              <div className="settings-delivery-money"><input id="free-shipping-from" type="number" inputMode="decimal" min="0" placeholder="—" aria-describedby="free-shipping-note" title="Jäta tühjaks, kui tasuta tarne piiri pole." value={deliverySettings.freeShippingFrom || ''} onChange={(event) => setDeliverySettings((current) => ({ ...current, freeShippingFrom: Number(event.target.value) }))} /><span aria-hidden="true">€</span></div>
              <small id="free-shipping-note" className="settings-visually-hidden">Jäta tühjaks, kui tasuta tarne piiri pole.</small>
            </div>
          </div>}
          {!isSettingsHome && settingsSection === 'business' && <div className="settings-panel business-panel">
            <StoreSellerSettings value={{ sellerType, sellerFirstName, sellerLastName, entrepreneurPayoutConfirmed, entrepreneurPayoutAdminException, businessName, registryCode, businessAddress, contactEmail, vatRegistered, vatNumber }}
              linked={sellerTypeLocked} onSave={saveSellerDetails}
              onManageStripe={onConnectPaymentProvider ? () => onConnectPaymentProvider('stripe', 'management') : undefined}
              onSupport={support ? () => support.openSupport() : undefined} />
          </div>}
          {!isSettingsHome && settingsSection === 'terms' && <div className="settings-panel"><StoreTermsSettings returnsText={returnsText} contactEmail={displayedContactEmail} onSave={saveReturnsText} /></div>}
          {!isSettingsHome && settingsSection === 'links' && <div className="settings-panel">
            <p className="settings-intro">Lisa lingid, mida näitame sinu poe jaluses.</p>
            <div className="settings-fields settings-social">
              <label className={`settings-social-card is-instagram${instagramUrl.trim() ? ' has-value' : ''}`}>
                <span className="settings-social-card__brand"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" className="social-dot"/></svg></span>
                <span className="settings-social-card__field"><strong>Instagram</strong><input type="url" value={instagramUrl} onChange={(event) => setInstagramUrl(event.target.value)} placeholder="instagram.com/minupood" /></span>
                <i aria-hidden="true">✓</i>
              </label>
              <label className={`settings-social-card is-facebook${facebookUrl.trim() ? ' has-value' : ''}`}>
                <span className="settings-social-card__brand"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 21v-8h3l.5-3H14V8.5c0-1 .4-1.5 1.7-1.5H18V4.2c-.7-.1-1.7-.2-2.8-.2C12.5 4 11 5.6 11 8.3V10H8v3h3v8"/></svg></span>
                <span className="settings-social-card__field"><strong>Facebook</strong><input type="url" value={facebookUrl} onChange={(event) => setFacebookUrl(event.target.value)} placeholder="facebook.com/minupood" /></span>
                <i aria-hidden="true">✓</i>
              </label>
              <label className={`settings-social-card is-tiktok${tiktokUrl.trim() ? ' has-value' : ''}`}>
                <span className="settings-social-card__brand"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4v10.3a4.2 4.2 0 1 1-3.3-4.1"/><path d="M14 4c.5 2.7 2.1 4.3 4.8 4.8"/></svg></span>
                <span className="settings-social-card__field"><strong>TikTok</strong><input type="url" value={tiktokUrl} onChange={(event) => setTiktokUrl(event.target.value)} placeholder="tiktok.com/@minupood" /></span>
                <i aria-hidden="true">✓</i>
              </label>
            </div>
          </div>}
          {!isSettingsHome && settingsSection === 'notifications' && <div className="settings-panel">
            <h3 className="settings-group-title">Müüja teavitused</h3>
            <div className="settings-fields"><label>Tellimuste e-post<input type="email" value={orderNotificationEmail} onChange={(event) => setOrderNotificationEmail(event.target.value)} placeholder={contactEmail || 'tellimused@minupood.ee'} /></label></div>
            <label className="settings-toggle"><span><strong>Uue tellimuse teavitus</strong><small>Saadame müüjale kohe e-kirja</small></span><input type="checkbox" checked={sellerNotifications} onChange={(event) => setSellerNotifications(event.target.checked)} /><i /></label>
            <details className="settings-disclosure"><summary>Ostja teavitused <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></summary><div><p>Ostja saab pärast edukat makset tellimuse kinnituse ja PDF-arve. Tagastatud makse kohta saadetakse kreeditarve.</p></div></details>
          </div>}
          {!isSettingsHome && settingsSection === 'billing' && <div className="settings-panel billing-panel">
            {isBillingDelinquent && <div className={`billing-alert${isBillingGraceActive ? '' : ' is-expired'}`} role="alert">
              <span aria-hidden="true">!</span>
              <div>
                <strong>{isBillingGraceActive ? 'Kindla paketi makse ebaõnnestus' : 'Kindla paketi armuaeg lõppes'}</strong>
                <p>{isBillingGraceActive
                  ? `0% müügitasu kehtib veel ${billingGraceHoursLeft > 24 ? `${Math.ceil(billingGraceHoursLeft / 24)} päeva` : `${billingGraceHoursLeft} tundi`}${billingGraceLabel ? `, kuni ${billingGraceLabel}` : ''}. Paranda makse, et Kindel pakett jätkuks.`
                  : 'Pood jääb avatuks ja uutele müükidele rakendub Paindliku paketi tasu. Paketi olek uueneb automaatselt.'}</p>
                {isBillingGraceActive && <button type="button" disabled={isBillingPortalBusy} onClick={() => void manageBilling()}>
                  {isBillingPortalBusy ? 'Avan…' : 'Paranda makse'}
                </button>}
              </div>
            </div>}
            {!isBillingDelinquent && billingPlan === 'flexible' && billingDowngradedAt && <div className="billing-alert is-resolved" role="status">
              <span aria-hidden="true">✓</span>
              <div><strong>Paindlik pakett on aktiivne</strong><p>Kindla paketi makse ei õnnestunud armuaja jooksul. Pood jäi avatuks ja tasumata kuuarve tühistati.</p></div>
            </div>}
            <div className="billing-plan-options" role="radiogroup" aria-label="Poeruumi pakett">
              <button type="button" className={billingPlan === 'flexible' ? 'is-selected' : ''} role="radio" aria-checked={billingPlan === 'flexible'} onClick={() => selectBillingPlan('flexible')}>
                <span>PAINDLIK</span><strong>0 € <small>/ kuu</small></strong><p>Teenustasu 4% müügilt + km</p><em>Kuni {formatPricingEuro(PLATFORM_FEE_NET_CAP)} + km ({formatPricingEuro(PLATFORM_FEE_GROSS_CAP)} koos km-ga)</em><b>{billingPlan === 'flexible' ? '✓ Valitud' : 'Vali pakett'}</b>
              </button>
              <button type="button" className={billingPlan === 'fixed' ? 'is-selected' : ''} role="radio" aria-checked={billingPlan === 'fixed'} onClick={() => selectBillingPlan('fixed')}>
                <span>KINDEL · 30 PÄEVA TASUTA</span><strong>{formatPricingEuro(FIXED_PLAN_MONTHLY_FEE)} <small>/ kuu + km</small></strong><p>{formatPricingEuro(FIXED_PLAN_MONTHLY_TOTAL)} kuus koos km-ga</p><em>Esimesed 30 päeva tasuta</em><b>{billingPlan === 'fixed' ? '✓ Valitud' : 'Alusta tasuta'}</b>
              </button>
            </div>
            <div className="billing-current">
              <header><span>{billingMonth}</span><strong>{formatEuro(monthlyPlatformFee)}</strong></header>
              <div className="billing-current__progress"><i style={{ width: `${platformFeeProgress}%` }} /></div>
              <div><span>Toodete müük <strong>{formatEuro(monthlyProductSales)}</strong></span><span>{effectiveBillingPlan === 'fixed' ? isFixedPlanTrialActive ? `${fixedPlanTrialDaysLeft} päeva tasuta` : '0% müügitasu' : remainingPlatformFee > 0 ? `Kuulaeni ${formatEuro(remainingPlatformFee)}` : 'Hinnalagi täis'}</span></div>
              {monthlyPlatformFee > 0 && <small>Netotasu {formatEuro(monthlyPlatformFeeNet)} · käibemaks 24% {formatEuro(monthlyPlatformFeeVat)}</small>}
              <small>{effectiveBillingPlan === 'fixed' ? isFixedPlanTrialActive ? `Prooviperiood lõpeb ${fixedPlanTrialEndLabel}. Seejärel ${formatPricingEuro(FIXED_PLAN_MONTHLY_TOTAL)} kuus koos käibemaksuga.` : 'Kuutasu ei muutu koos müügimahuga.' : remainingPlatformFee === 0 ? 'Sel kuul rohkem Poeruumi tasu ei lisandu.' : 'Tasu uuendatakse pärast iga edukat tellimust.'}</small>
            </div>
            <details className="settings-disclosure"><summary>Tasude arvestus <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></summary><div>
            <div className="billing-rules">
              <div><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12 4 4 8-9" /></svg></span><p><strong>{effectiveBillingPlan === 'fixed' ? 'Müügilt 0% Poeruumile' : 'Tarne ei kuulu arvestusse'}</strong><small>{effectiveBillingPlan === 'fixed' ? 'Müügimahu kasv ei suurenda kuutasu.' : '4% arvutatakse ainult toodete summalt.'}</small></p></div>
              <div><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8H4V4"/><path d="M4.5 8a8 8 0 1 1-.1 7"/></svg></span><p><strong>{effectiveBillingPlan === 'fixed' ? 'Paketti saad vahetada' : 'Tagastuse tasu krediteeritakse'}</strong><small>{effectiveBillingPlan === 'fixed' ? isFixedPlanTrialActive ? 'Prooviperiood algas Kindla paketi esmakordsel valimisel.' : 'Uus valik hakkab kehtima järgmisest arvelduskuust.' : 'Tagastatud toodete müük vähendatakse arvestusest.'}</small></p></div>
              <div><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 8.5c-4.5 0-4.5 7 0 7 3.5 0 4.5-7 7-7 4.5 0 4.5 7 0 7-3.5 0-4.5-7-7-7Z"/></svg></span><p><strong>{effectiveBillingPlan === 'fixed' ? isFixedPlanTrialActive ? '30 päeva tasuta' : 'Kindel kulu iga kuu' : `${formatPricingEuro(PLATFORM_FEE_NET_CAP)} + km hinnalagi`}</strong><small>{effectiveBillingPlan === 'fixed' ? isFixedPlanTrialActive ? `Pärast prooviperioodi on kuutasu ${formatPricingEuro(FIXED_PLAN_MONTHLY_TOTAL)} koos käibemaksuga.` : `Poeruumi kuutasu on ${formatPricingEuro(FIXED_PLAN_MONTHLY_TOTAL)} koos käibemaksuga.` : `Koos käibemaksuga maksimaalselt ${formatPricingEuro(PLATFORM_FEE_GROSS_CAP)} kuus.`}</small></p></div>
            </div>
            <div className="settings-info-note"><span>i</span><p>Stripe’i tegelik maksetöötlustasu ja Poeruumi paketipõhine teenustasu arvestatakse iga tehingu järel sinu väljamaksest maha. Ostjale eraldi maksetasu ei lisandu.</p></div>
            </div></details>
            {(billingPlan === 'fixed' || stripeSubscriptionStatus) && !isBillingDelinquent && <button className="billing-manage-button" type="button" disabled={isBillingPortalBusy} onClick={() => void manageBilling()}>
              {isBillingPortalBusy ? 'Avan Stripe’i…' : 'Halda makseviisi ja arveid'}
            </button>}
            {storeId && <PlatformInvoiceList storeId={storeId} />}
          </div>}
          {!isSettingsHome && settingsSection === 'account' && <div className="settings-panel account-panel">
            {accountEmailNotice}
            <h3 className="settings-group-title">Sisselogimine</h3>
            <div className="account-panel__action account-panel__action--email">
              <span><strong>Sisselogimise e-post</strong><small>{accountEmail || 'Laadin e-posti…'}</small></span>
              <button type="button" onClick={openEmailChange}>Muuda</button>
            </div>
            <div className="account-panel__action">
              <span><strong>Parool</strong></span>
              <button type="button" onClick={openPasswordChange}>Muuda</button>
            </div>
            <div className="account-panel__action">
              <span><strong>Logi sellest seadmest välja</strong><small>Teistes seadmetes jääd sisse logituks.</small></span>
              <button type="button" onClick={logOut}>Logi välja</button>
            </div>
            <div className="account-sessions">
              <span className="account-sessions__label">SESSIOONID</span>
              <div><button type="button" disabled={isSessionActionBusy} onClick={logOutOtherSessions}>Logi teistest seadmetest välja</button><button type="button" disabled={isSessionActionBusy} onClick={logOutEverywhere}>Logi kõikjalt välja</button></div>
            </div>
            <div className="account-danger-zone">
              <h3>Kustuta konto jäädavalt</h3>
              <p>Kustutatakse sinu konto, poe sisu ja üles laaditud pildid. Tellimuste ostja nimi, e-post ja tarneinfo eemaldatakse kohe; isikustamata finantskirjed säilivad kuni seadusest tuleneva tähtaja lõpuni.</p>
              <button type="button" onClick={openAccountDeletion}>Kustuta minu konto</button>
            </div>
          </div>}
      </StoreSettingsDrawer>}
      {isBillingCardOpen && <BillingPlanDialog onClose={() => setIsBillingCardOpen(false)} onConfirm={async (checkoutRequestId) => { const url = await startStripeBillingCheckout(checkoutRequestId); window.location.assign(url) }} />}
      {isEmailChangeOpen && <div className="overlay login-overlay account-subdialog-overlay" onMouseDown={(event) => !isChangingEmail && event.target === event.currentTarget && setIsEmailChangeOpen(false)}>
        <section className="login-sheet password-change-sheet" role="dialog" aria-modal="true" aria-labelledby="email-change-title">
          <ModalCloseButton disabled={isChangingEmail} onClose={() => setIsEmailChangeOpen(false)} />
          <span className="login-sheet__eyebrow">SISSELOGIMISE E-POST</span>
          <h2 id="email-change-title">Muuda e-posti</h2>
          <p className="password-change-sheet__intro">Praegune aadress on <strong>{accountEmail}</strong>. Uus aadress hakkab kehtima pärast kinnitamist.</p>
          <form onSubmit={changeEmail}>
            <label>Uus e-posti aadress<input type="email" value={newAccountEmail} onChange={(event) => { setNewAccountEmail(event.target.value); setEmailChangeError('') }} autoComplete="email" required disabled={isChangingEmail} autoFocus /></label>
            <PasswordInput label="Praegune parool" value={emailChangePassword} onChange={(event) => { setEmailChangePassword(event.target.value); setEmailChangeError('') }} autoComplete="current-password" required disabled={isChangingEmail} />
            <Turnstile key={`email-change-${accountCaptchaResetKey}`} action="account_verify" onToken={setAccountCaptchaToken} />
            {emailChangeError && <p className="password-change-sheet__error" role="alert">{emailChangeError}</p>}
            <button type="submit" disabled={isChangingEmail || !newAccountEmail.trim() || !emailChangePassword}>{isChangingEmail ? 'Saadan…' : 'Saada kinnituskiri'}</button>
          </form>
        </section>
      </div>}
      {isPasswordChangeOpen && <div className="overlay login-overlay account-subdialog-overlay" onMouseDown={(event) => !isChangingPassword && event.target === event.currentTarget && setIsPasswordChangeOpen(false)}>
        <section className="login-sheet password-change-sheet" role="dialog" aria-modal="true" aria-labelledby="password-change-title">
          <ModalCloseButton disabled={isChangingPassword} onClose={() => setIsPasswordChangeOpen(false)} />
          <span className="login-sheet__eyebrow">KONTO TURVALISUS</span>
          <h2 id="password-change-title">Muuda parooli</h2>
          <p className="password-change-sheet__intro">Sisesta praegune parool ja vali uus tugev parool.</p>
          <form onSubmit={changePassword}>
            <PasswordInput label="Praegune parool" value={currentPassword} onChange={(event) => { setCurrentPassword(event.target.value); setPasswordChangeError('') }} autoComplete="current-password" required disabled={isChangingPassword} />
            <PasswordInput label="Uus parool" value={newPassword} onChange={(event) => { setNewPassword(event.target.value); setPasswordChangeError('') }} autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required disabled={isChangingPassword} hint={<span className="settings-field-note">{PASSWORD_REQUIREMENTS_TEXT}</span>} />
            <PasswordInput label="Korda uut parooli" value={newPasswordConfirmation} onChange={(event) => { setNewPasswordConfirmation(event.target.value); setPasswordChangeError('') }} autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required disabled={isChangingPassword} />
            <Turnstile key={`password-change-${accountCaptchaResetKey}`} action="account_verify" onToken={setAccountCaptchaToken} />
            {passwordChangeError && <p className="password-change-sheet__error" role="alert">{passwordChangeError}</p>}
            <button type="submit" disabled={isChangingPassword || !currentPassword || newPassword.length < PASSWORD_MIN_LENGTH || !newPasswordConfirmation}>{isChangingPassword ? 'Muudan…' : 'Muuda parool'}</button>
          </form>
        </section>
      </div>}
      {isAccountDeleteOpen && <div className="overlay login-overlay account-subdialog-overlay" onMouseDown={(event) => !isDeletingAccount && event.target === event.currentTarget && setIsAccountDeleteOpen(false)}>
        <section className="login-sheet delete-confirm account-delete-confirm" role="alertdialog" aria-modal="true" aria-labelledby="account-delete-title" aria-describedby="account-delete-description">
          <div className="delete-confirm__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" /></svg></div>
          <span className="delete-confirm__eyebrow">KONTO KUSTUTAMINE</span>
          <h2 id="account-delete-title">Kustuta konto jäädavalt?</h2>
          <p id="account-delete-description">Konto, poe sisu ja pildid kustutatakse ning aktiivne kuupakett lõpetatakse kohe. Tellimuste ostja nimi, e-post ja tarneinfo eemaldatakse; isikustamata finantskirjed säilivad kuni kaheksa aastat tehingu kuupäevast. Seda toimingut ei saa tagasi võtta.</p>
          <label className="account-delete-confirm__field">Kinnitamiseks kirjuta <strong>KUSTUTA</strong>
            <input value={accountDeleteConfirmation} onChange={(event) => { setAccountDeleteConfirmation(event.target.value); setAccountDeleteError('') }} autoComplete="off" autoCapitalize="characters" disabled={isDeletingAccount} placeholder="KUSTUTA" />
          </label>
          {accountDeleteError && <p className="account-delete-confirm__error" role="alert">{accountDeleteError}</p>}
          <div className="delete-confirm__actions">
            <button type="button" disabled={isDeletingAccount} onClick={() => setIsAccountDeleteOpen(false)}>Loobu</button>
            <button type="button" disabled={accountDeleteConfirmation !== 'KUSTUTA' || isDeletingAccount} onClick={deleteAccount}>{isDeletingAccount ? 'Kustutan…' : 'Kustuta konto'}</button>
          </div>
        </section>
      </div>}
      {isStatisticsOpen && isAdminMode && merchantMode && storeId && <Suspense fallback={null}><StoreAnalytics storeId={storeId} storeName={editableStoreName} onClose={() => setIsStatisticsOpen(false)} /></Suspense>}
      {isStoreQrOpen && isSettingsOpen && isLoggedIn && <Suspense fallback={null}><StoreQrDialog url={`https://${storePublicUrl}`} storeName={editableStoreName} logo={storeLogo} accent={storeAccent} onClose={() => setIsStoreQrOpen(false)} /></Suspense>}
      {activeProduct && isShareOpen && <div className="overlay share-overlay" onMouseDown={(event) => event.target === event.currentTarget && setIsShareOpen(false)}>
        <section className={`share-sheet${isShareDragging ? ' is-dragging' : ''}`} style={shareDragY ? { transform: `translateY(${shareDragY}px)` } : undefined} role="dialog" aria-modal="true" aria-label="Jaga toodet">
          <div
            className="share-sheet__handle-area"
            onPointerDown={(event) => { shareDragStartRef.current = event.clientY; setIsShareDragging(true); event.currentTarget.setPointerCapture(event.pointerId) }}
            onPointerMove={(event) => { if (shareDragStartRef.current !== null) setShareDragY(Math.max(0, event.clientY - shareDragStartRef.current)) }}
            onPointerUp={(event) => endShareDrag(event.clientY)}
            onPointerCancel={(event) => endShareDrag(event.clientY)}
          ><div className="share-sheet__handle" /></div>
          <div className="share-sheet__product"><img {...getResponsiveImageProps(activeProduct, activeProduct.image, 'thumb')} sizes="5rem" alt="" /><strong>{activeProduct.name}</strong><button type="button" onClick={() => setIsShareOpen(false)} aria-label="Sulge">×</button></div>
          <div className="share-sheet__actions">
            <button type="button" onClick={copyShareUrl}><span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></span><small>Kopeeri</small></button>
            <a href={`https://wa.me/?text=${encodeURIComponent(`${activeProduct.name} ${shareUrl}`)}`} target="_blank" rel="noreferrer"><span className="is-whatsapp"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.4-4A8 8 0 1 1 20 11.5Z"/><path d="M9 8c.5 2.7 2.3 4.5 5 5l1-1"/></svg></span><small>WhatsApp</small></a>
            <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`} target="_blank" rel="noreferrer"><span className="is-facebook"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 21v-8h3l.5-3H14V8.5c0-1 .4-1.5 1.7-1.5H18V4.2c-.7-.1-1.7-.2-2.8-.2C12.5 4 11 5.6 11 8.3V10H8v3h3v8"/></svg></span><small>Facebook</small></a>
          </div>
        </section>
      </div>}
      {showDeletedToast && <div className="toast" role="status">
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 12.5 3.5 3.5 7.5-8" /></svg></span>
        <strong>Toode kustutatud</strong>
      </div>}
      {showAddedToast && <div className="toast" role="status">
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 12.5 3.5 3.5 7.5-8" /></svg></span>
        <strong>Toode lisatud</strong>
      </div>}
      {showCopiedToast && <div className="toast" role="status">
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 12.5 3.5 3.5 7.5-8" /></svg></span>
        <strong>Link kopeeritud</strong>
      </div>}
      {authToast && <div className="toast" role="status">
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 12.5 3.5 3.5 7.5-8" /></svg></span>
        <strong>{authToast}</strong>
      </div>}
      {isDeleteOpen && <div className="overlay login-overlay" onMouseDown={(event) => event.target === event.currentTarget && setIsDeleteOpen(false)}>
        <section className="login-sheet delete-confirm" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-description">
          <div className="delete-confirm__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" /></svg></div>
          <span className="delete-confirm__eyebrow">TOOTE KUSTUTAMINE</span>
          <h2 id="delete-title">Kustuta „{activeProduct?.name}”?</h2>
          <p id="delete-description">Toode eemaldatakse poest jäädavalt. Seda toimingut ei saa tagasi võtta.</p>
          {activeProduct && <div className="delete-confirm__product"><img {...getDisplayedProductImageProps(activeProduct, 'thumb')} sizes="5rem" alt="" /><span><strong>{activeProduct.name}</strong><small>{getProductPrice(activeProduct).toFixed(2).replace('.', ',')} € · {activeProduct.gallery?.length ?? 1} {(activeProduct.gallery?.length ?? 1) === 1 ? 'pilt' : 'pilti'}</small></span></div>}
          <div className="delete-confirm__actions">
            <button type="button" autoFocus onClick={() => setIsDeleteOpen(false)}>Hoia alles</button>
            <button type="button" onClick={deleteActiveProduct}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" /></svg>Kustuta toode</button>
          </div>
        </section>
      </div>}
      {isLoginOpen && !isLoggedIn && (
        <div className="overlay login-overlay owner-login-overlay" onMouseDown={(event) => event.target === event.currentTarget && setIsLoginOpen(false)}>
          <section className="login-sheet" role="dialog" aria-modal="true" aria-label="Logi sisse">
            <ModalCloseButton onClose={() => setIsLoginOpen(false)} />
            <span className="login-sheet__eyebrow">POE OMANIKULE</span>
            <h2>Logi sisse</h2>
            <form onSubmit={async (event) => {
              event.preventDefault()
              if (isOwnerLoginBusy) return
              if (isCaptchaConfigured && !loginCaptchaToken) {
                setAuthToast(getCaptchaRequiredMessage())
                return
              }
              const form = new FormData(event.currentTarget)
              const normalizedEmail = loginEmail.trim().toLowerCase()
              const password = String(form.get('password') ?? '')
              setIsOwnerLoginBusy(true)
              try {
                if (onOwnerLogin) await onOwnerLogin(normalizedEmail, password, loginCaptchaToken)
                else if (storeId && isSupabaseConfigured) {
                  const { error } = await requireSupabase().auth.signInWithPassword({
                    email: normalizedEmail,
                    password,
                    options: { captchaToken: loginCaptchaToken || undefined },
                  })
                  if (error) throw error
                }
                setLoginEmail(normalizedEmail)
                setIsLoggedIn(true); setIsCustomerPreview(false); setIsLoginOpen(false); setAuthToast('Sisse logitud')
              } catch (error) {
                const message = error instanceof Error ? error.message : 'Sisselogimine ebaõnnestus'
                setAuthToast(message === 'Invalid login credentials' ? 'E-post või parool ei ole õige' : message)
              } finally {
                setIsOwnerLoginBusy(false)
                setLoginCaptchaToken('')
                setLoginCaptchaResetKey((value) => value + 1)
              }
            }}>
              <label>E-post<input name="email" type="email" value={loginEmail} onChange={(event) => { setLoginEmail(event.target.value); setLoginRecoveryMessage('') }} autoComplete="username" required /></label>
              <PasswordInput label="Parool" name="password" autoComplete="current-password" required />
              <button className="login-forgot-password" type="button" onClick={requestLoginPasswordReset}>Unustasid parooli?</button>
              <Turnstile
                key={`owner-login-${loginCaptchaResetKey}`}
                action="login"
                appearance="interaction-only"
                size="responsive"
                theme="dark"
                onToken={setLoginCaptchaToken}
              />
              {loginRecoveryMessage && <p className="login-recovery-message" role="status">{loginRecoveryMessage}</p>}
              <button type="submit" disabled={isOwnerLoginBusy}>{isOwnerLoginBusy ? 'Login sisse…' : 'Logi sisse'}</button>
            </form>
          </section>
        </div>
      )}
      {imageUpload && <div className={`image-upload-overlay is-${imageUpload.phase}`} role="dialog" aria-modal="true" aria-label="Piltide lisamine poodi">
        <section className="image-upload-progress" role="status" aria-live="polite">
          <div className="image-upload-progress__visuals">
            {imageUpload.images.map((image, index) => {
              const imageProgress = imageUpload.phase === 'ready' ? 100 : Math.max(0, Math.min(100, imageUpload.progress * imageUpload.images.length - index * 100))
              return <div className="image-upload-progress__image" style={{ '--image-progress': `${imageProgress}%`, '--image-delay': `${index * 70}ms` } as CSSProperties} key={image}>
                <span><img src={image} alt="" /></span>
                {imageProgress >= 100 && <i aria-hidden="true">✓</i>}
              </div>
            })}
          </div>
          <div className="image-upload-progress__copy">
            <small>{imageUpload.phase === 'preparing' ? 'VALMISTAN ETTE' : imageUpload.phase === 'uploading' ? 'LAEN PILTE' : 'VALMIS'}</small>
            <strong>{imageUpload.phase === 'ready' ? 'Pildid on poes' : imageUpload.slow ? 'Läheb tavapärasest veidi kauem…' : imageUpload.images.length === 1 ? 'Lisan tootepildi…' : `Lisan ${imageUpload.images.length} tootepilti…`}</strong>
          </div>
          <div className="image-upload-progress__track" aria-label={`${imageUpload.progress}%`}><span style={{ width: `${imageUpload.progress}%` }}><i /></span></div>
          <div className="image-upload-progress__meta"><span>{imageUpload.phase === 'ready' ? 'Kõik valmis' : imageUpload.phase === 'preparing' ? 'Töötlen fotot' : 'Üleslaadimine käib'}</span><span>{imageUpload.images.length === 1 ? '1 pilt' : `${imageUpload.images.length} pilti`}</span></div>
        </section>
      </div>}
      {isAddOpen && (
        <div className={`overlay login-overlay${addProductStep === 'details' ? ' product-editor-overlay' : ' add-source-overlay'}`} onMouseDown={(event) => event.target === event.currentTarget && closeAddProduct()}>
          <section className={`login-sheet edit-sheet${addProductStep === 'details' ? ' product-editor-sheet product-editor-sheet--add' : ''}`} role="dialog" aria-modal="true" aria-label="Lisa toode">
            <ModalCloseButton onClose={closeAddProduct} />
            {addProductStep === 'source' ? <div className="add-source">
              <h2>Lisa foto</h2>
              <p>Vali, kuidas soovid alustada.</p>
              <div className="add-source__choices">
                <button type="button" aria-label="Pildista toodet" onClick={() => cameraInputRef.current?.click()}>
                  <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3v11H4V8Z"/><circle cx="12" cy="13" r="3.5"/></svg></span>
                  <strong>Pildista kohe</strong>
                  <svg className="add-source__arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                </button>
                <button type="button" aria-label="Vali tootefotod galeriist" onClick={() => galleryInputRef.current?.click()}>
                  <span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m4 18 5-5 3 3 2-2 6 5"/></svg></span>
                  <strong>Vali galeriist</strong>
                  <svg className="add-source__arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                </button>
              </div>
              <input ref={cameraInputRef} className="source-file-input" type="file" accept="image/*" capture="environment" onChange={(event) => { chooseAddProductImages(event.target.files); event.target.value = '' }} />
              <input ref={galleryInputRef} className="source-file-input" type="file" accept="image/*" multiple onChange={(event) => { chooseAddProductImages(event.target.files); event.target.value = '' }} />
            </div> : <>
            <h2>Toote andmed</h2>
            <div className="add-image-preview">
              <img src={addProductImages[0]} alt="Valitud tootepildi eelvaade" draggable={false} />
              {addProductImages.length > 1 && <span>+{addProductImages.length - 1}</span>}
              {addProductImages.length < MAX_PRODUCT_IMAGES && <button className="add-image-preview__camera" type="button" onClick={() => moreCameraInputRef.current?.click()}>Pildista veel</button>}
              <button type="button" onClick={() => { addProductImages.forEach((image) => URL.revokeObjectURL(image)); setAddProductImages([]); setAddProductStep('source') }}>Muuda pilti</button>
              <input ref={moreCameraInputRef} className="source-file-input" type="file" accept="image/*" capture="environment" onChange={(event) => { addCameraProductImage(event.target.files); event.target.value = '' }} />
            </div>
            <form className="product-editor-form product-editor-form--add" noValidate onSubmit={(event) => { event.preventDefault(); saveNewProduct() }}>
              <div className="product-editor-form__scroll">
              <label>Nimi<input name="name" value={addProductName} onChange={(event) => { const value = event.target.value; setAddProductName(value); if (!isAddProductSlugCustom) setAddProductSlug(createUrlSlug(value)); setAddProductError('') }} /></label>
              <label className="ai-description-field"><span>Kirjeldus <small>valikuline</small></span><textarea name="description" value={addProductDescription} onChange={(event) => setAddProductDescription(event.target.value)} placeholder="Kirjelda toodet, materjale ja omadusi…" /></label>
              <ProductCategoryPicker categories={productCategories} value={addProductCategoryId} onChange={setAddProductCategoryId} onCreate={addProductCategory} />
              <label>Hind<input name="price" type="number" inputMode="decimal" min="0" step="0.01" value={addProductPrice} onChange={(event) => { setAddProductPrice(event.target.value); setAddProductError('') }} /></label>
              <label>Soodushind<input name="salePrice" type="number" inputMode="decimal" min="0" step="0.01" value={addProductSalePrice} onChange={(event) => setAddProductSalePrice(event.target.value)} placeholder="Valikuline" /></label>
              <details className="product-seo">
                <summary><span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/></svg></span><div><strong>Google’i eelvaade</strong><small>Loodud automaatselt</small></div><b>Valmis</b><i /></summary>
                <div className="product-seo__content">
                  <div className="product-seo__preview">
                    <small>{customDomainStatus === 'active' ? customDomain : `${storeSlug || 'minupood'}.poeruum.ee`} › toode › {addProductSlug || 'toote-nimi'}</small>
                    <strong>{addProductSeoTitle || `${addProductName || 'Toote nimi'} – ${editableStoreName}`}</strong>
                    <p>{addProductDescription || 'Toote kirjeldus kuvatakse siin automaatselt.'}</p>
                  </div>
                  <label>Otsingu pealkiri <small>{(addProductSeoTitle || `${addProductName || 'Toote nimi'} – ${editableStoreName}`).length}/60</small><input value={addProductSeoTitle} maxLength={60} onChange={(event) => setAddProductSeoTitle(event.target.value)} placeholder={`${addProductName || 'Toote nimi'} – ${editableStoreName}`} /></label>
                  <label>Lehe aadress<div className="product-seo__slug"><span>/toode/</span><input value={addProductSlug} onChange={(event) => { setIsAddProductSlugCustom(true); setAddProductSlug(createUrlSlug(event.target.value)) }} placeholder="toote-nimi" /></div></label>
                  <label className="settings-toggle product-seo__toggle"><span><strong>Nähtav otsingumootorites</strong><small>Väljalülitamisel toodet Google’isse ei lisata</small></span><input type="checkbox" checked={isAddProductSearchVisible} onChange={(event) => setIsAddProductSearchVisible(event.target.checked)} /><i /></label>
                  <div className="product-seo__automatic"><span>✓</span><p><strong>Tehniline SEO on automaatne</strong><small>Avaldamisel uuenevad tooteleht, Open Graph, canonical, structured data ja sitemap ilma eraldi seadistamiseta. Google otsustab indekseerimise ja positsiooni.</small></p></div>
                </div>
              </details>
              {addProductError && <p className="add-product-error" role="alert">{addProductError}</p>}
              </div>
              <button type="submit">Lisa toode</button>
            </form>
            </>}
          </section>
        </div>
      )}
      {isSearchVisible && (
        <div className="search-overlay" role="dialog" aria-modal="true" aria-label="Tooteotsing ja kategooriad">
          <div className="search-topbar">
            <div className="search-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/></svg><input autoFocus={!embeddedPreview} readOnly={embeddedPreview} value={displayedSearchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Mida sa otsid?" /></div>
            <button onClick={() => { setIsSearchOpen(false); setSearchQuery(''); setSearchCategoryId('') }} aria-label="Sulge otsing"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
          </div>
          {searchableCategories.length > 0 && <section className="search-categories" aria-labelledby="search-categories-title">
            <div className="search-categories__heading">
              <h2 id="search-categories-title">Kategooriad</h2>
              {searchCategoryId && <button type="button" onClick={() => setSearchCategoryId('')}>Eemalda filter</button>}
            </div>
            <div className="search-categories__list">
              <button type="button" className={!searchCategoryId ? 'is-selected' : ''} aria-pressed={!searchCategoryId} onClick={() => setSearchCategoryId('')}><strong>Kõik tooted</strong><small>{displayProducts.length}</small></button>
              {searchableCategories.map((category) => <button type="button" className={searchCategoryId === category.id ? 'is-selected' : ''} aria-pressed={searchCategoryId === category.id} onClick={() => setSearchCategoryId(category.id)} key={category.id}><strong>{category.name}</strong><small>{category.productCount}</small></button>)}
            </div>
          </section>}
          <div className="search-results">
            {searchResults.map((product) => {
              const index = displayProducts.findIndex((item) => item.id === product.id)
              return <button key={product.id} className={embeddedPreview && previewSearch?.selectedProductId === product.id ? 'is-preview-selected' : undefined} onClick={() => { setIsSearchOpen(false); setSearchQuery(''); setSearchCategoryId(''); requestAnimationFrame(() => goToProduct(index)) }}>
                <img {...getResponsiveImageProps(product, product.image, 'thumb')} sizes="4rem" alt="" />
                <span><strong>{product.name}</strong><small>{getProductPrice(product)} €</small></span>
              </button>
            })}
            {!searchResults.length && <p>Tooteid ei leitud.</p>}
          </div>
        </div>
      )}
    </main>
  )
}
