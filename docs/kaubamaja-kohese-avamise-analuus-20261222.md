Kasutajale saab jätta mulje, et kaubamaja hakkab lehe avamisel kohe mängima. Selleks peab esimene kvaliteetne liikuv vaade ilmuma enne kogu 3D-mootori ettevalmistust. Praegune lahendus näitab seisvat, mobiilis väikese eraldusvõimega pilti ning laseb käivitusel läbida mitu järjestikust ooteetappi. Laadimisteksti eemaldamine üksi ei anna soovitud tulemust.

Analüüs on tehtud 22.12.2026 lähtekoodi seisust `0dc6e38`, olemasolevatest avapildifailidest ning selle töö käigus tehtud uutest brauserikatsetest. Järgnev analüüs kirjeldab algset seisu. Kasutaja järgneva „teosta” korralduse põhjal tehtud muudatused ja kontrollid on dokumendi lõpus, 23.12.2026 rakendamise osas. Avalikke seadistusi ei muudetud.

Kasutaja ekraanipildil on nähtav pausinupp. Tavalises, mitte täisekraanivaates ilmub see koodis alles `ready` olekus ja pärast avapildi hajumist. Seega tuleb eristada laadimise avapilti ning juba avatud 3D-vaate kvaliteeti. Mõlemas on parandamist vajavaid kohti. [DirectoryMall.tsx](../src/DirectoryMall.tsx), read 267–274; [directoryMall.css](../src/directoryMall.css), read 99–102.

Uutes katsetes olid tulemused järgmised. Ajad algavad lehele navigeerimisest.

| Katse | Avapilt laetud | 3D `ready` | Avapilt hajunud, 3D taasesitus vabastatud |
| --- | ---: | ---: | ---: |
| Chrome, lauaarvuti, esimene külastus | 2,07 s | 6,62 s | 7,33 s |
| Chrome, lauaarvuti, korduskülastus | 0,75 s | 4,20 s | 4,90 s |
| WebKit, iPhone 13 ekraaniprofiil, esimene külastus | 1,50 s | 5,29 s | 5,96 s |
| WebKit, iPhone 13 ekraaniprofiil, korduskülastus | 0,82 s | 3,91 s | 4,57 s |
| Chrome, aeglustatud telefoniprofiil, esimene külastus | 5,66 s | 19,95 s | 20,71 s |

Mõõtmise tingimused: Apple M1, 8 GiB mälu, päris avaldatud HTML, JavaScript ja meediafailid. Telefoni WebKit kasutab iPhone 13 mõõtmeid ja pikslitihedust, kuid töötab M1 arvutil. Aeglustatud profiil kasutab Pixel 7 mõõtmeid, CPU ×4 aeglustust, 1,6 Mbit/s allalaadimist ja 75 ms lisalatentsust; brauserile teatatakse kaks protsessorituuma ja 2 GiB mälu. Need vihjed ei piira tegelikku RAM-i ning GPU jääb M1 omaks. Üks katse tingimuse kohta ei anna kasutajate laadimisaegade jaotust ega kinnita füüsilise telefoni jõudlust.

Avalik leht valis katse ajal uuele külastajale jõulukampaania vaate, kus seda 3D-komponenti ei kuvata. Seetõttu valis mõõteskript kampaania- ja vaatesätete vastuses ainult oma testbrauseri jaoks `mode: off` ja `view: 3d`. Päris seadistuspäringud ning nende võrguaeg säilisid; serveri seadistusi ei kirjutatud. Külastustelemeetria oli blokeeritud. Mõõtmised kirjeldavad avaldatud koodi 3D-stsenaariumi, mitte sel hetkel tavakülastajale valitud jõuluvaate laadimist.

Avapildi mõõdik põhineb pildi laadimise lõpetamisel ja `naturalWidth` olemasolul; see pole eraldi ekraanile esitamise mõõtmine. Viimane veerg mõõdab `data-revealed` olekut, mitte katkematu kaameraliikumise algust. WebKit ei toetanud kasutatud `longtask` vaatlust. Chrome'i korduskülastusel kinnitasid 53 ressursikirjet vahemälu kasutamist; WebKiti nullsuurusega ressursikirjetest ei arvutatud võrreldavat tabamuste arvu.

Avalikud 3D käivitusfailid, kaks suuremat kompileeritud moodulit ja mobiili avapilt võrreldi kohaliku tootmisbuildiga ning need kattusid. Varasema jõudlusauditi numbreid ei kasutatud siin uute mõõtmistena.

