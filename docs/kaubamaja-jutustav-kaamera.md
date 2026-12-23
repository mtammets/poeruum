# Külastajatest jutustav kaamera

23.12.2026. Veebikaubamaja jutustava kaamera teostus ja kontrollitulemused.

Avaliku vaate kaamerat juhib nüüd `MallStoryDirector`. Olemasolev arhitektuurifilm
ja külastajate lühikesed stseenid kuuluvad samasse kavasse. Režissöör valib
sündmuse ning mõne seda avava plaani; külalise kohalolek ei hoia kaamerat kogu
külastuse vältel tema küljes.

## Kaadrite järjestus

- Värske külalise saabumine saab eelisjärjekorra. Pärast käimasoleva plaani
  vähemalt 2,4 sekundit võib kaamera lõigata ettevalmistatud sissepääsuvaatesse.
  Tegelane kõnnib kaadrisse: loomiskoht jääb kaadriservast välja.
- Saabumist avavad esiväljak, lähenev sõit ja ukselävi. Sobivus
  sõltub tegelase tegelikust asukohast ning valmis kaadritest. Üks episood ei
  vaheldu lõputult kahe juba kasutatud vaatenurga vahel.
- Poes valitakse inimest ja ruumi näitav plaan, vaadatava toote detail ning
  reaktsioon. Toote muutus tühistab aegunud ootel plaani. Järgmine lõige
  kontrollib uuesti, et tegelane vaataks endiselt sama toodet.
- Episoodi järel tuleb olemasolevast filmist liikuv välisvõte. Arhitektuurikava
  jätkub sellest plaanist ning järgmise tavapärase külalisstseenini jääb
  vähemalt üheksa sekundit. Uus saabumine võib selle pausi katkestada.
- Ühe episoodi sihtpiir on neli tegevusplaani või 22 sekundit; saabumisel
  kolm plaani või 24 sekundit. Lõpetav välisvõte ootab vajadusel oma ettevalmistuse valmimist.
  Need on montaažipiirid, mitte lubadus kindla pikkusega videost.
  Juba näidatud tootedetaili järel lubatakse üks reaktsioon ka siis, kui pikk
  kõndimine või ekraanisuuruse muutus kulutas episoodi tavapiiri. Selle plaani
  leidmiseks on detaili algusest kuni 14 sekundit; episoodi algusaega ei nullita.
- Kaadrisse koos sisenevad külalised saavad ühise tutvustuse. Edasi valitakse
  näitamata tegevus ja kauem tähelepanuta olnud külaline. Korduvad heartbeat'id
  ei loo uut saabumist ega alusta stseeni uuesti.

## Liikumine ja nähtavus

`mall-story-shots.js` kasutab olemasolevaid kaamerajaamu ning poe-, kohviku-,
galerii-, lifti- ja sissepääsuvaateid. Sobivates jaamades lisatakse päris
ruumiline külgsõit; selle rada kontrollitakse põrandaplaani vastu. Kitsas
ukseavas, kus rada ei mahu, säilib turvaline fikseeritud jaam väikese
pildisuurendusega. Saabumise esimene kaader kasutab ühte ettevalmistatud
värvi- ja sügavuspilti, et mitte oodata iga uue külalise jaoks kahte sõiduankrut.

Kaamera tegelikku liikuvat asukohta ning ennustatud tegelase asukohta
kontrollitakse plaani alguses, keskel ja lõpus. Arvesse lähevad ekraani kuju,
keha või toote vajalikud piirid ja hoone takistused. Portreepildi staatilise
tegevuse sihtpunkt kohandub külalise asukohale. Ettevalmistus ei järgi tegelase
asukohta igal kaadril uuesti: korduskasutatavad jaamad saavad lõpuni valmida.

Lõigata tohib ainult valmis vaatesse. Viivituse korral katab oote olemasolev
valmis üldplaan koos aeglase pildiliikumisega. Ekraanisuuruse muutus arvutab
ootel plaani uuesti, säilitades külalise, episoodi ja jutustuse edenemise.
Paus kasutab olemasolevat lehe mängijaolekut.

## Montaaži ja sõitude parandus

Esialgne sündmuste, nähtavuse ja valmisoleku kontroll ei kontrollinud lõigete
vahelisi seoseid ega liikumist igal renderdatud kaadril. Kasutaja tähelepanek
osutus õigeks: algse lahenduse brauserisalvestuses seisis poe sisevaate kaamera
enne järgmist lõiget 1,77 sekundit. Lisaks erinesid kaks saabumisplaani liiga
vähe ning üks lõige pööras liikumissuuna ümber.

Põhjused ja parandused:

