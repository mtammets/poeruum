# Poeruumi muusikahaldus ja veebiraadio

Muusikahaldus asub Poeruumi adminis: **Kaubamaja → Muusika**,
`/admin/kaubamaja?view=music`. `/muusika` suunab samasse vaatesse.
Administraator saab oma helifaile Siiruse kaubamaja playlisti lisada, eemaldada
ja taastada. „Ava Siirus” viib õige asukoha Stuudiosse, kus juhitakse esitust,
järjekorda, üleminekuid ja teateid. Poeruumi lehel neid seadeid ei muudeta;
varasem `PUT /api/admin/music/playlist` tagastab 405.

Rea kuulamisnupp kontrollib üht helifaili ainult administraatori brauseris.
Faili lõpp lõpetab eelkuulamise; järgmise loo valimise ega korduse loogikat siin
pole. Paus säilitab selle faili koha. Valmis üleslaadimisi ei näidata loendi all
uuesti; „Lisamisel” sisaldab pooleliolevaid ja ebaõnnestunud töid.

## Vastutus

| Osa | Asukoht |
| --- | --- |
| Muusikahaldus | `src/AdminMallMusic.tsx` |
| Administraatori kontroll ja halduse API | `tools/music-admin/production.mjs` |
| Playlisti muutmine ja helitöötluse jälgimine | `tools/music-admin/manager.mjs` |
| Tööde järjekord, taastamisloend ja muudatuste taastamine | Poeruumi `mall_music_admin_state` tabel |
| Algfailid, töötlus, valmis heli, playlist, õigused, teated | Siirus |
| Esitus, järjekord ja juhtimine | Siiruse olemasolev Mängija (`PlayerApp`) |
| Siiruse mängija brauseri käitamine | `tools/siirus-player/runner.mjs`, olemasolev Poeruumi server |
| Heli vahendamine ja vahemälu | `shared/mall-radio-server.mjs` |
| Brauseri esitus ja ruumikõla | `src/lib/directoryMallRadio.ts` |

## Serveri seadistus

Rakenda migratsioon `202612200001_mall_music_admin.sql` Poeruumi andmebaasis.
Renderi Poeruumi teenuse serverikeskkond vajab järgmisi muutujaid:

- `MUSIC_ADMIN_CONFIG`: JSON objekt võtmetega `project` (Siiruse Supabase'i
  projekt), `playlistId`, `venueId`, `actorId`, `deviceIds`, `creator`, `license`.
  Need peavad vastama olemasolevale Poeruumi playlistile ja selle õigustele.
  Litsents säilitab omaniku kinnitatud kasutusõigused. Kohaliku faili teed ei kasutata.
- `MUSIC_CATALOG_SERVICE_KEY`: Siiruse serveripoolne kataloogi ligipääsuvõti.
- `MUSIC_ADMIN_STATE_KEY`: Poeruumi Supabase'i serverivõti järjekorra hoidmiseks.
- Olemasolevad `VITE_SUPABASE_URL` ja `VITE_SUPABASE_PUBLISHABLE_KEY`:
  Poeruumi sisselogimise kontrollimiseks.

Salajased võtmed peavad jääma serverikeskkonda. Need ei kuulu `VITE_`
muutujatesse, lähtekoodi, logidesse ega brauserisse. API `/api/admin/music/*`
kontrollib iga päringu Bearer-seanssi Poeruumi Auth-teenuses ja nõuab
`app_metadata.role = admin`. Kontroll hõlmab ka staatust ja eelkuulamist.
Andmebaasi järjekorda ega selle RPC-sid ei saa `anon` või `authenticated`
rolliga otse lugeda või muuta. Teise päritoluga päringud on keelatud.

Üks server omab korraga järjekorra kirjutamisõigust. Õigus aegub 90 sekundiga,
server uuendab seda iga 20 sekundi järel ning katkestab töö, kui uuendamine
ebaõnnestub. Salvestused kontrollivad omanikku ja versiooni. Kattuv juurutus
ei käivita kahte kirjutajat. Taaskäivitamisel jätkatakse andmebaasis säilinud töid.

