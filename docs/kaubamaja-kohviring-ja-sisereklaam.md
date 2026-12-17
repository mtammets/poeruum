# Kohviring ja Poeruumi sisepanoraam

Muudatus puudutab infoleti töötaja kohviringi ning sisepanoraami Poeruumi reklaami. Totemite reklaam taastati kasutaja paranduse järel täpselt tööeelsesse seisu. Fassaadi jõulufilm, lifti LED-i kujundus, lae programm, muusika ja kaamera lavastus ei kuulu sellesse muudatusse. Selle etapi lõpus kasutati kasutaja soovil sisepanoraami selgemini nähtavat punktmustrit (8 punkti stseeniühiku kohta, 46 rida). Järgmise parandusega taastati kasutaja eelistatud peenem muster ning tehti poeanimatsiooni taustad tumedaks; praegune seis on kirjeldatud [V7 uuenduses](kaubamaja-sisepanoraam.md). Fassaadi, lifti ega lae LED-punktmustrit ei muudetud.

## Kohviring

Infoleti töötaja avab olemasoleva teenindusvärava, kõnnib lifti juurde, kasutab külalistega sama kabiini, võtab kohvikust tassi ning tuleb liftiga leti taha tagasi. Ta töötab klaviatuuril ja võtab vahepeal lonksu. Tühi tass jääb leti esiküljele, kuni kohviku teenindaja tuleb allasõitva eskalaatoriga sellele järele ning viib selle üles sõitva eskalaatoriga kohvikusse tagasi.

Ühel tassil on kogu aeg üks omanik või üks asukoht. Üleandmisel liigub sama tass käest kätte. Värav ja tass on väikesed dünaamilised objektid; leti kuju ja avalike läbikäikude piirid säilivad. Esimene kohvipaus algab pärast 90 sekundit aktiivset simulatsiooni. Joomise osa kestab 80 sekundit; järgmine paus algab 210–300 sekundit pärast eelmise ringi lõppu. Infoleti klientide teenindamise ajal uut retke ei alustata.

Töötajad jäävad kõrvaltegelasteks. Neid ei lisata külastajate hulka ega kaamera subjektide registrisse ning nende tegevus ei tekita külastus- ega lavastussündmusi. Avaliku külastaja navigeerimine ei saa siseneda leti taha.

Kabiinis säilib uste ja sõidu vastastikune lukustus. Kohale jõudnud töötaja saab kasutada vaba lifti, kui varasema kutse esitanud külastaja on ootealast endiselt üle nelja ühiku kaugusel. Ootealal kõrvuti olevate inimeste järjekorda ei vahetata. Kui tee kohvikusse jääb kauaks kinni, lükkab töötaja kohvipausi edasi ja kõnnib liftiga tagasi tööle.

Kontrollis ilmnes ka varasem nelja vastassuunas kohvikusse liikuva külastaja ummik. See kordus ka väljalülitatud kohviringiga. Külastajate olemasolevat kohvikuloogikat selle töö käigus ümber ei tehtud; uuel kohviringil on selliseks olukorraks tagasipöördumine. Tavaliiklust kontrolliti kahe samaaegse liftikülastajaga ja teenindaja eskalaatoriringiga, lisaks olemasolevate liftikatsetega.

## Brändi alus

Visuaalselt vaadati üle kohalik Poeruumi avaleht ning võrreldi `src/Brand.tsx`, `src/poeruumBrand.css`, `src/platform.css`, `public/kaubamaja3d/branding/poeruum.svg` ja tumedal taustal ametlikku sõnamärki failis `public/images/social/poeruum-facebook-cover-overlay.svg`.

Sisepanoraam kasutab täpset kotimärgi geomeetriat, rohelist `#265f43`, kollast `#e5f25a`, tumedat `#17231c` ja heledat `#f4f2e9`. Kirjatüüp on veebilehe tegelik Manrope. Sõnamärgil säilivad 800/600 raskused ning −0.055em tähevahe.

Logo joonistub ühe korra välja ja liigub sõnumi kõrvale, kus jääb püsima. Reklaamil on selged eraldatud sõnumid „RUUM / ON SINU”, „AVA OMA” ja „POERUUM.EE”. Heledad reklaamipõhjad, tumedad sõnumid ning dekoratiivsed kaared eemaldati ainult sisepanoraami reklaamist. Poodide joonistumise, ruumiliste piltide ja öise linna osad säilivad. Kutse „SINU POOD / VÕIKS OLLA SIIN” on tumedal pinnal heleda kirjaga ja eraldi ridade vahega.

Versioonitud `poeruum-interior-v6` kasutab staatilisi pildiatlaseid ja shaderi animatsiooni. Taasesitus ei lisa videodekoodrit ega laadi iga kaadri järel uut tekstuuri. Kõik 72 klaasipaneeli, raamid, 42-sekundiline ring, selle lõpu hajumine ja 30-sekundiline puhas sisevaade säilivad.

## Kontrollid ja tõendid

- `scripts/test-staff-coffee.mjs`: täielik tassiring, pidev liikumine, kliendi ootamine, kataloogi uuendamine sõidu ajal, ühine liiklus ning blokeeritud retkelt tagasitulek.
- `scripts/check-staff-coffee.mjs`: värava, lifti, üleandmise, joomise, korjamise ja eskalaatorite visuaalne kontroll tegelikus kaubamajas.
- `scripts/test-mall-lift.mjs`, `scripts/test-interior-show.mjs`, `scripts/test-mall-led-rest.mjs`: lifti senine käitumine, paneelide ja teksti piirid, ajastus ja pausid.
- `scripts/check-interior-show.mjs`: Chromiumi arvutivaade ning WebKiti telefoni- ja tahvlivaated. Arvuti mõõtmine 30 FPS, telefoni ja tahvli kontrollis 28–30 FPS; need on brauseri seadmeprofiilid, mitte füüsilise telefoni mõõtmised.
- Rakenduse ehitus ja muudetud kontrollskriptide ESLint läbisid kontrolli.

Kohalikud visuaalid ja kontrolliraportid: `output/staff-coffee-brand-20261216/`. Totemite taastamise võrdlus on failis `totem-rollback.json`. Pi eraldi varukoopia, muutunud failide räside loend ja seadmel tehtud kontrollid asuvad Pi projekti samanimelises väljundkaustas.

Atlaste korduv loomine: `node scripts/render-interior-show.mjs --branding-only`. Kogu arhitektuurse pildistiku uuendamine: sama käsk ilma liputa. Brändivarade generaator kasutab originaalse Manrope-faili koopiat koos OFL-litsentsiga.

Pi kontroll läbis kogu kohviringi ja taastas tavalise automaatvaate. Täisringi mõõtmine enne lõplikku punktmustri vahetust: 29.99 FPS, p95 35.7 ms, suurim kaadrivahe 53.1 ms. Selge sisevaate paus kestis 29.976 sekundit. Raadio jäi mängima ja kõik teenused jäid tööle. Lõpliku punktmustri tavavaate jõudlus on eraldi `pi-auto-verification.json` raportis.
