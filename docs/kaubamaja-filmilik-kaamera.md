# Kaubamaja filmilik kaameraring

## Kahe kaadri vahele kinnijäämine — kohalik veebivaade, 2026-12-16

Järgmise plaani mõlemad taustad võisid juba valmis olla, kuid ülejärgmise plaani ettevalmistus tõrjus need piiratud vahemälust välja. Automaatjuhtimine jäi kordama varasema droonisõidu ja aatriumi üldvaate vaheplaane. Sama viga võis tekkida eri kohtades ringis, sõltuvalt vahemälu sisust. Põhjuse varasem kordus ja brauserisisene võrdluskatse on [jõudluse auditis](kaubamaja-joudluse-audit-20261216.md).

Veebikoopia `mall-renderer.js` käsitleb nüüd `preload(shot, true)` päringut järgmise lõike prioriteedina. Selle valmis taustad jäävad kaitstuks, ka ajutise varuplaani ajal. Hilisem ettevalmistus ootab vajadusel vaba mälu; see ei alanda üksnes täis vahemälu tõttu pildikvaliteeti. Puuduva prioriteetse tausta laadimine võib asendada äsja alanud kõrvalise ettevalmistuse, kuid valmis plaani korduv küsimine ei katkesta ülejärgmise võtte tööd. Tavapärane lõige, tühistamine, otsene kaameravalik, suuruse muutmine ja puhvri lähtestamine vabastavad vana prioriteedi.

Arvuti Chrome'i automaatkontroll läbis kõik 44 plaani õiges järjekorras ja jõudis teise ringi kolme võtteni. 381-sekundises katses oli 0 varuplaani ja 0 valmis järgmise plaani kaotust; kvaliteeditase säilis. Taustapuhver jäi senise 192 MiB piiri sisse. Kontroll hõlmas ka külastaja saabumisel jälgimisele üleminekut, ettevalmistuse tühistamist, otsest kaameravahetust ning akna suuruse muutmist.

WebKiti telefoniprofiil jõudis 120 sekundiga 14 eri võtteni: samuti 0 varuplaani, 0 valmis plaani kaotust, säilinud kvaliteeditase ja puhver alla 96 MiB piiri. Eraldi kontrolliti, et ajutine varuplaan säilitab järgmise võtte prioriteedi ning valmis kavandatud plaani valimine vabastab selle. Külastaja katkestus, tühistamine ja suuruse muutmine läbisid ka selles profiilis.

Läbisid 42 seotud automaattesti ning brauserikontrollid `check-mall-shot-start.mjs` ja `check-mall-local-visits.mjs`: hilinenud vana taust ei võta kaamerat üle, üldplaani algus liigub ühtlaselt ning sama külastaja liigub kahe valitud toote juurde koos vastavate tootekaadritega. Kohalike pärisandmete liidest kasutavas sünteetilises katses võttis külastaja kaamera üle 4,7 sekundiga. Välisesse andmeallikasse testkülastajat ei saadetud.

Regressioonikontroll: `node scripts/check-mall-tour-progress.mjs`. Telefoniprofiilile `TOUR_PROFILE=phone` kontrollib esimest 12 plaani WebKiti iPhone 13 emulatsioonis samas Macis. Skript kasutab kohalikku veebivaadet, päris kataloogi ja brauseris juhitavat külastajate arvu; see ei kirjuta välisesse andmeallikasse. [Kontrolli andmed](../output/mall-tour-progress-20261216/). Pi lähtekoodi ega seadet selle paranduse käigus ei muudetud ega testitud.

## Täisekraanil nihkuvate pildikihtide parandus — kohalik, 2026-12-16

Viga kordus Chrome'is täpselt kasutaja kuvatõmmise kujul: pärast täisekraanile minekut ja üldvaatesse naasmist kasutas hoone taust `atrium:1` 47,916° objektiivi, kuid kuuse tuled, eskalaator, klaasid ja LED-pinnad 64° objektiivi. Puhvri ning kaamerapoosi võti sisaldas ainult kaadri nime; sama nimi võis tähistada uue ekraanisuhtega teist projektsiooni.

