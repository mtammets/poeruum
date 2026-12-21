# Kaubamaja taustamuusika

Kaubamaja mängib kahte Poeruumi olemasolevat salvestist järjest ja lõputu kordusega:
„Our Warmest Time of Year” ning „Wintertime Serenade”. Iga külastaja alustab oma
esitusjärge helinupust. Siiruse teenust, eetrikella ega serveris töötavat brauserit ei kasutata.

## Failid ja esitus

- `src/data/mallMusic.json`: esitusjärjekord, pealkirjad, kestused ja failide kontrollsummad.
- `public/audio/kaubamaja/`: kaks ettevalmistatud AAC/M4A faili, kopeeritud muutmata kujul
  omaniku senisest esitusloendist 21.12.2026. Failinimed sisaldavad sisu versiooni.
- `src/lib/directoryMallMusic.ts`: üks püsiv audio-element, järgmine lugu, kordus,
  puhver, pausilt jätkamine ja piiratud korduskatsed.
- `src/lib/mallRoomAudio.ts`: olemasolev Kaubamaja ruumikõla; kaameravahetus ei taaskäivita lugu.
- `shared/static-media.mjs`: staatiliste helifailide ja olemasolevate fassaadifilmide
  baitvahemikud, HEAD ja pikaajaline HTTP-vahemälu.

Enne helinupu vajutamist helifaile ei laadita. Kuulamise alustamisel mängib esimene
lugu tavalise meediaallikana; mõlemad väikesed tihendatud failid salvestatakse selle
vaate elueaks brauseri mällu. Järgmised ringid saavad kasutada Blob-allikaid ka ilma
võrguta. PCM-iks tervete lugude dekodeerimist, olekupäringuid ega serveri tempofaile pole.
Vaate sulgemine vabastab allikad, Blob-URL-id, pooleliolevad päringud ja AudioContexti.

Heli väljalülitamine, vaate paus või peitmine peatab esituse, säilitades loo koha.
Tagasi tulles saab jätkata samast kohast. Laadimise ja vea ajal näitab juhtnupp
vastavat olekut. Esituskohtade seiskumist kontrollib kohalik taimer; tõrke korral
proovitakse uuesti ja seejärel järgmist lugu. Korduvad vead kuvatakse kasutajale;
ühenduse taastumise või uue klõpsu järel saab uuesti alustada.

## Administraatori vaade

`/admin/kaubamaja?view=music` näitab tegelikku esitusjärjekorda ja lubab lugusid
ühekaupa eelkuulata. `/muusika` suunab samasse vaatesse. Vana Siiruse üleslaadija,
Stuudio link ja live-heli kulude vaade on eemaldatud. Uusi üleslaadimisi selle
fikseeritud esitusloendi haldus ei paku.

## Eemaldatud ühendus

Poeruumist on eemaldatud `/api/mall/radio` ja `/api/admin/music` vahendus,
`tools/siirus-player`, `tools/music-admin`, raadio serverivahemälu ja telemeetria,
Siiruse programmimikser ning tootmise Chromiumi sõltuvused. `MALL_RADIO_*`,
`MUSIC_ADMIN_*`, `MUSIC_CATALOG_SERVICE_KEY` ja `SIIRUS_PLAYER_*` keskkonnamuutujad
pole enam vajalikud. Siiruse Poeruumi virtuaalne mängija tuleb kasutuselt kõrvaldada;
Siiruse teiste mängijate ja originaalsalvestiste andmeid see muudatus ei kustuta.

Migratsioon `202612210002_retire_siirus_radio.sql` tühistab vana kasutusstatistika
sissekandevõtmed, lülitab välja kuluhoiatused ning sulgeb aegunud avalikud juht-RPC-d.
Rakendatud migratsioonid, ajalooline liiklus ja varasema üleslaadija kirjed säilivad
andmete ja migratsiooniajaloo hoidmiseks. Need ei käivita muusikat ega taustatööd.

## Kontrollid

`npm run test:mall-music` kontrollib päris helifailide terviklikkust, HEAD-i,
baitvahemikke ja vahemälu. `npm run check:mall-music` kontrollib Chromiumis ja
WebKitis käivitamist, pausi, jätkamist, nelja loovahetust, kordust ning puhverdatud
esitust blokeeritud helipäringutega. `npm run test:mall-music-db` kontrollib vana
ühenduse sulgemise migratsiooni eraldatud PostgreSQL-i andmebaasis.
Kaubamaja vaate kontroll on `node scripts/check-mall-loading-ui.mjs`.
