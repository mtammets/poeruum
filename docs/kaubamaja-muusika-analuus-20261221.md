> Ajalooline dokument. Siiruse raadiolahendus asendati iseseisva taustamuusikaga. Praegune ülesehitus: [Kaubamaja taustamuusika](poeruum-music.md).

**Kaubamaja muusika katkestuste analüüs — 21.12.2026**

**Järeldus:** tootmises esineb korduv, mõõdetav rike, mille tekkimiseks ei pea kuulaja brauser sulguma ega taustale minema. Serveris töötava Siiruse mängija olekuteated saabusid vaatluse ajal 18–40-sekundiliste vahedega. Kuulaja ja mõlemad vahendavad serverikihid peavad üle 15 sekundi vanust olekut kasutuskõlbmatuks. Kuulaja peatab seejärel heli ning eemaldab juba laaditud helifailid. Serverimängija järelevalve ootab aga 120 sekundit ilma ühegi eduka olekuteateta. Nii võib teenus jääda pikalt vahelduma töötamise ja vaikuse vahel, ilma et taastamine käivituks.

See mehhanism on kinnitatud koodi, tootmise olekuandmete, Renderi mõõdikute ja eraldi brauserikatsega. Täpne põhjus, miks serveris töötav brauser teatab olekut nii harva, jäi osaliselt lahtiseks. Mälukasutus on piirangule väga lähedal, kuid mälu otsalõppemist ega konkreetset brauseri sisemist tõrget ei saa olemasolevate andmete põhjal tõestatuks nimetada. Kasutaja varasema katkestuse täpset hetke ja brauserilogisid ei olnud; analüüs kinnitab samal õhtul tootmises kordunud riket.

Analüüs hõlmab Poeruumi versiooni `ce8237ba053ed02514856f16f916361780db7950` ja Siiruse versiooni `92c42c3201e00a7ca38df3d4efe9b3bda4cd7e26`, mis vastasid kontrollitud tootmisversioonidele. Avaliku raadio põhivaatlus toimus kell **21:50:14–21:56:13 Eesti aja järgi**; täiendav brauserikatse kell **21:55–21:57**. Toorfailide ajatemplid on UTC-s. Muusika rakenduskoodi, tootmisseadistusi ega esitusolekut analüüsi käigus ei muudetud.

**Praegune ülesehitus**

Siiruse Stuudio määrab esitusloendi, ajastuse ja teated. Poeruumi veebiserver käivitab taustal Chromiumi, mis avab Siiruse tavalise `/player/:id` lehe. See brauser töötab eetrimängijana: laadib lugusid, mängib programmi ja teatab Siirusele, milline lugu ning koht parasjagu käib. Taustamängija käivitub koos Poeruumi teenusega, mitte iga kuulaja jaoks eraldi.

```mermaid
flowchart TD
  Studio["Siiruse Stuudio: lood, ajakava, teated"] --> Player
  subgraph Host["Poeruumi Renderi teenus: 512 MiB"]
    Player["Peidetud Chromium: Siiruse PlayerApp"]
    Proxy["Poeruumi raadio API"]
    Cache["Helifailide kettavahemälu"]
  end
  Player -->|"POST /live: loo koht ja olek"| Live["Siiruse API ja playback_device_live"]
  Live --> Broadcast["Siiruse avaliku eetrioleku projektsioon"]
  Broadcast -->|"JSON"| Proxy
  Files["Ettevalmistatud AAC helifailid"] --> Audio["Siiruse lubatud helifailide API"]
  Audio -->|"HTTP helifailid"| Player
  Audio --> Cache
  Proxy -->|"Olekupäringud"| Listener["Kuulaja: 3 audio-elementi ja ruumiheli"]
  Cache -->|"HTTP helifailid ja byte ranges"| Listener
```

Kuulaja brauser ei saa taustamängija valmis segatud heliväljundit. Ta laadib samad helifailid ja koostab esituse ise: kaks audio-elementi lugude üleminekuks, kolmas teadete kattumiseks ning Web Audio graaf ruumikõla jaoks. Esituskoht arvutatakse serveri teatatud loo koha ja ajatempli järgi. Seega on olemas kaks eraldi esitusmootorit: programmi juhtiv PlayerApp ja seda jälgiv Kaubamaja kuulaja.

**Jah, heli liigub võrgu kaudu**, kuid praegune Kaubamaja lahendus ei ole üks pidev, valmis segatud raadiovoog nagu Icecast või üks HLS-programm. See on failide allalaadimine/esitamine koos pideva oleku sünkroonimisega. Iga kuulaja küsib heli sisselülitamise ajal olekut umbes kord sekundis, vastuse viivitus lisandub sellele. Heli väljalülitamisel on intervall 10 sekundit. Kui vaade pole aktiivne/nähtav, peatatakse küsitlus ja heli.

