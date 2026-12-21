# Kaubamaja avanemine — 21.12.2026

3D-vaade näitab laadimise ajal olemasolevat avapilti ning väikest tumerohelist laadimistähist tekstiga „Laeb…”. Valmis kaader avaneb pildi all 650 ms hajumisega. Kaamera ja simulatsioon püsivad ülemineku lõpuni paigal. Hajub ainult pealmine pilt, et kahe poolläbipaistva kihi vahele ei tekiks tumedat vilgatust. Avakaamera vaateväli arvestab vastava avapildi tegelikku kuvasuhet ja CSS-i `object-fit: cover` lõiget.

[DirectoryMall](../src/DirectoryMall.tsx) eristab olekuid `idle`, `loading`, `ready` ja `error`. Kasutaja paus ja avakaadri nähtavaks saamine on eraldi väärtused. Esimene käivitus toimub automaatselt, välja arvatud vähendatud liikumise või toetatud andmesäästu eelistuse korral: siis algab 3D laadimine alles käivitusnupust. Pilt on ka sel juhul kohe olemas.

Valmis vaates ilmuvad arvutis paus, heli ja täisekraan, kui hiir liigub kaubamaja vaate kohale või vaade saab klaviatuurifookuse. Hiire eemaldumisel hajuvad nupud 200 ms jooksul; hiireklõpsust jäänud fookus neid nähtavale ei lukusta. Puuteekraanil on nupud nähtavad. Pildile vajutamine peatab või jätkab esitust; heli juhib ainult kõlarinupp. Paus peatab ka heli ning lehele tagasi kerimine säilitab kasutaja pausi. Täisekraanil peituvad juhtnupud tegevusetuse järel; esimene puudutus toob need tagasi. Täisekraanil jäävad juhtnupud klaviatuuriga kasutamisel ja pausil nähtavale.

Laadimistõrke korral säilib pilt ning ilmuvad „Vaade ei avanenud” ja „Proovi uuesti”. Korduskatse loob uue iframe'i. Varasemaid vaikseid 10/20/40-sekundilisi taaskäivitusi enam ei tehta. Graafikakonteksti edukas taastumine saab endiselt saata `mall:ready` teate. 45-sekundiline laadimise ülempiir kehtib nähtava lehe laadimisolekus. Kõiki tootefotosid enne avanemist ei oodata.

Käivituse aeglaseimast sünkroonsest osast eemaldati tarbetu töö: tegelaste riiete pinnale sobitamisel kontrollib [TailoringSurface](../public/kaubamaja3d/atrium/mall-tailoring-surface.js) horisontaalse kiire kõrgust läbivaid algseid kolmnurki. Muude suundade puhul kasutatakse Three.js-i tavakontrolli. Ajutised indeksid vabastatakse pärast sobitamist. Barista, saalitöötaja, tööriiete ja külastajate kõiki geomeetriapuhvreid võrreldi enne muudatust salvestatud andmetega; tulemus oli baithaaval sama.

Kohalikes üksikkatsetes vähenes aeg lehe avamisest 3D valmisolekuni Chrome'is ligikaudu 5,5 sekundilt 3,5 sekundile ja WebKiti telefoniemulatsioonis 6,7 sekundilt 4,6 sekundile. Uus hajumine lõpeb ligikaudu 650 ms hiljem. Need pole avaliku keskkonna ega füüsiliste telefonide mõõtmised.

Kontrollimiseks:

- `npm run test:mall-startup`: kaadriajastus, meedia järkjärguline laadimine, pinnakontrolli täpsus ja ajutiste ressursside vabastamine.
- `node --test scripts/test-mall-person-shapes.mjs scripts/test-mall-visitor-wardrobe.mjs scripts/test-mall-work-pose.mjs`: mudelite pinnad, liikumisasendid ja mahupiirid.
- `npm run check:mall-loading-ui`: Chrome, WebKiti telefon, vähendatud liikumine, andmesääst, tahtlikult katkestatud laadimine ja korduskatse. Kontrollib ka heli, pausi säilitamist, täisekraani, klaviatuuri ja avakaadri hoidmist. Testheli ja aktiivsusvoog on lokaalsed brauseri vastused; analüütika on blokeeritud.
- `npm run check:mall-startup`: aeglustatud kataloog ja tootefotod, üks ehituskord ning puuduvate fotode hilisem lisandumine.
- `npm run build:app` ja muudetud TypeScripti/testskriptide ESLint.

Brauserikontrollide raport ja ekraanipildid on ignoreeritud kaustas `output/mall-loading-implementation/`. Muudatused ei lülita salvestatud avalikku veebivaadet ega kampaaniat ümber. Kohalik eelvaade on `http://kaubamaja.localhost:5177/?theme=default&mall=3d`.
