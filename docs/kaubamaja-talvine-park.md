# Talvine park ja saabumisväljak — 16.12.2026

Kasutaja valitud suund on esinduslik talvine park: soe valgus, haljastus ja selged jalgteed. Hoone ees on nüüd lai ühendatud promenaad, sissepääsu teljel eristuv kivisillutis ning mõlemal pool madalad istutusalad. Jalutusring ühendab hoone esi-, külg- ja tagakülje ning kohviku kõrval oleva aia. Lumi jätkub sujuvalt ümbritsevasse maastikku; endine kandiline alusplaat ja selle serva rõhutanud hekk on eemaldatud.

Muudatus on mõlemas kohalikus lähtekoodikoopias ja veebieelvaates. **Pi-le paigaldamata.**

## Paigutus ja viimistlus

- 8 ühendatud jalakäijate teelõiku; peamine saabumistee on 6,4 m lai, pargiring 3 m ning külgühendused 2,6–2,8 m.
- 8 madalat kiviservaga istutusala. Neljal esiväljaku alal on kaarjad puitslatist istmed ja peidetud soe servavalgus.
- 56 uut pargipuud: eri kõrgusega kuused ja raagus kased. Ebakorrapärased puuderühmad seovad aia kaugema metsaga.
- 318 kõrreliste puhmast ja 44 madalat põõsast, mille vahel on kivid ning ebaühtlased lumelaigud.
- 33 madalat pargivalgustit paiknevad teede kõrval. Ristumiskohtades eemaldatakse kõnniteele sattuvad valgustid.
- Lähedased lumehanged madalduvad enne sillutist ja seinu. Olemasolev mägede kuju, õhtutaevas ja aknavaated säilivad.

Istutusalade servad, puude tüved ja kuuskede alumised oksad jäävad jalgteedest eemale. Kõigi praeguste kaameraradade asukohti kontrollitakse uute puude suhtes. Külastajad ja kojamees kasutavad senist liikumisala; uued pargirajad on praegu maastiku osa, ilma täiendava rahvasimulatsioonita.

## Teostus ja koormus

`mall-park-layout.js` määrab teede keskjooned, istutusalad, puud ja valgustid. Sama keskjoont kasutatakse sillutise, servade ja vabade läbipääsude arvutamiseks. Paigutus on deterministlik, nii et kataloogi uuendamine ei liiguta haljastust juhuslikult.

`mall-park.js` koondab taimestiku ja kiviservad staatilisteks geomeetriateks; rajad jagavad üht sillutisetekstuuri. Valguslaigud küpsetatakse olemasolevatesse taustakaadritesse. Uusi varje arvutavaid valgusteid, peegelduskaameraid ega videoid ei lisata. `mall-exterior.js` ühendab pargi esiväljakuga; `mall-landscape.js` loob jätkuva lumepinna ning `mall-landscape-layout.js` paigutab kaugema metsa ebaühtlastesse rühmadesse.

Chrome'i hoone üldvaate kinematograafilise geomeetria mõõt kasvas 208 205 kolmnurgalt 229 739-ni (ligikaudu 10%). Sama vaate taustapuhver on mõlemal juhul 123 163 200 baiti (117,5 MiB). See on geomeetria ja puhvri võrdlus, mitte kaadrisageduse mõõtmine füüsilisel telefonil või Pi-l.

## Kontroll

Veebiprojekti 5 pargitesti ning kohaliku Pi-lähtekoodi 5 pargi-, 2 maastiku- ja 2 kojamehe testi läbisid. Need kontrollivad teede ühendusi ja hoonega lõikumist, taimede ning valgustite vaba ruumi, kaameraradade läbipääsu, paigutuse püsivust ning lume püsimist väljaspool hoonet.

Brauseris on kontrollitud 7 Chrome'i arvutivaadet ja 3 WebKiti telefoniprofiili vaadet: üldplaan, saabumisväljak, kohvikuaken ja välisdroonid. WebGL-i vead puuduvad ning taustapuhver püsib kummagi profiili eelarves. Salvestatud on kaks kaheksasekundilist droonivideot. Telefoniprofiil on emulatsioon.

- `node --test scripts/test-mall-winter-park.mjs`
- `PARK_RECORD=1 node scripts/check-mall-winter-park.mjs`
- `PARK_PROFILE=phone node scripts/check-mall-winter-park.mjs`
- Kohalik Pi-lähtekood: `node --test tests/winter-park.test.mjs tests/landscape.test.mjs tests/caretaker.test.mjs`

[Enne–pärast võrdlus ja videod](../output/winter-park-20261216/review.html). Tõendid ja varasemad lähtefailid asuvad kaustas `output/winter-park-20261216/`.
