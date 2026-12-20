# Kaubamaja jõuluteema arendus

Teema kood on Poeruumi põhiharus. Algne haru `codex/christmas` on säilitatud,
kuid lõpetatud töökoopia eemaldati 20.12.2026. Selle vajalikud kohalikud
materjalid asuvad CODE all kaustas
`Poeruum-arhiiv/2026-12-20/toomaterjalid/Poeruum-christmas/` ning kaks
Gitti lisamata kampaaniafaili sama arhiivi `varad/joulukampaania/` all.
Edasine kaubamaja arendus toimub `Poeruum-worktrees/kaubamaja/` all;
vt [failide asukohad](poeruum-project-files.md).

## Käivitamine

```sh
cd /Users/marektammets/Documents/CODE/Poeruum-worktrees/kaubamaja
nvm use
npm run dev:christmas
```

`.nvmrc` valib Node.js 22. Sõltuvused on selles töökataloogis paigaldatud;
uues checkout'is käivita enne `npm ci`.

- Jõuluteema: <http://kaubamaja.localhost:5176/?theme=christmas>
- Tavakujundus: <http://kaubamaja.localhost:5176/?theme=default>
- Musta Rähni kampaania: <http://kaubamaja.localhost:5176/?theme=black-friday>
- Salvestatud kampaaniaseadistust järgiv vaade: <http://kaubamaja.localhost:5176/>

Lehe ülaservas saab teemat vahetada. Muudatused ilmuvad salvestamisel.
Port 5176 on jõuluteema jaoks eraldi; hõivatud pordi korral annab käsk vea.
Peatamiseks vajuta terminalis `Ctrl+C`.

Telefonist vaatamiseks kasuta samas WiFi-võrgus aadressi
`http://ARVUTI-IP:5176/?preview=kaubamaja&theme=christmas`.
Maci WiFi IP-aadressi saab käsuga `ipconfig getifaddr en0`.

## Kujunduse muutmine

- `src/themes/christmas/ChristmasBanner.tsx`: tekstita jõulumaa, vaatele vajutamisega heli lülitamine ning täisekraaninupp.
- `src/themes/christmas/christmasAudio.ts`: kasutaja käivitatav taustamuusika ning tegelaste ajajoonega seotud tegevushelid.
- `src/themes/christmas/christmasVitrine.ts`: eraldi geomeetriast ehitatud lumevallid, volditud kuused, poed, ripptähed ja valgustus.
- `src/themes/christmas/christmasCamera.ts`: sujuv jälgiv kaamerasõit ning kolm lavastatud lähivõtet; eraldi telefoni kadreering.
- `src/themes/christmas/christmasLayout.ts`: Poeruumi töökoja ja laadimisõue ühised koordinaadid.
- `src/themes/christmas/christmasWorkshop.ts`: suur Poeruumi kingitöökoda, avatud akendega tööruumid, uksest langev valgus, neli päkapikumaja ning toas ja õues tegutsevad päkapikud.
- `src/themes/christmas/christmasBatching.ts`: staatiliste detailide ühendamine ühisteks joonistusoperatsioonideks, säilitades liikuvad osad.
- `src/themes/christmas/christmasMagic.ts`: õrn virmaliste kuma, hõljuvad sädemed, saani tähejälg ja kingi saabumise valgushetk.
- `src/themes/christmas/christmasVillageLife.ts`: taustaküla, pidev lumine maastik, kelgutajad, uisutajad ja lumememme meisterdav laps.
- `src/themes/christmas/christmasStory.ts`: 52-sekundilise loo ühine ajajoon: laadimine, peatused, üleandmine ja kaameralõiked.
- `src/themes/christmas/santaDelivery.ts`: puidust jõuluvana, saan ja põhjapõder; pakkide laadimine, kiire lend ja isiklik üleandmine ukse juures.
- `src/themes/christmas/santaFlightDynamics.ts`: ette arvutatud saani inerts, külglibisemine, kallutamine ja põhjapõdra juhtimine.
- `src/themes/christmas/useChristmasWorld.ts`: 3D-vaate elutsükkel, hiirega juhtimine, peatamine ja vaatevälja jälgimine.
- `src/themes/christmas/useChristmasFullscreen.ts`: brauseri täisekraan, akent täitev varurežiim, Esc-klahv ning fookuse ja kerimise taastamine.
- `src/themes/christmas/christmas.css`: jõuluteema värvid, raamistus ja mobiilivaade.
- `public/images/christmas/christmas-vitrine-poster.webp`: samast 3D-stseenist tehtud varupilt; kõrval on eraldi mobiilikompositsioon.
- `src/StoreDirectoryLayout.tsx`: päis, eelvaatevalik, bänner ja jalus.
- `src/Kaubamaja.tsx`: tooted, poed, otsing ja lood.
- `src/lib/directoryTheme.ts`: lubatud teemad ja eelvaate valimine.

