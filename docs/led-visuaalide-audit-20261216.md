LED-visuaalide analüüs ja uus teostusplaan — 16.12.2026

Praegune sisepanoraam ei täida soovitud taset. Probleem on korraga kompositsioonis, liikumise dramaturgias, materjalide ja ruumide viimistluses ning video esituses. Liikumise vähendamine ja pikemate hajumiste lisamine muutsid tulemuse loiuks; need ei kõrvaldanud kõiki tehnilisi jõnksatusi.

Analüüs hõlmab praegust V4 sisepanoraami, selle seost laega, kaadrite sobitamist kaubamaja klaasidele ning Pi brauseris mõõdetud video esitust. Välisfassaadi ja lifti sõltumatu töö ning siseringi järel soovitud paus on edasise lahenduse lähtekohad. Selles analüüsietapis uut kujundust ei paigaldatud.

Vaadatud on MP4-st dekodeeritud esiseina kaadreid reklaami, poodide ja öise linna osast, Pi tegelikust stseenist tehtud pilti, paigutuse ja animatsiooni lähtekoodi ning automaatvaate 95-sekundilist mõõtmist. Videoklipid on helita. Telefoni ja tahvli füüsiliste ekraanide sujuvust see audit ei mõõda.

**Mida olemasolev lahendus tegelikult teeb**

| Kasutaja nähtud probleem | Kontrollitud põhjus | Mida see tähendab |
| --- | --- | --- |
| Sisu ei täida klaase ühtlaselt | Ekraanipind katab kõik 72 klaasi kogu kõrguses. Kujundus jagatakse aga 20 seinalõiguks; poepeatükis paigutatakse neisse 22 eraldi pildikasti. Kaheksasse lõiku ei paigutata ühtegi poepilti. | Ekraani geomeetria on olemas, kuid kujundus jätab pindade kasutuse ebaühtlaseks. |
| Poed mõjuvad väikeste kastide reana | Poepiltide kõrgus on lõigust olenevalt 74,7–96% klaasi kõrgusest. Nende ümbritsevad ristkülikud hõlmavad kokku 74,8% kogu panoraami pinnast. Piltide sees on lisaks tumedad servad. | Tühimikud tekivad pildi mahutamise valemist; need ei ole ruumi järgi kavandatud arhitektuur. |
| Poed on liiga sarnased | 22 pildis kordub neli sama põhikonstruktsiooniga poeruumi. Materjalid ja esemed varieeruvad, kuid ruumi vorm, vaatenurk ja valgustuse ülesehitus jäävad väga sarnaseks. | Erinevad sildid ja värvid ei anna üksi eristuvat arhitektuuri. |
| Animatsioon tundub aeglane | Kõik kolm osa kestavad võrdselt 24 sekundit. Poe kaamera liigub sügavuses ainult 0,16 ühikut seitsme sekundi jooksul. Linna kõige liikuvam hoonekiht nihkub 24 sekundiga umbes 33,5 lähtepikslit. | Suurtel pindadel jääb oluline liikumine tajutavalt nõrgaks, kuid ootamise aeg on pikk. |
| Sisu kustub ja ilmub korduvalt | Esimeses osas hajub iga põhisõnum eraldi sisse ja välja. Vahele lisatakse kaks logo heleduse impulssi ja mitu liikuvat heledusriba. Poodide ja linna lõpp tumeneb samuti. | Osa „vilkumisest” on animatsiooni sisse programmeeritud. See ei ole tõend kiirest strobost, vaid korduvatest heleduse muutustest. |
| Pausile minek ja tagasitulek venivad | Linnaosa tumeneb video viimasel kahel sekundil. Alles video lõppemise järel algab kogu sisekuva neljasekundiline hajumine. Uue ringi alguses kattub neljasekundiline ekraani hajumine esimese sõnumi enda hajumisega. | Akende sisu on hajumise alguseks sisuliselt juba kadunud; lagi ja aknad ei kao visuaalselt ühe tervikliku sündmusena. |
| Väikesed tekstid ja jooned on udused | Lahtipakitud panoraam on 7680 × 180 pikslit. 1552 × 920 videofail on tükkidena pakitud atlas, mitte 920-pikslise kõrgusega klaasipilt. Aadressi jaoks on sageli umbes 19 lähtepiksli kõrgune ala. | Kõrge ekraanilahutus ei taasta detaile, mida lähtepildis pole. Eriti haprad on väikesed tähed ja õhukesed jooned. |

