> Ajalooline dokument. Siiruse raadiolahendus asendati iseseisva taustamuusikaga. Praegune ülesehitus: [Kaubamaja taustamuusika](poeruum-music.md).

**Kaubamaja live-vaate koormuse ja kulude teostusplaan — 15.12.2026**

Staatus: analüüs ja kavandatud tööd. Selle ülesande käigus loeti lähtekoodi,
Renderi seadistusi, viimase tunni mõõdikuid ja teenusepakkuja dokumentatsiooni.
Rakenduste käitusloogikat, pakette, keskkonnamuutujaid ega tootmist ei muudetud.

Soovitus on kasutada olemasolevaid kahte teenust: kaubamaja server jagab
Siirusest saadud sama helifaili paljudele kuulajatele ühise vahemälu kaudu.
Siirus määrab endiselt programmi, ajastuse, üleminekud, teated ja reklaamid.
Eraldi uut raadiomängijat ega iseseisvat veebiplaylisti selleks vaja ei ole.
Esimene teostus säilitab praeguse 256 kbit/s heli ja ruumikõla.

**Kontrollitud lähteolukord**

| Osa | Praegune seis | Mõju |
| --- | --- | --- |
| Kaubamaja pilt | 3D joonistatakse brauseris; kohalik stseenikaust on umbes 1,29 MB enne pakkimist, lisaks tulevad muu leht ja poepildid | Server saadab faile ja olekut, mitte iga kaadri arvutust |
| Külastusaktiivsus ja ruumiplaan | Ühine 10-sekundiline lähtepäringu vahemälu | Lähteandmete päringute arv ei kasva ühe protsessi piires vaatajate arvuga |
| Raadio olek | Ühine 1-sekundiline vahemälu; kuulaja küsib iga sekundi, vaigistatud nähtav vaade iga 10 sekundi järel | 1000 samaaegset kuulajat tähendab siiski ligikaudu 1000 HTTP olekupäringut sekundis kaubamaja serverile |
| Muusika | Valmis AAC heli sihtbitikiirusega 256 kbit/s; helipäring läbib kaubamaja, Siiruse ja Supabase Storage'i | Sama faili baite küsitakse iga kuulaja jaoks uuesti; serveris ühist muusikafailide vahemälu siin teekonnal pole |
| Teated ja kõllid | Siiruses on ettevalmistatud heli vahemälu; brauseris on väike teatefailide vahemälu | See ei asenda kogu publiku jaoks ühist helifailide vahemälu kaubamaja serveris |
| Vaate peitmine ja vaigistamine | Heli peatub, peitmisel peatuvad olekupäringud; helielementide allikaid ja pooleliolevate teatefailide päringuid siis ei vabastata | Juba alanud helifaili laadimine võib jätkuda; tegelikku baitide hulka tuleb mõõta |
| Ettelaadimine | Järgmine osa laaditakse praegu ette kohe, kui see on teada | Lühike kuulamine võib laadida rohkem heli kui kuuldud minutid eeldavad |
| Render | Poeruum ja Siirus on samas tööruumis Frankfurdis, mõlemal üks Starter-eksemplar, 0,5 CPU ja 512 MiB RAM | Siseühendus on sobiv; failide hoidmine RAM-is oleks tarbetu risk |
| Renderi servavahemälu | Mõlema teenuse seadistus on `no-cache` | Staatilised failid jõuavad praegu teenuseni; eraldi saab vähendada pildi laadimise serverikoormust |
| Avaldamise seis | Veebiharu `eb628cf`, Siiruse ühenduse haru `ce4a379`; live-heli ühendus on kohalikus arenduses | Uue lahenduse suure publiku jõudlust pole tootmises mõõdetud |

15.12 kell ligikaudu 07.57–08.57 Eesti aja järgi oli Poeruumi CPU viieminutiliste
keskmiste proovides 0,44–0,53% eraldatud mahust ja mälu umbes 73 MiB. Siirusel
olid vastavad näidud 4,2–18,2% ja 267–278 MiB. Need on olemasoleva tootmise
väikese koormuse lähteandmed, mitte tippkoormuse katse. Mõõdikute koond on
[baseline-2026-12-15.json](../output/mall-cost-plan/baseline-2026-12-15.json).

