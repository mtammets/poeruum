# 3D-kaubamaja jõudluse audit, 21.–22.12.2026

Kaubamaja töötab mõõdetud profiilides enamasti sihitud **30 kaadrit sekundis**, kuid nõue „igas seadmes kiiresti ja ilma jõnksudeta” ei ole veel täidetud. Alles on aeglane esmakäivitus, üksikud kuni 0,33 sekundi kaadrivahed ning hilinenud tootefotode tõttu ajutiselt paigal hoitav taust. Keskmine 30 FPS üksi ei tõenda sujuvat kaamera liikumist.

Auditi käigus parandasin kuut konkreetset probleemi ning lisasin korratavad brauserikontrollid. Mõõtmised tehti kohalikus keskkonnas enne tootmisse avaldamist. Varasemate 16.12 auditite tulemusi ei käsitleta siin uute mõõtmistena.

**Mõõtmise ulatus ja piirangud.** Testimasin oli Apple M1, 8 GiB mäluga. Chromium kasutas päris Metal/ANGLE graafikakiirendust. Telefoni ja tahvli WebKiti profiilid kasutasid iPhone 13 ja iPad Pro 11 ekraani- ning puutesätteid. Nõrga telefoni profiil oli Chromium/Pixel 7, neljakordse CPU aeglustusega, kahe tuuma ja 2 GiB `deviceMemory` vihjega. Kõigi nende graafikaprotsessor oli siiski sama M1: need ei ole füüsiliste iPhone’ide ega odavate Androidide jõudlusmõõtmised. Mälumahu vihje ei kehtesta brauserile tegelikku 2 GiB mälupiiri.

Mõõtsin avamist, üldvaadet, täisekraani, automaatset kaameraringi, kohvikut, külastajate lisandumist, ekraani mõõtmete muutmist, peidetud vaadet ja taastumist vigadest. Kaadrimaatriksi kaameriring kestis profiili kohta 80 sekundit. Kasutati avalikku kataloogi: 14 poekohta, 6 avatud poodi ja 27 tootefotot. Külastusstatistika kirjutamine oli testides blokeeritud. Reaalaja külastajate arv oli kontrollitud testisisend.

Algse renderdaja JavaScript salvestati enne muudatusi. Enne/pärast võrdlused kasutavad sama hostlehe parandatud versiooni; need võrdlevad renderdaja koodi, mitte hostlehe võrguliiklust. Iga maatriksiprofiili kohta tehti üks täielik mõõtmine. Väikeseid erinevusi ei saa seetõttu käsitleda statistiliselt tõestatud kiirenemisena. Arendusserveri HMR oli mõõtmiste ajal välja lülitatud.

Lähtepunkt oli commit `8b71ba1`; pärast-tulemused sisaldavad selle auditi kohalikke muudatusi. Testitööriist oli Playwright 1.62.0, Node 20.19.4. Masin oli tavaline arendustöökoht: teiste rakenduste ja operatsioonisüsteemi koormust ei kõrvaldatud täielikult.

**Kaadrisagedus pärast parandusi.** Renderdaja piirab teadlikult sageduse 30 FPS peale: ühe kaadri eelarve on 33,3 ms. Tabeli P95 tähendab, et 95% mõõdetud kaadrivahedest olid sellest lühemad või võrdsed. CPU aeg sisaldab mõõdetud JavaScripti kaadritööd; see ei ole GPU aeg ega kogu brauseri töö.

| Profiil | 3D valmis, arendusversioon | Kaameriringi FPS | Kaadrivahe P95 / P99 | Suurim kaadrivahe | CPU P95 | Üle 100 ms vahesid / 80 s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lauaarvuti, Chromium | 5,34 s | 29,89 | 33,4 / 33,4 ms | 166,7 ms | 6,8 ms | 1 |
| Telefon, WebKit | 6,98 s | 29,68 | 34 / 44 ms | 199 ms | 7,0 ms | 3 |
| Tahvel, WebKit | 6,42 s | 29,54 | 36 / 45 ms | 251 ms | 8,0 ms | 4 |
| Nõrk telefon, CPU ×4 | 12,37 s | 29,55 | 33,4 / 50 ms | 266,6 ms | 22,1 ms | 6 |

