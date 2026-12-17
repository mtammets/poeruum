16.12.2026 kohalik täiendus: kohviku väljaulatuvad kõrged aknad ja ülaklaasid on sisepanoraamist vabastatud. Alles jääb 60 LED-paneeli tegeliku aknaklaasi kõrgustel 5,59–11,34; nende V7 kujunduse koordinaadid säilivad. Katuse välisküljel on eraldi läbipaistmatu katusematerjali kujutis ja bränding. Kohviku klaasiosale on kasutaja täpsustuse järgi lisatud ainult väljast nähtav klaasiimitatsioon. [Teostus ja kontrollid](kaubamaja-katuse-branding.md). **Muudatus on Pi-le paigaldamata.** Allpool olevad mõõdud ja Pi paigaldusaruanded kirjeldavad varasemaid versioone.

Praegune versioon on V7: tumedate taustadega poeruumid, peenem LED-punktmuster ning valgust lisav läbipaistev kuvakiht. V6 ametlik animeeritud Poeruumi kotimärk, Manrope ja reklaamikava säilivad. Brändi ning kohviringi kirjeldus on [eraldi tööraportis](kaubamaja-kohviring-ja-sisereklaam.md). Allpool kirjeldatud V5 sujuv taasesitus ja paus jäävad aluseks.

## Läbipaistva LED-i valguskäitumine, 16.12.2026

Kasutaja täpsustas, et tumedad alad peavad laskma taustal läbi paista. Senine tavaline alpha-segamine tumendas ka vähest valgust esitavaid piksleid, sest kogu pildil oli peaaegu ühesugune katvus. Sisepanoraam kasutab nüüd valgust lisavat, piiratud heledusega screen-segamist: must piksel ei muuda tausta, tume piksel lisab vähe valgust ning hele detail jääb nähtavaks. Stseeni alpha säilib. Poeruumide piltidest tuletatakse valguse tugevus pärast sRGB dekodeerimist, et tume sein ei muutuks halliks katvaks pinnaks. Üleminek on pidev, ilma värviläve või liikuva väljalõikemaskita.

Peenem punktmuster, kaugvaate filter, klaasiraamid, 42-sekundiline kava ja ühine lõpuhajumine säilivad. Muutus ainult `interior-show-material.js`; meedia, totemite, välisfassaadi, lae, lifti, inimeste ja heli käitusfaile ei muudetud.

`node scripts/check-interior-led-transparency.mjs` renderdab tegeliku materjali 45 juhul: kolm eri heledusega tausta, must/tume/hele pilt ja viis hajumise taset. Kontroll kinnitab, et pilt ei tumenda tausta, must ja väljalülitatud kuva säilitavad selle, hele detail eristub tumedast ning hajumine muudab valgust ühetaoliselt. Chromiumi tegelik kaubamajavaade läbis samuti kontrolli, 30 FPS ja p95 33,4 ms. Tõendid: `output/interior-emissive-led-20261216/`.

WebKiti telefoniprofiil, kaheksa olemasolevat kuva/pausi testi ja uue kontrollskripti ESLint läbisid. Pi-le muudeti varukoopiaga ainult sama materjalifail; teised käitusfailid ja kõik pildid säilisid. Pi täisring: 29,96 FPS, p95 35,6 ms, suurim kaadrivahe 67 ms, paus 29,978 sekundit. Vigu ei olnud; normaalne automaatvaade taastati ja Siiruse raadio mängib. Pi tõendid asuvad sama nimega väljundkaustas.

## Tumedad poeruumid ja peenem punktmuster, 16.12.2026

Kasutaja eelistas varasemat tagasihoidlikumat punktmustrit ning soovis heleda taustaga poeanimatsiooni eemaldada või tumedamaks teha. Säilis joonistuv algus ja olemasolev 42-sekundiline ajastus. Uuesti renderdati poeruumide ja tühja kutseruumi pildid: tumerohelised ja süsihallid seinad, tumedad vitriinialused ja põrandad, puidutoonid ning kaupadele suunatud soe valgus. Taasesitus kasutab samu staatiliste piltide mõõte; uued valgustid töötavad ainult pildifailide ettevalmistamisel.

Sisepanoraamil taastati täpselt tugevama punktmustri katsetusele eelnenud katvus ja värvikäsitlus: 20 punkti stseeniühiku kohta ning 115 rida, senine kaugvaate filter ja läbipaistvus. Kutseruumi shader arvestab nüüd juba tumedaks renderdatud taustaga. Muudatus ei puuduta totemeid, välisfassaadi, lifti, lage, töötajaid, kaameraid ega heli. Linna-, logo-, kirjade ja joonistus/sügavusatlased on V6 failidega identsed.