Kaheksa poepildita lõiku moodustavad umbes 9,7% perimeetri pikkusest, mitte 40% klaasipinnast: osa neist on väga lühikesed nurgalõigud. 74,8% on poepiltide ümbritsevate ristkülikute pindala, mitte mõõdetud põlevate LED-pikslite osakaal. Neid arve tuleb tõlgendada koos tegeliku ruumivaatega.

Paigutuse arvutus on failis [layout.json](../output/led-design-audit-20261216/layout.json). [Pi stseenipilt](../output/led-design-audit-20261216/pi-updated-shops.png) näitab korduvaid poeruume kaubamaja päris geomeetrial. [Praeguse esiseina 72-sekundiline väljalõige](../output/led-design-audit-20261216/current-front-72s.mp4) pärineb kasutuses olevast MP4-st; see pole uus kujundus ega kogu ruumi salvestus.

Koodi kontrollkohad: [piltide mahutamine ja ajastus](../scripts/visuals/interior-story-layout.mjs), [sõnumid ja logoimpulsid](../scripts/visuals/interior-brand.mjs), [poed ja linn](../scripts/visuals/interior-stories.mjs), [poeruumide renderdamine](../scripts/visuals/interior-shops-3d.mjs), [klaaside geomeetria](../public/kaubamaja3d/atrium/interior-panorama-layout.js).

**Miks nähtav tulemus võib veel rohkem tuhmuda või võbeleda**

Ekraanimaterjal arvutab läbipaistvust pildi heledusest. Lisaks vahetatakse poepeatüki alguses ja lõpus üldist heleduse võimendust ning tumedate alade katvust. Video enda hajumine, materjali heledusest sõltuv läbipaistvus ja ühine pausi hajumine rakenduvad seega mitmes kihis. See seletab, miks lähtefaili tagasihoidlik heleduse muutus võib ruumis tugevamini välja paista. See ei tõesta, et kõik kasutaja märgatud võbelused tulevad samast kohast.

LED-punktide kaugusest sõltuv filtreerimine on juba olemas. Seetõttu ei ole põhjendatud kirjutada kogu probleemi automaatselt LED-punktide või kattuvate pindade arvele. Õhukeste joonte, video detaili, läbipaistvuse ja liikuva kaamera koosmõju tuleb kontrollida tegelikus stseenis. Kood: [LED-filtreerimine](../public/kaubamaja3d/atrium/led-sampling.js), [video ja materjal](../public/kaubamaja3d/atrium/mall-interior-panorama.js).

Lael on eraldi 218-sekundiline programm, akendel 72-sekundiline film. Praegu on neil ühine pausitaseme juhtimine, kuid sisu üleminekuid ei ole koos lavastatud. See võib tekitada olukordi, kus lagi muudab atmosfääri samal ajal, kui akendel toimub täiesti teine üleminek. Lae eraldi puidu-, ripplae- ja taevavaadete säilitamine on võimalik ka siis, kui nende üleminekud ajastatakse teadlikumalt.

**Sujuvuse mõõtmise tulemus ja piirid**

Pi automaatvaadet jälgiti 95 sekundit, kaamerat käsitsi lukustamata ja mõõtmise ajal ekraanipilte tegemata. Loeti brauseri uue videokaadri sündmusi, videotekstuuri uuendusi ning stseeni olekut. Täielikult nähtava ja mängiva sisepanoraami kuues järjestikuses umbes kuuesekundilises lõigus olid tulemused järgmised.

| Kaameravaade | Uusi videotekstuuri kaadreid sekundis | Suurim vahe järjest mõõdetud videokaadrite ajatemplites |
| --- | ---: | ---: |
| Kuusevaade | 26,20 | 100 ms |
| Kuusevaade | 27,39 | 100 ms |
| Kuusevaade | 26,61 | 133 ms |
| Kuusevaatelt kohvikusse | 23,74 | 133 ms |
| Kohvik | 26,44 | 100 ms |
| Kohvik | 28,00 | 100 ms |

