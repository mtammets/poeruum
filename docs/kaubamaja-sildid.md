# Kaubamaja poesisendid ja sildid — 15.12.2026

Kõigi poodide sildid kasutavad sama tumerohelist tausta, sooja heledat Archivo
kirja, õhukest metallserva ja tagasihoidlikku valguskuma. Poelogod eemaldati
siltidelt ning nende pilte 3D-stseeni jaoks enam ei laadita. Kaubamaja enda
portaal ja veebilehe päis säilitavad Poeruumi kaubamärgi.

Kõigi 14 poeruumi sildiriba kõrgus on 1,00 senise 1,36 asemel. Ülaserv jääb
kõrgusele 5,32; alaserv tõuseb 4,32 peale ja kirja keskjoon on 4,82.
Esiklaaside ülaserv tõuseb 3,90 pealt 4,26 peale. Klaaside alumine serv,
uste mõõtmed, läbipääsud, põhiplaan ja kaamerad säilivad.

Ühine `mall-shopfront.js` määrab sildi ja klaaside kõrgused. Nurgapoe
sildipinnad arvutatakse päris fassaadisegmentidest, ühendades need üle
ukseava. Moreamoreceramicsi 9,8 ja 7,8 laiused sildipinnad kasutavad sama
kirjasuurust, kuid kummagi tekst on oma pinna keskel. Ukse asukoht ei määra
sildi keskpunkti.

Tekst tsentreeritakse nähtavate tähepikslite järgi nii horisontaalselt kui
vertikaalselt. See ühtlustab ka Chrome'i ja WebKiti erineva tähevahe mõõtmise.
Üherealise kirja suurtähe põhikõrguse ülempiir on 0,52. Pikad mitmesõnalised
nimed jagunevad vajadusel kaheks tasakaalus reaks, mille vahe on 0,10.
Nimeplokk mahub kõrgusesse 0,72 ja külgedele jääb vähemalt 0,36 vaba ruumi.
Täpitähed mahuvad sama ploki sisse. Rasterdus ja mõõtmine toimuvad ainult
stseeni ehitamisel, mitte animatsiooni igas kaadris.

Kontrollitud kuus avatud poodi ja seitse sildipinda: URGITS, Argentum
Estonicum, Krük-Krük, Moreamoreceramics mõlemalt küljelt, Wuulik ning
by riiberg kästööesemed. Viimase nime kirjapilt tuleb kataloogist.
Avamata ruumid kasutavad sama fassaadikõrgust, kuid jäävad nimeta.

Korratav brauserikontroll: `node scripts/check-mall-signs.mjs desktop`,
`phone` või `tablet`. See kontrollib tegelikku tekstipikslite keskpunkti,
servavahesid, sildi ja fassaadi keskpunktide kattumist, nurgapoe kirjasuurust
ning tõstetud klaaside liiteid. Salvestatakse kõigi poodide uksekaadrid ja
üldvaated; arvutiprofiilis ka iga sildi otsevaade. Testiseaded lisatakse
ainult eraldatud kontrollbrauserisse ning live-andmeid ei kirjutata.
Telefoni ja tahvli kontrollid kasutavad WebKiti seadmeprofiile, mitte
füüsilisi seadmeid.

Kasutusest eemaldatud Pi lähtekood säilib Poeruumi kohalikus arhiivis
`../../Poeruum-arhiiv/2026-12-20/raspberry-pi/poeruum-raspberry-pi/public/atrium/`.
Veebi `mall-interior.js` säilitab oma pildikvaliteedi, kaadrivahemälu ja
ressursside teed. `mall-signs.js` erineb Pi versioonist Three.js-i imporditee
poolest. Need muudatused ei vaja heliteenuse taaskäivitamist.