Renderi API ei andnud selle kontrolliga tööruumi arvelduspaketti ega kuu alles
jäänud tasuta andmemahtu. Teenuse Starter-pakett ei määra tööruumi andmekvooti.
Ka tootmise muutujanimede loendis ei olnud live-raadio ühenduse seadistust;
see loend ei hõlma keskkonnagruppidest pärit muutujaid.

**Kavandatud heli teekond**

```mermaid
flowchart LR
  S[Siiruse programm ja valmis heli] -->|Olek ja lubatud failiversioon| W[Kaubamaja server]
  S -->|Faili puudumisel üks ühine laadimine sisevõrgus| C[Piiratud ajutine failivahemälu]
  C --> W
  W -->|Sama programm igale kuulajale| B[Kuulajate brauserid]
  W -->|Andmemaht ja tõrked| A[Admini kuluvaade]
```

Üks laadimine tähendab ühte faili versiooni ühe serverieksemplari vahemälus.
Taaskäivitus, väljalase, faili väljatõstmine või teine serverieksemplar võib
vajada uut laadimist. Kuulajate vahel jagatud fail ei muuda programmi live-ajastust.

**Teostamise järjekord**

| Etapp | Teostatav töö | Valmimise kontroll |
| --- | --- | --- |
| 1. Mõõtmine | Lisada eraldi helibaitide, lähtepäringute, vahemälutabamuste ja tõrgete arvestus | Näha, mitu baiti jõuab Siirusest kaubamajja ja kaubamajast brauseritesse |
| 2. Ühine helifailide vahemälu | Lisada faili versiooni ja esitusloa kontroll ning piiratud ajutine kettavahemälu | 100 sama faili küsijat jagavad üht külma laadimist, soe vahemälu ei küsi helibaite uuesti |
| 3. Brauseri tarbetu laadimise vähendamine | Katkestada kasutamata allalaadimised ning ajastada järgmise muusikapala ettelaadimine lähemale üleminekule | Vaigistamise või peitmise järel allalaadimine lõpeb; üleminekud ja teated läbivad katsed |
| 4. Siseühendus ja staatilised failid | Valmistada ette täpselt lubatud Renderi siseaadressi tugi ning staatiliste failide servavahemälu | Siseühendus läbib päriskeskkonna kontrolli; staatiline fail annab vahemälutabamuse, privaatne vastus ei lähe avalikku vahemällu |
| 5. Admini kuluvaade ja hoiatused | Salvestada koondmaht püsivalt, näidata prognoosi ja seadistatavaid lävendeid | Korduspäringud ja taaskäivitus ei dubleeri arvestust; hoiatus eristub kulupiirist |
| 6. Koormuskatsed ja avaldamine | Kontrollida 100, 500 ja 1000 samaaegse kuulaja astmeid, seejärel avaldada järk-järgult | Lubatud publiku suurus põhineb mõõtmisel; olemas on tagasipööramise võimalus |

**1. Mõõtmine ja kulumudel**

Lisada `shared/mall-radio-usage.mjs` ning siduda see `shared/mall-radio-server.mjs`
voogudega. Arvestada vastuse keha tegelikult väljastatud baite, mitte ainult
`Content-Length` väärtust. Mõõta eraldi täielikku faili, baitvahemikku, katkestatud
vastust, Siirusest loetud baite ning olekupäringuid. `HEAD` vastus ei sisalda helibaite.
Rakenduse loendur on hinnang: TLS, päised, võrgupuhvrid ja muud teenused põhjustavad
erinevust teenusepakkuja arvestusest. Avatud helipäringute arv ei võrdu inimeste arvuga.

Koondid koguda mälus ning saata näiteks kord 15 sekundi järel serveri kaudu
olemasolevasse andmebaasi. Iga helipäring ei tohi teha eraldi andmebaasikirjutust.
Kasutada minutipõhist võtit `(teenus, protsessi käivituse tunnus, minuti algus)`
ja kasvavaid loendureid: sama koondi kordussaatmine asendab senise väiksema väärtuse,
mitte ei liida seda uuesti. Säilitada piiratud korduskatsete järjekord ning märkida
andmelünk, kui protsess lõpetab enne salvestamist. See arvestus ei ole range arvepiir.
Püsivasse koondisse ei salvestata IP-aadresse, esitusvõtmeid ega kuulajate isikutunnuseid.

256 kbit/s heli põhimaht on 0,1152 GB kuulamistunnis. Algne eelarve mudel on:

