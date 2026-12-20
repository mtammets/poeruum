# Poeruumi totemireklaam

15.12.2026: „Avanev ruum”. Kivivalge põhja peal on tumeroheline Archivo 650
kiri. Vahelduvad täpsed sõnumid „RUUM ON SINU” ja „AVA OMA”; POERUUM.EE
püsib samas kohas ja nähtav ka sõnumi vahetumise ajal.

Logo kujundid pärinevad `src/Brand.tsx` failist. Roheline on #265f43 ja
kollane #e5f25a. Need on olemasoleva Poeruumi brändi värvid; kollast
reklaami põhjal ega sõnumite tekstis ei kasutata.

Kogu tsükkel on 14 sekundit. Iga sõnum on ekraanil 7 sekundit, millest
5,9 sekundit täielikult paigal. Sisseilmumine kestab 0,65 ja väljaminek
0,45 sekundit; kirjad ei ole korraga nähtavad. Tausta servad avanevad
1,6 sekundiga ning logo joon ilmub 1,4 sekundiga. Vähendatud liikumise
seadistuse puhul vahetuvad täielikud plakatid ilma liikumise ja hajumiseta.

## Renderdus ja Pi

Neli senist totemit, kaheksa ekraanipoolt ja üks ühine joonistuskutse.
Paigutusi, totemite mõõtmeid, maju, kaamerat, poode ega helisüsteemi
reklaami jaoks ei muudeta. Reklaam ei kasuta video- ega serverivoogu.

Käivitamisel valmistatakse kolm muutumatut tekstuuri: taust, RGB-kanalitesse
pakitud sõnumid/aadress ja 256 × 256 logo joonistusmask. Animatsioon muudab
ainult GPU materjali parameetreid; tekstuuride versioonid püsivad samad ja
maja staatilisi taustakaadreid reklaami tõttu uuesti ei joonistata.

Pi kasutab kaht 512 × 1049 tekstuuri ja väikest logomaski, kokku ligikaudu
4,35 MiB pakkimata GPU tekstuuriandmeid. Veebis säilib seadme kvaliteediprofiili
plakatilaius, mipmap ja anisotroopne filtreerimine. Pi filtriseadistus säilib.
Andmed ja animatsioon on ühised; `mall-totems.js` säilitab veebiadapteri.

## Kontrollimine

- `npm run test:mall-totems`: sõnumite loetav aeg, tsükli piirid ja vähendatud liikumine.
- `node scripts/check-mall-totems.mjs`: kaheksa ekraanipoolt, tegelikud ruumivaated,
  mõlemad sõnumid, muutumatud tekstuurid/taustavahemälu ja täpsed GPU brändivärvid.
- `TOTEM_PROFILE=phone` ja `TOTEM_PROFILE=tablet`: sama kontroll WebKitis vastava
  seadme mõõtudega. Need on brauseriprofiilid, mitte füüsilise telefoni jõudlustest.
- Varasema Pi paigalduse varukoopia, kontrollsummad, kaadriajad ja kuvatõmmised
  säilivad Poeruumi kohalikus arhiivis
  `../../Poeruum-arhiiv/2026-12-20/raspberry-pi/poeruum-raspberry-pi/output/totem-brand-20261215/`.