1. **Avapilt on mobiili ekraani jaoks liiga väike ja praegu liikumatu.**

   [DirectoryMallPoster.tsx](../src/DirectoryMallPoster.tsx) valib kuni 640 px laiusele ekraanile faili `opening-mobile.webp`. Selle tegelik mõõt on 390 × 425 px ja maht 47 576 baiti. Lauaarvuti pilt on 1680 × 672 px ja 231 430 baiti. Mobiilipildil puuduvad suurema pikslitiheduse variandid. WebKiti katses kuvati seda 390 × 425 CSS-piksli suuruselt DPR 3 ekraanil: ligikaudu 1170 × 1275 füüsilisele pikslile jaotati ainult 390 × 425 lähtepikslit. See selgitab pehmust ja kehvasti loetavaid detaile.

   [render-mall-opening.mjs](../scripts/render-mall-opening.mjs), rida 11, sunnib mõlemal salvestusel `deviceScaleFactor: 1`. Skript kasutab tavalist veebirenderdajat, tühjendab inimeste kihi ja salvestab üldvaate. See pole eraldi viimistletud suure eraldusvõimega avakaader. Kõigi tootefotode valmimist oodatakse, kuid kõigi asünkroonsete dekoratiivsete ekraanide valmimist eraldi ei kontrollita. Pildid on staatilised failid: kataloog või ruumi kujundus võib hiljem muutuda ning tavaline build neid uuesti ei genereeri.

   Pildi `fetchPriority="high"` tõstab juba avastatud pildi prioriteeti. See ei muuda pilti HTML-ist varakult avastatavaks ega paranda selle eraldusvõimet. CSS-is on pildile ainult hajumine, mitte kaameraliikumine.

2. **Esimese pildini viib liiga pikk järjestikune laadimisahel.**

   Praegune põhiahel on: HTML → rakenduse JavaScript → laisalt laaditav `Kaubamaja` → kampaaniapäring → vaate seadistuse päring → `DirectoryMall` ja avapilt → nähtavuse vaatleja → iframe → 3D käivitus. Kataloog ja osa muudest päringutest toimuvad seejuures paralleelselt.

   [server.mjs](../server.mjs), read 407–430, saadab küll kataloogi algandmed HTML-is, kuid peidab serveris koostatud kataloogivaate `[data-directory-bootstrap]{display:none}` abil. Nähtavaks alguseks jääb laadimisvaade. HTML-is pole 3D avapilti ega selle eelalaadimist.

   [DirectoryCampaignProvider.tsx](../src/DirectoryCampaignProvider.tsx), read 43–59 ja 86–92, ei monteeri kataloogi enne kampaania lahendamist. Alles seejärel käivitub [useDirectoryPresentation.ts](../src/useDirectoryPresentation.ts) päring. Mõlemal päringul on 5-sekundiline katkestuspiir. See ei tähenda tavalist kümnesekundilist kohustuslikku ootamist, kuid aeglased või vigased vastused võivad lisada märgatava järjestikuse viivituse. Kui vaate seadistus jääb lahendamata, valitakse lõpuks tavaline kataloog.

   [Kaubamaja.tsx](../src/Kaubamaja.tsx), read 239–241, näitab vaatesätte ootamise ajal tühja tumedat plokki. Avapilt ja „Laeb…” ilmuvad alles järgmises etapis. Telefoni külmas katses algas avapildi päring umbes 1,37 s, lauaarvutil 1,78 s pärast navigeerimist. Need viivitused tekivad enne pildi allalaadimist.

   Iframe ootab lisaks `IntersectionObserver` tulemust. See on mõistlik väljaspool ekraani oleva vaate ja ressursisäästu jaoks, kuid esimesel ekraanil oleva avavaate puhul saab käivituse ajastust täpsustada. Kõigi kasutajate jaoks tingimusteta 3D eelalaadimine läheks vastuollu olemasoleva andmesäästu ja vähendatud liikumise loogikaga.

   Server ootab enne HTML-i saatmist ka kataloogi ja lugude päringuid; kataloogil on 60 s serverivahemälu. Uutes katsetes polnud serveri vastuse algus peamine viivitus, kuid aeglase algandmeallika korral vajab ka see tee tähtaegu ja sobivat vahemälu. Pelgalt brauseris laadimisteksti peitmine seda ei lahenda.

