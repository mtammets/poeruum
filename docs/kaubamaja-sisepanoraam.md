# Poeruumi reklaam teise korruse panoraamil

Ülemise korruse siseklaasil mängib 72-sekundiline helita kava, milles vahelduvad kolm 24-sekundilist osa.

1. **Poeruumi brändireklaam.** Suured tähed avanevad, koonduvad ja liiguvad vastassuundadest kokku; logo kasvab ning selle ümarast ruudust tekivad avanevad raamid. Sõnumid on „RUUM”, „ON SINU”, „AVA OMA” ja „POERUUM.EE”. Iga sõnumi järel on loetav hoidmishetk.
2. **Poe avamise lugu.** Rohelised fassaadipaneelid avanevad ning paljastavad päris 3D-geomeetriast renderdatud poeruumid. Kaamera liigub lähemale ja külgsuunas; põrandaplaadid, laeribid, varjud ning eri sügavustel vitriinid loovad perspektiivi. Sisustus liigub tagaseinast esiplaanile ja klaasuksed avanevad vaataja poole. Kaupluste mõõtkava järgib ülemise korruse klaasipinda. Näidisvitriinides on rõivad, keraamika ja disainiesemed; sildid „SINU IDEE”, „SINU LUGU”, „SINU STIIL” ja „SINU POOD” kuuluvad reklaami. Põhisõnum on „SIIN ON SINU POE KOHT”, lõpus „AVA OMA” ja „POERUUM.EE”.
3. **Öine linnapanoraam.** Originaalne stiliseeritud linnavaade kasutab kolme eri kaugusel hoonerida, aeglast vaate nihkumist, sooja aknavalgust ja liikuvaid autotulesid. See osa on tekstita ega kujuta konkreetset päris linna.

LED-i kujutatud poed on reklaamigraafika. Kaubamaja tegelikku ruumiplaani või poodide kataloogi ei muudeta.

## Kujunduse lähtekohad

