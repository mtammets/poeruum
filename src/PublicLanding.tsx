import { responsiveImageProps } from '../shared/responsive-image.mjs'
import type { Dispatch, SetStateAction, RefObject, ReactNode, MouseEvent } from 'react'
import { Brand } from './Brand'
import HomepageStorePhone from './HomepageStorePhone'
import { getResponsiveImageProps } from './storefrontModel'
import type { StoreDirectoryEntry } from '../shared/store-directory.mjs'
import type { PublicStoreRecord } from './lib/database'
import type { Product } from './products'
import { FIXED_PLAN_MONTHLY_FEE, FIXED_PLAN_MONTHLY_TOTAL, formatPricingEuro, formatPricingPercent, PLATFORM_FEE_GROSS_CAP, PLATFORM_FEE_NET_CAP, PLATFORM_FEE_RATE, VAT_RATE, type PricingPlan } from './storefrontConfig'
import './platform.css'
import './homepage.css'

type Props = {
  onlineUserId?: string | null; isAuthBusy?: boolean; mobileNavRef?: RefObject<HTMLDivElement | null>
  signOutFromLanding?: () => unknown; resumeMerchantFlow?: () => void; setScreen?: (screen: 'login') => void
  startOrResumeMerchantFlow?: (plan?: PricingPlan, placement?: 'hero' | 'nav' | 'mobile_nav') => void
  isMobileNavOpen?: boolean; setIsMobileNavOpen?: Dispatch<SetStateAction<boolean>>; returnNotice?: ReactNode
  featuredStore?: StoreDirectoryEntry | null; featuredStorefront?: PublicStoreRecord | null
  featuredProducts?: Product[]; featuredStores?: StoreDirectoryEntry[]
  trackFaqOpen?: (event: MouseEvent<HTMLElement>) => void
  showAllFaq?: boolean; setShowAllFaq?: Dispatch<SetStateAction<boolean>>
}
const noop = () => {}
export default function PublicLanding({
  onlineUserId = null, isAuthBusy = false, mobileNavRef, signOutFromLanding = noop,
  resumeMerchantFlow = noop, setScreen = noop, startOrResumeMerchantFlow = noop,
  isMobileNavOpen = false, setIsMobileNavOpen = noop, returnNotice,
  featuredStore = null, featuredStorefront = null, featuredProducts = [], featuredStores = [],
  trackFaqOpen = noop, showAllFaq = false, setShowAllFaq = noop,
}: Props) {
  return <main className="platform-landing">
    <nav><Brand /><div ref={mobileNavRef} className="platform-nav-actions">
      <a className="platform-nav-link" href="#hind">Hind</a>
      <a className="platform-nav-link" href="#kkk">KKK</a>
      <a className="platform-nav-link" href="https://kaubamaja.poeruum.ee/">Kaubamaja</a>
      {onlineUserId
        ? <>
          <button className="platform-nav-link platform-nav-login" type="button" onClick={() => void signOutFromLanding()} disabled={isAuthBusy}>{isAuthBusy ? 'Login välja…' : 'Logi välja'}</button>
          <button className="platform-nav-cta" onClick={resumeMerchantFlow}>Minu pood</button>
        </>
        : <>
          <button className="platform-nav-link platform-nav-login" onClick={() => setScreen('login')}>Logi sisse</button>
          <button className="platform-nav-cta" onClick={() => startOrResumeMerchantFlow(undefined, 'nav')}>Alusta</button>
        </>}
      <button className="platform-mobile-menu-toggle" type="button" aria-label={isMobileNavOpen ? 'Sulge menüü' : 'Ava menüü'} aria-expanded={isMobileNavOpen} onClick={() => setIsMobileNavOpen((open) => !open)}>
        {isMobileNavOpen
          ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14" /></svg>}
      </button>
      {isMobileNavOpen && <div className="platform-mobile-menu">
        <a href="#hind" onClick={() => setIsMobileNavOpen(false)}><span>Hind</span><b>→</b></a>
        <a href="#kkk" onClick={() => setIsMobileNavOpen(false)}><span>KKK</span><b>→</b></a>
        <a href="https://kaubamaja.poeruum.ee/"><span>Kaubamaja</span><b>→</b></a>
        {onlineUserId
          ? <>
            <button type="button" onClick={resumeMerchantFlow}><span>Minu pood</span><b>→</b></button>
            <button type="button" onClick={() => void signOutFromLanding()} disabled={isAuthBusy}><span>{isAuthBusy ? 'Login välja…' : 'Logi välja'}</span><b>→</b></button>
          </>
          : <>
            <button type="button" onClick={() => { setIsMobileNavOpen(false); setScreen('login') }}><span>Logi sisse</span><b>→</b></button>
            <button type="button" onClick={() => { setIsMobileNavOpen(false); startOrResumeMerchantFlow(undefined, 'mobile_nav') }}><span>Alusta</span><b>→</b></button>
          </>}
      </div>}
    </div></nav>
    {returnNotice}
    <section className="platform-hero">
      <div className="platform-hero__copy">
        <h1><span>Oma e-pood.</span>{' '}<em>Koht Kaubamajas.</em></h1>
        <p>Loo ja halda poodi telefonist. Sinu pood ja tooted on leitavad ka Poeruumi Kaubamajas.</p>
        <button onClick={() => startOrResumeMerchantFlow()}>{onlineUserId ? 'Jätka oma poega' : 'Alusta'} <span>→</span></button>
      </div>
      {featuredStore && featuredStorefront && featuredProducts.length > 0 && <HomepageStorePhone
        store={featuredStorefront} products={featuredProducts} url={featuredStore.url}
      />}
    </section>
    {featuredStores.length > 0 && <section className="platform-stores" aria-label="Poeruumis loodud poed">
      <div className="platform-stores__grid">
        {featuredStores.map((store) => {
          const product = store.id === featuredStore?.id
            ? featuredProducts.find((product) => product.id === store.products[0].id)
            : undefined
          const image = product?.image || store.products[0].imageUrl!
          return <a className="platform-stores__card" href={store.url} key={store.id}>
            <div className="platform-stores__image"><img
              {...(product ? getResponsiveImageProps(product, image, 'medium') : responsiveImageProps(image, store.products[0].imageVariants, 'medium'))}
              sizes="(max-width: 760px) 82vw, (max-width: 1216px) 30vw, 360px"
              alt="" loading="lazy" decoding="async"
            /></div>
            <span>{store.name}<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 15 15 5M7 5h8v8" /></svg></span>
          </a>
        })}
      </div>
      <a className="platform-stores__all" href="https://kaubamaja.poeruum.ee/">Vaata kõiki poode <span aria-hidden="true">→</span></a>
    </section>}
    <section className="platform-pricing" id="hind">
      <div className="platform-pricing__copy">
        <h2>Hinnad</h2>
        <p>Mõlemas paketis saad kasutada kõiki Poeruumi põhivõimalusi.</p>
      </div>
      <div className="platform-pricing__plans">
        <article className="platform-pricing__card is-featured">
          <span>PAINDLIK <b>ALUSTA SIIT</b></span>
          <div className="platform-pricing__rate"><strong>0 €</strong><p>kuus<br />teenustasu {formatPricingPercent(PLATFORM_FEE_RATE)} müügilt + km</p></div>
          <dl><div><dt>Müüki pole</dt><dd>0 €</dd></div><div><dt>Koos km-ga</dt><dd>{formatPricingPercent(PLATFORM_FEE_RATE * (1 + VAT_RATE))}</dd></div><div className="is-cap"><dt>Kuulagi</dt><dd>{formatPricingEuro(PLATFORM_FEE_NET_CAP)} + km</dd></div></dl>
          <small>Koos käibemaksuga maksimaalselt {formatPricingEuro(PLATFORM_FEE_GROSS_CAP)} kuus.</small>
          <button onClick={() => startOrResumeMerchantFlow('flexible')}>{onlineUserId ? 'Ava poe haldus' : 'Vali Paindlik'} <span>→</span></button>
        </article>
        <article className="platform-pricing__card">
          <span>KINDEL <b>30 PÄEVA TASUTA</b></span>
          <div className="platform-pricing__rate"><strong>{formatPricingEuro(FIXED_PLAN_MONTHLY_FEE)}</strong><p>kuus + km<br />0% müügilt</p></div>
          <dl><div><dt>Poeruumi müügitasu</dt><dd>0%</dd></div><div><dt>Käibemaks 24%</dt><dd>{formatPricingEuro(FIXED_PLAN_MONTHLY_FEE * VAT_RATE)}</dd></div><div className="is-cap"><dt>Tasutav kokku</dt><dd>{formatPricingEuro(FIXED_PLAN_MONTHLY_TOTAL)}</dd></div></dl>
          <small>Esimesed 30 päeva tasuta, seejärel {formatPricingEuro(FIXED_PLAN_MONTHLY_TOTAL)} kuus koos km-ga.</small>
          <button onClick={() => startOrResumeMerchantFlow('fixed')}>{onlineUserId ? 'Ava poe haldus' : 'Alusta tasuta'} <span>→</span></button>
        </article>
      </div>
    </section>
    <section className="platform-testimonials" aria-labelledby="testimonials-title">
      <header>
        <h2 id="testimonials-title">Mida müüjad hindavad</h2>
      </header>
      <div className="platform-testimonials__grid">
        <article className="platform-testimonial platform-testimonial--dark">
          <div className="platform-testimonial__bubble"><div className="platform-testimonial__rating" aria-label="Hinnang 5 punkti 5-st"><span aria-hidden="true">★★★★★</span><small aria-hidden="true">5/5</small></div><blockquote>Tegin tootest pildi ja õhtuks oli pood päriselt üleval. Telefonist!</blockquote></div>
          <footer><span className="platform-testimonial__avatar">K</span><p><strong>Kadi</strong><small>Keraamika · Tartu</small></p></footer>
        </article>
        <article className="platform-testimonial platform-testimonial--cream">
          <div className="platform-testimonial__bubble"><div className="platform-testimonial__rating" aria-label="Hinnang 5 punkti 5-st"><span aria-hidden="true">★★★★★</span><small aria-hidden="true">5/5</small></div><blockquote>Enam ei otsi ma tellimusi sõnumitest taga. Kõik on ühes kohas ja pilt on kohe selge.</blockquote></div>
          <footer><span className="platform-testimonial__avatar">M</span><p><strong>Maris</strong><small>Vintage-esemed · Tallinn</small></p></footer>
        </article>
        <article className="platform-testimonial platform-testimonial--green">
          <div className="platform-testimonial__bubble"><div className="platform-testimonial__rating" aria-label="Hinnang 5 punkti 5-st"><span aria-hidden="true">★★★★★</span><small aria-hidden="true">5/5</small></div><blockquote>5/5 just selle eest, et kuutasu pole. Sain rahulikult proovida, mis päriselt müüb.</blockquote></div>
          <footer><span className="platform-testimonial__avatar">R</span><p><strong>Rasmus</strong><small>Väiketootja · Pärnu</small></p></footer>
        </article>
      </div>
    </section>
    <section className="platform-faq" id="kkk">
      <header>
        <h2>KKK</h2>
      </header>
      <div className="platform-faq__list">
        <details open data-analytics-label="pricing"><summary onClick={trackFaqOpen}>Kui palju Poeruum maksab?<span>+</span></summary><p>Valida saad kahe paketi vahel. Paindlikul paketil kuutasu ei ole: Poeruumi teenustasu on {formatPricingPercent(PLATFORM_FEE_RATE)} toodete müügisummalt + käibemaks ehk kokku {formatPricingPercent(PLATFORM_FEE_RATE * (1 + VAT_RATE))}. Tasu ei arvestata tarnelt ja see ei ületa {formatPricingEuro(PLATFORM_FEE_GROSS_CAP)} kuus koos käibemaksuga. Kui müüki ei ole, on Poeruumi tasu 0 €. Kindel pakett algab 30-päevase tasuta prooviperioodiga ja maksab seejärel {formatPricingEuro(FIXED_PLAN_MONTHLY_TOTAL)} kuus koos käibemaksuga; Poeruumi müügitasu selle paketiga ei ole. Stripe’i maksetöötlustasu lisandub mõlemas paketis.</p></details>
        <details data-analytics-label="plan_features"><summary onClick={trackFaqOpen}>Kas paketid erinevad võimaluste poolest?<span>+</span></summary><p>Ei. Mõlemas paketis saad kasutada Poeruumi põhivõimalusi, sealhulgas oma domeeni. Erineb ainult hinnastamise viis: Paindlik pakett sobib müügipõhise tasuga alustamiseks ja Kindel pakett püsiva kuutasu eelistajale.</p></details>
        <details data-analytics-label="requirements"><summary onClick={trackFaqOpen}>Mida vajan poe avamiseks?<span>+</span></summary><p>Vajad müüja kontaktandmeid, vähemalt üht toodet, tarneviisi ja seadistatud makseid. Müüjaks võib olla ettevõte või ettevõtluskontoga eraisik.</p></details>
        <details data-analytics-label="payments"><summary onClick={trackFaqOpen}>Kuidas kliendid maksta saavad?<span>+</span></summary><p>Pärast Stripe’i ühendamist saavad ostjad maksta Stripe’i turvalisel makselehel pangakaardiga ning sobivas seadmes Apple Pay või Google Payga. Poeruum ei salvesta ostjate kaardiandmeid.</p></details>
        <details data-analytics-label="shipping"><summary onClick={trackFaqOpen}>Milliseid tarneviise saab kasutada?<span>+</span></summary><p>Saad pakkuda Omniva, DPD ja SmartPosti pakiautomaate, kullerit ning ise järele tulemist. Sina valid kasutatavad tarneviisid, hinnad ja tasuta tarne piiri. Ostja valib kassas sobiva pakiautomaadi; paki saatmise korraldad sina.</p></details>
        <details data-analytics-label="custom_domain"><summary onClick={trackFaqOpen}>Kas saan kasutada oma domeeni?<span>+</span></summary><p>Jah. Poeruum annab poele automaatselt aadressi kujul poenimi.poeruum.ee, kuid soovi korral saad ühendada juba olemasoleva domeeni. Poeruum selle eest lisatasu ei küsi; domeeni teenusepakkuja tasu jääb sulle.</p></details>
        <details data-analytics-label="google"><summary onClick={trackFaqOpen}>Kas minu pood ja tooted on Google’is leitavad?<span>+</span></summary><p>Jah. Poeruum hoolitseb automaatselt selle eest, et avaldatud pood ja otsingus nähtavad tooted oleksid Google’ile leitavad. Iga poe ja toote jaoks luuakse otsingusõbralik aadress, pealkiri, kirjeldus ning Google’ile vajalik tehniline info. Sina saad nähtavust parandada täpsete tootenimede, sisukate kirjelduste ja kvaliteetsete piltidega. Kõik see toimib ka oma domeeni kasutamisel.</p></details>
        <div className="platform-faq__more" id="faq-more" hidden={!showAllFaq}>
          <details data-analytics-label="mobile_setup"><summary onClick={trackFaqOpen}>Kas saan kogu poe telefonis valmis teha?<span>+</span></summary><p>Jah. Telefonis saad luua konto, pildistada ja lisada tooted, määrata hinnad, seadistada tarne, kujundada poe ning selle avaldada.</p></details>
          <details data-analytics-label="buyer_account"><summary onClick={trackFaqOpen}>Kas ostjal peab olema Poeruumi konto?<span>+</span></summary><p>Ei. Ostja lisab kassas kontakt- ja tarneandmed, tasub Stripe’is ning saab tellimuse kinnituse e-postile.</p></details>
          <details data-analytics-label="order_notice"><summary onClick={trackFaqOpen}>Kuidas saan tellimusest teada ja millal raha laekub?<span>+</span></summary><p>Pärast kinnitatud makset ilmub tellimus poe haldusesse ja soovi korral saadetakse sulle e-kiri. Ostjale saadetakse tellimuse kinnitus. Makset töötleb Stripe ning raha jõuab sinu pangakontole Stripe’i väljamaksegraafiku järgi.</p></details>
          <details data-analytics-label="refunds"><summary onClick={trackFaqOpen}>Kas saan ostjale makse tagastada?<span>+</span></summary><p>Jah. Stripe’iga tasutud tellimuse makse saad tellimuste vaates täielikult tagastada. Kauba tagastamise ja kliendisuhtluse korraldad oma müügitingimuste järgi.</p></details>
          <details data-analytics-label="design"><summary onClick={trackFaqOpen}>Kui palju saan poe kujundust muuta?<span>+</span></summary><p>Poe ilme saad kohandada oma brändile sobivaks. Näiteks saad valida kujunduse ja värvid, lisada logo, muuta nuppude ja soodushindade välimust ning lisada teateriba. Valikuid saad hiljem alati muuta.</p></details>
          <details data-analytics-label="change_plan"><summary onClick={trackFaqOpen}>Kas saan paketti hiljem vahetada?<span>+</span></summary><p>Jah. Paindlikult paketilt saad Kindlale üle minna poe halduses. Kindlalt paketilt Paindlikule minnes jääb senine pakett kehtima Stripe’is näidatud perioodi lõpuni ja seejärel rakendub Paindlik pakett.</p></details>
          <details data-analytics-label="support"><summary onClick={trackFaqOpen}>Kust saan abi?<span>+</span></summary><p>Poe vaates vali Seaded → Abi ja tugi. Seadistamise ajal saad küsimuse saata Abi-nupu kaudu. Vastuseid ja varasemat vestlust näed samas kohas ning vastus saadetakse ka sinu konto e-postile.</p></details>
        </div>
        <button className="platform-faq__toggle" type="button" aria-expanded={showAllFaq} aria-controls="faq-more" onClick={() => setShowAllFaq((current) => !current)}>
          {showAllFaq ? 'Näita vähem' : 'Vaata veel 7 küsimust'} <span aria-hidden="true">{showAllFaq ? '−' : '+'}</span>
        </button>
      </div>
    </section>
    <footer className="platform-footer">
      <div className="platform-footer__identity">
        <div className="platform-footer__brand"><Brand /><p>Lihtne e-pood Eesti väikeettevõtjale.</p></div>
        <nav className="platform-footer__social" aria-label="Poeruum sotsiaalmeedias">
          <span>Jälgi Poeruumi</span>
          <div className="platform-footer__social-links">
            <a href="https://www.instagram.com/poeruum" target="_blank" rel="noopener noreferrer" aria-label="Poeruum Instagramis (avaneb uuel vahelehel)" title="Instagram">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
            </a>
            <a href="https://www.facebook.com/profile.php?id=61592725251005" target="_blank" rel="noopener noreferrer" aria-label="Poeruum Facebookis (avaneb uuel vahelehel)" title="Facebook">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 21v-8h3l.5-3H14V8.5c0-1 .4-1.5 1.7-1.5H18V4.2c-.7-.1-1.7-.2-2.8-.2C12.5 4 11 5.6 11 8.3V10H8v3h3v8" /></svg>
            </a>
          </div>
        </nav>
      </div>
      <div className="platform-footer__links"><a href="/mis-on-poeruum/">Mis on Poeruum?</a><a href="https://kaubamaja.poeruum.ee/">Kaubamaja</a><a href="/kasutustingimused/">Kasutustingimused</a><a href="/privaatsus/">Privaatsus</a><span>© 2026 Poeruum</span></div>
    </footer>
  </main>
}
