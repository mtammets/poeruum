# Katuse ja LED-lae audit · 16.12.2026

Katus, ülakorruse aknapostid ja LED-lae materjalid kasutavad nüüd ühist arhitektuurset jaotust. Muudatus on mõlemas kohalikus lähtekoodikoopias ja [veebieelvaates](http://kaubamaja.localhost:5177/?theme=default&mall=3d). Pi-le ei ole seda paigaldatud.

[Enne–pärast võrdlus](../output/roof-led-20261216/comparison.html) · [Katuse plaan](../output/roof-led-20261216/roof-plan.svg) · [Kõik kontrollvaated](../output/roof-led-20261216/after/review.html)

## Miks senine lagi mõjus juhuslikuna

| Koht | Leitud põhjus | Muudatus |
| --- | --- | --- |
| Põhikatuse ja tiibade ühendused | Hoone ühendatud jalajälg jagati üheksaks arvutuslikuks ristkülikuks. Iga ristkülik alustas oma kuni 4,8 m sammuga raamivõrku. Osade jaotus muutus kohtades, kus hoone välispiir astus vaid 2 või 8 cm. | Jalajälg määrab ainult katuse välispiiri. Talad järgivad läbivaid telgi ega alusta arvutusliku tüki serval uut võrku. |
| Talastiku loetavus | Põhitalad ja klaasiliistud olid sisuliselt ühe jämedusega; kattuvad servad tekitasid kohati paralleelribasid. | Põhitaladel, servataladel ja peenematel klaasijaotustel on eristatav ristlõige. Sama tasandi ristumised ühendatakse üheks pinnaks ja peenemad liikmed lõpevad põhitalade juures. |
| Akende liitumine katusega | Ülemised aknapostid kasutasid eraldi kuni 3,8 m jaotust. Samal sirgel olnud poepiirid alustasid uut aknajaotust. | Sirged seinasegmendid liidetakse viimistluse jaoks kokku; aknapostid kasutavad vastava katuseosa telgi. Seinapealse eraldi katteprofiili ülesande täidab katuse servatala. |
| Kohviku kaldkatuse esiserv | Kaldkatuse neli võrdset laiust ei kattunud põhikatuse jaotusega. Liitumisel kohtusid eraldi katuse- ja seinaprofiilid. | Kaldkatuse sarikad jätkavad põhikatuse telgi; ees on üks ühine ühendustala. Katuse kõrgused ja kalle säilivad. |
| Hele LED-kassettlagi | Kujutisse oli joonistatud oma 2,4 × 2,4 m kassettide, süvendite ja liistude võrk. Selle servad ei langenud päris raamidega kokku. | Iga päris klaasiväli saab ühe pehme valgusvälja. Kujutises ei ole täiendavaid raamijooni. |
| Puiduvaade ja animatsioon | Laudade mustad ühendused ning 0,4 m avamisribad tekitasid veel ühe suunava mustri. | Puit on pideva peene süüga materjal; avamine ja sulgemine järgib tegelikke katusevälju. |

## Uue katuse ehitusloogika

Sissepääsu olemasolevad postiteljed määravad keskosa jaotuse. Need jätkuvad läbi aatriumi ja tiibade. Tiibades on tavapärane klaasijaotus 4,25 m, pikisuunas 4,2 m; keskosa arvestab hoone seniseid avasid. Katuse servas lõpeb väli tegeliku välisseinaga. Kohviku kaldpinnal on samad pikisuunalised sarikateljed ja kolm võrdset ristivahet.

Põhitala ristlõige on 0,18 × 0,32 stseeniühikut, servatala laius 0,24 ja peenema klaasijaotuse ristlõige 0,06 × 0,14. Ristumisel ei ladustata mitut tervet tala üksteise sisse: põhivõrk moodustatakse ühendatud ristkülikutest ning teisest järgust liistud lõigatakse selle järgi. Väikesed välispiiri astmed sulguvad servaprofiilis.

Põhikatuse klaasi kõrgus on 11,58, LED asub sellest 0,005 allpool. Paneeli ja raamiprofiili vahele jääb 0,008 laiune vuuk. Katuse servatala katab aknaklaasi ülaserva; aknapostid ulatuvad tala sisse. Kohviku katuse lähtejoon on ees endiselt 11,45 ja taga 15,25. Kaldklaaside nurgad järgivad sama tasapinda kui sarikad.

Praeguse hoone madala katuse pindala on 2203,026 stseeniühikut². Sellel on 146 arhitektuurset välja, mis esitatakse ebakorrapäraste servade tõttu 156 ristkülikulise klaasi- ja LED-fragmendina. Ühe välja kõik fragmendid jagavad sama kujutise koordinaadistikku: triangulatsioon ei tekita uut nähtavat liidet. Kohviku kaldkatusel on 15 selget klaasipaneeli. Seal LED-i ei ole.

Need mõõdud kirjeldavad 3D-stseeni konstruktsiooni ja liiteid; hoone koormusarvutust see töö ei sisaldanud.

## LED ja visuaalne rahu

Puiduvaate süü jätkub üle katuse ilma eraldi laudade servadeta. Heleda vaate pehme toonigradient mahub igasse päris välja. Päeva- ja õhtutaevas jäävad üheks pidevaks pildiks, mis arvestab vaatamissuunda; kõik vaated lõigatakse samade klaasiavade järgi.

Materjalide ilmumine hajutab tegelikke välju. Klaas ei saa animatsiooni käigus uut ruudustikku. Kustunud LED-i korral jäävad nähtavale üksnes hoone raamid, klaas, taevas ja lumi.

GPU-kontrollis jäi aktiivse pildi taga nähtavaks 56,47–67,45% musta ja valge võrdlustausta erinevusest; kustunud LED andis 100%. Päris raamide kontrollpikslid olid igas materjalivaates identsed kustunud ekraani raamidega. Heleda välja sisemistes skaneeringutes oli suurim naaberproovide erinevus 1/255, ilma täiendava terava raamijoonega. Chrome ja WebKit andsid samad tulemused.

LED kasutab endiselt ühte joonistuskäsku, kolme väikest materjalitekstuuri ja null videodekoodrit. LED-geomeetria on praeguses majas 312 kolmnurka. Katuse raamid jäävad staatilise hoone geomeetria hulka. Ühine sisekava, puhkeaeg, heli, kaameramontaaž ja külastajate liikumine on säilinud.

## Kontrollid ja failid

- Veebikoopia 25 testi: katuse võrgu sõltumatus arvutuslikust tükeldusest, raamide ja klaasi kattumatus, talade lõppemine välispiiril, aknapostide ja sarikate joondus, kaldklaas, lume kõrgus, hoone ruumiplaan, siseviimistlus ning LED-i puhkeaeg.
- Kohaliku Pi-projekti 28 testi: sama katusekontroll koos ülakorruse välisseinte sulgumise, liikumisteede, poodide lagede ja siseviimistluse kontrollidega.
- Chrome'i 19 vaadet: katuse plaan, aatrium, kohviku liitumine, kaldkatus ning põhja-, ida- ja läänetiib. Viis LED-režiimi kontrollitud.
- WebKiti telefoniprofiil: aatriumi viis LED-režiimi, kohviku liitumine ja kaldkatus. See on brauseriprofiili kontroll, mitte füüsilise telefoni mõõtmine.
- Mõlemas brauserimootoris eraldi tegeliku shader'i pikslitest: läbipaistvus, raamide puutumatus, heleda välja sujuvus ja GPU vigade puudumine.

Varasem Pi-projekti puhkeaja test eeldas aeglasema hajumise piirväärtust. Testi piir on nüüd seotud juba olemas olnud 3-sekundilise hajumisega; puhkeaja käitusfaili ega ajastust ei muudetud.

Põhifailid: `mall-roof-layout.js`, `mall-upper-architecture.js`, `mall-upper-level.js`, `mall-ceiling-layout.js`, `mall-ceiling.js` ja `mall-ceiling-textures.js`. Sama muudatus asub veebiprojekti `public/kaubamaja3d/atrium/` ning kohaliku Pi-projekti `public/atrium/` all.

Korratav geomeetriakontroll: `npm run test:mall-roof`. Visuaalne kontroll: `node scripts/check-mall-roof.mjs after`; telefoniprofiil: `ROOF_PROFILE=phone node scripts/check-mall-roof.mjs after-phone`. Aruanded, pildid ja tööeelsed lähtekoodikoopiad asuvad `output/roof-led-20261216/`. Pi jõudlust ja paigaldust selle töö käigus ei testitud ega muudetud.