Vastuvõetud fail salvestatakse enne järjekorda kinnitamist Siiruse privaatsesse
`siirus-catalog/admin-uploads/<playlist>/<job>` asukohta. Edasi kasutatakse
olemasolevat Siiruse kataloogi ja helitöötlust. Valmis või tühistatud töö
ajutine koopia eemaldatakse. Pärast edukat vastuvõttu ei pea brauser ega
kasutaja arvuti avatuks jääma. Failide vastuvõtu piir on 64 MiB faili kohta.

Vana kohaliku halduse `.private/music-admin/state.json` lõpetatud tööde ja
eemaldatud lugude loendi võib esmasel üleviimisel serveritabelisse kopeerida.
Pooleliolevate tööde korral tuleb enne ka algfailid privaatsesse salvestusse
üle viia. Tootmisserver ei loe kohalikke faile. Vana kohaliku halduse HTTP-liidest
Vite enam ei käivita; `local-store.mjs` jääb eraldatud testide jaoks.

## Raadio ja muudatuste rakendumine

`MALL_RADIO_SOURCE_URL` ja `MALL_RADIO_SOURCE_KEY` ühendavad Poeruumi
Siiruse lugemisliidesega. Avalik keskkond kasutab Siiruse HTTPS- või kinnitatud
sisevõrguühendust. Siiruse `POERUUM_BROADCAST_PROFILE_ID` peab kuuluma
muusikahalduse `deviceIds` hulka ja selle muusikapoliitika peab viitama samale
`playlistId`-le. Haldus kontrollib playlisti omanikku, asukohta, pakkujat ja
profiilide õigusi iga muudatuse eel.

Loo lisamine ootab Siiruse helitöötluse lõppu. Eemaldamine muudab playlisti
ja lubatud lugude hulka; algset kataloogikirjet ega valmis heli ei kustutata.
Avalik raadio järgib Siiruse mängija kinnitatud `playback_device_live` olekut.
Stuudio paus, jätkamine, loovahetus ja helitugevus jõuavad kuulajani sama mängija
kaudu. Üleslaadimine ei käivita uut serverikella ega muuda esitusseadeid.
Kaubamaja külastaja helinupp mõjutab ainult tema enda kuulamist.

Siiruse Mängija peab töötama ja edastama värsket olekut. Üle 15 sekundi aegunud
olek, puuduvad õigused või tühi lubatud playlist ei käivita asendusmuusikat.
Poeruumi ühendus ei arvuta playlisti salvestusajast iseseisvat esitusjärjekorda.

## Mängija olemasolevas pilveserveris

Poeruumi senine `server.mjs` käivitab Siiruse päris `/player/:id` veebirakenduse
taustal. Uut Renderi teenust, paketti ega püsiketast pole. Käivitaja ei vali
lugusid ega saada esitusjuhtkäske: kõik need teeb Siiruse olemasolev Mängija.
Linuxi brauser ja vajalikud teegid tulevad versiooniga lukustatud Chromiumi
paketist; käivitamisel pole vaja süsteemipakette paigaldada.

- `SIIRUS_PLAYER_ID`: olemasoleva „Poeruumi kaubamaja” mängija UUID.
- `SIIRUS_PLAYER_URL`: `https://siirus.ee`.
- `SIIRUS_PLAYER_PROVISIONING_KEY`: selle mängija privaatne registreerimisvõti.
- Siiruse serveri `SIIRUS_HOSTED_PLAYER_ID`: sama UUID, et taastada viimase
  esituse paus ja helitugevus enne mängija esimest olekuteadet.

Võtme või ID puudumisel käivitaja ei tööta. Tavaline arendusserver ei käivita
pilvemängijast teist koopiat. Kohalik eelvaade kuulab avalikku raadiot.
Brauseri taaskäivitus kasutab säilinud sessiooni; uus server registreerib end
olemasoleva ühekordse pileti kaudu. See asendab vana sessiooni atomaarse
Siiruse toiminguga. Vana protsess sulgeb seejärel oma mängija ega võta juhtimist
tagasi. Viimase esituse taastamine algab loo piirilt; paus ei muutu Play-käsuks.
Pausil mängija jätkab olekuteateid. Puuduvad olekuteated või brauseri krahh
käivitavad brauseri uuesti kasvava viivitusega; serveri sulgemine sulgeb ka mängija.

