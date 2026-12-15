# Läbipaistev jõuluekraan esifassaadil

Ülemise korruse esiklaasi siseküljel on väljapoole suunatud LED-kile simulatsioon. Ekraani keskpunkt on `(0, 9.2, 10.52)` ja suurus `24.3 × 3.4` stseeniühikut. Alumine serv jääb sissepääsu ümmargusest logost kõrgemale. Klaaspostid, käiguteed ja olemasolevad sildid säilivad. Kaameraringis on lisaks kogu ekraani näitav fassaadikaader, mis mahutab selle ka püstisesse telefonivaatesse.

Sisu pärineb kaubamaja olemasolevast jõuluteema animatsioonist: jõuluvana, saan, päkapikud ja kingituste viimine. `createChristmasVitrine(..., {facadeExport: true})` eemaldab eksportimisel pideva maastikutausta ja kasutab kogu LED-pinda täitvat püsivat panoraamkaadrit. Tavaline jõuluteema kasutab senist vaikeseadistust.

## Meedia taastootmine

Käivita arendusserver ja `npm run render:mall-christmas`. Vajadusel määra `MALL_ORIGIN`. Vajalikud on Playwrighti Chrome ja H.264 kodeerimisega FFmpeg. `--samples` loob ainult näidiskaadrid.

Versioon `christmas-facade-v2.mp4`:

- 51,4 sekundit, 30 kaadrit sekundis; silmuse liitekoht sulatatakse eksportimisel kokku.
- H.264, 1280 × 360, 6 057 117 baiti (5,78 MiB), helirajata.
- Ülemine pool sisaldab värvipilti ja alumine pool halltoonides läbipaistvusmaski. Shader ühendab need LED-punktideks. Safari ega Pi ei vaja läbipaistva video erikoodekit.
- PNG-poster kasutab sama paigutust ning jääb nähtavale vähendatud liikumise seadistuse või videovea korral.
- Failid on genereeritud projekti enda animatsioonist. Uue avaldatud sisu korral tuleb failinimes versiooninumbrit tõsta.

## Jõudlus ja laadimine

Majas ei käivitata teist 3D-jõulustseeni. Ekraan kasutab ühte videotekstuuri ning koos kahe ühendatud kinnitusliistuga lisab kaks joonistuskäsku. Video laaditakse esimesel välisküljelt nähtaval kaadril. Taasesitus peatub sisevaates, peidetud lehel, peatatud live-vaates ja vähendatud liikumise seadistusega. Sisekülg on nõrgalt helendav ning valdavalt läbipaistev.

Versioonitud MP4 saab aasta pikkuse brauserivahemälu ning server toetab baitvahemikke (`206`), `HEAD`- ja tingimuslikke päringuid. Fail voogedastatakse kettalt. Server ei renderda animatsiooni. Esmakordne vaatamine lisab video allalaadimise mahu; korduv silmus kasutab sama faili.

LED-klipp ei väljasta heli ega muuda Siiruse ühendust, reklaame või muusikat. Avaliku lehe salvestatud teema ja vaaterežiim jäävad eraldi adminiseadistusteks.

## Kontrollid

`npm run test:mall-facade` kontrollib paigutust eri kuvasuhetes ja video HTTP-vahemälu/range-käitumist. `node scripts/check-mall-facade.mjs` kontrollib päris brauseris videot, tekstuuri kaadrite uuenemist, peatamist, vähendatud liikumist ja sisevaadet. `FACADE_PROFILE=phone` ja `tablet` kasutavad WebKiti vastavate seadmeprofiilidega; see ei asenda katset füüsilise iPhone'i või iPadiga.

Pi mõõtmised ja avaldamise kontrollid salvestatakse kohaliku Pi-projekti `output/facade-christmas-20261215/` kausta. Kaadri lugemise diagnostika ei tugine ainult `getVideoPlaybackQuality()`-le, sest WebKiti teostus võib tagastada nullid; `textureVersion` kinnitab ka videotekstuuri tegelikku uuenemist.

15.12.2026 Pi 4 kontroll: 60-sekundilise väliskaadri mõõtmise jooksul 28–30 FPS, stabiilse osa kaadriaja p95 kuni 33,4 ms; nähtud ka silmuse taaskäivitumist. Test hõlmas lisaks peatamist ja sisevaadet. Kaamerakaadri ettevalmistamine ja käivitumine ei kuulu stabiilse kaadriaja väitesse. Pärast katset taastati tavaline live-kaameraring; Siiruse mängija jätkas samas protsessis.

Panoraamparandus: kaamera ei jälita enam üksikut tegelast. Olemasolevat küla jätkatakse mõlemas servas sama kujunduskeelega. Eksport kontrollib kõiki 1560 kaadrit: üheski 16 laiussektorist ei jää sisu puudu ning jõuluvana koos saani ja põhjapõdraga jääb kaadrisse. Piiride tegelik mõõtmine annab vertikaalselt vähemalt 1,9% varu; väikseima täituvusega sektori nähtav sisu katab vähemalt 16,7% sektori pindalast. See jätab alles läbipaistvuse dekoratsioonide vahel. `--measure` mõõdab kadreeringut ilma videot kodeerimata. V1 failid säilivad vanemate vahemällu salvestatud moodulite jaoks.
