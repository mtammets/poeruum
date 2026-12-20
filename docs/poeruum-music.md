# Poeruumi muusikahaldus ja veebiraadio

Siirus koostab Poeruumi programmi ja väljastab valmis heli. Poeruumi server
vahendab seda brauserisse. Appzone'i server, Raspberry, eraldi helikaart ega
seadme esitusoleku teated pole veebiraadio käitamiseks vajalikud.

## Vastutus

| Osa | Asukoht |
| --- | --- |
| Lood, õigused, playlist ja teadete ajastused | Siirus |
| Ühine esitusajakava ja selle kell | Siiruse `PoeruumProgramme` |
| Serveritevaheline kuulamine ja heli vahemälu | Poeruumi `shared/mall-radio-server.mjs` |
| Helinupp, brauseri kanalid ja ruumikõla | Poeruumi `src/lib/directoryMallRadio.ts` |
| Poeruumi lugude kohalik haldus | Poeruumi `tools/music-admin/` |

Siirus kasutab olemasolevat programmiprofiili, mille küljes on Poeruumi
playlist, lugude piirangud ja teadete määrangud. See on õiguste seadistus;
profiili kunagine füüsiline mängija ei juhi veebiraadio esituskohta.
Olemasolevaid kataloogikirjeid, helifaile ja teiste mängijate seadeid pole
ümber tõstetud ega laiendatud. Veebiraadio ei kirjuta mängija telemeetriat.

## Kohalik käivitamine

`npm run dev:kaubamaja` käivitab Poeruumi lehe ja muusikahalduse koos.
Haldus avaneb aadressil `http://kaubamaja.localhost:5177/muusika`.
Eraldi pordi 4179 teenust ei kasutata.

Vana halduse, Pi raadio ja kuvaprojekti failid on Appzone'ist tervikuna
teisaldatud Poeruumi kohalikku arhiivi `../../Poeruum-arhiiv/2026-12-20/raspberry-pi/poeruum-raspberry-pi/`.
Kasutusel on ainult `tools/music-admin/` ja `.private/music-admin/`;
arhiivi koopiaid ei käivitata. Kõik asukohad on kirjas
[projekti failide juhendis](poeruum-project-files.md).

Muusikahalduse konfiguratsioon ja järjekord on `.private/music-admin/` all.
`config.json` määrab olemasoleva playlisti, asukoha, haldaja, piiratud
programmiprofiilid ning Siiruse mandaate sisaldava kohaliku faili.
Privaatne kaust on Gitist eiratud ja Vite'i failiserveris keelatud.
Haldusliides nõuab kohalikku ühendust, lubatud hosti, sama päritolu seanssi
ja muudatustele eraldi kinnitustokenit. Seda liidest ei lisata
tootmisserverisse ega avalikku ehituspaketti.

Poeruumi serveri `MALL_RADIO_SOURCE_URL` ja `MALL_RADIO_SOURCE_KEY` ühendavad
Siiruse lugemisliidesega. Kohaliku Siiruse arenduse puhul on allikas
`http://127.0.0.1:5181/api/broadcast/poeruum`; avalikus keskkonnas kasutatakse
Siiruse HTTPS- või kinnitatud sisevõrguühendust. Võtmed on serveripoolsed.
Varasem `MALL_RADIO_LOCAL_PREVIEW_URL` ja Poeruumi eraldi varuesituskell
on eemaldatud: kohalik ning avalik veeb kasutavad üht Siiruse programmi.

## Haldamine ja tõrked

Loo lisamine ootab Siiruse helitöötluse lõppu. Eemaldamine muudab playlisti
ning selle täpset lubatud lugude hulka; algfaili ega kataloogikirjet ei kustutata.
Pooleliolevad üleslaadimised ja tagasipanemise loend säilivad Poeruumi
privaatses kaustas üle kohaliku serveri taaskäivituse.

Playlisti või programmi seadete muutus loob Siiruses uue ajakava. Sama
programmi kuulajad kuulevad ühist esituskohta; tavaline serveri taaskäivitus
taastab selle ajakava järgi. Puuduvad õigused, tühi playlist või Siiruse
kättesaamatus ei käivita võõrast asendusmuusikat.

Avaldamisel peab Siiruse iseseisev programm jõudma tootmisse enne Poeruumi
ühenduse muudatusi. Andmebaasimigratsiooni ei ole vaja; olemasolev
lugemisvõti ning programmiprofiili õigused säilivad.

## Kontrollid

- `npm run test:music-admin`: failide lisamine, eemaldamine, taastamine,
  pooleli jäänud tööde jätkamine, ligipääs ja katkenud helivoog.
- `npm run check:music-admin`: haldus arvutis ja telefonivaates testandmetega.
- `npm run test:mall-radio`: serveri helivahendus, vahemälu ja haldus.
- `node scripts/check-mall-local-radio.mjs --soak`: päris Siiruse heli,
  loo vahetus, vaigistus, jätkamine ja teenuse püsimine pärast kuulaja lahkumist.
- `MALL_RADIO_BROWSER=webkit node scripts/check-mall-local-radio.mjs`:
  puudutusest käivituv heli telefoni WebKiti profiilis.

Brauserikatsed blokeerivad analüütika ja kohaloleku kirjutamise. Päris
playlisti ei muudeta kontrollide käigus.
