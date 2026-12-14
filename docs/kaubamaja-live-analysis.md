# Kaubamaja veebivaate pidev live — analüüs, 14.12.2026

**Teostatud samas arendusharus.** Puhas live-vaade kasutab nüüd avalike poodide
koondaktiivsust ja jagatud serverivahemälu. [Praegune teostus ja kontrollid](kaubamaja-web-development.md).
Allpool on lahenduse valiku aluseks olnud analüüs.

Pidevalt liikuv 3D-kaubamaja on veebis teostatav. Joonistamine ja tegelaste
liikumine toimuvad külastaja brauseris. Server peab jagama avalikke poode,
tootepilte ja väikest värsket tegevusinfot, mitte renderdama igale vaatajale videot.

## Analüüsi ajal kontrollitud lähteolukord

- Pi Node-server küsib `mall_display_scene` tulemust iga kolme sekundi järel ning
  hoiab viimast vastust mälus. Pi brauser loeb kohalikku `/api/scene` vastust.
- Olemasolev Poeruumi kohalolekuklient saadab nähtavalt lehelt signaali iga
  20 sekundi järel ning tegevuse/asukoha muutumisel. Kohalolekul on 75-sekundiline
  aegumine; lahkumisel on kaheksa sekundi pikkune üleminekuaeg.
- Pi vastus ühendab kataloogi, tootepildid, hiljutised sündmused ja anonüümsed
  külastused. Sellele pääseb ligi piiratud seadmelubadega. Avalikud veebibrauserid
  ei tohi saada Pi juurdepääsuvõtit ega kogu seadme jaoks koostatud andmestikku.
- 14.12 kohaliku töötava voo üks mõõdetud vastus oli **13 297 baiti**;
  sama JSON gzip-pakkimisel **3249 baiti**. Mõõtmisel oli 14 poe kirjet ja null
  aktiivset külastajat. See ei ole suure külastajate arvuga koormustest.
- Uus veebiarendus kasutab praegu ainult avalikku kataloogi. Tegelased on
  illustratiivsed ning ei tekita Poeruumi analüütikas külastusi. Pi ja Siiruse
  seadmeühendusi brauserile ei edastata.

## Mida annaks praeguse päringu kopeerimine igale veebivaatajale?

| Samaaegselt nähtavad vaated | Iga 3 s eraldi päring | Iga 10 s vahemälust lugemine |
| --- | ---: | ---: |
| 10 | 3,3 päringut/s | 1 päring/s |
| 100 | 33,3 päringut/s | 10 päringut/s |
| 1000 | 333,3 päringut/s | 100 päringut/s |

Need on sagedusest arvutatud päringumahud, mitte serveri mõõdetud läbilaskevõime.
Ilma vahemäluta tähendab esimene veerg ka sama palju keerukamaid andmebaasipäringuid.
Ühine hetkeseisu koostaja võiks teha ühe lugemise iga 5–10 sekundi järel ja
jagada tulemust kõigile. Kliendipäringute hulk jääb alles, kuid need teenindatakse
vahemälust/CDN-ist. Mitme serveri puhul peab ka hetkeseisu uuendamine olema
koordineeritud või ühise vahemälu taga.

Täieliku 13 297-baidise vastuse saatmine 1000 vaatajale iga kolme sekundi järel
oleks umbes **16 GB tunnis pakkimata JSON-i**; sama mõõdetud vastuse gzip-versioon
umbes 3,9 GB tunnis. See ei sisalda pilte, TLS-i ega HTTP päiseid. Suurema
külastajahulga korral kasvab praegune vastus veelgi. Kataloogi pole põhjust
iga tegevusuuendusega uuesti saata.

## Soovitatud järgmine etapp

1. **Eraldi avalik live-hetkeseis.** Näiteks aktiivsete külastajate arv saalis ja
   avalikes poodides, järjekorranumber ning andmete kellaaeg. Avaliku vaate jaoks
   eelistada koondatud aktiivsust; isikute tootetaseme teekondi, tugitegevust ja
   lõpetamata poodide privaatseid andmeid mitte välja anda. Vajadusel täpsemad
   anonüümsed sündmused kujundada eraldi avaliku andmelepinguna.
2. **Ühine serverivahemälu, algul 5–10 s.** Brauser küsib nähtava vaate korral
   uut väikest hetkeseisu umbes iga 10 sekundi järel, juhusliku algusnihkega.
   Kataloog ja pildid laaditakse eraldi ning vahemällu. Näiteks 1–2 kB tegevusinfo
   iga 10 s järel tähendaks 1000 vaataja puhul 0,36–0,72 GB/h pakkimata sisu;
   see on sihtmahu arvutus, mitte valminud API mõõtmine.
3. **Sujuvus sünnib brauseris.** 30 FPS animatsioon ei nõua 30 serveripäringut
   sekundis. Uus andmeseis muudab tegelaste sihte; nad kõnnivad kohale sujuvalt.
   Kaamera võib igas brauseris iseseisvalt töötada. Ühesugune kaamera kõigile
   vajaks kaamera ajastuse jagamist, kuid samuti mitte video renderdamist serveris.
4. **Piiratud hulk tegelasi ja kohanduv graafika.** Suur aktiivsete külastajate arv
   ei tohi tähendada tuhandete tegelaste joonistamist. Telefoni puhul vähendada
   eraldusvõimet/kaamerapuhvreid, arvestada vähendatud liikumise eelistusega ja
   säilitada tavaline kataloog ka WebGL-i puudumisel.
5. **Nähtavuspõhine töö.** Peidetud vahelehel ja ekraanilt ära keritud vaates
   peatada nii joonistamine kui tulevased live-päringud. Naasmisel laadida värske
   olek. Võrguvea korral kasutada viivitusega korduskatseid, lasta tegelastel
   rahulikult väljuda ja jätta töötajate tegevused jätkuma.
6. **Kontroll enne avaldamist.** Mõõta hetkeseisu koostamise kestust, andmebaasi
   koormust, vahemälu tabavust ja mahtu eri vaatajate arvuga; telefonis kaadriaega,
   mälu ja pikema kasutamise mõju. Praegune analüüs ei kinnita kindlat serveri
   külastajate ülempiiri ega Raspberry Pi mõõtmiste ülekantavust kõikidele telefonidele.

SSE-d või WebSocketit tasub kaaluda siis, kui on vaja mõnesekundilistest
uuendustest kiiremat reageerimist. Need ei kõrvalda ühenduste ja sõnumite
jaotamise koormust. Esimese avaliku lahenduse jaoks on väike vahemällu salvestatud
hetkeseis lihtsam ning juba piisavalt elav, sest senine kohalolekusignaal ei ole
ka ise millisekundilise täpsusega.

## Järeldus ja praegune tööpiir

Soovitus on hoida kaubamaja nähtaval lehel pidevalt liikuvana ja lisada sellele
väike ühine live-andmevoog. Serveri seisukohast on see mõistlik; suurem jooksev
graafikakoormus jääb külastaja seadmele. Pärast analüüsi rakendati see `codex/kaubamaja-veebivaade` harus: 10-sekundiline
jagatud vahemälu, avalik koondaktiivsus ning tekstideta live-pilt kaubamaja lehe ülaosas.
Tootmisesse pole seda haru avaldatud.

Brauseri jõudlussoovitused:
[MDN: WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices),
[MDN: Page Visibility API](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API).
