# Kaubamaja veebivaate pildikvaliteet

Veebivaade joonistab sama kaubamaja külastaja brauseris. See ei ole Pi-st
saadetav videopilt. Veebi kvaliteediprofiil on nüüd eraldi Pi 1,15 MP / 30 FPS
profiilist. Pi koodi ega töötavat seadet selle muudatusega ei uuendata.

## Rakendatud piirid

| Seade | Suurim joonistusmaht | Kaadrivahemälu eelarve | Reklaamitekstuuri laius |
| --- | ---: | ---: | ---: |
| Arvuti | 3,0 miljonit pikslit | 192 MiB | 1024 px |
| Tahvel | 2,7 miljonit pikslit | 128 MiB | 768 px |
| Telefon | 1,8 miljonit pikslit | 96 MiB | 768 px |

Need on ülempiirid: väiksem vaade ei joonista ekraanile mittevajalikke piksleid.
Brauseri teatatud kuni 2 GB mäluga seade alustab madalamalt, 64 MiB
kaadrivahemäluga ja ilma MSAA-ta. Kõik brauserid mälumahtu ei avalda.
Puuteekraani suurus valib esialgse telefoni/tahvli profiili; edasine kohandus
sõltub mõõdetud kaadriaegadest, mitte seadme mudelinimest.

- Eesmärk jääb 30 kaadrile sekundis. Vähemalt kahe järjestikuse aeglase
  mõõteakna järel väheneb eraldusvõime ühe astme võrra. Üksik jõnks või
  peidetud vahekaardilt naasmine kvaliteeti alla ei vii.
- Kvaliteet tõuseb uuesti alles pikema stabiilse töö järel, mitte sagedasti
  edasi-tagasi. Astmete vahele jääb tõstmisel vähemalt minut.
- Taustakaadrite värv ja sügavus valmivad 8 × 6 väikese osana. Nii esmane
  ettevalmistus kui hilisemad kaadrid kasutavad väikest HDR tööpuhvrit.
  Endist kahekordse laiuse ja kõrgusega täisekraani tööpuhvrit enam ei ole.
- Kaadrivahemälu eraldatakse vajaduse järgi. Vanimad sobivad vaated
  vabastatakse enne uue eraldamist. Nähtav kaader, selle asendus ja pooleliolev
  kaader arvestatakse sama eelarve sisse. Maksimaalselt jääb 16 valmis vaadet.
- Liikuvates väliskaadrites võib tausta pikslimaht olla kuni 1,35 korda
  profiili piir, kui mälu lubab. See vähendab digitaalse lähenemise pehmust.
- Suuruse muutmisel säilib senine valmis kaader koos õige projektsiooniga,
  kuni asendus on valmis. Külgede suhte muutumisel kasutatakse ajutiselt
  ääri; pilti ei venitata. Inimesed joonistatakse sama projektsiooniga.
- Graafikaühenduse katkemisel taastatakse vaade madalama ülempiiriga.
  Sama vahekaardi järgmine laadimine jätab MSAA välja. Taastamisprofiil
  aegub 30 minutiga; tavaline lehelt lahkumine kvaliteeti alla ei vii.
- Reklaamide tekstuur on teravam ja kasutab kaugusele sobivaid vähendatud
  koopiaid ning piiratud anisotroopset filtreerimist. Kõik reklaamekraanid
  jagavad üht tekstuuri. Kujundus, tekst ja värvid jäävad samaks.

Vahemälu MiB tähendab loogilist RGBA8 + sügavustekstuuride mahtu. See **ei ole
kogu GPU mälukulu**: lisanduvad lõuend, MSAA, varjud, mudelid, tootepildid ja
brauseri/driveri eraldised. Eraldiseisvate tootepiltide eraldusvõimet ei
kahekordistata, sest suur kataloog kasvataks mälukulu liiga palju.

## Muudatuse ulatus

Põhipoliitika on `public/kaubamaja3d/atrium/mall-quality.js`, tekstuuripuhvrite
elutsükkel `mall-frame-cache.js` ja joonistamine `mall-renderer.js`.
`source.json` säilitab algse Pi impordi räside loendi; `webQuality` kirjeldab
selle muudatuse veebipõhiseid erisusi. Import Pi-st peab need erisused säilitama.

Hoone geomeetria, koridorid, infolett, tegelaste marsruudid ja kaamerate
valimise reeglid ei muutu. Siiruse juhtimist, muusika sujuvaid üleminekuid,
ruumikõla ja 20 USD kuuhoiatuste seadistust ei muudeta. Vaate renderdamine
jääb kasutaja seadmesse; serveris ei teki uut videokodeerimist ega tasulist
teenust. Kõrgema lahutusega reklaamitekstuurid luuakse samuti brauseris.

## Kontrollimine

```sh
npm run test:mall-quality
npm run test:mall-building
node scripts/check-mall-quality.mjs
node scripts/check-mall-building.mjs
npm run build
node scripts/check-directory-mall-radio.mjs
```

Brauserikontrollide jaoks peab arendus töötama pordil 5177. Raadiokontroll
käivitab tootmiskooste kohaliku HTTPS vahendaja ning vajab `.env.local`
raadioühendust. Testikonksud lisatakse ainult testibrauseri vastustesse.

`check-mall-quality.mjs` kontrollib Chrome'i ja WebKiti vaateid, täisekraani,
pööramist, taustakaadrite ettevalmistust, mälu ülempiire ning Chrome'is ka
graafikaühenduse taastumist. Tulemused ja ekraanipildid salvestatakse
ignoreeritud kausta `output/mall-web/adaptive-quality/`.

15.12.2026 kohalikus kontrollis (MacBook Air M1, 8 GB) saadi:

| Vaade | Lehel | Täisekraan | Mõõdetud FPS |
| --- | --- | --- | --- |
| Chrome, 1280 × 800 CSS / DPR 2 | 2560 × 1076 | 2190 × 1369 | 29,8–30,1 |
| iPhone 13 WebKiti emulatsioon | 1170 × 1275 | 1028 × 1750 | 28,6–29,1 |
| iPad Pro 11 WebKiti emulatsioon | 1668 × 896 | 1373 × 1966 | ligikaudu 28–29 |

Chrome'i kaadrivahemälu mõõdetud tipp oli 171 MiB, telefoniprofiilil 93 MiB
ja tahvliprofiilil kuni 126 MiB. Uute vaadete ettevalmistus kestis ligikaudu
3,2–3,5 sekundit ja jätkus nähtava animatsiooni kõrval. Chrome'i katses oli
24 esindatava külastaja korral 17 tegelast juba stseenis, ülejäänud ootasid
sisenemist; mõõdetud kiirus oli 30 FPS ja automaatne režii tegi kaameralõike.
See on lühike kontroll, mitte pikaajaline koormustest. Pausil vaate suuruse
muutmine ning Chrome'i graafikaühenduse katkemine ja taastumine läbisid kontrolli.

Telefon ja tahvel on siin WebKiti seadmeemulatsioonid Macis. Need kontrollivad
paigutust, lahutust ja brauserikäitumist; need ei tõenda füüsilise telefoni või
tahvli pikaajalist jõudlust, kuumenemist ega aku kasutust. 60 FPS, uued
inimesemudelid ja realistlikumad peegeldused vajavad eraldi hindamist.
