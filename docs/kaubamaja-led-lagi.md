# Muutuva atmosfääriga LED-klaaslagi

16.12.2026 kohalik taeva täiendus: LED-lae hajumise järel muutus üles vaatav siseplaan peaaegu mustaks, sest päris õhtutaeva ülaosa oli väga tume. Püsival taevatekstuuril on nüüd heledam indigosinine ülaosa ja lai pehme õhtukuma, mis ei sõltu reklaamikellast ega LED-i läbipaistvusest. Klaaslagi jääb reklaamide 30-sekundilise pausi ajal selgeks ning lumesadu jätkub. LED-kava ja selle ajastus ei muutunud. Sama üks kord loodud taevatekstuuri kasutavad välisvaated ja klaasi peegeldus; lisakihte, videoid ega uusi kaadripõhiseid arvutusi ei lisatud. Kontrollitud Chrome'is ja WebKiti telefoniprofiilis hajumise algust, keskkohta, pausi ning tagasitulekut. Lae ja pauside testid 8/8, kohalikud maastiku ja pauside testid 6/6. [Võrdlusvaated](../output/sky-continuity-20261216/review.html). **Muudatus on Pi-le paigaldamata.**

16.12.2026 kohalik täiendus: põhikatuse välisküljele on lisatud eraldi üles suunatud Poeruumi bränding. Kasutaja täpsustuse järgi on see nüüd läbipaistmatu grafiithalli katusematerjali kujutis. Kohviku kõrgemal klaasosal on ainult väljast nähtav klaasiimitatsioon, sisemine laekava säilib. [Katuse väliskülje teostus ja kontrollid](kaubamaja-katuse-branding.md). **See täiendus on Pi-le paigaldamata.**

LED katab kogu ülemise korruse klaaslae: aatriumi ja kõik kolm tiiba; kõrgema kaldkatusega kohvik jääb selge klaasi alla. Vanad heledad ripppaneelid ja nende valgusribad on eemaldatud. Klaasi taga pole püsivat läbipaistmatut katteplaati. Lael on arhitektuurne sisu ning sisepanoraamiga ühine ajastus.

## Lae kava

Alates V5 sisepanoraamist avaneb ringi alguses üks laekeskkond ja püsib kogu 42-sekundilise reklaami. Materjalid vahelduvad ringide vahel: puit, pehme valguslagi, päevataevas ja õhtutaevas. Pärast sisekava lõppu hajuvad aknad ja lagi ühiselt 3 sekundiga, jäävad 30 sekundiks välja ning ilmuvad järgmise ringiga tagasi. Lae avamine kasutab sama kella kui akende joonistumine. Lift ja välisfassaad ei kuulu sellesse pausi. Üksikasjad: [sisepanoraam V5](kaubamaja-sisepanoraam.md).

Ilma ühise kellata eraldi laekomponendile jääb alles varasem 218-sekundiline kava; kaubamaja põhivaade seda enam ei kasuta. Selle eraldiseisva kava vaated on:

1. Kustunud LED: tegelik klaaslagi, väljas olev taevas ja liikuv lumi.
2. Soe puitlagi peene pideva puidusüüga. Laudasid eraldavaid tumedaid liiteid ei ole.
3. Uus läbipaistev paus.
4. Hele pehme valguslagi, mille iga väli järgib olemasolevat klaasijaotust. Pildile ei ole joonistatud lisaraame.
5. Läbipaistev paus, seejärel sinine taevas päikese ja aeglaselt liikuvate pilvedega.
6. Veel üks läbipaistev paus ning soe õhtutaevas.
7. Ekraan kustub ja kava kordub.

Eraldiseisvas 218-sekundilises kavas kestab arhitektuursete lagede avamine ja sulgemine kuus sekundit, taevavaadetel kaheksa. Puit ja hele valguslagi ilmuvad tegelike katuseväljade pehme hajumisena ning taevas laia pehme pühkega. Puit- ja valguslagi püsivad tervikuna 24 sekundit, päevataevas 32 ja õhtutaevas 24 sekundit. Kustunud perioodid kestavad 10–22 sekundit, arvestades tsükli lõpu ja alguse ühinevat pausi. Kava ei kasuta välke ega järske täisekraani värvilõikeid.

Aktiivne kujutis jääb alati läbipaistvaks, kasutades akende arhitektuurse reklaami sama LED-punktide katvust ja heledusest sõltuvat läbipaistvust. Tavapäraselt vaatekauguselt jääb ka kõige heledama laepildi korral vähemalt 56% taustast läbi paistma. Katuseraamid jäävad LED-i ette ja on igas laevaates nähtavad. LED-i kustumisel kaob kujutis täielikult ja näha jääb tegelik klaas. Taevapilt arvestab vaatamissuunda: päike ei veni lae perspektiivis lamedaks ovaaliks. Väljas olevat ilma või akende reklaame taevapilt ei asenda.

Ruumi ja liikuvate tegelaste valgustoon muutub koos lae avamisega mõõdukalt soojemaks või jahedamaks. Staatilist hoonet ei renderdata selleks uuesti. See on jõudlust säästev värvivalgustuse ligikaudne lahendus, mitte iga LED-piksli eraldi valgusallikas. Kustunud lae ja väliskaadrite ajal taastub senine valgustus.