`mall-camera-view.js` seob taustakaadri tegeliku asukoha, sihtpunkti, projektsiooni, objektiivi ja katuse nähtavusega. Sama nimega erinevad vaated ning droonisõitude aluskaadrid on nüüd eraldi. Ümberpööratud sõidud ja sama tausta liikuvad kärped jagavad endiselt oma algallikat. Renderdaja kasutab liikuvate objektide jaoks valitud taustapildi kaamerat; osadena ettevalmistamisel lähtestatakse suurendus ning säilitatakse täpne ekraanisuhe. Mõlema kohaliku lähtekoodi renderdajad on parandatud, Pi-le paigaldamata.

Kontroll: veebiprojekti 33/33 ja kohaliku Pi-lähtekoodi 29/29 testi; Chrome Retina ja iPhone'i WebKit, kummaski kaheksa kontrollvaadet. Katsed hõlmasid täisekraani sisenemist ja väljumist, vana objektiiviga puhvri tagasilükkamist, droonist üldvaatesse naasmist, pausil droonikaadri suuruse muutmist ning automaatset sisesõitu. 2348 kontrollitud kaadris jäi tausta ja elavate objektide projektsioonide erinevus alla 0,05 ekraanipiksli. Puhvrid püsisid mälupiirides; brauseri- ega shaderivigu polnud.

[Korratud viga](../output/render-alignment-20261216/reproduced-misalignment.png) · [Parandatud täisekraan](../output/render-alignment-20261216/desktop/fullscreen-new-lens.png) · [Kontrolli andmed](../output/render-alignment-20261216/manifest.json).

16.12.2026. Kohaliku veebieelvaate praeguse hoone kavas on 44 plaani, kokku 343 sekundit: 32 arhitektuurivaadet ja 12 poevaadet. Viimased poodide ja droonikaamera täiendused on kasutaja soovil ainult kohalikes lähtekoodikoopiates. Väiksema hoone korral jäävad puudu olematu lifti või külgtiiva vaated. Vaikuse alguses jääb alles 12-sekundiline ooteaeg; külastajad on jätkuvalt esmatähtsad.

## Seitse lisasõitu ja harv LED-lähivaade — ainult kohalikult

Lähedane vaade läbi LED-i on nüüd omaette viiesekundiline liikuv iluplaan `scenery:led-glide`, mida näidatakse üks kord täisringis. Praeguses kavas moodustab see ligikaudu 1,5% vaatamisajast. Seda ei valita laadimise varukaadriks ega külastajate episoodide vaheliseks vaheplaaniks. Senine korduv üldvaade asub nüüd esiklaasi siseküljel, kõrgusel 9,8 ja z-koordinaadil 8,6; kuusk, eskalaatorid, kohvik ja poed on nähtavad ilma esiplaani LED-ita. Väljast filmitavas iluplaanis jääb päris LED-film nähtavaks.

Lisatud on neli välisvõtet ja kolm sisesõitu. Need kestavad 7–8 sekundit ja on jaotatud varasemate arhitektuuri- ning poepeatükkide vahele:

| Plaan | Liikumine |
| --- | --- |
| `drone-east-arc` | Aeglaselt tõusev kaar ümber hoone idapoolse esinurga. |
| `drone-west-parallel` | Külgsõit ülakorruse läänefassaadi kõrval, vaatega läbi klaaside maja sügavusse. |
| `drone-roof-traverse` | Kõrge ülavaade katuse märgistusele ja kohviku klaasmahule. |
| `drone-rear-rise` | Tõusev tagantvaade, mis näitab põhjatiiba ja katuse mahtu. |
| `drone-atrium-diagonal` | Laskuv diagonaalne sõit aatriumis kuuse ja kohviku suunas. |
| `drone-escalator-parallel` | Sõit eskalaatorite kõrval kõrgemalt tasandilt. |
| `drone-gallery-cross` | Diagonaalne liikumine galerii kohal, avades kohviku, poed ja aatriumi. |