Kõik profiilid läbisid praeguse stabiilsete vaadete kontrolli: keskmine vähemalt 28 FPS ja P95 kuni 50 ms. See kontroll lubab üksikuid nähtavaid jõnksatusi ega võrdu rangema „ilma jõnksudeta” nõudega. Ekraani pööramine/mõõtmete muutmine oli eraldi mõõdetud üleminek, mitte selle lävendi osa.

Eraldi täielik lauaarvuti ringikontroll kestis 222 sekundit, läbis kõik 44 plaanitud kaameravaadet ja alustas järgmist ringi. Ettevalmistatud vaateid ei kadunud, varukaadreid ei kasutatud ja kvaliteeditase jäi neljandaks. Vahemälu suurim mõõdetud kasutus oli 187,17 MiB 192 MiB piirist. Läbisid ka järgmise vaate reserveerimise, tühistamise, külastaja saabumise ja suuruse muutmise kontrollid.

| Olukord pärast parandusi | Lauaarvuti | Telefon | Tahvel | Nõrk telefon |
| --- | ---: | ---: | ---: | ---: |
| Üldvaate FPS | 30,00 | 29,98 | 29,96 | 29,96 |
| Täisekraani üldvaate FPS | 30,00 | 29,92 | 29,92 | 29,96 |
| Kohvikuvaate FPS | 30,00 | 30,06 | 30,00 | 29,81 |
| Külastajate lisandumise FPS | 30,00 | 29,81 | 29,63 | 29,64 |
| Mõõtmete muutmise FPS | 29,70 | 29,12 | 28,61 | 28,11 |

Lühikese valimi ajastuse ja WebKiti ümarduse tõttu võib arvutuslik tulemus olla napilt üle 30. Külastajate katses anti sisendiks 24 külastajat; 25 sekundi lõpuks oli stseenis profiilist sõltuvalt 11–14 inimest ja ülejäänud ootasid sissepääsu. See ei ole tõend 24 korraga nähtava inimese ega simulatsiooni 240 tegelase ülempiiri jõudluse kohta.

**Enne/pärast võrdlus.** Telefoni esimese üldvaate suurim kaadrivahe vähenes selles mõõtmises 705 millisekundilt 46 millisekundile. Esialgse viivituse eel oli mõõdetud kaadri CPU töö umbes 609 ms. Inimeste materjalide ja shaderivariantide ettevalmistamine viidi nähtava animatsiooni eest käivitusse. Kõigi vaadete maksimumid siiski ei paranenud.

| Näitaja | Enne | Pärast |
| --- | ---: | ---: |
| Telefoni üldvaate FPS | 28,21 | 29,98 |
| Telefoni üldvaate suurim kaadrivahe | 705 ms | 46 ms |
| Telefoni kaameriringi suurim kaadrivahe | 327 ms | 199 ms |
| Lauaarvuti kaameriringi suurim kaadrivahe | 50 ms | 166,7 ms |
| Nõrga telefoni kaameriringi suurim kaadrivahe | 166,6 ms | 266,6 ms |
| Esimene kvaliteedilangetus püsival 5 FPS-il, kontrollitud kellaga | 40,8 s | 14,4 s |

Lauaarvuti ja nõrga telefoni kaameraringi halvim üksik vahe oli uues jooksus pikem. Keskmised jäid 30 lähedale; tulemused ei õigusta väidet, et kõik jõnksud kadusid. Mitmele pikale kaadrivahele eelnes vaid mõne millisekundi mõõdetud JavaScripti töö. Täpne jaotus brauseri ajastuse, GPU, tekstuuri üleslaadimise ja prügikoristuse vahel vajab eraldi jälge; ainult FPS-logist ei saa põhjust määrata.

**CPU ja GPU eraldi.** Täiendavas 60-sekundilises lauaarvuti kaameriringis oli 29,90 FPS. GPU taimer andis 180 kehtivat proovi: mediaan 10,00 ms, P95 28,43 ms, P99 35,58 ms ja maksimum 42,49 ms. CPU P95 oli 8,30 ms. GPU ja CPU võivad töötada kattudes, mistõttu nende protsentiile ei liideta kaadriajaks. Need andmed näitavad, et raskemates vaadetes on ka GPU koormus oluline; pelgalt Reacti optimeerimine seda ei lahenda.

