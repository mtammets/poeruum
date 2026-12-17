# Jõulufilm läbipaistval fassaadiekraanil

Ülemise korruse esiklaasi siseküljel on väljapoole suunatud LED-kile simulatsioon. Ekraani keskpunkt on `(0, 8.44, 10.52)` ja suurus `24.3 × 5.75` stseeniühikut. Ülemine ja alumine serv vastavad klaasi tegelikele servadele (5.565–11.315), mitte eraldi oletatud kõrgusele. Sissepääsu ümmargune logo jääb oma senises asukohas ekraani ette. Fassaadikaader mahutab ekraani ka telefoni püstivaatesse.

## Sisu ja kadreering

Fassaadil mängib `christmas-facade-v6.mp4`: senine jõululugu vaheldub 24-sekundilise uue pühadetervitusega. Tervituses kasvab smaragdrohelisel taustal kuldsest lindist ruumiline kuusk, liiguvad valgusosakesed ning kiiguvad metallist ja pärlmutterläikega jõuluehted. Suur kiri „Häid pühi!” ning „Rõõmu igasse hetke.” on paigutatud ekraani mõõtmete ja ukse kohal oleva ümara märgi järgi. Bodoni Moda peened jooned on lõppvideo jaoks tugevdatud, et tekst jääks LED-pinnal loetavaks.

Jõululugu kasutab muutmata kodulehe `createChristmasVitrine(canvas)` animatsiooni: jõuluvana sõidab saaniga, päkapikud pakivad ning kingitused jõuavad kodudesse. Kaamera jälgib teekonda ja näitab algseid lähikaadreid. Kaader renderdatakse otse LED-i kuvasuhtesse. Tegelasi ei venitata ning filmil pole tühje ääri; lumised külad ja maastik täidavad pinna. Lähikaadrites jääb tausta loomulikult servade taha.

Varasem fikseeritud panoraam ja ekspordiks lisatud dekoratsioonid on eemaldatud. Kodulehe jõuluteema lähtekood vastab fassaaditöö eelsele versioonile. LED-i jaoks ei käivitata vaataja seadmes teist 3D-jõulustseeni.

## Meedia taastootmine

Käivita arendusserver ja `npm run render:mall-christmas`. Vajadusel määra `MALL_ORIGIN`. Vajalikud on Playwrighti Chrome ja H.264 kodeerimisega FFmpeg. `--samples` loob näidiskaadrid, `--measure` kontrollib täituvust ilma videot kodeerimata.

Versioon `christmas-facade-v4.mp4` on 51,4-sekundiline 30 FPS helirajata H.264 film (4 578 008 baiti ehk 4,37 MiB). Lähtekaadrid renderdatakse 1920 × 454 ja lõppvideo 1280 × 302 pikslit; mõõtmete minimaalne ümardamine on vajalik kodeki jaoks. Silmuse liitekoht sulatatakse eksportimisel kokku. PNG-poster jääb nähtavale vähendatud liikumise seadistuse või videovea korral.

### Pühadetervitus ja V6 programm

Arendusserveri töötamise ajal käivita `node scripts/render-facade-greeting.mjs`, seejärel `node scripts/assemble-facade-greeting.mjs`. `MALL_ORIGIN` määrab vajadusel serveri aadressi; renderduse `--samples` loob ainult näidiskaadrid. Kujunduse lähtekood on `scripts/visuals/facade-holiday-greeting.mjs`; kasutusel on projekti kohalikud Bodoni Moda ja Manrope fondid. Väljundid, sealhulgas 2560 × 604 master, kirjutatakse kausta `output/facade-holiday-20261216/`.

V6 kestab 72,6 sekundit: 1280 × 302, 30 FPS, H.264, helirajata. Üks fail sisaldab mõlemat klippi ja 1,2-sekundilisi hajumisi. Tervitus algab 48,6 sekundil ja on täielikult nähtav 49,8 sekundil; tagasihajumine kestab 71,4–72,6 sekundit. Vana filmi alguse 0,4-sekundiline kaameralõige jäetakse programmist välja, et see ei katkestaks hajumist. Ring jätkub järgmise järjestikuse külakaadriga. Algne V4 fail säilib muutmata. Poster vastab V6 esimesele kaadrile.

