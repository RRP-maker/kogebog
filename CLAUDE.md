# Kogebog

Statisk web app på GitHub Pages med Supabase som database. Vanilla JavaScript, HTML og CSS. Ingen build og ingen pakker. Alt skal være gratis. Svar på dansk, og skriv korte, pædagogiske tekster i appen.

## Færdig betyder
- **Tjekket er bestået i den størrelse, ændringen kræver:**
  - lille ændring: `S=` (sider) og `B=` (bredder) i `tjek/maal.py`
  - layout på flere sider: hele `python3 tjek/maal.py ud.json`, og `--opsum ud.json` viser fundene
  - database, login eller adgang: også testmatrixen i `supabase/profiler/`
- Mål en lokal kopi før push: `python3 -m http.server` og adressen som andet argument. Ellers måles den live side.
- Se selv på skærmbilleder i mobil- og desktopbredde, og læs konsolfejl. Scriptet fanger ikke alt.
- Nye fund rettes eller skrives i `ÆNDRINGER.md`. Skriv, hvad der ikke er tjekket.
- Fejler et kontrolpunkt, så stop og spørg.
- Hæv `version` i `index.html`, når appen ændres, og skriv en linje i `ÆNDRINGER.md`. Brug ikke git-tags.
- Netværket skal tillade `rrp-maker.github.io` og `*.supabase.co`.

## Databasen: gør fejl mulige at fortryde
Der er kun én database, og den er live. Rasmus kan ikke vurdere SQL, så du har ansvaret for kontrollen. Før en ændring af strukturen eller af andre data end testkontoens:
1. Se tabellerne, og kopiér de berørte til et låst skema, som appen ikke kan læse. Slet kopien, når ændringen er bekræftet, senest efter 7 dage.
2. Prøv ændringen og testmatrixen i en transaktion, der rulles tilbage.
3. Lad én ny subagent gennemgå ændringen mod opgaven, sikkerheden og risikoen for tabte data. Ret, hvad der betyder noget.
4. Kør den med `apply_migration`, gem SQL'en i `supabase/profiler/`, og kør testmatrixen og `get_advisors` (security).
5. Går noget galt, så stop, gendan fra kopien, og fortæl det.

Spørg kun Rasmus, når valget er hans: når data forsvinder for nogen, når andre kan se mere end før, eller når brugerne mærker det. Spørg i almindeligt sprog om følgen, uden SQL.

**Testkontoens adgangskode:** Lav en ny tilfældig kode i en fil uden for repoet (fx i `/tmp`, chmod 600). Skriv den aldrig i chat, SQL, output eller repo. Beregn bcrypt-hashen lokalt (`$2a$`), og send kun hashen. SQL'en må kun ændre `encrypted_password` for testkontoens præcise id og mail og skal rulles tilbage, hvis der ikke ændres præcis én række. Giv koden til scriptet i `KOGEBOG_KODE` og mailen i `KOGEBOG_MAIL`.

## Gælder altid
- **Adgang:** appen virker kun med login. Kald til Supabase går gennem `api()` eller `Konto.hoved()`, aldrig egne `fetch` med `apikey`. Giv aldrig `anon` adgang til en tabel. Svar fra Supabase gemmes aldrig på enheden.
- **Husstande:** alt, der læser eller skriver `hjemme`, `madplan`, `favoritter` (husstandens) og `stjerner`, filtrerer på `husstand_id`.
- **Personoplysninger:** en ny tabel eller kolonne skal med i `min_eksport()` og `adgang.slet_data()` og nævnes i privatlivsteksten i `om.js`.
- **Private opskrifter:** Rasmus åbner kun andres gennem `rasmus_aabn`, som logger det. Ingen vej udenom.
- **Publicering:** `publiceret` og `vis_navn` sættes kun af ejeren. Uden login læses en opskrift kun gennem `rpc/publiceret_vis`.
- **Nøgler:** kun Supabase-adressen og den offentlige nøgle i `config.js`.
- **Farver:** kun roller fra `:root` i `style.css`, aldrig `--raa-…` eller hex. Ny rolle: lys og mørk værdi og målt kontrast (tekst 4,5:1, kant 3:1).
- **Knapper:** `.knap` + én rolle eller ingen. Rød kun, når noget går tabt. Tryk-mål mindst 48 px.
- **Layout:** motoren (`blod.js`) lægger alt på et 8 px-gitter. Skriv ingen forskydninger, polstring eller margener for at ramme det. Vandrette rækker får selv pile af `raekke.js`.
- **Ord:** «Tilpas» = ændre indhold. «Designer» = layoutværktøjet. «Rediger» bruges ikke.

## Læs, før du arbejder med
- placering, afstande, tekst, farver: `docs/regler/layout.md`
- rækker, menuer, Tilbage og Frem, steppere, skydere, animation, bjælken: `docs/regler/komponenter.md`
- Designer, nøgler (`data-tpid`), Grydelil: `docs/regler/designer.md`
- en bestemt side eller en ny side: `docs/regler/sider.md`
- opskrifter, ingredienser, billeder, import, login, husstande, sletning, publicering, databasen: `docs/regler/data.md`
- venner, deling, børn, anmeldelser, vilkår, Rasmus' adgang: `docs/regler/venner-og-boern.md`
