# Kaubamaja sujuvuse parandused — 16.12.2026

Muudatused on ainult kohalikus veebivaates. Pi-d ei testitud ega muudetud; avalikku keskkonda ei paigaldatud midagi. Võrdluse lähteversioon sisaldab juba varasemat järgmise kaameraplaani vahemälu parandust.

Eesmärk on ühtlane 30 FPS, mida veebivaade kasutab ka varasemas versioonis. Kontrollid töötavad Apple M1 arvutis, Chrome'i ja WebKitiga. Telefoni ja tahvli profiilid emuleerivad ekraani, puutesisendit ning seadme mälupoliitikat. Aeglustatud Androidi profiil kasutab lisaks Chrome'i neljakordset CPU aeglustust ja 2 GiB mälunäitu. Need ei ole füüsiliste iPhone'i, iPadi või Androidi seadmete mõõtmised ega tõenda sujuvust igas seadmes.

## Tehtud parandused

- **Kaadrite ajastus säilitab oma rütmi.** Väike `requestAnimationFrame` ajatemplite kõikumine ei lükka iga järgnevat kaadrit uuesti edasi. Pika pausi järel ei teki järjestikuste järelejõudmiskaadrite puhangut. Peidetud vaade ja paus ei kuhja ajavõlga. [Ajastuse moodul](../public/kaubamaja3d/atrium/mall-frame-clock.js).
- **Järgmise kaameraplaani sügavusandmete lugemine on asünkroonne.** Geomeetria ettevalmistus ootab valmis andmeid animatsiooni põhilõime blokeerimata. Tühistatud või vahemälust eemaldatud töö hiline vastus ei lähe uue kaadri külge. Lugemise ebaõnnestumisel säilitatakse konservatiivne geomeetria. [Three.js soovitab selleks asünkroonset lugemist](https://threejs.org/docs/pages/WebGLRenderer.html#readRenderTargetPixelsAsync).
- **Shaderid ja tekstuurid valmistatakse ette enne vaate avanemist.** Ka esimese sügavuslugemise programm kompileeritakse laadimise ajal. Tekstuuride GPU-sse laadimine jagatakse väikesteks tööosadeks. [Three.js `initTexture`](https://threejs.org/docs/pages/WebGLRenderer.html#initTexture) võimaldab vältida tekstuuri esmakordse kasutuse laadimiskulu nähtavas kaadris.
- **Nähtavuskontrolli ettevalmistus annab brauserile tööaega tagasi.** Kolmnurkade piirid arvutatakse üks kord ning ruumilise puu koostamine jaotatakse osadeks. Tulemusi kontrolliti täielike kolmnurgapõhiste kiirtestidega; kõndimise ja nähtavuse geomeetriat ei lihtsustatud. Erinevate liikumisvõrkude loomise vahel saab brauser samuti kasutaja sisendit töödelda.
- **LED-piltide suurus arvestab seadet.** Arvutil säilib algne suurus, tahvlil on mõõtude kordaja 0,75, telefonil 0,5 ja kuni 2 GiB mälunäiduga seadmel 0,375. Normaliseeritud UV-koordinaadid ja tekstide paigutus säilivad. Bitmap-tee puudumisel või toetamata suurusemuutuse korral kasutatakse canvas-varuvarianti. [Piltide laadimine](../public/kaubamaja3d/atrium/mall-media.js).
- **Tootefotod kasutavad olemasolevat 960 px varianti.** Kui seda pole, laaditakse algne pilt. Valik puudutab ainult Poeruumi teadaoleva üleslaadija avalikke pildiaadresse. Fotod laetakse arhitektuuri ehitamisega samal ajal; üks kauplus ootab ainult oma fotosid. 25 praeguse toote väiksema faili olemasolu kontrolliti lugemispäringutega.
- **Kvaliteedi muutmine säilitab käimasoleva kaamerasõidu.** Kui vaate proportsioonid ei muutu, muudetakse ainult joonistuspinna pikslitihedust. Valmis taustad, geomeetria, kaamera vanus ja järgmise lõike ettevalmistus säilivad. Akna tegeliku suuruse muutmisel kasutatakse endist valmis vaate säilitamise mehhanismi.
- **Kaameraplaani ettevalmistus kasutab vaba kaadriaega.** Varem valmis üks 48 taustaosast igal teisel kaadril. Nüüd tehakse piisava varu korral üks osa kaadris ja ülekoormuse korral vähendatakse töörütmi. Vahemälu piirangud ning aktiivse ja järgmise plaani kaitse jäävad jõusse.

## Mälu

Kuue sisemise LED-tekstuuri mõõtudest arvutatud RGBA8 maht koos mipmap-tasemetega:

| Profiil | Varem | Nüüd |
| --- | ---: | ---: |
| Arvuti | 100,25 MiB | 100,25 MiB |
| Tahvel | 100,25 MiB | 56,39 MiB |
| Telefon | 100,25 MiB | 25,06 MiB |
| Väikese mäluga telefon | 100,25 MiB | 14,10 MiB |

Need on tekstuuride arvestuslikud mahud, mitte brauseri kogu GPU-mälu mõõtmised. Kaamerataustade eraldi piirid on endiselt vastavalt 192, 128, 96 ja 64 MiB. Liikuva kaamera geomeetria vahemälu hoiab kuni nelja ettevalmistatud vaadet.

## Mõõtmised ja kontrolli tulemus

Kaameraringi võrdlusaken on 80 sekundit. Üldplaanide aknad on 12 sekundit. p95 tähendab, et 95% kaadrivahedest ei ületa tabeli väärtust.

| Katse | FPS enne → pärast | Kaadrivahe p95 enne → pärast |
| --- | ---: | ---: |
| Chrome, arvuti üldplaan | 30,00 → 30,00 | 33,4 → 33,4 ms |
| Chrome, arvuti kaameraring | 29,95 → 29,98 | 33,4 → 33,4 ms |
| WebKit, telefoni üldplaan | 28,25 → 29,96 | 49 → 35 ms |
| WebKit, telefoni kaameraring | 28,60 → 29,54 | 49 → 36 ms |
| WebKit, tahvli kaameraring | — → 29,79 | — → 35 ms |
| Chrome, aeglustatud telefoni kaameraring | — → 29,96 | — → 33,4 ms |

Arvuti võrdlusakna suurim kaadrivahe vähenes 83,3 millisekundilt 50 millisekundile. Telefoni kaadrivahe p99 paranes 50 millisekundilt 46 millisekundile. Siiski jäid WebKiti katsetesse harvad pikemad pausid: viimase telefonijooksu maksimum oli 297 ms, tahvli kaameraringil 144 ms ning tahvli pööramisel 222 ms. Pikima telefonipausi eelne mõõdetud rakenduse kaadritöö kestis 1 ms; selle mõõtmise põhjal ei saa põhjust täpselt jagada brauseri, GPU ja operatsioonisüsteemi vahel. Maksimumid ei tõenda jõnksude täielikku kadumist ning neid ei ole keskmiste tagant välja jäetud.

Telefoniprofiili esimese parandatud jooksu andmed on kaustas `first-phone`; lõpliku veebiruntime kontroll on `after-phone`. Arvuti, tahvli ja aeglustatud telefoni tabeliridadele järgnesid täiendavad laadimise tööjaotuse ja shaderite ettevalmistuse muudatused. Lõplikku versiooni kontrolliti eraldi terve kaameraringi, kvaliteedi muutmise, taastumise ja külastaja jälgimisega.

Laadimise jõudluskontrollis vähenes pikim põhilõime ülesanne 1138 millisekundilt 398 millisekundile. Üksikute võrgust sõltuvate laadimiste põhjal ei lubata kindlat avanemisaega: lõplik telefoni kontroll laadis 10,8 sekundiga, varasem lähteversiooni jooks 9,4 sekundiga. Mõne ettevalmistuse ajas hajutamine eelistab brauseri reageerimisvõimet lühimale võimalikule laadimisajale.

Läbitud kontrollid:

- 44 Node'i testi: ajastus 30/60/90/120 Hz juures, pika pausi käsitlemine, pildifaili varuvariant, asünkroonne sügavuslugemine, vahemälupiirid, kaamerad ja nähtavuskontroll.
- Kõik 44 kaameraplaani ning järgmise ringi algus: **0 asendusplaani ja 0 järgmise valmis plaani kadumist**; kvaliteeditase 4 ja 30 FPS hetkenäidud. Katse kontrollib ka külastajale üleminekut ja suuruse muutmist.
- Neli järjestikust kvaliteeditaseme vähendamist jätkasid sama kaamerasõitu, säilitasid geomeetria ja lasid poolelioleval järgmisel lõikel valmida.
- Graafikakonteksti kadumise ja taastumise järel jätkus kaameraplaan. Algse, bitmap- ja canvas-tekstuuri värvid ning pildi suund langesid GPU lugemiskontrollis kokku.
- Kõikide seadmeprofiilide taustade vahemälu jäi eelarvesse. Uute kaameraplaanide jaoks tehti **0 sünkroonset GPU lugemist**. Peidetud vaade lisas Chrome'i kontrollis **0 kaadrit**.
- Kaameraplaani alguse kontroll säilitas ühtlase liikumiskiiruse ja välistas vanema ettevalmistuse poolt kaamera ülevõtmise.
- Kohalik külastaja jõudis jälgitavasse saabumisplaani umbes 3 sekundiga. Mõlema toote valiku vastuvõtt kestis umbes 1,3 sekundit; tegelane kõndis toodeteni ja kaamera jälgis teda. Kõndimisaeg ei ole sündmuse vastuvõtu viivitus.

Ükski brauserikatse ei registreerinud JavaScripti ega shaderi viga. Kõik 44 Node'i testi, muudetud testskriptide lint ja `npm run build:app` läbisid kontrolli. Vite teatas lisaks suuremate kui 500 kB pakettide tavapärasest mahuhoiatusest; build lõpetas edukalt.

## Korratavad kontrollid

Käivita brauserikatsed järjest, sest korraga töötavad testbrauserid konkureerivad GPU pärast.

```sh
node --test scripts/test-mall-quality.mjs scripts/test-mall-cinema-worker.mjs scripts/test-mall-smoothness.mjs scripts/test-mall-cinema.mjs scripts/test-mall-scenery.mjs scripts/test-mall-camera-view.mjs scripts/test-mall-shop-cinema.mjs scripts/test-mall-visibility.mjs
node scripts/check-mall-smoothness.mjs
SMOOTH_PROFILE=phone node scripts/check-mall-smoothness.mjs
SMOOTH_PROFILE=tablet node scripts/check-mall-smoothness.mjs
SMOOTH_PROFILE=low-phone node scripts/check-mall-smoothness.mjs
node scripts/check-mall-adaptation.mjs
TOUR_OUTPUT=output/mall-smoothness-20261216/full-tour node scripts/check-mall-tour-progress.mjs
node scripts/check-mall-local-visits.mjs
```

Vaja on kohalikku serverit aadressil `http://kaubamaja.localhost:5177/`. Käesoleva töö eelne veebiruntime on võrdluseks säilitatud kaustas `output/mall-smoothness-20261216/before`; selle olemasolul saab võrdluse korrata `SMOOTH_VERSION=before` abil. Testide külastajate andmed on ainult testbrauseris; välisesse teenusesse neid ei kirjutata.

Mõõtmised, kontrollide raportid ja ekraanipildid: [output/mall-smoothness-20261216](../output/mall-smoothness-20261216/). Varasem [jõudluse audit](kaubamaja-joudluse-audit-20261216.md) kirjeldab paranduseelset olukorda.