Poeruumi ja Siiruse serverid jagavad sama protsessi kuulajate vahel ühe sekundi pikkust olekuvahemälu. Poeruumi helivahemälu on vaikimisi kuni 256 MiB kettal, kuni kaks samaaegset täitmist; üks faili versioon laaditakse ühisesse vahemällu. See vähendab Siirusest korduvat allalaadimist. Brauserile vastatakse `private, no-store`, seega pärast allika eemaldamist võib sama lugu uuesti laadida Poeruumi vahemälust. Kettavahemälu 256 MiB piir ei tähenda 256 MiB JavaScripti mälureservatsiooni.

Selle osa lähtekood: [serverimängija](../tools/siirus-player/runner.mjs), [raadio serverikiht](../shared/mall-radio-server.mjs), [helivahemälu](../shared/mall-radio-cache.mjs), [kuulaja](../src/lib/directoryMallRadio.ts), [ruumiheli](../src/lib/mallRoomAudio.ts). Siiruse lähtekood asub kõrvalprojektis `siirus-poeruum-web-radio`.

**Mida tootmisest mõõtsin**

| Kontroll | Tulemus | Mida see näitab |
| --- | --- | --- |
| Avaliku `/api/mall/radio` kuue minuti vaatlus | 162 vastust: 87 `unavailable`, 47 `live`, 28 `buffering` | 54% valimitest teatas eeter end kättesaamatuks. See on valimite osakaal, mitte kogu päeva töökindluse mõõdik. |
| Sama API vastamisaeg | 78–567 ms; kõik vastused HTTP 200 | Veebipäringud ise toimisid ka siis, kui muusika oli kättesaamatu. |
| Järjestikuste tuvastatud mängijateadete vahed | 18,2–39,6 s; mängimise ajal koodis ette nähtud 1 s | Mängija elumärkide sagedus ei vasta kuulaja 15 s tähtajale. |
| Siiruse konkreetse `/api/player/:id/live` tee Renderi mõõdikud kell 21:45–21:58 | Minutilistes punktides 1–4 päringut, nähtud staatus 200; minuti p95 vastamisaeg 166–314 ms | Päringuid jõuab serverini harva; nähtud päringute serveripoolne töötlemine ei kesta kümneid sekundeid. |
| Supabase'i oleku salvestamise RPC logid kell 21:45–21:56 | 20 nähtud `exchange_playback_device_state` kutset, kõik 200; `origin_time` 38–63 ms, `x_envoy_upstream_service_time` 4–9 ms | Nähtud edukate olekusalvestuste andmebaasietapp ei seleta 20–40 s vahesid. Logiväljad ei mõõda kogu brauserist alanud päringuteed. |
| Mängija õigused ja olek | Seade aktiivne, esitusloend vastas poliitikale, lugu lubatud, helitugevus 1, veaväli tühi | Vaadeldud katkestusi ei seletanud tühi esitusloend, keelatud lugu ega kasutaja seatud nullhelitugevus. |
| Avalik helifail | HEAD 200; 64 KiB vahemiku GET 206, 556 ms; `audio/mp4`, faili suurus 5 858 913 baiti | Fail oli selle katse hetkel olemas ja loetav. Üks osaline päring ei tõesta kõigi failide pidevat kättesaadavust. |
| Poeruumi töötava instantsi mälu | Tipp 531 460 100 baiti ehk 506,8 MiB / 512 MiB, umbes 99%; kell 21:50 umbes 500,5 MiB | Veebiserveri ja Chromiumi ühine mäluruum on peaaegu täis. See on oluline uurimissuund, mitte tõend OOM-i kohta. |
| Sama instantsi CPU minutimõõdik | Nähtud maksimum umbes 0,206 CPU / 0,5 CPU piirang | Püsivat CPU ülempiiril töötamist selles koondmõõdikus ei näinud; lühikesi tippe see ei välista. |

Üks konkreetne katkestuste jada Eesti aja järgi:

| Aeg | Sündmus |
| --- | --- |
| 21:53:08.064 | Saabub `playing` teade, loo asukoht 8,60 sekundit. |
| 21:53:09.382 | Avalik API näitab `live`. |
| 21:53:22.823 alanud päring | Vastus on juba `unavailable`, eelmise teate 15 s tähtaeg on vastuse ajaks täitunud. |
| 21:53:33.734 | Järgmine `playing` teade saabub alles 25,67 s pärast eelmist. |
| 21:53:49.903 | Avalik API on uuesti `unavailable`. |
| 21:54:03.046 | Uus teade taastab `live` oleku; eelmisest teatest möödus 29,31 s. |