Kõik uued sõidud kasutavad senist ühtlase kiirusega rada ja lõikavad liikumise keskelt. Teine ring muudab sõitude järjekorda ning suunda. Olemasolevad 12 poevaadet säilivad. Kaamerakava ja üldvaated on mõlemas kohalikus lähtekoodikoopias; `mall.js` vaheplaanide valik jätab harva LED-võtte välja. Hoone geomeetriat, heli, meediat ega renderdaja mälupiiri selles etapis ei muudetud.

Kontrollid: 21 veebiprojekti ning 26 kohaliku Pi-lähtekoodi kaamera-, montaaži- ja vaheplaanide testi. Chrome'is kontrolliti kaht tavavaadet ning iga lisasõidu algust, keskkohta ja lõppu; WebKiti telefoniprofiilis kaht tavavaadet ja kaheksat sõitu. Läbisid pidev liikumine läbi lõike, paus, vähendatud liikumine, harva LED-võtte nähtavus ja sisedrooni automaatne valimine. Salvestati kaheksa eelvaatevideot. [Uute sõitude vaated ja videod](../output/drone-variety-20261216/review.html). Brauserikontroll: `node scripts/check-mall-drone-variety.mjs`; telefoniprofiilile `VARIETY_PROFILE=phone`. Pi-le ei paigaldatud.

## Varasemad lähemad drooniplaanid — ainult kohalikult

Lisatud on neli 7–8-sekundilist võtet: aeglane külgsõit läbi kohviku lääneakna, kõrgem pilk läbi tagumise akna, lähem kaarsõit hoone esiküljel ning katusebrändingu lähivõte. Kohvikuvõtete kaamerad püsivad väljaspool hoonet. Vaade läbib päris klaasivälju; nähtavale jäävad klaasi peegeldus, aknapostide liikumine esiplaanil ja kohviku sügavus. Hoone geomeetriat ega klaasi selleks ei muudeta.

Lõpetavalt fassaadiplaanilt eemaldati paigale lukustamine: sellel töötab nüüd juba kirjeldatud aeglane ruumiline rada. Kõigil üheksal väliskaadril on päris kaamera liikumine ning nähtav osa algab ja lõpeb sõidu pealt. Liikumine on rahulik ja ühtlane; paus ning vähendatud liikumise eelistus peatavad selle endiselt. Uued kaadrid jagunevad sisemiste arhitektuuri- ja poevaadete vahele ning on kättesaadavad ka olemasolevale külastajate episoodide vahelisele väliskaadrite valijale.

Kaamerakava muudeti `mall-cinema.js` moodulis mõlemas kohalikus projektis. 19 kaamera- ja montaažitesti kummaski projektis hõlmavad välisvõtete pidevat liikumist, tagurpidi sõite, laadimise varukaadreid ja kohviku 101 rajapunkti nähtavust läbi päris aknaklaaside. Chrome'is ning WebKiti telefoniprofiilis läbisid kuue välisplaani liikumine alguses, keskel, lõpus ja pärast lõikepiiri, paus, vähendatud liikumine ning kohvikuvõtte automaatne valimine. Telefoniprofiil on brauseriemulatsioon, mitte füüsilise telefoni katse.

Telefonikontroll leidis veebirenderdaja puhvris varasema vea: teise taustakaadri loomisel võis esimene asenduda, sest vanemad külastajavaated olid eelistatult säilitatud. Veebikoopia `mall-renderer.js` kaitseb nüüd ettevalmistatava sõidu mõlemat taustakaadrit kuni paari valmimiseni. Puhvri mälupiir ei suurenenud. Telefonikatse kordus edukalt ja üheksa olemasolevat kvaliteedi- ning puhvertesti läbisid; veebiprojekti kogukontroll on 28/28. Kohalik Pi-renderdaja kasutab eraldi puhvrit ja jäi muutmata.