Sama ringi jooksul oli renderduskutsete mediaan 152, P95 269 ja maksimum 488 kaadri kohta. Kolmnurkade P95 oli umbes 520 000, maksimum 550 000; see hõlmab taustavaadete ettevalmistamist. CPU osadest oli järgmise vaate ettevalmistamise P95 3,5 ms, inimeste joonistamise P95 2,5 ms ja renderduskutsete P95 2,0 ms. Üksik ettevalmistus ulatus 71,8 ms-ni. Seega tuleb optimeerida nii ettevalmistuse halvimaid töölõike kui ka GPU koormust.

Olemasolev arhitektuur aitab koormust piirata: staatiline hoone renderdatakse 48 osana värvi- ja sügavusvahemällu, liikuv kaamera kasutab nende põhjal lihtsustatud geomeetriat ning inimesed ja liikuvad ekraanid joonistatakse eraldi. Vaadete ettevalmistamisel mõõdeti null sünkroonset `readRenderTargetPixels` kutset; kasutusel olid asünkroonsed lugemised. Ühe renderdusosa töö pole siiski automaatselt piisavalt lühike igale mobiilsele GPU-le.

**Mälu.** Pikslipiir ja vahemälupiir toimivad; täielikku GPU mälukulu need üksi ei kata.

| Profiil | Renderduse pikslilagi | Taustavahemälu piir / mõõdetud tipp | Panoraam-LED tekstuuride hinnang |
| --- | ---: | ---: | ---: |
| Lauaarvuti | 3,00 miljonit | 192 / 187,17 MiB | 100,25 MiB |
| Tahvel | 2,70 miljonit | 128 / 127,32 MiB | 56,39 MiB |
| Telefon | 1,80 miljonit | 96 / 84,86 MiB | 25,06 MiB |
| Nõrk telefon, tase 2 | 1,15 miljonit | 64 / 62,95 MiB | 14,10 MiB |

LED hinnang on `laius × kõrgus × 4 × 4/3`, arvestades RGBA tekstuuri ja mipmappe. See pole allalaaditava WebP faili maht. Lauaarvuti GPU mõõtmises kasutasid kaamera abigeomeetria massiivid veel kuni 28,13 MiB. Lisaks on hoone geomeetria, muud tekstuurid, kaadripuhvrid, dekodeeritud pildid ja videod. Vahemälu jäämine 192 MiB sisse ei tähenda kogu 3D-vaate jäämist 192 MiB sisse. JavaScripti `performance.memory` näidud olid valimites suurusjärgus 180–300 MiB, kuid ei kata kogu protsessi ega GPU mälu.

Madala mälu algprofiil rakendub ainult siis, kui brauser avaldab `deviceMemory` väärtuse kuni 2. Puuduva vihje korral kasutatakse telefoni tavalist algtaset ning hilisemat kaadriaegade põhist kohanemist. Seetõttu ei tuvasta see poliitika kõiki väikese mäluga seadmeid enne esimeste ressursside loomist.

WebGL ei paku kõigis seadmetes usaldusväärset vaba videomälu päringut, mistõttu piirangud peavad olema konservatiivsed ning neid tuleb kontrollida tegelikul riistvaral. [MDN: WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices).