Tekstita jõulumaa asendab avalehel tavalise avaploki ning ulatub ekraani servast
servani. Küla täidab vaate juba alguses; ümardatud kaarti ega piirjoont pole.
Loo detailvaates seda ei kuvata.
Jõuluvaates puudub keriv loosungiriba. Stseeni järel jätkub Kaubamaja olemasolev
„Parimad kingiideed” jaotis oma senise teksti, pealkirja, vahede ja tootekaartidega.
Kataloogi kujunduse alus on `src/storeDirectory.css` ning Poeruumi märgi alus
`src/Brand.tsx` ja `src/poeruumBrand.css`. Kasuta olemasolevaid jaotiste klasse:
pealkirjadel tugev Manrope, põhitekstil DM Sans ning Kaubamaja värvid ja mõõdud.
Jõuluteemale ei lisata kataloogi jaoks eraldi kirjatüüpe, kaunistusi ega juhuslikke
loosungeid; hooaja meeleolu loob tekstita jõulumaa.
Stseen koosneb päris ruumilistest kihtidest. Paberi- ja puidutekstuurid luuakse
koodis; taustal ei kasutata AI-ga loodud pilti. Three.js laaditakse dünaamiliselt
ainult jõulumaa avamisel. Renderdus järgib ekraani värskendussagedust. Staatilised
detailid on materjali kaupa ühendatud; õhukesed lauad ja aknaraamid kasutavad
lihtsat geomeetriat. Renderdus kasutab ekraani pikslitihedust kuni 3×; väga suurte
vaadete puhul rakendub ligikaudu kuue miljoni piksli eelarve, Retina-ekraanil
säilib vähemalt 1,5× tihedus. Kvaliteeditase eraldusvõimet ei vähenda.
Puuteekraanil alustatakse keskmiselt tasemelt. Püsivalt pikkade kaadrivahede korral
vähenevad automaatselt varjude detailsus ning lumehelveste ja sädemete arv.
Kõige kergemal tasemel puuduvad dünaamilised varjud. Pinnamuster kasutab
kerget värvitekstuuri, mitte pikslipõhist reljeefiarvutust; pisidetailid ei vaja
eraldi varjuarvutust. Kvaliteet ei hüple tasemete vahel. Lumesadu arvestab stseeni sügavust ning kasutab
üht graafikaprotsessoril animeeritud punktipilve: 1200, 850 või 520 helvest vastavalt
kvaliteeditasemele. Lähedased helbed paistavad suuremad ja langevad eri kiirusega.
Viie valitud korstna suits tõuseb hajuvate pehmete hallide pahvakutena; kummaski
külas on töötavaid korstnaid. Suits kasutab 40 väikest tasapinnalist osakest ja
ühist protseduurset tekstuuri. Mõlemad efektid järgivad sama peatatavat kellaaega.
Hiir nihutab kaamerat sujuvalt; telefonis liigub kaamera iseseisvalt. Vaate
klõpsamine või puudutamine lülitab heli ning saadab liikuvas vaates valguslaine
mööda jõulupuud. Mobiilis
mahutab alguskaader suure töökoja ning sõidu kadreering jätab ruumi põhjapõdra ette.

