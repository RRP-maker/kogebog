# Layout, tekst og farver

Læs, når du ændrer placering, afstande, tekststørrelser, farver eller radier.

- **Blød regel (2.54.0, for alle):** layoutmotoren (`blod.js`) lægger alt i siden og arket på et 8 px-gitter (`--trin`). Linjerne i baggrunden er 32 px. Kasser (kort, felter, knapper, rækker) får top, venstre kant og højde i hele trin. Fri tekst får luft over sig, så grundlinjen står på linjen. Skriv ingen `top`-forskydninger, polstring eller margener for at ramme gitteret: motoren gør det.
- **Ingen afstand som standard:** elementer ligger op ad hinanden. Luft er et **mellemrum** (`.mellemrum`, 8, 16, 24, 32, 48 eller 64 px, `Blod.MR`), som motoren laver af margener, og som Designer kan se. Grupper: mindre luft inden i en gruppe end mellem grupper.
- **Mål og tokens** står øverst i `style.css` i to lag: rå (`--trin`, `--afs-1`…`--afs-8`, `--r-0`…`--r-32`, `--r-pille`, `--tryk-min`, `--tryk-touch`) og roller (`--knap-h` 56, `--chip-h` 40, `--kort-r`, `--felt-r`, `--ark-r`, `--nav-r` …). Komponenter bruger roller, aldrig tal. Tryk-mål mindst 48 px (`--tryk-min`).
- **Tekst:** `tekst-s` / `tekst-m` / `tekst-l` / `tekst-xl` = 17 / 20 / 24 / 29 px med 32 px linjehøjde. Standard er `tekst-m`. Overskrifter har egne størrelser. Flerlinjefelter vokser i hele rækker (`rkVokser` i `app.js`).
- **Ukendte klasser er fine:** et nyt element får gitter og nøgle uden ændringer i `tilpas.js` eller CSS (opt-out). Indmad i et element, der ikke skal være sit eget, får `data-del`.
- **Smalle skærme og stor tekst:** det, der skal ombrydes under 320 px, står i blokken `@media (max-width: 319px)` nederst i `style.css` (knapper ombrydes, knap ved titel går ned). Tekst i et trin (`ol.trin > li`) står i et `p`, ikke løst i `li`, ellers ligger felterne under den ikke på trinnet.
- **Farver:** komponenter bruger kun roller fra `:root` i `style.css` (`--gem`, `--tilpas`, `--slet`, `--annuller`, `--hjaelp`, `--hovedhandling`, `--kat-…`, med `--paa-…` og `…-kant`), aldrig `--raa-…` eller hex. En ny rolle får lys og mørk værdi og målt kontrast (tekst 4,5:1, kant 3:1).
- **Knapper:** `.knap` + én rolle (`gem`, `hoved`, `slet`, `annuller`, `tilpas`, `hjaelp`) eller ingen (glas). Rød kun når noget går tabt. Luk, Fortryd og Gentag er runde (`Ikoner.rund`) med `aria-label`. Tilbage og Frem er én pille (`Ikoner.tilbage`, se Tilbage og Frem).
