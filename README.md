# Kogebog

En delt kogebog som statisk web app: opskrifter og tips i et kladdehæfte, med hjælperen Grydelil.

- **Hosting:** GitHub Pages (branch `main`, mappe `/`).
- **Database:** Supabase. `config.js` indeholder kun Project URL og den offentlige nøgle.
- **Kode:** Vanilla HTML, CSS og JavaScript. Ingen build-værktøjer og ingen biblioteker fra CDN.

| Fil | Indhold |
|---|---|
| `index.html` | Sidens skelet og indlæsningsskærmen |
| `style.css` | Notesbog-design |
| `app.js` | Sider, database, begreber, ure, forslag, import |
| `hjaelper.js` | Hjælperen og lyde |
| `tekstlaeser.js`, `filleser.js`, `linkimport.js` | Importér opskrift: links (via funktionen `hent-opskrift`), indsat tekst og filer (Word, PDF, RTF, mail, html, JSON, CSV, tekst). Tekst og filer læses i appen |
| `katalog.js` | Katalog over ingredienser og kategorier: gem, spørg, sortér med Claude |
| `ingvaerktoej.js` | Ingrediensværktøjet i Værkstedet: ryd op i kataloget med forhåndsvisning, kopi og gendan (SQL i `supabase/ingredienser.sql`) |
| `glas.js` | Glas under Indstillinger: frost og sløring. Gemmes kun på enheden |
| `farver.js` | Standardfarver i Designer: farvehjulet justerer rollerne og kategorierne (rækken «standardfarver» i `madplan`) |
| `hjemme.js` | Listen «Hvad har du derhjemme?» på siden Hvad kan jeg lave? (SQL i `hjemme.sql`) |
| `sw.js`, `manifest.webmanifest` | Installér på hjemmeskærm, læs uden internet |

Databasen er låst: alle tabeller har adgangsregler, og appen kræver login. Uden login kan man kun læse layout, farver og ingredienskataloget og se en publiceret opskrift på dens eget link. SQL ligger i `supabase/`, og reglerne for kode og database står i `CLAUDE.md` og `docs/regler/`.

**Format i databasen (ingen ekstra kolonner):**
- `opskrifter.ingredienser` er en liste. `{ "g": "Sovs" }` er en overskrift, resten er `{ m, e, n }`.
- `opskrifter.fremgangsmaade` er tekst: ét trin pr. linje. En linje, der starter med mellemrum, er et deltrin under trinnet over.

## Tilpas siden

Tabellen `tilpasning` gemmer ændringer fra Designer: tekster, størrelser, farver og pladser. Alle kan læse dem, men kun rollen «udvikler» kan ændre dem.

## Kilder og licens
Mange af ingrediensnavnene stammer fra DTU Fødevareinstituttet, *Fødevaredatabasen (Frida)*, version 6.1, https://frida.fooddata.dk, udgivet under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.da). Navnene er ændret (tilstande som «rå» er fjernet, og navnene er sat i ental, sorteret i egne kategorier). Se `supabase/dtu-ingredienser.json` og `supabase/dtu-tvivl.json`.