Poeruumi suur kingitöökoda asub omaette päkapikukülas elamukülast vasakul.
Töökoda on kahe külgtiiva, suurte valgustatud akende, avanevate uste ja suure
ostukotimärgiga. Ümber on neli väikest päkapikumaja ning lumise metsaraja kaudu
ühendus naaberkülaga. Üks päkapikk pakib kingitusi, teine kannab neid õues ja
kolmas lehvitab. Suure töökoja ja külgtiibade aknad on päris avad, mille taga on
soojalt valgustatud sisemus, kingiriiulid ja neli liikuvat päkapikku. Kaks pakivad
laua ääres ning kaks kannavad pakke akende ja seinapostide tagant mööda.
Aknaklaas on kergelt läbipaistev. Avatud uksest paistab tööruum; ukse avanemisega
suureneb pehme soe valguslaik lumel. See kasutab eraldi juhitavat tekstuuriga pinda
ja kuma, lisamata dünaamilisi valgusallikaid. Seinaavad ühendatakse staatiliste
materjalide kaupa; liikuvad tegelased ja valguslaik säilitavad oma animatsiooni.
Poeruumi märk on ka saanil; nähtavat teksti ei lisata.
Pärast stseeni avanemist võtab jõuluvana töökoja eest neli pakki peale,
tõuseb õhku ning viib kolm kingitust naaberküla majade ukse ette. Neljanda
maja juures maandub ta, võtab paki, astub saanist välja ja annab selle ise
elanikule üle. Sama tegelane kõnnib tagasi saanile. Seejärel lendab ta
suure kaarega päkapikuküla laadimisõue tagasi. Tagasilend, maandumine ja järgmise
ringi laadimine moodustavad ühe katkematu teekonna; tsükli lõpus puudub asukohahüpe. Väikest Poeruumi kioskit elamukülas enam pole.
Lennu hoog lähtub teekonna pikkusest. Saan alustab pööret ette, tagaosa libiseb
kaares välja ning vedruline inerts lubab kurvist väljumisel vastukorrigeerimist
ja õrna järelõõtsumist. Pidurdamisel kerkib saani nina. Põhjapõder liigub saani
suhtes kurvi suunas, jõuluvana tasakaalustab keha ja kingikott õõtsub kaasa.
Ohjad painduvad käte ja liikuva rakendi vahel: korduskasutatavad segmendid vajavad
ühte joonistuskäsku. Kingipakid järgivad lennul saani kallutust.
Liikumine arvutatakse 60 Hz sammuga üks kord ette, soojendatakse tsükli liitekoha
jaoks ning kuvatakse sujuva interpolatsiooniga. Kaadrisagedus ei muuda lennurada;
peatamine, ajal hüppamine ja tähejälg kasutavad täpselt sama liikumist.
Tähejälje hajumine ja sädelus toimuvad graafikaprotsessoril.
Valgusketid, soe aknavalgus lumel ja aeglane virmaliste kuma elustavad küla.
Efektid ei vaja täisekraani järeltöötlust ega täiendavaid dünaamilisi valgusallikaid.
Kogu maastik ja majad püsivad paigal. Üks kingiring kestab 52 sekundit.
Laadimine kestab ligikaudu kaks sekundit ning päkapikud pakivad ja kannavad
kingitusi kiiremas tempos. Lennukiirus kasvab sujuvalt; saabumisel saan pidurdab.
Õhust lastud pakid kukuvad 0,72 sekundiga, kiirenevad alla liikudes ning
settivad lume sisse väikese põrke ja vajumisega. Paki orientatsioon läheb
saani kallutusest sujuvalt maapealsesse asendisse.
Kaamera üldplaan juhib pilku veidi saani ette ja silub liikumist ette arvutatud
perioodilise filtriga. Kolm lühikest lähivõtet näitavad päkapiku pakkimist,
esimese paki vastuvõtmist ja jõuluvana isiklikku üleandmist. Maailma aeg jätkub
ka lõigete ajal. Tagasilennul ja tsükli liitekohas kaameralõikeid ei ole.
Nii kaamera kui ka saan naasevad sujuvalt sama alguskoha juurde. Lähivõtete
varjukaart uueneb kohe kaameralõikel. Telefoni täisekraanil arvestatakse kaadri
kõrgusega, et lume pind kaamera lähitasandil ära ei lõikuks.
Lumi jätkub kaadrist väljapoole, ilma maketi alusplaadi või nähtava ääreta.
Taustal on 14 väiksemat maja, lumised künkad ja kauguses heledam kuusemets.
Kaks last sõidavad kelgumäest alla, tõusevad püsti ja veavad kelgu jalgrada pidi
üles tagasi. Nende kõrgus arvutatakse sama maastikupinna järgi; jäljed on
staatiline geomeetria. Valgusketiga tiigil liigub kaks uisutajat ning majade ees
meisterdab laps lumememme. Kõik tegevused kasutavad ühist animatsiooniaega ja
peatuvad koos kaameraga. Taustamajad, puud ja jäljed ühendatakse materjalide kaupa;
need ei lisa dünaamilisi valgusallikaid ega osakeste süsteeme.
Kõik majaküljed on akende ja detailidega välja ehitatud. Esimese kolme kingi saabumisel
avab elanik ukse, kõnnib pakini, tõstab selle sülle ja viib tuppa. Neljanda
maja elanik võtab sama paki jõuluvana käest ja viib selle sisse. Jõuluvanal
on valged kukla- ja oimulokid ning kulmud. Mantel jätkub vööst allpool laieneva
hõlmana; väikesed karvatutid moodustavad kangaga ühendatud alumise ääre.
Kõndimisel liiguvad jalad ja vabad
käed vastastaktis; pakki kandes jäävad käed selle ümber ja liiguvad sammudega
õrnalt kaasa. Saanist väljumine ja naasmine ei vaheta mudelit.
Ohjad jäävad tema äraolekul saani külge. Ukse, elaniku
ning paki liikumine järgivad sama ajajoont, mistõttu peatamine külmutab ka selle tegevuse.
Kingituse saabudes helgib vastava maja aken soojemalt. 52-sekundiline ring
arvutatakse ühise animatsiooniaja järgi: peatamine külmutab tegelase, pakid,
küla tegevused ja kaamera. Vähendatud liikumise korral jääb
jõuluvana Poeruumi kingitöökoja ette paigale.
Animatsioon peatub vaateväljast lahkudes ja peidetud brauserivahekaardil.
Vähendatud liikumise eelistusega jääb pilt paigale. Eraldi pausi- ega helinuppu
pole. Animatsioon ei lisa nähtavat teksti.
Heli on vaikimisi väljas. Animatsioonile vajutamine käivitab kohaliku originaalse
jõulupala ning saanikuljused, lennusahina, pakkide maandumise, uste, sammude ja
kingi üleandmise helid. Järgmine vajutus vaigistab heli; animatsioon jätkub.
Lõuend on klaviatuuriga fookustatav ning Enter ja tühik lülitavad samuti heli.
Puudutusega kerimine ja täisekraaninupu kasutamine heli ei lülita.
Muusika laaditakse alles kasutaja vajutusel; enne seda pole helipäringuid
ega AudioContexti. Muusika mängib voona ning seitset lühikest sünteesitud
helipuhvrit kasutatakse uuesti. Tegevushelid järgivad stseeni ajajoont, ilma
eraldi taimeriteta. Vaateväljast lahkumine, peidetud vahekaart ja WebGL-i
konteksti kadumine peatavad ka heli. Vähendatud liikumise korral saab kuulata
muusikat paigalseisva pildi kõrval; tegevushelid sõltuvad animatsiooniajast.
Jätkamisel säilib muusikapala asukoht ning
vahepealseid tegevushelisid tagantjärele ei esitata. Täisekraan säilitab sama
helimängija. Teema sulgemisel suletakse helikontekst ning vabastatakse puhvrid.
Muusikapala loomine kasutab ainult kohalikke tööriistu; tasulisi teenuseid pole.
Pala allikainfo ja taasloomine: `public/audio/christmas/SOURCES.md`.
Paremas alanurgas olev täisekraaninupp avab sama animatsiooni brauseri täisekraanil.
Toetamata või tagasi lükatud päringu korral täidab vaade brauseriakna. Väljuda
saab sama nupu või Esc-klahviga. Lõuendit ei looda uuesti ning heli olek säilib;
ResizeObserver kohandab kaadri ja eraldusvõime. Varurežiim piirab klaviatuurifookuse
interaktiivsele lõuendile ja täisekraaninupule, lukustab lehe kerimise ning taastab
väljumisel varasema oleku.
Lumesadu ja õrnad sädemed katavad kaamerateekonna mõlemad külad sama osakeste
arvuga; varjukaart liigub nähtava piirkonnaga kaasa.
WebGL-i puudumisel või konteksti kadumisel kuvatakse samast stseenist tehtud
varupilt. Teema vahetamisel vabastatakse GPU geomeetria, materjalid ja tekstuurid.