Avaliku päringu `at` on kohaliku päringu algusaeg, mitte serveri vastuse ajatempel. Aegumist hinnatakse serveri kella järgi; näiteks tabeli esimese `unavailable` vastuse `serverNow` oli 21:53:23.169. Lisaks esines loo lõpus mitme järjestikuse teate vältel `buffering`: kell 21:51:50 oli vana lugu lõpus, kell 21:52:26 ja 21:52:44 oli asukoht 0, uus kinnitatud `playing` teade saabus kell 21:53:08. Üksnes hõredate teadete põhjal ei saa sellest tuletada sekunditäpset füüsilise heli pausi pikkust.

**Kinnitatud probleemid koodis ja nende mõju**

1. **Olekuteadete aegumine lõikab läbi ka juba laaditud heli.** Siiruse `lib/poeruum-broadcast-state.ts:15` tagastab üle 15 s vanuse teate korral `unavailable`. Poeruumi `shared/mall-radio-server.mjs:23` rakendab sama piiri. Kuulaja `src/lib/directoryMallRadio.ts:341` seab oma aegumistaimeri, mille järel `silence()` peatab audio ja `releaseDownloads()` eemaldab kõik `src` väärtused. Vahemälu olemasolu ei aita, sest vananenud olek tühjendab ka lubatud failide nimekirja (`shared/mall-radio-server.mjs:53`); uued helipäringud võivad saada 403.

2. **Järelevalve jätab korduva katkestuse tähelepanuta.** `tools/siirus-player/runner.mjs:100` sekkub alles siis, kui edukast `/live` vastusest on möödas 120 s. Üks edukas vastus iga 30 s järel hoiab taustamängija järelevalve jaoks tervena, kuigi kuulaja on vahepeal 15 s vait. Ka edukas HTTP vastus ei tõesta, et audio esituskoht tegelikult liigub. Tahtlikult pausil mängija tuleb seejuures eristada rikkis mängijast; automaatne Play-käsu saatmine iga vaikuse peale oleks vale.

3. **Helinupp kajastab kasutaja soovi, mitte tegelikku esitust.** Kuulaja `notify()` edastab `requested` väärtuse, mis aegumisel jääb tõeseks (`directoryMallRadio.ts:48`). `src/DirectoryMall.tsx:225` kasutab seda helinupu olekuna. Nii saab nupp näidata heli sisselülitatuna, kuigi AudioContext on peatatud ja kõik heliallikad eemaldatud. Eraldi nähtava brauseri katses olid kõik 120 valimit `document.hidden === false` ja `enabled === true`; 75 puhul oli allikas kättesaamatu. Katse kinnitas oleku ja audio-elementide vastuolu ilma 3D-koormuseta.

4. **`buffering` olek säilitab ainult juba mängiva saba.** `directoryMallRadio.ts:207` väljub kohe, kui allikas on `buffering`. Kui eelnev aegumine on audio juba eemaldanud, pole midagi jätkata. Värskem `buffering` teade võib teha API ja nupu näiliselt kättesaadavaks, kuid kuulaja jääb ootama järgmist `live` teadet. Juba lõppenud muusikalugu ei asendata iseseisvalt järgmise muusikalooga; programmi jätkumine sõltub järgmisest eetrimängija teatest. Teadete jaoks on eraldi etteantud jätkamismehhanism.

5. **Veebi tervisekontroll ei mõõda raadio tervist.** `server.mjs:455` kontrollib veebiprotsessi ja ehitatud rakendust. Raadio oleku API tagastab `unavailable` korral samuti HTTP 200. Need on eraldi mõistetavad liideseotsused, kuid lisaks puudub vajalik eetrikatkestuse seire. `shared/mall-radio-usage.mjs` loendab liiklust ja päringuvigu, mitte vananenud oleku kestust ega kasutaja soovitud esituse ajal tekkinud vaikust. Siiruse olekuteate hook neelab tõrked; runner logib üldist ühenduse loomist/katkemist. Praeguste logide põhjal on brauseri aeglustumise algpõhjust raske eristada.

**Teised haprad kohad**