3. **WebKiti katses laaditi mobiili jaoks alla mõlemad avapildid.**

   Ressursilogis olid nii `opening-mobile.webp` kui ka `opening-desktop.webp`; kuvamiseks valitud `currentSrc` oli mobiilipilt. Failide kogumaht on umbes 279 kB ehk ligi kuus korda üksiku mobiilipildi maht.

   Eraldi väike WebKiti katse näitas mehhanismi: otse HTML-is parsitud `<picture>` laadis ainult mobiilipildi; kui `img.src` määrati enne elemendi lisamist `<picture>` sisse, laaditi mõlemad. React DOM-i pildielemendi loomine määrab samuti `src` enne lõpetatud puu monteerimist. See toetab DOM-i ehitusjärjekorra selgitust; täpne paranduse variant tuleb kontrollida tegeliku komponendi ja Suspense'i ülemineku peal.

   Soovitus on teha avapilt algsest HTML-ist õigesti valitavaks ning kujundada mobiili/lauaarvuti ja pikslitiheduse valik nii, et brauser ei käivitaks kõrvalist suurt allalaadimist. Lihtsalt mõlema faili `preload` lisamine suurendaks sama probleemi.

4. **3D käivitus sisaldab märkimisväärset arvutust ka siis, kui failid on vahemälus.**

   [mall.js](../public/kaubamaja3d/atrium/mall.js), read 33–40, loob renderdaja ja inimeste geomeetria juba enne hooneplaani laadimist. [mall-people.js](../public/kaubamaja3d/atrium/mall-people.js), read 18–26, valmistab ette palju keha-, riiete- ja esemete geomeetriaid ning instantsipuhvreid. Pärast kataloogi saabumist ehitatakse ruum, valmistatakse ette navigeerimisvõrgud ja alles seejärel esimene vaade.

   [mall-layout.js](../public/kaubamaja3d/atrium/mall-layout.js), read 116–126, täidab iga navigeerimisvõrgu sünkroonses tsüklis. `yieldToBrowser()` on võrkude vahel, mitte iga võrgu sisemises töös. Ka ruumi loomise osad on üksikute katkestuste vahel suured.

   [mall-renderer.js](../public/kaubamaja3d/atrium/mall-renderer.js), read 213–250, valmistab ette nähtavusandmed ja worker'i sisendi, laadib tekstuurid GPU-sse, kompileerib materjalid ning renderdab avavaate 8 × 6 ehk 48 osana. `prime()` annab iga nelja osa järel juhtimise järgmisele animatsioonikaadrile. See on teadlik mälukulu ja reageerimisvõime kompromiss. `prepare()` teeb ka sünkroonse `getContext().finish()` kutse. Seejärel ootab [mall.js](../public/kaubamaja3d/atrium/mall.js), rida 347, veel kolme õnnestunud renderdust enne `mall:ready` sõnumit.

   Chrome'i käivituses mõõdeti kuni 378 ms pikkust põhitegevuslõime tööd; korduskülastusel kuni 436 ms. Aeglustatud profiili suurim töö kestis 1564 ms. Need ajad ei määra iga funktsiooni täpset osakaalu: selleks oleks vaja funktsioonide kaupa profiili. Küll aga kinnitavad need, et võrgu kiirendamine üksi ei kõrvalda käivituskulu. Sünkroonsete GPU ootamiste vähendamist toetavad ka [MDN-i WebGL soovitused](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices#avoid_blocking_api_calls_in_production).

   Osa dekoratsioonist on juba õigesti taustale viidud. [mall-interior-panorama.js](../public/kaubamaja3d/atrium/mall-interior-panorama.js), read 8–18, alustab sisemise LED-ekraani loomist ootamata selle lõppu. Seega pole õige väita, et kogu käivitus ootab kõiki LED-atlaseid. Samal ajal ootab [mall-interior.js](../public/kaubamaja3d/atrium/mall-interior.js), rida 333, totemite, fassaadi ja katuse ekraani ettevalmistust. Fassaadi puhul kuulub sinna ka staatilise pildi laadimine, kuigi avakaamera on sees.