V7 pildid asuvad `media/poeruum-interior-v7/`. `--branding-only` uuendab nüüd praeguse versiooni kirju ja logo, säilitades selles olevad ruumid. Kontrollid ja kaadrid: `output/interior-dark-rooms-20261216/`. Chromiumi arvutivaade töötas 30 FPS juures, p95 33,4 ms; WebKiti telefoniprofiil 29 FPS, p95 50 ms. See on brauseri telefoniprofiil, mitte füüsilise telefoni mõõtmine. Kaheksa ajastuse, paneelide ja pausi testi, muudetud skriptide ESLint ning rakenduse tootmisbuild läbisid kontrolli.

Pi-le paigaldati üheksa faili koos varukoopiaga. Ülejäänud käitusfailide kontrollsummad säilisid. Pi täisring: 29,98 FPS, p95 35,5 ms, suurim kaadrivahe 65,9 ms; paus 29,987 sekundit. JavaScripti ja shaderi vigu ei olnud. Välisfassaad ja lift töötasid sisevaate pausi ajal edasi. Tavaline automaatvaade taastati, Siiruse raadio jäi mängima ja ühtegi teenust ei taaskäivitatud. Pi kontrolli ning paigalduse aruanded asuvad Pi projekti `output/interior-dark-rooms-20261216/` kaustas.

# Poeruumi sisepanoraam V5

42-sekundiline helita reklaam kasutab kogu ülemise korruse siseklaasi ja laega ühist ajastust. See on kohalikus kaubamaja veebiarenduses ja Raspberry Pi vaates. Avalikku veebisaiti selle tööga ei avaldata.

## Sisu ja ajastus

- 0–6,4 s: ruumid joonistuvad välja, seejärel avaneb materjalidega arhitektuur.
- 5–12 s: väike sujuv lähenemine ja sügavusnihe. Keraamika-, moe- ning sisustusruumid kasutavad erinevaid materjale, mööblit ja detaile.
- 11–18 s: avaneb tühi poeruum sõnumiga „SINU POOD VÕIKS OLLA SIIN”.
- 18–31 s: Poeruumi roheline liikuv ruumigraafika, õiges rohelises ja kollases toonis logo ning järjest „RUUM ON SINU”, „AVA OMA” ja „POERUUM.EE”. Sõnumid ei vilgu ega pulseeri.
- 31–42 s: sujuv üleminek tekstita öisesse linnapanoraami.
- Pärast tegelikku lõppu: sisepanoraam ja lagi hajuvad ühiselt 3 sekundiga, jäävad 30 sekundiks välja ning ilmuvad järgmise ringiga 1,5 sekundiga tagasi.

Lõpuhajumist juhib ainult `mall-led-rest.js`; linnapildi sisse pole teist musta lõppu tehtud. Esimene ring algab kohe. Väliskaadrid, peidetud leht, välja keritud live-vaade ja paus säilitavad sisekava ning vaikse vaate järelejäänud aja. Välisfassaad, lift ja totemid jätkavad oma programme.

Lael avaneb iga ringi alguses üks arhitektuurne keskkond: puit, kassettlagi, päevataevas või õhtutaevas. Keskkond püsib terve reklaamiringi, järgmine tuleb pärast ühist pausi. Lagi ei korda reklaami tekste. Katuseraamid ja klaasi läbipaistvus säilivad. Lifti kamina ja kingipaki katsetus võeti kasutaja soovil tagasi; lift kasutab varasemat visuaali.

## Paigutus ja teravus

72 paneeli katavad sama 24-segmendilist välispiiri nagu enne, kõrgustel 5,565–11,315. Ühel joonel olevad osad ühendatakse 20 terviklikuks kujunduspinnaks. Arhitektuur täidab kogu klaasikõrguse; kitsad tagasipöörded kannavad sobivas mõõdus materjali, mitte kokkusurutud pisipoodi.

Põhisõnumid on viiel laial pinnal. Kohviku riiuli taha jäävatel tagasipööretel jätkub kujundus ilma varjatud korduva tekstita. Tekstid on eraldi 2048 × 1024 atlasel, loomulikes proportsioonides. Need ei ole tihendatud madala video sisse. Värvid ja logo pärinevad olemasolevast Poeruumi reklaamikeelest; kasutusel on projekti Archivo font.

Reklaami ruumid on pildiline illusioon, mitte uus käidav kaubamajageomeetria. Tegelike poodide, koridoride, lifti, infoleti, kaamerate ja inimeste teekondade asukohad ei muutu.

