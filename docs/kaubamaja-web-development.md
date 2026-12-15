# Kaubamaja veebivaate arendus

- Haru: `codex/kaubamaja-veebivaade`.
- Alus: `origin/main`, `b347526`.
- Eraldi töökaust: `../Poeruum-kaubamaja-veebivaade`.
- Käivitamine: `npm run dev:kaubamaja` (Node 22/24).
- Kaubamaja live-teema: <http://kaubamaja.localhost:5177/?theme=default&mall=3d>.
- Tavavaade: <http://kaubamaja.localhost:5177/?theme=default&mall=standard>.

## Kaarjas infolett, 15.12.2026

Infolett on kõrgem, laia kaarja esikülje, heleda kiviplaadi, tumerohelise esipaneeli
ning puidu- ja messingdetailidega. Leti küljed ulatuvad tagaseina poole;
paremal on suletud töötajavärav. Teenindaja nägu jääb mõlemas teeninduskaadris nähtavaks.
Monitor asub madalamal töötasapinnal ja teenindajast paremal.

Sama kaare geomeetria määrab nii leti kuju kui liikumispiiri. Kogu töötaja ala
on külastajatele, uitajatele ja koristusrobotile suletud. Kahe teeninduskoha,
järjekorra ning mõlema külgkoridori ligipääs on kontrollitud. Muudatus ei muuda
hoone ruumiplaani ega kaamerakaadreid. Leti geomeetria salvestatakse olemasolevasse
staatilise stseeni vahemällu.

`node --test scripts/test-mall-building.mjs`: 7 testi läbisid, sh leti tagant
läbimise tõkestamine, eest ringimineku teekond ja senise 14 ruumi plaani võrdlus.
`node scripts/check-mall-building.mjs` ja tootmisbuild läbisid. Pi lähtekoodi
194 testi ning töölaua ja 390 × 844 telefonivaate eraldi letikontroll läbisid;
neljast teenindust ootavast külastajast kaks jõudsid leti juurde ja kaks järjekorda.
Brauseri JavaScripti ja WebGL-i vigu ei olnud. Telefonivaade on kontrollitud
brauseri emulatsioonis.

Sama leti- ja liikumismoodul on Pi-le paigaldatud. Tegelikul Pi-l mõõdeti
29–30 FPS, mediaan 30 FPS. Pärisandmetega automaatvaade ja Siiruse ruumiheli
töötavad; Pi testrežiimi ei kasutatud. Veebisait on endiselt kohalikus
arendusharus ja seda ei avaldatud.

## Kaubamaja leht live-teemaga

Live-vaade asub kaubamaja lehe ülaosas, päise all, samas kohas nagu jõuluteema.
Kaubamaja päis, poed, tooted, otsing ja jalus jäävad alles ning lehte saab tavaliselt
kerida. Live-pildi peal ei ole tekste ega laadimis- või veateateid.
Allnurgas on kaks väikest ikooni: heli ja täisekraan. Pildile klõpsamine või
puudutamine lülitab Siiruse heli sisse/välja; heli ei käivitu automaatselt.
Poodide füüsilised sildid ja logod on osa 3D-majast. Abitehnoloogia jaoks on
vaatel nimi, nähtavat teksti ei lisata.

Kui live-pildil on klaviatuurifookus, peatab/jätkab tühik liikumist ning F avab/sulgeb
brauseri täisekraani. Täisekraani ikoon töötab ka puuteekraanil. Kui brauseri
Fullscreen API puudub või keeldub, täidab vaade kogu brauseriakna. Brauseri enda
ribade peitmine jääb sel juhul brauseri otsustada. Sama iframe ja helielement
jätkavad esitamist; väljumine taastab tavalise lehe ja kerimise. Klahvid ei sega
otsinguväljale kirjutamist ega lehe kerimist.
Vähendatud liikumise eelistuse korral jääb algkaader paigale. Kui WebGL ei käivitu,
tehakse nähtaval lehel kuni kolm automaatset korduskatset ilma tekstikihtideta.

