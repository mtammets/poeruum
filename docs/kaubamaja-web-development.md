# Kaubamaja veebivaate arendus

- Haru: `codex/kaubamaja-veebivaade`.
- Alus: `origin/main`, `b347526` (sisaldab ka infolaua toe ühendust).
- Eraldi töökaust: `../Poeruum-kaubamaja-veebivaade`.
- Käivitamine: `npm run dev:kaubamaja` (projekt toetab Node 22/24).
- Eelvaade: <http://kaubamaja.localhost:5177/?theme=default&mall=3d>.
- Tavavaade: <http://kaubamaja.localhost:5177/?theme=default&mall=standard>.

Lehe ülaosas saab arenduses vahetada tavavaadet, 3D-kaubamaja ja kampaaniate
kujundusi. 3D-stseen pärineb `appzone/raspberry-pi/poeruum-kaubamaja/public`
14.12.2026 versioonist; algfailide kontrollsummad on
`public/kaubamaja3d/source.json`. Veebiversioon on iseseisev koopia, mitte
ühendus töötava Pi serveriga. Pi failide hilisemad muudatused ei kandu siia
automaatselt; stseeni edasisel koosarendamisel tasub ühine mootor pakendiks tõsta.

Kasutusel on ainult veebilehe avalik kataloog. Töötajad ja illustratiivsed
külastajad liiguvad lokaalselt; päriskülastuste andmevoogu ega Siiruse
seadmemängijat veebiversiooni lisatud ei ole. Muusika avalik veebikuulamine
vajab eraldi avalikku Siiruse liidest ning külastaja käivitusnuppu.

3D-vaade laaditakse eraldi, peatub ekraanilt ära kerides/peidetud vahelehel ning
toetab pausi, täisekraani ja vähendatud liikumist. Poodide ja toodete nimekiri
jääb lehele ka renderdamise vea korral. Algne 30 FPS piir ja pikslieelarve on
säilinud. Tegelikud telefonid vajavad enne avaldamist pikemat koormuskontrolli.

## Admin ja avaldamine

Halduses lisandus **Kaubamaja → Veebivaade** (`/admin/kaubamaja?view=presentation`),
kus saab salvestada `Tavavaade` või `3D-kaubamaja`. Salvestamine nõuab admini
õigusi ning kontrollib paralleelsete muudatuste revisjoni. Avalikud URL-i
parameetrid ei muuda salvestatud vaadet; eelvaade on lubatud arenduses või
kontrollitud administraatorile.

Kampaania on esiplaanil: aktiivse jõulu- või Musta Rähni teema ajal kasutatakse
olemasolevat kampaania avalehte, kampaania lõppedes taastub salvestatud veebivaade.
Jõuluküla ja kaubamaja WebGL-stseeni ei käivitata samal ajal.

Enne avalikku kasutust tuleb tavapärase avaldamise osana rakendada migratsioon
`202612140002_directory_presentation.sql` ja avaldada selle haru kood. Migratsioon
säilitab vaikimisi tavavaate. Selle töö käigus ei avaldatud tootmiskoodi ega
käivitatud tootmisandmebaasi migratsiooni. Admini salvestamine päris andmebaasi
vajab seega esmalt seda migratsiooni; kohalik 3D-eelvaade töötab juba URL-ist.

Node-server teenindab `/kaubamaja3d/` faile õige MIME-tüübiga. Ainult stseeni
HTML lubab sama päritolu raami; tavalehed säilitavad `X-Frame-Options: DENY`.
Stseen kasutab väliseid mooduleid, mitte CSP erandit inline-skriptidele.
Renderi staatilise hostimise päisereeglite skriptis on sama stseeni erand;
tegeliku hostingu päised tuleb avaldamisel üle kontrollida.

## Kontrollid

- `npx tsc -b`
- `npx vitest run src/lib/directoryPresentation.test.ts src/lib/directoryCampaign.test.ts`
- `npx playwright test e2e/directory-presentation.e2e.ts e2e/directory-campaign.e2e.ts --project=chromium --workers=2`
- `scripts/test-directory-presentation.sql` isoleeritud kohaliku PostgreSQL-i
  tehingus: avalik lugemine, admini salvestamine, revisjonikonflikt, lubamatu
  rolli ja otsekirjutamise blokeerimine; test teeb rollback'i.
- `npm run build:app` ja `node scripts/check-directory-mall.mjs` kontrollivad
  päris tootmisserverit lokaalselt: CSP, 3D laadimine, paus, ekraaniväline peatus,
  täisekraan, 390 px paigutus, vähendatud liikumine, veavaruvariant ning avaliku
  URL-i ülekirjutuse blokeerimine. Skript kasutab ainult `.env.local` avalikke
  `VITE_*` võtmeid, loeb avalikku kataloogi ja asendab seadete vastused brauseris.

Täiendav hinnang: [pideva live-vaate analüüs](kaubamaja-live-analysis.md).

14.12 kontroll läbis 12 ühiktesti, 14 admini/kampaania brauseritesti ja kohaliku
PostgreSQL-i õiguste testi. Tootmisserveri kohalikus Chrome'i proovis oli kaheksas
ühesekundilises mõõtepunktis 30 FPS, kaadrivahe 95. protsentiil 33,4 ms;
stseenis oli siis üks illustratiivne külastaja. Paus, ekraaniväline peatus,
täisekraan, 390 px paigutus, vähendatud liikumine, veavaruvariant ja kampaania
eelistamine läbisid. JavaScripti/CSP vigu ega privaatse stseeni päringuid ei olnud.
See ei ole mobiilseadmete või suure külastajate hulga koormustest.
