# Poeruumi muusikahaldus ja veebiraadio

Muusikahaldus asub Poeruumi adminis: **Kaubamaja → Muusika**,
`/admin/kaubamaja?view=music`. `/muusika` suunab samasse vaatesse.
Administraator saab lugusid lisada, eelkuulata, eemaldada, taastada ning
järjestada. Juhuslik järjekord ja kordamine salvestatakse Siiruse playlisti.
Järjestamise nupud on lubatud, kui juhuslik järjekord on välja lülitatud.

## Vastutus

| Osa | Asukoht |
| --- | --- |
| Muusikahaldus | `src/AdminMallMusic.tsx` |
| Administraatori kontroll ja halduse API | `tools/music-admin/production.mjs` |
| Playlisti muutmine ja helitöötluse jälgimine | `tools/music-admin/manager.mjs` |
| Tööde järjekord, taastamisloend ja muudatuste taastamine | Poeruumi `mall_music_admin_state` tabel |
| Algfailid, töötlus, valmis heli, playlist, õigused, teated | Siirus |
| Ühine esitusajakava ja selle kell | Siiruse `PoeruumProgramme` |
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
Playlisti, järjekorra või esituse seadete muutus loob Siiruses uue ajakava;
see võib muuta ka parajasti mängivat lugu. Kõik kuulajad saavad sama ajakava.
Tavaline serveri taaskäivitus taastab esituse ühise kella järgi.
Puuduvad õigused, tühi playlist või Siiruse kättesaamatus ei käivita
asendusmuusikat. Appzone'i, Raspberryt ega kasutaja arvutit ei ole vaja.

## Kontrollid

- `npm run test:music-admin`: üleslaadimine, taastamine, järjekord, esitusseaded,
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