Stseen pärineb `appzone/raspberry-pi/poeruum-kaubamaja/public` 14.12.2026
versioonist; algfailide kontrollsummad on `public/kaubamaja3d/source.json`.
See on iseseisev veebikoopia, mitte töötava Pi lehe raam. Pi hilisemad muudatused
ei kandu siia automaatselt.

## Poeruumi kampaaniaekraanid

Kõigi nelja reklaamtulba kaheksal küljel on ainult Poeruumi oma reklaam.
Iga 15 sekundi järel vahelduvad „RUUMI ON KÜLL!” ja „AVA OMA POOD.”;
mõlemal on suur aadress POERUUM.EE. Poeruumi kollakasroheline ja tumeroheline
vahelduvad tausta ning kirja värvina. Toodete fotod ja teiste poodide reklaamid
neile ekraanidele enam ei jõua.

`totem-campaign.js` joonistab kaks 512 × 1049 plakatit pärast kohaliku Archivo
900 fondi laadimist. Mõõdetakse tegelikku kirjalaiust ja täpitähtede kõrgust;
kirja ei venitata ega lõigata. Kõik küljed jagavad üht tekstuuri ja üht
joonistuskäsku. Plakatite vahetus kopeerib valmis väikese pildi kord 15 sekundi
jooksul; kaadrite vahel teksti uuesti ei joonistata. Ekraanide suurused ja
asukohad ning hoone plaan on samad.

15.12.2026 kontrolliti mõlema plakati kõigi tähtede mahtumist turvaääristesse
ning arvuti- ja 390 px telefonivaadet. Töötava Siiruse ruumiheliga oli kohalikus
Chrome'is kuues järjestikuses proovis 30 FPS ja kaadrivahe p95 33,4 ms.
See on arvutibrauseri mõõtmine. Kontrollpildid ja mõõdud:
`output/mall-campaign/verification.json` ning sama kausta PNG-d.

## Hoone plaan ja avalik kataloog

15.12.2026 parandati viga, kus ainult kuue avaliku poe kasutamine hoone sisendina
eemaldas kaheksa ehitusjärgus ruumi ning sulges põhjatiiva, idatiiva ja ülakorruse
ühenduse. Veebis on taastatud auditeeritud Pi 14 ruumiga plaan.

`GET /api/mall/building` annab eraldi ruumiplaani: püsiv ruumi tunnus ja pesa,
asukoht, pöördenurk, mõõtmed, tiib ja eripaigutuse roll. Ainult avaldatud poe puhul
lisandub poe tunnus. Avaldamata poodide tunnused, nimed, tooted ega ehitustegevus
ei lahku serverist. Avalik kataloog lisab ruumidele nime, logo ja tootepildid;
puuduv või peidetud poe kirje jätab ruumi neutraalse ehitusjärgus pinnana alles.
Kataloogi järjekord ega tootepiltide arv ei määra enam hoone plaani. Tootepildid
mahutatakse olemasoleva ruumi seintele.

Server kasutab sama täielikku `mall_display_scene` ruumiloendit ning plaani
koostamise koodi nagu Pi lähteversioon, säilitades auditeeritud ruumide mõõdud ja
asukohad eraldi kinnitatud plaanist. Ka allika tootekoguse muutus ei laienda neid.
`shared/mall-building-bindings.json`
seob auditeeritud ruumid serveris nende poodidega, et avaldamisoleku või
allikajärjekorra muutus ei tõstaks neid serveri taaskäivitamisel ümber.
Fail ei kuulu kliendipakki; ka Vite otsepääs failile on keelatud.
Uued allikast lisanduvad poed saavad olemasolevate järel ruumi; puuduv üürnik
jätab protsessi senises plaanis ruumi alles. Auditeeritud püsiplaani laiendamisel
tuleb uuendada koos avalikku plaanifaili ja serveri ruumiseoseid, et lisandunud
ruumide kohad säiliksid ka kõigi hilisemate allikamuutuste ja taaskäivituste järel.