[Nelja uue sõidu videod ja kaadrid](../output/drone-cameras-20261216/review.html). Tõendid: `output/drone-cameras-20261216/`. Brauserikontroll: `node scripts/check-mall-drone-cameras.mjs`; WebKiti telefoniprofiilile `DRONE_PROFILE=phone`. Pi-le ei paigaldatud.

## Lõiked liikumise pealt — ainult kohalikult

16.12.2026 parandati aatriumi üldplaani alguse jõnks. Hilinenud taustapildi ettevalmistusel oli alles vana kaameravaliku õigus: töö lõppemine võis pärast uut lõiget taastada eelmise objektiivi. Valmis plaani valimine tühistab nüüd varasema töö aktiveerimise, lubades pildil siiski puhvrisse valmida. Uuele võttele lõikamine alustab ka selle liikumisaja uuesti; vahepealse lennukaadri järel ei kasutata üldplaani eelmist suumi.

Regressioonikontroll `node scripts/check-mall-shot-start.mjs` laseb vanal tööl päriselt lõpuni valmida pärast uue plaani valimist ning mõõdab üldplaani esimest 30 liikuvat kaadrit. Enne parandust võttis vana kaader juhtimise üle; pärast parandust säilib valitud kaamera ja ühtlane liikumine. Telefoniprofiil: `START_PROFILE=phone`. Tõendid ja tööeelsed lähtefailid: `output/camera-start-20261216/`. Muudatus on mõlemas kohalikus lähtekoodikoopias; Pi seadmele ei paigaldatud.

Liikuvates filmiplaanides näidatakse kaameraraja keskmist 84%: kaamera liigub juba kaadrisse lõikamisel ja jätkab liikumist viimase nähtava kaadrini. Kiirendus ja pidurdus on nähtavast osast eemaldatud. Kaarsõitude kiirust ühtlustab läbitud teepikkuse järgi arvutatud asukoht. Plaanide kestused säilivad; raja kasutamata lõpp annab montaažitsükli väikese viivituse jaoks liikumisvaru.

Järgmise plaani laadimise venimisel lõikab automaatjuhtimine valmis varasemasse sõitu või puhverdatud üldplaani, millel on ühtlane aeglane suurendus. Ootel poepeatükk jääb järjekorda ning selle ettevalmistus jätkub. Kaamera vanus võib lõikepiiri ületada, nii et viimane nähtav kaader liigub endiselt.

Kontrollid: kohalikud kaamera- ja vaheplaanide testid 22/22, veebiprojekti kaameratestid 20/20. Brauseris mõõdeti liikumist kaadri kaupa enne ja pärast kolme tavalist lõiget ning sunnitud laadimisviivituse ajal. Tavalises proovis polnud varukaadreid vaja. Viivitusproovis kasutati liikuvat üldplaani ja naasti ootel poevaatesse; seisvaid lõike-eelseid kaadreid ei tekkinud. Paus ja vähendatud liikumine toimisid. Kontroll: `node scripts/check-mall-motion-cuts.mjs`; mõõtmised: `output/motion-cuts-20261216/`. Pi-le seda muudatust ei paigaldatud.

## Kohalikud poevaated

Kõik kuus avatud poodi — Wuulik, by riiberg kästööesemed, Moreamoreceramics, Argentum Estonicum, URGITS ja Krük-Krük — saavad vaate poe eest ning liikuva sisevaate. Külgsõidud, lähenemised, madalad tõusud ja kaarsõidud kestavad 7–8 sekundit. Moreamoreceramicsi L-kujulise ruumi jaoks on eraldi rada. Argentumi ja URGITSi sisevaated avavad läbi klaasuste kaubamaja, teised näitavad väljapanekuid. Kaugemate poodide kaamerad eelistavad keskusepoolset nurka, et poe nimi ja sissepääs jääksid selgeks.