- [DIA — Nike Statement House](https://dia.tv/project/nike-statement-house/): brändi ideest lähtuv suuremõõtmeline liikuv tüpograafia. Nike'i liikumine lähtub korvpallist; Poeruumi originaallahendus ruumi avamisest.
- [Studio Dumbar — DEMO 2025](https://studiodumbar.com/work/demo-2025): logo ja tüpograafia on liikuva identiteedi keskmes ning kujundused arvestavad ekraanide erimõõtmeid.
- [BUCK — Spotify Summer Campaign](https://www.buck.co/work/spotify-summer-campaign): ühise brändikeelega animatsioonid ja eraldi ülilaiale pinnale kujundatud tööd.

Need on disainipõhimõtete viited. Nende kampaaniate pilte, fonte ega filme Poeruumi reklaamis ei kasutata.

Reklaami värvid ja logogeomeetria tulevad olemasolevast `totem-campaign.js`-ist: roheline `#265f43`, kollane `#e5f25a`, soe valge `#eeefea`. Kollane on logo ja liikuvate aktsentide värv. Tüpograafia kasutab projektis olemasolevat Archivo kirja. Logo jääb oma õigetes toonides ka suurendamisel.

## Paigutus

Panoraam järgib `building-plan.json`-i tegelikku ülemise korruse välispiiri: 72 klaasiosa, 24 seinasegmenti ja ümbermõõt 246,6 stseeniühikut. See hõlmab esifassaadi, kohvikut ning kõiki tiibu. LED-kihi alumine serv on 5,565 ja ülemine 11,315, klaasi kogu kõrguses. Kiht asub klaasist 0,12 ühikut sissepoole ning on nähtav seest.

`interior-panorama-layout.js` järjestab ühendatud hoone piirjoone. Ühine pildikoordinaat jätkub läbi kumerate ja nõgusate nurkade. Ühel joonel olevad seinasegmendid liidetakse reklaami komponeerimisel suuremateks tervikuteks: igasse klaasruutu ei paigutata eraldi plakatit. Lühikestel külgedel on logo, pikematel terviklik sõnum. Esifassaadi alumised tekstid ja väike logo paiknevad olemasoleva ümmarguse sissepääsumärgi kõrval, et märk neid ei kataks.

LED-punktide vahed on läbipaistvad ning tumedad pildialad peaaegu läbipaistvad. Heledates kohtades on keskmine katvus alla 40%. Poed, käiguteed, trepid, lift, kohvik ja kaamerad säilitavad oma asukoha. Väljapoole suunatud fassaadiekraan näitab endiselt jõulufilmi.

## Taasesitus ja koormus

Panoraam kasutab ühte ühendatud geomeetriat (144 kolmnurka), ühte videotekstuuri ja ühte joonistuskäsku. Tähtede, logo ja ruumiliste poodide animatsioon renderdatakse valmis faili; seda ei arvutata külastaja seadmes uuesti.

`poeruum-panorama-v3.mp4` on 72 sekundit, 30 FPS, H.264 High Level 3.1, ilma helirajata. Faili maht on 10 373 559 baiti; koos posteriga 10,04 MiB. Poeosa renderdatakse Three.js abil nelja eri sisustusega ruumist. Tekste, perspektiivi ja klaasi läbipaistvust kontrollitakse tegelikus 3D-vaates. Loogiline 6144 × 144 panoraam on pakitud kaheksa osana 1544 × 592 atlasfaili. Kahe piksli servavarud väldivad filtreerimise õmblusi. Pildi proportsioonid lähtuvad hoone tegelikust ümbermõõdust ja klaasi kõrgusest.

LED-punktivõrk arvestab pikslisuurust mõlemal teljel. Kui üksikute punktide jaoks jääb alla ligikaudu 2,4 ekraanipiksli, asendub võrk ühtlase 45,4% pindalaga katvusega. Lähivaates ilmuvad lahutatavad punktid sujuvalt tagasi. Sama kuvamisviisi kasutab välisfassaadi LED. Vähendatud videopildi peeni jooni silub nelja ruumilise proovi filter; iga proov kaardistatakse eraldi atlasruutu, mistõttu kõrvuti pakitud pildiosad ei segune.

Ruumilise poeosa ajal kasutatakse väiksemat helendust ja tugevamat LED-punktide katvust, et heledad seinad ei põleks valgeks ning tumedam ruumisügavus säiliks. Punktide vahed on endiselt läbipaistvad.

Video laetakse esimesel nähtaval sisevaatel. Taasesitus peatub väliskaadrites, panoraami puudumisel kaadrist, peidetud lehel, lehelt välja keritud live-vaates ja pausile pandud vaates. Vähendatud liikumise eelistuse või videovea korral kuvatakse tervikliku sõnumiga poster.

`mall-led-view.js` eristab sise- ja väliskaadreid ka kõrge üldvaate puhul, kus kaamera asub füüsiliselt esiklaasist väljaspool. Üldvaate sisu kuulub sellegipoolest sisemusele. Nii ei käivitu korraga kaks LED-videot ega kata väljapoole mõeldud jõulufilm siseüldkaadrit. Külastaja välissisenemise kaader kuulub välisvaatesse.

Versioonitud MP4 toetab serveris baitvahemikke (`206`), `HEAD`- ja tingimuslikke päringuid ning aastast brauserivahemälu. Korduvad silmused kasutavad sama faili. Avaldatud faili muutmisel tuleb versiooninumbrit tõsta. Siiruse helirada, ajastust ja juhtimist reklaam ei muuda.

## Taastootmine ja kontrollid

Käivita arendusserver ning `npm run render:mall-panorama`. Vajalikud on Playwrighti Chrome ja H.264 toega FFmpeg. `MALL_ORIGIN` muudab arendusserveri aadressi; `--samples` loob näidiskaadrid ja posteri. Kujunduse lähtekood on `scripts/visuals/interior-brand.mjs`, `scripts/visuals/interior-stories.mjs` ja `scripts/visuals/interior-shops-3d.mjs`, atlase parameetrid `interior-panorama-media.js`. Hoone piirjoone muutmisel renderda sisu uue plaani järgi.

`npm run test:mall-panorama` kontrollib kõiki klaase, kõrguseid, sissepoole asetust ja katkematut piirjoont nii tegeliku hoone kui ka 0, 6, 20 ja 60 poe paigutustes. Alla 0,00001 ühiku pikkused ümardusjäägid jäetakse välja.

`node scripts/check-interior-panorama.mjs` kontrollib video ja tekstuuri kaadrite uuenemist, pausi, vähendatud liikumist, ekraanilt välja kerimist ning kohviku-, esi-, külg-, üld- ja välisvaadet. Kontroll seekib eraldi poetänava, kutse ja linnavaate osasse ning salvestab ekraanipildid. Siseüldkaadri kontroll kinnitab, et fassaadifilm ei mängi samal ajal. `PANORAMA_PROFILE=phone` ja `tablet` kasutavad WebKiti seadmeprofiile; need ei asenda katset füüsilise telefoni või tahvliga.

Pi mõõtmised, paigalduse failikontroll ja varukoopia asukoht salvestatakse kohaliku Pi-projekti `output/led-stability-20261215/` kausta. Test kasutab otse CDP-d, et jätta taustal mängiva raadio nähtavus ja fookus muutmata. Pi tavavaade taastatakse pärast mõõtmist.

`node scripts/check-led-stability.mjs` reprodutseerib vana punktivõrgu ajalise väreluse GPU-l nelja eri kauguse ja vaatenurga korral. Test nihutab staatilise sisu ees võrku 60 faasi võrra: vana kuvamisviisi piksliheleduse RMS-kõikumine on 6,8–33,5%, uus kaugvaade jääb samas katses muutumatuks. Lähivaate kontroll kinnitab, et eristatavad LED-punktid ja läbipaistvus säilivad. See mõõdab punktivõrgu värelust eraldi video liikumisest ja seadme kaadrisagedusest.