5. **Valmisoleku järel lisandub tahtlik paus ja fotouuendustest tingitud kaamera peatumine.**

   [directoryMall.css](../src/directoryMall.css), rida 33, hajutab avapilti 650 ms. [DirectoryMall.tsx](../src/DirectoryMall.tsx), rida 208, saadab selle lõpuni `paused: true`; varumehhanism vabastab taasesituse 900 ms järel. Mõõtmistes lisas see ligikaudu 0,66–0,76 s. Praegune loogika hoiab ülemineku kaamera paigal, et varjata kaadrite erinevust.

   Veel olulisem on hilisem fotode lisamine. [mall-interior.js](../public/kaubamaja3d/atrium/mall-interior.js), rida 344, kutsub saabunud fotopartii järel `stage.invalidate({retain:true,preserveMotion:true})`. Renderdaja tühjendab taustavaadete vahemälu ning hoiab vana pilti uue valmimiseni. [mall-renderer.js](../public/kaubamaja3d/atrium/mall-renderer.js), rida 260, kasutab sel ajal fikseeritud `held.framing` väärtust. Parameetri nimi `preserveMotion` ei tähenda siin, et nähtava avakaamera liikumine jätkuks.

   Telefoni WebKiti mõlemas katses oli avanemisel rakendatud 16 tootefotot 27-st. Järgnesid partiid 24 ja 27 fotoni. Esimese nelja sekundi enamikus 500 ms intervalliga vaatlustes oli `replacingView: true` ning kaamera suum peaaegu muutumatu. Renderdatud kaadrite loendur samal ajal kasvas ligikaudu 30 kaadrit sekundis. See tähendab, et hea FPS ja `ready` olek ei tõenda kasutajale nähtavat katkematut kaameraliikumist. Liikuvad inimesed või muud kihid võivad samal ajal edasi liikuda.

   Aeglustatud katses oli avanemisel rakendatud vaid 8 fotot 27-st. Kõigi fotode ette äraootamine pole sobiv üldparandus: [mall-product-media.js](../public/kaubamaja3d/atrium/mall-product-media.js) piirab korraga laadimisi neljaga ja telefonis lahtipakitud, veel rakendamata pilte kaheksaga. Täielik ootamine ilma partiisid rakendamata võib ise edenemise peatada. Õige suund on avakaadris oluliste piltide prioriseerimine ning ülejäänud fotode uuendamine liikumist katkestamata või sobiva kaameravahetuse ajal.

6. **Päris 3D mobiilikvaliteet on eraldi kompromiss.**

   [mall-quality.js](../public/kaubamaja3d/atrium/mall-quality.js) piirab telefoni renderduspinna 800 000 piksliga, taustavahemälu 32 MiB-ga ning lülitab puuteseadmes renderdaja MSAA välja. Nõrga profiili piirid on veel väiksemad. Tekstuurid ja varjukaart on samuti väiksemad kui lauaarvutil. Need piirid on seotud varasemate mobiili mäluprobleemidega; nende pimesi tõstmine võib olukorda halvendada.

   WebKiti katses oli canvas 856 × 933 ja tausta salvestatud vaade 800 × 872 px, samal ajal kui nähtav pind DPR 3 korral oli ligikaudu 1170 × 1275 füüsilist pikslit. Aeglustatud profiilis oli renderduspind 649 × 807 px. See seletab osa sakilistest joontest ja pehmetest detailidest ka pärast laadimist.

   Parema algusmeedia renderdamine enne avaldamist võimaldab viimistletud esmamuljet ilma külastaja telefoni sama tööga koormamata. Päris 3D puhul tuleb eraldi hinnata servade silumist, tekstuuride jaotust, kaamera kompositsiooni ning mudelite visuaalset stiili. Suurem pildifail ei muuda iseenesest ruumi modelleerimise või valgustuse stiili.

7. **Mitu tavapärast optimeerimist on juba olemas.**

   [build-mall.mjs](../scripts/build-mall.mjs) koondab ja minimeerib 3D moodulid ning lisab iframe'i HTML-i `modulepreload` lingid. Avalik server saatis kontrollitud JavaScripti Brotli pakitult. Kahe suurema mooduli ja käivitajate võrgumaht oli Chrome'i külmas katses ligikaudu 294 kB, lisaks hostrakenduse ligikaudu 204 kB JavaScripti. Need pole kogu lehe mahud: pildid, fondid, HTML ja stiilid lisanduvad.

   Seega pole „lisame pakkimise” või „laadime Three.js ühe failina” siinse probleemi peamine lahendus. Samuti ei laadita kogu `public/kaubamaja3d` kataloogi korraga alla. Fassaadivideo alustab alles vastava nähtavuse korral, muusika kasutaja helinupu järel ja sisepanoraam kasutab praegu tekstuure.

   Sisuräsiga 3D moodulite avalik vahemälupäis oli siiski ainult `public, max-age=300`, erinevalt `/assets/` aasta pikkusest muutumatu sisu vahemälust. Pikem vahemälu ja versioonitud avameedia aitavad korduskülastusi. HTML ja püsiva nimega käivitajad vajavad jätkuvalt värskendamise kontrolli; vanade avaldatud räsifailide säilitamine peab olema juurutusega kooskõlas. Vahemälu ei säilita järgmise leheavamise jaoks valmis GPU-stseeni ega navigeerimisvõrke.