30 FPS video järjestikuste kaadrite ajavahe on ligikaudu 33 ms. Mõõdetud 100–133 ms vahed ja 24–28 tekstuuriuuendust sekundis kinnitavad ebaühtlast kaadrite kohaletoimetamist Pi brauseris. See on eraldi probleem sisusse kavandatud aeglastest liikumistest ja hajumistest.

Varasem fikseeritud kohvikuvaate 18-sekundiline kontroll näitas stseeni umbes 29,55 FPS-i. Uue automaatvaate nähtava video ajal oli stseeni enda näidiku mediaan 29 FPS, vahemik 22–30. Need ei ole samad mõõtmised ega tõenda enne/pärast regressiooni. Stseeni FPS-i põhjal antud kinnitus video sujuvusele oli liiga tugev.

Mõõtmine ei eralda veel video dekodeerimise, tekstuuri üleslaadimise, GPU töö ja kaamera vahetuse ettevalmistuse kulusid. Ühesekundiline olekuproov võib lühikese ettevalmistuse vahele jätta. Pi kontroll näitas `throttled=0x0`; sellest ei saa siiski järeldada, et videodekooder või GPU on piisava varuga. Füüsilise HDMI-ekraani kaadriedastust ei filmitud.

Varasemas kohaliku Chrome'i viiesekundilises poevaate proovis oli stseeni näit 30 FPS ja videokvaliteedi loenduris kümme vahelejäänud kaadrit 150 kogukaadri kohta. WebKiti telefoniprofiilis oli stseeni näit 27 FPS, videotekstuur uuenes 150 korda umbes viie sekundiga, kuid videokaadrite kvaliteediloendur puudus. Need on kohalikud brauseriproovid, mitte füüsilise telefoni või tahvli jõudlusgarantii.

Olemasolevad funktsionaalsed kontrollid kinnitavad muu hulgas, et video liigub edasi ja paus toimib. Üks kontroll lubab üle 60 tekstuuriuuenduse viie sekundi jooksul; see on sujuvuse kinnitamiseks liiga leebe. Läbitud funktsionaalne test ei kinnita visuaalset kvaliteeti.

Mõõtmise [toorandmed](../output/led-design-audit-20261216/audit-delivery.json) ja [kuuesekundilised lõigud](../output/led-design-audit-20261216/audit-delivery-summary.json) on säilitatud. Pärast mõõtmist eemaldati ajutine mõõtekood; Pi jäi automaatvaatesse, kolm teenust olid aktiivsed ja Siiruse raadio mängis.

**Mida professionaalsetest töödest üle võtta**