`public/kaubamaja3d/atrium/building-plan.json` on üle vaadatud plaani avalik
varuvariant. Allika esialgne tõrge kasutab seda; hilisem tõrge säilitab viimase
korrektse plaani. Ruumiplaan ja live-loendus jagavad sama lähtepäringut ning
10-sekundilist serverivahemälu. Uut Pi ühendust ega andmebaasimigratsiooni ei lisata.
Praegune plaanivastus on 2075 baiti ja toetab ETag-i, HEAD-i ning HTTP vahemälu.

`npm run test:mall-building` võrdleb seinu, põrandaid ja ruume enne parandust Pi-st
salvestatud kontrollandmetega. Kontrollitakse ka kõiki tiibu, infolauda,
ülemisi sihtkohti, kataloogi peitmist/järjestamist, 80 tootega väljapanekut,
allikatõrkeid, avaldamist, serveri taaskäivitust ja 1000 lugeja ühist lähtepäringut.
Ülakorruse liikumiskatse kinnitab, et külastaja jõuab idapoolsele rõdule.
`node scripts/check-mall-building.mjs` kontrollib tegelikku veebistseeni,
telefonivaadet, võrguühenduseta varuplaani ja andmete püsimist serveris.
Arvutivaate mõõtmisel oli pärast käivitumist 30 FPS ja kaadrivahe p95 33,4 ms;
see mõõtmine tehti kohalikus Chrome'is, mitte Pi riistvaral.
Tulemused ja pildid: `output/mall-layout-repair/verification.json`.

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

## Siiruse live-heli

Veebikuulamine järgib Siiruse kaubamaja Pi mängija parajasti mängivat lugu ja
esitluskohta. Helibaidid tulevad Siiruse olemasolevast valmis heliversioonist.
Veebi jaoks ei kopeerita Desktopi salvestisi ega koostata eraldi playlisti.
Kuulamine ei aktiveeri uut Siiruse seadet, ei saada juhtkäske ega muuda Pi seanssi.

Siiruse eraldi arendusharu `codex/poeruum-web-radio` annab ainult lugemiseks
`/api/broadcast/poeruum` ja selle helivoo. Veebiserver kasutab serveripoolseid
`MALL_RADIO_SOURCE_URL` ja `MALL_RADIO_SOURCE_KEY` muutujaid; kumbagi ei panda
VITE_ prefiksi alla. Siiruse teenusevõtmed ja sisemised esitusload jäävad Siiruse
serverisse. Kohalik API töötab pordil 5181, selle privaatne ühendus on seadistatud.
Tootmisühendus vajab Siiruse haru eraldi avaldamist ja HTTPS-allika seadistust.

`GET /api/mall/radio` jagab ühe sekundilise vahemälu kaudu ainult jooksva loo,
esituskorra, kella ja pausi. Nähtav vaigistatud vaade küsib olekut iga 10 sekundi
järel, kuulamise ajal iga sekundi järel. Helifaili ei küsita enne vajutust.
`GET/HEAD /api/mall/radio/audio/:trackId` vahendab ainult käimasoleva või äsjase
programmi heli koos baitvahemikega, et mobiilne brauser saaks poole loo pealt liituda.
Heliliiklus kasvab kuulajate arvuga; metaandmete vahemälu seda liiklust ei kaota.