Taustamängija on terve Chromium koos PlayerAppi kasutajaliidese, esitusloogika, mõõdikute ja eellaadimisega, jagades Poeruumi veebiteenuse 512 MiB piirangut. Viimases Siiruse versioonis on selle mängija muusikale juba määratud `audioTransport: "native"`, et vältida tervete lugude PCM-iks lahtipakkimist. Seega ei saa soovitada seda kui veel tegemata lahendust ega väita, et praegune katkestus on kindlalt vana PCM-probleem. [Seadistus](../../siirus-poeruum-web-radio/lib/player-config-server.ts), [allikate ühendamine](../../siirus-poeruum-web-radio/features/playback/use-audio-sources.ts).

PlayerApp koostab olekuteate koos eetrikava ja nivoode ajalooga, lisaks töötab eraldi eellaadimise tsükkel. Hookis on üks pooleliolev vahetus, 10 s päringutähtaeg ning järgmine ajastus samas brauseris. Kui brauseri töö või selle sündmuste täitmine viibib, ei anna kiire Siiruse API sellest sõltumatut kellasignaali. Mõõdikud kitsendavad uurimiskoha taustamängijale ja päringu saatmise eelsele teele; need ei näita täpselt, kas aeglustub oleku koostamine, taimer, meedia, brauseri protsess või ühenduse algus. [Olekuteadete hook](../../siirus-poeruum-web-radio/features/playback/use-player-live-state.ts), [PlayerApp](../../siirus-poeruum-web-radio/components/player/player-app.tsx).

Taustamängija kohaliku heli taastamine lubab täiesti tühjal allikal enne `stalled` taastamist oodata kuni 180 s; tavalisema seisaku piir on 15 s. Kuulaja uue allika laadimise ooteaeg on 10 s ja järgmise muusikapala eellaadimine algab alles viimase 10 s sees. Need tähtajad ei moodusta ühist katkematuse garantiid. Kuulajas puudub ka eraldi `currentTime` edenemise järelevalve; `error` sündmuse korduskatse ei kata kõiki meedia seisakuid. Need on koodist leitud riskid, mitte kõik selle vaatluse kinnitatud algpõhjused.

Heli eluiga on seotud 3D-vaate nähtavuse ja pausiga: `DirectoryMall.tsx:108` nõuab nähtavat komponenti, nähtavat dokumenti, valmis/avatud vaadet ning visuaalse pausi puudumist. Seega võib ka avatud brauseriga heli peatuda, kui 3D-vaade keritakse ekraanilt ära või pannakse pausile. See on eraldi käitumine. Tootmises mõõdetud serveripoolsed aegumised toimusid sellest sõltumatult.

Taustamängija käivitub koos veebiteenusega ning selle sessiooni üleandmine on seotud deploy'ga. Sama teenuse taaskäivitus mõjutab nii veebi, ajutist failivahemälu kui ka eetrimängijat. Vaadeldud katkestuste ajal uut deploy'd ei toimunud; see ei olnud selle korduva tsükli seletus. Viimane vaadeldud Poeruumi käivitumine oli kell 21:03 ja mängija ühenduse teade kell 21:03:12.

**Mis on olemasolevas lahenduses kasutuskõlblik**

Ühine kettavahemälu, baitide vahemikupäringud, piiratud samaaegsed allalaadimised ja ühenduste katkestamisel koristamine on mõistlikult lahendatud. Samuti on eristatud kasutaja heli lubamine, lugude üleminekud ja ruumikõla. Failipõhine raadio ei ole iseenesest vale arhitektuur. Põhiline vastuolu on selles, et kogu kuuldav esitus sõltub väga värskest, mahukama brauserimängija saadetud olekust, kuid selle allika järelevalve lubab palju pikemat häiret.

**Paranduste soovitatav järjekord**

1. Lisada serverimängijale mõõdetavad etapid: oleku koostamise aeg, päringu algus/lõpp, kahe päringu vahe, audio esituskoha edenemine ja viimase eduka teate vanus. Koguda brauseri ja protsessi vead ilma sessiooniandmete või privaatsete URL-ideta. Siduda häire eetrioleku aegumisega, mitte üksnes HTTP tervisekontrolliga. Järelevalve peab tuvastama halvenemise enne kuulaja tähtaja täitumist, austades tahtlikku pausi, ajastust ja sessiooni üleandmist.

2. Profileerida tegelikku Linuxi/Chromiumi protsessi samas ressursipiiris. Eristada protsesside mälu, failivahemälu, sündmuste viivitusi ja meedia laadimist. Vajadusel vähendada serverimängijas kasutajaliidese/mõõdikute tööd või eraldada eetrimängija veebiserverist. Rohkem mälu võib anda tööruumi, kuid tasulise paketi suurendamine üksi ei paranda 15 s / 120 s vastuolu ega eksitavat nuppu.

