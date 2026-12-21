# Kaubamaja arendus

- Haru: `codex/kaubamaja-veebivaade`.
- Algselt loodud `origin/main` commit'ilt `b347526`; hilisemad põhiharu muudatused on sisse toodud.
- Töökaust CODE all: `Poeruum-worktrees/kaubamaja/`.
- Käivitamine töökaustast: `../start-kaubamaja.sh` (Node 22/24). Käivitusfail laeb ühise kohaliku Poeruumi seadistuse.
- Kaubamaja live-teema: <http://kaubamaja.localhost:5177/?theme=default&mall=3d>.
- Tavavaade: <http://kaubamaja.localhost:5177/?theme=default&mall=standard>.

## Tegelaste töövaade

<http://kaubamaja.localhost:5177/tegelased> avaneb sama kohaliku arendusserveriga.
Valikus on infoleti teenindaja, barista, saali- ja galeriitöötaja, kojamees,
ehitaja näidis ning koristusrobot. Külastajate K001–K120 valik katab olemasoleva
mudeli kõik 120 korduvat välimuskombinatsiooni. Püsiv nimi ja number sobivad
välimuse muudatuste kirjeldamiseks.

Hiirega lohistamine pöörab, rullik suumib ning parem hiirenupp või Shift koos
lohistamisega nihutab. Telefonis töötab ühe sõrmega pööramine ning kahe sõrmega
suumimine ja nihutamine. Fookuses 3D-vaadet juhivad ka nooleklahvid, +, − ja Home.
Olemas on neli otsevaadet, näo lähivaade, poosid, liikumise paus, automaatne
pööramine, taustavalik ja ruudustik. „Salvesta pilt” annab tegelase numbriga PNG;
linginupp kopeerib tegelase, poosi, kaamera, pausihetke ja taustaga kohaliku URL-i.

Töövaade kasutab otse `mall-people.js` ja `mall-cleaning-robot-view.js` mudeleid
ning töötajate olemasolevaid kirjeldusi. See ei käivita kaubamaja simulatsiooni,
raadiot ega külastuste päringuid. Failid asuvad `tools/character-viewer/`; Vite
teenindab eraldi `/tegelased` rada. Töövaade ei kuulu avalikku tootmisbuildi.

Brauserikontroll: `node scripts/check-character-viewer.mjs`. Kontroll katab kõik
127 valikut, poosid, hiire ja puute juhtimise, pildi salvestamise ning vaate
taastamise lingist. Kontrollpildid ja aruanne: `output/character-viewer/`.

### Sujuvamad tegelasevormid, 20.12.2026

Varrukad ja püksisääred on nüüd terviklikud painduvad pinnad. Põlvede ja
küünarnukkide juures ei lõpe need enam eraldi kapslitena. Õlad on ümardatud,
keha järgib riideeseme kuju ning jalatsitel on ümar nina ja õhuke tald.
Juuksed moodustavad ühe pea kuju järgiva pinna; näo ja käte pinnad on sujuvamad.
Värvid, töötajate rollid, külastajate variandid ja olemasolevad tegevuspoosid säilivad.

`mall-person-shapes.js` hoiab kõigi nähtavate inimeste varrukaid ja sääri ühes
korduskasutatavas geomeetrias. Värskendatakse ainult aktiivset osa ning eraldi
võrguobjekte kaadrite jooksul ei looda. Sama mudelit kasutavad töövaade ja
kaubamaja. Kohalik ehitus ei avalda neid muudatusi veebisaidile.

Kontrollid: `node --test scripts/test-mall-person-shapes.mjs scripts/test-mall-walking.mjs`,
`node scripts/check-character-viewer.mjs` ja `npm run build:app`.
Enne/pärast pildid ning kaubamaja stseeni kontroll: `output/character-smoothing/`.

### Kojamehe pühkimine