## Teostus ja koormus

Sisepanoraam ei kasuta videot. Keerukad ruumid, valgustus ja varjud renderdatakse ette; joonistumine, materjalide avanemine, sügavusnihe, tüpograafia ja üleminekud arvutatakse igas kuvatud kaadris samast kellast.

Kasutusel on üks geomeetria, 144 kolmnurka ja üks joonistuskäsk. Kuus staatilist tekstuuri on `media/poeruum-interior-v5/` kaustas: ruumid, sügavus/jooned, tühi ruum, linn, kirjad ja logo. Loogiline panoraam on 12288 × 288, pakitud 16 osana 3136 × 1216 atlasesse kaheksa piksli servavarudega. Mip-kaardid ja anisotroopne filtreerimine vähendavad väikeste detailide värelust. Tekstuurid laaditakse üks kord; kaadri kaupa uut videopilti GPU-le ei saadeta. Komplekt võtab kettal ligikaudu 6 MB, GPU-l koos mip-kaartidega ligikaudu 90 MB.

Graafikakihi katvus on ühtlane ning mõõdukalt läbipaistev. See väldib pildi heledusega koos hingavat nähtavust. Lae katvus ja raamide ettepoole paigutus säilivad. Animatsioon järgib vähendatud liikumise eelistust; meedia laadimistõrkel jäävad klaasid selgeks ja ülejäänud kaubamaja töötab edasi.

Siiruse muusikat, reklaame, teateid, heliefekte ega mängijate seadistusi see muudatus ei puuduta. V4 lähtefailid ja meedia on tagasipöördumiseks säilitatud, kuid aktiivne sisepanoraam neid ei laadi.

## Taastootmine ja kontroll

Arendusserveri töötamise ajal: `npm run render:mall-interior-show`. Vajalikud on Playwrighti Chrome ja Three.js; FFmpeg ega Blender pole V5 jaoks vajalikud. Ruumide autorlus on `scripts/visuals/interior-show-scenes.mjs`, atlase loomine `scripts/render-interior-show.mjs`, ajastus `interior-show-program.js` ning GPU-animatsioon `interior-show-material.js`. Hoone kuju muutmisel tuleb atlas uuesti renderdada.

`npm run test:mall-interior-show` kontrollib kõiki klaase, ajastust, siltide proportsioone, ühiseid üleminekuid ja pausi. `node scripts/check-interior-show.mjs` salvestab iga osa tegelikes kaameravaadetes ning kontrollib liikumist, pausi, vähendatud liikumist, välja kerimist ja välisvaadet. `SHOW_FULL_CYCLE=1` lisab kogu 42-sekundilise ringi, 30-sekundilise pausi ning järgmise laematerjali. `SHOW_PROFILE=phone` või `tablet` kasutab WebKiti seadmeprofiili; need ei asenda füüsilist seadet. `SHOW_OUTPUT` võimaldab aruanded eraldi säilitada. Senised brauserikäsklused `check-interior-panorama.mjs` ja `check-mall-led-rest.mjs` suunavad samale V5 kontrollile.

Kujunduse audit ja kasutatud erialased lähtekohad: [LED-visuaalide audit](led-visuaalide-audit-20261216.md). Kontrollide andmed on veebiprojekti `output/interior-show-v5/` ja Pi-projekti `output/interior-show-v5-final/` kaustas. Pi kontroll kasutab otse CDP-d, jätab Siiruse raadio taustale ning taastab tavalise automaatvaate.

## Mõõdetud tulemus, 16.12.2026

Päris Pi täisring töötas 30 FPS juures, kaadriaja p95 oli 35,7 ms ja suurim vahe 50,3 ms. Ühine paus kestis 30,008 s. Minutilises automaatvaates nelja eri kaadriga oli FPS-i mediaan 30, vahemik 25–30 ja suurim vahe 66,7 ms. Seega ei ole kõik kaameravahetused täiesti ühesuguse kaadriajaga. Kaadrisse kuvatud sisekuva ei oota enam videodekoodri järgmist pilti.

Chrome'i arvutivaade, WebKiti telefoni- ja tahvliprofiilid, 16 sisekuva/katvuse/lae/pausi ühiktesti, ESLint ning TypeScripti/Vite tootmisbuild läbisid. WebKiti profiilid töötasid ligikaudu 28–29 FPS juures (p95 49–50 ms, üksikud vahed kuni 99 ms); füüsilisi telefone ja tahvleid ei mõõdetud. Pi raadio jäi tööle ning tavapärane automaatvaade taastati.