- Üleminekul arhitektuurifilmist külalisstseeni peatati senine montaaž enne
  esimese külalisplaani valmimist. Liikumise lõppu kaitsev kontroll töötab nüüd
  kõigis ooteharudes, sealhulgas enne episoodi esimest lõiget.
- Lõige kasutab renderdaja tegelikku kaadriaega. Kaamerasõidu lõpp arvutatakse
  samast ajastusest nagu liikumine; valmis kaadrisse lõigatakse enne raja
  lõppu. Uue plaani ettevalmistus ei tohi panna kaamerat lõpp-punktis ootama.
- Ekraanisuuruse muutmisel säilib montaaži kulunud aeg ka siis, kui pildi
  taastamine nullib renderdaja sõidukella. Alles hoitud eelmine kaader ei saa
  seetõttu plaani lõppu ega järgmist reaktsiooniplaani lõputult edasi lükata.
- Järgmise plaani valik arvestab ettevalmistuse ja praeguse plaani allesjäänud
  kestusega. Enne lõiget kontrollitakse sobivust uuesti. Aegunud ettevalmistus
  ei ole põhjus tegelasele sobimatusse kaadrisse lõigata.
- Kui inimene on mõlemas plaanis loetav, peab tema plaanisuurus muutuma vähemalt
  1,4 korda või vaatenurk vähemalt 30 kraadi. Näivat liikumissuunda ei pöörata
  põhjenduseta ümber ning jälgitakse inimese asukohta ekraanil. Need arvud on
  selle teostuse valikukriteeriumid, mitte filmi kvaliteedi universaalne mõõt.
- Toote detail ja sellele järgnev reaktsioon moodustavad motiveeritud
  pilgu–objekti–reaktsiooni seose. Lõpetav hoone välisvõte avab ruumi uuesti.
- Saabumise lähenemisplaan on varasemast lähem. Kolme plaani järel valmistatakse
  ette lõpetav välisvõte, et lugu ei veniks ukse juures korduvateks jälitusplaanideks.
  Telefonil on eraldi lähem ukselävesõit. Saabumist ei katkestata tühja poe
  tutvustusega pelgalt seetõttu, et järgmine sissepääsunurk pole sobiv.
- Viivituse korral valitav varasem tegevusplaan peab läbima sama suuna- ja
  nähtavuskontrolli. Valmis üldplaan katab pikema oote. Rajast üle sõitmist ega
  kaamera läbi seina pikendamist ei kasutata.