Kojamees lükkab harja ettepoole, risti harjapea laiusega. Harjased puutuvad
tööliigutusel maad; tagasitoomisel tõuseb hari veidi üles ning tolmu ei teki.
Vars on püsiva pikkuse ja jämedusega, harjapea pöördub sellega koos ning
ülemine käsi püsib varre otsa lähedal ning alumine juhib varrel veidi libisedes.
Küünarnukid järgivad haaret. Tööasendisse minnes liigub vars näost ja mütsist mööda; kõndides
kantakse harja jalgadest eemal.

Kontroll: `node --test scripts/test-mall-caretaker-pose.mjs`. Test kontrollib
kogu pühkimistsüklit, üleminekuid, käte haaret, näo ja mütsi vaba ruumi ning
tegelikult joonistatavate harjaste kõrgust eri mõõtkavades ja korrustel.
Kontrollpildid asuvad `output/caretaker-sweep/`.

### Töötajate riietus ja töövahendid

Infoleti teenindajal on ülikond ja kikilips, baristal keha järgiv põll ning tass
alustassiga. Saali- ja galeriitöötaja kannavad Poeruumi logodega särke ning
kasutavad kontrollimisel tahvelarvutit. Kojamehel on tööjope, kootud müts ja
saapad; ehitajal kiiver, töövest, kindad ning puusadel paiknevad tööriistataskud.
Riiete pinnad, trükid ja helkurribad järgivad keha ning varrukad painduvad
küünarnukkide ümber. Suu järgib pea pinda ka lähivaates.

Ehitaja töövaates saab eraldi valida mõõtmise, haamerdamise ja kruvi keeramise.
Haamri löögipind ja kruvikeeraja ots kasutavad kaubamaja töölaua tegelikku
kinnituspunkti; haamri kogu liikumist kontrollitakse pea läbimise vastu.
Mudelite kontroll: `node --test scripts/test-mall-person-shapes.mjs scripts/test-mall-caretaker-pose.mjs scripts/test-mall-work-pose.mjs scripts/test-staff-coffee.mjs`.

### Kohvimasin, 20.12.2026