Kogu kujundus renderdatakse ette. Brauseris on endiselt üks videotekstuur, üks dekooder ja senised kaks joonistuskäsku. Uue kujunduse jaoks ei lisata töötavasse 3D-vaatesse osakesi, valgusteid ega geomeetriat.

Film sisaldab tavalist värvipilti. Eraldi läbipaistvusmaski pole vaja: LED-punktide vahed jäävad läbipaistvaks ja väliskülje keskmine katvus on umbes 47%. Jõulufilm kuvatakse ainult väljapoole; siseküljel on eraldi [valguspanoraam](kaubamaja-sisepanoraam.md). Maja sisemus on väljast endiselt läbi ekraani nähtav. Värvipildist tuletatud materjal vähendab samas mõõdus maskiga video dekodeeritavate pikslite arvu poole võrra. Uue avaldatud sisu korral tuleb failinimes versiooninumbrit tõsta; V1/V2 failid säilivad vanemate vahemällu salvestatud moodulite jaoks.

## Jõudlus ja laadimine

Ekraan kasutab ühte videotekstuuri ning koos kahe ühendatud kinnitusliistuga lisab kaks joonistuskäsku. Video laaditakse esimesel välisküljelt nähtaval kaadril. Nähtavus sõltub tegelikust kaamerast: kaamera peab paiknema ekraani ees ning ekraani ristkülik peab lõikuma kaamera vaatepüramiidiga. Nii paistab film ka aatriumi lähedases üldvaates läbi esiklaasi; kaadri märgend „sisevaade” ei peida enam füüsiliselt nähtavat ekraani. Taasesitus peatub ekraani taga või sellest eemale vaadates, peidetud lehel, peatatud live-vaates ja vähendatud liikumise seadistusega.

Versioonitud MP4 saab aasta pikkuse brauserivahemälu. Server toetab baitvahemikke (`206`), `HEAD`- ja tingimuslikke päringuid ning voogedastab faili kettalt. Server ei renderda animatsiooni. Esmakordne vaatamine lisab video allalaadimise mahu; korduv silmus kasutab sama faili.

LED-klipp ei väljasta heli ega muuda Siiruse ühendust. Avaliku lehe salvestatud teema ja vaaterežiim jäävad eraldi adminiseadistusteks.

## Kontrollid

16.12.2026 üldvaate parandus on mõlemas kohalikus lähtekoodikoopias, **Pi-le paigaldamata**. `node scripts/check-facade-angles.mjs` kontrollib mõlemat aatriumi üldvaadet, ekraani tagakülge, ekraanist eemale vaatamist ja tavapärast fassaadiplaani. Samuti kontrollitakse päris video uuenemist, pausi, vähendatud liikumist ning ühe ekraani ja ühe videodekoodri säilimist. `FACADE_ANGLES_PROFILE=phone` kasutab WebKiti telefoniprofiili. [Vaated ja tulemused](../output/facade-angles-20261216/review.html).

`npm run test:mall-facade` kontrollib klaasi täiskõrgust, kaamera sobivust eri kuvasuhetes ning video HTTP-vahemälu ja baitvahemikke. `node scripts/check-mall-facade.mjs` kontrollib videot, tekstuuri kaadrite uuenemist, peatamist, vähendatud liikumist ja sisevaadet ning salvestab kaks eri hetke väliskaadrit. `FACADE_PROFILE=phone` ja `tablet` kasutavad WebKiti seadmeprofiile; see ei asenda katset füüsilise iPhone'i või iPadiga.

Pi mõõtmised ja avaldamise kontrollid salvestatakse kohaliku Pi-projekti `output/facade-motion-20261215/` kausta. Kaadri diagnostika kasutab lisaks `getVideoPlaybackQuality()`-le ka `textureVersion`-it, sest WebKiti esimene meetod võib tagastada nullid.

V6 brauserikontroll on `node scripts/check-facade-greeting.mjs`. See kontrollib tegelikku videokaadrite saabumist, pausi, vähendatud liikumist, sisevaate peatamist, ühe ekraani säilimist ning telefoni kadreeringut. [Tervituse eelvaade](../output/facade-holiday-20261216/review.html), kaadrid ja aruanded on kaustas `output/facade-holiday-20261216/`; Pi paigalduse ja seadmel tehtud kontrollide aruanded asuvad sama nimega kaustas kohalikus Pi-projektis.