Kõige sobivam lahendus sõltub sellest, millist liikumist soovime esimesel hetkel näidata.

| Variant | Mida kasutaja näeb | Tugevus | Piirang |
| --- | --- | --- | --- |
| Ainult laadimisindikaatori eemaldamine | Sama seisev pilt | Väike muudatus | Pikk ootamine jääb nähtavaks |
| Kvaliteetne avapilt koos aeglase CSS-kaameraliikumisega | Kohe liikuma hakkav kompositsioon | Väike fail ja väike käivituskulu; lihtsam sama kaadriga ühendada | Liigub pildi väljalõige, mitte ruumi detailid |
| Lühike eelsalvestatud avaklipp ja taustal valmistuv 3D | Valmis, detailidega liikuv ruum | Vastab kõige paremini soovile „hakkab kohe mängima” | Vajab väikest hästi pakitud klippi, sobitatud üleminekut ja ajutise lisakoormuse kontrolli |
| Täielikult videol põhinev esitus | Pidev salvestatud tuur | Võimaldab ühtlast kvaliteeti ja jätab 3D käivitustöö ära | Ei kajasta jooksvalt päris külastajaid ega muutuvat poe- ja tootekataloogi |

Soovitan siin lühikest, samast kaubamajast renderdatud avaklippi koos kvaliteetse esimese kaadriga ja hilisema üleminekuga päris 3D-le. Kui esimese versiooni eesmärk on võimalikult väike lisamaht ja lihtne täpne üleminek, sobib alustuseks suurema eraldusvõimega avapilt koos ettevaatliku CSS-liikumisega. Praegune avakaamera ise kasutab juba aeglast väljalõike suumi `1.006 → 1.045` 30 sekundi jooksul, mis annab lihtsamale variandile konkreetse sobitusvõimaluse. [mall-scenery.js](../public/kaubamaja3d/atrium/mall-scenery.js), rida 18.

Rakendaksin lahenduse järgmises järjekorras.

1. **Esimene kompositsioon otse HTML-i.** Server annab kaasa avaliku kampaania ja esitusviisi algse hetktõmmise koos versiooni ja ajaga. Brauser saab näidata õiget avavaadet enne Reacti ning värskendada sätteid taustal. Olemasolevat kataloogi algandmete lahendust saab laiendada. Et `createRoot()` asendab praegu serveri sisu, peab algkiht olema kas teadlikult säilitatud või õigesti hüdreeritud; pelgalt `<picture>` lisamine serverisse ei taga katkematut üleminekut. Kampaania, halduri eelvaate ja tavalise kataloogi valik peab jääma korrektseks.

2. **Valmis ja terav algusmeedia.** Renderdada oma stseenist eraldi mobiili- ja lai kompositsioon, kontrollida nähtavate poodide, tekstuuride ja dekoratsiooni valmimist ning lisada sobivad pikslitiheduse variandid. Versioonida failid koos ruumi/kataloogi visuaalse muutusega. Vältida avameedias näilisi reaalaja külastajaarve või vananenud pakkumisi. Avapilt peab olema klipi päris esimene kaader, et video käivitumine ei muudaks järsult pilti.

3. **Liikumine enne WebGL-i valmimist.** Videole `autoplay`, `muted`, `playsinline` ja vajadusel sujuv kordus; avapilt katab esimese dekodeeritud kaadri ootamise. Suuruse, bitikiiruse ja kestuse valik tuleb teha mõõtmise põhjal. Mõnesekundiline klipp peab suutma vajadusel katta ka siin mõõdetud 20-sekundilist käivitust, näiteks sobiva kordusega. Ainult `preload="auto"` ei taga kohest taasesitust. Brauseri automaatse esituse keeld peab jätma toimiva kvaliteetse pildi. Heliga automaatset käivitust ei saa üldiselt lubada; praegune kasutaja helinupp jääb sobivaks. [MDN autoplay](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay), [MDN video](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/video).