3. Eristada ajutist oleku hilinemist, käsku Pause/Stop ning tegelikku ligipääsu tühistamist. Juba kontrollitud käimasoleva loo esitamine võiks taluda piiratud ajutist sidehäiret, säilitades puhvri ja lubatud programmi. Katkestuse ülempiir ja õiguste kehtivus peavad olema selgelt määratud; lõputu vana programmi mängimine või ligipääsukontrolli eemaldamine ei ole lahendus. Ainult arvu 15 suurendamine peidaks osa sümptomitest.

4. Anda kasutajale tegelikud olekud: „mängib”, „ühenduse taastamine”, „peatatud” ja „pole saadaval”. Näidata heli lubamise soovi nendest eraldi. Taastumine peab töötama ka ahelas `live → aegumine → buffering → live`, kui kõik varasemad audio-elemendid on tühjendatud.

5. Stabiliseerida üks programmi autoriteet. Olemasolevat faililahendust saab jätkata, kui avaliku esituse ajajoon ja lubatud jätk on töökindlad ning ei sõltu iga sekundi täisolekust. Kui eesmärk on kõigile täpselt sama valmis segatud raadiosignaal, on sobiv alternatiiv eraldi eetrimootor ja üks väljundvoog. See on suurem arhitektuurimuutus koos viivituse, taastumise ja kulude valikutega; praegune mõõtmine ei tõesta, et kogu süsteem tuleb selleks ümber kirjutada.

6. Kontrollida parandust pikema katsega tegelikus ressursipiiris: vähemalt tund või mitu esitusloendi ringi, lugude/teadete üleminekud, külm ja soe vahemälu, 20–40 s hilinevad olekuteated, ajutine võrgu puudumine, kasutaja paus ja teenuse taaskäivitus. Vastuvõtukriteerium peab olema tegelik audio edenemine ja selgitatud seisakud, mitte üksnes HTTP 200 või helinupu olek.

**Kontrollide ulatus ja tõendusmaterjal**

Käivitatud `node --test --test-reporter=spec scripts/test-mall-radio.mjs scripts/test-mall-radio-cache.mjs`: **13 testi läbisid, 0 ebaõnnestus**. Need kontrollivad muu hulgas ühiseid allalaadimisi, vahemikke, katkestamist ja vananenud oleku sulgemist. Need tulemused ei ole pikaajalise katkematu esituse tõend. Olemasolev brauseri üleminekute test käsitleb näiteks 1,4 s kadunud päringut ja 1,3 s puhverdamist, mitte tootmises nähtud 20–40 s olekuvahesid; seda brauserikomplekti selle analüüsi käigus uuesti ei käivitatud.

Eraldi diagnostikabrauser kasutas muutmata kuulajaklassi ja päris avalikku API-t ilma 3D-ta. Selle päringud vahendati Playwrightiga, mis võib helivastuse enne brauserile tagastamist puhverdada. Seetõttu sobib katse oleku, aegumise, nupu ja audio-elementide puhastamise kontrolliks, mitte loomuliku võrguvoo jõudlustestiks. Muusikapala edenemist see kahe minuti valim ei kinnitanud; seda ei esitata eduka kuulamise testina. Kasutaja füüsilist heliväljundit ei salvestatud.

Serveri protsesside ja `memory.events` lugemine SSH kaudu jäi ühenduse autentimispiirangu tõttu kättesaamatuks. Seetõttu puudub otsene OOM-tõend ja protsessipõhine mäluprofiil. Olemasolevad API-, andmebaasi- ja Renderi lugemised olid piisavad katkestusmehhanismi ning ajapiiride vastuolu kinnitamiseks.

Kohalikud diagnostikafailid on kaustas [output/radio-audit-20261221](../output/radio-audit-20261221/), mis on versioonihaldusest välja jäetud:

- [Koondmõõtmised](../output/radio-audit-20261221/measurement-summary.json), [avaliku oleku valimid](../output/radio-audit-20261221/public-state.jsonl) ja [mängija andmebaasioleku valimid](../output/radio-audit-20261221/player-state.jsonl).
- [Siiruse `/live` HTTP mõõdikud](../output/radio-audit-20261221/siirus-live-metrics.json), [RPC logide valik](../output/radio-audit-20261221/siirus-rpc-logs.json) ja [Poeruumi ressursimõõdikud](../output/radio-audit-20261221/server-metrics.json).
- [Brauserikatse](../output/radio-audit-20261221/browser-live.json), [katse skript](../output/radio-audit-20261221/browser-probe.mjs), [helifaili päring](../output/radio-audit-20261221/audio-transfer.json) ja [13 testi väljund](../output/radio-audit-20261221/unit-tests.txt).
