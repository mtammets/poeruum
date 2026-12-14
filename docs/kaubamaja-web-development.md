# Kaubamaja veebivaate arendus

- Haru: `codex/kaubamaja-veebivaade`.
- Alus: `origin/main`, `b347526`.
- Eraldi töökaust: `../Poeruum-kaubamaja-veebivaade`.
- Käivitamine: `npm run dev:kaubamaja` (Node 22/24).
- Kaubamaja live-teema: <http://kaubamaja.localhost:5177/?theme=default&mall=3d>.
- Tavavaade: <http://kaubamaja.localhost:5177/?theme=default&mall=standard>.

## Kaubamaja leht live-teemaga

Live-vaade asub kaubamaja lehe ülaosas, päise all, samas kohas nagu jõuluteema.
Kaubamaja päis, poed, tooted, otsing ja jalus jäävad alles ning lehte saab tavaliselt
kerida. Live-pildi peal ei ole tekste, juhtnuppe ega laadimis- või veateateid.
Poodide füüsilised sildid ja logod on osa 3D-majast. Abitehnoloogia jaoks on
vaatel nimi, nähtavat teksti ei lisata.

Kui live-pildil on klaviatuurifookus, peatab/jätkab tühik liikumist ning F avab/sulgeb
brauseri täisekraani. Need klahvid ei sega otsinguväljale kirjutamist ega lehe kerimist.
Vähendatud liikumise eelistuse korral jääb algkaader paigale. Kui WebGL ei käivitu,
tehakse nähtaval lehel kuni kolm automaatset korduskatset ilma tekstikihtideta.

Stseen pärineb `appzone/raspberry-pi/poeruum-kaubamaja/public` 14.12.2026
versioonist; algfailide kontrollsummad on `public/kaubamaja3d/source.json`.
See on iseseisev veebikoopia, mitte töötava Pi lehe raam. Pi hilisemad muudatused
ei kandu siia automaatselt.

## Live-andmed ja koormus

`GET /api/mall/live` annab avalike poodide külastusaktiivsuse: `version`, `state`,
`observedAt`, `hall` ja `stores: [{id,count}]`. Vastuses pole külastajate tunnuseid,
tootevaatamisi, tugitegevust, kontosid ega avaldamata poodide andmeid.

`shared/mall-live-server.mjs` kasutab olemasolevat piiratud `mall_display_scene`
lugemisõigust serveris. Kõik sama serveriprotsessi lugejad jagavad üht hetkeseisu
ja üht pooleliolevat päringut. Lugemine toimub nõudmisel kuni kord 10 sekundi
jooksul; lugejateta pole taustapäringuid. Tõrke korral kasvab korduskatse vahe
kuni minutini. HTTP vastus toetab ETag-i, HEAD-i ning brauseri/CDN-i vahemälu.
Mitme tootmisprotsessi või serveri korral tuleb koondamise vahemälu nende vahel
jagada; praegune piirang kehtib ühe protsessi kohta.

Brauser küsib väikest hetkeseisu umbes iga 10–11 sekundi järel ning peatab nii
päringud kui joonistamise peidetud vahelehel ning live-pildi ekraanilt ära kerimisel.
Stseen laaditakse alles vaate lähedale jõudmisel. Stseen kasutab kuni 24 kohalikku
tegelast tegeliku koondaktiivsuse kujutamiseks. Need pole avalikud isikutunnused
ega individuaalsete inimeste täpsed teekonnad. Väikese arvu korral vastab aktiivsete
tegelaste sihtarv loendusele; suurema hulga korral kasutatakse proportsionaalset
valikut. Saabumine ja lahkumine toimuvad kõndides.

Null külastajat tähendab null väljamõeldud külastajat; kojamees, infolaua töötaja,
kohviku töötaja ja muu majaelu jätkavad. Üle 35 sekundi vanune või katkenud
andmevoog lõpetab külastajate aktiivsuse ning laseb neil väljuda. Liikumine jääb
brauserisse; server ei renderda videot ega saada iga animatsioonikaadrit võrku.
Kataloog ja tootepildid tulevad eraldi avalikust kataloogist lehe laadimisel.
Siiruse muusikamängijat sellesse veebivaatesse lisatud ei ole.

