# Kaubamaja lift — 15.12.2026

Klaaslift ühendab aatriumi ja ülemist galeriid eskalaatorite kõrval. Tume raam,
messingdetailid ja klaaskabiin kasutavad olemasoleva maja värve. Automaatne
kaamera saab näidata kogu šahti nii horisontaalses kui vertikaalses kaadris.

Osa olemasolevaid külastajaid valib kohvikusse või galeriile minnes lifti.
Täis ooteala korral valitakse eskalaator. Kabiin teenindab üht inimest korraga,
korruse ootealal on kaks kohta ning saabunud kutsed teenindatakse järjekorras.
Inimene kõnnib avatud ustest sisse, sõidab suletud ustega ja kõnnib teisel
korrusel välja. Sõidu ajal tehtud poevalik täidetakse pärast ohutut tagasisõitu.
Ootel kutse saab tühistada. Tühjas majas lift uusi külastajaid ei tekita.

Maja kontrollitud põhiplaan säilib. Infoleti mõlemad külgkoridorid, poodide
asukohad, seinad ja senised põrandad jäid samaks. Ülemisele korrusele lisandus
ainult 2,6 × 2,2 stseeniühiku suurune ühendusplatvorm koos piiretega. Uste ees
on piirdes läbipääs; suletud korruseuksed eraldavad galeriid šahtist.
`scripts/assert-mall-geometry.mjs` võrdleb seda piiratud muudatust varasema
auditeeritud põhiplaaniga, mitte uue tervikuna üle kirjutatud näidisega.

Šaht kuulub ette renderdatud arhitektuuri. Liikuv kabiin ning kõigi uste
raamid ja klaasid lisavad kokku neli joonistuskutset. Puuduvad täiendavad
dünaamilised varjud, peegelduskaamerad ja valgusallikad. Pi renderduspiirid ning
veebi eraldi kvaliteediprofiilid säilivad. Heli ja Siiruse ühendust ei muudeta.

Kontrollid:

- Simulatsiooni testid kontrollivad katkematut edasi-tagasi liikumist, suletud
  uksi sõidu ajal, poodi suunamist, kutse tühistamist, kataloogi uuendust,
  segaliiklust eskalaatoritega ning galeriilt väljumist läbi päris sissepääsu.
- Veebi põhiplaani testid säilitavad kõik senised ruumid, koridorid ja seinad.
- Chrome'i arvutivaade ning WebKiti telefoni- ja tahvliprofiilid läbisid
  täisekraanil sisenemise, sõidu ja tagasituleku. Kabiinis olev külastaja on
  kõigil kõrgustel nähtav ja mahub kaadrisse. JavaScripti vigu ei tekkinud.
- Macis mõõdetud arvutivaade: 2190 × 1369, sõidu ajal ligikaudu 30 FPS.
  WebKiti telefoniprofiil: 1028 × 1750, ligikaudu 28 FPS; tahvliprofiil:
  1373 × 1966, ligikaudu 29 FPS. Need kaks on brauseri emulatsioonid,
  mitte füüsilise telefoni või tahvli jõudlusmõõtmised.

Korratav brauserikontroll: `node scripts/check-mall-lift.mjs`. Testikülastajad
luuakse ainult kontrollbrauseris. Neid ei saadeta analüütikasse ega live API-sse.
Automaattestid: `npm run test:mall-lift` ja `npm run test:mall-building`.

Kasutusest eemaldatud Pi lähtekood säilib Poeruumi kohalikus arhiivis
`../../Poeruum-arhiiv/2026-12-20/raspberry-pi/poeruum-raspberry-pi/public/atrium/`.
Veebi `mall-layout.js` säilitab fikseeritud majaplaani toe ning `mall.js` ja
`mall-interior.js` säilitavad veebi andmeühenduse ja kvaliteedilahenduse.
`mall-people.js` ja `mall-lift.js` kasutavad veebis Three.js-i suhtelist
imporditeed. Neid faile ei tohi Pi versiooniga tervikuna üle kirjutada.