Renderi HTTP-tervisekontroll kasutab `/healthz`, mis kontrollib veebiprotsessi
ja koostatud rakenduse olemasolu enne domeenipõhist suunamist. Avaleht `/`
ei sobi selleks: Render võib kontrolli Host-päiseks valida ka `kruk-kruk.ee`,
mille avaleht vajab värsket poeandmete päringut. Selle päringu aegumine ei tohi
katkestada ka teisi poode ega Siiruse mängijat. GET ja HEAD vastavad `200`,
vastust ei salvestata vahemällu. Poe andmebaasi tõrke mõju kontrollib
`npm run test:company-homepage-server` kõigi kasutatavate domeenitüüpidega.
Olemasolevas Renderi teenuses muudetakse tervisekontrolli aadress alles siis,
kui `/healthz` sisaldav kood on avaldatud; `render.yaml` säilitab sama seadistuse.

`PLAYWRIGHT_BASE_URL=http://127.0.0.1:5181 node scripts/check-siirus-player.mjs`
kontrollib sama käivitajat kohaliku Siiruse päris PlayerAppiga ja eraldatud
testandmetega: ühendamine, järgmine lugu, loomulik loovahetus, helitugevus,
paus, taastumine ja juhtimise üleandmine uuele serverile.

## Kohalik eelvaade

Kui Vite'i eelvaates puudub `MALL_RADIO_SOURCE_URL` ja raadio pole väärtusega
`MALL_RADIO_ENABLED=false` välja lülitatud, vahendab arendusserver avalikku
`https://kaubamaja.poeruum.ee/api/mall/radio` olekut ja heli. See kuulab sama raadiot
kui külastajad ning ei vaja Siiruse serverivõtmeid. Vahendatakse ainult GET- ja
HEAD-päringuid; kohalikud küpsised ja Authorization-päised eemaldatakse.
Selgesõnaliselt seadistatud raadioallikas jääb eelisjärjekorda. Tootmisserveri
allika- ja ligipääsukontrollid jäävad eraldi.

Käivitusskriptid määravad `--config vite.config.ts`, et varasemast koostamisest
jäänud ignoreeritud `vite.config.js` ei jätaks eelvaate API-sid käivitamata.
Muusikahalduse server vajab endiselt eespool kirjeldatud administraatori seadistust;
avaliku raadio eelvaade neid õigusi ei anna.

## Kontrollid

- `npm run test:music-admin`: üleslaadimine, taastamine, Siiruse esitusseadete säilitamine,
  seansid, õigused, serveri taaskäivitus, kirjutamisõigus ja katkenud helivoog.
- `npm run test:music-admin-db`: päris PostgreSQL eraldatud ajutises andmebaasis;
  ligipääs, kattuvad protsessid, aegumine, versioonid ja oleku säilimine.
- `npm run check:music-admin`: avaliku adminikomponendi brauserikatse
  testandmetega arvuti- ja telefonivaates; eeldab Vite'i porti 5177.
- `npm run test:mall-radio`: lisaks heli vahendamine ja vahemälu.

Päris playlisti sisu kontrollide käigus ei muudeta. Juurutuse järel kontrollitakse
admini vaadet, loendi laadimist, eelkuulamist ja avaliku raadio ühendust.

Üleviimise abiskript on `scripts/configure-music-admin.mjs`: `status` kontrollib migratsiooni,
`database` rakendab ainult selle migratsiooni ja kopeerib kohaliku oleku, `configure`
salvestab kolm serverimuutujat olemasolevasse Renderi teenusesse. Käivita vajalike
privaatsete keskkonnamuutujatega. Skript ei väljasta võtmete väärtusi ega käivita
juurutust; järgmine kontrollid läbinud `main` avaldamine aktiveerib seadistuse.