4. **3D ettevalmistus esimest vaadet säästes.** Eelisjärjekorras avakaamera ruum, pildid ja materjalid; hiljem kaugemad vaated, ülejäänud külastajate variandid ja esialgu mittenähtavad ekraanid. Jaotada navigeerimisvõrkude ja geomeetria pikad tööd väiksemateks osadeks või viia sobiv arvutus worker'isse. Tekstuuride GPU-sse saatmine ja kompileerimine vajavad endiselt eraldi eelarvet. Video näitamine raskelt töötava WebGL-i ees ei kõrvalda põhitegevuslõime seiskumisi iseenesest.

5. **Üleminek päriselt valmis liikumisele.** Ülemineku eel on nõutav terviklik sobitatud 3D-kaader ja valmis järgmine liikumine. Sobitada kaamera asend, vaatenurk, väljalõige ning liikumise ajastus; suvalisel videohetkel hajutamine praeguse fikseeritud üldvaate peale tekitaks nähtava hüppe. Paus ja täisekraan peavad toimima avameedias ning säilima vahetusel. Uus taasesitusmudel peab eristama „midagi liigub ekraanil” ja „live-3D on valmis”, sest praegune üks `state` ei kirjelda mõlemat. Pärast üleminekut vabastada klipi dekooder ja tarbetu avameedia; üheaegset video-, fassaadi- ja 3D koormust ei tohi jätta püsivaks.

6. **Fotouuenduste liikumispauside eemaldamine.** Jätkata valmis kaamera liikumist asendusvaate loomise ajal või vahetada tootefotode partiid sobiva kaameralõikega. Suurema vahemälu pimesi eraldamine oleks mobiilis riskantne; vanade ja uute kaadrite kooshoidmine peab mahtuma olemasolevasse mälueelarvesse. Muudatus tuleb kontrollida aeglaste ja ebaõnnestuvate piltidega.

7. **Meedia serveerimine ja tõrked.** [static-media.mjs](../shared/static-media.mjs) pakub juba HTTP Range päringuid ning pikaajalist vahemälu. Uue avaklipi failinimed tuleb lisada [server.mjs](../server.mjs), ridade 488–491, meediatee valikusse: praegune regulaaravaldis teenindab nii ainult olemasolevaid kindla nimega fassaadi-/panoraamvideoid ja muusikat. Üle 45 s kestev 3D käivitus, WebGL viga, käsitsi taaskäivitus, andmesääst ning vähendatud liikumine peavad jätkuvalt jätma lehe kasutatavaks. Ka vähendatud liikumise korral saab esmamulje olla terav ja valmis, kuid automaatne liikumine jääb välja.

Kontrolliksin tulemust nelja eraldi mõõdikuga: esimese valmis kompositsiooni aeg, esimese nähtava liikumise aeg, live-3D ülemineku aeg ja kaamera katkematu liikumine pärast üleminekut. Ainult FPS-i või `mall:ready` mõõtmine jätaks praegu leitud probleemi varju.

Esialgse tootearenduse sihina sobib tavavõrgu külmas avamises valmis kompositsioon kuni 1 s ja esimene nähtav liikumine kuni 1,5 s; aeglustatud 1,6 Mbit/s profiilis võiks esimese liikumise eesmärk olla kuni 2,5 s. Need on soovitatud eesmärgid, mitte selle analüüsiga saavutatud ega kõigis võrkudes garanteeritud tulemused. HTML-i vastuse aeg tuleb eraldi arvesse võtta. Avamise video või pilt peab säilitama toimiva esmamulje ka siis, kui 3D valmimine võtab kauem.

Visuaalne vastuvõtutingimus peaks olema: tavalises õnnestunud avamises pole „Laeb…” silti ega tumedat vaheplokki; esimene kompositsioon on terav ja terviklik; üleminek ei hüppa teise kaameranurka; esimese viie sekundi kaameraliikumine ei peatu saabuvate fotode tõttu; mobiili esitus ei laadi kasutamata lauaarvuti avafaili. Lisaks katsetada päris iPhone/Safaris ja keskmises Androidis külma/korduvat avamist, aeglast võrku, pööramist, pausi, täisekraani, automaatesituse keeldu ning 3D tõrget. Praegune [check-mall-loading-ui.mjs](../scripts/check-mall-loading-ui.mjs) ootab teadlikult nähtavat laadimisindikaatorit ja peatatud kaamerat hajumise ajal, seega tuleb ka selle testi oodatav kasutuskogemus muuta.

