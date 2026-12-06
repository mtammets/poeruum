# Supabase'i käivitamine

## Raspberry Pi kaubamajavaade

Migratsioonid `202612060001_mall_display.sql` ja `202612060002_mall_scene_presence.sql` lisavad Pi ekraanile piiratud lugemisühenduse. `mall_display_scene(display_token)` tagastab tegelikud avalikud poed, logod, kuni neli tootepilti poe kohta, lõpetamata poodide ehitusjärgu ning viimase 75 sekundi anonüümse kohaloleku. Varasema kliendi puhul kasutatakse kuni 300 viimase 180 sekundi analüütikasündmust. Avaldatud, kuid kataloogist peidetud poode ning lõpetatud peidetud poode ei näidata.

`mall-presence` Edge Function võtab vastu ainult anonüümse külastuse UUID ning poe/toote tunnused. Nähtav leht uuendab kohalolekut iga 20 sekundi järel; poodi või toodet vahetades kohe. Olemasolevad autentimise kontrollid välistavad admini ja poe halduse eelvaate. Server kontrollib HTTPS-päritolu, avaldatud poodi ja toote kuuluvust. `mall_visit_presence` ei ole brauserist loetav ega otse kirjutatav; aegunud read eemaldatakse iga viie minuti järel, säilitades kuni 15 minuti andmed.

Kaubamajast poodi ja tagasi vajutatud link kannab ühekordse anonüümse tunnuse URL-i fragmendis. Fragment ei lähe HTTP-serverile ega referrer'isse ning eemaldatakse sihtlehel kohe. Üle kahe minuti vanust üleandmist ei kasutata. Küpsiseid, localStorage'it, kontoandmeid ega püsivat seadmetunnust ei lisata. Pi saab ainult päevapõhise HMAC-tunnuse, mis ühendab sama teekonna vaated üheks tegelaseks. Eraldi avatud vahelehed ja värske lehelaadimine võivad alustada uut teekonda; see ei ole inimeste isikutuvastus. Jalutamine on mõõdetud lehevahetuse animatsioon, mitte füüsilise asukoha mõõtmine. Oste ega makseid ei järeldata.

Ehitamine kasutab olemasolevat `touch_onboarding_activity` minuti kaupa saadetavat signaali ja tegelikku seadistussammu. Viimase 90 sekundi aktiivsus lõpetamata poes paneb töömehe tegutsema. Uus pood lisab ekraani kaubamajja uue üksuse, olemasolevate poodide asukohad säilivad.

Ligipääs nõuab juhuslikku kuvaluba; ainult SHA-256 räsi asub RLS-iga kaitstud `mall_display_access` tabelis. Pi-le ei väljastata haldus- ega service-role võtit. Loa saab tühistada käsuga `update public.mall_display_access set enabled = false where label = 'appzone-pi HDMI display'`; luba aegub aasta pärast. Pi kohalik server on saadaval ainult loopback-aadressil. Logod ja pildid tulevad ainult projekti avalikust tootepiltide hoidlast.

Paigaldusjärjekord: migratsioonid, `mall-presence`, brauserirakendus, Pi vaade. Mõlemad migratsioonid ja Edge Function paigaldati 6. detsembril 2026. Kontrollid: `src/lib/mallJourney.test.ts`, `e2e/mall-journey.e2e.ts`, `scripts/test-mall-presence.sql` ning Pi projekti liikumis-, privaatsus- ja brauseritestid. SQL-testid käivad tagasipööratavas tehingus, brauseritestide võrk on asendatud; tootmisanalüütikasse fiktiivseid sündmusi ei lisata. Pi lähtekood ja hooldusjuhis asuvad appzone'i projektis `raspberry-pi/poeruum-kaubamaja/`.

## Jagatud seanss ja üleslaadimise õiguste vead

11. oktoobri 2026 tootmislogides õnnestus Krük-Krüki pildi üleslaadimine kell 20.50 Eesti aja järgi. Kell 20.51 toimus põhilehel sama seansi väljalogimine; seejärel saadeti poe alamdomeenilt pildi- ja klienditoe manusepäringud rolliga `anon`, mis tekitas `new row violates row-level security policy` vea. Klienditoe vestluste lugemine sai vastuseks `401`. Poe omanik ja Storage'i õigused olid õiged.

Jagatud autentimise küpsised muutuvad kõigil poe alamdomeenidel, kuid Supabase'i `BroadcastChannel` ei edasta väljalogimise sündmust teisele origin'ile. Brauserirakendus kontrollib nüüd nähtava vahelehe seanssi kord sekundis ning fookuse ja nähtavuse taastumisel. Teises origin'is lõppenud seanss või vahetunud konto laadib vaate uuesti; poe halduse taastamine suunab seansita kasutaja sisselogimisse. Sama konto tokeni värskendamine ei laadi lehte uuesti. Kohalik väljalogimine eemaldab ka mälus hoitud poe muutmisvaate.