Edgeloopi Bose / Future Stores töö kirjeldab ruumi 3D-eelvaate ja lameda ekraanikaardi samaaegset kasutamist. Liikumist kontrolliti üle nurkade ja lae ning kogu programm renderdati ühise ajastuse järgi. Poeruumi jaoks on kasulik just selline tööviis: kompositsiooni tuleb hinnata päris ruumimudelil juba enne lõplikku renderdust. [Bose / Future Stores](https://www.edgeloop.co.uk/Work%20Bose.dc).

Hello Charlie Dysoni Outerneti töö lähtekoht oli konkreetse koha arhitektuur, mõõtkava ja vaatenurgad. Selle jaoks loodi eraldi detailne ruumiline sisu. Poeruumi puhul tähendab see mõnda tugevalt kujundatud keskkonda ja läbimõeldud pilgupunkti; praeguste kastide detailide juhuslik lisamine ei annaks sama tulemust. [Dyson / Outernet](https://hellocharlie.com/project/dyson-outernet/).

Moment Factory AT&T Discovery District kasutab ühise juhtimisega meediapindu ning vahelduvat programmi, kus mõjuvamad hetked vahelduvad rahuliku atmosfääriga. See toetab kasutaja soovi jätta terve ringi järel ruum mõneks ajaks ekraanideta nähtavaks. [AT&T Discovery District](https://momentfactory.com/products/att-discovery-district).

Ruumilise illusiooni juures tuleb arvestada vaatepunktiga. Disguise'i juhend selgitab, et ühest kaamerast ette renderdatud perspektiivne 3D-illusioon on geomeetriliselt õige just selle kaamera vaatepunktist. Meie liikuv kaamera nõuab mitmest suunast loetavat põhikompositsiooni; tugevaim sügavusefekt tuleb kontrollida valitud põhivaadetes. Kõigist suundadest ühtviisi täpset anamorfset sügavust ei saa ühe lamevideoga lubada. [Disguise: Perspective Mapping](https://legacy-help.disguise.one/en/Content/3D-Workflow/Projection-Examples/Perspective-Mapping.htm).

Need on dokumenteeritud töövõtted ja võrdluspunktid, mitte tõend, et mõne efekti kopeerimine annaks Poeruumile sama kvaliteedi.

**Soovitatav loominguline suund**

Säilitaksin pliiatsijoonest tekkiva poe idee ja ehitaksin selle ümber tervikliku ruumi avanemise loo. Praeguse kolme võrdselt pika osa asemel võiks ringil olla alljärgnev ligikaudne rütm. Ajad on teostusettepanek, mitte juba muudetud seadistus.

| Aeg | Visuaalne sündmus | Pindade kasutus |
| --- | --- | --- |
| 0–4 s | Selge joon tõmbab ruumi kontuurid; üks jõuline liikumine jõuab üle seina ja nurga. | Joon on eemalt nähtava paksusega. Ka kitsad tagasipöörded osalevad kompositsioonis. |
| 4–12 s | Joonest avanevad iseloomuga poeruumid: näiteks keraamikagalerii, moeateljee ja sisustusbutiik. | Arhitektuur täidab klaasi kõrguse. Ruumidel on erinev vorm, materjal, valgus ja väljapanek. |
| 12–20 s | Üks vaba ruum avaneb vaatajale; sõnum „SINU POOD VÕIKS OLLA SIIN” saab selge koha. | Tekst paikneb ette nähtud vabas alas. Värskelt avanenud poode ei kata üle kogu seina tume tekstikardin. |
| 20–30 s | Suure skaalaga tüpograafiline kulminatsioon: „RUUM ON SINU”, seejärel „AVA OMA” ja „POERUUM.EE”. | Tekstide liikumisel on hoog ja pidurdus, seejärel piisav lugemisaeg. Logo säilitab õiged rohelise ja kollase toonid. |
| 30–42 s | Kujundatud öine linn pakub teist meeleolu: sügavus, erinev arhitektuur, valgus ja peegeldused. | Linn ulatub teadlikult üle kogu panoraami; selle pilgupunkt ja liikumine on selged. |
| 42–45 s | Üks ühine ruumist taandumine. | Sisepanoraam ja lae nähtav efekt hajuvad ühe üleminekuna. Eraldi korduvat tumenemist enam ei lisandu. |
| Seejärel 30 s | Kaubamaja sisemus on ilma sisemiste LED-efektideta nähtav. | Välisfassaad ja lift jätkavad oma programmi. |

Pindade täielik kasutamine tähendab, et arhitektuur, taust ja liikumise suund on kavandatud kogu klaasile. Iga klaas ei vaja oma tervet reklaami ega teksti. Väga kitsastel pindadel saab jätkuda sein, valgus või ruumi külg; sinna ei suruta väikest tervet poodi.

Liikumise energia peab tulema suurest nähtavast vormimuutusest ja kontrollitud kiirendusest. Terve pinna heleduse järsk muutmine, logo korduv ilmumine-kadumine ja üksikute peente joonte võbelemine ei aita seda saavutada. Teksti hoidmise ajal peab tähtede asend olema stabiilne; teksti ei pressita mahutamiseks kitsamaks.

Lagi võiks selle ringiga sobituda oma arhitektuurse materjali, taeva ja valguse kaudu. Reklaamteksti lakke kordamine ei ole vajalik. Lae seniste vaadete täpne sidumine ringiga on eraldi kujundusotsus; audit ei asenda nende praegust programmi. Klaaside raamid ja läbipaistvus jäävad kompositsiooni osaks. Heleduse ning läbipaistvuse loogika tuleb kalibreerida ühtseks, mitte vahetada seda ootamatult peatüki piiril.

**Teostamise järjekord**

1. Koostada tegeliku kaubamaja pindade ülevaade koos klaasiraamide, nurkade, varjavate esemete ja peamiste kaameravaadetega. Kõik 72 sisemist klaasi peavad saama teadliku rolli.
2. Kujundada kolm viimistletud võtmekaadrit otse ruumi eelvaates: pliiatsist avanev arhitektuur, üks usutava sügavusega poestseen ja suur brändisõnum. Kontrollida esmalt kompositsiooni, materjale, värvi, mõõtkava ja teksti loetavust.
3. Teha 10–12-sekundiline liikumisproov, mis sisaldab jõulist avanemist, rahulikku hoidmist ja ühte üleminekut. See peab töötama kaubamaja kohviku-, kuuse-, esiseina- ja külgvaates ning kitsal telefoniekraanil. Nõrka võtmekaadrit ei kompenseerita lisaanimatsiooniga.
4. Kujundada eristuvad ruumid ja nende valgustus lõppkvaliteedis. Raske renderdamine tehakse ette; Pi esitab valmis materjali. Pi jõudluspiir ei nõua lihtsaid halle poekaste.
5. Seada liikumine ja hajumine ühise ajastuse alla. Viimane kaader peab olema kavandatud üleminekuks läbipaistvasse ruumi. Eemaldada kattuvad lõpuhajumised ning kontrollida peatükkide vahel materjali heleduse muutust.
6. Valida veebile ja Pi-le sobiv videoprofiil mõõtmise järgi. Veebis on võimalik kasutada suurema detailiga allikat; Pi puhul tuleb võrrelda dekodeerimise ja tekstuuri kulu. Ainuüksi olemasoleva 180-pikslise pildi üles skaleerimine ei lisa teravust. Pi jaoks juba valmistatud väiksem katsefail on praegu ühendamata ja paigaldamata; see ei lahenda kujunduse puudusi.
7. Mõõta Pi-l samade vaadete juures eraldi dekodeerimist, tekstuuri uuendusi ja kogu stseeni kaadrite ajastust. Võrrelda variante sama klipi, kaamera ja temperatuuritingimustega. Alles see saab eristada meediafaili ja muu renderduse mõju.
8. Vaadata läbi kogu ring, paus, tagasitulek ja automaatsed kaameravahetused. Kontrollida lisaks päris telefoni ja tahvlit. Pi-le või avalikku veebivaatesse paigaldamise eel peab olemas olema konkreetne ülevaadatav tulemus ja mõõtmistulemus.

**Valmimise kriteeriumid**

- Ükski klaasilõik ei jää kogemata kujundusest välja. Kõrgus, nurgad ja raamidega suhted on visuaalselt kontrollitud.
- Põhisõnumid on loetavad ka tegelikus telefonivaates; oluline tekst ei ole posti taga ega lõigatud. Väikese kõrvalteksti asemel kasutatakse vajaduse korral lühemat sõnumit.
- Poed eristuvad arhitektuuri, materjali ja väljapaneku poolest ning mõjuvad valitud põhivaadetes ruumiliselt.
- Klipi jooksul puuduvad juhuslikud mustaks minekud, tahtmatud heleduseimpulsid ja kattuvad hajumised. Pausile minekul on üks arusaadav ühine lõpp.
- Pi siht on stabiilne 30 FPS video kohaletoimetamine. Kontrollis tuleb raporteerida uute videokaadrite ajastust ja tekstuuri uuendusi; stseeni keskmisest FPS-ist ei piisa. Pärast laadimist korduvad 100–133 ms lüngad ei ole vastuvõetav lõpptulemus.
- Veebi suurem kvaliteet ja võimaliku 60 FPS variandi otstarbekus otsustatakse tegelike seadmete mõõtmise põhjal. Praegune audit ei kinnita 60 FPS võimalikkust kõigis seadmetes.
- Siseringi järel säilib rahulik paus; välisfassaadi ja lifti sõltumatu töö on kontrollitud.

Auditi käigus muutus ainult analüüsimaterjal. Kasutuses olev V4 kujundus ja paus jäid samaks. Mõõtekood eemaldati Pi brauserist ning teenuseid ei taaskäivitatud.
