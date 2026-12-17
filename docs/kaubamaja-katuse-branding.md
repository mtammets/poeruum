# Katuse väliskülje LED-bränding — 16.12.2026

Põhikatuse väliskülje LED näitab läbipaistmatut grafiithalli satiinse metalli pinda koos ametliku Poeruumi kotimärgi, Manrope sõnamärgi ning kirjaga „KAUBAMAJA”. Kujutis on suunatud sissepääsu poole. Roheline läbipaistev valgusanimatsioon on asendatud katusematerjali kujutisega, mille pehme helk muutub kaamera vaatenurgaga.

Ülemise korruse kõikidel välisakendel ning kohviku ülaklaasidel ja kaldkatusel on väljast nähtav klaasi imiteeriv kiht. See lisab sinakashalli tooni ja olemasoleva õhtutaeva peegelduse, mis muutub vaatenurgaga tugevamaks. Sisemus jääb läbi klaasi nähtavaks. Siseruumi poolt seda kihti ei kuvata ja kohviku akendel sisepanoraami endiselt pole.

Muudatus on mõlemas kohalikus lähtekoodikoopias ja kohalikus veebieelvaates. **Pi-le paigaldamata.**

## Konstruktsioon ja kuvamine

`roof-led-layout.js` võtab täpsed klaasiavad ühisest `roofStructure`-plaanist. Praeguses hoones on 156 fragmenti ehk 312 kolmnurka. LED asub kõrgusel 11,586: klaasi kohal, raamide ülemisest servast allpool. Klaasiavad sisaldavad olemasolevaid tihendivahesid; pilt ei kata ühtegi tala ega tekita uut raamivõrku. Kohviku kõrgem katus pole selles geomeetrias.

`mall-roof-led.js` loob ühe üles suunatud kuvakihi. See töötab ainult katuse kohal olevates välisvaadetes. Allpool katust ja siseruumi avatud üldvaates seda ei joonistata. Sisemine LED-lagi säilitab omaette kava. Väliskatuse materjal on täielikult läbipaistmatu ning kirjutab sügavuspuhvrisse, varjates ka selle all liikuvaid tegelasi. Katuse kohal olevad objektid jäävad nähtavale. Peen filtreeritud materjalisüü ja pehme servavari järgivad olemasolevaid konstruktsioonivälju; täiendavaid vuuke ega raame pole.

Ametliku logo tekstuur luuakse üks kord, mõõdus 1747 × 1008. Materjal on paigal: puudub ajast sõltuv valgusanimatsioon, video ja kaadri kaupa uus lõuenditekstuur. Nähtav kiht lisab ühe joonistuskäsu. Komponendi eemaldamisel vabastatakse geomeetria, materjal ning tekstuur. Heli ei muudeta.

`exterior-glass-layout.js` kordab täpselt kõigi 72 ülakorruse akna ning 15 kohviku kaldkatuse klaasivälja kuju, kaasa arvatud kiilukujulised külgklaasid. Akendest 60 on tavalise kõrgusega ja 12 kuuluvad kohviku kõrgemasse klaasmahtu. Väline kiht asub klaasist 12 mm väljaspool ja olemasolevate raamide sügavuse sees. `mall-exterior-glass.js` kuvab ainult väljapoole suunatud pinnad. See kasutab juba laaditud taeva tekstuuri; uut maastikku, raamistust ega peegelduskaamerat ei lisata. Kõik klaasiväljad jagavad üht joonistuskäsku, nagu varasem ainult kohvikut katnud kiht. Uut tekstuuri ega videot ei lisata. Klaasi renderdusjärjekord 3 jätab fassaadi jõulufilmi (järjekord 5) selle ette. Endised kohviku moodulid säilivad ühilduvate piiratud valikutena.

Diagnostika: `__atrium.roofLed`. Kohalikuks võrdluseks: `__atrium.setRoofLed(false)` / `true`. Need on arendusliidesed, mitte uued külastaja juhtnupud.

## Kohviku aknad ja olemasolev panoraam

Sisepanoraamist eemaldatakse kõrgema kohviku aknad, jättes alles 60 tavalise kõrgusega klaasivälja. Paneelide kõrgus võetakse nüüd otse tegelikust aknaklaasist: 5,59–11,34. Täisvälispiiri koordinaadistik säilib; allesjäänud ekraanide kujundus, proportsioonid ja tekstide asukohad sobivad olemasoleva V7 atlasega. Meediafaile ei muudetud.

Suurema hoone kontroll leidis ka ümardusvea ühe sirge seina lõikude ühendamisel. Lõikude koordinaadid ümardatakse nüüd enne sortimist, nii et peaaegu võrdsed seinajooned ei saa vahemike algusi valesse järjekorda panna. Suletud välispiiri kontroll hõlmab kuni 60 poega paigutust.

## Kontroll ja vaated

Ülejäänud ülakorruse akende täiendus: 10 veebiprojekti ja 6 kohaliku Pi-lähtekoodi testi; Chrome'i seitse lõppvaadet ning WebKiti telefoniprofiili kolm vaadet. Mõlema brauseri eraldatud GPU-kontroll kinnitab klaasi läbipaistvust, peegelduse tugevnemist nurga all, puutumata raame, LED-filmi renderdusjärjekorda, selget sisevaadet ja ressursside vabastamist. Geomeetriat kontrollitakse 0–60 poega paigutustes. [Akende enne–pärast võrdlus](../output/upper-glass-20261216/review.html); tõendid kaustas `output/upper-glass-20261216/`. Kontrollid: `node scripts/check-upper-exterior-glass.mjs`, telefonile `UPPER_GLASS_PROFILE=phone`; `node scripts/check-upper-glass-optics.mjs`.

Eelmise katusepinna ja kohviku klaasi etapi kontrollid:

- 15 veebiprojekti ning 11 kohaliku Pi-lähtekoodi katuse-, kohviku-, klaasigeomeetria-, lae- ja sisepanoraamitesti.
- Chrome'i seitse välis- ja sisevaadet ning WebKiti telefoniprofiili neli vaadet.
- Mõlema brauseri GPU-pikslitest: põhikatuse taustaläbivus 0%; kohviku katseklaasil ligikaudu 66%. Talad jäävad puutumata. Katuse all olev liikuv proovikeha on varjatud, selle kohal olev nähtav.
- Väljapoole suunatud geomeetria, paigal püsiv materjal, paus, peidetud leht, kaadrist väljas olek, sisekaamerad, vähendatud liikumine ja ressursside vabastamine. Telefoniprofiil on brauseriemulatsioon, mitte füüsilise telefoni mõõtmine.

[Võrdlusvaated](../output/roof-surface-20261216/review.html). Tõendid ja käitusfailide kontrollsummad: `output/roof-surface-20261216/`. Brauserikontrollid: `node scripts/check-mall-roof-brand.mjs`, telefonile `ROOF_BRAND_PROFILE=phone`; eraldatud GPU-kontroll: `node scripts/check-mall-roof-led.mjs`. Varasema läbipaistva rohelise katuse tõendid säilivad kaustas `output/roof-brand-20261216/`.
