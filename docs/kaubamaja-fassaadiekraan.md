# Jõulufilm läbipaistval fassaadiekraanil

Ülemise korruse esiklaasi siseküljel on väljapoole suunatud LED-kile simulatsioon. Ekraani keskpunkt on `(0, 8.44, 10.52)` ja suurus `24.3 × 5.75` stseeniühikut. Ülemine ja alumine serv vastavad klaasi tegelikele servadele (5.565–11.315), mitte eraldi oletatud kõrgusele. Sissepääsu ümmargune logo jääb oma senises asukohas ekraani ette. Fassaadikaader mahutab ekraani ka telefoni püstivaatesse.

## Sisu ja kadreering

Film kasutab muutmata kodulehe `createChristmasVitrine(canvas)` animatsiooni: jõuluvana sõidab saaniga, päkapikud pakivad ning kingitused jõuavad kodudesse. Kaamera jälgib teekonda ja näitab algseid lähikaadreid. Kaader renderdatakse otse LED-i kuvasuhtesse. Tegelasi ei venitata ning filmil pole tühje ääri; lumised külad ja maastik täidavad pinna. Lähikaadrites jääb tausta loomulikult servade taha.

Varasem fikseeritud panoraam ja ekspordiks lisatud dekoratsioonid on eemaldatud. Kodulehe jõuluteema lähtekood vastab fassaaditöö eelsele versioonile. LED-i jaoks ei käivitata vaataja seadmes teist 3D-jõulustseeni.

## Meedia taastootmine

Käivita arendusserver ja `npm run render:mall-christmas`. Vajadusel määra `MALL_ORIGIN`. Vajalikud on Playwrighti Chrome ja H.264 kodeerimisega FFmpeg. `--samples` loob näidiskaadrid, `--measure` kontrollib täituvust ilma videot kodeerimata.

Versioon `christmas-facade-v4.mp4` on 51,4-sekundiline 30 FPS helirajata H.264 film (4 578 008 baiti ehk 4,37 MiB). Lähtekaadrid renderdatakse 1920 × 454 ja lõppvideo 1280 × 302 pikslit; mõõtmete minimaalne ümardamine on vajalik kodeki jaoks. Silmuse liitekoht sulatatakse eksportimisel kokku. PNG-poster jääb nähtavale vähendatud liikumise seadistuse või videovea korral.

Film sisaldab tavalist värvipilti. Eraldi läbipaistvusmaski pole vaja: LED-punktide vahed jäävad läbipaistvaks ja väliskülje keskmine katvus on umbes 47%. Jõulufilm kuvatakse ainult väljapoole; siseküljel on eraldi [valguspanoraam](kaubamaja-sisepanoraam.md). Maja sisemus on väljast endiselt läbi ekraani nähtav. Värvipildist tuletatud materjal vähendab samas mõõdus maskiga video dekodeeritavate pikslite arvu poole võrra. Uue avaldatud sisu korral tuleb failinimes versiooninumbrit tõsta; V1/V2 failid säilivad vanemate vahemällu salvestatud moodulite jaoks.

## Jõudlus ja laadimine

Ekraan kasutab ühte videotekstuuri ning koos kahe ühendatud kinnitusliistuga lisab kaks joonistuskäsku. Video laaditakse esimesel välisküljelt nähtaval kaadril. Taasesitus peatub sisevaates, peidetud lehel, peatatud live-vaates ja vähendatud liikumise seadistusega.

Versioonitud MP4 saab aasta pikkuse brauserivahemälu. Server toetab baitvahemikke (`206`), `HEAD`- ja tingimuslikke päringuid ning voogedastab faili kettalt. Server ei renderda animatsiooni. Esmakordne vaatamine lisab video allalaadimise mahu; korduv silmus kasutab sama faili.

LED-klipp ei väljasta heli ega muuda Siiruse ühendust. Avaliku lehe salvestatud teema ja vaaterežiim jäävad eraldi adminiseadistusteks.

## Kontrollid

`npm run test:mall-facade` kontrollib klaasi täiskõrgust, kaamera sobivust eri kuvasuhetes ning video HTTP-vahemälu ja baitvahemikke. `node scripts/check-mall-facade.mjs` kontrollib videot, tekstuuri kaadrite uuenemist, peatamist, vähendatud liikumist ja sisevaadet ning salvestab kaks eri hetke väliskaadrit. `FACADE_PROFILE=phone` ja `tablet` kasutavad WebKiti seadmeprofiile; see ei asenda katset füüsilise iPhone'i või iPadiga.

Pi mõõtmised ja avaldamise kontrollid salvestatakse kohaliku Pi-projekti `output/facade-motion-20261215/` kausta. Kaadri diagnostika kasutab lisaks `getVideoPlaybackQuality()`-le ka `textureVersion`-it, sest WebKiti esimene meetod võib tagastada nullid.