Teostuse lähteallikas: <https://threejs.org/docs/pages/WebGLRenderer.html>.
Varupiltide uuendamiseks pildista `.christmas-world` peatatud vaates laiustel
1440 px (2× pikslitihedus) ja 390 px (3× pikslitihedus), peida enne salvestamist `.christmas-world__controls` ning
teisenda tulemused WebP-vormingusse. Varasem pildipõhine kavand on kohalikus
`output/christmas/previous-image-concept/` kaustas.
Lisa jõulustiilid selektori `.store-directory[data-directory-theme='christmas']`
alla, et teemasid saaks samas eelvaates võrrelda.

## Andmed ja avaldamine

Kohalikus, Gitist välja jäetud `.env.local` failis on avaliku kataloogi laadimiseks
ainult `VITE_SUPABASE_URL` ja `VITE_SUPABASE_PUBLISHABLE_KEY`.
Serverisaladusi pole kujunduse arenduseks vaja. Ühenduseta kasutatakse
olemasolevaid näidispoekaarte. Muuda selle töökataloogi keskkonnaseadeid.

Avalikku kujundust haldab [admini kampaaniavaade](https://poeruum.ee/admin/kaubamaja?view=campaign).
Vali **Jõulud**, **Kohe sees** ja **Salvesta kampaania**. **Väljas** taastab
tavalise Kaubamaja; **Ajastatud** võimaldab määrata alguse ja lõpu Eesti aja järgi.
Avatud Kaubamaja võtab muudatuse üle kuni 30 sekundiga. Lõpuajal taastub tavaline
kujundus automaatselt. Salvestamine ei katkesta pooleliolevat Musta Rähni ostu.

Eelvaade töötab arenduses või avaldatud rakenduses kontrollitud administraatorile
URL-parameetriga `?theme=christmas`. Eelvaade ei salvesta avalikku seadistust ning
tavaline külastaja ei saa URL-parameetriga avalikku kujundust muuta.

Enne rakenduse avaldamist rakenda migratsioon
`202612050001_directory_campaign_themes.sql`. See jätab senise kampaania valituks
ning lisab jõulud väljalülitatuna. Uus rakendus kasutab versioonitud kampaania-RPC-sid;
vana rakendus ei tõlgenda jõulude aktiveerimist Musta Rähni kampaaniana.
Mõlema teema ajastus säilib eraldi, sealhulgas Musta Rähni statistika lõppkuupäev.
Salvestamine kontrollib administraatori õigust ja ühist revisjoninumbrit, et
teises vahekaardis tehtud muudatust kogemata üle ei kirjutataks.

## Kontrollimine

```sh
npm run build:app
npm run test:unit -- src/lib/directoryCampaign.test.ts
npm run test:smoke -- e2e/directory-hero.e2e.ts e2e/directory-campaign.e2e.ts
```

Vaata jõuluteemat nii arvuti- kui telefonilaiuses ning võrdle tavakujunduse ja
Musta Rähni kampaaniaga. Tee jõuluteema muudatused selles töökataloogis.
