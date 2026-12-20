# Poeruumi failide asukohad

Poeruum on üks rakendus. Kaubamaja, e-poed ja müüjate haldus kasutavad sama
projekti koodi. Kohalikud töökaustad eraldavad pooleliolevaid töid; need ei
ole eraldi rakendused ega Raspberry jaoks vajalikud koopiad.

## Kaustad arvutis

Järgmised asukohad algavad kaustast `Documents/CODE/`.

| Kaust | Otstarve |
| --- | --- |
| `Poeruum/` | Põhiharu `main` ja projekti ühine Git-ajalugu. Korrastamisel 20.12.2026 viidud GitHubi põhiharuga samale seisule. |
| `Poeruum-worktrees/kaubamaja/` | Kaubamaja, 3D-vaate ja muusikahalduse pooleliolev töö. Haru `codex/kaubamaja-veebivaade`. |
| `Poeruum-worktrees/sisselogimine/` | Eraldi pooleliolev sisselogimisvaate töö. Haru `codex/sisselogimine`. |
| `Poeruum-arhiiv/2026-12-20/` | Taastamisandmed, lõpetatud tööde kohalikud materjalid ja kasutuselt kõrvaldatud Pi projekt. |
| `siirus-poeruum-web-radio/` | Siiruse eraldi rakenduse töökaust: muusikaprogramm ja helifailide teenindamine. |
| `appzone/` | Appzone'i ettevõtte koduleht. Poeruumi rakendust sealt ei käivitata. |

Töökaustade käivitusjuhend on `Poeruum-worktrees/README.md`. Kaubamaja kohalik
aadress jääb <http://kaubamaja.localhost:5177/?theme=default&mall=3d> ja
muusikahaldus <https://poeruum.ee/admin/kaubamaja?view=music>.

Seitse lõpetatud või kasutuselt kõrvaldatud töökoopiat eemaldati pärast
Git-ajaloo ja kohalike failide kontrolli. Nende harud säilisid ning olemas on
eraldi Git-varukoopia. Kampaaniate kood on põhiharus; selle käivitamiseks ei
ole vanu `Poeruum-black-friday` ega `Poeruum-christmas` kaustu vaja.

Samuti arhiveeriti vana `kruk-kruk-review` kliendieelvaatekoopia. Selle
eraldi Git-ajalugu on säilitatud `Poeruum-arhiiv/2026-12-20/kruk-kruk-review/`
all ning aktiivne kaust eemaldati pärast proovitaastamist. Eelvaate kood
ja hilisemad edasiarendused asuvad Poeruumi põhiharus.

## Failid kaubamaja töökaustas

| Sisu | Asukoht Poeruumi veebiprojektis |
| --- | --- |
| Rakenduse vaated: kaubamaja, e-poed ja haldus | `src/` |
| Kasutusel olev 3D-kaubamaja | `public/kaubamaja3d/` |
| Veebiserver ja serveripoolsed ühendused | `server.mjs`, `shared/` |
| Veebis kasutatav muusikahaldus | `src/AdminMallMusic.tsx` ja `tools/music-admin/` |
| Muusikahalduse aktiivne seadistus ja järjekord | Renderi serverikeskkond ja Poeruumi `mall_music_admin_state` tabel |
| Reklaamtulpade kujunduskavandid | `output/poeruum-totem-concepts/` |
| Kaubamaja lehe kavandid | `output/poeruum-visualizations/` |
| Arendus- ja kontrollijuhendid | `docs/` |

## Arhiiv ja kohalik seadistus

Raspberry pole enam kasutusel. Selle projekt asub CODE all kaustas
`Poeruum-arhiiv/2026-12-20/raspberry-pi/poeruum-raspberry-pi/`.
Arhiiv sisaldab varasemaid seadistusi, meediat, teste, kontrolltulemusi ja
paigalduste varukoopiaid. Seda ei kasutata veebi ega muusika käivitamiseks;
vanad käivitusjuhised kirjeldavad toonast süsteemi.

Appzone'ist varasema teisaldamise manifest asub arhiivi `raspberry-pi/`
alamkaustas: `move-from-appzone-20261220.json`. Töökaustade korrastamise
inventuur, failide kontrollsummad ja taastamisandmed asuvad sama kuupäeva
arhiivi juures. Arhiiv on aktiivsetest rakendustest eraldi.

Ühine kohalik Poeruumi seadistus jääb `Poeruum/.env` faili. Kaubamaja lisaseadistus
asub `.env.local` failis. Muusikahalduse vana kohalik olek `.private/music-admin/` all on üleviimise varukoopia; aktiivset järjekorda hoiab serveri andmebaas.
Need ning `output/` on Gitist eiratud. Arhiiv ja privaatne seadistus ei kuulu
avalikku ehituspaketti. Korrastamine ei avalda veebiversiooni.