## Klaas ja lumi

LED järgib hoone tegelikku välispiiri ja katuse konstruktsiooni. Praeguse madala katuse pindala on 2203,026 stseeniühikut²; kõrgem kohvikukatus jääb LED-ist vabaks. Ühine jaotus koosneb 146 arhitektuursest väljast, mis on servade kuju tõttu esitatud 156 klaasi- ja LED-fragmendina. Ühe välja fragmendid kasutavad ühist kujutise koordinaadistikku. LED asub klaasi all kõrgusel 11,575 ja jätab kõik päris raamid vabaks. Geomeetria on 312 kolmnurka ning üks joonistuskäsk. Kiht on suunatud alla ega kirjuta sügavuspuhvrisse läbipaistmatut pinda. Katusest kõrgemale tõstetud siseüldkaamera säilitab avatud vaate.

16.12.2026 katuse muudatus ühtlustab talade, klaasi, aknapostide ja LED-i jaotuse. Arvutuslike katuseosade servadel ei alga enam uued raamivõrgud. [Täielik analüüs ja kohalik enne–pärast võrdlus](kaubamaja-katuse-ja-led-lae-audit.md). See viimane muudatus ei ole Pi-le paigaldatud.

Olemasolev õuelumi vältis kogu hoone jalajälge. Lisatud lumehelveste kogu langemistee asub katuse kohal, kõrguste 11,8 ja 24 vahel. Need hajuvad enne katusele jõudmist ega lange siseruumi. Praeguses hoones lisandub 594 helvest; väljas ümber maja langevate helveste asukohti ei muudeta. Mõlemad kasutavad ühist ühe joonistuskäsuga lumesadu.

## Koormus ja juhtimine

Laele ei laadita videot ega lisata videodekoodrit. Kolm väikest 512 × 512 materjalitekstuuri luuakse üks kord: puit, pehme valgusväli ja pilved. Mip-kaardid siluvad eemalt nähtavaid peeni jooni. Lae tihe LED-punktstruktuur kasutab akendega sama kaugust arvestavat filtrit ja katvuse arvestust. Kustunud LED ei lisa ühtegi joonistuskäsku; aktiivne lagi lisab ühe.

Lae sRGB-värviteisenduste ja heleduse ühine arvutus väldib kuut astendust igas ekraanipikslis. Võimendustegurid arvutatakse üks kord. LED-i läbipaistvus säilib samal kujul; GPU-võrdluses jäid katsetatud värvipikslid identseks. Kogu 0–1 värvivahemiku arvutusviga on alla 0,06 ühe 8-bitise värvitaseme.

Kava peatub koos live-vaatega pausil, peidetud vahekaardil ja lehelt välja kerimisel. Vähendatud liikumise eelistus peatab animatsiooni. Siiruse taasesitust, reklaame ja teateid lagi ei juhi.

Stseeni diagnostikas on `__atrium.ceiling`. Arenduseks saab kasutada `__atrium.setCeiling('auto'|'off'|'wood'|'coffers'|'sky'|'sunset')` ; eraldiseisva laekava jaoks on ka `__atrium.seekCeiling(seconds)`. Ühise sisekava puhul tuleb ajastust muuta panoraami kellast. Käsitsi valitud režiim näitab terviklikku staatilist stseeni; automaatne kava juhib avamis- ja sulgemisefekte. Need on arendusliidesed, mitte uus avalik kasutajaliides.

## Kontroll

`npm run test:mall-ceiling` kontrollib lae täpset katvust, klaasitud katust, kattuvuste puudumist, kava üleminekute pidevust ning seda, et katusekohaline lumi ei satuks siseruumi. Hoone olemasolevad geomeetria- ja liikumistestid kaitsevad ruumiplaani.

`node scripts/check-mall-ceiling.mjs` kontrollib eraldiseisvat laekomponenti ilma ühise sisekellata: kõiki materjalivaateid ja üleminekuid, muutuvat valgust ilma taustade uuesti renderdamiseta, pausi, vähendatud liikumist ning ekraanilt välja kerimist. GPU-pikslitest vahetab lae taga musta ja valget tausta: see kontrollib tegelikku läbipaistvust igas režiimis ja tõendab, et ükski LED-pilt ei värvi katuseraame üle. V5 ühine sisekell jätkub ka ainult lakke vaatavas sisekaadris; ekraanilt väljas olevat aknageomeetriat ei joonistata. `CEILING_PROFILE=phone` ja `tablet` kasutavad WebKiti seadmeprofiile; need ei asenda katset füüsilise telefoni või tahvliga.

Arvuti ja seadmeprofiilide lõplikud tulemused on `output/led-ceiling-optimized/` kaustas. Raamide ja läbipaistvuse esmane kontroll on `output/led-ceiling-glass/` kaustas. Pi võrdlusmõõtmised ning viimase paigalduse varukoopia andmed on Pi-projekti `output/led-ceiling-optimized-20261215/` kaustas. Pi kontroll kasutab otse CDP-d ja taastab lõpuks tavalise live-vaate, jättes raadio fookuse ja nähtavuse muutmata.