Siiruse paus peatab veebikuulamise. Peidetud vahelehel ja ekraanilt ära kerimisel
peatuvad heli ning päringud; tagasi tulles liitutakse värske live-kohaga.
Üle 15 sekundi vanune allikas vaikib. Üks tõrkunud päring ei katkesta juba
puhverdatud heli; senine värskuse tähtaeg jääb kehtima. Ühendus väljastab Pi-le
lubatud oma muusika ning sellele mängijale määratud teated, reklaamid ja kõllid.
Järgmine osa laaditakse ette. Siiruse üleminekuteates nimetatud lood mängivad
korraks koos ning nende valjus muutub sujuvalt tegeliku helikella järgi. Allika
puhverdamine ei peata lõppevat lugu. Alustatud teade koos eelkõlliga mängib
lõpuni ka siis, kui uus olekupäring juba muusikat näitab. Loo peal mängival kõllil
on eraldi helikanal ja vajadusel muusika summutus. Veeb järgib sama programmi
võrguviivitusega ega vali iseseisvalt järgmist lugu.

Pi ruumikõla ei ole Siirusest tulevas helifailis: selle lisab Pi kohalik
`radio/room-audio.js`. Veebis lisab `src/lib/mallRoomAudio.ts` nüüd sama
kõlarifiltri, neli hajutatud summutatud peegeldust ja ruumipõhise summutuse.
Kaamera ruumi- ja sügavusemuutused jõuavad iframe'ist vanemlehele kontrollitud
sama päritolu `mall:acoustics` sõnumiga, ainult väärtuse muutumisel.
Aatriumi, sissepääsu ja poe seaded pärinevad Pi-st; poes sügavamale liikudes
muutub muusika vaiksemaks ja tuhmimaks. Üleminekud silutakse.
Pi sammud ja nende ajal toimuv lühiajaline muusika summutamine veebiheli sisse
ei kuulu. Siiruse valmis heliversioon ja esituskoha järgimine jäävad samaks.

Üks AudioContext ja kolm püsiva helielemendi allikat luuakse alles vajutusest.
Siiruse jagatud miksija lubab mõlemad muusikakanalid ja kõllikanali sama
puudutuse käigus; igal elemendil on oma Web Audio helitugevus. Siiruse helitugevus
rakendub ühe korra kogu efektiahelale, ka mobiilibrauseris. Vaigistus, allika
paus ja peidetud vaade vaigistavad ka kajasaba ning peatavad AudioContexti;
naasmine kasutab sama ahelat ja värsket live-kohta. Eemaldamisel ühendatakse
kõik sõlmed lahti ning kontekst suletakse. Pi mängijat ja selle seadeid ei muudeta.
Efekt töötab kuulaja brauseris ega lisa serverisse heli renderdamist.

`node scripts/check-mall-room-audio.mjs` renderdab päris Web Audio ahelaga
impulssi ja testtoone: kontrollitakse kajasaba vaibumist, stereopeegeldusi,
ruumi/sügavuse mõju, sagedusriba, ühekordset helitugevust ja täielikku vaikust.
Tulemus: `output/mall-campaign/audio-response.json`.

Ühenduse neli HTTP/vahemälu testi ja Siiruse 26 ligipääsu, klipivaliku ning
mängijaseadistuse testi läbisid. `check-mall-radio-transitions.mjs` kontrollib
tegeliku brauseriheli abil kahe loo kattumist, tõrkunud päringut, allika
puhverdamist, kõlli ning teate täielikku mängimist enne muusika taastumist.
`node scripts/check-directory-mall-radio.mjs` kontrollis kohalikku tootmiskoodi
HTTPS-i kaudu: Chrome arvutivaade ning WebKiti iPhone 13 ja iPad Pro 11 emulatsioon.
Läbisid vajutusest algav tegelik Siiruse heli, live-esitluskoht, baitvahemikud,
vaigistus, allika pausi järgimine, kerimisel peatumine, päris täisekraan ning
puuduva/keeldunud täisekraani API asendus koos pööramise ja fookusega.
Ruumiefekti kontroll mõõdab väljundis tegelikku helisignaali, kaamera järgimist,
konteksti peatumist ning sama ühe ahela kasutamist pärast vaigistust ja kerimist.
Brauseriaruanne: `output/mall-web/radio-verification.json`.
Need ei asenda füüsilise telefoni Safari tööriistaribade ja riistvaralise heliväljundi kontrolli.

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