Poepeatükid algavad pärast esimest aatriumi üldplaani ja jagunevad olemasoleva filmi peale. Kõigi varasemate arhitektuurikaadrite omavaheline järjestus ning lõpetav fassaad säilivad. Poevalik tuleb jooksva paigutuse avatud poodidest; tühje ehitusruume poodidena ei esitleta. Uute poodide lisandumisel laieneb ka kava. Sisevaade edastab olemasolevale helitöötlusele poe ruumikõla.

Täienduse failid: `mall-shop-cinema.js`, `mall-cinema.js`, `mall-scenery.js`. Kohalik Pi projekti lähtekood ja veebiprojekti vastavad moodulid on samad; Pi seadmega selles töös ühendust ei võeta. Kaadrite galerii ja kontrollitulemused: `output/shop-cameras-20261216/`. Brauserikontroll: `node scripts/check-mall-shop-cameras.mjs`.

Kontrollid: kohalikud kaameratestid 14/14 ja veebiprojekti kaameratestid 17/17. Kõigi 12 uue sõidu algus, keskkoht ja lõpp kontrolliti päris kataloogiga veebivaates; kuus poe esivaadet kontrolliti ka telefonilaiusel. Liikumine, vähendatud liikumise eelistus, ruumikõla režiim ja automaatsed lõiked poe esivaatest sisevaatesse ning tagasi arhitektuurikaadrisse läbisid. JavaScripti ja WebGL-i vigu ei esinenud. Täiendatud kontrolliskriptid läbisid ESLinti.

## Võtete uurimine ja valik

