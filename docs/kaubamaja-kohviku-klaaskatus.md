# Kohviku klaaskatus

Kohviku kohal on hoone senise katusejoonega liituv kaldus klaaskatus. Esiserva kõrgus on 11,45 ja tagaserv 15,25 stseeniühikut; kohviku põrand asub kõrgusel 5,85. Ruumi vaba kõrgus suureneb eest taha 5,6 meetrilt 9,4 meetrini. Tagasein tõuseb üle põhikatuse 3,8 meetrit ning lai, madal maht järgib maja proportsioone.

Klaaspinnad ja tumerohelised raamid järgivad katuse kallet. Läänepoolne aknasein algab ülakorruse põrandalt; naabertiibadega liitumisel algab kõrgem klaasosa nende katusejoonelt. Raamid on tumerohelised ja postide olemasolevad messingdetailid seovad need hoone viimistlusega. Kohvikulaudade kohal on vaba ruum: rippvalgustid, riputusvardad, ühine kandetala ja lampide kohtvalgus on eemaldatud. Tagumise välisnurga 0,24 m² sulgemine joondab selle sama aknajoonega.

Madal klaaskatus ja selle LED-paneelid lõigatakse kohviku kõrgema osa alt välja. Kitsad vuugid, kuhu klaaspaneeli ei mahu, sulgeb raam. Klaasi ja LED-i servad jätavad laiema liitetala vabaks. Kõik ülakorruse klaasid liidetakse ühte geomeetriasse, sealhulgas kalde järgi lõigatud külgpaneelid; lisajoonistuskäsku ei teki. Staatilised raamid jäävad tavapärasesse taustavahemällu.

Maastiku mäed, puud, mets ja taevas on tööeelsed. Lumesaju alumine piir arvestab uut katust ja tuule liikumisulatust, et lumi ei sajaks kohvikusse. Uus üldvaade `scenery:cafe-atrium` näitab kohvikut ja aknaid. Olemasolevad väliskaadrid, kohvikulauad, teeninduslett ja külastajate teekonnad säilivad.

Paigutus ja kõrgused on failis `public/kaubamaja3d/atrium/mall-cafe-atrium.js`. Katust ehitab `mall-upper-architecture.js`, seinu `mall-upper-level.js`, klaasi ühendab `mall-interior.js`. `mall-cafe-shots.js` määrab uue kaamera.

Kontrollid: `node --test scripts/test-cafe-atrium.mjs scripts/test-mall-ceiling.mjs scripts/test-mall-building.mjs`. Need katavad katuse liitumise, klaaspaneelide geomeetria, vana LED-lae eemaldamise kõrgema ruumi alt, välise lume ning senised ruumid ja liikumisteed. Kohaliku Pi-projekti visuaalsed kontrollid, paigaldus ja seadmel tehtud mõõtmised on kaustas `output/cafe-glass-atrium-20261216/`.

16.12.2026 kohaliku katuseauditi järel kasutavad kaldkatuse sarikad põhikatusega ühiseid telgi ja esiservas ühte ühendustala. Klaas jaguneb 15 paneeliks, kõrgused ja kalle säilivad. [Katuse ja LED-i audit](kaubamaja-katuse-ja-led-lae-audit.md). See hilisem muudatus ei ole Pi-le paigaldatud.