Selle analüüsi kohalikud tõendid asuvad eiratud kaustas `output/mall-opening-analysis-20261222/`: `measurements.json`, `slow-phone-measurements.json`, `picture-webkit.json`, brauseri ekraanipildid ja `measure.mjs`. Algne jõuluvaatesse jõudnud katse on eraldi `campaign-view-attempt.json` failis ning seda ei loetud 3D käivituse veaks. Põhinumbrid ja katsetingimused on siin dokumendis, et järeldused ei sõltuks kohaliku väljundkausta avaldamisest.

---

**Rakendatud 23.12.2026**

3D-vaate tavapärane avamine näitab nüüd sama kaubamaja terviklikku liikuvat avavaadet. Nähtav laadimissilt ja spinner on eemaldatud; ekraanilugejale jääb teade reaalajavaate ettevalmistusest. Tegelik 3D-mootor valmistub taustal ja võtab esituse üle 240 ms hajutusega.

Server loeb avaliku kampaania ja esitusviisi paralleelselt kataloogiga ning lisab valideeritud algandmed HTML-i. Kui valitud on tavalise kujunduse 3D-vaade, jõuavad avameedia ja päis HTML-i enne Reacti. Seadistusvastuste vahemälu on viis sekundit, päringutel 1,5 s ajalimiit; kampaania ajastust hinnatakse serveri kella järgi. Kehtiv aktiivne kampaania ei saa 3D-avakihti. Seadistuste puudumisel säilib varasem turvaline kataloogi laadimise tee. [Server](../server.mjs), [algandmete laadija](../shared/directory-bootstrap.mjs).

Avakihi käivitaja kompileeritakse väikeseks tavaliseks skriptiks ja paigutatakse pärast viewport-metaandmeid, kuid enne rakenduse mooduleid. Katses ootas WebKit ka `async` skriptidega põhirakenduse taga; varane käivitaja eemaldab selle sõltuvuse. HTML-i osade kaupa saabumisel oodatakse avameedia ja pausinupu täielikku märgistust, mitte kogu lehe laadimist. React võtab üle **sama videoelemendi** ja kontrolleri, säilitades video kella ja kasutaja pausi. [Avakihi kood](../public/kaubamaja3d/atrium/opening.js), [Reacti ühendus](../src/DirectoryMallPoster.tsx), [kompileerimine](../scripts/build-mall.mjs).

Uus meedia on renderdatud enda stseenist, koos valmis dekoratsiooni ja tootepiltidega ning ilma sünteetiliste külastajateta. Kaheksasekundiline vaikne H.264 klipp kordub sujuvalt; esimest dekodeeritud kaadrit katab vastav WebP-avapilt. Brauseri komposiitor liigutab ka pilti vaikselt sama üldkaamera suumis. Mobiil laadib ainult mobiilivariandi.

| Variant | Mõõt | Avapilt | Videoklipp |
| --- | --- | ---: | ---: |
| Mobiil | 780 × 850 | 105 642 baiti | 859 603 baiti |
| Lauaarvuti | 1680 × 672 | 195 538 baiti | 1 337 924 baiti |

Videod toetavad Range-päringuid ning alguses asuv MP4 indeksiinfo võimaldab alustada enne kogu faili saabumist. Versioonitud videod ja pildid kasutavad pikaajalist vahemälu; käivitusskript ja selle CSS valideeritakse uuesti. Klipi dekooder vabastatakse pärast 3D-le üleminekut. Avameedia ei käivitu automaatselt andmesäästu, vähendatud liikumise ega hiljutise brauserikrahhi taastumise korral. Automaatse videoesituse keeld jätab tööle valmis avapildi; heli vajab endiselt eraldi kasutajatoimingut.

Kaamera üleminek kasutab avakihi tegelikku animatsiooniaega ja kuvasuhet. `mall:reveal` / `mall:reveal-ready` kinnitavad sobitatud 3D-kaadri enne hajumist. Saabuvad tootefotod säilitavad nüüd avakaamera liikumise ka senise kaadri hoidmise ajal. Tegelaste ja mõlema korruse liikumisteede ettevalmistus annab brauserile väikeste tööpartiide vahel tööaega. Telefoni seniseid renderdus- ja mälupiire ei suurendatud. Muudatus puudutab avakaamerat ja sama tüüpi vahemälukaadreid; hilisemate 3D-parallaksiga filmikaadrite täielik asünkroonne uuendamine ei ole selle muudatuse osa.

**Kontrollid ja mõõtmised**