## Seadistus ja avaldamine

Server vajab olemasolevate avalike Supabase'i seadete kõrval muutujat
`MALL_LIVE_DISPLAY_TOKEN`. See on ainult serverile: sellele ei tohi panna
`VITE_` prefiksit ega lisada seda Git-i. Kohaliku arenduse lugemisluba on
ignoreeritud `.env.local` failis õigustega 0600. Avaliku keskkonna jaoks tuleb
seadistada eraldi piiratud ja tühistatav lugemisluba serveri keskkonnamuutujasse.

Halduses **Kaubamaja → Veebivaade** (`/admin/kaubamaja?view=presentation`) saab
valida tavavaate või 3D-vaate. Salvestamine nõuab admini õigusi ning kontrollib
revisjonikonflikte. URL-i eelvaade on lubatud arenduses või kontrollitud adminile.
Aktiivse jõulu- või Musta Rähni kampaania ajal kasutatakse endiselt kampaania
avavaadet; kampaania lõppedes taastub salvestatud veebivaade.

Tootmisserverisse pole selle töö käigus koodi avaldatud. Admini valiku jaoks on
endiselt vaja rakendada `202612140002_directory_presentation.sql` ja avaldada
selle haru kood. Live lugemine kasutab juba olemasolevat RPC-d ning ei vaja uut
andmebaasimigratsiooni. Kohalik eelvaade on ühendatud tegeliku aktiivsusvooga.

Node-server teenindab stseenifaile õige MIME-tüübiga. Ainult stseeni HTML lubab
sama päritolu raami; tavalehed säilitavad `X-Frame-Options: DENY`. Stseen kasutab
väliseid mooduleid, mitte CSP erandit inline-skriptidele. Renderi staatilise
hostimise päisereeglite skriptis on sama stseeni erand; tegeliku hostingu päised
tuleb avaldamisel üle kontrollida.

## Kontrollitud 14.12.2026

- TypeScript, muudetud failide lint ja tootmisbuild läbisid.
- 12 esitusvaate/kampaania ühiktesti ja 14 admini/kampaania brauseritesti läbisid.
- `npm run test:mall-live`: kaheksa andmevoo testi läbisid. Kontroll hõlmab
  privaatsete väljade väljajätmist, aegumist, tõrkeid, HTTP vahemälu, 24 tegelase
  piiri ning 1000 samaaegse tarbija ühte jagatud lähtepäringut.
- `node scripts/check-directory-mall.mjs` kontrollis kohalikku tootmisserverit
  päris CSP-ga. Mõõtmisel oli avalik live-vastus 89 baiti ja aktiivseid külastajaid
  null. Pärast käivitumist oli viies järjestikuses mõõtepunktis 30 FPS,
  kaadrivahe p95 33,4 ms.
- Kaubamaja päise ja kataloogi vahel asuv tekstideta live-vaade, klaviatuuripaus, F-täisekraan, 390 px paigutus,
  vähendatud liikumine, võrgu- ja renderdamistõrke tekstivaba käsitlus läbisid.
  Otsingusse kirjutamist live-vaate klahvid ei sega. Peidetud vahelehel ning
  ekraanilt ära keritud vaates peatusid päringud ja joonistamine. Kolm ainult testbrauseris
  lisatud külastajat saabusid ja alustasid väljaminekut ilma kadumiseta.
- Lugemisvõti ei ole kliendipakis ega avalikult loetavas failis. JavaScripti/CSP
  vigu ei olnud. Testkülastusi päris analüütikasse ei kirjutatud.

Aruanne: `output/mall-web/live-theme-verification.json`; pildid
`output/mall-web/live-theme-desktop.png` ja `live-theme-mobile.png`.
See ei ole kõigi telefonide ega tootmisserveri suure koormuse garantii.