Korruste ühine põrandamaterjal eemaldab kaks dubleeritud 1024 × 1024 tekstuuri: hinnanguline kokkuhoid koos mipmappidega **10,67 MiB** ning üks tekstuuride genereerimise kord vähem. Inimeste `InstancedMesh` ressursid vabastatakse nüüd eraldi koos geomeetria ja materjalidega. Three.js nõuab GPU ressursside selgesõnalist vabastamist; ainult JavaScripti viite eemaldamisest ei piisa. [Three.js: How to dispose of objects](https://threejs.org/manual/pages/how-to-dispose-of-objects.html).

**Käivitus ja failimaht.** Arendusversiooni nõrga telefoni käivituses mõõdeti 1 431 ms pikkune põhitegumi töö; lauaarvutil oli suurim 481 ms. WebKit ei toetanud selles testis `longtask` vaatlust, seega selle tühi loend ei tähenda pikkade tööde puudumist. Põrandatekstuuride jagamine ja materjalide ettevalmistamine on kasulikud, kuid ei lahenda veel kogu geomeetria, navigeerimise, tekstuuride ja esimese vaate käivituskulu.

Tootmisbuild koondab kaubamaja moodulid neljaks JavaScripti failiks. Nende summa on umbes 951 kB pakkimata või lokaalselt gzipiga hinnates 285 kB. See ei sisalda hostrakendust, pilte, fonte ega videot. Avaldatud serveri päiste lugemiskontroll kinnitas mallimoodulitel Brotli pakkimist. Selle lisamine pole seega uus optimeerimisvõimalus.

**Tootmisbuildi laadimine.** Eraldi kontroll kasutas tegelikku `dist` buildi ja `server.mjs` serverit kohaliku proksi kaudu, ilma renderduskoodi sisse mõõtehaake lisamata. Kampaania, 3D-vaate valik ja live-/hooneandmed olid brauseris testiväärtustega asendatud. Varupildi aeg tähendab kaubamaja avapildi valmimist, mitte kogu lehe esimest nähtavat sisu; 3D aeg sisaldab avapildi kadumise üleminekut. Mõlemad on arvestatud navigatsiooni algusest.

| Tootmisbuildi profiil | Külastus | Varupilt | Nähtav 3D | Järgneva 30 s FPS | HTTP vahemälutabamusi |
| --- | --- | ---: | ---: | ---: | ---: |
| Lauaarvuti, kohalik võrk | Esimene | 1,40 s | 10,11 s | 29,81 | 1 |
| Lauaarvuti, kohalik võrk | Korduv | 1,55 s | 9,10 s | 29,99 | 47 |
| CPU ×4, 1,6 Mbit/s, lisalatentsus 75 ms | Esimene | 9,52 s | 44,89 s | 29,21 | 1 |
| CPU ×4, 1,6 Mbit/s, lisalatentsus 75 ms | Korduv | 2,03 s | 22,51 s | 28,53 | 46 |

Külm tähendab siin tühi HTTP vahemälu, mitte täiesti külma operatsioonisüsteemi või GPU draiverit. Üks tabamus esimesel külastusel tuleneb sama jagatud mooduli taaskasutusest. Korduskülastuse tabamused kontrolliti `Resource Timing` järgi: samast päritolust ressursi `encodedBodySize > 0` ja `transferSize = 0`. Browseri päringute tavapärast Playwrighti marsruutimist selles katses ei kasutatud, sest see lülitab HTTP vahemälu välja.

Kohalik Node-server saatis failid pakkimata; avalikus CDN-is on Brotli sisse lülitatud. Seetõttu on aeglase võrgu tulemus konservatiivne kohalik katse, mitte avaliku saidi laadimisaja lubadus. Korduskülastuse 22,5 sekundit ja kuni 3 061 ms pikkune käivitustöö näitavad siiski ka CPU/GPU ettevalmistuse olulist kulu. Aeglase korduskülastuse mõõdetud kaadrivahe ulatus 333,3 ms-ni ning halvim liikuva 300-kaadrise akna P95 oli 50,1 ms. Tootmisbuildi funktsionaalsed kontrollid läbisid, kuid see tulemus ei vasta rangele jõnksudeta kasutuse nõudele ega arendustesti täpsele P95 ≤ 50 ms piirile. Arendus- ja tootmiskatse erineva ajastuse ning tingimuste tõttu ei võrrelda nende avamisaegu üheainsa enne/pärast kiirenemisena.

Kogu `public/kaubamaja3d` kataloog on umbes 87 MiB ja ehitatud vastav kataloog umbes 88 MiB. Seal on ligi 65,4 MB videofaile, sealhulgas varasemaid versioone. See ei ole esimesel avamisel allalaaditav maht. Näiteks fassaadi aktiivne v6 video on umbes 8,18 MiB ning vana panoraamvideo v4 umbes 18,98 MiB; kasutamata faili eemaldamine ei kiirenda brauserit, kui seda niigi ei küsita. Ressursilaadimist tuleb hinnata päringulogist, mitte kataloogi kogumahust.

Avaldatud HTML-i vahemälupäis oli `no-cache`; sisuräsiga mallimoodulitel `public, max-age=300`. Sisuräsiga moodulitele sobiks pikem muutumatu faili vahemälu, kui juurutus säilitab vanade avaldatud versioonide failid. Püsiva nimega `entry.js`, worker'i käivitaja ja HTML peavad jätkuvalt uuenema. See on järgnev serverimuudatus, mitte käesolevas auditimuudatuses tehtud töö.

**Tehtud parandused ja nende ulatus.**

| Parandus | Mõju | Lähtekoht |
| --- | --- | --- |
| Ühine põrandamaterjal kahel korrusel | Kaks tekstuuri ja nende genereerimine vähem | `mall-floor.js`, `mall-interior.js` |
| Inimeste erimaterjalid ja instantsivärvid valmis enne esimest nähtavat animatsiooni | Hilisem töötaja või ajalehelugeja ei vaja samal hetkel nende shaderivariantide esmast loomist | `mall-people.js`, `mall.js` |
| Poolelioleva taustauuenduse kaitse fotode saabumisel | Uus fotopartii ei tühista lõpetamata asendusvaadet | `mall-interior.js` |
| Kvaliteedihinnangu lühem minimaalne valim | Väga aeglane seade jõuab resolutsiooni langetamiseni varem; taastumise hüsterees ja soojenemisaeg säilivad | `mall-quality.js` |
| Päringute ja kataloogisõnumite vähendamine | Külastajate muutus ei saada kogu kataloogi uuesti; hooneplaan uueneb harvem; paus ja viga peatavad päringud | `DirectoryMall.tsx` |
| Instantsivõrkude GPU ressursside vabastamine | Koristus vabastab ka instantsipuhvrid | `mall-people.js` |

Hooneplaani eduka päringu järel on uuendusintervall 60 sekundit, vea järel vähemalt 15 sekundit; vaate jätkamisel toimub uus päring kohe. Seega võib nähtavas avalikus vaates hooneplaani muudatuse kajastumine võtta kuni ligikaudu minuti. Külastajate päring jätkub varasema 1,5-sekundilise pausiga pärast eelmise päringu lõppu. Tavapärases nähtavas vaates väheneb hooneplaani päringute sagedus ligikaudu 40-lt ühele minutis. Vea või pausi korral ei käi kumbki neist kahest päringust.

**Taastumise ja elutsükli kontroll.** Kõik kuus eraldi stsenaariumi läbisid automaatkontrolli: paus/peitmine, aeglased fotod, puuduv Web Worker, puuduv WebGL, vähendatud liikumise eelistus ja andmesääst.

| Kontroll | Tulemus |
| --- | --- |
| Kasutaja paus ja kerimine kaubamajast eemale | Mõõteaknas 0 lisarenderdust ning 0 uut live-/hoonepäringut |
| Tavalised külastusandmete uuendused | Kataloogi uuesti ei saadetud ja hooneplaani ei küsitud iga uuendusega |
| WebGL konteksti kaotus ja taastumine | Vaade taastub, kvaliteet langeb ja renderdamine jätkub |
| WebGL puudub; seejärel uus katse | Nähtav varupilt ja veateade; päringud peatuvad; võimaluse taastamisel uus katse avab vaate |
| Web Worker puudub | Põhitegumi varulahendus viib ringi edasi vähemalt nelja erineva kaadrini |
| Iga tootefoto päringule lisatud 3,5 s viivitus | Vaade avaneb pooleliolevate fotodega; lõpuks on rakendatud kõik 27 fotot; asendusvaate korduvat katkestamist ei esine |
| `prefers-reduced-motion` või `saveData` | Enne kasutaja käivitust pole 3D iframe’i ega live-/hoonepäringuid |

Täiendav aeglaste fotode enne/pärast katse kinnitas algse vea: 13 uuendusest katkestas vana kood lõpetamata tausta kaheksa korda, parandatud kood null korda. Mõlemas katses jõudsid kohale kõik 27 pilti. `replacingView` oleku ligikaudne kogukestus oli aga enne 19,3 s ja pärast 21,3 s. Seega ei tõenda see parandus kaamera paigaloleku lühenemist: ta väldib töö tühistamist, kuid taustade asendamise arhitektuur vajab endiselt muutmist. Kestus on diagnostikast loetud summa, mitte kogu lehe hangumine või üks katkematu seisak. Algse lähtekoodi selle kontrolli läbikukkumine on oodatud vea kordamine; parandatud lähtekoodi kontroll läbis.

Peidetud vaate null renderdust ei võrdu null CPU kasutusega: põhitsükli `requestAnimationFrame` tagasikutse on endiselt olemas, kuid väljub enne renderdamist. Pausi nullrenderduse katse tehti pärast fotode valmimist; pooleliolev pildiuuendus võib nähtavas pausile pandud vaates veel oma renderduse lõpetada, kuigi simulatsioon seisab. Teiste leheosade tööd see kontroll ei mõõda.

**Allesjäänud töö, mõju järjekorras.**

1. **Esmakäivitus nõrgas seadmes.** Jaotada allesjäänud pikad geomeetria-, navigeerimise- ja tekstuuritööd väikesteks katkestatavateks osadeks või viia sobiv arvutus worker'isse. Profiilida esmalt käivitust, et eristada CPU genereerimist, GPU üleslaadimist ja kompileerimist. Tuua avapilt varem nähtavale ning vähendada kriitilist laadimisahelat hostrakendusest 3D-moodulini. Arenduskatse 12 s ning tootmisbuildi aeglase profiili 22,5–44,9 s ei vasta kiire 3D-kogemuse eesmärgile.
2. **Kaamera nähtava liikumise katkematus.** Fotode saabumine ei katkesta enam pooleliolevat tööd, kuid asendusvaate valmimiseni hoitakse vana pilti. Järgmine lahendus peab võimaldama valmis kaameravaate jätkumist või fotode ohutut lisamist kaadrivahetusel. Eraldi tuleb jälitada üle 100 ms kaadrivahesid ja esmakordset GPU tööd kaameralõigetel.
3. **Füüsiliste telefonide ja pika kasutuse katsed.** Vähemalt vanem toetatud iPhone/Safari, 2–4 GiB Android/Chrome, keskmine Android ja integreeritud GPU-ga Windowsi sülearvuti. Mõõta 15–30 minutit, aku säästurežiimi, soojenemist, brauserisse naasmist ja korduvat avamist/sulgemist. Emulatsioon ei tõesta termilist stabiilsust ega mälupuuduse puudumist.
4. **GPU mälu ja joonistamiskulu.** Lauaarvuti LED tekstuuride umbes 100 MiB, rohked eraldi objektid ja vaadete ettevalmistamine vajavad tegelikul nõrgal GPU-l kontrolli. Vähendada tekstuuride mõõtmeid, abigeomeetria detailsust ja renderduskutseid seal, kus mõõtmine näitab mõju. Väiksem resolutsioon üksi ei vähenda kogu tekstuuri- ja geomeetriamälu.
5. **Korduv laadimine ja kataloogi kasv.** Parandada sisuräsiga mallifailide vahemälupäiseid ning mõõta suurema kataloogi, aeglase võrgu ja samaaegselt kohal oleva külastajate ülempiiriga. Praegune kuue avatud poe mõõtmine ei kata suurimat lubatud kataloogi.

Soovitatav järgmine vastuvõtutingimus: tegelikul minimaalselt toetatud seadmel vähemalt 28 FPS, P95 kuni 40 ms, P99 kuni 50 ms ja pärast laadimist mitte ühtegi üle 100 ms kaadrivahet 5-minutilises ringis; lisaks eraldi kontroll, et kaamera ei seisa fotode uuendamise tõttu. Kiire 3D-avamine vajab kokkulepitud võrgu- ja seadmeprofiili; esialgseks eesmärgiks sobib kuni 5 s tavaseadmes ning kuni 8 s minimaalses toetatud profiilis, varupilt kuni 1,5 s. Need on soovitatud eesmärgid, mitte juba tõendatud tulemused. WebGL-ita või piisava ressursita seadmes peab töötama arusaadav varuvaade ja tavaline kataloog.

**Kontrollid ja kordamine.** Läbisid rakenduse tootmisbuild, ESLint, 184 lokaalset kaubamaja Node-testi ning neli `directoryPresentation` Vitesti testi. Andmebaasi muutvaid teste ei käivitatud. Jõudlusmõõtmised ja ekraanipildid asuvad kohalikus eiratud kaustas `output/mall-performance-20261221/`; aruanne sisaldab põhinumbreid, et tulemused ei sõltuks selle kausta avaldamisest.

Brauseriteste käivitada ükshaaval, sest sama GPU samaaegne koormamine rikub võrdluse. Arendusmõõtmiste jaoks kasutada kohalikku serverit, soovitatavalt HMR-ita, ning seada `MALL_ORIGIN`. Näited:

```sh
MALL_ORIGIN=http://kaubamaja.localhost:5187 SMOOTH_PROFILE=phone SMOOTH_OUTPUT=output/mall-audit/phone npm run check:mall-smoothness
MALL_ORIGIN=http://kaubamaja.localhost:5187 MALL_AUDIT_OUTPUT=output/mall-audit/resilience npm run check:mall-resilience
MALL_ORIGIN=http://kaubamaja.localhost:5187 TOUR_OUTPUT=output/mall-audit/tour node scripts/check-mall-tour-progress.mjs
MALL_ORIGIN=http://kaubamaja.localhost:5187 PERF_VARIANT=current PERF_TOUR_SECONDS=60 PERF_OUTPUT=output/mall-audit/gpu node scripts/profile-mall-performance.mjs
```

Sujuvuse profiilid on `desktop`, `phone`, `tablet` ja `low-phone`. Tootmisversiooni kontroll vajab eelnevat `npm run build:app` ja kohalikku `server.mjs` protsessi; `MALL_ORIGIN=http://127.0.0.1:5188 npm run check:mall-production` kasutab ainult loopback-proksit ning seadistab brauseritestile kampaaniata 3D-vaate. Avalikke seadistusi see ei muuda.

**Mobiili kokkujooksmise järel tehtud parandus, 22. detsembri õhtu.** Kasutaja teatas avaldatud versiooni kokkujooksmisest telefonis. Eelmise auditi emulatsioon ei tõendanud füüsilise telefoni GPU- ja mälupiirides töötamist. Konkreetse seadme protsessi lõpetamise põhjust ei kinnitatud; parandati koodist leitud käivituse mäluriske ning 3D tõrke eraldamist ülejäänud lehest. Telefoni mudel ei ole nende paranduste eeltingimus.

| Piir / ressurss | Telefon enne | Telefon pärast |
| --- | --- | --- |
| Taustavaadete mälueelarve | 96 MiB | 32 MiB; teadaolevalt kuni 2 GiB mäluga seadmes ja taastumiskatsel 24 MiB |
| Maksimaalne joonistuspind | 1 800 000 pikslit | 800 000 pikslit; nõrgem profiil alustab veel madalamalt |
| LED tekstuuride pindala võrreldes lauaarvutiga | 25% | 6,25% |
| Valmis kaamerageomeetriate arv | 4 | 2, säilitades praeguse ja järgmise kavandatud vaate |
| Varjukaardi külg | 2048 px | 1024 px |
| Jagatud põrandatekstuuride külg | 1024 px | 512 px |
| Tootefoto lõuendi laius | 640 px | 384 px |
| Lahtipakitud, veel joonistamata tootefotod koos pooleliolevate laadimistega | Kogu galerii võis valmis laadida | Kuni 8 |
| Mitmikvalimiga silumine | Tundmatu mäluga telefonis lubatud | Puuteseadmes välja lülitatud |

Väiksemate `-compact.webp` LED failide kogumaht on 237 618 baiti. Neid dekodeeritakse ükshaaval ja pärast bitmap'i või lõuendile kopeerimist vabastatakse lähtepilt. Kaamerageomeetria ajutised arvud kogutakse tüpiseeritud plokkidesse, vältides suuri tavalisi massiive ja `flat`/spread-koopiaid. Web Workerita varulahendus kasutab kuni 4 ms tööviilu; generaator annab juhtimise üle iga 256 kolmnurga järel. Ühe viilu tegelik kestus võib viimase partii võrra piiri ületada.

Vähendatud vahemäluga tuur leidis esmalt regressiooni: kaugem ettevalmistus tõrjus järgmise kavandatud kaamera välja. Parandatud säilitamisloogikaga läbis Safari/WebKiti telefoniprofiil kõik 44 vaadet ning alustas teist ringi 220,4 sekundiga. Ettevalmistatud vaate kadumisi ja asenduskaadreid oli 0; mõõdetud taustavahemälu maksimum oli 31,96 MiB, piir 32 MiB. See on üks mälukomponent, mitte kogu GPU või brauseriprotsessi mälu.

Käivituse vea, käitusvea ja 45 s laadimisaja ületamise korral eemaldab host 3D iframe'i. Ajutisel WebGL kontekstikaotusel antakse taastumiseks 15 s; kui see ei õnnestu, vabastatakse samuti iframe. Uus katse kasutab väikseimat kvaliteeditaset. Nähtav aktiivne seanss jätab lühiajalise märgi `sessionStorage`-isse. Kui järgmine laadimine leiab sulgemata seansi, avaneb esmalt kataloog koos varupildi ja käivitusnupuga, et vältida automaatset kokkujooksmise ringi. Tavapärane lehelt lahkumine või peitmine eemaldab märgi.

Taastumiskontrollis läbisid korduv käitusviga, taastumatu kontekstikaotus, käivituse ajalõpp ning koristuseta uuestilaadimise simulatsioon. Viimane kontroll tõendab seansimärgi käitumist, mitte OS-i mälupuuduse või päristelefoni protsessitaastuse emuleerimist. DevToolsi tegeliku protsessikatkestuse järel ei õnnestunud sama Playwrighti lehte usaldusväärselt taaskasutada; seda katset ei loeta läbinud kontrolliks. Lisaks läbisid paus/peitmine, aeglased fotod, konteksti automaatne taastumine, Web Workerita ja WebGL-ita käivitus, vähendatud liikumine ning andmesääst.

Kordamiseks: `MALL_ORIGIN=http://kaubamaja.localhost:5187 node scripts/check-mall-mobile-recovery.mjs` ja `TOUR_PROFILE=phone TOUR_SHOTS=46 MALL_ORIGIN=http://kaubamaja.localhost:5187 node scripts/check-mall-tour-progress.mjs`. Selle paranduse kohalikud tõendid asuvad `output/mall-mobile-repair-20261222/`. Füüsilise telefoni, soojenemise ja OS-i mälupuuduse kontroll jääb endiselt eraldi vajalikuks; universaalset sujuvust emulatsiooni põhjal ei kinnitata.

Aeglustatud Chrome/Androidi profiil (2 GiB teatatud mälu, 2 loogilist tuuma, CPU ×4, sama M1 GPU) läbis kõik kuus sujuvusfaasi, sh 60 s tuuri, 24 külastajat ja ekraani pööramise. Kohaliku arendusversiooni avanemine võttis 10,10 s; faaside keskmine oli 29,83–30,00 FPS ja P95 33,4 ms. Suurim kaadrivahe oli avavaates 100 ms, tuuril 66,6 ms ning külastajate ja pööramise faasis 33,5 ms. Seega ei kinnita ka see katse täiesti jõnksuvaba esmakäivitust. Taustavahemälu tipp oli 23,97 MiB / 24 MiB ja LED tekstuuride hinnang 6,27 MiB. Läbisid 187 kohalikku Node-testi, kuus seotud Vitesti testi, ESLint ja tootmisbuild.

Ühilduvuskontroll leidis veel otsese käivitusvea brauserites, kus puudub `Array.prototype.toSorted`: seda kasutati juba hoone loomisel, lisaks kataloogi, kaamerate, LED paigutuse ja kvaliteedivalimi sortimisel. Kõik viis veebivaate kasutuskohta asendati koopial töötava tavalise `sort`-iga. Brauserikontroll eemaldab funktsiooni enne lehe laadimist ning kontrollib käivitust, LED valmimist ja vähemalt 20 s jätkuvat renderdamist; eraldi ühiktest kaitseb ka hooneplaani muutumatust.