Lähtekohad: [Adobe: montaaži järjepidevus](https://www.adobe.com/creativecloud/video/hub/ideas/what-is-continuity-editing-in-film.html),
[Adobe: hüppelõige ja vaatenurga muutus](https://www.adobe.com/creativecloud/video/post-production/cuts-in-film/jump-cut.html),
[EditMentor: lõige tegevuse pealt](https://help.editmentor.com/en/articles/4853796-continuity-cutting-on-action).

Renderdaja hoiab ühe saabumiskaadri vabastamise eest kaitstuna. See mahub
senisesse värvi- ja sügavuspiltide puhverpiiri. Telefonil säilivad 32 MiB
puhvripiir ja kaks liikuvat kaamerat; pildikvaliteedi poliitika ei muutunud.

## Kahe seadme seos

Kasutusel on olemasolev `startMallPresence` → `/api/mall/live` →
`LivePopulation` → `MallSimulation` ahel. Serveri avalik voog annab kuni 24
anonüümset külalist ja avaldatud toote vaatamise sündmused. Sama külalise
identiteet säilib tema poevahetusel; lähteidentifikaatorid ei lähe vaatajale.
Leht küsib voogu umbes iga 1,5 sekundi järel ning serveri vahemälu on
1,5 sekundit. Saabumine tähendab seetõttu mõnesekundilist viivitust, millele
lisandub tegelase kaadrisse kõndimine.

Vaatajad jagavad sündmusi. Simulatsiooni aeg ja kaameramontaaž töötavad igas
brauseris eraldi; kõik ekraanid ei näita täpselt sama kaadrit samal millisekundil.
Kohalik eelvaade ise kohalolekut ei saada. Päris saabumise proovimiseks võib
hoida arvutis kohalikku eelvaadet ning avada telefonis avaliku kaubamaja
privaatses brauserikaardis. Sisse logitud admini külastust ei saadeta.

Kui kohaliku Vite serveri `MALL_LIVE_DISPLAY_TOKEN` puudub, loeb arendusserver
avalikke `/api/mall/live` ja `/api/mall/building` vooge aadressilt
`https://kaubamaja.poeruum.ee`. Selleks ei ole vaja tootmise lugemisluba.
Ühendust saab kontrollida kohaliku `/api/mall/live` vastuse `state: "live"`
järgi; `visitors: []` tähendab siis päriselt tühja külastajaloendit. Kui vastus
on `unavailable`, ei saa kaamera päriskülastajate saabumist näidata.

## Kontrollimine

- `npm run test:mall-cinema`: filmikava, päris kaamerasõidud, ettevalmistus,
  saabumine, grupid, stseeni edenemine, õiglane valik ja ekraanisuuruse muutus.
  Regressioonikatsed katavad hilinenud esimese külalisplaani, kaheksasekundilise
  ettevalmistuse, muutuva toote, lahkuva külalise, montaaži suuna ja plaanisuuruse
  ning renderdaja kella nullimise ekraanisuuruse muutmisel.
- `npm run test:mall-quality`: olemasolevad GPU piirid ning saabumiskaadri ja
  kahe sõidupaari samaaegne mahutamine telefoni puhvrisse.
- `npm run check:mall-story`: Chrome'i kaks brauserikonteksti, päris
  kohalolekuklient ning tootmisega sama avaliku voo projektsioon. Kohaloleku
  kirjutused püütakse testis mällu; tootmisesse proovisündmusi ei saadeta.
  Enne testandmete paigaldamist kontrollitakse päris kohaliku voo ühendust.
- `MALL_STORY_PROFILE=webkit npm run check:mall-story`: sama kontroll WebKiti
  telefoniprofiilis. See on brauseriemulatsioon, mitte füüsilise iPhone'i katse.
- `npm run check:mall-montage`: 105-sekundiline Chrome'i kaamerasalvestus;
  kaamera asukoht, pöördenurk ja suurendus salvestatakse igal renderdatud kaadril.
  Kontroll otsib lõike-eelseid seisakuid, kiiruse hääbumist ja sobimatuid lõikeid.
- `MONTAGE_PROFILE=phone npm run check:mall-montage`: sama WebKiti telefonivaates.
  Testkülalise sündmused püütakse kohalikult kinni; tootmisesse neid ei kirjutata.

Brauserikatse jälgib saabumist, nähtavale jõudmist, sama külalise tootevaadet,
reaktsiooni pärast ekraani muutmist, tagasipöördumist välisvõttesse ning pausi.
Kaadrid ja mõõtmised: `output/mall-story-implementation/desktop/` ning
`output/mall-story-implementation/webkit/`.

Esialgse teostuse funktsionaalsed katsed läbisid mõlemas brauseris. Saabumise esimene lõige
tuli umbes 1,6 sekundiga ja külaline oli kaadris umbes 4,1 sekundiga; toote
sündmus jõudis teise vaatesse umbes 0,5 sekundiga. Tegelase poodi kõndimine ja
montaaži edenemine võtsid eraldi aega: toote detailini kulus 42–44 sekundit.
Need on ühe kontrollstsenaariumi mõõtmised. Telefoniprofiili puhvri tipp oli
33 488 592 baiti 33 554 432 baidi piires ning kvaliteeditase säilis. JavaScripti
vigu ei olnud. Läbisid ka seotud automaattestid, ESLint ja `build:app`.

Montaažiparanduse arvuti- ja telefonisalvestuses oli kummaski 24 plaani ja
23 lõiget. Üheski lõpetatud plaanis ei olnud kaamera seisakut; lõikesse mineva
viimase kuue kaadri keskmine kiirus oli mõlemas vähemalt 93,6% sama plaani
mediaankiirusest. Telefonikatse ei leidnud ka montaažireegleid rikkuvat
tegevuslõiget. Algversiooni ja paranduse
salvestused ning kaadriandmed asuvad `output/mall-montage/before-desktop/` ja
`output/mall-montage/after-desktop/` ning `output/mall-montage/after-phone/`.
Tegemist on ühe marsruudi mõõtmisega,
mitte lubadusega iga seadme iga võimaliku sündmusejada kohta.

Pärast parandusi läbis uuesti ka WebKiti funktsionaalne katse: sama külaline
jõudis toote detaili, ekraanisuuruse muutmise järel reaktsiooni ning seejärel
välisvõttesse. Paus peatas simulatsiooni ja kaamera aja ning jätkamine töötas.
Viimases katses tuli saabumise esimene lõige 4,1 sekundiga, nähtav külaline
6,1 sekundiga ja toote detail 37,1 sekundiga tootesündmusest. Brauserivigu ei
olnud ja puhver jäi telefoni piiridesse. Läbisid 44 kaamera- ja montaažitesti,
31 seotud kvaliteedi- ja kohalolekutesti, ESLint ning `build:app`.

Põhifailid: `public/kaubamaja3d/atrium/mall-story-director.js`,
`mall-story-shots.js`, `mall.js`, `mall-scenery.js`, `mall-renderer.js`.
Varasema arhitektuurifilmi kirjeldus: [filmilik kaamera](kaubamaja-filmilik-kaamera.md).
