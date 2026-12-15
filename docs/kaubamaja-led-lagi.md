# Muutuva atmosfääriga LED-klaaslagi

LED katab kogu ülemise korruse klaaslae: aatriumi, kohviku ja kõik kolm tiiba. Vanad heledad ripppaneelid ja nende valgusribad on eemaldatud. Klaasi taga pole püsivat läbipaistmatut katteplaati. Lae LED-il on oma arhitektuurne sisukava; akende olemasolev 72-sekundiline reklaamikava jätkub eraldi.

## Lae kava

218-sekundiline tsükkel vaheldab järgmisi vaateid:

1. Kustunud LED: tegelik klaaslagi, väljas olev taevas ja liikuv lumi.
2. Soe puitlagi, nähtava puidusüü, laudade ühenduste ja varjuliistudega.
3. Uus läbipaistev paus.
4. Hele kassettidega ripplagi, süvistatud servade ja sooja valgusribaga.
5. Läbipaistev paus, seejärel sinine taevas päikese ja aeglaselt liikuvate pilvedega.
6. Veel üks läbipaistev paus ning soe õhtutaevas.
7. Ekraan kustub ja kava kordub.

Arhitektuursete lagede avamine ja sulgemine kestab kuus sekundit, taevavaadetel kaheksa. Puit avaneb liistude kaupa, ripplagi ruutudena ning taevas laia pehme pühkega. Puit- ja ripplagi püsivad tervikuna 24 sekundit, päevataevas 32 ja õhtutaevas 24 sekundit. Kustunud perioodid kestavad 10–22 sekundit, arvestades tsükli lõpu ja alguse ühinevat pausi. Kava ei kasuta välke ega järske täisekraani värvilõikeid.

Aktiivne kujutis varjab suurema osa taustast, et puit ja ripplagi mõjuksid laena. LED-i kustumisel kaob kujutis täielikult ja näha jääb tegelik klaas. Taevapilt arvestab vaatamissuunda: päike ei veni lae perspektiivis lamedaks ovaaliks. Väljas olevat ilma või akende reklaame taevapilt ei asenda.

Ruumi ja liikuvate tegelaste valgustoon muutub koos lae avamisega mõõdukalt soojemaks või jahedamaks. Staatilist hoonet ei renderdata selleks uuesti. See on jõudlust säästev värvivalgustuse ligikaudne lahendus, mitte iga LED-piksli eraldi valgusallikas. Kustunud lae ja väliskaadrite ajal taastub senine valgustus.

## Klaas ja lumi

LED järgib hoone tegelikku välispiiri: praeguse plaani pindala on 2352,066 stseeniühikut². Kaheksa mittekattuvat ristkülikut moodustavad ühe geomeetria ja 16 kolmnurka. Kiht asub klaasi all, on suunatud alla ega kirjuta sügavuspuhvrisse läbipaistmatut pinda. Katusest kõrgemale tõstetud siseüldkaamera säilitab avatud vaate. Alumise korruse kaupluste eraldi laed, poed, koridorid, lift, trepid ja külastajate teekonnad säilivad.

Olemasolev õuelumi vältis kogu hoone jalajälge. Lisatud lumehelveste kogu langemistee asub katuse kohal, kõrguste 11,8 ja 24 vahel. Need hajuvad enne katusele jõudmist ega lange siseruumi. Praeguses hoones lisandub 594 helvest; väljas ümber maja langevate helveste asukohti ei muudeta. Mõlemad kasutavad ühist ühe joonistuskäsuga lumesadu.

## Koormus ja juhtimine

Laele ei laadita videot ega lisata videodekoodrit. Kolm väikest 512 × 512 materjalitekstuuri luuakse üks kord: puit, ripplagi ja pilved. Mip-kaardid siluvad eemalt nähtavaid peeni jooni. Lae tihe LED-punktstruktuur kasutab akendega sama kaugust arvestavat filtrit; aktiivse pinna katvus on suurem, et hoida ruumi illusioon selge. Kustunud LED ei lisa ühtegi joonistuskäsku; aktiivne lagi lisab ühe.

Kava peatub koos live-vaatega pausil, peidetud vahekaardil ja lehelt välja kerimisel. Vähendatud liikumise eelistus peatab animatsiooni. Siiruse taasesitust, reklaame ja teateid lagi ei juhi.

Stseeni diagnostikas on `__atrium.ceiling`. Arenduseks saab kasutada `__atrium.setCeiling('auto'|'off'|'wood'|'coffers'|'sky'|'sunset')` ja `__atrium.seekCeiling(seconds)`. Käsitsi valitud režiim näitab terviklikku staatilist stseeni; automaatne kava juhib avamis- ja sulgemisefekte. Need on arendusliidesed, mitte uus avalik kasutajaliides.

## Kontroll

`npm run test:mall-ceiling` kontrollib lae täpset katvust, klaasitud katust, kattuvuste puudumist, kava üleminekute pidevust ning seda, et katusekohaline lumi ei satuks siseruumi. Hoone olemasolevad geomeetria- ja liikumistestid kaitsevad ruumiplaani.

`node scripts/check-mall-ceiling.mjs` kontrollib kõiki vaateid ja üleminekuid, muutuvat valgust ilma taustade uuesti renderdamiseta, pausi, vähendatud liikumist ning ekraanilt välja kerimist. Ainult lakke vaatavas kaadris töötab lagi edasi, samal ajal kui nähtamatu akende video peatub. `CEILING_PROFILE=phone` ja `tablet` kasutavad WebKiti seadmeprofiile; need ei asenda katset füüsilise telefoni või tahvliga.

Arvuti ja seadmeprofiilide tulemused on `output/led-ceiling-atmospheres/` kaustas. Pi mõõtmised ning paigalduse varukoopia andmed on Pi-projekti `output/led-ceiling-atmospheres-20261215/` kaustas. Pi kontroll kasutab otse CDP-d ja taastab lõpuks tavalise live-vaate, jättes raadio fookuse ja nähtavuse muutmata.