Arhitektuurifilmi saab ehitada üldplaanide, ruumidevaheliste üleminekute, ruumi tajumist avavate kaadrite ja detailide vaheldusele. Terve lähenemisteekonna ühes tempos näitamine ei ole vajalik. Siin alustab ring kogu hoone lennuvaatest, läheneb uksele, avab aatriumi kõrguse, liigub eskalaatori ja galerii kaudu kohvikusse ning toob vahele detailid. [Autodesk University: Stephen Gabriel, *Cinematography in Architectural Visualization*](https://static.au-uw2-prd.autodesk.com/Class_Handout_AS323037_Stephen_Gabriel.pdf).

Dolly ehk kaamera füüsiline liikumine muudab perspektiivi ja esiplaani suhet taustaga. Külgsõit esiväljakul ja kohvikus, kraanatõus aatriumis ning kuuse kaarsõit kasutavad päriselt muutuvaid kaamera koordinaate. Lühemad detailid ja lõpetav aeglaselt liikuv fassaadikaader annavad liikumiste vahele rütmi. [StudioBinder: Dolly Shot](https://www.studiobinder.com/blog/dolly-shot-camera-movements/), [Camera Movements](https://www.studiobinder.com/filmmaking-techniques-camera-movements/).

5–12 sekundit on selle ringkäigu kujundusotsus. Järgmine läbimine nihutab alguskohta ja pöörab sõitude suunad; sama kaader ei jää ringide liitekohal korduma. Fassaadi aeglane üldplaan jätab jõulufilmile lugemisruumi.

## Teostus

- `mall-cinema.js`: võtteplaan, meetrites kaamerarajad, pehmed suunamuutused, ekraanikuju arvestavad objektiivid ja järgmise ringi variandid.
- `mall-shop-cinema.js`: avatud poodide kohalikud kaamerarajad, tegeliku põrandaplaani takistuskontroll ja poepeatükkide paigutamine arhitektuurivaadete vahele.
- `mall-cinema-renderer.js`: ettevalmistatud värvi- ja sügavusvaated projitseeritakse hoone tegelikule geomeetriale. Kaamera, elavad tegelased, ekraanid ja klaasid kasutavad sama perspektiivi ning sügavuspuhvrit.
- `mall-cinema-worker.js`: järgmise võtte geomeetria ettevalmistus eraldi brauseri tööprotsessis. Konservatiivne varjatud kolmnurkade väljajätmine säilitab suured ja kaadriserva lõikavad pinnad. Värvi- ja projektsioonipuhvrid edastatakse kopeerimata tagasi. Korduvad tipud jagavad sama indeksit: aatriumi võtte tippude arv vähenes umbes 344 tuhandelt 105 tuhandele, geomeetria ja kolmnurkade arv säilisid.
- `mall-scenery.js`: järgmise ning võimalusel ülejärgmise plaani ettevalmistus. Lõige toimub ainult valmis kaadrisse. Riistvara või kataloogi uuendamise tõttu võib üksik hoid pikeneda.
- Olemasolev taustapiltide piir jääb 16 vaatele; ruumilisi abivõrke hoitakse kuni neli. Külastajate varukaadrite hulka ettevalmistusvaated ei satu.
- Veebis säilis olemasolev kohanduv kvaliteet ja valmis kaadri hoidmine akna suuruse muutmisel. Pi ruumilised sõidud kasutavad 24 kaadri sekundis sihti; külastajakaadrid ja paigal fassaadivaade säilitavad 30 kaadri sihi. Pi keeruliste laiade vaadete arhitektuur joonistatakse kuni 0,6 megapikslis; elavad ekraanid ja tegelased säilitavad tavalahutuse.
- Paus peatab sõidu. Vähendatud liikumise eelistus jätab ruumilised kaadrid paigale. Hoone geomeetria, kohvik, mägimaastik ja LED-filmide failid jäid samaks.

## Varasema arhitektuurikava kontrollid ja Pi paigaldus

- Kõigi 20 kaadri visuaalne kontroll; lai veebivaade, telefon, suuruse muutmine ja vähendatud liikumine läbisid veakontrolli.
- Brauseri automaatjuhtimise kontroll näitas kaheksat järjestikust erinevat plaani; päriselt muutuv kaamera asukoht ja paus toimisid. Saabuva testkülastaja jälgimine võttis juhtimise üle 212 millisekundiga.
- Kaameraradade, montaaži, külastajate prioriteedi ja geomeetria ettevalmistuse testid läbisid. Kogu Pi testikomplekt: 212/213. Ainus ebaõnnestumine on olemasolev LED-puhkepausi tuhmumise sammupiiri test; sama viga kordus tööeelse `mall-led-rest.js` koopiaga (`baseline-led-rest.log`). LED-puhkepausi käitusfaili ei muudetud.
- Pi prooviringis näitas kohvik 24, aatrium enamasti 22–23 ning fassaadi paigal vaade 30 kaadrit sekundis. Ettevalmistamise ajal võib ruumiline vaade langeda alla 24. Lõplikus 72-sekundises pärisvaate kontrollis nähti kaheksat erinevat vaadet. Liikuvate kaadrite mediaan oli 20 kaadrit sekundis; siht on 24. Uue võtte esimese kaadri laadimisel esines ajutiselt ka väiksemaid näite (kogu mõõteakna miinimum 5). Seega on Pi ruumiliste kaadrite jõudluspiirang alles, kuigi kaadrivalik, rütm ja külastajate prioriteet töötavad. Pärisandmete vaade jäi aktiivseks, testiliidesed puuduvad ja raadio mängib. Täielik mõõtmine: `pi-deployed-verification.json`.
- Kuus käitusfaili paigaldati varukoopiaga. Muud Pi käitusfailid ja raadio protsess säilisid, teenuseid ei taaskäivitatud. Paigalduse manifest ja varukoopiad: `deployment.json` ning `deployment-final.json`.

Näidisvideo on 58 sekundit, 1280 × 720, H.264, 24 kaadrit sekundis ja helita. Selle eesmärk on võimaldada kaameraradade ja montaaži ülevaatamist; see ei asenda jooksva kataloogiga elavat 3D-vaadet.

Varasema Pi kontrolli- ja videofailid säilivad Poeruumi kohalikus arhiivis `../../Poeruum-arhiiv/2026-12-20/raspberry-pi/poeruum-raspberry-pi/output/cinematic-cameras-20261216/`. Veebiprojekti testikäsk: `npm run test:mall-cinema`.
