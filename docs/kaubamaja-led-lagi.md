# Läbipaistev LED-klaaslagi

Kaubamaja lagi kasutab sama läbipaistvat LED-pinda nagu teise korruse aknad. Kogu ülemise korruse katusepind on klaas: aatrium, kohvik ja kõik kolm tiiba. Varasemad heledad ripppaneelid ja nende valgusribad on eemaldatud. Klaasi taga ei ole läbipaistmatut katteplaati; taevas ja olemasolev tume katuseraam jäävad nähtavaks.

LED järgib hoone tegelikku välispiiri. Praeguse plaani pindala on 2352,066 stseeniühikut². Kaheksa mittekattuvat ristkülikut moodustavad ühe geomeetria, 16 kolmnurka ja ühe täiendava joonistuskäsu. Kujunduse koordinaadid jätkuvad läbi ühenduskohtade. Alumise korruse kaupluste eraldi laed, poed, koridorid, lift, trepid ja külastajate teekonnad säilivad.

## Sisu ja läbipaistvus

Lagi jagab akende sisepanoraamiga täpselt sama videokaadrit ja taasesitust: Poeruumi reklaam, ruumilised poed ning öine linn. Eraldi laeanimatsiooni, mängijat või helirada ei lisata. Lae jaoks kasutatakse sama materjali, LED-punktide läbipaistvust, heledust ja värelust vähendavat filtrit. Nii video tekstuur kui ka poeosa toonisügavuse parameeter on akende ja lae ühised objektid.

Kitsast panoraamfilmi ei venitata lae ruudukujulisse proportsiooni. Kujundus jätkub üle lae algses füüsilises mõõtkavas ning kordub sügavuse suunas. Lae LED-punktide samm vastab akende omale. Filtreerimine toimub enne korduskoordinaatide mähkimist, et pildiridade ühenduskohad ei väreleks.

Kiht on klaasi all, allapoole suunatud ja läbipaistev; see ei kirjuta sügavuspuhvrisse läbipaistmatut pinda. Kaamera tõstmisel katusest kõrgemale säilib avatud siseüldvaade. Väliskaadrites töötab senine väljapoole suunatud jõuluekraan.

## Taasesitus ja koormus

Lisandub üks pind, kuid uusi videofaile, võrgupäringuid ega videodekoodreid ei lisandu. Ühist filmi mängitakse siis, kui akende või lae LED on nähtaval. See töötab ka kaadris, kus kaamera vaatab otse lakke ja aknad ei ole näha.

Lagi peatub koos live-vaatega pausil, peidetud vahekaardil ja lehelt välja kerimisel. Vähendatud liikumise eelistus kasutab akendega sama posterit. Oleku leiab `__atrium.ceiling` kaudu. Ruumi senist valgustust ja Siiruse taasesitust see muudatus ei muuda.

## Kontroll

`npm run test:mall-ceiling` kontrollib täpset katvust ja kattuvuste puudumist praegusel hoonel ning 0, 6, 20 ja 60 poe paigutustes. Samuti kontrollitakse, et kogu katusepind oleks klaasitud ja LED-i taga ei oleks läbipaistmatut pinda. Olemasolevad hoone testid kaitsevad ruumiplaani ja liikumisteid.

`node scripts/check-mall-ceiling.mjs` kontrollib akende ja lae ühiseid tekstuuriobjekte, läbipaistvust, kõiki kolme videoosa, ainult lakke suunatud kaadrit, pausi, vähendatud liikumist ning ekraanilt välja kerimist. `CEILING_PROFILE=phone` ja `tablet` kasutavad WebKiti seadmeprofiile; need ei asenda füüsilise telefoni või tahvli katset. Tulemused ja ekraanipildid on `output/led-ceiling-transparent/` kaustas.

Pi mõõtmised ja paigalduse varukoopia andmed on Pi-projekti `output/led-ceiling-glass-20261215/` kaustas. Mõõtmiseks kasutatakse otse CDP-d, et jätta taustal mängiva raadio fookus ja nähtavus muutmata. Pärast katset taastatakse tavaline live-vaade.
