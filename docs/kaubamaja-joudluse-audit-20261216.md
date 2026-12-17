# Kaubamaja 3D-vaate jõudluse audit — 16.12.2026

Arvutis püsib vaate joonistamine valdavalt stabiilne. Suurim leitud probleem on järgmise kaameraplaani ettevalmistamine: juba valmis taustad tõrjutakse vahemälust välja ja ehitatakse uuesti. Selle ajal näidatakse korduvaid asendusplaane. See vähendab kaameraringi vaheldusrikkust ka siis, kui FPS on hea.

Audit puudutab ainult kohalikku veebivaadet. Pi-d ei testitud ega muudetud. Rakenduse lähtekoodi selles auditis ei muudetud; lisati mõõteskript ja raport. Võrdluskatse muudatus rakendatakse ainult testbrauserile tagastatavale JavaScriptile.

**Hilisem parandus samal päeval:** järgmise kaadri vahemälust kadumine parandati seejärel kohalikus veebirenderdajas. [Parandus ja terve kaameraringi kontroll](kaubamaja-filmilik-kaamera.md#kahe-kaadri-vahele-kinnijäämine--kohalik-veebivaade-2026-12-16). Allpool toodud numbrid ja `pin-next` võrdlusvariant kirjeldavad paranduseelset lähtekoodi; praeguse versiooni regressioonikontroll on `node scripts/check-mall-tour-progress.mjs`.

## Mõõtmise tingimused

Ülejäänud ajastuse, tekstuurimälu ja ettevalmistuse muudatusi ning uusi võrdlusmõõtmisi kirjeldab [sujuvuse paranduste raport](kaubamaja-sujuvuse-parandused-20261216.md).

- Apple M1, 8 GPU-tuuma, 8 GiB mälu. Chrome 159 kasutab ANGLE/Metal riistvarakiirendust.
- Kohalik Vite arendusserver, päris kataloog ja tootepildid. Külastajate arv on testis juhitav; välistesse teenustesse andmeid ei kirjutata.
- Arvuti brauserivaade 1680 × 1050, DPR 2. Täisekraani tegelik joonistuspind 2190 × 1369 ehk ligikaudu 3 miljonit pikslit.
- WebKiti katse kasutab iPhone 13 ekraani- ja puuteprofiili **samas Macis**. See kontrollib telefoni mõõtmete, mälupoliitika ja brauserimootori käitumist, mitte füüsilise telefoni jõudlust. Täisekraani joonistuspind 1028 × 1750.
- Mõõtmised jooksutati järjest, et kaks testbrauserit GPU pärast ei konkureeriks.
- Rakendus piirab joonistamise teadlikult 30 kaadrile sekundis. 30 FPS ei näita selle arvuti maksimaalset võimalikku kiirust.
- CPU aeg mõõdab rakenduse ühe renderdatud kaadri tööd. GPU aeg pärineb Chrome'i WebGL-i ajapäringutest, iga kümnenda kaadri kohta. CPU ja GPU aegu ei saa lihtsalt kokku liita: töö võib kattuda. WebKit ei pakkunud GPU ajapäringuid.
- p95 tähendab, et 95% mõõdetud väärtustest on sellest väiksemad või võrdsed. Kaadriintervall sisaldab ka teadlikku 30 FPS ootamist.

## Joonistamise tulemused

| Katse | Kestus | FPS | Kaadriintervalli p95 | CPU töö p95 | GPU töö p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arvuti, üldplaan veebilehel | 12 s | 30,08 | 33,4 ms | 3,7 ms | 3,9 ms |
| Arvuti, täisekraanile minek | 10 s | 29,95 | 33,4 ms | 6,4 ms | 3,5 ms |
| Arvuti, üldplaan täisekraanil | 12 s | 30,02 | 33,4 ms | 3,8 ms | 3,8 ms |
| Arvuti, automaatne kaameraring | 170 s | 30,03 | 33,4 ms | 7,7 ms | 13,1 ms |
| Arvuti, valmis kohvikuvaade | 10 s | 30,04 | 33,4 ms | 3,5 ms | 4,0 ms |
| Arvuti, külastajate arv 24 | 55 s | 30,05 | 33,4 ms | 8,0 ms | 8,0 ms |
| WebKit telefoni profiiliga, üldplaan | 12 s | 28,23 | 49 ms | 3 ms | — |
| WebKit telefoni profiiliga, kaameraring | 85 s | 28,20 | 50 ms | 9 ms | — |

Arvuti automaatringis oli kaks üle 50 ms kaadriintervalli; pikim oli 66,6 ms. Üle 100 ms intervalli ei olnud. Üksik CPU töö maksimum oli 80,9 ms ja GPU päringu maksimum 55,3 ms. Need harvad tipud ei kirjelda tavapärast kaadrikoormust, kuid täiesti jõnksuvabaks tulemust nimetada ei saa.

24 külastajaga katses jõudis korraga simulatsiooni 19 külastajat ning viis olid sisenemisjärjekorras. Selle katse pikim kaadriintervall oli 33,5 ms. Tulemused ei ole sadade külastajate koormustest.

WebKiti kaameraringis oli viis üle 100 ms intervalli, pikim 175 ms. Ka valmis üldplaanis esines 49–50 ms intervalle, kuigi CPU töö p95 oli ainult 3 ms. Seetõttu vajab WebKiti kaadrite ajastus eraldi tähelepanu; mõõtmine ei tõesta, et põhjuseks on liiga keeruline geomeetria.

Kõigis neis katsetes püsis kvaliteeditase 4. JavaScripti ega WebGL-i vigu ei registreeritud.

## 1. Järgmise plaani taustad kaovad vahemälust

Arvuti 169,64-sekundilises automaatringis oli kümme asendusplaani, kokku **58,40 sekundit ehk 34,4% ajast**. Nende eesmärk on katta järgmise plaani valmimise ooteaega. Alguse üldplaan ei ole sellesse arvu lisatud. Kavandatud filmilikest plaanidest jõuti selle aja jooksul 13 erinevani; taustade vahemälus toimus 37 väljatõrjumist.

Telefoni profiiliga WebKitis oli tulemus kehvem: 84,85 sekundist kulus **66,23 sekundit ehk 78,1%** kaheksa asendusplaani näitamisele. Kavandatud võtetest jõudis ekraanile ainult esimene hoonevaade; seejärel korrati varasemaid vaateid, kuigi järgmiste võtete geomeetriat juba valmistati.

Kood ja mõõtmised näitavad sama põhjust:

1. `SceneryDirector` tellib järgmise plaani ning selle valmimisel juba ülejärgmise.
2. Ühe liikuva võtte jaoks on vaja kahte taustapilti ja neist ehitatud geomeetriat.
3. Vahemälu kaitseb parasjagu näidatava võtte pilte ja ühe töö omavahel seotud pilte. Järgmiseks kavandatud võtte pilte tervikuna ei kaitsta.
4. Ülejärgmise võtte ettevalmistus saab seetõttu välja tõrjuda järgmise võtte esimese pildi. Järgmine lõige peab ootama uut ettevalmistust.

Näide arvuti katsest: sissepääsuvõtte esimene taust valmis kaameraringi 16,77. sekundil ja teine 19,93. sekundil. Pärast järgneva aatriumivõtte ettevalmistamist ei olnud sissepääsuvõte lõikeks enam valmis; esimene taust valmistati uuesti 29,80. sekundiks. Samasugune kordus esines kaupluse esi- ja sisevaates.

Iga taustapilt koosneb 48 osast. Praegu valmistatakse üks osa igal teisel renderdatud kaadril. 30 FPS juures kulub ühele pildile umbes 3,2 sekundit ja paarile vähemalt 6,3 sekundit. Geomeetria koostamine töötajal lisas mõõdetud võtetel umbes 0,14–0,54 sekundit. Vahemälu eksimus maksab seega mitu sekundit nähtavat ooteaega.

**Esimene parandusprioriteet:** säilitada järgmise kavandatud lõike mõlemad taustad kuni lõikeni ning lasta ülejärgmisel võttel kasutada ainult ülejäävat ruumi. Väikese puhvri korral tuleb vähendada ettevaatavat laadimist või taustapiltide suurust. Pelgalt puhvri suurendamine ei lahenda prioriteedi viga.

Seejärel saab ettevalmistamise kiirust siduda tegeliku vaba kaadriajaga. Praegune jäik üle-kaadri paus piirab võtte valmimist ka siis, kui arvuti CPU-l ja GPU-l on varu. Seda tasub teha alles pärast vahemälu järjekorra korrastamist.

Seotud lähtekood: [mall-scenery.js](../public/kaubamaja3d/atrium/mall-scenery.js), [mall-renderer.js](../public/kaubamaja3d/atrium/mall-renderer.js), [mall-frame-cache.js](../public/kaubamaja3d/atrium/mall-frame-cache.js).

### Põhjuse kontroll võrdluskatses

Testbrauseri variandis kaitsti vahemälus järgmise kavandatud võtte mõlemat tausta. Rakenduse faile, mälupiiri, joonistuspinna suurust ega pildikvaliteedi taset ei muudetud. Võrdluses kasutati mõlema jooksu esimest ligikaudu 95 sekundit automaatsest kaameraringist.

| Arvuti kaameraring | Senine käitumine | Järgmise võtte taustad kaitstud |
| --- | ---: | ---: |
| Asendusplaanide aeg | 27,20 s | **0 s** |
| Asendusplaane | 5 | **0** |
| Erinevaid kavandatud filmilikke võtteid | 7 | **11** |
| FPS | 30,02 | 30,00 |
| CPU töö p95 | 7,4 ms | 7,5 ms |
| Kaadriintervalli p95 | 33,4 ms | 33,4 ms |
| Kvaliteeditase | 4 | 4 |

Tulemus toetab vahemälu prioriteedi parandamist esimesena: vaheldus paraneb ilma suurema mälupuhvri või madalama kvaliteedita. See ei ole veel lõplik parandus ega kogu 44 võtte ringi regressioonikontroll. Käivituse mõõteaja erinevuste tõttu ei kasutata seda katset laadimiskiiruse võrdlemiseks.

Sama kontroll telefoni profiiliga WebKitis kinnitas tulemust: ligikaudu 85 sekundis vähenes asendusplaanide aeg **66,23 sekundilt nullini** ning kavandatud filmilike võtete arv suurenes **ühelt kümneni**. Mälupiir jäi 96 MiB ja kvaliteeditase 4 juurde. FPS muutus 28,20-lt 28,32-le; kaadriintervalli p95 jäi 50 ms juurde. Vahemälu parandamine lahendab selles katses kaameraringi takerdumise, kuid WebKiti ebaühtlast kaadrite ajastust see ei kõrvalda.

Lõpliku paranduse kontroll peab hõlmama kogu kaameraringi, külastajate ilmumisel tegevuskaameratele üleminekut ja täisekraani suuruse vahetamist. Diagnostiline variant ei lisa nende olukordade jaoks veel täielikku ettevalmistuse elutsükli haldust.

## 2. Esimese vaate ooteaeg

Chrome'i põhimõõtmisel kulus lehe avamisest valmis 3D-vaateni **13,97 sekundit**. Käivituse ajal töötas ka CPU-profiiler. See on üks külma testbrauseri mõõtmine arendusserveris, mitte tootmiskeskkonna keskmine või lubatud laadimisaeg.

Kataloog laadis 25 tootepildi `master.jpg` / `master.webp` faili. Aeglaseim päring kestis 6,49 sekundit ja mitu teist üle viie sekundi. `buildInterior` ootab kõiki tootepilte enne sisemuse ehitamist, kuigi seinapiltide tekstuurid joonistatakse lõpuks 640 piksli laiuseks.

Käivitamisel esines lisaks kaks pikka põhilõime ülesannet: 1,36 ja 1,11 sekundit. CPU-profiilis on nähtav nähtavusgeomeetria, kirjade ja materjalitekstuuride loomine ning tekstuuride üleslaadimine. Kogu 14-sekundilist ooteaega ei saa omistada ainult arvutamisele.

**Teine parandusprioriteet:** laadida seinapiltidele vastava suurusega tootefotod ning vältida kogu esimese vaate sõltumist viimase tootefoto vastusest. Esmalt vajaliku vaate ja hiljem nähtavate kaupluste pildid saab laadida eri järjekorras, hoides asenduspildi mõõtmed ja paigutuse samad.

Lähtekood: [mall-interior.js](../public/kaubamaja3d/atrium/mall-interior.js), eeskätt `buildInterior` algus ja tootepildi tekstuuri loomine.

3D-vaate iframe'i Resource Timing näitab umbes 9,32 MB avaldatud failimahtusid. **See pole kogu lehe allalaadimine:** tootepiltide väline server ei avaldanud nende baidimahtusid selles mõõtmises, põhilehe ressursid on eraldi ning jätkuv meediaedastus ei pruugi sinna kuuluda. Arendusserver lisab ka tootmisversioonist erineva moodulikoormuse.

## 3. Mälupuhver ei kata kogu graafikamälu

| Ressurss | Täheldatud või arvutatud maht | Tähendus |
| --- | ---: | --- |
| Arvuti taustapiltide puhver | kuni 187,18 MiB | Mõõdetud loogiline värvi- ja sügavuspuhvrite maht; piir 192 MiB |
| Telefoni profiili taustapiltide puhver | kuni 93,12 MiB | Sama arvestus; piir 96 MiB |
| Kuus sisemise LED-graafika tekstuuri | ligikaudu 100,25 MiB | Mõõtudest arvutatud RGBA8 maht koos mipmap-tasemetega |
| Liikuvate võtete geomeetria andmemassiivid | kuni 35,30 MiB | Mõõdetud puhvrite pikkused; GPU-sse laaditud koopiad lisanduvad |

LED-komplektis on neli 3136 × 1216 pilti, üks 2048 × 2048 sildiatlas ja üks 512 × 512 logo. Sama komplekt laaditakse ka telefoni profiiliga. 100 MiB on tekstuuride eeldatav mälujälg, mitte nende tihendatud failimaht ega brauseri mõõdetud kogu GPU-mälu.

**Kolmas parandusprioriteet:** eraldi tekstuurisuurused telefonile ja arvutile ning atlas(t)e tühja pinna vähendamine. Laiuse ja kõrguse poole võrra vähendamine vähendaks vastava tekstuuri mälu umbes neli korda, kuid siltide teravus vajab visuaalset kontrolli. Väiksem PNG/WebP fail aitab laadimisaega; ainult failitihenduse muutmine ei vähenda automaatselt lahtipakitud GPU tekstuuri mälu.

Vahemälu maht ja filmilike võtete geomeetria arv olid piiratud. Automaatringi lõpus oli neli sellist geomeetriat. JavaScripti mälunäidud kõikusid prügikoristuse käigus ning mõõteriist kogus ise kaadriandmeid. Sellest mõneminutilisest katsest ei saa järeldada, et kogu rakendusel puudub pikaajaline mäluleke.

Lähtekood: [mall-quality.js](../public/kaubamaja3d/atrium/mall-quality.js), [mall-interior-panorama.js](../public/kaubamaja3d/atrium/mall-interior-panorama.js), [mall-cinema-renderer.js](../public/kaubamaja3d/atrium/mall-cinema-renderer.js).

## Mis töötab juba säästlikult

Valmis üldplaanis tehti umbes 34 joonistuskutset ja 44 138 kolmnurga töö kaadri kohta; valmis kohvikuvaates 26 kutset ja 76 969 kolmnurka. Kaameraringi taustade ettevalmistamisel suurenes joonistuskutsete p95 219-ni, kuid GPU töö p95 jäi 13,1 ms juurde.

24 külastaja katses oli inimeste visualiseerimise CPU p95 1,8 ms ning maailma simulatsiooni p95 1,4 ms. Liikuva keskkonna uuendamise p95 oli 0,4 ms. Lumi liigub varjundiprogrammis, mitte iga helbe CPU-tsüklis. Need tulemused ei anna praegu põhjust alustada parandamist lume, haljastuse või külastajate nähtava detailsuse vähendamisest.

Pärast päriselt täisekraanilt väljumist ja lehe kerimist 3D-vaatest allapoole peatus joonistamine: kolme sekundi jooksul lisandus **0 renderdatud kaadrit**. Varasem põhimõõtmise `hidden` proov saatis ainult sünteetilise peatamissõnumi, mille hostleht üle kirjutas; see proov on märgitud kehtetuks ning selle kaadriloendurit ei kasutata peidetud vaate hinnanguna. Kehtiv kerimiskatse on failis `desktop-pin-next/summary.json`.

## Kordamine ja toorandmed

Mõõteskript: [profile-mall-performance.mjs](../scripts/profile-mall-performance.mjs).

```sh
node scripts/profile-mall-performance.mjs
PERF_PROFILE=phone node scripts/profile-mall-performance.mjs
PERF_VARIANT=pin-next node scripts/profile-mall-performance.mjs
PERF_PROFILE=phone PERF_VARIANT=pin-next node scripts/profile-mall-performance.mjs
```

Vaja on töötavat kohalikku veebivaadet aadressil `http://kaubamaja.localhost:5177/`. Käivita katsed järjest. Skript kasutab ainult testbrauseris lisatud mõõtepunkte ja kontrollitud külastajate arvu. `pin-next` on diagnostiline variant, mitte rakendusse paigaldatud parandus.

Tulemused asuvad kaustas [output/mall-performance-20261216](../output/mall-performance-20261216/): `summary.json` sisaldab koondtulemusi, `measurements.json` kaadriandmeid, `startup.cpuprofile` Chrome'i käivitusprofiili ja `final.png` lõppvaadet. Kataloogi, võrgu ning käivitusolukorra muutudes muutuvad ka numbrid. Üksikud katsed ei kata kõiki 44 võtet, kõiki seadmeid ega tundidepikkust töötamist.