Pildid, klienditoe küsimused ja vastused kontrollivad enne saatmist seansi olemasolu. Klienditoe HTTP-vead kuvavad serveri selgituse või `401` korral sisselogimise juhise. Kontrollid asuvad failides `src/lib/authSession.test.ts`, `src/lib/database.test.ts`, `e2e/support.e2e.ts` ja `e2e/platform-auth.e2e.ts` (kahe eri origin'i vahelehe väljalogimine ning uuesti sisselogimine). Parandus vajab brauserirakenduse avaldamist; migratsiooni ega Edge Functioni muudatust pole vaja.

## Müügitingimused ja taganemisavaldused

Müügitingimused asuvad eraldi poe seadetes. Avalik tagastustekst muutub alles eduka „Salvesta” järel; pooleliolev tekst ja tühistatud muudatus ei kuulu automaatsalvestusse. Olemasolev müüja tekst säilib. Sama tingimuste sisu avaneb poe jaluses ja kassas.

„Taganen lepingust” avab sisselogimiseta kahe sammuga avalduse: nimi, tellimust tuvastav teave, kinnituse e-post ja soovi korral tagastatavad tooted. „Kinnitan taganemise” salvestab avalduse koos serveri ajatempliga. Ostja saab ka allalaaditava tekstikoopia. Avaldust saab esitada poe jalusest, isiklikult tellimuse kinnituslehelt ja suletud poe lingilt `/taganemine?store=<slug>`. Tellimuse vanuse järgi taganemisõigust automaatselt ei piirata, sest kättesaamise aeg ja erandid vajavad eraldi hindamist. Avalduse esitamine ei algata tagasimakset.

Migratsioon `202610110002_store_withdrawals.sql` lisab `store_withdrawals` ja eraldi kohustuslike kinnituste järjekorra `withdrawal_email_jobs`. Anonüümne klient ei saa avaldusi lugeda ega otse kirjutada; müüja saab RLS-i kaudu ainult oma poe avaldusi lugeda ja omaniku kontrolliga RPC kaudu ülevaadatuks märkida. `order-withdrawal` kasutab avalikku POST-i, kontrollib sisendit, poe või kinnituslingi olemasolu ja päringupiiranguid (10 päringut / 10 min IP-räsi kohta, 5 / tund kinnituse e-posti kohta). Tellimusega mittesobituv viide jääb müüjale nähtavaks avalduseks; API ei avalda, kas konkreetne tellimus või ostja eksisteerib. Täpse numbri ja ostu e-posti vastavus või privaatne kinnituslink seob avalduse tellimusega.

Avaldus ja kaks kirjajärjekorra rida salvestuvad ühes tehingus. Sama päringu UUID ei tekita uut avaldust. Kiri sisaldab avalduse sisu, nime, kinnituse e-posti ning esitamise kuupäeva ja kellaaega Eesti ajas. Kinnitused lähevad ostjale ja müüja kontaktile sõltumata tavaliste tellimuskirjade lülititest. Kõigepealt proovitakse saata kohe, seejärel proovib olemasolev `poeruum-order-emails` ajastaja uuesti. Täpne kirjasisu külmutatakse enne saatmist; Resendi kordusvõti ja lukustatud töö väldivad topeltkirju. Üle 20 tunni vanune ebaselge saatmiskatse jääb käsitsi kontrolli. `resend-webhook` kinnitab kohaletoimetamise ka kadunud HTTP-vastuse korral; saatmisvead ja tagasipõrkunud kirjad jõuavad kriitilisse veaseiresse. Uue järjekorra viga ei peata olemasolevate arvete ja tellimuskirjade töötlemist.

Paigaldusjärjekord: migratsioon, `order-withdrawal`, uuendatud `order-emails` ja `resend-webhook`, seejärel brauserirakendus koos `server.mjs`-iga. Uusi saladusi pole vaja. Kontrollid: `npm run test:withdrawals`, `npm run test:withdrawal-edge`, `npm run test:order-email-edge`, tootmisserveri marsruutide testid ja vastavad Playwrighti testid. Testid kasutavad kohalikke tagasipööratavaid tehinguid või asendatud võrgupäringuid; päriskirju ei saadeta.

Migratsioon ning `order-withdrawal` v1, `order-emails` v11 ja `resend-webhook` v77 paigaldati tootmises 11. oktoobril 2026. Kontrolliti RLS-i, keelatud anonüümset lugemist ja otsest kirjutamist, serveri RPC õigusi, aktiivset kirjajärjekorra ajastajat, CORS-i (`200`), vigase avalduse tõrjumist (`400`) ning kirjataustatöö autentimist (`401`). Urgitsa makseolek jäi `connected`; kontroll ei loonud ühtegi pärisavaldust ega saatnud testkirju. Konto eemaldamisel kustuvad avaldused koos kirjajärjekorra koopiatega; tellimusega seotud avaldus järgib ka tellimuse kustutamist. Uus brauserivaade ja suletud poe lingi renderdus on kohalikus rakenduses ning vajavad avalikus veebis eraldi avaldamist.

## Müüja andmete turvaline muutmine

Müüja seadetes on kinnitatud andmed lugemisvaates. „Muuda müüja andmeid” avab kohaliku mustandi; „Kinnita ja salvesta” kontrollib ning salvestab tervikliku muudatuse. Mustand ei kuulu seadete automaatsalvestusse. Ühendatud Stripe’i kontoga poe müüjatüübi ja registrikoodi vahetus vajab eraldi toe menetlust. Nime muutmisel peab Stripe tagastama kattuva nime ning ettevõtte puhul ka registrikoodi; konto peab olema makseteks valmis. Kontakt- ja käibemaksuandmete muutmine ei kirjuta Stripe’i kontot ümber ega käivita uut isikutuvastust.

Migratsioon `202610110001_guard_seller_settings.sql` kaitseb ühendatud müüja identiteeti ja käibemaksuandmeid brauseri otseste PATCH-päringute eest. Varem täielikke müüjaandmeid ei saa salvestada puudulikuks. `store-seller-details` (`verify_jwt = false`, kasutaja kontrollitakse funktsioonis) kontrollib omanikku ja sisendit, teeb vajadusel kirjutusteta Stripe’i päringu ning kutsub ainult serverile lubatud `save_store_seller_details` funktsiooni. Andmebaas lukustab poe rea, võrdleb avamisel loetud müüjaandmeid ja Stripe’i ühendust ning salvestab kinnitatud nime koos uue maksete vastavuskontrolliga ühe tehinguna. Veaga muudatus jätab senise oleku alles. Teised poeseaded säilivad.

Migratsioon ja funktsioon paigaldati tootmises 11. oktoobril 2026. Kontrolliti migratsiooni, aktiivset päästikut, RPC õigusi, anonüümse päringu tõrjumist ning Urgitsa aktiivset maksete olekut. Stripe’i konto andmeid ei muudetud. Brauserirakenduse uus muutmisvaade vajab avalikus poes kasutamiseks eraldi avaldamist; kohalik arendus kasutab juba uut teenust.

Kontrollid: `npm run test:seller-settings`, `npm run test:seller-settings-edge` ning müüja andmete Playwrighti testid failis `e2e/platform-auth.e2e.ts`. Andmebaasitestid töötavad ainult kohalikus tagasipööratavas tehingus; Edge-testid kasutavad võrgupäringute asendusi.

## Tellimuse saaja telefon

Migratsioon `202610070004_order_customer_phone.sql` lisab tellimusele `customer_phone` välja. `prepare_stripe_checkout` salvestab numbri koos esimese maksekatsega; korduskatse säilitab algse numbri. Migratsioon taastab numbrid säilinud `stripe_checkout_attempts` metaandmetest, jättes kustutatud poed puutumata. Konto kustutamisel eemaldatakse telefon koos teiste kontaktandmetega. `stripe-store-checkout` nõuab telefoninumbrit ka serveris. Tellimuskaart kuvab numbri helistamislingina või puudumisel „Telefon puudub”.

Migratsioon ja `stripe-store-checkout` versioon 82 paigaldati tootmises 7. oktoobril 2026. Kahe varasema tasutud tellimuse numbrid taastati Stripe’i Checkout Sessioni metaandmetest pärast tellimuse, poe, makserežiimi, summa ja makseoleku vastavuse kontrolli. Kontrolliti migratsiooni registrit, andmebaasifunktsioone, tellimuste API kaudu tagastatavaid numbreid ning puuduva telefoni tõrjumist avalikus maksefunktsioonis (`400`). Kohalik migratsioonitest `scripts/test-order-customer-phone.mjs` katab ajaloo taastamise, uue maksekatse, korduskatse ja konto kustutamise. Brauserirakenduse muudatus vajab avalikus poes kasutamiseks eraldi avaldamist; kohalik muudetud tellimusvaade saab numbrid juba serverist lugeda.

## Kaupmehe poe statistika

Kaupmehe tööriistariba graafikunupp avab poe omaniku 7 või 30 päeva ülevaate: külastused, tasutud tellimused, müük, vaadatuimad tooted ja liikluse allikad. Andmed loetakse vaate avamisel, perioodi vahetamisel ning värskendusnupust; pidevat reaalajaühendust ei kasutata. Telefonis avaneb täisekraanivaade, suuremal ekraanil parempoolne paneel. Graafikud toetavad hiirt, puudutust ja klaviatuuri ning arvestavad vähendatud animatsioonide eelistusega.

Vajalikud on migratsioon `202610070003_store_analytics.sql` ja Edge Function `store-analytics` (`verify_jwt = false`). Paigalda need enne brauserirakenduse avaldamist. Funktsioon kasutab olemasolevaid `SUPABASE_URL`, `POERUUM_SUPABASE_SECRET_KEY` ja `RATE_LIMIT_SALT` saladusi. `merchant_store_analytics(store_id, 7|30)` kontrollib poe omanikku; anonüümne kasutaja ega teise poe omanik aruannet lugeda ei saa. Sündmuste tabel ei ole brauserist loetav.

Avalik pood saadab külastuse ja iga vaadatud toote kohta ühe sündmuse külastuse jooksul. Tunnus säilib ainult lehe mälus; uuesti laadimine, 30 minutit tegevusetust või Eesti kuupäeva vahetumine alustab uut külastust. Sisselogitud kasutajad, kaupmehe eelvaated ning tootmise vastu töötav kohalik arendus jäävad mõõtmisest välja. Salvestatakse kindel allikakategooria, mitte viitaja URL või kampaaniatekst. Server kontrollib avaldatud poe ja HTTPS-päritolu vastavust (alamdomeen või aktiivne oma domeen), sündmuse sisu ja toote kuulumist poodi ning eemaldab kordused. Päringupiirang on 120 päringut minutis IP-räsi kohta, kuni 20 sündmust / 16 KiB.

Päevad lähtuvad Eesti ajast. Mõõtmiseelseid külastusi kuvatakse teadmata väärtusena ja võrdlus ilmub alles piisava ajaloo kogunemisel. Tellimused ning müük kasutavad pärisrežiimi tasutud Stripe'i makseid; tagastused vähendavad müüki ja täielikult tagastatud tellimused jäetakse tellimuste arvust välja. Müügisumma sisaldab tarnet. `poeruum-store-analytics-retention` kustutab iga päev kell 03:25 UTC üle 180 Eesti kalendripäeva vanused ning omanikuta poodide sündmused. SQL-kontrollid asuvad failis `scripts/test-store-analytics.sql`, brauserikontrollid failis `e2e/store-analytics.e2e.ts`.

Migratsioon ja funktsioon paigaldati tootmises 7. oktoobril 2026. Kontrolliti migratsiooni registrit, õigusi, aktiivset säilitustähtaja ajastajat ning Urgitsi omaniku 7 ja 30 päeva aruandeid kirjutusteta tehingus. Võõra omaniku päring lükati tagasi. Avalik API kinnitas CORS-i (`204`), vigase sisendi (`400`), tundmatu poe ja ebaturvalise päritolu tõrjumise (`403`) ning anonüümse aruandepäringu keelu (`401`). Kontroll ei lisanud külastussündmusi. Avalikel poodidel algab külastuste kogumine brauserirakenduse muudatuse avaldamisel; kohalik statistika saab juba serverist aruannet lugeda.

## Admini visuaalne külastatavuse ülevaade

`/admin/analytics` külastuste kaart liidab Poeruumi ja Kaubamaja mõõdetud avalehe sessioonid ning kuvab ühel graafikul neli alati nähtavat joont: Poeruum, Kaubamaja, alustamised ja kontod. Külastused kasutavad vasakut skaalat, alustamised ja kontod parempoolset, et väiksemad arvud jääksid loetavaks. Teljed on selgelt märgitud; kontode lisandumise päevadel on punktid. Näitajate vahetamise nupud on asendatud püsiva legendi ja perioodi koguarvudega. Päeva valik näitab kõiki nelja näitajat ning külastuste summat; perioodi koguarv summeerib keskkondade sessioonid, mitte unikaalsed inimesed. Kaubamaja ajalugu loetakse olemasolevast `admin_directory_analytics` aruandest ja liidetakse Eesti kuupäeva järgi. Enne `directory_analytics_settings.started_at` algust jääb Kaubamaja joon tühjaks, mõõdetud null kuvatakse nullina. Tootmises algas Kaubamaja mõõtmine 20. septembril 2026; tagantjärele sündmusi juurde ei looda. Uut migratsiooni ega Edge Functioni avaldamist pole vaja, muudatus vajab brauserirakenduse avaldamist.

Külastatavuse vaade kuulab nii `admin_homepage_refresh` kui ka `admin_directory_refresh` signaale. Mõlema aruande õnnestumisel uuendatakse ühist seisu korraga; ühe allika tõrkel säilib eelmine täielik seis ning esmasel veal ei näidata osalist koguarvu. Huvi, allikad, seadmed ja alustamised kasutavad endiselt Poeruumi avalehe andmeid ning kaartidel on vastav domeen märgitud. Ülevaate avalehe kaart ja vaatlusrežiimi näitajad säilitavad senise ulatuse.

`/admin/analytics` kasutab olemasolevaid `admin_homepage_analytics` ja `admin_homepage_engagement` aruandeid. Ühes töölauavaates on 7/30/90 päeva trend, mõõdetud külastajate huvi, uute kontode hetkeseisud, allikad/poe loomise nupud/KKK ning seadmed. Pikemad selgitused ja jaotused avanevad klõpsates. Graafik toetab hiirt, puudutust ja klaviatuuri; null ning mõõtmata väärtus on erinevad olekud. Konto edenemise osakaalud arvutatakse perioodi uutest kontodest, mitte anonüümsetest külastustest. Neid ei esitata inimese kaupa jälgitava konversioonilehtrina.

Migratsioon `202610070002_homepage_analytics_realtime.sql` lisab administraatorile loetava `admin_homepage_refresh` loenduri Realtime'i publikatsiooni. Avalehe sündmuse lisandumine/kustutamine, aktiivse aja tegelik muutus ning olemasolev kontode/poodide värskendussignaal käivitavad koondaruande uuesti lugemise. Korduv sündmus või muutumatu aktiivne aeg ei tekita uut signaali. Külastajate algandmeid ei avaldata. Brauser koondab lähestikused sündmused, väldib kattuvaid päringuid, kontrollib päringu ajal saabunud signaale uuesti ning taastab ühendamisel vahepealsed muutused. 15 sekundi kontroll jääb taastumiseks ja kalendriakna uuendamiseks.

`scripts/test-homepage-realtime.sql` kontrollib lokaalses tagasipööratavas tehingus sündmusi, kumulatiivse aktiivse aja korduskatseid, kontode signaali, publikatsiooni ja administraatori õigusi. Brauseritestid failis `e2e/admin-users.e2e.ts` kontrollivad perioode, graafikut, reaalaja taastumist, puutekasutust, modaali fookust ning kerimiseta töölauapaigutust alates 1280 × 640 ja 1024 × 768. Paigalda migratsioon enne brauserirakenduse muudatust.

Migratsioon paigaldati tootmises 7. oktoobril 2026. Kontrolliti migratsiooni registrit, nelja päästikut, Realtime'i publikatsiooni ja RLS-i; algandmete tabel ei ole publikatsioonis. Uus visuaalne vaade vajab brauserirakenduse muudatuse avaldamist.

## Kaubamaja avalehe tootevalik

Avaleht kuvab enne poeloendit kuni kaheksa päris toodet olemasolevast `storefront_seo_catalog()` kataloogist. Valik võtab admini määratud poodide järjekorras igast poest ühe toote korraga ning jätkab järgmise ringiga, kuni kaheksa kohta on täis või sobivad tooted otsas. Kuvatakse ainult avalikud, pildi ja hinnaga tooted, mille laoseis ei ole 0. Puuduv laopiirang ja nullhind on lubatud. Kaupmehe tootemuudatused kajastuvad automaatselt; eraldi sisestamist ega andmebaasimuudatust pole vaja.

Serveri HTML ja brauser kasutavad sama valikut. Kaardid sisaldavad poe nime, toote pilti, kehtivat hinda (sh soodushinda) ja otselinki tootele koos `from=kaubamaja` tagasiteega. Otsingu ajal valikut ei kuvata. Avalehe tootelingi avamine salvestatakse olemasoleva `product_click` sündmusena asukohaga `directory` ning kajastub admini üld- ja poestatistikas; poekaartide näitamiste arvu see ei muuda.

## Kaubamaja poekirjeldused

Migratsioon `202609200004_store_directory_description.sql` parandab kaupmehe tutvustuse valiku. `storefront_seo_catalog().directory_description` sisaldab esimest mittetühja teksti järjekorras `directoryDescription` → `storeDescription` → tühi tekst; ainult tühikutest ja reavahetustest koosnevad väärtused jäetakse vahele. Kaubamaja piirab tutvustuse 140 märgini ja kasutab mõlema tutvustuse puudumisel teksti „Avasta poe valikut.”. Kaupmees haldab Kaubamaja tutvustust ja kaanepilti jaotises **Seaded → Kaubamaja**; poe üldine tutvustus jääb jaotisse **Seaded → Pood**.

SEO jaoks kasutatav `store_description` jääb eraldi väljaks. Tühi SEO kirjeldus ei saa enam Kaubamajas poe tutvustust varjata ja SEO tekst ei asenda kaupmehe tutvustust. Paigalda esmalt migratsioon, seejärel rakendus. SQL-test `scripts/test-store-directory-description.sql` katab kirjelduse eelistuse, puuduva/tühja SEO kirjelduse, tühikud, puuduva tutvustuse ja SEO väljundi säilimise. Ühiktest kontrollib ka serveri HTML-i algandmete uuesti lugemist brauseris.

Migratsioon rakendati tootmises 20. septembril 2026. Kõigil neljal avalikul poel oli kaupmehe sisestatud tutvustus juba olemas; kolme poe oma jäi varasema valikuloogika tõttu kuvamata. Avaliku API kaudu kontrolliti kõigi nelja poe Kaubamaja kirjelduse vastavust kaupmehe salvestatud tekstile. Kaupmeeste sisu ei muudetud.

## Kaubamaja nähtavus

Jaotise **Seaded → Kaubamaja** lüliti salvestab `settings.directoryVisible` väärtuse. Ainult selgesõnaline `false` peidab poe ja selle tooted Kaubamaja loendist, otsingust ning avalehe tootevalikust. Poe avaldamine, otselink ja SEO-kataloog säilivad. Admini järjestamine kasutab sama nähtavate poodide hulka.

Migratsioon `202610100001_store_directory_visibility.sql` paigaldati tootmises 10. oktoobril 2026 enne brauserirakendust. Kontrolliti migratsiooniregistrit, mõlemat uuendatud andmebaasifunktsiooni ja avaliku kataloogi nähtavusvälju. Kohalik tagasipööratav SQL-test katab vaikimisi nähtavuse, peitmise, taastamise, avaldamise sõltumatuse ja admini järjestamise.

## Peidetud poe sulgemisvaade

Migratsioon `202610100002_closed_storefront_branding.sql` lisab täpse poe aadressi järgi loetava `closed_storefront_branding` API. Peidetud poest tagastatakse ainult nimi, logo, teema ja aktsentvärv. Avaliku poe, tundmatu aadressi, omanikuta poe ja kinnitamata oma domeeni korral tagastatakse `null`. Tooted, kontaktid, müüjaandmed ja ülejäänud seaded jäävad olemasolevate ligipääsureeglite taha.

Paigalda migratsioon enne rakenduse ja HTTP-serveri avaldamist. Server kuvab sulgemisvaate kohe, ka ilma Reacti laadimiseta, nii alamdomeenil, aktiivsel oma domeenil kui ka poe- ja tootelinkidel. Avaldamise olekut kontrollitakse enne SEO vahemälu kasutamist; sulgemisleht on `no-store` ja `noindex`. Poe haldus, Stripe'i tagasilingid ja tellimuse kviitung jäävad avatavaks. Kaubamajast peitmine üksi sulgemisvaadet ei aktiveeri.

`scripts/test-closed-storefront.sql` kontrollib andmete lubatud välju ja ligipääsupiire. `npm run test:closed-storefront-server` kontrollib päris HTTP-serverit, sulgemist ja taasavamist vahemälu korral. Brauseritest `e2e/closed-storefront.e2e.ts` katab kolm teemat, mobiilivaate, puuduvad ja katkised logod ning tootepäringute puudumise.

## Lõpetatud poe seadistus

Migratsioon `202610100003_preserve_completed_store_setup.sql` säilitab pärast esimest avaldamist `settings.onboardingStep = complete` märgendi ka poe peitmisel ja seadete salvestamisel. Varasemate salvestuste käigus kadunud märgend taastatakse avaliku poe või sama poe ja omaniku lõpetatud `onboarding_journeys` kirje järgi. Tegelikult pooleliolevaid poode ei märgita lõpetatuks.

Omanik jätkab peidetud poe haldamist tavapärases vaates. Esmase seadistuse viisard, protsent ja lõpetamata sammude märguanne ei tule tagasi. Nähtavuse teade pakub uuesti avaldamist olemasoleva `publish_store` kontrollitud funktsiooni kaudu. Migratsioon paigaldatakse enne brauserirakendust; SQL-test `scripts/test-store-publication.sql` katab peitmise, puuduva või aegunud märgendiga salvestamise ja taasavamise.

## Kaubamaja statistika

Admini ülevaate **Poodide tõmbejõud** kasutab sama aruannet 7/30/90 päeva lõikes: kuni kaheksa poe mulli suurus näitab poe avamisi, kaar klikimäära ja värv muutust eelmise perioodiga. Nimed ja arvulised detailid avanevad valimisel; puuduv võrdlus või klikimäär ei muutu nulliks. Töölaual (laius vähemalt 1001 px, kõrgus vähemalt 640 px) mahub ülevaade kahte ekraanikõrgusega kohanduvasse ritta.

Migratsioon `202610070001_directory_analytics_realtime.sql` lisab ainult administraatorile loetava `admin_directory_refresh` loenduri Supabase Realtime'i publikatsiooni. Uued poe näitamised, poe/toote avamised ning poodide või mõõtmise alguse muudatused käivitavad aruande uuesti lugemise. Duplikaadid signaali ei anna; sündmuste algandmeid ei avaldata. Brauser koondab lähestikused signaalid, väldib kattuvaid päringuid ning taastab andmed ühenduse või nähtavuse taastumisel. Ühenduse rikke korral kontrollitakse andmeid 15 sekundi järel; tavapärane 60 sekundi kontroll katab ka kalendripäeva vahetuse. SQL-test `scripts/test-directory-realtime.sql` kontrollib signaale, publikatsiooni ja rollide õigusi lokaalses tagasipööratavas tehingus.

Reaalaja migratsioon paigaldati tootmises 7. oktoobril 2026. Kontrolliti migratsiooni registrit, kõiki kolme päästikut, Realtime'i publikatsiooni ja RLS-i. Selle kaardi kasutamiseks tuleb avaldada ka brauserirakenduse muudatus.

Admini `/admin/kaubamaja` vaikimisi sakk on **Statistika**; senine järjestamine asub sakis **Poodide järjekord** (`?view=order`). Sakkide vahetamine säilitab salvestamata järjekorra.

Vajalikud on migratsioon `202609200003_directory_analytics.sql` ja Edge Function `directory-analytics` (`verify_jwt = false`). Paigalda esmalt migratsioon ja funktsioon, seejärel brauserirakendus. Funktsioon kasutab olemasolevaid `SUPABASE_URL`, `POERUUM_SUPABASE_SECRET_KEY` ja `RATE_LIMIT_SALT` saladusi. Avalik sisend lubatakse ainult Kaubamaja päritolult, valideeritakse (kuni 20 sündmust / 16 KiB) ja piiratakse IP-räsi järgi 120 päringuni minutis. Avalik päritolukontroll ei tõenda päris inimese külastust; numbrid on brauseripõhine kasutusstatistika, mitte auditeeritud müügiaruanne.

Brauser saadab juhusliku lehekülastuse tunnuse, nähtavale jõudnud poekaardi (vähemalt 50% ühe sekundi jooksul), poe- ja tootelingi avamise ning otsingu tulemuste arvu. Salvestatakse sündmuseaegne kaardi koht ja asukoht (loend/otsing), viitaja domeen, UTM-allikas ja seadmeklass. Otsinguteksti, täielikku viitaja URL-i, konto tunnust ega IP-aadressi sündmustesse ei salvestata. Poe ja toote avalikud nimed võetakse serveris kataloogist. Admini külastused, näidispoed, kohalik arendus ning lugude alamlehed on mõõtmisest väljas.

Külastuse tunnus elab ainult lehe mälus; küpsiseid ega brauseri püsisalvestust ei kasutata. Uus lehe avamine/uuesti laadimine, 30 minutit tegevusetust või Eesti kuupäeva vahetumine alustab uut külastust. Ühte poekaarti, poe avamist ja konkreetse toote avamist loetakse külastuse jooksul üks kord; loendi ja otsingu koondis eemaldatakse kattuvad külastused. Asukohtade detailtabeli read võivad seetõttu kattuda. Taaspäringud kasutavad sama sündmuse ID-d; andmebaas eemaldab ka semantilised duplikaadid. Tahtlik kaardi avamine loetakse ka näitamiseks, et klaviatuuriga avamised ei tõstaks klikimäära üle 100%.

`admin_directory_analytics(7|30|90, store_id|null)` kontrollib JWT `app_metadata.role = admin`; kaupmehed ega anonüümsed kasutajad ei saa lugeda sündmusi või koondeid. Näidatakse külastusi, näitamisi, poe/toote avamisi, klikimäära, allikaid, seadmeid, päevatrendi, poe keskmist kohta ning poe enim avatud tooteid. Perioodid on Eesti kalendripäevades ja sisaldavad pooleliolevat tänast päeva. Eelmise võrdse perioodi võrdlus kuvatakse alles pärast mõlema perioodi andmete kogunemist. Ajalugu enne mõõtmise algust ei taastata. Müüki ja tellimusi selles etapis ei omistata.

`poeruum-directory-analytics-retention` eemaldab iga päev kell 03:20 UTC sündmused, mis jäävad varasemaks kui 180 päeva tagasi alanud Eesti päev. See katab kaks 90-päevast võrdlusperioodi. Kustutatud poe/toote ajaloolised avalikud nimed säilivad sündmustega selle tähtajani. SQL-test `scripts/test-directory-analytics.sql` kontrollib õigusi, duplikaate, avaldamata poode, poe/toote seost, kalendripäevi, võrdlusperioodi ja kustutamisjärgset ajalugu; käivita lokaalselt/CI-s `supabase_admin` rolliga koos `safeupdate` kontrolliga.

Migratsioon ja funktsioon paigaldati tootmises 20. septembril 2026. Tegelik avalik API võttis sündmused vastu (`202`), korduspäring ei lisanud duplikaate, vale päritolu sai `403` ja vigane sündmus `400`. Anonüümne aruandepäring lükati tagasi; ajutise adminikontoga kontrolliti nii üldaruannet kui 90-päevast poe detailaruannet. Kontrollsündmused ja ajutine konto kustutati.

## Kaubamaja poodide järjekord

Admini vaade `/admin/kaubamaja` vajab migratsioone `202609200001_store_directory_order.sql` ja `202609200002_store_directory_order_safeupdate.sql`.
Admin saab avaldatud poode lohistades või noolenuppe kasutades järjestada ja järjekorra salvestada.
Salvestamine kontrollib serveris administraatori rolli ning lükkab tagasi aegunud või puuduliku poodide loendi.
Kaupmehed ei saa järjestust muuta. Uued poed lisanduvad salvestatud järjekorra lõppu;
enne esimest salvestamist säilib loomiskuupäeva järjekord. Näidiskaardid jäävad päris poodide järele.
Avalik brauserivaade ja serveri HTML kasutavad sama järjestatud kataloogi. Serveri vahemälu uueneb kuni 60 sekundiga.

Migratsioon `202609200001` rakendati tootmises 20. septembril 2026. Kontrolliti avaliku kataloogi laadimist ja seda, et sisselogimata külastaja ega kaupmees ei saa järjestust otse muuta.

Parandus `202609200002` asendab tingimuseta kustutamise aegunud kirjete eemaldamise ja olemasolevate kohtade uuendamisega. See on vajalik PostgRESTi `safeupdate` kontrolli jaoks. Järjestuse SQL-testid laadivad sama kontrolli ning käivitatakse lokaalses/CI andmebaasis `supabase_admin` rolliga; ainult `SET ROLE authenticated` seda kontrolli ei aktiveeri.

Parandus rakendati tootmises 20. septembril 2026. Ajutise admini autentitud REST-päring taasesitas enne parandust vea `400 / 21000: DELETE requires a WHERE clause`; pärast parandust andsid kaks järjestikust salvestust vastuse `200` ning kataloog kinnitas salvestuse. Kontroll säilitas poodide senise järjekorra. Ajutine kontrollkonto kustutati.

## Kaubamaja päevahoroskoop

Horoskoobi jaoks rakenda migratsioon `202609070001_daily_horoscope.sql` ja deploy funktsioon `daily-horoscope` (`verify_jwt = false`). Funktsioon kontrollib ise olemasolevat `ONBOARDING_CRON_SECRET` väärtust. Lisa funktsiooni saladustesse `OPENAI_API_KEY`; valikuline `OPENAI_HOROSCOPE_MODEL` on vaikimisi `gpt-5.4`. Kasutatakse ka olemasolevaid `SUPABASE_URL` ja `POERUUM_SUPABASE_SECRET_KEY` väärtusi.

Ajastaja kasutab Vaulti olemasolevaid `onboarding_reminders_url` ja `onboarding_cron_secret` väärtusi. Töö käib iga tunni 15. minutil ja loob ainult puuduvad tänase ning homse väljaande tekstid. Andmebaasilukk väldib sama päeva paralleelset genereerimist. Valmis tekstid avalduvad Eesti kuupäeva järgi; brauser loeb ainult tänaseid tekste ega käivita OpenAI päringuid.

Genereerimise lähteandmed arvutab `horoscope-sky.ts` Astronomy Engine'i teegiga kohapeal. Kasutatakse geotsentrilisi troopilise sodiaagi asukohti Eesti aja keskpäeval, Kuu faasi, päevast liikumist ja märgivahetusi. Aspektide ligikaudsed lähimad nurgahälbed leitakse kogu Eesti kalendripäeva tunniste proovide järgi; täpseid sündmuste kellaaegu ei väideta. Iga tähemärgi kontekstiks arvutatakse päikesemajad, kus vastav märk on esimene maja. Need on üldise meelelahutusliku horoskoobi lähteandmed, mitte isiklik sünnikaart.

Üks OpenAI päring kirjutab nende andmete põhjal kõik 12 teksti. Prompt suunab kasutama päeva muutuvaid seoseid, erinevaid vaatenurki ja varieeruvat lauseehitust. Toon on soe, rahulik ja praktiline: üks igapäevane teema ning sobivusel väike konkreetne soovitus lihtsas eesti keeles. Välditakse hirmutamist, otsitud nalju ja kujundeid. Püsivat näidisteksti ega kohustuslikku lausearvu ei ole. Genereerimine ei vaja varasemate väljaannete lugemist, uut andmebaasitabelit ega eraldi astronoomia-API võtit. Teegi versioon on fikseeritud nii `package.json` failis kui ka funktsiooni `daily-horoscope/deno.json` impordikaardis.

Generaatori või mudeli muutmisel tuleb lisaks ühiktestidele võrrelda sama märgi tekste mitme järjestikuse päeva lõikes: korduvad lausealgused, ülesehitus ja sisulised olukorrad võivad ilmneda alles väljaandeid kõrvuti lugedes. Ühiktestid kontrollivad andmete ja päringute korrektsust, mitte kirjanduslikku mitmekesisust. Juba loodud väljaandeid funktsiooni uuesti paigaldamine üle ei kirjuta; uus generaator rakendub järgmisele puuduvale väljaandele.

Tootmise Supabase'is rakendatud 8. septembril 2026: migratsioon `202609070001`, funktsioon `daily-horoscope` ja aktiivne ajastaja `poeruum-daily-horoscope` (`15 * * * *`). Funktsioon kasutab juba olemasolevaid serveri- ja Vaulti saladusi.

13. septembril 2026 paigaldati taevaseisudest lähtuv generaator funktsiooni versioonina 5. Kontrolliti 14 päeva jagu ehk 168 lõpliku generaatori teksti ning võrreldi sama esimese nädala 84 teksti vana generaatoriga. Tänase, 13. septembri ja homse, 14. septembri väljaanded asendati kontrollitud uute tekstidega. Paigalduse järel kontrolliti funktsiooni autentimise nõuet (`401`) ja kõigi 12 homse teksti vastavust andmebaasis. Tänaste tekstide vastavus kontrolliti avaliku API kaudu ja kõigi 12 tähemärgi kuvamine tootmislehel brauseris.

11. oktoobril 2026 paigaldati soojema ja praktilisema kirjutamisjuhisega generaator funktsiooni versioonina 10. Võrreldi kolme järjestikuse päeva 36 teksti ning uuendati 11. ja 12. oktoobri väljaanded; varasemad tekstid säilitati kohalikus varukoopias. Kontrolliti kõigi 24 teksti vastavust andmebaasis, tänaste tekstide vastavust avaliku API kaudu, autentimata päringu vastust `401` ning ajastaja autentimisega korduspäringu vastust `200` ja `generated: 0`. Olemasolev ajastaja jäi aktiivseks.

Rakendamise kontrollis lõi ajastajaga sama päring 8. ja 9. septembri väljaanded, mõlemas 12 tähemärki. Korduspäring tagastas `generated: 0`. Avalik API lubas lugeda ainult tänast väljaannet, autentimata genereerimispäring sai vastuse `401` ning brauser kuvas andmebaasi teksti ilma staatilist varufaili kasutamata.

`npm run horoscope:generate` loob kohaliku `.env` võtmega tänase staatilise väljaande faili `public/data/daily-horoscope.json`. See sobib eelvaateks ja sama päeva varuvariandiks; vananenud teksti ei kuvata. Kui tänast väljaannet pole saadaval, jääb rubriik nähtavaks tänase kuupäeva ja selgitusega ning proovib nähtaval lehel iga minuti järel uuesti. Tähemärgi valik säilib külastaja brauseris.

## Projekti seadistamine

Klienditoe vestluse käsitsi kustutamine vajab `support-actions` funktsiooni uut `delete` tegevust. Paigalda funktsioon enne prügikastinupuga brauserirakendust; eraldi migratsiooni pole vaja. Õigusi, manuste eemaldamist ja korduskatseid kontrollib `npm run test:support-delete-edge`. Kustutamine on lubatud ainult administraatorile ja eemaldab kogu valitud vestluse koos sõnumitega, sõltumata sellest, kas see algas rakenduses või e-kirjana.

1. Loo Supabase'is uus projekt.
2. Täida lokaalne `.env` fail. Brauserivõtmete kõrval on seal eraldi CLI ja serveripoolse halduse võtmed.
3. Kontrolli võtmeid käsuga `npm run supabase:check`.
4. Rakenda migratsioon automaatselt käsuga `npm run supabase:deploy`. See lingib projekti ja käivitab `supabase/migrations` kausta rakendamata migratsioonid.
5. Supabase Auth seadetes lisa rakenduse URL lubatud redirect URL-ide hulka. Arenduses on see tavaliselt `http://localhost:5173/**`.
6. Käivita `npm run dev`.

Avalik pood avaneb tootmises aadressil `poe-slug.poeruum.ee`. `/p/poe-slug` ja `?store=poe-slug` jäävad varuaadressidena tööle. Lokaalselt saab alamdomeeni proovida, seades `VITE_STOREFRONT_ROOT_DOMAIN=localhost` ja avades näiteks `http://minu-pood.localhost:5173`.

### Wildcard-domeen Renderis

1. Lisa sama Renderi teenuse **Custom Domains** alla `*.poeruum.ee`.
2. Lisa DNS-i Renderi näidatud kolm CNAME-kirjet: `*`, `_acme-challenge` ja `_cf-custom-hostname`. Nende täpsed väärtused sõltuvad Renderi teenuse ID-st.
3. Vajuta Renderis wildcard-domeeni juures **Verify** ja oota TLS-sertifikaadi väljastamist.
4. Sea frontendile `VITE_STOREFRONT_ROOT_DOMAIN=poeruum.ee` ning Supabase Edge Functionitele `STOREFRONT_ROOT_DOMAIN=poeruum.ee`.

Ilma Renderi wildcard-domeeni ja nende DNS-kirjeteta brauser alamdomeene rakenduseni ei suuna. Juurdomeen `poeruum.ee` peab samuti Renderile osutama.

### Klientide oma domeenid

Olemasoleva kliendidomeeni ühendamine kasutab Render Custom Domains API-t. Domeen jääb kliendi registripidaja juurde; Poeruum lisab selle Renderi teenusele, annab kasutajale vajaliku DNS-kirje ning märgib domeeni aktiivseks alles pärast Renderi DNS-kontrolli ja edukat HTTPS-päringut.

1. Loo Render Account Settings all API key.
2. Leia Poeruumi web service'i ID (`srv-...`) ja selle `onrender.com` hostinimi.
3. Lisa Supabase Edge Functionite saladustesse `RENDER_API_KEY`, `RENDER_SERVICE_ID`, `RENDER_SERVICE_HOSTNAME` ja soovi korral `RENDER_APEX_IPV4`. Viimase vaikeväärtus on Renderi avalik load balancer `216.24.57.1`.
4. Rakenda migratsioon `npm run supabase:deploy` ning funktsioonid `npm run supabase:functions:deploy`.

Näiteks:

```sh
npx supabase secrets set \
  RENDER_API_KEY=... \
  RENDER_SERVICE_ID=srv-... \
  RENDER_SERVICE_HOSTNAME=poeruum.onrender.com \
  RENDER_APEX_IPV4=216.24.57.1 \
  --project-ref "$SUPABASE_PROJECT_REF"
```

Alamdomeenile, näiteks `www.pood.ee`, näitab Poeruum CNAME-kirjet Renderi teenuse hostinimele. Juurdomeenile `pood.ee` näidatakse A-kirjet. Render lisab ja uuendab TLS-sertifikaadi automaatselt. Konto kustutamisel eemaldab `delete-account` domeenid enne kasutaja ja poe andmete kustutamist, et Renderisse ei jääks orbdomeene.

`SUPABASE_SECRET_KEY` või legacy `SUPABASE_SERVICE_ROLE_KEY` võib olla lokaalses `.env` failis ainult serveripoolseks halduseks. Sellel ei tohi olla `VITE_` prefiksit ning seda ei tohi importida `src/` koodi. Rakendus kasutab brauseris publishable/anon võtit ja turvalisus põhineb migratsioonis olevatel RLS-reeglitel.

Kui e-posti kinnitamine on Auth seadetes aktiivne, peab uus kasutaja enne esimest sisselogimist kinnitama Supabase'i saadetud kirja.

## Administraatori töölaud

Administraatori töölaud avaneb aadressil `/admin`. Ligipääs kontrollitakse serveris kasutaja `app_metadata.role` väärtuse järgi; tavakasutaja ei saa admini koondpäringut käivitada.

1. Rakenda uusimad migratsioonid käsuga `npm run supabase:deploy`.
2. Loo või vali Supabase Authis administraatori kasutaja.
3. Määra roll käsuga `npm run supabase:set-admin -- nimi@example.com`.
4. Kui kasutaja oli juba sisse logitud, logi välja ja uuesti sisse, et uus JWT sisaldaks admini rolli.

Admini roll eemaldatakse Supabase Auth Admin API kaudu, muutes kasutaja `app_metadata.role` väärtust. Ära paiguta admini rolli `user_metadata` alla, sest kasutaja saab seda ise muuta.

## Stripe’i päris maksed ja reaalaja tulu

Poe Stripe’i ostud kasutavad destination charge’i. Toodete summa pealt arvutatud Paindliku paketi teenustasu läheb Stripe’i `application_fee_amount` väljale; tarne ei kuulu tasu sisse. Kindla paketi kuutasu kasutab Stripe Billingu korduvat Price’i ja eraldi 24% Tax Rate’i.

1. Loo Stripe’is korduv kuine Price netohinnaga 29 € ja lisa selle ID `.env` faili muutujasse `STRIPE_FIXED_PLAN_PRICE_ID`.
2. Loo Stripe’is Eesti 24% mitte-inklusiivne Tax Rate ja lisa ID muutujasse `STRIPE_FIXED_PLAN_TAX_RATE_ID`. See on nõutav nii test- kui live-režiimis.
3. Sea `APP_URL` avalikule HTTPS-aadressile.
4. Sea `STRIPE_MODE` väärtuseks `test` või `live`. Funktsioonid keelduvad käivitumast, kui võtme, salvestatud Stripe’i objekti või webhooki režiim ei vasta sellele.
5. Laadi Edge Functionite serverisaladused Supabase’i: `STRIPE_MODE`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_WEBHOOK_SECRET`, `STRIPE_FIXED_PLAN_PRICE_ID`, `STRIPE_FIXED_PLAN_TAX_RATE_ID` ja `APP_URL`.
6. Rakenda andmebaas `npm run supabase:deploy` ning funktsioonid `npm run supabase:functions:deploy`.

## Kliendiotsingu eemaldamine

Kliendiotsingu kasutajaliides, registri import ja automaatsaatmine on eemaldatud. Vana `/admin/leads` aadress suunab administraatori ülevaatesse. Varem saadetud kirjade `/loobu` ja `lead-unsubscribe` lingid kuvavad saatmise lõpetamise teadet; need ei loe ega kirjuta enam kontaktandmeid.

Avaldamisel kasuta `npm run supabase:deploy`: käsk eemaldab varem paigaldatud `lead-outreach` saatja, avaldab uuendatud `resend-webhook`, `data-retention-reaper` ja loobumislingi käsitleja ning alles seejärel rakendab andmebaasimigratsioonid. Nii ei jää ühised teenused pärast tabelite eemaldamist kustutatud andmeid pärima. `npm run supabase:functions:deploy` eemaldab samuti vana saatja ega paigalda seda uuesti. GitHubi impordi- ja saatmisgraafik kaob koos eemaldatud töövoo avaldamisega.

Migratsioon `202612040001_remove_sales_outreach.sql` kustutab kliendiotsingu järjekorra, saatmisajaloo, blokeeringud, seaded ja töölogid ning ainult Poeruumi kliendiotsingule kuuluvad kättetoimetamislogid. Samas uuendatakse e-kirjade päritolu määramist ja kasutamata kontode puhastust. Migratsioon ei kasuta `CASCADE`: ootamatu sõltuvus peatab muudatuse. Varasemaid migratsioone hoitakse uue andmebaasi loomise ja ajaloo jaoks alles.

`OUTREACH_FROM_EMAIL` jääb vanade seadistuste korral klienditoe saatja varuvariandiks ja e-kirjade päritolu kontrolliks. Uutes seadistustes kasuta `SUPPORT_AGENT_FROM_EMAIL`. Saatja saladust `OUTREACH_AUTOMATION_SECRET`, nime, vastamisaadressi ja pimekoopia seadeid enam ei kasutata.

## E-kirjade päritolu ja klienditugi

Resendi webhook peab kuulama sündmusi `email.sent`, `email.delivered`, `email.failed`, `email.bounced`, `email.complained` ja `email.received`. Hilinenud kliendiotsingu kättetoimetamissündmused võetakse vastu ilma kustutatud ajalugu taastamata; sissetulevad kirjad jõuavad endiselt klienditoesse.

Resendi kontot võivad jagada teised rakendused. Poeruumi webhook võtab väljuvate kirjade sündmusi vastu ainult täpse saatja-aadressi järgi: `teavitused@send.poeruum.ee` (ka Supabase Auth SMTP) ning seadistatud `RESEND_FROM_EMAIL`, `OUTREACH_FROM_EMAIL` ja `SUPPORT_AGENT_FROM_EMAIL`. Kuvanimi ja kirja teema päritolu ei tõenda. Kasutajate „Suhtlus” veerg näitab ainult `email_deliveries.source_application = 'poeruum'` kirjeid; `external` ja kontrollimata (`NULL`) kirjed jäävad peidetuks. Kohalikud tellimuskirjad tuvastatakse salvestatud Resendi kirjatunnuse järgi. Sissetulevad klienditoe kirjad kasutavad jätkuvalt saaja-aadressi kontrolli.

Vana kirjajaloo päritolu kontrollimiseks käivita `node scripts/backfill-email-sources.mjs --audit .local-backups/email-sources.json`. Skript loeb Resendist saatja ja kontrollib kirjatunnust ning saajat; see ei saada kirju ega muuda andmebaasi. Algandmed ja tulemused salvestatakse privaatsesse auditifaili. Pärast kontrolli ja migratsiooni `202609230001` rakendamist käivita `node scripts/backfill-email-sources.mjs --apply .local-backups/email-sources.json`. See lisab kinnitatud päritolumärked, säilitab võõrad kirjed ning jätab kontrollimata või vahepeal muudetud kirjed puutumata. Mõlemal käivitamisel peavad saatja keskkonnaseaded vastama serveri seadetele.

Checkout kasutab kliendi päringu ID-d, Stripe’i idempotentsusvõtit ja atomaarset 30-minutilist laoreservatsiooni. Stripe’i aegumise või makse ebaõnnestumise webhook vabastab kauba; viieminutiline varukoristaja kontrollib aegunud reserveeringu Stripe’i sessiooni enne vabastamist ning asünkroonse pangamakse puhul hoitakse reserveeringut lõpliku succeeded/failed sündmuseni. Paindliku paketi 39 € neto-kuulimiit reserveeritakse samas poe-põhises andmebaasitehingus kui laoseis, mistõttu paralleelsed checkout’id ei saa limiiti ületada. Õnnestunud makse järel loetakse Stripe’i tegelik töötlemistasu ja müüjale tehakse eraldi ülekanne summas `ostusumma − Stripe’i tasu − Poeruumi teenustasu`. Ostjale eraldi maksetasu ei lisata.

Reserveeringu aegumise ja kuutasu konkurentsikontrolli saab käivitada käsuga `npm run test:reservation-cap`. Test loob ajutise poe, käivitab kaks paralleelset checkout’i, kontrollib 39 € atomaarset ülempiiri ja aegunud laoreserveeringu vabastamist ning koristab testandmed.

Arvelduse armuaja serveripoolse jõustamise kontroll käivitub käsuga `npm run test:billing-delinquency`. Test kinnitab, et aktiivse Kindla paketi ja kehtiva armuaja jooksul on müügitasu 0%, kuid lõppenud armuaja järel rakendub uuele tellimusele automaatselt Paindliku paketi 4% netotasu ning käibemaks.

Billingu brauseritest käivitub käsuga `npm run test:stripe-billing`, kui rakendus töötab aadressil `http://127.0.0.1:5173`. Test kasutab süsteemi Google Chrome’i, Stripe’i testkaarte ning ajutisi Supabase’i kasutajaid ja poode. See kontrollib edukat kaarti, 3D Secure’i, tagasilükatud kaarti, tagasisuunamist, päris webhooki, prooviperioodi, korduskaitset ja paketi lõpetamist ning koristab ajutised andmed.

Stripe’i platvormikonto webhook peab saatma `stripe-webhook` funktsioonile järgmised sündmused:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `checkout.session.expired`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.paid`
- `invoice.payment_failed`
- `application_fee.created`
- `application_fee.refunded`

Kindla paketi korduva makse ebaõnnestumisel algab rakenduse enda 7-päevane armuaeg. `stripe-billing-delinquency` töötab iga 15 minuti järel sama Vault URL-i ja cron-saladusega nagu teised hooldusfunktsioonid. Armuaeg ei lähtestu Stripe’i korduskatsetel. Selle lõppedes lõpetab funktsioon tellimuse, tühistab avatud tasumata arve ja viib poe Paindlikule paketile. Ostu teenustasu arvutav andmebaasifunktsioon kontrollib armuaja tähtaega iseseisvalt, nii et pärast tähtaega rakendub Paindliku paketi tasu ka siis, kui cron-töö hilineb.

Stripe Billing Portal peab olema Stripe Dashboardis aktiveeritud, et kaupmees saaks rakendusest makseviisi ja arveid hallata. Stripe’i automaatsed korduskatsed ning ebaõnnestunud makse e-kirjad võib jätta sisse; Poeruum saadab lisaks oma teavituse makse ebaõnnestumisel, vähem kui 24 tundi enne armuaja lõppu ja automaatse paketivahetuse järel.

Portaali kontrollitud konfiguratsiooni loob või uuendab käsk `npm run stripe:billing-portal -- apply`; kontrollimiseks kasuta `npm run stripe:billing-portal -- verify`. Portaal lubab makseviisi uuendada ja arveajalugu vaadata, kuid paketi muutmine ning tühistamine jäävad Poeruumi enda voo kontrolli alla.

Connecti webhook peab saatma `stripe-connect-webhook` funktsioonile connected account sündmused `account.updated` ja `account.application.deauthorized`.

### Live-režiimi üleminek

Test- ja live-režiimi Stripe’i kontod, Price’id, Tax Rate’id ning webhooki saladused on eraldi. Vahetult enne live-võtmete paigaldamist käivita kontrollitult [stripe-live-cutover.sql](supabase/stripe-live-cutover.sql), loo Stripe’i live-režiimis mõlemad webhook endpointid, 29 € kuine Price ja 24% Tax Rate ning paigalda nende live-väärtused koos `STRIPE_MODE=live` seadistusega. Cutover-skript katkestab töö, kui andmebaasis on juba live-viiteid.

Admini reaalaja tulukaart loeb ainult allkirjastatud webhook’ist tabelisse `revenue_events` jõudnud sündmusi. Brauser ega kaupmees ei saa tulukandeid ise lisada. Supabase Realtime’i publikatsioon lisatakse migratsiooniga automaatselt; tulutabelit saavad lugeda ainult kasutajad, kelle JWT `app_metadata.role` on `admin`.

Teenustasude kaardi animatsioon ja valikuline kahetooniline heli käivituvad koos kinnitatud koondsumma suurenemisega. `useAdminRevenue` koondab lähestikused signaalid, laadib andmeid järjest ning kontrollib päringu ajal saabunud sündmusi uuesti. Efekt eeldab nähtavas ülevaates saadud värsket Realtime'i sündmust, mis leidub ka testmakseid välistava aruande positiivsete jooksva kuu laekumiste hulgas; esmane laadimine, tagastused, kordussündmused ja ühenduse taastamisel leitud vanad laekumised efekti ei käivita. Heli on vaikimisi väljas, kaardi kõlarinupp salvestab valiku sellesse brauserisse ning lehe uuesti avamise järel vajab heli kasutaja esimest klõpsu või klahvivajutust. Vähendatud liikumise eelistusega kuvatakse uus summa ja juurdekasv ilma animatsioonita. Muudatus kasutab olemasolevat tulude API-t ega vaja uut migratsiooni. Brauseritestid failis `e2e/admin-users.e2e.ts` katavad kinnitamise ajastuse, heli, sündmuste koondamise, välistused ja eri ekraanisuurused.

Poeruumi tagastus pöörab esmalt eraldi müüja ülekande tagasi ja tagastab seejärel ostja kogu makse. Varasemate otseülekannetega maksete jaoks säilib `reverse_transfer`/`refund_application_fee` käsitlus. Stripe’is tehtud tagastused sünkroonitakse ka pärast lõpetatud tasuarvestust. Kinnitatud täistagastus väljastab tagastusdokumendi; osaline tagastus ja vaidlus lähevad administraatori kontrolli. Tagastatud Poeruumi teenustasu ilmub negatiivse tulukandena pärast arvestuse lõpetamist. Stripe’i tagastamata algse maksetasu katab Poeruum; müüjalt lisatasu automaatselt ei koguta.


### Kaupmehe väljamaksed

`Seaded → Maksed → Väljamaksed` kasutab Stripe Connecti `payouts` komponenti: saldo, ajalugu, pangakonto, automaatse graafiku muutmine ja väljamakse kinnitamine. `stripe-payouts` kontrollib poe omanikku, Stripe’i režiimi ja päringulimiiti ning väljastab ainult väljamaksete komponendi AccountSessioni. Seansi avamine ei muuda graafikut, vabanemise viivitust ega kontojääki. Stripe’i autentimine jääb sisse; selleks nõuab Stripe ka `external_account_collection=true`. Sõltumatu Stripe’i konto avatakse tema enda Dashboardis.

Kiirväljamakse kaupmehetasu seadista Stripe’i **Connect → Platform pricing tool → Instant Payouts** all: EUR, 1%, fikseeritud tasu 0 €, miinimumi ja maksimumita. Aktiveeri reegel ning kontrolli ühendatud konto `balance.instant_available.net_available` laiendusega, et tasu arvestatakse tegelikult maha. Seejärel määra vastava keskkonna Edge secret `STRIPE_INSTANT_PAYOUTS_ENABLED=true`. Ilma selleta on automaatsed ja tavalised väljamaksed saadaval, kiirväljamakse mitte. Enne hinnareegli eemaldamist lülita see seade välja; test- ja live-reeglid seadistatakse eraldi.

Stripe kuvab ja kogub kaupmehe kinnitatud kiirväljamakse tasu koos väljamaksega. Eraldi kontodebiteerimist ei tehta. Kiirväljamakse tasu ning selle tagastuse sündmus jäävad Stripe’i aruannetesse ja webhooki sündmuste päevikusse; neid ei kajastata Poeruumi 4% müügitasu tuluna. Juuruta koos `stripe-payouts` ja `stripe-webhook`. Kontrollid: `npm run test:stripe-payouts-edge`, `npm run test:subscription-invoices-edge` ja brauseritestid `payout settings have scoped`.