`kuulamiste arv × keskmised kuulamisminutid / 60 × 0,1152 GB + mõõdetud lisaliiklus`.

Vahemälu vähendab eeskätt faili korduvat toomist Siirusest ja faililaost. Brauseritesse
saadetavate baitide vähendamine tuleb eraldi ettelaadimise ja katkestamise parandusest.
Saavutatud säästuprotsent esitatakse alles võrdlusmõõtmise järel.

Renderi kehtiv avaliku väljuva liikluse ületushind on 0,15 USD/GB; sisevõrgu
liiklust samas piirkonnas ei arvestata selle kuluna. Kui muu liiklus on B, live-vaate
lisaliiklus L ja tööruumi kvoot Q, siis ainult selle lisa Renderi hinnanguline kulu on
`0,15 × (max(0, B + L − Q) − max(0, B − Q))`. Supabase'i, teiste teenuste,
maksude ja valuutavahetuse mõju arvestatakse eraldi.
[Renderi andmeside hinnastus](https://render.com/docs/outbound-bandwidth).

**2. Helifailide ühine vahemälu**

Paigutada vahemälu kaubamaja serverisse, et publiku helipäringud ei läbiks iga kord
Siiruse mängija teenust. Lisada `shared/mall-radio-cache.mjs` ning ühendada see
olemasoleva `createMallRadioService` meetodi `audio()` taha.

Vahemälu võti sisaldab lähteühenduse identiteeti, faili tunnust ja kontrollitud
valmisheliversiooni. Muusika `prepared_sha256` on olemas. Teadete praegune avalik
tunnus on tee räsi; see üksi ei taga, et ettevalmistatud helibaidid pole muutunud.
Siiruse broadcast-helivastus peab andma usaldusväärse versiooni ka teate ja kõlli
jaoks. Puuduva kindla versiooni korral kasutatakse kontrollitud olemasolevat
voogu, kuni selle faililiigi versioonitoe teostus on valmis.

Vahemälutabamuse eel peab kehtima värske esitusluba: faili olemasolu kettal ei anna
õigust seda mängida. Kasutada Siiruse praeguseid õigusekontrolle läbivat `HEAD`
päringut, mille samale failile tehtud päringud jagatakse kuni ühe sekundi pikkuseks
kontrollitulemuseks. See kontroll tagastab ka versiooni, tüübi ja suuruse. Keeldumise,
eemaldamise või aegunud programmi korral faili ei väljastata. Kontrollitulemuse
aegumist ei pikendata võrgutõrke tõttu. Eraldi säilivad senine programmi kuni
15-sekundiline värskuse piir ning lubatud jooksva, järgmise ja äsjase osa kontroll.
Nii ei jäeta ka provider'i või konkreetse loo õigusekontrolli vahemälu tõttu vahele.

Esialgsed tehnilised piirid: 256 MiB ajutist kettamahtu, kuni 64 MiB ühe faili
kohta ja kuni kaks eri faili täitmist korraga. Need on katsetatavad algseaded.
Failid voogedastatakse kettale; neid ei koguta tervikuna RAM-i. Vahemälu ei asu
avalikus `dist` või `public` kataloogis. Harvem kasutatavad failid eemaldatakse,
pooleliolev kirjutus kasutab eraldi ajutist nime ning valminud faili kinnitamine
on atomaarne. Kontrollida suurust, tüüpi ja versiooni; katkine osafail kustutada.
Üks katkestav brauser ei tohi tühistada teiste vajatavat ühist laadimist.

Täita vahemälu ainult kuulamise nõudmisel. Külma faili algust saab jagada juba
kirjutamise ajal; teise baitvahemiku küsija ootab vajalikku salvestatud osa,
mitte ei käivita sama versiooni teist lähtevoogu. Piirata ootajate arvu ja puhvrit,
et aeglane kuulaja ei peataks teisi ega kasvataks piiramatult mälu. Kõigi vajajate
lahkumisel katkestada tarbetu pooleliolev täitmine. `Range`, `If-Range`, `HEAD`,
`206` ja `416` käitumine peab säilima.

Uut püsiketast või Redis-teenust esimeseks etapiks ei lisata. Renderi ajutine
failisüsteem tühjeneb taaskäivitamisel; vahemälu peab selle järel taastuma nõudmisel.
See on kavandatud käitumine, mitte kadunud muusika.
[Renderi failisüsteemi selgitus](https://render.com/docs/disks).

**3. Brauseri andmekasutus**

Muuta `src/lib/directoryMallRadio.ts`: kasutaja vaigistus ja vaate peitmine
katkestavad teatefailide `fetch`-päringud ning vabastavad poolelioleva laadimise
helielementidest. Säilitada samad kolm helielementi ja nende heligraaf, et iPhone'i
kasutajavajutusega antud esitamisõigus säiliks. Tagasitulekul liitutakse värske
programmi kohaga. Server peab kliendi lahkumise ära tundma ja lõpetama talle saatmise.

Järgmise muusikapala ettelaadimise lähteväärtus on umbes 10 sekundit enne oodatavat
üleminekut; aeglase võrgu järgi saab varu suurendada. Teadete eelkõlli ja põhiosa
valmisolek vajab oma reeglit, et kokkuhoid ei lõikaks sõnu ega tekitaks pausi.
Siiruse järjekorra muutus tühistab aegunud ettelaadimise. Praeguse pala laadimise
täpset tempot juhib osaliselt brauser, mistõttu lühikülastuse mahtu tuleb mõõta.

Esimene versioon säilitab 1-sekundilise olekupäringu. Kui koormuskatse näitab selle
HTTP kulu piiranguna, lisada järgmise tööna üks serveri sündmusühendus brauseri kohta
koos ühise lähteoleku lugemisega. See peab säilitama kohe edastatavad pausid,
loovahetused ja teadete algused, perioodilise värskuskinnituse ning toimiva
olekupäringu varuvariandi. Pollimise intervalli lihtsalt pikendamine halvendaks
praegust sujuvate üleminekute ajastust.

**4. Renderi ühendus ja pildi laadimine**

Kaubamaja algatab ühenduse Siirusega. Kinnitada Siiruse tegelik aadress Renderi
`Connect > Internal` kaudu ning kontrollida projektikeskkonna eraldusreegleid.
Teenuse nime või ID põhjal siseaadressi ei tuletata. Praegune kaubamaja adapter
lubab HTTP-d ainult localhostile, mistõttu siseühendus vajab ka koodimuudatust.
Lisada täpselt seadistatud sisehosti ja pordi lubamine; avalik ühendus kasutab
endiselt HTTPS-i. Säilitada eraldi kuulamisvõti, keelatud ümbersuunamised ning
serverisse jäävad võtmed. Sisevõrku liikumine ei anna brauserile juhtimisõigust.
Tavaline Renderi sisevõrk on selleks piisav; eraldi AWS PrivateLink pole vajalik.
[Renderi sisevõrk](https://render.com/docs/private-network).

Poeruumi staatiliste failide servavahemälu saab vähendada 3D-koodi ja fontide
korduvat lugemist Node-serverist. Valmistada ette failiversioonid ning kontrollida
kõigi sama teenuse vastuste vahemälupäiseid, sest seadistus mõjutab ka teisi poode.
Isiklikud vastused, admini sisu ja õigustega helivahendus peavad jääma avalikust
vahemälust välja. Muutuva sisuga HTML-i ei tohi kogemata pikaks ajaks salvestada.
Pildifailide CDN-i saab kontrollida `CF-Cache-Status` abil. CDN vähendab serveri
tööd; selle väljuv liiklus pole automaatselt tasuta.
[Renderi servavahemälu](https://render.com/docs/web-service-caching).

**5. Admini vaade ja hoiatused**

Lisada `src/AdminKaubamaja.tsx` juurde ainult administraatorile nähtav kokkuvõte:
tänane ja arveldusperioodi helimaht, allikast toodud maht, vahemälust teenindatud
osakaal, tõrked ning hinnanguline kulu. Lugemisõigus peab kehtima serveris ja
andmebaasi RLS-is, mitte ainult Reacti nupu peitmise kaudu. Vajalikud koonditabelid
ja nende piiratud serveripoolne salvestus lisatakse migratsioonina.

Hoiatuslävendid siduda seadistatava kuueelarvega: 50%, 80% ja 100%, lisaks prognoos,
mis viitab eelarve ületamisele. Tegelik kuueelarve, tööruumi kvoot ja arveldusperiood
kinnitatakse enne hoiatuste aktiveerimist. Seni näidata mõõdetud GB ja selgelt
märgitud hinnangut. Hoiatused ei ole automaatne rahaline ülempiir.

Kasutada olemasolevat admini teavituste järjekorda ja seadme nõusolekut; lisada
vajadusel eraldi kuluteavituste liik ja eelistus. Ühe lävendi hoiatus samal perioodil
on korduskindel. Selle planeerimistöö ajal ühtegi teadet ei saadeta. Hoiatuse
rakendamisel ei lülitata automaatselt Pi-d, teateid, reklaame ega kaubamaja pilti välja.
Vajadusel saab admini käsitsi juhitava veebiheli lülitiga kulukasvatamise peatada.

Renderi andmesidemõõdik tuleb tunniste koondidena ja ligikaudu tunnise lisaviitega.
Samuti ei näita Renderi avaliku HTTP graafik sisevõrgupäringuid. Seepärast vajame
oma kiiremat arvestust ja võrdleme seda perioodiliselt teenusepakkuja näitudega.
Üksnes Renderi graafikust ei saa ehitada kohest ega täpset kulupiiri.
[Renderi mõõdikute piirid](https://render.com/docs/service-metrics).

**6. Katsed, avaldamine ja tagasipööramine**

| Kontroll | Läbimise tingimus |
| --- | --- |
| Ühine külm laadimine | 100 sama versiooni küsijat käivitavad ühe faili allalaadimise; eraldi loetakse õiguse `HEAD` kontrolle |
| Soe vahemälu | Korduv kuulamine ei too samu helibaite Siirusest; faili uus versioon vahetub korrektselt |
| Õigused ja aegumine | Eemaldatud klipp, keelatud lugu, vahetunud allikas või aegunud live-olek ei muutu vahemälust kättesaadavaks |
| Võrgu erijuhud | Õiged `Range`/`If-Range` vastused, katkestus, timeout, vigane fail, täis ketas, restart ja aeglane lugeja |
| Kulude arvestus | 200/206/HEAD/katkestus, kordussalvestus ja mitme protsessi koond ei anna ekslikku topeltkulu |
| Brauser | Chrome, iPhone'i ja iPadi WebKiti emulatsioon; enne avaldamist ka päris mobiilseadme kontroll |
| Heli | Sama Siiruse programm, sujuv üleminek, eelkõll ja teate lõpp, reklaam, muusika peal olev kõll, paus, vaigistus, peitmine ja naasmine |
| Katkestatud laadimine | Piiratud kiirusega testvoos pole ühe sekundi järel rakenduse poolt uusi väljastatud helibaite; juba võrgupuhvris olevad baidid eristatakse |
| Pilt | Live-kujundus ja ruumikõla toimivad; väljalülitatud heli ei takista vaate kasutamist |

Koormuskatse astmed on 100, 500 ja 1000 samaaegset kuulajat, eraldi külma ja sooja
vahemäluga ning eraldi vaatajate/kuulajate seguga. Need on katsemahud, mitte lubadus,
et praegune Starter-server kõiki neid teenindab. Mõõta API p95, heli esimese baidi
viidet, CPU-d, mälu, ühendusi ja baite. Esialgsed vastuvõtueesmärgid: oleku API p95
alla 300 ms, sooja heli esimene bait alla 500 ms, püsiv CPU alla 70%, mälu alla 80%
ja testist põhjustatud 5xx vastuseid alla 0,1%. Külmkäivituse siht on alla 5 sekundi;
kuuldava ülemineku parandust ei vahetata pelgalt parema serverimõõdiku vastu.

Alustada kohaliku kontrollitud allikaga, mis ei juhi päris Pi-d. Seejärel teha
samaväärses Renderi testkeskkonnas lühike eelnevalt arvutatud andmemahuga katse.
Jooksva poe või Siiruse tootmise vastu ei käivitata plaani koostamisel koormustesti.
Kui 500 või 1000 kuulaja aste ei läbi, tuleb enne selle publikumahu lubamist teha
olekusündmuste ühendus, helijagamise CDN või mõõtmisel põhjendatud serverimuudatus.

Teostuse kohalikud harud jäävad `codex/kaubamaja-veebivaade` ja
`codex/poeruum-web-radio`. Esmalt tehakse Siiruse lisanduv failiversiooni tugi
tagasiühilduvaks, seejärel kaubamaja vahemälu, brauseriparandus ja mõõtmine.
Siiruse muudatustega ajakohastatakse selle tehniline dokument ja läbitakse
`docs:playlist:review`, `docs:playlist:check` ning tootmisehitus. Mõlemad rakendused
läbivad asjakohased olemasolevad raadiotestid ja uued eespool nimetatud katsed.

Avaldamise järjekord: tagasiühilduv Siiruse ühendus, kaubamaja väljalase, kontrollitud
siseühendus, vahemälu aktiveerimine, staatiliste failide vahemälu ning admini hoiatused.
Vahemälu ja veebiheli vajavad eraldi serveripoolseid lüliteid. Vahemälu väljalülitamine
taastab kontrollitud senise helivahenduse; see võib andmemahtu suurendada ja peab
jääma mõõtmisse nähtavaks. Siseühenduse rikke korral kasutatakse kinnitatud
tagasipööramise seadistust, mitte peidetud automaatset üleminekut avalikule aadressile.
Uut programmi valivat mängijat või Pi konfiguratsiooni selle töö jaoks ei looda.

**Hilisemad võimalused, kui mõõtmised neid põhjendavad**

Veebi jaoks väiksema bitikiirusega valmisheliversioon vähendaks ka brauseritesse
saadetavat mahtu, kuid vajab eraldi kuulamiskatset. Esimene etapp heli kvaliteeti
ei vähenda. Väline helifailide CDN või lühikeste segmentidega levitus võib suure
publiku puhul olla otstarbekas; selle õigused, katkestamine, sisu eemaldamine,
üleminekud ja hinnastus vajavad eraldi teostust. Avaliku CDN-i jaoks ei muudeta
praeguseid privaatseid helivastuseid lihtsalt piiramatult avalikuks.

**Tulemus, mille järgi töö vastu võtta**

Sama live-programmi kuulamine toimib nii veebis kui Pi-l; suur publik ei põhjusta
igale kuulajale uut sama faili toomist Siirusest; tarbetu allalaadimine lõpetatakse;
admin näeb tegelikku koondmahtu ja hinnangulist kulu. Avaldatud publikumahu piir
põhineb koormuskatsetel ning raport eristab saavutatud säästu ja alles jäänud kulusid.


## Teostus 15.12.2026

Kinnitatud eelarve on **20 USD kuus**. Hoiatused rakenduvad hinnangulise kulu
10, 16 ja 20 USD juures ega peata heli. Kalenderkuu arvestus kasutab Eesti aega;
vaba mahu konservatiivne lähteväärtus on 0 GB. See on rakenduse mõõdetud heli ja
olekuandmete põhine hinnang, mitte arvelduskonto täpne arve või rahaline ülempiir.

Rakendatud on privaatne ajutine kettavahemälu (256 MiB, 64 MiB faili kohta,
2 paralleelset täitmist), 1 sekundi õiguskontroll ja muutumatu faili SHA-256 versioon.
Täis faili üks allalaadimine jagatakse samaaegsete kuulajate vahel; failide sisu
võrreldakse versiooniga enne täidetud vahemälukirje kasutamist. Range, If-Range,
HEAD, muutunud failid, tühistatud load ja katkestused on kaetud testidega.
Vahemälu tühjeneb protsessi taaskäivitamisel; tegemist pole püsiva Renderi kettaga.

Kasutaja vaigistus või vaate peitmine vabastab allalaadimised, säilitades samad
helielemendid ja heligraafi. Järgmist muusikat laetakse ette kuni 10 sekundit enne
üleminekut. Teadete eelkõll ja teate lõpuni mängimine säilivad.

Admini vaade asub `/admin/kaubamaja?view=radio`. Loendurid saadetakse Supabase'i
15-sekundiliste kumulatiivsete partiidena. Protsessi UUID ja minut tagavad
korduskindla liitmise; arendus ja avalik veeb kasutavad eri võtmeid. Toorloendurid
säilivad 90 päeva, lävendite kirjed 13 kuud. Andmebaasi katkestuse ajal hoitakse
mälus kuni 120 minutit salvestamata andmeid. Protsessi ootamatu häving võib kaotada
viimase salvestamata partii; pikem katkestus võib arvestust alahinnata.

Hinnang hõlmab serveri väljastatud vastuste sisu, mitte TLS/HTTP üldkulu, pilte,
muud veebiliiklust, makse või Siiruse enda sõltumatut väljuvat liiklust. Renderi
tegelik arve ja kontotaseme vaba mahu jagamine jäävad teenusepakkuja arvestuseks.
Telemeetria puudumise aeg on adminis nähtav viimase mõõtmise kaudu.

Olemasolev krüptitud admini push-järjekord saab uue `radio_cost` liigi ja seadme
`radioCosts` eelistuse. Lävend salvestatakse ühe korra kuus ja teade saadetakse
ainult varem märguanded lubanud admini seadmetele. Katsed ei saada päris hoiatusi.

Taastamine: `MALL_RADIO_CACHE_ENABLED=false` taastab mõõdetava vahemäluta vahenduse.
`MALL_RADIO_ENABLED=false` peatab ainult veebiheli. Samuti saab veebiheli administ
käsitsi sulgeda; seadme raadio ja live-pilt jätkavad. Siseühenduse puhul peavad
`MALL_RADIO_SOURCE_URL` ja `MALL_RADIO_PRIVATE_HOST` nimetama sama kinnitatud hosti
pordil 10000. Avalik varuaadress on `https://siirus.ee/api/broadcast/poeruum` ja see
valitakse ainult teadliku seadistusmuudatusena; automaatset tasulist varuteed pole.

Kontrollkäsud: `npm run test:mall-radio`, `npm run test:mall-radio-db`,
`npm run test:mall-radio-load`, `node scripts/check-mall-radio-transitions.mjs`,
`node scripts/check-directory-mall-radio.mjs`, `node scripts/check-mall-radio-admin.mjs`.
Kohalikud brauseri- ja koormusaruanded on ignoreeritud `output/mall-web/` kataloogis.
Füüsilise iPhone'i/iPadi kuulamist ei asenda WebKiti emulatsioon.


### Kontrollide tulemused

15.12.2026 kohalikus 12 stsenaariumiga katses oli 100/500/1000 vaatajat nii kõigi
heliga kui ka poole kuulajatega. Testis tuli sama versiooni heli üks kord allikast,
serveri olekupäringu p95 oli kuni 9 ms, heli esimese baidi p95 kuni 17 ms,
serveriprotsessi RSS kuni 163 MiB ning HTTP tõrkeid 0. Need on sünteetilised
kohalikud näitajad, mitte Renderi teenindusvõime lubadus.

Renderi eraldatud 0,5 CPU / 512 MB katses `job-dcges9mgekts73ep6p90` jagasid
koormuse tekitaja ja server sama arvutusressurssi. 500 kuulaja külmas/soojas
stsenaariumis jäi allika allalaadimiste arv üheks ja HTTP tõrkeid polnud, kuid
olekupäringu p95 oli 2108/1788 ms ning heli esimene bait 4797/4608 ms. 1000 kuulaja
astmes katkestas katse ECONNRESET. Seetõttu **ei ole 500–1000 samaaegse kuulaja
vastuvõtueesmärgid kinnitatud**. Sellise publiku lubamiseks on vaja koormuse
tekitajast eraldi serverikatset ning vajaduse järgi sündmuspõhist olekujagamist ja
õigustega helilevituse CDN-i. Katse ei juhtinud Pi-d ega koormanud päris heliallikaid.

Läbisid 13 raadio/vahemälu/katkestuse kontrolli, isoleeritud PostgreSQL-i õiguste
ja arvestuse test, 7 admini teavituse testi, 661 olemasolevat ühiktesti, tüübikontroll,
Edge-funktsioonide kontroll, lint ning mõlema rakenduse tootmisehitus. Chrome'i,
iPhone'i ja iPadi WebKiti kontrollid hõlmasid sujuvaid üleminekuid, teate eelkõlli,
teate lõpetamist, muusika peal olevat kõlli, pausi, vaigistust, täisekraani,
ruumikõla, peitmist ja naasmist. Veebiheli puudumine või admini sulgemine vabastab
samuti allalaadimised. Füüsilisi mobiilseadmeid see vastuvõtt ei hõlmanud.

Siiruse Next HTTP-adapter ei säilita alati HEAD vastuse Content-Length päist.
Seetõttu annab Siirus faili täismahu eraldi `X-Siirus-Broadcast-Bytes` päises.
HEAD ei vaja Range päist ega helibaitide laadimist; täis GET-i pikkust ja
SHA-256 räsi kontrollitakse alati tegelike baitide põhjal.
