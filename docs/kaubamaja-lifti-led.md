# Lifti läbipaistev LED — 15.12.2026

Lifti püsiklaasidele lisatud roheline ja pronksine liikuv valgusskulptuur
jätkub ümber šahti nurkade. Tegemist on eraldi LED-pinnaga, mille esialgne
sisu ei sisalda reklaamtekste. Animatsiooni värv ja kumerate paelte valgustus
sobivad maja tumerohelise raami ning messingdetailidega.

Kolm laia külge, uksetaskute kitsad klaasid ja korrustevaheline esiklaas
moodustavad 11 paneeli. LED on klaasist 8 mm väljaspool ja raamide välispinnast
sissepoole. Uste avad ja korruste horisontaalsed vööd on geomeetriast välja
jäetud. Lifti liikumist, uksi, korruseid ega ümbritsevat põhiplaani ei muudeta.

LED-punktide filtriks on sama `ledCoverage`, mida kasutab välisfassaad.
Kaugemas vaates sulavad punktid ühtlaseks katvuseks, et vältida virvendavat
võrku. Heledaima kujutise katvus on selles vaates ligikaudu 43%; klaasist
paistavad läbi kabiin, inimesed ja maja. Pilt ei kirjuta sügavuspuhvrisse.
Esikülje kitsastele klaasidele ei lõigata bränditeksti katkeid.

## Eraldi haldus

`/admin/kaubamaja?view=lift` sisaldab kolme valikut:

- **Valgusskulptuur** — esialgne roheline ja pronksine animatsioon.
- **Oma bränd** — logo, nimi, lühike sõnum, veebiaadress ja kaks värvi.
- **Väljas** — tavaline klaaslift.

Brändi kujutis kordub loetavalt mõlemal korrusel ja kolmel laial küljel.
Logo säilitab oma värvid; Poeruumi vaikimisi logo on roheline ja kollane.
PNG-, WebP- või JPG-logo töödeldakse kuni 768 px WebP-pildiks ning salvestatakse
avalikku `mall-lift-branding` hoidmesse. Haldus nõuab administraatori õigusi;
vaatajad saavad lugeda ainult avalikke kujundusvälju. Versioonikontroll ei
lase teise administraatori muudatust vaikimisi üle kirjutada.

Veeb ja Pi loevad sama `/api/mall/lift-led` seadistust. Server koondab
samaaegsed päringud ja hoiab tulemust 30 sekundit; brauser küsib seadistust
umbes kord minutis. Muudatus jõuab avatud ekraanidele kuni kahe minutiga.
Ühenduse kadumisel säilib viimati saadud kujundus. Akende reklaamikava,
lae programm ja Siiruse seaded on sellest sõltumatud.

## Jõudlus ja kontrollid

Visuaal lisab ühe joonistuskutse ning 22 kolmnurka. Puuduvad uus videodekooder,
kaadrikaupa uuendatav lõuend, valgusallikad ja varjukaardid. Bränditekstuur
luuakse ainult seadistuse muutumisel. Peidetud/peatatud vaates animatsioon
seisab; vähendatud liikumise eelistusega kuvatakse paigal valguskompositsioon.

- `npm run test:mall-lift-led` kontrollib uste avasid, raame, tekstide suunda,
  seadistuse valideerimist ning jagatud vahemälu ja avaliku API piire.
- `npm run test:mall-lift-led-db` kontrollib eraldatud PostgreSQL andmebaasis
  õigusi, salvestuskonflikte, avalikke välju ja logo hoidme reegleid.
- `scripts/test-mall-lift-led.sql` töötab CI-s kogu Supabase'i skeemi peal.
- `e2e/mall-lift-led.e2e.ts` kontrollib halduses salvestamist, taaslaadimist,
  väljalülitamist ja konfliktist taastumist.
- `node scripts/check-mall-lift-led.mjs` kontrollib arvuti, telefoni ja tahvli
  brauseriprofiile, lifti sõitu ning päris LED-varjundi tausta läbilaskvust.
  Pikslikontroll kinnitab, et esiplaanil olevad raamid säilivad ja mõlemad
  ukseavad jäävad vabaks.

Arvuti Chrome'i kontrollis mõõdeti umbes 30 FPS; WebKiti telefoniprofiilis
27–29 FPS ja tahvliprofiilis umbes 29 FPS. Telefon ja tahvel olid brauseri
emulatsioonid, mitte füüsiliste seadmete jõudlusmõõtmised. Võrdluses oli
väljalülitatud LED-i kiirus samas suurusjärgus. Veebi kontrolli tulemused ja
pildid asuvad `output/lift-led/`.

Raspberry pole enam kasutusel. Vana Pi lähtekood säilib Poeruumi kohalikus
arhiivis `../../Poeruum-arhiiv/2026-12-20/raspberry-pi/poeruum-raspberry-pi/public/atrium/`; varasema
paigalduse ja CDP kontrolli failid on sama arhiivi `output/lift-led-20261215/`
kaustas. Praegust veebiversiooni arendatakse `public/kaubamaja3d/atrium/` all.