Tootmisbuildi katses peatati põhirakenduse JavaScripti vastus tahtlikult, kuni avameedia juba töötas. See tõendab, et avavaade ei sõltu Reacti ega kliendi seadistuspäringute valmimisest. Katse kasutas kohalikku serverit, testseadistusi ja 30 viivitusega tootepilti. HTTP-proksi tihendas teksti gzipiga, et kohalik aeglase võrgu test arvestaks avaliku CDN-i tihendusega. WebKiti kohaliku HTTP-proksi puhul eemaldati ainult HTTPS-ile sundimise CSP-direktiiv; tootmise turvapoliitikat ei muudetud. Tegelikke külastusi ega seadistusi testidega ei kirjutatud.

| Profiil | Avapilt dekodeeritud | Klipp mängib enne rakendust | 3D nähtav |
| --- | ---: | ---: | ---: |
| Chrome, lauaarvuti | 0,09 s | 0,33 s | 4,80 s |
| WebKit, iPhone 13 ekraaniprofiil | 0,27 s | 0,38 s | 4,92 s |
| Chrome, Pixel 7, CPU ×4, 1,6 Mbit/s, 75 ms | 1,33 s | 2,89 s | 19,77 s |

Need on lokaalse kontrollkatse üksikmõõtmised, mitte avaliku lehe SLA ega algse auditi otsene kiirusvõrdlus: kataloog ja võrgutee on erinevad ning rakendust hoiti tahtlikult tagasi. Avapildi mõõdik ei ole paint-mõõdik; video mõõdik nõuab vähemalt 0,15 s edasi liikunud taasesitust. Valmis pildi suum liigub juba enne video saabumist. Füüsilise iPhone'i ega Android-telefoni jõudlust need emulatsioonid ei tõenda.

Läbitud kontrollid:

- 38 Node'i testi: algandmete valideerimine ja vahemälu, kampaania ajapiirid, sünkroonsete ja osade kaupa valmistatud liikumisteede samaväärsus, ehitus, fotod, sujuvus ja GPU mälueelarved.
- 14 olemasolevat Vitesti testi esitusviisi, kampaania ja taastumise kohta; kataloogi serveri HTML-i regressioonikontroll.
- Chrome'i ja WebKiti kasutajaliidese katsed: paus, heli, kerimine, täisekraan, vähendatud liikumine, andmesääst ja korduskatse pärast viga.
- Tootmisbuildi katsed: avavaade enne rakendust, sama videoelemendi säilimine, enne Reacti tehtud pausi säilimine, paigutuse püsimine, ainult õige ekraanivariandi laadimine, Range-päringud ja dekoodri vabastamine.
- Kõigis kolmes liikuvas profiilis jätkus avakaamera suum viie sekundi jooksul, samal ajal kui fotode rakendamine jõudis 16–20 pildilt kõigi 30 pildini. GPU vahemälu jäi olemasolevasse eelarvesse.
- WebGL-konteksti kadumisest taastumine ja WebGL-i puudumise järel käsitsi korduskäivitus; eraldi automaatesituse keeluga katse läbis pildi kaudu avamise ja 3D-le ülemineku.
- `npm run lint`, `npm run build:app` ja `git diff --check`.

Korratavad käsud: `npm run test:mall-opening`, `npm run check:mall-opening` (pärast tootmisbuildi) ja `npm run check:mall-loading-ui` (kohaliku arendusserveriga). Uued kontrollid asuvad [tootmisvaate katses](../scripts/check-mall-opening.mjs) ning [algandmete](../scripts/test-directory-bootstrap.mjs) ja [ettevalmistuse](../scripts/test-mall-preparation.mjs) testides. Kohalikud tulemused ja ekraanipildid asuvad `output/mall-opening-implementation/`; automaatesituse keelu tulemus on selle `autoplay/` alamkaustas.

Avameedia uuendamiseks on `npm run render:mall-opening`; see vajab kohalikku 3D-eelvaadet, Chrome'i ja `ffmpeg`-i. Valmis kaadreid kasutab kordusenkodeerimine `--encode-only`. Järgmise visuaalse uuenduse korral tuleb suurendada failiversiooni nii renderdusskriptis kui ka `shared/mall-opening.mjs` failis, sest praegused `v2` failid on pikaajalises vahemälus.

See teostusraport kirjeldab avaldamisele eelnenud kohalikke kontrolle. Kasutaja andis seejärel korralduse muudatused avaldada. Kampaania või esitusviisi avalikke valikuid see muudatus ei muuda.
