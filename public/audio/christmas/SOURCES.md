# Jõulumaa heli

`christmas-village.mp3` on originaalne instrumentaal „Kingiküla kuljused”.
Mänguline tšelesta meloodia, pizzicato-keelpillid, klarnetivastused, kontrabass,
pehmed keelpillid, harf ning vaikne tamburiini ja triangli rütm. Laulu pole.

- 32 takti, 58,18-sekundiline korduv pala, 132 lööki minutis.
- Stereo MP3, 32 kHz, 96 kbit/s; ligikaudu 700 KB, sihtvaljus −19 LUFS.
- Kompositsioon: `scripts/generate-christmas-music.mjs`.
- Renderdamine: olemasolev `scripts/render-flight-score.swift`, macOS-i süsteemne
  General MIDI pillipank läbi AVAudioUnitSampleri. Pillipanka ei levitata;
  brauserisse jõuab ainult valmis muusikapala. Teiste muusikapalade salvestisi
  ega meloodiaid ei kasutata.
- Taasloomine macOS-is: `DEVELOPER_DIR=/Library/Developer/CommandLineTools node scripts/generate-christmas-music.mjs`
  (vajab olemasolevaid Command Line Toolsi ja FFmpegi).
- Kolmest renderdatud kordusest kasutatakse keskmist, et kaja jätkuks loo piiril.

Kuljused, paki lumme maandumine, pakkimispaberi sahin, ukse puidune heli,
lumised sammud, lennusahin ja kingituse helin sünteesitakse kohapeal koodis
`src/themes/christmas/christmasAudio.ts`. Lühikesed helipuhvrid luuakse ühe korra
esimesel sisselülitamisel ning neid kasutatakse uuesti. Ajastus järgib sama
52-sekundilist lugu nagu tegelased. Muusikapala kordub sellest sõltumatult.

Helide loomiseks ja esitamiseks ei kasutata tasulisi teenuseid, väliseid
heliteeke ega võrgu-API-sid. Kõik failid serveeritakse koos rakendusega.