Kohvikus on kahe grupipeaga espressomasin, eraldi filtrikäepidemed, tilgaaluse
rest, manomeeter, aurutorud ja tasside soojendusriiul. Ümardatud tumeroheline
korpus, metallpinnad ja puidust käepidemed sobivad leti materjalidega. Kõrval
on ubadega veski, tampimismatt ning avatud piimakann. Ehituslikuks eeskujuks
oli [Linea Classic S tootjabrošüür](https://www.lamarzocco.com/it/wp-content/uploads/2025/05/product_brochure_linea_classic_s_eng.pdf).

`mall-coffee-machine.js` liidab detailid kohviku olemasolevasse staatilisse
geomeetriasse. `coffeeStation()` annab mudelile ja barista tegevusele sama
tassi-, nupu- ja töökoha. Barista vajutab valmistusnuppu, võtab tassi parema
grupipea alt ning tõmbab selle enne langetamist üle leti serva. Tagasipanek
kasutab vastupidist liikumist.

Kontrollitud Chrome'i lähivaadetes ja kohviku üldplaanis, olemasolevate tegelase-
ja kohviringi testidega ning `node scripts/build-mall.mjs` pakendamisega.
Enne/pärast pildid ja tegevuskaadrid: `output/coffee-machine/`.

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

Veebistseeni lähtekood on `public/kaubamaja3d/`. Algse 14.12.2026 Pi impordi
kontrollsummad on `public/kaubamaja3d/source.json`. Raspberry pole enam kasutusel;
vana projekt säilib Poeruumi kohalikus arhiivis
`../../Poeruum-arhiiv/2026-12-20/raspberry-pi/poeruum-raspberry-pi/`. Veeb töötab iseseisvalt.
Failide asukohad on kirjeldatud [projekti failide juhendis](poeruum-project-files.md).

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

Avalikus tootmisvaates annab `GET /api/mall/live` avalike poodide külastusaktiivsuse:
`version`, `state`, `observedAt`, `hall`, `stores: [{id,count}]` ja kuni 24
anonüümset `visitors` kirjet. Server loob oma protsessi piires püsiva uue tunnuse,
et sama tegelane säiliks lugemiselt poodi liikumisel. Edastatakse avaliku poe
tunnus, ajad ja `reading_active`; lähteallika tunnuseid, artiklit, tähemärki,
tootevaatamisi, seadmekategooriat, tugitegevust ega kontosid avalikus vastuses pole.

`shared/mall-live-server.mjs` kasutab olemasolevat piiratud `mall_display_scene`
lugemisõigust serveris. Kõik sama serveriprotsessi lugejad jagavad üht hetkeseisu
ja üht pooleliolevat päringut. Lugemine toimub nõudmisel kuni kord 10 sekundi
jooksul; lugejateta pole taustapäringuid. Tõrke korral kasvab korduskatse vahe
kuni minutini. HTTP vastus toetab HEAD-i ja ETag-i; külastustega vastus on
`Cache-Control: private, no-store`.
Mitme tootmisprotsessi või serveri korral tuleb koondamise vahemälu nende vahel
jagada; praegune piirang kehtib ühe protsessi kohta.

Brauser küsib väikest hetkeseisu umbes iga 10–11 sekundi järel ning peatab nii
päringud kui joonistamise peidetud vahelehel ning live-pildi ekraanilt ära kerimisel.
Stseen laaditakse alles vaate lähedale jõudmisel. Stseen kasutab kuni 24 kohalikku
tegelast tegeliku tegevuse kujutamiseks. Tunnused ei sisalda isikuandmeid ja
vahetuvad serveriprotsessi taaskäivitamisel. Suurema hulga korral kujutatakse
piiratud valikut külastusi. Saabumine ja lahkumine toimuvad kõndides.

Null külastajat tähendab null väljamõeldud külastajat; kojamees, infolaua töötaja,
kohviku töötaja ja muu majaelu jätkavad. Üle 35 sekundi vanune või katkenud
andmevoog lõpetab külastajate aktiivsuse ning laseb neil väljuda. Liikumine jääb
brauserisse; server ei renderda videot ega saada iga animatsioonikaadrit võrku.
Kataloog ja tootepildid tulevad eraldi avalikust kataloogist lehe laadimisel.

### Kohaliku arendusvaate külastuste järgimine, 16.12.2026

Veebikoopia varasem loenduspõhine ühendus kaotas seose konkreetse külastuse ja
vaadatud toote vahel: `LivePopulation` andis simulatsioonile alati
`product_id: null`. Selle tõttu ei järgnenud kohaliku 3D-vaate tegelane mobiiliga
avalikus kaubamajas tehtud tootevalikutele. Serveri kümnesekundiline puhver ja
brauseri 10–11-sekundiline päringusamm lisasid saabumisele viivituse.

Vite arendusserver kasutab nüüd `localVisits: true` andmeprojektsiooni.
Olemasolevast lugemisallikast saadakse kuni 24 aktiivse külastuse avalik pood ja
toode ning tegevuse ajad. Külastus saab serveriprotsessi jooksul püsiva uue
anonüümse tunnuse; lähteallika tunnuseid, kontosid, tugitegevust ja avaldamata
tooteid ei edastata. Sama tegelane säilib saalist poodi ja ühelt tootelt teisele
liikumisel. Kadunud külastus lõpetab tegevuse ning aegunud hetkeseisu ei
esitata elavana. Lahkunud tegelaste abikirjete arv ja säilitusaeg on piiratud.

Kohalik server jagab sama päringut kõigi lugejate vahel ning värskendab
andmeid kuni kord 1,5 sekundi jooksul. Brauser küsib samuti 1,5-sekundilise
sammuga; vastuse päis on `Cache-Control: private, no-store`.
Korduv samade väärtustega `mall:playback` sõnum ei lähtesta enam animatsiooni
kaadrikella; seda teeb ainult tegelik peatamine, jätkamine või nähtavuse muutus.
20.12.2026 lisandus tootmisvaatesse samasugune anonüümse külastuse järjepidevus.
21.12.2026 parandus lisab avalikku veebivaatesse ka vaadatava avaliku toote sihtkoha.
Sama tegelane liigub saabudes õige tootepildi juurde ning järgib tootevahetusi.
Nii avaliku kui kohaliku vaate serveripuhver ja brauseri päringusamm on 1,5 sekundit;
tegelase kohalejõudmine sõltub kõndimise ajast. Edastatakse ainult külastatava
poe avalikus kataloogis oleva toote tunnus. Seadmekategooria jääb kohalikku
arendusvaatesse ning lähteallika külastustunnuseid ei edastata kummaski vaates.
Avaliku andmevoo regressioonitestid failis `scripts/test-mall-live.mjs`
kontrollivad tootevahetust HTTP-liideses, sama tegelase jõudmist mõlema
tootepildi juurde ning avaldamata ja teise poe toodete välistamist.
Mobiilis tuleb külastuse tekitamiseks avada avalik kaubamaja;
arenduslehe enda vaatamine ei tekita külastajaliiklust.

Kontrollid:

- `node --test scripts/test-mall-live.mjs scripts/test-mall-local-visits.mjs`:
  14 testi, sealhulgas sama külastuse kaks tootevahetust, kahe külastaja
  eristamine sama poe loenduse korral, lahkumine, andmete piiramine,
  päringute koondamine ning tegelase jõudmine mõlema tootepildi juurde.
- `node scripts/check-mall-local-visits.mjs`: kohalikus päris 3D-vaates
  vahetus filmilik üldplaan saabuva külastaja plaaniks 4,22 sekundiga.
  Tootevalikud jõudsid tegelaseni 1,45 ja 1,35 sekundiga. Sama tegelane
  kõndis mõlema tooteni ning kaamera näitas mõlema õiget tootepilti.
  Katse kasutab kontrollitud külastust kohaliku lugemisühenduse sisendis;
  välisesse andmebaasi testkülastusi ei kirjutata.
- Tüübikontroll ja muudetud failide lint läbisid. Pi-d ei testitud ega muudetud.
- `VISITS_CHECK=playback node scripts/check-mall-local-visits.mjs` kontrollib,
  et sama esitusoleku kordamine ei muudaks kaadrikella. Kontroll ebaõnnestus
  varasema käitumisega ning läbis pärast parandust.

Brauserikatse andmed ja tootekaader:
`output/mall-local-visits-20261216/verification.json` ja `product.png`.

### Artikli ja horoskoobi lugeja kohvikus, 20.12.2026

Varem tähendas kohvikukülastus juhuslikku lühikest istumist. Artikli või
horoskoobi lugemisel polnud stseeniga seost ega kohvitellimuse etappi.

`useMallReading` jälgib päris artiklit või laaditud horoskoobiteksti. Nähtav
sisu peab püsima ekraanil vähemalt sekundi; peidetud vahekaart, sulgemine ja
ära kerimine lõpetavad lugemise. Admini eelvaade ja kohalik arendus ei kirjuta
külastusi. Saadetakse ainult `reading_active`, kasutades olemasolevat anonüümset
teekonda. Ka eraldi artiklileht ning artiklist poodi minek säilitavad teekonna.

`record_mall_reading_view` salvestab oleku olemasolevas ajutises kohalolekukirjes.
Tugi on lugemisest kõrgema prioriteediga. Vanem leht või hilinenud lahkumine ei
saa uuemat lehte üle kirjutada; BFCache'ist taastatud leht saab uue algusaja.
Rakendamisel tuleb esmalt lisada `202612200002_mall_reading.sql`, seejärel
uuendada `mall-presence` Edge Function ja veebirakendus.

Sama tegelane läheb trepi või liftiga üles, ootab kohvitellimuse järjekorras ja
saab tassi olemasolevalt baristalt. Tellimused ning infolaua töötaja kohviring
jagavad sama baristat. Leti juurest lahkumiseks on vaba rada; kuus tooli
reserveeritakse eri külastajatele. Lugeja istub ajalehega, keerab lehte ja joob
vahepeal kohvi. Lugemise lõppedes tõuseb ta ja jätkab valitud poodi või saali.
Täis kohvik ei tekita lisatoole ega väljamõeldud külastajaid.

Kontrollid: `node --test scripts/test-mall-reading.mjs`,
`npx vitest run src/lib/mallReading.test.ts src/lib/mallJourney.test.ts`,
`node scripts/test-mall-reading-db.mjs` (eraldi ajutine PostgreSQL andmebaas) ja
`node scripts/check-mall-reading.mjs` (Chrome'i tegelik 3D-voog, tootmisesse
testkülastusi kirjutamata). `node scripts/check-mall-reading-client.mjs`
kontrollib brauseris olemasoleva „Loe edasi” artikli avamist/sulgemist,
horoskoopi ning sama teekonna säilimist eraldi artiklilehel ja tagasi tulles.
Brauseripildid ja raport: `output/mall-reading/`.

## Siiruse veebiraadio

Poeruumi veebiraadio programm töötab Siiruse serveris. Playlist, valmis helifailid,
teated ja nende ajastus asuvad Siiruses; Poeruum vahendab sama programmi brauserisse.
Raspberry esitusinfot ei loeta ning Appzone'i teenust ei ole vaja käivitada.
Ülesehitus ja kohalik seadistus: [Poeruumi muusikahaldus ja veebiraadio](poeruum-music.md).

Muusikahaldus asub Poeruumi projektis `tools/music-admin/` ning avaneb Vite'i kaudu
`http://kaubamaja.localhost:5177/muusika`. Haldus käivitub koos kaubamaja kohaliku
serveriga. Privaatne seadistus ja tööjärjekord asuvad `.private/music-admin/` all.
Haldus pole avalikus tootmisserveris lubatud. Testide üleslaadimine, eemaldamine ja
taastamine kasutavad eraldatud testandmeid; päris playlisti kontrollitakse lugedes.

`GET /api/mall/radio` jagab Siiruse olekupäringuid sekundilise vahemälu kaudu.
Nähtav vaigistatud vaade küsib olekut iga 10 sekundi järel, kuulamise ajal iga
sekundi järel. `GET/HEAD /api/mall/radio/audio/:id` vahendab lubatud heli koos
baitvahemikega. Helifaili ei küsita enne helinupu vajutamist. Brauserile ei anta
Siiruse kuulamisvõtit, haldusvõtit ega privaatse Storage'i aadressi.

Kuulaja liitub Siiruse serveri jooksva esituskoha pealt. Muusikaüleminekud,
teated, eelkõllid ning muusika peal olevad kõllid kasutavad sama programmi.
Teate esitamine lõpeb tervikuna; lühike ühendustõrge ei käivita lugu uuesti.
Peidetud vahelehel ja ekraanilt ära kerimisel heli peatub, tagasi tulles
liitutakse värske esituskoha pealt. Õiguste kontrolli pikem tõrge sulgeb heli.

Ruumikõla rakendab Poeruumi `mallRoomAudio.ts`: samasugune helitase ja kaja
avatud poes ning aatriumis, sissepääsul eraldi kõla. Kaameravahetus ei taaskäivita
muusikat. Brauseri puudutus lubab kõik püsivad helikanalid korraga; Web Audio
töötlus säilitab nende eraldi helitugevused ka iOS-i WebKitis.

Kontrollid: `npm run test:mall-radio`, `npm run check:music-admin`,
`node scripts/check-mall-local-radio.mjs --soak`. Telefoni heli kontrollib
`MALL_RADIO_BROWSER=webkit node scripts/check-mall-local-radio.mjs`.
Brauserikatsed blokeerivad külastuste telemeetria.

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
