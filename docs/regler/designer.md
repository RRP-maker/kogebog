# Designer, nøgler og Grydelil

Læs, når du ændrer `tilpas.js`, nøgler, lister, der kan tilpasses, eller Grydelils trin.

- **Ukendte klasser er fine:** et nyt element får gitter og nøgle uden ændringer i `tilpas.js` eller CSS (opt-out). Indmad i et element, der ikke skal være sit eget, får `data-del`.
- **Nøgler:** motoren giver alt en nøgle (`data-bn`) ud fra sidens sti og placering. Et element, der skal have en fast nøgle (fordi Grydelil eller en tilpasning peger på det), får `data-tpid` (kun bogstaver og bindestreger). Felter, der hænger sammen (alle «Gem», alle «Luk»), deler `data-tpid`. Tilbage-knapper deler `tilbage`. Gamle tilpasninger gemt på teksten (`side|tekst`) gælder, til feltet ændres første gang.
- **Designer** (`tilpas.js`): alt med en nøgle kan vælges og flyttes, også data, skrivefelter, opskriftens tekster, knapperne under skrivefelter, låste felter og felter i popupvinduer (op og ned i vinduet). Data og skrivefelter: plads og stil, aldrig indhold (`erIndhold`, `DATA`, `data-tpdata`). Et felt flyttes i rækkefølge (`efter` = nøglen før, `^nøgle` = før, `i:nøgle` = først i en beholder) med en plads for smal (under 744 px) og bred skærm. Kun låste felter har en forskydning i px, på trin. Alt gemmes i `objekter`. «Vis afvigelser» ligger under «Tilføj».
- **Lister:** gentagne elementer deler `data-tpid` og har `data-tpinst` (eller er motorens liste, `data-bnl`). En liste flyttes som sin beholder (`listeAf`), en del af en skabelon ens i alle. Kun farve og baggrund kan afvige for ét element.
- **Grydelil** peger på en nøgle (`maal: 'data-tpid'` eller `data-flyt`), ikke på CSS-klasser. Et trin, hvis felt ikke findes, springes over.
