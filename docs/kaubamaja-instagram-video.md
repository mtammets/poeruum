# Poeruum KAUBAMAJA — kaubamaja elu, versioon 21

25-sekundiline helita Reels olemasolevast kaubamajast. Välisilme,
poed, ostlejad, sise-LEDi algupärane visuaalprogramm ja kohvik moodustavad
ühe terviku. Plaanid vahelduvad avarast ruumist poefassaadide ja lühikese
kohvidetailini. Üksiku toote või lifti ümber eraldi peatükki ei ole.

| Aeg | Plaan | Seos tervikuga |
| --- | --- | --- |
| 0–2,8 s | Liikuv välisvaade | Maja ja sissepääs annavad sihtkoha. |
| 2,8–5,3 s | Moreamoreceramicsi fassaad | Üks klient liigub väljapaneku teise külje juurde, teine näitab kaaslasele keraamilisi esemeid. Kohvik jääb korrus kõrgemale. |
| 5,3–7,8 s | Wuuliku esine | Üks klient väljub poest, teine vahetab vaatamiskohta ja uurib väljapanekut. |
| 7,8–10,8 s | Kõrgem diagonaalne aatriumivaade | Poodidest avaneb keskuse tervik: infolaud, korrused, eskalaatorid ja lift. |
| 10,8–13,6 s | Aatriumi vastassuunaline galerii- ja LED-vaade | Algupärane sise-LED, korruste sügavus ja sama maja elu teise nurga alt. |
| 13,6–15,5 s | By Riibergi vaateaken | Klient väljub läbi poeukse ja jätkab mööda aatriumi. Eskalaator ja ülemine galerii seovad tegevuse keskusega. |
| 15,5–17,1 s | Kohvik galerii ääres | Lauad, külalised ja arhitektuur tutvustavad järgmise tegevuse kohta. |
| 17,1–18,5 s | Kohvimasin | Kaks päriselt voolavat kohvijuga ja täituv tass. |
| 18,5–21,4 s | Kohvi üleandmine | Alustatud tegevus jõuab nähtava lõpuni. |
| 21,4–25 s | Eemalduv maja välisvaade | Algupärane animeeritud logo jääb liikuva maja peale. |

Kaamera liigub iga plaani algusest lõpuni. Võtete vahel on puhtad lõiked,
mitte kujuteldav ühenduslend. Objektiiv võtte sees ei muutu. Native tegevus
toimub normaalkiirusel; montaaž lõikab kohvivalmistamise ja üleandmise
vahelt ettevalmistuse välja. Kogupikkus jääb täpselt 750 kaadriks.

Maja, materjalid, valgustus, taevas ja säritus 0,78 pärinevad olemasolevast
stseenist. Sise-LED kasutab muutmata programmi `poeruum-interior-v7`.
Poefrontide kaadrites jäävad tooted kaupluse loomuliku väljapaneku osaks.
URGITSi poodi reklaamplaanina ei kasutata.

20 külastajal on oma riietus, kõnnak, tempo, sihtkoht ja tegevus. Kohad ja
ostusoovid seatakse enne võtet; filmi ajal kasutatakse maja päris
liikumis- ja vältimissüsteemi. Poevõtetes on ajastatud erinevad tegevused. Keraamikapoe osutav žest
algab ja lõpeb plaani sees ning pilk pöördub kaaslase poole. Wuuliku ja
Riibergi klientide kõnd jätkub pärast ukse läbimist; kaamera näeb tegevust
poe ja aatriumi osana. Kõik liikumisteed läbivad sama põrgete vältimise
ning jalatöö süsteemi nagu ülejäänud külastajad. Alles on varasemad jalgade, ajalehe, tassi ja kohvi
üleandmise parandused.

Lõpulogo tuleb algupärasest katusegraafikast. Animatsioon kestab 1,35 s,
täielik logo on liikuva video peal 2,25 s. Lisatiitreid, ühevärvilist
lõppkaarti ega heli pole.

## Eksport ja kontroll

Väljund: `output/kaubamaja-instagram-v21/poeruum-kaubamaja-instagram.mp4`.
1080 × 1920, 30 fps, H.264, 25 s, null helivoogu. Renderdus kasutab
MSAA-d ja kaheksat ajalist proovi iga kaadri 1/60 s säriajas.

Enne lõppfaili vaadatakse läbi võtete algused, keskosad ja lõpud ning
proovimontaaž. Kaamera liikumist kontrollitakse päris geomeetria vastu
1500 prooviga ja 12 cm varuga. Lõppfail dekodeeritakse tervikuna.
Tegevuste kontroll hõlmab poodide külastajaid, LEDi algupärast programmi,
kohvi voolamist ja lõpetatud üleandmist ning nähtavate jalakäijate vahet.

Käsud: `npm run render:mall-reel:preview`,
`node scripts/render-mall-reel.mjs --draft`, `npm run render:mall-reel`.
Montaaži ja liikumise testid: `node --test scripts/test-mall-reel-edit.mjs scripts/test-mall-reel-shopping.mjs`.
Käeliigutused on valikuline `shoppingAction`-poos, mis ei asenda kõndimist,
kohvi üleandmist ega istuva tegelase tegevusi. Poos naaseb sujuvalt puhkeasendisse.
Tegevuste ajastus asub failis `scripts/visuals/mall-reel-shopping.mjs`.
Kontrolli tegelikud tulemused on väljundkausta `delivery-report.json`,
`edit-review.json` ja `visual-review.json` failides. Kasutatud muudetud
lähtefailide koopia on samas kaustas `source/` all.
