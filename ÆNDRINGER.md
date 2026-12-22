# Ændringer i Kogebog

Nyeste øverst. Hver version har sit eget commit. Beslutninger skrives under versionen.

## Natlig kopi af databasen (22. dec. 2026, ingen ny appversion)
- **Hver nat** gemmes alle Kogebogens tabeller i det låste skema `kopier` i samme database (`supabase/profiler/17-natlig-kopi.sql`, migration `profiler_17_natlig_kopi`). Kopier slettes, før de er 7 dage gamle. Ingen eksisterende tabeller er ændret.
- **Tjekket:** første kopi 44 tabeller og 1.833 rækker. Det planlagte job er set køre af sig selv (flyttet midlertidigt til dagtid og sat tilbage). `opskrifter` gendannet til en midlertidig tabel: 50 af 50, ingen forskelle. Appens offentlige nøgle bliver afvist udefra. Testmatrix 17: 41 ok, 16: 57 ok. `get_advisors`: kun to nye INFO-fund (RLS uden politik på kopierne, med vilje).
- **Plads:** ca. 2,9 MB pr. kopi, omkring 45 MB for hele databasen med en uges kopier. Grænsen er 500 MB. Over 350 MB tages ingen kopi, så kopierne ikke kan låse appen.
- **Beslutning:** login (mail og adgangskoder) kopieres ikke, så en slettet konto kan ikke gendannes herfra. Billedfiler er heller ikke med. Kopierne er ikke med i `min_eksport()` og `slet_data()`, fordi de udløber af sig selv.
- **Ikke gjort endnu:** privatlivsteksten i `om.js` siger stadig 30 dage. Den nye tekst venter på Rasmus' ja.

## 2.62.1 · Slutmåling (fase 14)
- **Målt** med det nye `tjek/maal.py` (skyens Chrome, testkontoen, skrivninger opfanget, reduceret bevægelse): 50 sider med login og 4 uden, ved 340, 390, 430, 744, 820 og 1024 px, mørkt tema ved 390 og 1024 og stor tekst (150 % zoom på 390 px = 260 CSS-px). Før (live 2.62.0): 96-123 fund pr. bredde og 216 ved stor tekst, heraf 36-48 på Værkstedets Designer-side og 13-26 fra arket «Nye vilkår» over forsiden. Efter: 0 fund på alle sider undtagen Designer-siden (én farveprøve 4 px fra trinnet, og to chips uden for skærmen ved 260 px). To ruder i mørkt tema gav én gang 46 fund midt i et sideskift; målt igen: 0. Ingen konsolfejl.
- **To ruder (iPad og Mac):** opskriften til højre stod 4 px ved siden af trinnet, og dens tekst stod ikke på linjerne (15 fund). Motoren finder nu en linje i et gitter ud fra kanten med margen (listen har -16 px) og lægger fri tekst på linjerne i en upyntet kolonne. Luk og Fuld skærm står på trinnet (ingen -6 px).
- **Stor tekst og skærme under 320 px:** knapper ombrydes i stedet for at gå ud over skærmen, «Ny opskrift» og «Nyt tip» går ned under titlen (før stod «Opskrifter» med ét bogstav pr. linje), ingredienslinjerne i Tilpas har knapperne under feltet (før var feltet 18 px bredt), søgefeltet har valget under sig, listen viser ikke billeder (titlen får pladsen), og stjernerne ombrydes. Fliserne på forsiden deler ord med bindestreg.
- **Tryk-mål:** «i 3 opskrifter» under et tip er 48 px højt (før 32). Farverne på Værkstedets Designer-side er 32 px med 48 px tryk-flade uden overlap (før 24/42 med overlap), og farvenavnene 48 px.
- **Gitter:** knapper i ark står på trinnet (arkets højre polstring retter bredden, og `.rakke` har 8 px mellem knapper i stedet for 10). Trinenes tekst i Importér, Ret med Claude, Hvad har vi hjemme og Claude-siderne står i et `p`, så felterne under den ligger på trinnet. «Hent rapporten» i gennemsigtighed hedder «Hent som CSV (zip)», så den kan være på en smal skærm.
- **Gitterscriptet:** et åbent ark tælles ikke som overlap med siden bag det, og begreber i et trin (som links i en sætning) er undtaget fra tryk-målet (WCAG 2.5.8).
- **Ikke målt:** landingssiderne med et rigtigt link, Opret konto med en ny konto, Safari/WebKit og iPhone, skærmlæser, menuer midt i animationen (succeskriterie 7) og siderne mod tegningen (8) er ikke gentaget; de blev målt i fase 4 og 7-12. Testkontoen har accepteret de nye vilkår (2026-12-16) og fået en ny adgangskode (kun i skyen).

## 2.62.0 · Publicér (fase 13)
- **«Publicér» i «Hvem kan se den?»:** det fjerde valg (ikonet `verden`). Alle med linket (`#/se/<id>`) kan læse opskriften, også uden konto. Den står ikke i lister eller søgninger. Aldrig forvalgt. Trækkes tilbage ved at vælge et andet valg. Ejeren vælger «Vis mit navn» (standard til). Efter publicering vises linket med QR-kode, og «Del linket» står i arket.
- **Hvem må:** kun ejeren, kun voksne med lov til at dele uden for husstanden, ikke importerede opskrifter (teksten er en andens). Databasen tjekker det (`adgang.vagt_publiceret`). Børn og importerede ser en kort forklaring.
- **Afgjort af Rasmus 16. dec.:** pause og låst konto skjuler ikke en publiceret opskrift; fjernet (anmeldelse) gør. Gives den videre, forbliver den publiceret. Navnet skjules dog, til den nye ejer vælger, og et barn kan ikke eje en publiceret opskrift (så trækkes den tilbage). Importerede kan ikke publiceres.
- **Den offentlige side:** opskriften, egne billeder (aldrig billeder fra kilden), navnet hvis ejeren har valgt det. Logget ind: Gem (bogmærke under Opskrifter › Delt med mig), Kopiér til mine (hvis ejeren tillader det) og Anmeld. Uden login: «Log ind for at gemme den» og Anmeld som mail.
- **Besked, når en gemt opskrift forsvinder** (fjernet af Rasmus, trukket tilbage eller slettet), under Profil › Beskeder med grunden. Ved «fjernet» står reglen, ikke begrundelsen til ejeren (den kan nævne ejeren).
- **Database (`profiler_16_publicer`, `profiler_16b_publicer_anon`):** kolonnerne `publiceret` og `vis_navn`, tabellen `gemte`, funktionerne `publiceret_vis` (også anon), `gem_publiceret`, `gemte_vis`, en lagerpolitik for billeder til publicerede opskrifter, og `anmeld` og `opskrift_kopier` virker for publicerede. Testmatrix 57 ok. `get_advisors`: kun de kendte advarsler om funktioner.
- **Tekster:** privatlivsteksten (hvad gemmes, hvem kan se hvad, kort udgave), vilkårene punkt 3, teksten til børn og «Hvem kan se hvad?» under Privatliv. `Om.VERSION` er 2026-12-16, så voksne accepterer igen.
- **Målt** (skyens Chrome mod en lokal kopi): den offentlige side uden login mod den rigtige database (ikke fundet) og med opfangede svar ved 340, 390 og 1024 px, lyst og mørkt: 0 fund. Arket, Beskeder og listen med opfangede svar (falsk login): ingen nye fund; «Skift» og de to ruder har de samme fund som 2.61.0.

## 2.61.0 · Sider F: Værkstedet (udkast 2, fase 12)
- **Forsiden (B):** tre tal øverst (ingredienser til gennemgang, anmeldelser og klager, foreslåede tips), «Venter på dig» med Ingredienser, Anmeldelser og Foreslåede tips (hver med antal) og «Værktøj» med Designer, Private opskrifter og Billeder. Designer og Billeder er flyttet til egne sider (`#/vaerksted/designer`, `#/vaerksted/billeder`) med de samme felter og `data-tpid` som før. Forsiden henter kun det, Rasmus' rolle må læse; et tal, der ikke kunne hentes, står som «–».
- **Anmeldelser (A):** faner Venter, Afgjort, Klager og Rapport. Hver anmeldelse og klage er en række (billede, titel, grund og tid), der folder sig ud til det hele som før (Afgør, Pålidelig indberetter, Fare for liv, Tvist, Advar, Svar på klagen). Tilmelding, rapporten og hentning af begrundelser ligger under Rapport.
- **Ingredienser (A):** forsiden har «Til gennemgang» og de foreløbige ingredienser øverst og «Værktøj» under: DTU-forslag, Kategorier og aliaser, Ret med Claude og Sikkerhedskopier (`#/vaerksted/ingredienser/dtu|regler|claude|kopier`). Selve værktøjet (regler, kataloget, Claude-flowet, kopier) er uændret; «Se» ved en gennemgang går til Kategorier og aliaser med søgningen sat.
- **Tips (A):** kort med Afvis, Ret og Godkend i faner: Venter og Appens tips (de godkendte, kun til læsning). «Godkend med rettelse» hedder nu «Ret» på knappen.
- **Adgang (B, tilpasset):** kortet «Alt skrives i ejerens log», teksten om, hvornår man må, og knappen «Åbn en privat opskrift», som åbner formularen i et ark. Opskriften står under teksten, kun til læsning, som før.
- **Nyt i koden:** `Vaerksted.faner`, `Vaerksted.panel` og `Vaerksted.rk` (faner og rækker, som alle fem sider bruger; fanen huskes, mens siden tegnes igen). CSS står nederst i `style.css` under «Sider F». Rækker, der folder ud, er `details.vk-rk`.
- **Afvigelser fra tegningen:** (1) Tallene «brugere» og «opskrifter» er ikke med: Rasmus må ikke læse andres opskrifter eller profiler, så de kræver en ny databasefunktion (kun tal). (2) Adgang viser ikke loggen: `rasmus_adgang` kan kun læses af ejeren, så en log til Rasmus kræver en ny politik. Knappen står i siden og ikke i en fast bjælke (den bruges i formularer). (3) Afvist og Godkendt i Tips: Rasmus kan ikke læse afviste tips (kun ejeren ser afslaget), og godkendte er appens tips, så fanen hedder «Appens tips». (4) Anmeldelser og klager åbner som rækker, der folder ud, og ikke på en side for sig. (5) Ingredienser har ikke søgefeltet «Find en ingrediens» på forsiden (det ligger under Kategorier og aliaser), og rækkerne i «Til gennemgang» har ikke kategori-chip: de er som i værktøjet før. «Kategorier» og «Regler og aliaser» er én side.
- **Målt** (skyens Chrome mod en lokal kopi med opfangede svar fra Supabase, ingen login og ingen skrivning, reduceret bevægelse): alle ti sider ved 340, 390 og 1024 px, lyst og mørkt, og fanerne Afgjort, Klager, Rapport og Appens tips samt åbne rækker: 0 afvigelser på forside, Anmeldelser, Tips, Adgang, Ingredienser (forside, DTU, Kategorier og aliaser, Sikkerhedskopier) og Billeder. Kendte fund, som var der før og er uændrede: Designer-siden har farvevælgerens knapper og tekst (`.glas-farve`, `#sf-status`, chip «Hvid» uden for skærmen ved 340 px), og «Ret med Claude» har «Åbn Claude» og skrivefeltet 2-4 px fra trinnet. Arkene (Adgang, Ret et tip) måles med 4 px forskydning i venstre kant, som alle ark. Ikke testet: en rigtig anmeldelse, et rigtigt tip eller en rigtig opskrift (kun læsning blev prøvet), Safari og iPhone, skærmlæser.

## 2.60.1 · Invitér sender en besked, og en husstand gør jer til venner
- **Invitér (Rasmus 15. dec.):** «Invitér» ved en ven i arket «Invitér til …» sender nu en invitation, der står under vennens Beskeder («Venter på dit svar», Nej tak og Gå med). Rækken viser «Inviteret» med «Fortryd», som trækker den tilbage. «Send et link til en anden» er som før. En invitation virker i 14 dage, og en ny invitation til samme person fornyer den.
- **Venner ved en husstand:** siger man ja til en husstand, med invitationen eller med linket, bliver man venner med den, der inviterede. Et barn uden lov til venner kommer med i husstanden (og venter på en voksen som før), men bliver ikke venner. Teksten på invitationslinket siger det igen.
- **Forsidens kort «Beskeder»** tæller også invitationer.
- **Databasen** (`supabase/profiler/14-husstandsinvitation.sql`, migration `profiler_fase14_husstandsinvitation`): tabellen `husstand_invitationer` (kun gennem funktioner) og `husstand_inviter`, `husstand_invitation_traek`, `husstand_inviterede`, `mine_invitationer` og `husstand_invitation_svar`. `adgang.goer_venner` gør to personer til venner, hvis begge må. `link_brug` gør jer til venner ved en husstand. `slet_data`, `min_eksport` og det daglige job (sletter udløbne) kender tabellen. Privatlivsteksten nævner invitationerne (en linje; `Om.VERSION` er ikke skiftet). Testmatrix: 35 ok, 1 forventning rettet (se filen). `get_advisors`: ingen nye fund ud over de kendte mønstre (tabel uden politikker, funktioner for `authenticated`).
- **Målt** med opfangede svar ved 390 px: Invitér, Fortryd og Beskeder virker, gitterscriptet 0 fund på Beskeder.

## 2.60.0 · Sider E: uden bjælke (Log ind, Opret konto, Spærret konto og landingssiderne)
- **Uden bjælke:** Log ind, Opret konto, statussiden for børn (`#/konto`) og linkene (`#/invitation`, `#/ven`, `#/del`, `#/samtykke`) har hverken bjælke eller Grydelil (`body.uden-bjaelke`, `UDEN_BJAELKE` i `app.js`). Tilbage og Frem er der stadig.
- **Log ind (B):** en velkomst øverst og ét kort «Kom i gang» med Google, mail, «Send en kode» og «Brug adgangskode». Kode- og adgangskodesiderne er som før. Rasmus' gemte tekst gør overskriften «Hvad skal vi lave?» til «Kogebogen» (tilpasning gemt på teksten), også her.
- **Opret konto: navn (C):** viser øverst, hvordan andre ser dig (ikon, navn og @brugernavn), mens man skriver. Nyt: «Brugernavn (valgfrit)», tjekkes, når feltet forlades. «Er du under 15 år?» er flyttet hertil som to faner (Ja, Nej). Børn ser teksten om data, voksne linkene til vilkår og privatliv. Konti med Google oprettes her; konti med mail går videre til adgangskoden.
- **Opret konto: adgangskode (A):** ét felt med «Vis», og kravene vises undervejs: mindst 10 tegn (før 8) og ikke en af de mest brugte (en kort liste i `konti.js`). «Opret konto» opretter kontoen, «Spring over. Jeg bruger kode på mail» opretter den uden adgangskode. Brugernavnet sættes lige efter `profil_opret`; fejler det, står det i beskeden, og kontoen er oprettet.
- **Børn (B):** «Næsten klar, Ida» med tre trin i et kort. Trin 2 har «Vis QR-kode» (arket) og «Send link» (telefonens del-menu, ellers arket). «Tjek igen», fristen, teksten om data, Log ud og Slet kontoen er bevaret.
- **Spærret konto:** illustration, «Din konto er på pause», hvornår den slettes, «Bed din forælder om et nyt ja» (et ark med en besked og et link til Profil › Børn), «Hent dine opskrifter» (samme zip som Hent dine data), «Tjek igen» og «Skift konto».
- **Landingssiderne (A):** samme top på alle (stort ikon, overskrift) og svarknapperne Nej tak og ja (`Profil.forhaand`, `linkSvar`, `linkDoed`). Uden login går ja-knappen til Log ind, og linket huskes som før. Nej tak glemmer linket. Et udløbet link siger det med det samme, også før login.
- **Samtykke:** top som tegningen, «Det siger du ja til» med hele teksten (`Om.SAMTYKKE`, uændret, så `Om.SAMTYKKE_VERSION` er ikke skiftet), og Annuller og «Sig ja» nederst. Er man voksen i én husstand, er spørgsmålet om husstanden to faner (Ja, Ikke nu).
- **Ikonvalget** har faste spor à 72 px (også i arket under Profil), så ikonerne står på gitteret.
- **Afvigelser fra tegningen:** (1) Invitationen viser ikke antal personer og opskrifter eller medlemmernes ikoner, venne-linket ikke @brugernavn og «Mette har 4 delte opskrifter», og den delte opskrift ikke kategori, tid og ingredienser: `link_kort` og `link_vis` giver kun navn, husstand og titel. Det kræver en skemaændring (og for «før login» en afvejning af privatliv). (2) «Siger du ja, bliver du og Far også venner» er udeladt: det sker ikke i databasen. (3) «Venner kan … sende beskeder» er udeladt (findes ikke). (4) «Gem i min kogebog» hedder «Få opskriften»: den lægges under «Delt med mig», den kopieres ikke. (5) Trin 3 «Vi giver dig besked» er «Tryk Tjek igen, når din forælder har sagt ja» (der sendes ingen besked). (6) Måned og år står under hinanden (side om side kunne de ikke stå på gitteret). (7) Log ind har stadig «Sådan bruger Kogebogen dine data» i stedet for linkene Om og Privatliv (den korte privatlivstekst ved tilmelding).
- **Målt** (skyens Chrome med opfangede svar fra Supabase, ingen login og ingen skrivning, reduceret bevægelse): alle ni sider ved 340, 390 og 1024 px, lyst og mørkt ved 390: 0 afvigelser, bortset fra links inde i en sætning (vilkårene, privatlivsteksten), som er 32 px høje (WCAG 2.5.8 undtager links i tekst). Bjælken er skjult på alle. Flowet navn → adgangskode → oprettet er kørt for en voksen og et barn med opfangede svar. Ikke testet: en rigtig ny konto (kræver mail og en invitation), Google, Safari og iPhone, skærmlæser.

## 2.59.0 · Sider D: Indstillinger, Privatliv og data, Konti, Slet konto og Om
- **Indstillinger** (C, tætte rækker): Udseende og Standardfilter viser deres værdi og åbner et bundark med valg (`valgArk`). Vis Grydelil, Lyde og To ruder er kontakter. Glas har en side for sig (`#/profil/indstillinger/glas`). Nyt: «Vis velkomst igen» (Grydelils velkomst, `Hjaelper.velkomst`), og «Genindlæs appen» er en række. Linjen om kilder er væk (står under Om).
- **Privatliv og data** (B): «Kort sagt» med fire løfter øverst og fire rækker under: Hvem kan se hvad?, Hent dine data, Rasmus' adgang og Slet konto. Hver har sin side (`#/profil/privatliv/hvem|hent|rasmus|slet`). Teksterne er de samme som før.
- **Slet konto** (C): spørger tydeligt (cirkel, «Vil du slette din konto?»), viser stadig, hvad der sker, og man skriver SLET, før knappen kan trykkes. Opskrifterne gives videre i et ark (række «Giv opskrifterne videre»), og «Nej, behold den» står under. Funktionen `konto_slet` og alt, der sker ved sletning, er uændret.
- **Konti på denne enhed** (A): et kort pr. konto med avatar, status, «Log ud» og enten «Skift til» eller «Beskyt kontoen» (knap med `aria-pressed` i stedet for kontakt).
- **Om Kogebogen** (A): en rolig liste med seks rækker, kortet «Har du en idé eller en fejl?» (mailto) og versionen. De seks tekster (Vilkår, Privatliv, Børn, Gennemsigtighed, Kontakt, Kilder) har overskrift, «Gælder fra» (Vilkår og Privatliv) og «Spørgsmål?» nederst. Selve teksterne er ikke ændret, så `Om.VERSION` er ikke skiftet.
- Afvigelser fra tegningen: «Rasmus' adgang» viser ikke antal gange (det kræver et kald, før man åbner siden). «Hvem kan se hvad?» er en kort side med et link til hele privatlivsteksten. Kontoens mail står ikke på kortet (den gemmes ikke på enheden).

## 2.58.2 · Pæne hylder
- **Hylder:** pilene stod inde over kortene, og i en kort række lå de to pile oven i hinanden (ligner en ekstra pille). `Raekke` rykkede pilene lige så langt ind fra siden som ned fra toppen, så en høj række fik pilene langt inde. Nu højst et trin fra kanten, og udtoningen er smal igen. Gælder alle vandrette rækker.
- Tid og stjerne står nederst i alle kort i en række (linket fylder kortet), og efter et swipe stopper hylden ved et helt kort lige inden for pilen (`scroll-snap`, `scroll-padding` = `--ud-fuld`).
- Gitterscriptet: 0 ved 340, 390 og 1024 px. Rullet helt til enden af en hylde står kortene ikke på trin (rækkens bredde), som før.

## 2.58.1 · Tips som tags og runde avatarer
- **Tips:** sedlerne ligner nu notesbogs-tags: skårne hjørner foroven, et hul med forstærkningsring og en let glans. Stadig ikke skæve.
- **Avatarer:** cirklen om profilikonet var oval (48 × 56 px), fordi motoren lagde ikonet i cirklen som en beholder og gav den luft over sig. `.avatar`, `.hik`, `.trist` og `.ok-m` er nu kasser for motoren og gitterscriptet (`KONTROL`). Gælder alle sider.
- Gitterscriptet: 0 afvigelser (kun det gamle «Husstand: …»-link) ved 340 og 1024 px, mørkt tema.

## 2.58.0 · Sider C: Tips, Husstande, Beskeder, Venner og Børn (udkast 2, fase 9)
- **Tips (C, seddeltavle):** «Tips» og «Nyt tip» i samme række, så filtrene Alle, Mine og Husstanden (og Appens for udvikleren). Tippene er sedler i to kolonner (én under 360 px) i farverne `--fl-…`, med en knappenål, forfatterens avatar og «i N opskrifter». Egne tips åbner et ark med Tilpas, Foreslå til alle og Slet. «Tilføj med Claude» er fjernet fra siden (Claude er kun i Værkstedet).
- **Husstande (A):** «Vis husstand» som valg øverst (med «Alle husstande»), «Dine husstande» som rækker med avatarer, og «Opret husstand». **Én husstand (B):** husstandskort med tal for opskrifter, tips og medlemmer, «Hvem bor her?» som vennekort, «Invitér en mere» og «Forlad husstanden». **Forlad (C):** spørger tydeligt, viser hvem der bliver, og «Nej, bliv». Valgene om opskrifter og kopi er uændrede.
- **Invitér (B):** søgefelt over en liste af venner («Er allerede med» eller «Invitér») og «Send et link til en anden». Et link bruges kun én gang og virker i 14 dage.
- **Beskeder (A):** «Venter på dit svar» (venneanmodninger og tilbud om opskrifter, Nej tak og Ja tak) og «Tidligere» (afgørelser, advarsler og svar). **Venner (B):** faner (Venner, Find, Inviter) og vennekort. **Børn (A) og Et barn (A):** «Venter på dit ja» øverst, børn i dine husstande som rækker, og alt om ét barn på én side. «Forælder» hedder nu «Administrerende voksne» og knappen «Gør X til administrerende».
- **Nyt i koden:** byggeklodserne `Profil.avatar`, `hik`, `stak`, `venkort` og `besked` bruges på alle siderne. CSS'en står samlet nederst i `style.css` under «Sider C». Motoren lægges igen, når en fane i Venner vises (`Blod.ret()`), fordi skjulte felter ikke er lagt.
- **Afvigelser fra tegningen:** (1) Sedlerne er ikke skæve, fordi gitterscriptet måler kassernes omkreds. (2) «Invitér» ved en ven laver et engangslink i stedet for en direkte invitation, fordi databasen ikke har en invitation til en husstand (kræver en ny tabel og en ny type besked). (3) Det lille QR står først efter «Send et link til en anden». (4) Tallet «dage» i husstandskortet er «medlemmer». (5) Børns alder kendes ikke; den regnes ud fra datoen, de fylder 15. (6) «Se og sig ja» er direkte Nej tak og Ja tak, med husstand og voksne i teksten. (7) «Fjern som ven» ligger på personens side, fordi Venner B ikke har en fjern-knap. (8) «Send besked» er ikke bygget (der findes ingen besked fra person til person).
- **Gitterscriptet (`Gitter.tjek({ trin: 8 })`):** 0 afvigelser på alle ni sider ved 340, 390, 430, 744, 820 og 1024 px, lyst og mørkt. Kun ét kendt fund, som også findes på Opskrifter og er ældre: linket «Husstand: …» over listerne er 23 px højt. Skuffer og ark (Invitér, tipvalg, linkarket) måles med 4 px forskydning i venstre kant, også i det gamle linkark; motorens eget gitter i arket er ikke ændret. Testet med opfangede svar fra Supabase (ingen login og ingen skrivning). Ikke testet: Safari og iPhone, skærmlæser, rigtige gemninger, stor tekst i browseren.
- **Rest:** ruten `#/tipsimport` og `ClaudeEkstra.tipsSide` er nu døde og kan ryddes i en senere version.

## 2.57.0 · Sider B: Opskrifter, En opskrift, Ny opskrift, Tilpas, Lav retten og «Hvem kan se den?» (udkast 2, fase 8)
- **Opskrifter (A med Liste, Gitter og Hylder):** «Opskrifter» og én knap «Ny opskrift» i samme række. Knappen åbner et ark med «Skriv selv», «Fra et link» og «Fra en fil», som går til Ny opskrift med valget sat (`#/opskrifter/ny/egen|link|fil`). Søgefeltet står over filtrene. Under filtrene: antal retter og valget Liste, Gitter eller Hylder (`opskriftVisning`, følger kontoen). Liste: ét kort med en række pr. ret (billede eller kategoriens ikon, navn, kategori og køkken, «Delt af …» eller «Privat», stjerne). Gitter: kort i kolonner. Hylder: én vandret række pr. gruppe (Favoritter, så kategorierne), med pile fra `Raekke`. «Importér opskrift» er væk fra listen (findes stadig som `#/import` via Ny opskrift).
- **Søgning med personer:** knappen ved søgefeltet skifter mellem Alt, Navn, Ingredienser og Personer. Alt og Personer finder også dem, der har lavet opskrifterne: personer øverst, så «Opskrifter af …». Personer søger også i databasen (`profil_soeg`, kun dem, der kan findes), og de fundne kan åbnes (`Deling.husk`).
- **En opskrift (A):** Tilbage, «Tilføj tip» og «Tilpas» i én række (under 380 px kun ikonerne). Billede, navn, chips, deling med «Skift», «Min favorit» og «Husstandens favorit» side om side, «Lav retten», «Ingredienser» og portionerne i én række, og det, der mangler derhjemme (husstandens liste), markeres med en kurv og tælles. «Opdater med Claude» er fjernet fra siden (Rasmus 5. dec.). Siden `#/opdater/…` findes stadig og ryddes op senere.
- **Ny opskrift (C, fire trin):** 1 Hvorfra (Et link, En fil eller Min egen), 2 Om retten (med billederne), 3 Ingredienser og 4 Trin (med noter, link til kilden, «Hvem kan se den?» og «Foreslå ikke»). Appens eget importscript læser link, fil og fri tekst (`LinkImport.laesLink`, `laesFil`, `laesTekst`) uden at gemme, og trin 2-4 udfyldes og mærkes «Læst fra linket. Ret, hvis noget er forkert». Billedet fra et link lægges som forside og gemmes som billede fra kilden. «Udfyld felterne én for én» går til de tomme trin. Navnet skal stå der, før man går videre fra trin 2. Mange links: «Importér dem alle på én gang» (`#/import`, uændret).
- **Tilpas (A):** alt på én side i kort: billeder, Om retten, Ingredienser, Trin og Mere. Slet, Fortryd og Gentag står i rækken med Tilbage.
- **Gem-bjælken:** i formularerne er bjælken to brede knapper: Annuller eller Tilbage, og Næste eller Gem. Fortryd og Gentag er flyttet op i siden. «Tilføj tip» er ikke længere i formularen (den står på opskriften).
- **«Hvem kan se den?» (A uden Publicér):** Kun mig, en husstand eller Husstanden og venner. Under det tredje vælges venner (alle eller enkelte) og husstand. «Venner må kopiere den», «Send til en person» og «Giv opskriften videre» som før. «Kun mig» og en husstand fjerner deling med venner. I formularen er det en række med «Skift», som vælger Kun mig eller en husstand.
- **Billedmenu C:** ingen menu. Billederne og «Tag billede» og «Vælg» står som fliser i ét gitter. Et tryk på et billede åbner et vindue: gør til forside, læg på et trin, eller slet.
- **Lav retten (B):** alle trin på én side. De klarede er grå med flueben, det aktuelle står stort i et kort med ur og deltrin, og de næste står under. Øverst en bjælke med et stykke pr. trin og «Trin x af y». Nederst «Trin x er klaret ›» og en rund knap til forrige trin. Det aktuelle trin rulles ind, uden glid ved reduceret bevægelse. «Find tingene frem» og «Velbekomme!» er som før.
- **Afvigelser fra tegningen:** «Fra billede eller fil» er «Fra en fil»: appen kan ikke læse tekst i et foto uden en tekstgenkender (OCR), og det kræver en pakke (spørges om først). Køkken-filteret er bevaret i listen. Stjernen i gitteret står under billedet (ikke på det), så tryk-fladerne ikke overlapper. Antallet står på linjen over valget af visning (fri tekst og en kasse i samme række kunne ikke stå på linjen ved alle bredder). Fortryd og Gentag er bevaret (tegningen har kun to knapper). Tid, portioner og sværhed står under hinanden (tællerne er for brede til én række). Overskriften «Billeder» i Tilpas er skjult, fordi Rasmus har skjult den i Designer. Den mynte farve på «Næste» i Lav retten (gemt på teksten «næste») gælder ikke den nye knap «Trin x er klaret» (`lav-naeste`): vælg den igen i Designer, hvis den skal være der.
- **Fjernet (død kode):** `opskriftKort` og dens CSS (`opskort-*`, `oplist-bogstav`), billedmenuens CSS (`bil-menu`, `bil-rund`, `bil-liste`), `.vaerktoej` og Designers standardpladser for «Tilpas» og «Tilføj tip» (de står nu selv i rækken). `hentBillede` i `linkimport.js` bruger `billedeBlob`.
- **Målt** (skyens Chrome, testkontoen, reduceret bevægelse, skrivninger til databasen opfanget, 340, 390, 744 og 1024 px): Opskrifter (alle tre visninger og personsøgning), Ny opskrift (trin 1-4 via link, fil-valg og egen tekst), Tilpas, Lav retten og arket «Hvem kan se den?» har nul fund, også lyst tema ved 390. Tilbage er kun de kendte: de blå ord i trinene (34 px høje, fandtes før) og opskriften i to ruder ved 1024 (`rude-luk` står 6 px skævt, fandtes før). Import fra et rigtigt link (valdemarsro.dk) blev læst med billede. Forside, Madplan, Profil og Tips er uændrede. Ingen konsolfejl.
- **Ikke prøvet:** Safari/WebKit, iPhone, stor tekst, skærmlæser, at gemme (skrivninger var opfanget) og en fil i trin 1.

## 2.56.2 · Tællerne står lige
- Knapperne i tællerne (− 1 +) stod 3,5 px for lavt. Motoren lagde stadig sin polstring i pillen (`--b-pt`), selv om tælleren er én kasse. Nu har pillen sin egen polstring (0 2 px), og tallet er 28 px højt. Målt i midten på Madplan og på portionerne i en opskrift. Gitterscriptet har nul fund ved 340 og 390 px.
- Rasmus har selv fjernet den ekstra Madplan-knap fra forsiden. «Send besked» kommer i en senere fase, hvor det giver mening.

## 2.56.1 · Tællerne som før og tænd/sluk i midten
- **Tællerne (− 1 +)** er igen den gamle glaspille på 32 px med små runde knapper (Rasmus 15. dec.). Motoren og gitterscriptet ser en tæller som én kasse (`.stepper` i `KONTROL` i `blod.js` og `tjek/gitter.js`), så knapperne ikke lægges om. Tryk-fladen på − og + er 48 × 44 px og går udad, væk fra tallet. 2.56.0 havde gjort dem 48 px og tælleren 72 px høj.
- **Tænd/sluk** stod skævt: motoren gjorde banen 32 px høj, mens knappen var lavet til 28. Banen er nu 56 × 32 px med en knap på 28 px i midten. Fejlen fandtes siden 2.54.0.
- Målt: Madplan, en opskrift, Indstillinger, Venner og Konti har nul fund ved 340, 390 og 1024 px. Værkstedet og Ny opskrift som før.

## 2.56.0 · Sider A: Forside, Madplan, Din profil og en andens profil (udkast 2, fase 7)
- **Afgjort af Rasmus 15. dec.:** søgefeltet «Hvad har du i køleskabet?» på Forside bygges ikke.
- **Ikoner:** de ti nye (`brev`, `byt`, `gitter`, `hylder`, `link`, `liste`, `skaal`, `soeg`, `venner`, `verden`) er i `ikoner.js`. Bjælken og glaspillen var allerede som tegningen og er uændrede.
- **Forside:** «Madplan · denne uge» (fem dage, i dag med glasboblen, retten i dag) og fire fliser i bjælkens farver: Opskrifter (antal), Madplan (dage planlagt), Tips og Indkøb (varer, der mangler; åbner Madplan ved «Det skal du købe»). Tallene kommer fra `Madplan.status`. Favoritterne er flyttet væk fra forsiden (de findes under stjernen i Opskrifter). **Afvigelse:** kortet «Beskeder» står stadig på forsiden, når noget venter på svar (ellers ses det kun under Profil).
- **Madplan:** Fortryd og Gentag i rækken med glaspillen, husstanden som pille, tal for dage, retter og varer, «Generer ny madplan» og «Det har jeg derhjemme» i fuld bredde, valgene i ét kort. Dagene er foldbare kort (`details`, én åben ad gangen, i dag åben). En ret har ikon eller billede, kategori og «Byt». En tom plads åbner listen med retter. «Fjern fra dagen» slår pladsen fra på den dag. Varer kan krydses af («2 af 4 er krydset af»).
- **Nyt i madplanens data** (samme kolonne, ingen skemaændring): `start` (datoen for dag 1, sættes af «Generer») og `koebt` (afkrydsede varer). Ældre planer uden `start` viser «Dag 1 …» uden datoer. Fortryd husker også start og afkrydsning.
- **Rettet:** siden 2.55.1 blev «Det har jeg derhjemme» ikke læst, når Madplan åbnede (linjen var kommet ind i en kommentar).
- **Afvigelse:** «Ryd madplan» er bevaret under dagene (ikke i tegningen). Kontakterne pr. plads er erstattet af «Vælg …» og «Fjern fra dagen».
- **Din profil:** kort med ikon, navn, @brugernavn og mail, «Beskeder» altid (antal, der venter), fire fliser (Husstande, Venner, Mine opskrifter med filteret «Mine», Konti) og en liste med Indstillinger, Privatliv og data, Værkstedet og Om. «Skift konto» er væk (flisen Konti). **Brugernavn** kan nu vælges i «Tilpas navn og ikon» (valgfrit, tjekkes med `brugernavn_tjek`, når feltet forlades).
- **En andens profil** (`#/profil/person/<id>`, `Deling.personSide`): Venskab (Send anmodning, Ja tak, Venter på svar eller I er venner) og Husstand (Invitér til min husstand via linket, eller I bor sammen) side om side (under hinanden under 380 px), og opskrifter delt med dig. Navnene i Venner og søgningen linker hertil. En fremmed kan kun åbnes lige efter en søgning. **Afvigelser:** «Send besked» er ikke bygget (der findes ingen beskeder mellem personer), «Publiceret» kommer med Publicér (fase 13), og teksten «Siger Mette ja, bliver I også venner» er erstattet af «Du får et link, som du sender til Mette» (databasen gør dem ikke til venner).
- **Layoutmotoren (`blod.js`):** en række, der ikke ombrydes, er nu én linje. Før fik hvert barn sin egen, så tællere (− 1 +) stod i trappe overalt. Motoren måler uden hover- og trykskalering (`b-maaler`): en knap, man holdt musen over, voksede ved hver kørsel. Tællere er 64 px uden fast højde, og `.skift` er mindst 48 px.
- **Fjernet (død CSS):** madplanens gamle pladser og kontakter (`mp-plads`, `mp-bil`, `mp-grid`, `mp-dagfelt`, `kontakt-knap`) og `pr-ikon`. `tilpas.js` nævner stadig `.mp-dagfelt` og `.mp-ret` (døde vælgere, ryddes i oprydningen).
- **Målt** (skyens Chrome, testkontoen, reduceret bevægelse, 16 sider ved 340, 390, 744 og 1024 px, skrivninger til databasen opfanget): de fire nye sider har nul fund ved alle bredder, også lyst tema, en opdigtet plan på 5 dage og Mettes tre tilstande. Alle 15 gamle sider samlet (340, 390, 1024): linje 81 → 20, trin 286 → 230, tryk 125 → 113, nøgle 37 → 0, overlap 5 → 6 (de to kendte i billedfeltet i Ny opskrift ses nu også ved 1024). Ingen konsolfejl.
- **Ikke prøvet:** Safari/WebKit, iPhone, stor tekst, skærmlæser.

## 2.55.1 · Fase 6: «Foreslå ikke» pr. husstand
- **Afgjort af Rasmus 14. dec.:** «Foreslå ikke retten i madplanen» gælder nu pr. husstand, ikke pr. opskrift. Ny tabel `skjul_forslag` (husstand, opskrift), migration `profiler_15_skjul_forslag` (`supabase/profiler/15-skjul-forslag.sql`). Alle i husstanden kan se og ændre den for en ret, de kan se. Den slettes med retten eller husstanden. Ingen personens id, så `slet_data` er uændret. `min_eksport()` viser husstandens skjulte retter under `foreslaa_ikke`.
- **Flyttet:** den ene ret, der var skjult (`opskrifter.skjul_forslag`), er skjult i sin husstand. Kolonnen bruges ikke mere og er ikke slettet (sletning er destruktiv og venter på et ja).
- **Appen:** Madplan læser `skjul_forslag` for husstanden. I formularen gælder fluebenet rettens husstand, ellers den husstand, man arbejder i (`Profil.arbejdsHus`). Med flere husstande står husstandens navn i hjælpeteksten. Uden husstand vises feltet ikke. Ændringen gemmes efter selve opskriften.
- **Testmatrix** (`15-testmatrix.sql`): 14 ok, 0 fejl. `get_advisors`: intet nyt.
- **Ikke prøvet i browser:** formularen og Madplan kræver login.

## 2.55.0 · Fase 6: brugernavn og personsøgning
- **Brugernavn** (`profiler.brugernavn`, migration `profiler_14_brugernavn`, `supabase/profiler/14-brugernavn.sql`): valgfrit og unikt, 3-20 tegn, a-z, tal, punktum og bundstreg, starter med et bogstav. Gemmes med små bogstaver og uden @, så «@Mette.K» bliver `mette.k`. Vagten `adgang.profil_vagt` giver én kort dansk fejl pr. regel. `brugernavn_tjek(navn)` svarer på det samme til feltet (når feltet forlades). Ti navne er reserveret (bl.a. kogebog, grydelil, rasmus, support). Ingen kan sætte en andens brugernavn (RLS).
- **Afgjort af Rasmus 14. dec. (afviger fra planen):** børn kan også få et brugernavn, og et barn kan stadig findes ved søgning, når en voksen giver lov (som i dag). Planens «kun for voksne» og briefens «børn kan ikke findes» gælder derfor ikke.
- **Personsøgning** (`profil_soeg`): finder navn eller brugernavn, svarer også med brugernavnet. Med @ forrest søges kun i starten af brugernavne. Et præcist brugernavn står først. Stadig kun dem, der selv har slået «Kan findes ved søgning» til (og børn med lov). Venner › Find viser `@brugernavn` under navnet.
- **Sletning:** `adgang.slet_data` frigiver brugernavnet med det samme. `min_eksport()` er uændret: brugernavnet kommer med under `profil`.
- **Privatlivsteksten og samtykketeksten** nævner brugernavnet. `SAMTYKKE_VERSION` er nu 2026-12-14. `Om.VERSION` er ikke skiftet: et valgfrit felt mere er ikke en væsentlig ændring, så voksne skal ikke acceptere igen (vurdering, ikke juridisk rådgivning).
- **Testmatrix** (`14-testmatrix.sql`) kørt efter migrationen: 47 ok, 0 fejl. `get_advisors` (security): kun det kendte mønster (`brugernavn_tjek` kan kaldes af loggede ind, ikke af anon).
- **Ikke i denne version:** feltet til at vælge brugernavn kommer på Din profil (fase 7) og Opret konto (fase 11). «Foreslå ikke» kom i 2.55.1.

## 2.54.0 · Gitter og designer, fase 5: omregning og blød regel for alle
- **Blød regel for alle** (valg 13): layoutmotoren kører altid. `?blod=0`/`?blod=1` og kontakten «Blød regel (prøve)» i Værkstedet › Designer er fjernet (afgjort af Rasmus: kun én vej). En gammel indstilling på enheden ignoreres.
- **Gemte pladser regnet om én gang** (valg 12, godkendt af Rasmus), med `supabase/rettelser/omregning-2026-12-14.sql`, alt eller intet: 32 gamle pixelplaceringer i `tilpasning.pos` (ingen låste) slettet, 23 rækker i `objekter` markeret `omregnet = 'begge'`, og to egne mellemrum gemt som rækker (1, 2) er nu 32 og 64 px. 24 af placeringerne var allerede regnet om, 7 hørte til nøgler, koden ikke bruger mere (`mp-dagfelt-en`…`seks`, `kort:Dag 2`), og én (`madplan`, bred) sendte feltet uden for skærmen. Ingen skriftstørrelser skulle regnes om.
- **Sikkerhedskopi:** `adgang.kopi_tilpasning_20261214` (80 rækker) og `adgang.kopi_objekter_20261214` (78), kun for postgres, plus JSON i `supabase/sikkerhedskopi`. Læg tilbage: `supabase/sikkerhedskopi/laeg-tilbage-2026-12-14.sql`. Kontrolsum (md5 af rækkerne) før: tilpasning `ba5cb94c…`, objekter `342091e3…`, kopien ens. Efter: `5cdca3a0…` og `6e84c7b5…`. Ændret: 32 og 24 rækker, intet andet. `get_advisors`: kun to INFO-fund (RLS uden politik på kopierne, med vilje).
- **Fjernet i `tilpas.js`:** omregning ved visning (`omregn`, `omregnSnart`, `ordenNu`, `omregnet`), og at en gammel pixelplacering gælder, til den er regnet om. Appens egne standardplaceringer (`STANDARD`) gælder som før. `luftPx` læser kun px. Kolonnen `objekter.omregnet` bruges ikke længere (ikke slettet).
- **`CLAUDE.md`** skrevet om til de nye regler (8 px-gitter, mellemrum, tokens, nøgler, Designer, gitterscriptet før push). De gamle regler om net à 16/32 px, `felt-*`-højder, polstring 19/15/11 og håndsatte forskydninger er væk.
- **Målt** (skyens Chrome, testkontoen, reduceret bevægelse, 15 sider ved 340, 390 og 1024 px): samme tal som 2.53.1 med `?blod=1` på alle sider (linje 86, trin 288, overlap 7, skærm 1, tryk 130, trykoverlap 31, nøgle 0), og skærmbillederne er ens bortset fra versionen under Om og den fjernede kontakt. Ingen konsolfejl. Resten er kendt fra fase 2-4 (Værkstedet, Opskrifter ved 1024, Madplans knapper, tryk-mål).
- **Ikke gjort endnu:** grene for den gamle vej (`BLOD() ? … : …` i `tilpas.js`) og de gamle regler i `style.css`, som `.blod` overskriver, er døde og fjernes i en separat oprydning. Ikke prøvet: Safari/WebKit, iPhone, mørkt tema og stor tekst i denne fase.

## 2.53.1 · Fase 4: rettelser efter prøven på iPhone
- **Radier inde i kort (motoren, `radier` i `blod.js`):** et hjørne, der står i et hjørne af sin ramme (nærmere end rammens dobbelte radius), får `max(8, R/2, R − afstand)`. Andre hjørner beholder deres egen. Knapper får samme radius på alle hjørner. Piller og cirkler, der ikke er knapper (kontakter, chips, runde knapper), beholder formen. Fx billede og «Lav retten» i opskriftskortet 12, «Begge» i søgefeltet 12, rettene i madplanens dagkort 12 (yderste hjørner). Afvigelse fra planen: bunden er halvdelen af rammens radius (video 2's flade del), ikke 8, så knapper ikke bliver kantede. De faste CSS-formler for kort og ark er fjernet.
- **Kapslen er en ramme, der står stille** (`kapsel` i `app.js`): chipsene ligger i `.kapsel-rul`, som ruller og tones ud. Rammen er en pille (64 px) og omfavner pilene: pilen (48) står 8 px inde. Chippen er selv tryk-fladen (48 px), pillen man ser er 40. Motoren lægger en vandret rulle-række som én kasse (børnene får nøgler og hele trin i bredden), ellers voksede kapslen ved hvert eftersyn.
- **Pilene blader:** frem gør den første chip, man ikke ser helt, til den første, man ser. Tilbage omvendt.
- **Glasboblen glider igen**, når man skifter kategori. Motoren kaldte `Glid.alle` med `straks`.
- **«Favoritter» er en rund stjerne** (`.favstjerne`, `aria-label="Kun favoritter"`), lige så høj som rækkerne.
- **Ikke prøvet:** Safari. På iPhone stod «Afrikansk» under de andre chips i køkkenrækken. Det er ikke genskabt i Chrome. Se efter, om det er væk med den nye kapsel.

## 2.53.0 · Gitter og designer, fase 4: komponentregler og kendte fejl
- **Knapper (valg 6, kun `?blod=1`):** sidepadding `(højde − 1cap) / 2`, ikoner `1lh` høje med negativ margen, så ikonets luft til kanten er den lodrette luft. Afstand ikon–tekst `max(py, px − (1lh − 1cap)/2)`. Tekst i knapper ombrydes ikke (`nowrap`); rudeknapperne ved 1024 px ombryder i stedet som række. Formlerne er læst fra video og prøvet i Chrome, ikke i Safari.
- **Radius (valg 8):** alle 120 `border-radius` i `style.css` peger nu på sættet (0, 8, 12, 16, 24, 32, pille), for alle (forskelle på 2-6 px). `--kort-r` 24, `--felt-r` 12. Med blød regel: indre radius `max(8, ydre − afstand − kant)`: opskriftskortets billede 8, billedmenuen 32 med knapper 24, kort og palettens knapper i arket 16, bundbjælken en pille med pille-knapper. Pille-knapper i arkets top beholder pillen (video 2's undtagelse).
- **Raekke (valg 9, `raekke.js`, kun `?blod=1`):** alt i siden og arket, der kun scrolles vandret, får pile (48 px, `aria-label`) i den retning, der er mere, udtoning og skjult scrollbar. Den valgte rulles ind i midten ved klik, og ved visning kun hvis den ikke ses. Rækken står på hele trin efter rulning. Pilene er søskende efter rækken og udelukkes af motoren, Designer og gitterscriptet. Filterrækken og kapslen er nu lige så høje som chipsene. En rude, der også scrolles lodret, er ikke en række. Afvigelse fra planen: rulning med `scrollTo` på rækken i stedet for `scrollIntoView`, så siden ikke hopper lodret.
- **Menuer fra knappen (valg 10, `menuFra` i `app.js`, kun `?blod=1`):** billedmenuen og Designers «Tilføj» vokser ud af deres knap (200 ms). Med reduceret bevægelse står de bare der. Søgefeltets valg findes ikke endnu (fase 7-8).
- **Kendte fejl:** «Fjern linjen» står nu inde i feltets ramme ved siden af teksten, ikke oven på skrivefeltet (for alle). Dobbelt «græskarkerner»: forberedelsen vises uden en vare, der allerede står i navnet («eller græskarkerner»), og nye linjer gemmes sådan (`Katalog.fVist`). Ingen data ændret. Grydelil ruller et emne, han ellers ville dække, op over sig. Chips i en kapsel: tryk-fladen går kun op og ned (15 overlap → 0 på Opskrifter). 4 px overlap: rettet af motoren i fase 2, målt 0.
- **Glasmarkeringen** følger det valgte, når motoren har flyttet det (stod 5 px skævt).
- **Målt** (`?blod=1`, Chrome, 340/390/1024): ingen nye fund på Forside, Opskrifter, En opskrift, Ny opskrift, Madplan, Profil og Tips. Kontrast på pilene ca. 9:1 lyst og 6:1 mørkt. Ikke prøvet: Safari/WebKit, iPhone, tastatur og skærmlæser.

## 2.52.1 · Fase 3: rettelser efter prøven på iPhone
- **Dagene kan flyttes:** et tryk på noget inde i en dag (overskriften, en ret) viser «Hele listens plads», og et træk derinde trækker alle dagene. Det samme gælder opskriftskortene. Fejlen bag: en nøgle, der starter med «#» (fx `#mp-plan>div.kort`), blev læst som et id, så en plads ved den slet ikke blev sat. Nu er kun et rent id (`#mp-plan`) et id. En enkelt dag regnes ikke længere som en liste for sine egne retter.
- **Mellemrum er lettere at ramme:** tryk-fladen er mindst 24 px høj (8 px ud over hver side) i Designer, og vinduet for hvert felt har «Luft over feltet» med de seks størrelser. Et mellemrum bruges ikke længere som anker, når et felt slippes (det lægger sig før feltet og dets mellemrum).
- **Tekst på linjen i Safari:** motoren laver eftersyn, til intet ændres (højst seks), i stedet for to. Safari lægger kasser om i flere trin, så overskriften og teksten under «Det skal du købe» stod 16 px skævt. En `legend` (fx «Hvor kommer opskriften fra?») flyttes med polstring, fordi Safari ser bort fra dens margen. Målt i WebKit (WebKitGTK i skyen, 393 px): Madplan 2 → 0 linjefund, Ny opskrift 27 → 0 linje og 47 → 0 trin. Chrome: Ny opskrift 19 → 0.
- **Motoren står stille, mens et felt trækkes** i Designer, og lægger siden igen, når det slippes. Før kunne den lægge siden om midt i trækket, så stregerne ikke passede.
- **Rest:** deltrin i en opskrifts fremgangsmåde står 2 px skævt (7 linjer i én opskrift, i begge browsere). Prøvet i WebKitGTK, ikke på en rigtig iPhone.

## 2.52.0 · Gitter og designer, fase 3: Designer
- **Kun med blød regel** (`?blod=1` eller kontakten i Værkstedet › Designer). Uden den virker Designer som før, bortset fra tastaturet (se nedenfor).
- **Alt kan vælges** (valg 11, succeskriterie 3): data (opskriftens titel og tekst, opskriftskort, navne), skrivefelter, mærker og lister inde i en tekst og felter i popupvinduer har nu en nøgle. Gitterscriptets `noegle` kræver, at elementet selv har en nøgle (før var en beholder nok), og data er ikke længere undtaget: 0 på 8 sider ved 390 og 1024 px, og alle elementer med en nøgle kan vælges i Designer.
- **Data og skrivefelter:** plads, størrelse, farver og tekstens placering kan ændres. Indholdet kan ikke: intet tekstfelt, ingen «Skjul» og intet symbol. Vinduet siger hvorfor.
- **Alt kan flyttes:** opskriftens tekster og knapperne under skrivefelter (før `FAST`), felter i popupvinduer (op og ned i vinduet, ikke låses) og låste felter. Låste felter står på trin (8 px) og holdes inden for skærmen, safe areas og over bundbjælken.
- **Lister:** et element i en liste (`data-tpinst`, samme `data-tpid` side om side, fx opskriftskortene, eller motorens liste af data, `data-bnl`) flyttes med hele listen: «Hele listens plads» flytter beholderen, og et træk i et element trækker listen. En del af en skabelon (fx Hovedret i hver dag på Madplan) flyttes ens i alle dage med knapperne.
- **Mellemrum** (valg 5): motorens mellemrum kan ses (skraveret) og vælges i Designer: 8, 16, 24, 32, 48 eller 64 px, «Fjern mellemrummet» og «Appens egen». Nøglen er `mr:` + nøglen på elementet efter det, og størrelsen gemmes i `objekter.indhold`. Et mellemrum følger sit element, når det flyttes. «Tilføj › Afstand» hedder «Mellemrum» og har de samme seks størrelser (gamle afstande på 1 og 2 rækker vises som før).
- **«Vis afvigelser»** (under «Tilføj»): motoren lægger siden forfra, og gitterscriptet viser det, der er tilbage, med en tyk rød ramme og en liste i almindelige ord. Motoren retter stadig selv efter hver ændring i Designer.
- **Tastatur:** i Designer kan alle elementer nås med Tab og åbnes med Enter eller mellemrumstasten. Fokus kommer tilbage, når vinduet lukkes.
- **Fjernet:** `NEDE` («Gem» nederst i formularer). Den passede ikke på noget, siden Gem flyttede til bjælken (4b).
- **Valg:** en liste er «alle elementerne i samme beholder». Står de i hver sin beholder, er elementet en del af en skabelon (Madplans retter). Mellemrummets nøgle følger elementet efter det, så det overlever, at noget andet flyttes. Lås er ikke muligt i popupvinduer og for lister (giver ingen mening på et vindue, der lukker, eller en hel liste).
- **Målt** (skyens Chrome, testkontoen, en madplan lagt ind i browseren, skrivning til databasen opfanget, så intet er gemt i `objekter`): flyt, lås, mellemrum, fortryd og gentag på Madplan, Profil, En opskrift og Ny opskrift. DOM-rækkefølgen følger det, man ser, efter flytning. En flytning står det samme sted efter genindlæsning. Ingen konsolfejl. Gitterscriptets tal er de samme som i 2.51.0 (ingen nye afvigelser).
- **Ikke opfyldt endnu:** WebKit/Safari, iPhone og skærmlæser er ikke prøvet. Bundbjælkens knapper kan ikke flyttes (Designer erstatter bjælken med sine egne). Nøgler, der bygger på placering (`:1`), skifter, når to ens elementer bytter plads, mens siden er åben (de passer igen efter genindlæsning). Motorens kørsel er stadig op til ca. 120 ms på Opskrifter i skyen (som i 2.51.0).

## 2.51.0 · Gitter og designer, fase 2: layoutmotoren bag et valg
- **Kun for den, der slår den til:** `?blod=1` i adressen (fra med `?blod=0`) eller kontakten «Blød regel (prøve)» i Værkstedet › Designer. Gemmes på enheden. Uden valget ser appen ud som før.
- **Layoutmotoren** (`blod.js`, valg 3) lægger alt i siden og i arket på 8 px-gitteret, når siden er tegnet, ved nye elementer, ny bredde, når skrifterne er klar, og efter Designer: kasser (kort, felter, knapper, rækker) får top, højde og venstre kant i hele trin, fri tekst får 0–31 px luft over sig, så grundlinjen står på linjen, og tekst i en række (fx ved en kontakt) lægges på linjen. Grundlinjen måles pr. skrift, størrelse og linjehøjde (rod A). Pyntede beholdere får kant + polstring i hele trin, og afstande i rækker bliver hele trin. Motoren måler samlet og skriver samlet og laver et eftersyn uden at rydde, så det, modellen ikke forudså, rettes.
- **Ingen afstand som standard** (valg 5): margener bliver til `.mellemrum`-elementer (8, 16, 24, 32, 48 eller 64 px), som Designer kan se. I gitre bliver margen og afstand, hvor de er.
- **Opt-out og automatiske nøgler** (valg 2): alt, motoren lægger, får en nøgle (`data-bn`) ud fra sidens sti og placering, eller `data-tpid`. Indmaden i knapper, links og tekst er dele. `data-del` markerer andre dele. Data får ingen nøgle (fase 3). Med valget slået til kan Designer vælge alle elementer med en nøgle, også dem, `egnet()` før sorterede fra (tal, «» og tekst med et under-element). Et element, der ikke er tilpasset, røres ikke af Designer.
- **Mål:** knapper 56 px med radius 28, chips 40 px med 48 px tryk-flade og 8 px imellem, tryk-mål 48 px (runde knapper, små knapper, tællere, skydere). De håndsatte forskydninger (`top` på overskrifter, chips, felter, alt med `position: relative` og `top`) og polstringen 19/15/11 fjernes, når valget er slået til.
- **Gitterscriptet** `tjek/gitter.js` (valg 4) ligger nu i repoet. Køres i skyens browser: indsæt filen og kald `Gitter.tjek()`.
- **Målt** (skyens Chrome, testkontoen, reduceret bevægelse, 27 sider): ved 390 px har 14 sider nul afvigelser. I alt 76 linje, 67 trin, 7 overlap, 0 skærm, 46 tryk, 70 trykoverlap, 0 nøgle (diagnosen havde 480, 488, 79, 0, 363, 130 og 1.258 med sit eget script). Rest: opskriftskortenes titel-link (32 px høj), Ny opskrift/Tilpas (billedfeltet og «Fjern linjen»), Madplan (knapperne i kortet), Værkstedet og kapslen med filtre ved 744 px og bredere. Et testelement med en ukendt klasse lander på gitteret og kan vælges i Designer, uden at `tilpas.js` eller CSS er ændret (succeskriterie 2).
- **Ikke opfyldt endnu:** motorens egen kørsel tager op til ca. 75 ms på de længste sider (Opskrifter, Ingredienser) i skyens browser (2 CPU'er; appen har selv opgaver på 50–110 ms uden motoren). WebKit kunne ikke hentes i skyen. Mørkt tema og stor tekst er ikke målt i denne fase.
- **Testkontoen** fik en ny adgangskode (kun i skyen, ikke i repoet).

## 2.50.0 · Gitter og designer, fase 1: tokens
- **Intet skifter udseende.** Målene står nu som variabler øverst i `style.css`, i to lag som farverne: rå skalaer (`--trin` 8 px, afstandsskala `--afs-1` til `--afs-8` = 8, 16, 24, 32, 48 og 64 px, radiussættet `--r-0` til `--r-32` og `--r-pille`, tryk-mål `--tryk-min` 44 px og `--tryk-touch` 48 px) og roller, der peger på dem (`--knap-h`, `--knap-px`, `--knap-r`, `--knap-stor-r`, `--knap-lille-h`, `--chip-h`, `--chip-px`, `--chip-r`, `--kort-r`, `--felt-r`, `--ark-r`, `--nav-r`).
- `--kol` (16 px) og `--raekke` (32 px) er nu `--afs-2` og `--afs-4`, og `--m` og `--pt` regnes af skalaen. Knapper, runde knapper, chips (og chippens tryk-flade), kort, skrivefelter, bundark, navigationsbjælken og de rene tryk-mål på 44 px bruger rollerne.
- **JS:** `app.js` læser `--trin`, `--kol`, `--raekke` og `--tryk-touch` (`TRIN_PX`, `KOL`, `RAEKKE`, `TRYK_TOUCH`). Tallene 16, 32, 48, 64 og 96 om nettet er væk fra `app.js` (rulning af den valgte opskrift, `Tryk.MIN`) og `tilpas.js` (bredder på tredjedel og halv, gitterprikkerne, beholderens indsætning). Tallet 8 står kun som reserve, hvis `style.css` ikke er hentet endnu. Andre 16 og 32 i JS er ikke net (Grydelils flyvning, SVG, zip, bytes).
- **Bevidst ikke gjort endnu:** roller, hvis dagens værdi ikke er i sættet, har dagens tal og en note (`--kort-r` 22 og `--felt-r` 10: fase 4). Knapper 56 og chips 40 kommer i fase 2, radiusformlen i fase 4. De øvrige radier og margener i `style.css` er ikke omskrevet. De får tokens, når en fase rører dem.
- **Valg:** de rå mål er tal i px og ikke `calc()`, fordi `parseFloat` i JS ellers ville give `NaN` og falde tilbage på reserven uden fejl.
- Målt: 171 elementer og deres `::before`/`::after` har samme beregnede stil og samme boks før og efter (390, 340 med 150 % tekst og 1024, lyst og mørkt). Skærmbillederne af Log ind, Om og Privatliv er ens ved 390 og 1024 px, uden konsolfejl.

## 2.49.1 · Profiler, fase 13: oprydning
- Favoritter og «Hvordan smagte det?» bruger ikke længere den gamle kolonne `bruger_id` (en id pr. enhed fra før login). En personlig favorit gemmes kun med `profil_id`.
- Fjernet kode til appen uden login, som ikke kan nås, efter databasen blev låst: `ENHED`, `FAELLES`, stjerner pr. enhed og favoritter uden ejer.
- **Database** (`supabase/profiler/13-oprydning.sql`, migration `profiler_13_oprydning`, Rasmus sagde ja 1. dec.): de tre gamle rækker i `madplan` (`vaerksted-kode`, `kopi-objekter-4d2`, `standardfarver`), `bruger_id` på `favoritter` og `stjerner`, `opskrifter.billede_url` (tom), tabellen `metoder` (tom, aldrig brugt) og engangsfunktionerne `adgang.overgang` og `adgang.laas` er slettet. `adgang.slet_data` uden `bruger_id`. Testmatrix `13-testmatrix.sql`: 24 ok. `12-testmatrix.sql` rettet (27 ok), `3-testmatrix.sql` kører ikke længere `laas()`.
- Brugertesten med 3-5 nye brugere er beskrevet i projektet (`opdatering-profiler-husstande-13-brugertest.md`).

## 2.49.0 · Profiler, fase 12: Rasmus' adgang
- **Børnekontiene er åbnet** (flaget `boern` i `adgang.flag`, 1. dec.).
- **Værkstedet › Åbn en privat opskrift (`#/vaerksted/adgang`):** link eller id, formål (fejlretning eller hjælp, som ejeren har bedt om, intet valgt på forhånd) og en begrundelse. Opskriften vises kun til læsning og uden billeder.
- **Profil › Privatliv og data:** «Når Rasmus åbner dine opskrifter» viser hver gang med tidspunkt, opskrift, formål og begrundelse.
- **Privatlivsteksten:** loggen står under «Det gemmes», grundlaget (art. 6, stk. 1, litra f) under «Grundlag», og at Rasmus heller ikke åbner private opskrifter for at behandle en anmeldelse. `Om.VERSION` er uændret (præcisering af det, der stod).
- **Database** (`supabase/profiler/12-rasmus-adgang.sql`, migration `profiler_12_rasmus_adgang`): `rasmus_aabn(opskrift, formaal, begrundelse)` skriver loggen før den giver opskriften (uden `billede_url`). Kun rollen «udvikler», kun de to formål, begrundelse 5-500 tegn, ikke egne opskrifter. Ingen kan skrive, rette eller slette i `rasmus_adgang` direkte. Testmatrix `12-testmatrix.sql`: 28 ok.

## 2.48.0 · Profiler, fase 11: børn
- **Tilmelding under 15:** svarer man «Ja» til «Er du under 15 år?», laves en låst konto. Navnetrinnet viser teksten til børn og beder om fornavnet. Er børnekontiene ikke åbnet (flaget `boern`), slettes kontoen igen som før, og «Børnekonti kommer snart» vises.
- **Barnets statusside (`#/konto`):** «Nu skal en forælder sige ja» med «Lav et link til din forælder» (link og QR, én gang i 14 dage) og datoen for sletning, «Din konto er på pause» med datoen, og «Du er 15 nu» med vilkår, privatlivstekst og «Jeg accepterer». Kun Om og kontiene kan ses ved siden af.
- **Samtykkelinket (`#/samtykke/<token>`):** før login står barnets navn. Den voksne ser teksten «Det siger du ja til», sætter hak ved forældremyndighed, vælger fødselsmåned og -år (kun 15-årsdatoen gemmes) og kan lægge barnet i en af sine husstande med det samme.
- **Profil › Børn:** de fire tilladelser (alle fra), nye husstande med «Ja tak» og «Nej tak», barnets opskrifter (også private), forældre og «Gør til forælder», «Træk dit ja tilbage», «Giv lov igen» og «Slet [navn]s konto». Voksne i barnets husstande, der ikke er forældre, ser kun tilladelserne.
- **Om › Til børn og unge:** teksten fra lovgivning §12.3. Privatlivsteksten nævner sletning efter 30 dage uden ja og mailen før sletning efter pause (kun børn berørt, `Om.VERSION` uændret).
- **Database** (`supabase/profiler/11-boern.sql`, migration `profiler_11_boern`): `barn_godkend` med husstand, `barn_husstand_afvis`, `mine_boern`, `femten_accepter`, `adgang.boern_daglig` (15-årsdagen, pause over 30 dage, låst over 30 dage) i det daglige job, `konti.pause_advaret`, mails 7 dage før i `rydning`. Samtykkelinket kan kun laves af et låst barn (i en pause giver en forælder lov igen). Testmatrix `11-testmatrix.sql`: 73 ok.

## 2.47.3 · Fase 10: rettelser efter gennemgangen af navigation og brugbarhed
- **Beskeder på forsiden:** et kort, når en venneanmodning eller et tilbud venter på dit svar (sidekort S6). Intet tal på fanen.
- **«Hvem kan se den?»:** «Send til en person» og «Giv opskriften videre» gemmer først dine valg, så intet går tabt. Linjen om delingen og knappen «Skift» står på én række.
- **Delte importerede opskrifter:** «Lav retten trin for trin» og «Min favorit» virker nu (trin for trin henter fra `delt_med_mig()`).
- **Filtrene:** alle fire kan ses fra 360 px. Smallere skærme ruller med udtoning.
- **Landingssider før login** viser afsenderens navn og hvad linket er (`link_kort`, kun for et gyldigt link).
- **Venner:** uden venner står venne-link og søgning øverst. Teksten under «Kan findes ved søgning» følger kontakten.
- **Tips:** «Foreslå til alle» står på sin egen række under Tilpas og Slet.

## 2.47.2 · Fase 10: trinene deles
- **Rasmus' valg (mulighed 2):** en importeret opskrift deles uden for husstanden med navn, ingredienser, portioner, trin, noter og kildelink. Kun billedet fra kilden (`fra_kilde`) vises stadig kun i husstanden. Lovgivning §4: ingrediensliste og fremgangsmåde er som udgangspunkt ikke beskyttet, fotos er (vurdering, ikke juridisk rådgivning).
- `delt_med_mig()` giver også `fremgangsmaade` og `portioner`, og en kopi får trin og portioner med. Privatlivstekst og vilkår er rettet (ikke væsentligt for brugeren, `Om.VERSION` uændret).

## 2.47.1 · Fase 10: hvorfor trinene mangler
- En importeret opskrift, delt uden for husstanden, siger nu hvorfor: trinene og billedet har den, der lavede opskriften, selv skrevet og taget, så de må kun ses i husstanden. Ingredienserne må gerne deles. Samme forklaring i arket «Hvem kan se den?». Mangler kildelinket, står der, hvem man kan spørge.

## 2.47.0 · Profiler, fase 10: venner og deling uden for husstanden
- **Venner** (Profil › Venner, `#/profil/venner`): venneanmodninger med «Ja tak» og «Nej tak», dine venner med «Fjern», anmodninger, der venter, «Dit venne-link» med QR-kode og «Del», «Kan findes ved søgning» (slået fra for alle) og søgning efter navn (kun navn og ikon). Fjerner man en ven, kan I ikke se de opskrifter, I har delt med hinanden.
- **Links:** `#/ven/<token>` og `#/del/<token>` viser, hvem linket er fra, og hvad det er, før man siger ja. Uden login huskes linket til efter log ind. Har den anden allerede spurgt, bliver I venner med det samme.
- **«Hvem kan se den?»** (kun ejeren, knap under titlen): husstand eller privat, alle venner eller udvalgte, personer med et engangslink, «Send til en person» (link og QR, virker én gang i 14 dage), «Må kopieres» og «Giv opskriften videre». Linjen under titlen siger, hvem opskriften er delt med.
- **Delt med dig:** en opskrift uden for husstanden kan ikke tilpasses og har «Kopiér til mine» (hvis tilladt) og «Anmeld». En importeret opskrift viser kun navn, ingredienser, ejerens noter, egne billeder og et link til kilden med teksten «Trinene og billederne fra kilden deles ikke uden for husstanden».
- **Filtrene** «Alle», «Mine», «Husstanden» og «Delt med mig» afløser «Mine egne». Med flere husstande står husstandens navn på knappen. «Standardfilter i opskrifter» under Indstillinger (standard: Alle). Kortet viser «Privat» med en lås og «Delt af …».
- **Noter og kilde:** felterne «Dine noter» og «Link til kilden» i formularen. Import fra et link gemmer linket, og billedet fra kilden markeres `fra_kilde`. Opskriften viser noterne og kilden, og en importeret uden kilde siger «Kilden er ikke gemt».
- **Tips:** «Foreslå til alle» (ark med betingelserne), «Træk forslaget tilbage», og for Rasmus «Læg i appens tips». Værkstedet › Foreslåede tips: Godkend, Godkend med rettelse og Afvis med begrundelse. Ejeren får svaret under Beskeder.
- **Invitér** til en husstand viser nu også en QR-kode (samme ark som venne-linket).
- Database (`supabase/profiler/10-deling.sql`, 2 migrationer): `tip_svar`, `mine_venner`, `ven_fjern`, `opskrift_del`, `opskrift_modtagere_vis`, `tip_godkend` (med rettelse) og `tip_afvis` (med begrundelse), `link_brug` (venne-link), `opskrift_kopier` (en kopi af en importeret får kun det, man må se), `delt_med_mig` (med `maa_kopieres`). Eksport, «Slet konto» og det daglige job kender `tip_svar`. Testmatrix `10-testmatrix.sql`: 96 ok. REST og lageret `10-rest-test.py`: 41 ok.
- Beslutninger: ved godkendelse fjernes tippets link til en opskrift (den kan være privat). En kopi tager ikke billeder med. Opskrifter uden for husstanden har ikke «Hvordan smagte det?» og «Opdater med Claude».

## 2.46.1 · Fase 9: rapportens skabelon, formularer og skærmlæser
- **Rapporten** hentes som en zip-fil med CSV-filer delt som Kommissionens skabelon (forordning 2024/2835, bilag I): del 1, 3, 4, 5, 6, 7, 8 og 11 med kolonner og indikatorer skrevet af efter EUR-Lex. Anmeldelser står pr. kategori (kategori 1-17), og klager pr. type. Den officielle CSV-fil kan ikke hentes fra skyen, så del 8 og 11 er ikke sammenlignet ord for ord.
- **Arket «Anmeld» og «Klag»:** «Alle felter skal udfyldes» øverst. Ved en fejl får feltet (eller gruppen af valg) `aria-invalid` og peger på fejlboksen, som i `konti.js`.
- **Alle ark** får overskriften som navn for skærmlæsere (`aria-labelledby`).
- **Nye vilkår:** arket linker til «Slet konto» og vises ikke under Privatliv og data.
- Database: pg_net flyttet fra public til extensions. `gennemsigtighed()` har anmeldelser pr. kategori (`rader`) og klager pr. type (`pr_type`).
- Testet i skyens Chrome med axe-core (WCAG 2.2 A og AA): 0 fejl på Om, Vilkår, Gennemsigtighed, vilkårsarket, Anmeld, Beskeder, køen og Afgør. Tilgængelighedstræet er gennemgået. Ingen rigtig skærmlæser (VoiceOver, NVDA) er brugt.

## 2.46.0 · Profiler, fase 9: anmeldelser og gennemsigtighed
- **Anmeld** (DSA art. 16): knappen står nederst på en opskrift, man ikke ejer, og når et af appens tips står i trinene. Arket spørger, hvad der anmeldes, hvad problemet er (7 grunde), en forklaring og «Jeg mener i god tro …» (intet valgt på forhånd). Navn og mail sendes med og står i arket. Kvittering med tidspunkt.
- **Beskeder** viser afgørelser om ens indhold (hvad, fakta, regel, begrundelse, at Rasmus afgjorde det selv), ens egne anmeldelser med svar, advarsler og pauser. «Klag over afgørelsen» i 6 måneder (art. 20) med link til udenretslige organer og Digitaliseringsstyrelsen (art. 21).
- **Værkstedet › Anmeldelser** (`#/vaerksted/anmeldelser`, kun Rasmus): pålidelige indberettere først (art. 22), «Fare for liv eller sikkerhed» med politiets numre (art. 18), «Afgør» (intet, fjern, stop deling), klager, advarsel og pause på 30 eller 90 dage (art. 23), tvister, kontakten «Alle voksne kan oprette en konto» og «Hent begrundelser (JSON)».
- **En fjernet opskrift** ses kun af ejeren (og forældre) med en rød besked øverst. Et fjernet af appens tips ses kun af Rasmus.
- **Om Kogebogen** (`#/om`, også uden login): Vilkår, Privatlivstekst, Gennemsigtighed (tal pr. år, aktive brugere, CSV efter skabelonen i forordning 2024/2835), Kontakt (dansk og engelsk) og Kilder (flyttet fra Indstillinger). Link fra Profil og fra den korte privatlivstekst ved login.
- **Vilkår accepteres** ved «Opret profil» og af eksisterende voksne i et ark ved start, når versionen skifter (`Om.VERSION`).
- `api()` tåler tomme svar fra funktioner uden returværdi.
- Database (`supabase/profiler/9-anmeldelser.sql`, testmatrix `9-testmatrix.sql`: 76 ok, 0 fejl): tabellerne `anmeldelser`, `klager`, `advarsler`, `tvister`, `dsa_aktive` og `adgang.aktive`, kolonnerne `fjernet` (opskrifter, tips) og `deling_stop_til`/`anmeld_stop_til` (konti), låste funktioner, `gennemsigtighed(aar)` for alle, daglig rydning `adgang.dsa_daglig()` kl. 03.27 (navne og tekst væk 6 måneder efter afgørelsen, afsluttede måneder bliver til et tal).
- Beslutninger: afgørelser gemmes i gennemsigtighedsdatabasens format, men sendes ikke (K6, valg B). En pause for ulovligt indhold stopper deling uden for husstanden, ikke hele kontoen, så personen stadig kan se sine data, hente dem og klage. Flere anmeldelser af samme indhold afgøres samlet.

## 2.45.0 · Profiler, fase 8: eksport, sletning og overdragelse
- **Privatliv og data** (Profil › Privatliv og data): «Hent dine data» giver én zip-fil med `kogebog-data.json` (alt med ens id: konto og mail, profil, indstillinger, husstande med varer, madplan og indkøb, opskrifter, tips, favoritter, svar, venner, links, tilbud, samtykker og loggen over Rasmus' adgang), billederne og «LÆS MIG.txt». Zip-filen laves i appen uden pakke og uden komprimering. «Hent sikkerhedskopi» under Indstillinger er fjernet.
- **Slet konto** (`#/profil/privatliv/slet`): én side med hvad der slettes, opskrifterne (slettes, giv til nogen i husstanden med det samme eller til en ven som tilbud) og knappen «Slet min konto». Alt sker i `konto_slet` (alt eller intet), også brugeren i `auth.users`. Mærket på andres kopier bliver «En tidligere brugers opskrift» uden personens id.
- **Forlad husstanden:** «Dine opskrifter i husstanden» med «Tag dem med» (valgt) eller «Giv dem til …».
- **Beskeder** (`#/profil/beskeder`, link på Profil kun når noget venter): tilbud om opskrifter med «Nej tak» og «Ja tak».
- **Daglig rydning:** `adgang.daglig()` kl. 03.17 (pg_cron) sletter brugte og udløbne links og invitationer (14 dage), udløbne tilbud, opskrifter uden ejer og konti uden login i 24 måneder 30 dage efter mailen. Rasmus' konto (udvikler) slettes ikke automatisk. Edge-funktionen `rydning` sletter filerne og sender mailen (kræver secret `BREVO_API_KEY`, ellers sendes ingen mail, og ingen slettes for manglende login).
- **«Sidst set»:** appen kalder `konto_set()` ved start (højst én skrivning i timen).
- **Rettet fra fase 7:** en ny opskrift gav 403, fordi læsepolitikken slog den nye række op, før den kunne ses (migration `profiler_fase8_opret_opskrift`).
- Database: migrationer `profiler_fase8_*` (`supabase/profiler/8-sletning.sql`), Edge-funktion `supabase/functions/rydning`.

## 2.44.0 · Profiler, fase 7: databasen låses
- **Login kræves:** uden en aktiv konto viser appen «Log ind eller opret konto» (med en linje om, at kun inviterede kan lave en konto). Profil uden login siger, at kogebogen kræver en konto.
- **Private billeder:** lageret bliver privat. `Billeder.signer` henter tidsbegrænsede adresser (1 time) samlet pr. side og husker dem i 55 minutter. `Billeder.url` er stadig synkron.
- **Værkstedet** åbnes kun af rollen «udvikler». Koden, låsen, «Lås ikke på denne enhed», «Behold Designer» og «Skift kode» er fjernet. Rækken `vaerksted-kode` i `madplan` kan ikke længere læses og slettes i fase 13.
- **Standardfarverne** ligger i `vaerksted` (rækken `standardfarver`), som alle kan læse og kun Rasmus skrive.
- **«Opdater appen»:** står appen åben med en gammel version, kommer en besked med knappen «Opdater appen» (tjekkes, når appen kommer frem, højst hvert 5. minut).
- **`hent-opskrift`** svarer kun, når man er logget ind (funktionen tjekker selv tokenet hos Supabase Auth).
- Målt (390 px, kold start, median af 5): første billede i listen 2,1 s før og 3,4 s efter, de første fem 2,3 s før og 3,6 s efter. Signeringen og billeder uden CDN-cache koster ca. 1,3 s første gang.
- Database (migration `profiler_fase7_laas`, `supabase/profiler/6-laas.sql`): `adgang.laas()` køres. De gamle åbne politikker fjernes, `anon` kan kun læse layout, farver og katalog, og kataloget skrives kun af Rasmus og gennem `ingrediens_opret`.

## 2.43.1 · Husstande: tjek mod forskellige skærmstørrelser
- Testet ved 320, 390, 744 og 1024 px, ved 1280 px og på en telefon på tværs, med lange navne. Ingen elementer stikker ud over skærmen.
- «Husstandens favorit» står uden husstandens navn, fordi navnet står i linjen «Delt med husstanden …». Et langt navn gav to linjer i knappen ved 320 px.
- Lange navne i medlemslisten brydes nu over flere linjer, så «voksen» eller «barn» ikke skjules.

## 2.43.0 · Profiler, fase 6: husstande
- **Vælg husstand** kun under Profil › Husstande: én husstand eller «Alle husstande» (vises kun med flere husstande). Valget ligger i profilen (`husstand` i indstillingerne) og gælder Madplan, varerne, favoritterne, «Hvordan smagte det?», tips og opskriftslisten.
- **Husstande:** «Opret husstand», én husstand med medlemmer (voksen eller barn), «Tilpas navn», «Invitér» og «Fjern» (kun voksne, eller alle i en husstand uden voksne) og **Forlad husstanden** (`#/profil/husstande/<id>/forlad`): kopien til en ny husstand eller en af ens andre, den sidste voksne vælger «Behold den til børnene» eller «Slet husstanden» (intet valgt), og er man alene, kan man slette det hele.
- **Madplan og varer** hører til den viste husstand. Med flere husstande står «Husstand: navn» øverst (link til Husstande). I «Alle husstande» er Madplan en oversigt med en madplan pr. husstand (`#/forslag/madplan/<id>`).
- **Favoritter:** «Min favorit» og «Husstandens favorit» på opskriften. Stjernen på kortet åbner et ark med de to (to knapper med tekst er for brede på kortet ved 390 px, planens alternativ). Forsiden har en gruppe pr. husstand.
- **Hvordan smagte det?** pr. husstand og person: ens egne stjerner kan ændres, de andres svar står med navn og ikon. Træk fra spørger, hvilken husstand, i «Alle husstande».
- **Opskrifter:** «Hvem kan se den?» (husstand eller «Privat, kun dig») ved ny opskrift og for ejeren under Tilpas. I «Alle husstande» skal man vælge. Ejeren ser «Delt med husstanden …» eller «Privat». Tilpas kun for ejeren og husstanden, Slet kun for ejeren. Listen viser de viste husstandes opskrifter og ens egne. Import har en husstandsvælger i «Alle husstande».
- **Tips:** «Dine tips» (med status) og «Fra husstanden» (navn og ikon). Appens tips står kun i opskrifterne. Rasmus ser også «Appens tips», så han kan rette dem.
- **Tjek mod skills** (UX-writing, informationsarkitektur, usabilitet): husstandens navn øverst på Opskrifter og Tips med flere husstande og på kortet i «Alle husstande». «Husstandens favorit» kun for den husstand, opskriften er delt med (punkt 72). «Hvem kan se den?» har hjælpeteksten før valgene og fejlen ved feltet. Fejlen ved «Forlad» siger, at man stadig er med. «Åbn madplanen» har husstandens navn i det tilgængelige navn.
- Database (migration `profiler_fase6_husstande`, `supabase/profiler/5-husstande.sql`): `mine_husstande()`, `husstand_slet()`, `adgang.styrer_husstand()`, navnet på en husstand ændres kun af dem, der styrer den. Testmatrixen har nye rækker.

## 2.42.0 · Profiler, fase 5: Profil og overgang af data
- **Profil** afløser Indstillinger i bjælken og viser personens ikon (`#/profil`): personkort med navn, ikon og din mail (kun du ser den), «Skift konto», Husstande, Konti på denne enhed, Indstillinger og Værkstedet (kun rollen «udvikler»; uden login stadig med koden til databasen låses). Gammel `#/mere` sendes til `#/profil/indstillinger`.
- **Ikoner:** 21 profilikoner (farm, køkken, bageri) i `ikoner.js` med navne. Vælges ved tilmeldingen og under «Tilpas navn og ikon». «gryde» bruges ikke mere (den er Opskrifter i bjælken), men vises stadig for dem, der har den.
- **Indstillinger følger kontoen:** udseende, lyde, glas, søgetype, standardfilter, to ruder og hjælperens nøgler ligger pr. konto på enheden (`kogebog_ind@<konto>`) og sendes til `konti.indstillinger`. Første login overtager enhedens egne. Serverens kopi vinder på en anden enhed. Beskyttet konto: kopien slettes ved skift.
- **Personlige favoritter:** stjernen er nu ens egen. Forsiden har «Mine favoritter» og «Husstandens favoritter». Husstandens knap kommer i fase 6.
- **Mærket** på en opskrift er «Importeret opskrift» eller «[navn]s opskrift» (fra `ophav`).
- **Husstand og invitation:** `#/profil/husstande`, `#/profil/husstande/<id>` (medlemmer, «Invitér» med et link, der virker i 14 dage) og `#/invitation/<link>` (Ja tak / Nej tak). Nye opskrifter og svar på «Hvordan smagte det?» hører til ens husstand, når man kun er i én.
- **Værkstedet** åbnes med login kun af rollen «udvikler».
- `proeve`-koden og `gryde` som standardikon er væk. Nyt: `profil.js`, `Konto.bruger()`.

## 2.41.1 · Log ind eller opret konto i ét
- **Én indgang** (`#/log-ind`): «Fortsæt med Google» øverst, derefter mail og «Send en kode til mailen». Findes kontoen, er koden et login. Findes den ikke, og mailen er inviteret, oprettes kontoen. Uden invitation sendes ingen mail, men svaret er det samme (appen afslører ikke, hvem der har en konto). Siden «Opret konto» før login er fjernet.
- **Ny konto** efter koden eller Google: «Er du under 15 år?» → «Vælg en adgangskode» (kun med mail, mindst 8 tegn) → navn. Svarer man ja til under 15, slettes den nye konto straks (`konto_fortryd`, migration `profiler_6_konto_fortryd`).
- «Fortryd» under navnet sletter også den nye konto.

## 2.41.0 · Profiler, fase 4: login og flere konti
- **Log ind** (`#/log-ind`): kode på mail, adgangskode eller Google. En mail uden konto får samme svar som en med (siger ikke, hvem der har en konto). Konti på enheden kan vælges direkte.
- **Opret konto** (`#/opret-konto`): «Er du under 15 år?» først (intet valgt). Ja: «Børnekonti kommer snart», og intet gemmes. Nej: mail, kode eller adgangskode, navn. Kort privatlivstekst (udkast, lovgivning §12.1). Kun inviterede mails kan oprette sig.
- **Konti på denne enhed** (`#/profil/konti`, nås fra Indstillinger, til Profil kommer i fase 5): skift uden login, «Beskyt kontoen», «Log ud», «Tilføj konto». Skift genindlæser siden.
- **Beskyt kontoen:** når man skifter væk, slettes kontoens token og kladder på enheden, og sessionen lukkes hos Supabase.
- **`konto.js`** bruger nu `lager` (ingen egen kopi). Mailen gemmes ikke på enheden. Fornyelse af token er låst på tværs af faner (Web Locks), og skifter en anden fane konto, genindlæses fanen.
- **`konti.js`** (ny): skærmene. **`api()`**, billeder og import sender den aktive kontos token. Et udløbet token fornyes, og kaldet prøves igen.
- **Kladder** (import, beskeder til og svar fra Claude) gemmes pr. konto (`navn@kontoid` i `lager`) og slettes ved «Log ud».
- **`sw.js`** gemmer kun appens egne filer, aldrig svar fra Supabase. Uden net: «Ingen forbindelse. Appen virker, når du er på nettet igen.»
- **Database:** `supabase/profiler/4-tilmelding.sql` (migration `profiler_5_tilmelding`): tabellen `adgang.invitationer_mail` og funktionen `adgang.tilmelding_tjek` til Supabase' «Before User Created»-hook. En invitation slettes, når kontoen findes.
- `proeve-login.html` er fjernet.
- Beslutninger: appen virker også uden login, til databasen låses (fase 7), så den anden i husstanden ikke lukkes ude. Alderen spørges før mailen (ikke efter koden som i valg 14), så et barn ikke får en konto uden en forælder. Indtil profilikonerne (fase 5) får alle ikonet «gryde».

## Database · Profiler, fase 3: den nye database ved siden af den gamle (30. nov. 2026)
- Appen er uændret (stadig 2.40.0). Kun databasen og `supabase/profiler/` er nye.
- **`1-skema.sql`**: nye tabeller (profiler, konti, roller, husstande, medlemmer, forældre, samtykker med tekstversion, børns tilladelser, venner, links, modtagere, overdragelser, log over Rasmus' adgang, Værkstedet, foreløbige ingrediensers husstande), tomme kolonner på de gamle tabeller (ejer, husstand, låst mærke, `noter`, `kilde_url`, `fra_kilde`, tips' `ejer` og `status`), hjælpefunktioner i skemaet `adgang`, vagter og de nye politikker. De gamle `true`-politikker står.
- **`2-funktioner.sql`**: de låste funktioner (alt eller intet), `adgang.overgang` (køres i fase 5) og `adgang.laas` (køres i fase 7). `ingrediens_opret` kører nu som ejeren og laver foreløbige ingredienser for andre end Rasmus, når databasen er låst. Værkstedets funktioner har en vagt og regner «Derhjemme» pr. husstand.
- **`3-testmatrix.sql`**: 247 tests, kørt med låsen i en transaktion, der rulles tilbage: 0 fejl.
- Beslutning: «Derhjemme» har nu én vare pr. husstand (indeks i stedet for `unique (ingrediens_id)`). Uden husstand gælder det samme som før.

## 2.40.0 · Profiler, fase 1: loginforsøg
- **`konto.js`** (nyt, ingen pakke): login mod Supabase Auth over REST med kode på mail, adgangskode og Google (PKCE). Flere konti på enheden, skift genindlæser siden. Kun fornyelsestokenet gemmes på enheden, adgangstokenet ligger i hukommelsen.
- **`proeve-login.html`** (ny, skjult, ingen link fra appen): prøveside til de tre måder, to konti og fornyelse. Følger ikke skabelonen og fjernes i fase 4.
- **`sw.js`** gemmer aldrig svar fra `/auth/v1/`.
- **`supabase/mails/skabeloner.md`**: danske mails med kode til Supabase Auth.
- Appen selv er uændret. Databasen er uændret.

## 2.39.0 · Designer: tekstens placering og symboler
- **Teksten i feltet:** i Designer vælger du, om teksten står til venstre, i midten eller til højre. På felter, der er højere end teksten (knapper, faner, mærker), også øverst, i midten eller nederst. «Appens egen» er som før.
- **Symbol foran teksten:** vælg et af appens symboler, «Intet» (fjerner også appens eget symbol i feltet) eller «Appens eget».
- Gemmes i `objekter` i to nye kolonner: `justering` (fx `mt`: vandret v/m/h eller -, lodret t/m/b) og `ikon` (navnet i `Ikoner`, eller `-`). Ikke for dagskort, tabeller, Tilbage/Frem og runde knapper.

## 2.38.3 · «Højst mangler pr. ret» er fjernet
- Madplanen har kun to valg: antal dage og højst varer at købe i alt, med en tom række imellem. En ret må nu mangle lige så meget, som der må købes i alt.

## 2.38.2 · Kompakt kort med madplanens valg
- Valgene (antal dage, mangler pr. ret, varer i alt) står på hver sin række uden luft imellem, og overskriften over hovedret/salat/tilbehør har ingen ekstra række foroven.
- Hjælpeteksten under hovedret/salat/tilbehør er fjernet. Den var skjult i Designer, men fyldte stadig tre rækker.

## 2.38.1 · Ryd ingredienser og kompakt dagskort
- **«Ryd ingredienser»** øverst i madplanens popup fjerner alt, der står derhjemme, efter et «Er du sikker?». Kan fortrydes fra beskeden bagefter.
- **Dagskortet er mere kompakt:** pladserne står lige under hinanden uden luft (to rækker hver, stadig på linjerne), og + er 32 px, så retten får mere plads.

## 2.38.0 · «Hvad kan jeg lave?» er fjernet, ingredienserne står i madplanen
- **Siden «Hvad kan jeg lave?» er væk** (menuen, forsiden og Designers liste over sider). Gamle links (`#/forslag`, `#/hjemme`) går til madplanen.
- **Det, du har derhjemme, står i et popupvindue i madplanen** (knappen «Det har jeg derhjemme»), med «Ignorér krydderier» og «Se alle ingredienser». Ændringer slår igennem i planen med det samme. «Med Claude» og «Tjek ingredienserne» fører tilbage til madplanen.
- Kryds i opskriften hedder nu «Foreslå ikke denne ret i madplanen».

## 2.37.2 · Skyderens fyld ender rundt, og pillen er to runde dele
- **Skyderens fyldte linje ender nu med en rund ende** (som i dit eksempel) og lyser igennem den gennemsigtige glastommel. Før var enden en lodret kant.
- **Pillens knapper laver ikke længere en ny cirkel ved tryk.** Pillen er to runde dele (en svag ring), og en trykket del trykkes ind (indre skygge og lidt mørkere flade), mens ikonet krymper. Glansen er fjernet fra de to dele.
- Testet (headless Chrome, lys og mørk, tryk holdt nede): set på skærmbilleder. Ikke prøvet på iPhone.

## 2.37.1 · Runde halvdele i pillen og solid skydertommel
- **Pillens halvdele er runde knapper** (42 px) inde i pillen. Før var de halve rektangler, så tryk og glans blev klippet af en skarp lodret kant midt i pillen. Nu følger tryk, glans og fokusring cirklen.
- **Skydertommelen er dækkende** (en solid bund under glasset). Før skinnede banens fyldkant igennem og lavede et lodret «søm» i tommelen i mørkt tema.
- Testet (headless Chrome, mørkt tema): tryk på Frem, mål af halvdelene, skyder med fyld. Ikke prøvet på iPhone.

## 2.37.0 · Tilbage/Frem-pille og nye skydere
- **Tilbage og Frem er én glaspille** med ‹ og › (96 × 44 px, 6 kolonner, samme plads som den runde Tilbage). Den vises altid. En halvdel, der ikke kan bruges, er grå og kan ikke trykkes: Tilbage på forsiden og på sider uden side over, Frem så længe man ikke har gået tilbage. Den grå halvdel har ingen `href` og står som `aria-disabled` for skærmlæsere. Hver halvdel reagerer for sig (ikonet krymper, glansen løber ud fra fingeren), så et tryk rammer aldrig hele pillen.
- **Forsiden og formularerne** havde ingen Tilbage og får nu en pille med grå Tilbage (`opdaterTf` i `app.js`). Ikke med i trin for trin og i listen i to ruder (der er ingen Tilbage dér, og sidebjælken har Forside).
- **Nye skydere** (Indstillinger › Glas og farvehjulet i Designer): rund bane, der er fyldt op til tommelfingeren, og en rund glastommel (28 px, den fjedrer, når den trykkes). Banen har samme højde i Chrome, Safari og Firefox. Fyldet styres af `--p`, som `skyderP` sætter (`skyderSynk` ved værdier sat i koden: `glas.js`, `farver.js`).
- **Tokens ryddet:** seks designtokens, der ingen steder bruges (kontrolleret i alle filer, også dynamisk): `--skyg-hex`, `--ik-tomat`, `--ik-brod`, `--ik-blad`, `--ik-hvid` (lys og mørk) og `--h-kind`. Den gamle Frem-regel (`.tilbage.frem.frem-ved`) og `.frem` i `FAST` (Designer) er fjernet. Hvilken af dem der hørte til hvilket tidligere design, kan jeg ikke se af koden: ingen af dem var brugt af de to gamle designs, så de var allerede døde.
- Nye regler i `CLAUDE.md` (Tilbage og Frem, Skydere). Ingen nye globale tokens: pillen og skyderen bruger `--glas`, `--glans`, `--boble`, `--glaskant`, `--gryde-mork` og `--blaek`, så mørkt tema følger med.
- Testet (headless Chrome, 390 og 1280 px, lys og mørk): pillen på forside, lister, opskrift, Madplan, Indstillinger, import og ny opskrift; grå/aktiv halvdel, Tilbage og Frem to gange hver vej, tryk på grå halvdel gør ingenting, skyderens fyld følger værdien. Ikke prøvet: Designer i gang (den er låst med kode), Safari/iPhone og skærmlæser. Den grå farve er afledt af tekstfarven (ca. 42 %) og er ikke kontrastmålt, fordi inaktive kontroller er undtaget i WCAG 1.4.3 og 1.4.11, men den skal stadig kunne ses.

## 2.36.1 · «Henter…» efter 0,15 s igen, og den gamle side står ikke frosset
- **Fejl i 2.36.0:** «Henter…» skulle vises efter 2 sek., og View Transitions holdt den gamle side frosset i op til 2 sek. imens. Det føltes langsomt og uden animation, fordi der ikke skete noget på skærmen, før siden var hentet.
- **Nu:** «Henter…» vises efter 0,15 s som i 2.35.0 (`.henter`, `.henter-sen`), og den gamle side står højst lige så længe (`VT_MAKS = 150` i `app.js`). Er siden klar inden da, glider kortets billede over i opskriften. Er den ikke, toner den gamle side over til «Henter…» (0,2 s), og siden glider ind, når den er klar. Der sker altså noget på skærmen inden for 0,15 s ved hvert skift.
- Testet (headless Chrome, 390 px): hentetid 0 ms (billedet glider, «Henter…» ses ikke) og 700 ms (overgang til «Henter…» efter 0,15 s, indgang når siden er klar, ingen fejl). Ikke prøvet på iPhone/Safari, og hvordan det *føles*, er ikke målt.

## 2.36.0 · «Henter…» efter 2 sek. og glidende skift mellem kort og opskrift
- **«Henter…» vises først efter 2 sek.** (`.henter` og `.henter-sen`, før 0,15 s). Er siden klar før, ses teksten slet ikke. Alle «Henter…»-tekster følger samme regel (listen, opskriften, forsidens favoritter, Værkstedet, Ingrediensværktøjet).
- **Fejl rettet:** i den gamle sideskifts-vej (`sideud`) lå «Henter…» under sideskiftets egen animation og var usynlig, så et langsomt skifte så tomt ud. `.henter` er nu undtaget.
- **View Transitions (forslag 3).** Browseren tager et billede af den gamle side og toner over til den nye (0,2 s, 0,14 s mellem faner). Billedet på opskriftskortet glider op og bliver til billedet øverst på opskriften (0,32 s), og tilbage igen. Den gamle side står, til den nye er klar, så der ikke kommer et tomt mellemrum. Går der over 2 sek., kommer «Henter…» frem med det samme (`VT_MAKS` i `app.js`), og siden glider ind, når den er klar.
- **Fravalgt (bruger `sideud`/`sideind` som i 2.35.0):** browsere uden View Transitions, reduceret bevægelse, Designer (`tilpas-menu`, `tilpas-form`), første indlæsning og skift af opskrift i listen med to ruder.
- **Bevidste valg:** (1) Kun billedet følger med, ikke titlen: kortets link har et usynligt lag over hele kortet (`.opskort-link::after`), som ville gøre titlens flade lige så stor som kortet. (2) Hele siden toner, den glider ikke sidelæns: et eget billede af indholdet ville miste glasset (`backdrop-filter`) bag kortene. Retningen vises derfor kun ved billedet. (3) `::view-transition` har `pointer-events: none`, så appen aldrig sidder fast i op til 2 sek.
- Testet (headless Chrome, 390 og 1280 px, mock-data): VT ved fane, kort → opskrift og Tilbage; billedet får navn ved start og navnene fjernes igen; en langsom side (4,5 s): gammel side til 2 s, «Henter…» ses ved 2,5 s; en hurtig side: «Henter…» ses aldrig; reduceret bevægelse og Designer: ingen VT og «Henter…» efter 2 s; to ruder uden fejl; Tilbage og Frem uændret. Midtvejs i skiftet set på skærmbilleder (ikke i fuld fart). Ikke prøvet på iPhone/Safari eller med skærmlæser, og hvordan det *føles*, er ikke målt.

## 2.35.0 · Roligere sideskift
- **Ét skift for hele siden.** Før kom hvert element ind for sig med forsinkelse (op til 0,12 s), skalering og sløring (5 px), og skiftet tog ca. 0,5 s. Nu glider siden ind som én flade: ud på 0,09 s og ind på 0,22 s. Sløring og skalering er fjernet (skalering og sidebevægelse er blandt de kendte udløsere ved reduceret bevægelse), og sidebevægelsen er kortet fra 36 til 24 px.
- **Faner skifter kun med en kort fade.** Skift mellem menuens faner (Opskrifter, Tips, Hvad kan jeg lave?, Madplan, Indstillinger) er hyppige og på samme niveau: ud på 0,07 s og ind på 0,15 s uden sidebevægelse. At gå ind i noget (forside → fane, liste → opskrift) glider ind fra højre, og at gå op eller Tilbage glider fra venstre.
- **«Henter…»** vises efter 0,15 s i stedet for 0,3 s, så et langsomt skifte ikke ser tomt ud.
- Længderne står i `style.css` (`--ud-tid`, `--ind-tid` på `#app`) og `UD_MS` i `app.js`. Reduceret bevægelse virker som før (alle animationer ca. 0 ms).
- Testet (headless Chrome, 390 px): retning og varighed ved alle skift (menu, ind, Tilbage), ingen forsinkelse og ingen sløring, og med reduceret bevægelse slået til. Hvordan det *føles*, er ikke målt og skal ses på din egen telefon. Overgang mellem kort og opskrift (View Transitions) er ikke med.

## 2.34.1 · Kun det, man trykker på, reagerer. Ens steppere
- **Kort krymper ikke længere, når noget inde i dem trykkes.** `:active` gælder også alle forfædre, så et tryk på en knap, et felt eller en stepper i et kort fik hele kortet til at krympe og glimte. Nu reagerer et kort kun som helhed, når selve kortet er knappen (link, knap eller opskriftskortet med sit link). Kort med felter og knapper (Tilføj ingrediens, madplanens kort, tip) reagerer slet ikke som helhed. Samme regel gælder glansen fra fingeren (`pointerdown` i `app.js`).
- **Alle steppere ser ens ud** (som på Hvad kan jeg lave?): runde knapper à 26 px og et gennemsigtigt tal uden ramme, 18 px, på samme højde. Før havde Madplan knapperne et par pixel for højt (`felt-s` skubbede dem), og tallet i formularen (tid, portioner) stod i en hvid kasse. Bredden af tallet bestemmes stadig af den enkelte stepper.
- Testet (headless Chrome, 390 px): tryk på knap, felt og tom flade i Tilføj ingrediens-kortet og i opskriftskortet (kortet står stille, kun det trykkede reagerer, og kortet selv reagerer på sit link og billede). Alle seks steppere målt ens. Ikke prøvet på iPhone.

## 2.34.0 · Tilbage går ét niveau op, og Frem husker, hvor man kom fra
- **Tilbage er lineær.** Den går til siden over, ikke til den side, man sidst så: fra en opskrift til listen, fra Opskrifter, Tips, Hvad kan jeg lave?, Madplan og Indstillinger til forsiden. Før gik Tilbage fra Madplan fx til Opskrifter, hvis man kom derfra (2.33.0 fulgte historikken). Madplan har nu Tilbage til forsiden i stedet for til «Hvad kan jeg lave?», fordi den står på samme niveau i bjælken.
- **Frem vises aldrig af sig selv.** Efter et Tilbage står en runde Frem-knap lige til højre for Tilbage (på forsiden, hvor der ingen Tilbage er, står den på Tilbages plads). Den husker siderne, man gik tilbage fra, så man kan gå frem igen side for side (fx forside → Opskrifter → opskriften). Knappens navn siger, hvor den fører hen («Frem til Opskrifter»).
- **Frem glemmes,** så snart man går et andet sted hen end med de to knapper (bjælken, et link, browserens knapper). Frem findes ikke i trin for trin og ikke i listen i to ruder.
- **Historikken holdes pæn:** er den side, Tilbage eller Frem fører til, den samme som browserens forrige eller næste, bruges browserens historik i stedet for en ny post. Sideskiftet glider ind fra venstre ved Tilbage og fra højre ved Frem.
- Frem er med i `FAST` i Designer (flyttes ikke): `placerFrem` i `app.js` sætter den ved siden af Tilbage.
- Testet (headless Chrome, 390 og 1280 px, mock-data): forside → Opskrifter → opskrift, Tilbage to gange, Frem to gange, Frem forsvinder, når stakken er tom, og når man går via bjælken, Madplan → Tilbage til forsiden, browserens Tilbage og Frem. Ikke prøvet på iPhone, og skærmlæser er ikke testet.

## 2.33.0 · Forsiden er altid ét tryk væk, og Tilbage følger historikken
- **Forside-knap i bjælken.** Navigationsbjælken (telefon og tablet) har nu «Forside» først. Før fandtes knappen kun i sidebjælken på bred skærm («Kogebog»), så på telefonen var der ingen vej til forsiden uden at gå tilbage side for side.
- **Tilbage og Frem passer sammen.** Appens runde «Tilbage» lagde før en ny side oven på historikken (A, B, A), så browserens Tilbage og Frem bagefter hoppede forkert rundt. Nu går «Tilbage» ét skridt i den rigtige historik (`history.go`), så browserens Frem fører til siden, man kom fra. Rediger- og ny-sider springes stadig over. Er siden åbnet direkte (ingen historik), bruges knappens eget link som før.
- Sideskiftets retning (ind fra højre eller venstre) følger nu også browserens Tilbage og Frem.
- Testet (headless Chrome, 390 px, mock-data): forside via bjælken, Tilbage og Frem i browseren, appens Tilbage fra en opskrift (historikkens længde uændret), browserens Frem bagefter, direkte åbnet opskrift. Bjælken med seks knapper er målt (ingen tekst løber over). Ikke prøvet på iPhone.

## 2.32.0 · Import fra filer, og importen tåler mere rod
- **«Vælg fil»** under «Importér opskrift»: Word (.docx), PDF med tekst, RTF, tekst og Markdown, mails (.eml), gemte hjemmesider (.html), JSON og CSV. Alt læses i appen (`filleser.js`) uden pakker, og intet sendes ud. En scannet PDF (et billede) giver en fejl, der siger det.
- Sætter man JSON, HTML-kode, RTF, en mail eller en CSV ind i feltet, læses den på samme måde.
- Læseren (`tekstlaeser.js`) er rettet ud fra 110 testfiler (22 opskrifter, hver i 5 slags rod): menuer, reklamer og kommentarer på siden, «Kan fryses i 3 måneder» læst som tid og antal, forfatterlinjer med tid og antal («30 min. · 4 personer»), chat-eksport (kun den, der skriver opskriften), mails med alle trin i ét afsnit, «Det tager vist 30 min.», tips til sidst, stavefejl i enheder («ss», «tskf», «spssk», «grm», «styk», «sp.sk.»), «daase» -> dåse, «vnd» -> vand, «– den bedste du kan opdrive» efter en vare, nummererede trin, der lignede overskrifter, og navnet øverst på kopierede sider.
- Volapyk, dårlige scanninger og diktat uden tegnsætning afvises med en forklaring i stedet for at blive gemt som vrøvl.
- Ingredienser fra hjemmesider med JSON-LD får nu også rettet stavefejl (som tekst altid har fået).
- Før: hvis ingredienslisten startede med en gruppeoverskrift (fx «Pulled chicken»), kunne menuen «Indkøbsliste» blive læst som ingredienser. Rettet.
- Funktionen `hent-opskrift` er ikke ændret og skal ikke lægges ind igen.

## 2.31.1 · Import: menuen på siden blev læst som ingredienser
- På fx valdemarsro.dk står «Indkøbsliste» i menuen. Læseren tog den for overskriften «Ingredienser», så hele menuen og indledningen kom med som ingredienser. Nu vælges den overskrift, der står lige over en linje med mængde (som «2 dl bulgur»).
- Før 2.26.0 spurgte appen om de ukendte ord («Hvad er favoritter?»). Nu bliver de stille til foreløbige ingredienser, og derfor blev fejlen først synlig nu.

## 2.31.0 · Ingredienserne i kategorier
- **Alle ingredienser står nu i kategorier** i Ingrediensværktøjet. Hver kategori er et afsnit, der er lukket til at begynde med, med antal i overskriften. Det erstatter «Se oversigt». Rækkerne ser ud som før, kun rækkefølgen er ny (kategori, så alfabetisk).
- Søgningen åbner de kategorier, der har et hit. «Navne, der ligner hinanden» (fra oversigten) står nederst som eget afsnit.

## 2.30.2 · Ny kategori åbner ingrediensen igen
- Efter «Ny kategori» åbner ingrediensens vindue igen. Nye kategorier lægges efter den sidste almindelige, ikke efter «Ikke sorteret». Lidt luft mellem knapper og felter i vinduet.

## 2.30.1 · Vinduet til ingrediensen rettet
- Skrivefelterne var uden glas (manglede `type`). Nu er de glas.
- Vinduet er delt i tre kort: Kategori, Aliaser og «Forbind med en anden» (ét felt og tre knapper: alias, slags af, samme som). Slet står nederst.

## 2.30.0 · Vindue til hver ingrediens og Ny kategori
- **Tryk på en ingrediens** i Ingrediensværktøjet, så åbner et vindue som i Designeren. Det samler kategori, aliaser, slags af, samme som, saml med en anden og slet i rækkefølge med en kort forklaring. Knapperne gør det samme som før, og vinduet åbner igen efter en handling, så man kan fortsætte.
- **Glasfelter med glasliste:** skriv i et felt, og de ingredienser der passer, vises som en glasliste under feltet (op til seks). Tryk på en for at vælge den. Erstatter browserens egen rullende liste.
- **Ny kategori:** knap øverst i værktøjet og i vinduet. Den kommer nederst, før «Ikke sorteret».

## 2.29.0 · Kategori og sletning kun i Ingrediensværktøjet
- **Skift kategori** og **Slet ingrediensen** står ved hver ingrediens i værktøjet (og «Slet» ved de foreløbige). Sletning afvises, hvis ingrediensen står i en opskrift eller «Derhjemme», har aliaser eller er fællesnavn. Der gemmes en kopi først.
- **Uden for værktøjet kan kategorien ikke ændres:** kategoriknappen i «Derhjemme» og arket til at skifte eller lave kategorier er væk, og import sætter ikke længere en kategori på en kendt ingrediens. Nye ingredienser får stadig en kategori, når de oprettes.
- Beslutning: det er et valg i appen, ikke en spærring i databasen, for værktøjet bruger samme adgang som resten af appen.

## 2.28.0 · DTU-forslag i Ingrediensværktøjet og kildeangivelse
- **DTU-forslag:** en ny sektion i værktøjet (tabellen `ingrediens_tvivl`, `supabase/dtu-tvivl.sql`) med de DTU-navne, scriptet ikke kunne afgøre. Ret navn og kategori og tryk «Opret», eller «Spring over». «Opret alle viste» tager de 25 viste på én gang. Søgefeltet indsnævrer listen.
- **Kilder:** Indstillinger og README nævner DTU Fødevaredatabasen (Frida) 6.1 og licensen CC BY 4.0, og at navnene er ændret.

## 2.27.0 · Ingrediensværktøjet: foreløbige ingredienser, samme som og slags af
- **Foreløbige ingredienser:** en ny sektion øverst i værktøjet med det, appen har oprettet uden at spørge. Vælg kategori og tryk «Godkend» (eller «Godkend alle»), eller gør dem til alias af en ingrediens, der findes.
- **Ved hver ingrediens** (søg i «Ingredienser og aliaser»): «er en slags …» (fællesnavn, ét niveau), «er samme som …» (gruppe på mindst to, 1:1) og «Gør til alias af …». Alias bruger den gamle sammenlægning (`ingrediens_ret`): opskrifter og Derhjemme følger med, og det gamle navn bliver et alias. Sammenlægning findes kun her.
- Alle ændringer gemmer en kopi først. «Samme som» og «slags» står også i oversigten.

## 2.26.0 · Ingen ingrediensspørgsmål til slutbrugeren
- **Ingen spørgsmålsark mere** ved «Gem», import, åbning af en opskrift og «Derhjemme». Kendt bruges. Én, der ligner præcis én, rettes selv og skrives til «Til gennemgang». Alt andet bliver en foreløbig ingrediens i «Ikke sorteret», som godkendes i Ingrediensværktøjet.
- **«Samme som»** (`ens_gruppe`): ingredienser i samme gruppe kan erstatte hinanden 1:1 (kyllingebryst og hønsebryst). Det bruges kun, når appen tjekker, om du har det derhjemme.
- **Kun ét skridt:** universalmel «samme som» mel dækker mel, men ikke hvedemel, som er en variant af mel.
- **Fællesnavne derhjemme:** timian derhjemme dækker frisk og tørret timian. Frisk timian dækker timian, men ikke tørret timian.
- **SQL:** `supabase/ingredienser-regler.sql` (kørt). Beslutning: mængde derhjemme bruges ikke til at afgøre, om en opskrift kan laves. Lagerlinjen med mængde og «træk fra» er uændret.

## 2.25.0 · Rettelser efter 2.24.0
- **Opskriftssiden:** titel og stjerne står side om side igen (stjernen faldt ned på en ekstra række og forskød alle linjer på iPhone). Portionerne står inde i stepperen: «− 2 portioner +» (1 portion, når der er én).
- **Madplanens hoved:** valgene i kortet bliver inden for kortets bredde. Chipsene ombrydes i stedet for at blive skåret af.
- **Dagskortet:** et lille billede af retten (40 px) på hver række, uden at rækken eller kortet ændrer størrelse. Uden billede står gryden.
- **Tilføj ingrediens:** «Med Claude» er en lille knap i kortets overskrift. Den løse knap under listen er væk.

## 2.24.0 · Opskriftsoversigten, steppere, madplan og lagerlinjen
- **Opskriftsoversigten** bruger opskriftskortet (billede, kategori, navn, tid, sværhed, favorit og «Lav retten»), også i ruden til venstre. Den åbne opskrift er markeret. Rækkerne fra før (`opskriftRaekke`, `.oprk`, `Billeder.miniature`) er fjernet.
- **Stepper** også i formularen (Antal portioner, Tid i minutter i trin på 5) og i gennemgangen af det, Claude fandt. Fortryd i bjælken ser ændringerne.
- **Madplanens hoved:** knapperne og «Generer ny madplan» (i fuld bredde) i en kolonne på 256 px til venstre, valgene til højre.
- **Dagskortet:** hver plads er en række med + (vælg, udskift eller slå til), pladsens navn og hvad der mangler, retten og en kontakt. «Udskift»-knappen er afløst af +.
- **Lagerlinjen:** står direkte på linjerne (navn og enhed er kun felter, når man peger eller skriver), kategorien som knap med navnet og «Fjern» i rødt med skraldespand. På smal skærm står navnet øverst og knapperne under (felt M), og kun ikonerne vises.

## 2.23.0 · Komponenterne helt ind, farvehjulet i Designer
- **Stepper:** glaspille med runde glasknapper og repoets ikoner (`fjern`, `plus`) i stedet for − og + (portioner, madplan, «Du mangler lidt» og Designers højde).
- **Søg og filtrer:** søgefeltet er én glasrække med en knap, der skifter mellem Begge, Navn og Ingredienser. Kategori og køkken står i en glaspille, hvor boblen glider. «Favoritter» står foran kategorierne.
- **Opskriftskort:** billede (eller grydeikon), kategori og køkken, navn, tid og sværhed, favoritknap og «Lav retten trin for trin». Bruges på forsiden og i «Hvad kan jeg lave?». «Du mangler lidt» bruger samme kort med «Mangler …».
- **Tilføj ingrediens:** et kort med navn, mængde som stepper, enhed og «Tilføj», og «✓ … tilføjet» bagefter. Navnet gemmes med retur eller «Tilføj», ikke længere når man trykker videre (så man kan nå mængden).
- **Lagerlinjen:** mængden er en stepper, der går i trin efter enheden (g og ml 25, kg, dl og l 0,5, ellers 1) og gemmer med det samme.
- **Taleboblen:** navnet «Grydelil» øverst og en glashale mod Grydelil. Indholdet ruller inde i boblen. Grydelil er uændret.
- **Farvehjulet** er flyttet fra Indstillinger til Designer (Værkstedet > Standardfarver, ny `farver.js`). Det justerer rollerne (Gem, Tilpas, Slet, Annuller, Hjælp, Hovedhandling) og kategorierne i det tema, man ser. Tekst og kant regnes ud, og «Gem farven» kan kun trykkes, når teksten har 4,5:1 og kanten 3:1. Gemmes i `madplan`, rækken «standardfarver», og gælder alle.
- **Glas** under Indstillinger har nu kun frost og sløring.

## 2.22.0 · Komponenter fra designsystemet
- **Motion:** fjedrene (spring, soft, glide) står som CSS-kurver i `:root` (`--fjeder`, `--bloed`, `--glid`). Knapper og chips skalerer 1,018 ved hover og 0,965 ved tryk; runde knapper 1,05 og 0,94. Reduceret bevægelse som før.
- **NavBar, SearchFilter og ThemeSwitch:** en glasboble glider hen under det valgte (`Glid` i `app.js`). I bjælken har den destinationens farve (ikonfladerne), i filtrene kategoriens. Virker i bundbjælken, sidebjælken og bjælken i siden.
- **Udseende** er nu Lys, Auto og Mørk i én glaspille (felt M). Radioknapperne er der stadig.
- **Switch:** afkrydsning med `.skift` er en kontakt (48 × 28 px i en række på 32 px). Teksten ved siden af overlapper ikke mere, når den brækker.
- **Stepper og runde knapper:** indre lys, fjeder ved tryk.
- **HelperToast:** beskeden er en glaspille med «Fortryd» som lille mørk knap. Taleboblen får et kantlys, mens Grydelil taler. Grydelil er uændret.
- **MealplanCard:** hver plads (hovedret, salat, tilbehør) har en kontakt i stedet for dagens chips. Kalenderen står ved «Dag 1».
- **AddIngredient:** «Tilføj» står i rækken med den nye ingrediens. Retur virker som før.
- **GlassControls og GlassTint:** ny `glas.js` og afsnittet Glas under Indstillinger: frost, sløring og glastone med farvehjul, lysstyrke, farvestyrke og standardfarver. Gemmes kun på enheden. Standard er det glas, appen havde.

## 2.21.0 · Importen forstår fri tekst
- **Ny `tekstlaeser.js` (`Tekstlaeser`)** læser tekst, man sætter ind i «Importér opskrift»: med eller uden overskrifter, uden mængder (fx kun en titel og trin), med stavefejl, versaler, emojis, nummererede trin, alt i ét afsnit, ingredienser i en sætning («Man skal bruge …») og flere ingrediensgrupper.
- Står der ingen ingredienser, finder den dem i trinene (fx «hak løg og 2 hvidløg»). Navne og mængder bliver stadig rettet af kataloget (`Katalog.afklar`) bagefter, som før.
- `linkimport.js` bruger nu `Tekstlaeser` i stedet for sin egen læsning (samme funktioner og samme resultat til `laesEn`). Funktionen `hent-opskrift` i Supabase er uændret.
- Testet med 20 opskrifter i 11 stile (220 tilfælde), 20 håndskrevne tekster og de originale kildefiler.
- Ikke med endnu: valg af filer (pdf, Word, md m.fl.). Udkast ligger i `filleser.js`, men er ikke koblet på.

## 2.20.2 · Til gennemgang og oversigt
- **Til gennemgang** øverst i Ingrediensværktøjet. Nye ingredienser, aliaser og regler, der laves uden for værktøjet, og «tæt på»-rettelser, appen laver selv ved import, står der med kilde (formular, opskrift, import, «Derhjemme») og dato. **Godkend** fjerner kun rækken (valg 3), **Se** finder ingrediensen i listen, **Godkend alle** tømmer listen.
- Ny tabel `ingrediens_gennemgang` (SQL står i `supabase/ingredienser.sql`, kørt i Supabase). Appen skriver rækkerne selv (`Katalog.log`); fejler det, stopper intet. Mangler tabellen, er listen tom.
- **Se oversigt:** ingredienser pr. kategori med aliaser og varianter, og de navne, der ligner hinanden.
- Værktøjets egne ændringer (Ny ingrediens, alias, Egen ingrediens, Claude-rettelser) kommer ikke på listen.

## 2.20.1 · «Og»/«eller» i linjer og krydderier
- **Teksten bliver stående, varerne er hver for sig** (kom med i 2.20.0): «salt og peber» kræver begge, «smør eller margarine» kræver én. Det gælder også tilberedningen: «eller græskarkerner», «finthakket, og forårsløg». Linjen får `og: [id]` eller `el: [id]`; teksten ændres ikke. Sker stille, når en opskrift åbnes, og kun når ordene efter «og»/«eller» er en kendt vare (3 af de 14 linjer i dag).
- **«Ignorér krydderier»** gælder nu også madplanen og linjer uden id, hvis navn er en kendt krydderivare. Hele kategorien «Krydderier» springes over.
- Ikke ændret: basisvarer (salt, peber m.fl.) tæller stadig ikke med.

## 2.20.0 · Ingrediensværktøjet: aliaser og nye ingredienser
- **Aliaser øverst** på siden (før Claude-trinene). Hver ingrediens har et kort med sine aliaser, et felt til «Nyt alias» og knapperne **Tilpas**, **Fjern** og **Egen ingrediens**.
- **Ny ingrediens** med navn og kategori (`Katalog.opret`, altså `ingrediens_opret`).
- **Egen ingrediens:** et alias eller en regel (fx «aspargessnitter») bliver en ingrediens for sig. Reglen slettes først og sættes tilbage, hvis oprettelsen fejler. Gemte opskrifter ændres ikke.
- **Delt alias:** samme tekst kan høre til flere ingredienser. Det gemmes som en «eller»-regel (én af dem er nok). Ingen ændring i databasen. «Fjern» tager kun den ene ingrediens ud; er der én tilbage, bliver det et almindeligt alias.
- **Ingredienslisten** («Se alle ingredienser») viser aliaser: «kyllingebryst (også: kyllingefilet)».
- Ikke med endnu: «og/eller»-linjer og krydderi-tjekboksen (2.20.1) samt «Til gennemgang» (2.20.2).

## 2.19.2 · «Sortér med Claude» er fjernet
- Knappen «Sortér med Claude» i «Hvad kan jeg lave?» er væk, med arket, beskeden og læsningen af Claudes svar (`Katalog.sorterAndet`, `laesKat`) og `IngVaerktoej.ret`, som kun den brugte. «Tilføj med Claude» og «Se alle ingredienser» står, som de var.
- Kategorier og navne rettes nu kun i Ingrediensværktøjet. Dets egne Claude-trin er ikke rørt.

## 2.19.1 · Styr på ingredienser: aliasteksten bliver stående
- **Et alias ændrer ikke, hvad der står i opskriften.** Skrives «kyllingefilet», og det er et alias for «kyllingebryst», får linjen varen (`id`, `n`), men beholder teksten i `t` (kun alias, kun fremad). Opskriften viser `t`, mens søgning, «Hvad kan jeg lave?», madplan og indkøb regner på varen.
- **Søgeord** er både varens navn og `t`.
- **Indkøb og «Mangler»** viser det skrevne i parentes, fx «kyllingebryst (kyllingefilet)». Identiteten er stadig katalogets navn.
- **Sammenlægning i Ingrediensværktøjet** (valg A): linjer med det gamle navn beholder det som `t`. Omdøbning følger kataloget (ingen `t`).
- **Uændret:** «tæt på»-rettelser skriver stadig katalogets navn. Eksisterende opskrifter ændres ikke bagud.
- `Katalog.erAlias` er delt mellem katalog og Ingrediensværktøj.

## 2.19.0 · Styr på ingredienser, fase 7: eksisterende opskrifter
- **Ved åbning bruges regler stille.** En linje uden vare, hvis tekst appen kender (navn, alias eller regel), får sin vare, bliver delt, bliver en «eller»-linje eller fjernes, og opskriften gemmes (`ordnVedAabning`). Intet gættes: «tæt på» spørges der om.
- **Resten spørges der om i et felt øverst i opskriften,** ikke i et vindue (valg 8). Det er samme spørgsmål som ved «Gem» (`Katalog.afklar` med `felt`). En linje venter, når den ikke peger på en ingrediens, eller når ingrediensens navn står for flere varer («salt og peber»). «Eller»-linjer og overskrifter røres ikke.
- **«Ikke nu» og «Skjul» ændrer intet,** så der spørges igen næste gang opskriften åbnes.
- **Svar til «salt og peber» gælder kun den opskrift.** Navnet er en ingrediens, så det kan ikke blive en regel (databasen afviser det). Hver opskrift spørger derfor én gang.
- **To enheder:** en ændring gemmes kun, hvis opskriften ikke er ændret, siden den blev hentet. Ellers vises en besked, og der spørges igen.
- **Uden net** (kataloget ikke hentet) røres og spørges der ikke om noget.
- `Katalog.knyt` er delt i `knytLinje` (én linje), som åbningen genbruger.

## 2.18.0 · Styr på ingredienser, fase 6: import spørger
- **Import opretter ikke længere selv.** Links, tekst og «Opdater med Claude» bruger samme ark som formularen (`Katalog.afklar` med `imp`). Ingen ny ingrediens uden «Opret ny ingrediens».
- **Ét sikkert match rettes selv:** ligner en tekst præcis én ingrediens («tomatr», «tomater» → tomat), bruges den uden spørgsmål (valg 6). Flere eller ingen: der spørges. Claudes kategori står på forhånd ved «Opret ny».
- **Flere links: der spørges pr. opskrift,** og arket viser opskriftens navn. Bundterne gemmes ét ad gangen, så der kun er ét ark åbent. «Ikke nu» gælder resten af importen. «Stop importen» gemmer det, der er svaret på, og resten hentes igen ved «Fortsæt».
- `opretUkendte` er fjernet. Tilbage er kun, at Claudes kategori lægges på en kendt ingrediens uden kategori (`katFraClaude`).

## 2.17.0 · Styr på ingredienser, fase 5: spørgsmålet i formular, «Tilpas» og «Derhjemme»
- **Ét ark ved «Gem»** med alle ingredienser, appen ikke kender (`Katalog.afklar`). For hver: en af de lignende, «Opret ny ingrediens» (navn og kategori), «Del selv» (én vare med tilberedning, flere varer, én af flere, ikke en vare) eller «Ikke nu». Arket afløser spørgsmålet om kategori. «Tilbage til opskriften» gemmer intet, og svarene står der, når arket åbnes igen.
- **Svar huskes som regel:** en valgt lignende eller et ændret navn bliver et alias, «Del selv» bliver en regel. Har en anden enhed lige lavet reglen, gælder den, der findes. «Ikke nu»: linjen gemmes uden vare, og der spørges igen næste gang.
- **Regler bruges ved «Gem»:** en tekst med en regel deles, bliver en «eller»-linje eller slettes uden spørgsmål (`Katalog.knyt`). Ved deling får første vare mængden.
- **«Derhjemme» spørger også** (tilføj, nyt navn på en række og listen fra Claude). Et fællesnavn spørger om varianten (fx frisk eller tørret timian). «Tilføj den ikke» opretter intet. Samme ingrediens under et andet navn findes på listen.
- **Én vej til nye ingredienser:** `ingrediens_opret` (via `Katalog.opret`). `findEllerOpret`, `laeg` og `spoerg` er fjernet. Import (links, tekst, «Opdater med Claude») opretter stadig selv gennem den, til 2.18.0.

## 2.16.0 · Styr på ingredienser, fase 4: Ingrediensværktøjet
- **Regler og aliaser** står i Ingrediensværktøjet (søg på en ingrediens eller en regel). Under hver ingrediens ses dens aliaser og regler. De kan tilpasses og slettes, og man kan lave et nyt alias eller en ny regel: én vare (med tilberedning), flere varer, en af flere varer eller ingen vare.
- **Tjek mod den andens ændring:** `ingrediens_regel_gem` og `ingrediens_regel_slet` tjekker versionen. Er reglen ændret, siden den blev åbnet, vises den andens udgave først, og man vælger at beholde den, tilpasse den eller gemme sin egen oven på. Findes teksten allerede som regel, vises den. Er teksten navnet på en ingrediens, afvises den.
- **En sammenlægning eller et nyt navn gør det gamle navn til alias** (med tilberedningen, hvis den flyttede). Det vises i forhåndsvisningen. Navne, der allerede er en regel, eller som nu er navnet på en ingrediens, springes over. Et nyt navn, der er en regel, afvises, og en linje, hvis tekst er et alias, peger på ingrediensen bag i stedet for at oprette en ny.
- **Forhåndsvisningen viser lignende navne** til hver ny ingrediens, før den oprettes.
- **Status** viser opskrifter med linjer, der har flere varer i ét navn (fx «persille og forårsløg»), med link til opskriften. En «eller»-linje røres ikke af værktøjet.
- **Friske urter er krydderier:** frisk basilikum, frisk timian og frisk oregano (og fællesnavnet basilikum) er flyttet fra Grøntsager til Krydderier med kopi først («før: friske urter som krydderier»). «Uden krydderier» i «Hvad kan jeg lave?» tæller dem derfor ikke som noget, man skal have. Frisk dild og frisk koriander står stadig under Grøntsager.
- Fælles regex for «flere varer» ligger i `Katalog` (`flereVarer`) og bruges af læsning, status og forhåndsvisning.

## 2.15.0 · Styr på ingredienser, fase 3: flytning af data
Kun data og databasefunktionen. Kørt 14. nov. med kopi først (`ingrediens_ret`).
- **Frisk og tørret er egne varer** under et fællesnavn: frisk basilikum, frisk dild, frisk og stødt koriander, frisk og tørret oregano, tørret rosmarin, frisk og tørret timian. Frisk står under Grøntsager, tørret og stødt under Krydderier. 21 linjer i 15 opskrifter er flyttet. «blade» regnes som frisk.
- **«Derhjemme»:** de fem urter står nu som frisk basilikum, stødt koriander, tørret oregano, tørret rosmarin og tørret timian.
- **86 regler** fra de gamle navne, der blev lagt sammen eller omdøbt 14. nov. (fx «kyllingefilet» → kyllingebryst, «sort peber» → peber, sort). Ikke regler: navne med «og» eller «eller», «gris» og «bønner».
- `ingrediens_ret` kan nu flytte rækker i «Derhjemme», lave regler og tjekke, at ingen række i «Derhjemme» er tabt. «Eller»-linjer godtages i kontrollen.
- Script: `supabase/rettelser/flytning-2026-11-14.js` (valgene står øverst).
- Målt live: 372 linjer, 0 uden vare. 84 rækker i «Derhjemme» før og efter. «Gendan» giver de samme data som før, og «Gendan» igen de samme som efter.

## 2.14.0 · Styr på ingredienser, fase 2: læsning på id
Data er uændrede. Appen sammenligner nu varer på id fra kataloget i stedet for tekst.
- **Navnet kommer fra kataloget** (`Katalog.navn`). Kopien på linjen bruges kun, hvis kataloget ikke er hentet.
- **Én fælles regel** (`Katalog.opfyldt`) afgør, om en linje er opfyldt. Bruges af «Hvad kan jeg lave?», madplanen, «træk fra» og søgningen. Et fællesnavn er opfyldt af en af sine varianter. En «eller»-linje (`eller: [id, …]`) er opfyldt af én af varerne.
- **Strengere:** «løg» derhjemme dækker ikke længere rødløg, og «ost» ikke flødeost. Regler kan lægges til senere (fase 4).
- Søgningen bruger kataloget og går begge veje mellem fællesnavn og varianter (`Katalog.soegeord`).
- Målt: alle 30 opskrifter viser samme tekst før og efter. Ikke prøvet uden net.

## 2.13.0 · Styr på ingredienser, fase 1: grundlag
Intet ændres på skærmen. Grundlaget for, at en ingrediens hedder ét og er den samme overalt (plan: `claude/opdatering-ingredienser-plan.md`).
- **Regler** (`ingrediens_regler`): «skrevet tekst → resultat». Slags: `vare` (alias eller vare med tilberedning), `del`, `eller`, `slet`. En tekst kan kun stå ét sted: som regel eller som navn på en ingrediens (tjekkes i databasen, også når to enheder gemmer samtidig). Regler ændres kun gennem `ingrediens_regel_gem` og `ingrediens_regel_slet`, som tjekker version, så den anden enheds ændring ses først.
- **Fællesnavne:** `ingredienser.faelles_id` peger fra en variant («frisk timian») til fællesnavnet («timian»). Ét niveau. Et fællesnavn kan ikke stå i «Derhjemme».
- **Én vej til nye ingredienser:** `ingrediens_opret` (alt eller intet, afviser navne, der findes som navn eller regel). Appen bruger den først fra fase 5.
- **Kopi og gendan** tager regler og fællesnavne med. `ingrediens_ret` flytter regler og varianter med ved sammenlægning, og en ingrediens i en regel kan ikke slettes.
- **`Katalog.laes`:** læser et navn som kendt, tæt på (ental og flertal, ét bogstav fra, delt eller samlet ord, accenter), flere eller ukendt, og giver lignende navne til spørgsmålet. Bruges først fra fase 5.
- Målt mod de 591 navne fra før 14. nov. Se `claude/opdatering-ingredienser-1-status.md` i projektet.

## 2.12.0 · Grydelil er enten i gang eller der ikke
- **Ingen hvileplads:** Grydelil står ikke længere ved siden af ?-knappen. Enten er han i gang (tur, tip eller besked), eller også er han der ikke, og kun ?-knappen står.
- **?-knappen:** Grydelil letter som en raket direkte ud af hjørnet og op til første trin i gennemgangen. Bolden (?) bliver sparket væk, når han letter. Ét tryk på ? startes kun, når han ikke er i gang.
- **Tips og beskeder:** han flyver ind som en raket (ca. 0,5 s), siger det, og flyver tilbage til hjørnet. Det gælder også velkomsten og «Gemt!». Tips virker også, når hjælperen er slået fra under Indstillinger.
- **Sideskift:** alt, der er i gang (flyvning, tur, arm, bold, besked), stoppes og nulstilles, så Grydelil og ? står rigtigt. Undtagelse: en «Gemt!»-besked, der står, lige før siden skifter.
- **Krydset** sender Grydelil væk i stedet for at slå ham fra. «Vis hjælperen» under Indstillinger slår ham og ?-knappen til og fra.
- Hjælperens glæde uden tekst (efter stjerner og hjemmeliste) er fjernet, fordi han ikke står der.
- Ikke prøvet på iPhone eller iPad.

## 2.11.1 · Grydelil flyver ind og rammer bolden
- **?-knappen:** Grydelil kommer flyvende (med en salto) fra det nederste hjørne, rammer knappen, så den flyver ud af skærmen, og lander på sin plads. Så starter turen.
- **Slut på turen:** efter hoppet ud af skærmen rækker en arm med en hånd ind og sænker ?-knappen på plads, slipper og trækker sig tilbage.
- **Tips med skjult hjælper:** Grydelil flyver op fra hjørnet (0,23 s) og ned igen (0,19 s).
- Hjørnet er det, Grydelil bor i: til højre på telefon, til venstre ved sidebjælken (så flyver bolden ud til venstre).
- Med «reducer bevægelse» springes alt over. Ikke prøvet på iPhone eller iPad.

## 2.11.0 · Tips kun hos hjælperen, og ny animation til ?
- **Tips:** et blåt ord forklares kun af Grydelil. Tekstfeltet under ordet er væk, og «Tips til retten» står ikke længere nederst i opskriften. Et tryk mere på samme ord lukker forklaringen.
- **Tips-listen** viser «Bruges i:» med alle opskrifter, hvor tippets navn står i et trin, samt den opskrift, tippet er valgt til (`tipsOpskrifter` i `app.js`).
- **Hurtig forklaring:** teksten står der med det samme (ingen skrivning bogstav for bogstav), og boble og arm er hurtige (ca. 0,1 s). Er hjælperen skjult, kigger Grydelil forbi ved ?-knappen, forklarer og forsvinder igen (`gaest` i `hjaelper.js`).
- **?-knappen:** Grydelil hopper op og kaster knappen væk som en bold og går så direkte til første trin i gennemgangen. Uden gennemgang på siden siger han hej.
- **Slut på gennemgangen:** Grydelil hopper ud af skærmen og sætter ?-knappen tilbage (den falder på plads). Han er så skjult, som hvis man havde trykket på krydset. «Vis hjælperen» under Indstillinger henter ham frem uden animation.
- Med «reducer bevægelse» springes kast, hop og fald over.
- Ikke prøvet på iPhone eller iPad. Testet i headless Chrome (390 px) med mock-data.

## 2.10.1 · Import: overskrifter i trin fra hjemmesider
- Mellemoverskrifter på hjemmesider bliver `overskrift` på det første trin under dem (kort linje uden punktum i teksten, eller en `HowToSection` i sidens JSON-LD). Står der kun én overskrift, og den står først, udelades den.
- Sider med JSON-LD får nu også kategori (første mærke), køkken (første ord, «Grækenland» bliver «Græsk»), sværhed (skøn) og kortere navn («Broccolisalat – Klassisk opskrift…» bliver «Broccolisalat»). Lange trin deles i trin og deltrin som for tekst.
- Ingredienser: «1 1/2 dl», «1 - 2 stk.», «ds.» og «Saften af ½ citron» læses rigtigt. En lang bisætning efter komma er ikke forberedelse og fjernes.
- **Funktionen `hent-opskrift` er ændret** (sender `# Navn` før trinene i en `HowToSection`). Den skal lægges ind i Supabase igen. Appen virker også uden, men så mangler overskrifterne på sider med JSON-LD.
- Testet uden for appen mod 26 gemte sider (16 tekstsider og 10 JSON-LD-sider): ingen anmærkninger i tjekket.

## 2.10.0 · Overskrifter i trin
- Trin kan deles op med overskrifter, fx «Kødboller», «Sovs» og «Servering». En overskrift gælder for trinnet under den og de næste, til der kommer en ny.
- **Opskriften:** overskriften står over sin gruppe af trin. Numrene fortsætter hele vejen (1, 2, 3 ...). **Trin for trin:** overskriften står lille over trinnet, og «Trin 3 af 5» tæller kun trin. **Tilpas:** knappen «overskrift» på et trin sætter en overskrift over det (samme knap som ved ingredienser). På smal skærm har trinnets knapper en linje for sig.
- **Valg:** ingen ny kolonne. Overskriften gemmes som en linje `# Sovs` i `fremgangsmaade`, og trinnet får `g` i `trinAf` (som `{ g }` ved ingredienser). Overskrifter er ikke trin, så billeder, nummerering og «Trin x af y» er uændrede. Gamle opskrifter virker uden ændring.
- «Tilføj med Claude» og «Opdater med Claude» beder nu om «overskrift» på første trin i hver del. Hjemmesideimporten er uændret (den laver stadig trin med deltrin ud af overskrifter).
- Ikke prøvet på iPhone eller med skærmlæser. Trin med en overskrift uden trin under sig mister overskriften ved «Gem».

## 2.9.3 · Lange trin deles i deltrin
- Et trin med flere sætninger (fra en hjemmeside) bliver til et trin med første sætning som tekst og resten som deltrin. Under en overskrift bliver hver sætning et deltrin. Trin med én sætning er uændrede.

## 2.9.2 · Bedre læsning af opskrifter fra hjemmesider
- `tekstTilOpskrift` læser nu også kategori, køkken og sværhed (mærkerne over opskriften, ellers rettens navn; sværhed er et skøn), navn fra sidens egen overskrift, tid fra «Tid i alt» og antal fra «Antal».
- Overskrifter i ingredienslisten («Til servering») bliver grupper. Overskrifter i fremgangsmåden («Mangosalsa») bliver trin med deltrin. «1 ½ kg» læses som 1.5, «salt og friskkværnet peber» bliver to linjer, og parenteser fjernes.
- Testet uden for appen mod 16 gemte sider fra valdemarsro.dk (funktionen og appens egen kode kørt i Node). 13 af 16 uden anmærkninger. Ingen sider har JSON-LD, så alle går gennem tekstlæseren. Funktionen `hent-opskrift` er uændret, så den skal ikke lægges ind i Supabase igen.

## 2.9.1 · Søgevalg inde i søgefeltet
- Begge / Navn / Ingredienser sidder nu inde i søgefeltets ramme, nederst, som plus og minus i ingredienslisten (`.soegblok`, 96 px højde). Før var de en separat strimmel under feltet.

## 2.9.0 · Mærker på opskrifter, kameraknap og søgeblok
- **Mærke på opskrifter** (`kilde`: `egen` eller `importeret`, `supabase/kilde.sql`, kørt i Supabase). «Importér opskrift» gemmer som importeret, formularen som min egen. Øverst i formularen (også ved Tilpas) kan det skiftes. Mærket står blandt kategori og køkken på opskriften. Alle gamle opskrifter blev «min egen».
- **«Mine egne»** over søgefeltet: tændt = kun egne, slukket = alle. Tændt som standard, hver gang listen åbnes, medmindre man slår «Vis kun mine egne opskrifter som standard» fra under Indstillinger (`egneStandard`). Mærket vises i rækken, når alle vises.
- **Billeder** hører nu til under Navn i formularen. Tilføj er en rund kameraknap uden tekst; den åbner et valg: «Tag billede» eller «Vælg fra enheden». Sektionen ligger inde i formularen, men Fortryd og Gentag rører den ikke (`#bil-ed` springes over i `navTilpas`).
- **Søgefeltet og Begge / Navn / Ingredienser** er ét sammenhængende felt (`.soegblok`).
- Beslutning: kolonnen er `text` med `check`, ikke en enum, så en ny værdi kan tilføjes uden at ændre typen.
- Ikke prøvet: iPhone (kamera og filvalg), skærmlæser.

## 2.8.1 · Import fra hjemmeside uden JSON-LD
- `tekstTilOpskrift`: trinene stopper ved sidens knapper, tips, forslag og kommentarer (fx «Føj til indkøbsseddel», «Tip til opskriften»). Navnet tages fra sidens titel (uden « | Sidenavn»), og menu- og tilbudslinjer som «Tilmeld Premium» springes over. Testet med valdemarsro.dk/kyllingefrikadeller: 9 ingredienser og 3 trin i stedet for en side fuld af uvedkommende tekst.

## 2.8.0 · Importér opskrift, knapper under skrivefelter og bjælkens animation
- **«Importér opskrift»** erstatter «Tilføj med Claude» og «Importér links» (`#/import`, `linkimport.js`). Ét felt: sæt et eller flere links ind, sæt teksten fra en side ind, eller skriv selv. Mere end 40 tegn ud over links læses som tekst.
- **Tekst læses i appen** (`LinkImport.tekstTilOpskrift`): navnet øverst, «Ingredienser» og «Sådan gør du» (eller de engelske ord) deler teksten. Uden overskrifter er linjer med tal forrest ingredienser. En linje med kolon til sidst er en gruppe («Sovs:»). Opskriften gemmes og åbnes, så den kan tjekkes.
- **Funktionen `hent-opskrift`:** sender billedets adresse med, sender sidens tekst, når der ikke er JSON-LD, læser teksten under opslag på TikTok (oEmbed), Instagram og Facebook (forhåndsvisningens tekst), og henter et billede for appen (`{ billede }`, kun billeder, højst 8 MB). Skal lægges ind i Supabase igen.
- **Billede fra hjemmesider** gemmes som forside (`Billeder.fraFil`). Fejler billedet, er opskriften stadig gemt («uden billede»). Ikke fra sociale medier.
- **Sæt ind, Fortryd og Ryd** (`feltKnapper` i `app.js`): alle tre står der altid, er 32 px høje og kan ikke flyttes i Designer (tekst, størrelse og farve kan stadig ændres). Fortryd er slået fra, til der er noget at fortryde, og tager også «Sæt ind» tilbage. Ingen af dem åbner tastaturet.
- **Navigationsbjælken:** når knapperne skifter (normal, Tilpas, Designer), hopper de nye ind én efter én (0,3 s), og det valgte ikon vipper kort. Ved reduceret bevægelse sker skiftet uden bevægelse.
- Fjernet: siden «Tilføj med Claude» for opskrifter, `kopierBesked`, `gemImport` og «Importér»-menuen. «Opdater med Claude» og «Tilføj tips med Claude» er uændrede.
- Beslutning: tekst læses med faste regler, ikke med en AI, så der ikke skal en nøgle ind. Står opskriften kun i en video, kan den ikke hentes.
- Beslutning: de nye knapper har nye id'er (`importer-…`), så gamle placeringer fra Designer ikke følger med.

## 2.7.0 · Designer: alle tekster, popupvinduer, tabeller og farver med rolle (opdatering 4d-2)
- **Alle faste tekster kan vælges:** også mellemoverskrifter, navne over felter, punkter i vejledninger, tabelhoveder og teksterne i appens popupvinduer. Data kan ikke ændres: navne, beskeder med «», fejlbeskeder, opskriftens linjer og tekster med et felt inde i sig.
- **Tekster, appen selv skifter** (fx en status), skrives ikke længere tilbage til den første tekst. Kun en tekst, du har ændret i Designer, sættes ind.
- **Feltfarve på alle felter:** også overskrifter og tekster (runde hjørner, teksten står stadig på nettet), kort, tællere og bjælker.
- **Popupvinduer:** mens Designer er slået til, står bjælken over vinduet, så Designer kan sættes på pause og i gang igen. Tryk på en tekst i vinduet: vinduet gemmes væk, mens feltet tilpasses, og kommer igen bagefter. Tekst og farver kan ændres, men felter i vinduer flyttes ikke. Id'et er `vindue:<overskrift>|<tekst>`. «Tilføj» er skjult, mens et vindue er åbent.
- **Tabeller** (`data-tpid` `ing-tabel` og `iv-tabel`): tekststørrelse, tekstfarve og feltfarve. Tabelhoveder kan ændres.
- **Ny knap til et popupvindue:** «Tilføj» → «Knap» → «Hvor fører knappen hen?» → «Et popupvindue», med overskrift og tekst (en tom linje = nyt afsnit). Gemmes i `objekter` som `link: 'popup'` og `indhold` (JSON). Knappens vindue tilpasses på knappen.
- **Farver vises med rolle:** «Grøn = Gem», «Lysegrøn = Salat» osv., i grupperne Handlinger, Kategorier og Uden fast betydning. De nye feltfarver bruger appens roller (`--gem`, `--kat-salat` …) med tekst fra `--paa-…`, så de følger temaet og har kontrast som rollerne.
- Ældre feltfarver vises som før. `smoer` og `rod` vises som «Gul = Tilpas» og «Rød = Slet» i Designer og gemmes som rollen, næste gang feltet gemmes (i mørkt tema er rollens gule lysere end den gamle).
- Beslutning: felter i vinduer flyttes ikke (sidebyggeren arbejder kun i siden).
- Kopi af `objekter` (50 rækker) før ændringen: `madplan`, række `kopi-objekter-4d2`. Slettes, når Rasmus har sagt god for 2.7.0.

## 2.6.0 · Billeder (opdatering 4e)
- **Flere billeder pr. opskrift.** Ét er forsiden (stjernen «Forside» i formularen). Forsiden vises øverst på opskriften og som lille billede foran navnet i listen. De andre billeder af hele retten står i en række under forsiden. Tryk på et billede for at se det stort.
- **Billeder på trin.** Ved hvert billede vælges «Hører til»: hele retten eller et trin. Trinnets billeder står under trinnet på opskriften og over teksten, når man laver retten trin for trin. Flyttes eller rettes trinnene, følger billedet med (trinnets tekst huskes).
- **Kamera og bibliotek.** «Tag billede» åbner kameraet, «Vælg billeder» åbner biblioteket (flere ad gangen).
- **Gøres mindre i appen** (`billeder.js`): JPEG, højst 1600 px på den lange led (kvalitet 80 %), og en lille udgave på 400 px til listen. Drejning fra telefonen rettes. Bliver en fil over 1 MB (lagerets grænse), sænkes kvaliteten og målene, til den passer.
- **Sendes ved «Gem».** «Annuller» kaster nye billeder væk. Slettede billeder slettes først ved «Gem». Går sendingen galt, er opskriften gemt, og «Gem» prøves igen (nye billeder sendes, intet bliver lavet to gange).
- **Sletning.** En opskrift slettes først efter, at filerne er væk fra lageret (tjekket med en liste bagefter). Fejler det, er intet slettet.
- **Værkstedet → Billeder → «Tjek lageret»:** antal billeder og filer, plads i alt, og filer uden opskrift (efter en afbrudt «Gem»), som kan slettes.
- **Kræver én SQL-kørsel:** `supabase/billeder.sql` (tabellen `opskrift_billeder`, lageret `opskrift-billeder`: offentligt, kun JPEG, højst 1 MB pr. fil, åbne regler som resten af appen). Før den er kørt, virker appen som før, og «Gem» med billeder giver en fejlbesked.
- Service workeren gemmer ikke billeder (browserens egen cache bruges), så lageret på enheden ikke vokser.
- **Ikke med:** billederne er ikke med i «Hent sikkerhedskopi» (kun tekst og tal).

## 2.5.0 · Ingredienser som rene data og Ingrediensværktøjet (opdatering 4c)
- **En ingrediens er kun selve varen.** Hver linje i en opskrift har nu `id` (ingrediensens id i kataloget) og `f` (forberedelse) ved siden af mængde, enhed og navn. Den vises med komma: «2 løg, finthakket». Ingen ny tabel: linjerne ligger stadig i `opskrifter.ingredienser`.
- **Ved «Gem»** (formularen, «Tilføj med Claude», links og «Opdater med Claude») lægges ingredienserne i kataloget først, og linjen får id og navn derfra (`Katalog.knyt`). «finthakket løg» bliver til «løg» med forberedelsen «finthakket» (`delIng`). I formularen skrives forberedelsen efter et komma. Beskeden til Claude beder om feltet «forberedelse».
- **Nyt: Ingrediensværktøjet** i Værkstedet (`ingvaerktoej.js`, `#/vaerksted/ingredienser`): kopiér listen til Claude, sæt rettelserne ind, se forhåndsvisningen (lægges sammen, nyt navn, slettes, nye, linjer før og efter), afgør tvivl med Ja eller Nej, og gem. To ingredienser med samme navn lægges sammen, og «Derhjemme» flytter med.
- **Alt eller intet.** Rettelsen regnes ud i appen (`beregn`) og køres som én databasefunktion, `ingrediens_ret`, der først gemmer en kopi i `ingrediens_backup`. Fejler noget, er intet ændret. Funktionen stopper også, hvis en linje ikke peger på en ingrediens, eller hvis kataloget er ændret siden forhåndsvisningen.
- **Sikkerhedskopier** står nederst i værktøjet: «Gendan» (gemmer først det nuværende som en ny kopi) og «Slet kopien».
- **«Sortér og ret med Claude»** bruger nu samme funktion, så opskrifternes linjer følger med, når et navn rettes eller to ingredienser lægges sammen. Før kunne en sammenlægning stoppe halvvejs.
- Nye enheder i linjer: stængel, stængler, knivspids og shot. «finthakkede» og «grofthakkede» regnes som tilberedning.
- **Kræver én SQL-kørsel:** `supabase/ingredienser.sql` (kun tilføjelser, kan køres flere gange).
- Rettelserne til det nuværende katalog ligger i `supabase/rettelser/ingredienser-2026-11-13.json`.
- Testet: SQL i lokal Postgres 16 (ret, gendan sammenlignet med før på alle rækker, tilbagerulning ved fejl, kørt som anon). Headless med mock-Supabase, 390 px lyst og 1180 px mørkt: låst uden kode, eksport, fejl, tvivl, gem, gendan, formular, import og «Sortér og ret». Appens egen pakke er kørt mod Postgres. Ikke prøvet på iPhone, og skærmlæser er ikke testet.

## 2.4.1 · Skift kode
- Under «Lås» i Værkstedet står nu «Skift kode»: nuværende kode, ny kode to gange. Den nuværende kode tjekkes først og tæller med i ventetiden ved forkerte forsøg. Det nye hash erstatter det gamle i `madplan`.
- Glemt kode: slet stadig rækken `vaerksted-kode` i `madplan` i Supabase.

## 2.4.0 · Værkstedet med kode (opdatering 4d-1)
- **Nyt: Værkstedet** (`vaerksted.js`, `#/vaerksted`). Under Indstillinger står nu «Åbn Værkstedet». Her ligger Designer-afsnittet (Åbn Designer, tippet, nulstil tekster, vinduets højde), flyttet fra Indstillinger med uændrede `data-tpid`.
- **Koden er en spærring mod uheld, ikke sikkerhed.** Første gang vælger man koden i appen (mindst 4 tegn, skrives to gange). Kun et saltet hash (PBKDF2, SHA-256, 200.000 runder) ligger i Supabase, i tabellen `madplan` på rækken `vaerksted-kode`. Koden står ikke i repoet. Ingen SQL-kørsel er nødvendig.
- **Låst:** oplåsningen ligger i `sessionStorage`, så Værkstedet er låst igen, når appen er lukket. Er Designer tændt uden oplåsning, slukkes den ved start.
- **«Lås ikke Værkstedet på denne enhed»** (`localStorage`): Værkstedet er åbent uden kode. **«Lås nu»** låser og slår «Lås ikke» fra. **«Behold Designer»** kan kun slås til, når «Lås ikke» er til. Er den til, bliver Designer tændt, også efter «Lås nu». Slås «Lås ikke» fra, slås «Behold» også fra.
- **Forkert kode:** efter tre forsøg ventetid på 30 sekunder, derefter dobbelt så lang (højst 10 minutter). Ventetiden ligger på enheden og kan omgås, så den er kun en spærring mod uheld.
- **Fejl** vises som tekst øverst og ved feltet, og fokus flyttes til feltet (`formularer-og-input`). Koden kan indsættes og vises.
- Glemt kode: slet rækken `vaerksted-kode` i `madplan` (Supabase), så kan en ny vælges. Ingen «Skift kode» endnu.
- Testet (headless, mock-Supabase, 390 px): opret kode, for kort og ikke ens, genåbning låst, tre forkerte forsøg og ventetid, husket enhed, «Lås nu» med og uden «Behold Designer», ingen JS-fejl. Koden findes ikke i det, der sendes til databasen. Ikke prøvet på iPhone.

## 2.3.1 · Designer-knappen siger, hvad der sker, og bjælkens farvede knapper ligner de andre knapper
- Designer-knappen viser nu tilstanden i ord: «Designer er i gang» (palet) og «Designer holder pause» (pauseikon). Før sagde teksten, hvad et tryk gjorde, og det var svært at forstå (Rasmus). Hvad et tryk gør, står i `aria-label` og `title`.
- Gem, Tilføj tip og Annuller i bjælken har samme flade, kant, skygge og lysskær som de samme knapper i siden. Teksten står stadig under ikonet.
- Valg af kategori eller køkken med forslagsknapperne tæller nu som en ændring, som Fortryd kan tage tilbage.
- Testet (headless, 390 px): vælg kategori, ny linje med tekst og fjern en linje. Fortryd tager de tre ændringer tilbage én ad gangen, og Gentag lægger dem på igen. Retur laver stadig en ny linje efter Fortryd.

## 2.3.0 · Navigationsbjælkens fire tilstande og to ruder med Luk (opdatering 4b)
- **Bjælken skifter efter, hvad man gør.** Normal: navigationen. **Tilpas** (formularen til en opskrift eller et tip): Fortryd, Gentag, Gem (grøn), Tilføj tip (blåbær, kun opskrifter) og Annuller (melgrå). De stod før i siden («Annuller» øverst, «Tilføj tip» fast foroven, «Gem» nederst) og er flyttet, så der kun er ét af hver. **Designer i gang:** Fortryd, Gentag, Tilføj og Designer-knappen («Sæt på pause») i stedet for navigationen. **Designer på pause:** navigationen og Designer-knappen med pauseikon («Fortsæt Designer»).
- **Fortryd og Gentag i formularen** er nye: ét skridt pr. pause i skrivningen (0,7 s) eller pr. tilføjet eller fjernet linje, højst 50.
- Designerens Fortryd, Gentag og «Tilføj felt» svævede før over siden. Nu står de i bjælken, også på Mac (sidebjælken) og på trin for trin-siden.
- Alle knapper i bjælken har ikon og lille tekst, også Fortryd og Gentag (bjælkens egen regel). De runde knapper i siderne er stadig uden tekst.
- Telefon på langs: bjælken står i siden og bliver nu hængende foroven, mens formularen eller Designer er åben, så Gem ikke ruller væk.
- **To ruder:** På den store side til højre er «Tilbage» blevet til **Luk** (×, viser listen alene). Ved siden af er **Fuld skærm**, der skjuler listen. I fuld skærm står Luk stadig, og knappen bliver til «Vis listen igen». Fuld skærm glemmes, når opskriften lukkes. Siden «Hvad kan jeg lave?» i to ruder har stadig Tilbage, fordi den ikke er en åbnet ting.
- Indstillingen «Vis to ruder» ses kun på skærme, der er brede nok (mindst 1024 px).
- Nye ikoner: plus, annuller (cirkel med streg), designer (palet), fuld og lille skærm.
- Målt (headless, mock-data): 390 px: fem knapper à 70 × 56 px uden overlap. Med Designer på pause i formularen: seks à 58 × 56 px. 1440 px (sidebjælke) og 1180 px (iPad på langs): ingen JS-fejl.

## 2.2.3 · Samme handling, samme form (kriterie 2 færdigt)
- «Fjern» fra en liste (ingredienslinjer, «Hvad har du derhjemme?», gennemgangen) har nu et minus-ikon på melgrå flade. Før var det ×, som også betyder Luk.
- «Nulstil plads» i Designer er melgrå som al anden Nulstil.
- Knappen nederst i «Tjek ingredienserne» er kun grøn (Gem), når den gemmer noget. Står der «Færdig», er den en almindelig hovedknap.
- Designerens gemte feltfarver blev fjernet i 2.2.1, så rollernes farver gælder overalt.

## 2.2.2 · Gulerod til hovedknapperne, «Tilføj tip» i blåbær
- `--hovedhandling` er nu gulerod i stedet for blæk (Rasmus' valg C): lys `#b4530c` med hvid tekst (5,0:1, kant 4,9:1), mørk `#f5a25a` med mørk tekst (8,5:1, kant 8,0:1). Gælder «Lav retten», «+ Ny opskrift», «Generer ny madplan», «Start», «Næste» m.fl. Den skilles nu også fra «valgt» (blæk).
- «Tilføj tip» bruger `hjaelp` (blåbær): et tip forklarer et ord, og knappen skilles fra den gule «Tilpas» ved siden af.
- Forbehold: gulerod og tomatrød (Slet) ligger tæt ved rød-grøn farveblindhed. Teksten og skraldespanden bærer forskellen, og Slet står aldrig ved siden af en hovedknap.

## 2.2.1 · «Annuller» skiller sig ud fra glasknapperne
- Melgrå «Annuller» lignede en almindelig glasknap. Nu er fladen fast og tydeligt mørkere: havremel `#d1c7ad` med kant `#6e6757` i lyst tema (tekst 6,8:1, kant 5,5:1) og mellemgrå `#8d95b3` med mørk tekst i mørkt tema (tekst 6,1:1, kant 5,5:1).
- Designerens gamle feltfarver er fjernet fra `objekter` (13. nov., efter Rasmus' ja), så knapperne viser rollernes farver. Kun `baggrund` (og `farve: hvid`, hvor den hørte til baggrunden) er sat til tom. Placeringer er urørte. Før: `forside|hvad-kan-jeg-lave` hvid/indigo, `gem` mynte, `opskrifter/:id/lav|start` mynte, `luk` rod, `madplan` smoer, `mp-udskift` rod, `mp-vaelg-ret` mynte, `mere|nulstil-alle-tekster` glas, `tip-rediger` hvid/smoer, `tip-slet` rod.

## 2.2.0 · Farver med betydning, ens knapper, «Tilpas» og «Designer» (opdatering 4a-3)
- **Farver i to lag** øverst i `style.css`: rå farver (`--raa-…`, kun i `:root` og det mørke tema) og roller, som komponenter bruger. Handlinger: `--gem` (æblegrøn), `--tilpas` (smørgul), `--slet` (tomatrød), `--annuller` (melgrå), `--hjaelp` (blåbærblå), `--hovedhandling` (blæk). Hver har `--paa-…` (tekst) og `…-kant`. Kategorier: `--kat-hovedret`, `-forret`, `-salat`, `-dessert`, `-tilbehoer`, `-drikke` og `-andet` (egne kategorier). Værdierne er fra farvelisten i 4a-1.
- **Knapper efter rolle:** klasserne `gem`, `hoved`, `slet`, `annuller`, `tilpas`, `hjaelp` på `.knap` (erstatter `primaer`, `gron`, `fare`). Rød betyder kun, at noget går tabt (Slet, Ryd). Slet har skraldespand og tingens navn («Slet opskriften»). Fjern og Nulstil er melgrå. Melgrå har 2 px kant, og en deaktiveret knap er bleg med stiplet kant, så de ikke ligner hinanden.
- **Runde knapper:** Tilbage er rund med ‹ (`Ikoner.tilbage`), Luk er rund med ×, Fortryd og Gentag er runde med de buede pile fra 4a-1 (`Ikoner.rund`), og «Vis hjælper» er rund med ?. Alle har `aria-label` og er 44 px (fylder én række i nettet). «‹ Annuller» øverst i formularen hedder nu «Annuller».
- «Luk» ved siden af «Gem» i vinduer hedder nu «Annuller» (`data-tpid="annuller"`). «Opret» (ny kategori) hedder «Gem».
- **Ord:** «Rediger» hedder «Tilpas» overalt (knapper, overskrifter «Tilpas opskriften» og «Tilpas tippet», hjælpetekster). Layoutværktøjet hedder «Designer»: «Åbn Designer», «Sæt Designer på pause», «Fortsæt Designer», «Designer: feltet».
- **Kategorier ses:** kategori-mærket på opskriften, i listen (mærke + farvet streg) og på filterknapperne. Navnet står altid.
- Links er blå (`--link`), ikke røde. Fejl og ulovlige træk bruger `--advarsel`. Tælleren i «Lav retten» er blæk, fremgangslinjen `--hovedhandling`.
- Ingen løse farveværdier i komponenter i `style.css`. Undtaget: Designerens feltfarver i `tilpas.js` og reserveværdierne på indlæsningsskærmen i `index.html`.
- Gemte placeringer er bevaret: kortet med madplanens knapper har sit gamle tekst-id som `data-tpid`, og afsnittet om Designers vindueshøjde har sit gamle id. Standardplaceringen for «Tilpas» står under `rediger`.
- Beslutning: Designerens gemte feltfarver går stadig forud for rollerne (fx «Gem» i mynte, «Luk» i rød). Se status for 4a-3.

## 2.1.1 · Indlæsningsskærmen ses også, mens style.css hentes
- Rettet: `style.css` blokerede første tegning, så skærmen var tom, til den var hentet (set med 4 s forsinkelse: kun papirfarve). Nu hentes den uden at blokere (`media="print"`, til den er hentet), og app.js starter først, når den er klar (`CssKlar`), så mål i koden læses fra den rigtige CSS. Fejler hentningen, bruges siden alligevel.
- Skærmens farver er nu rollerne fra `style.css` (`--papir`, `--blaek`, `--gryde`, `--smor`) med faste reserveværdier, til filen er hentet. Før den er hentet, står teksten i systemskrift.
- Målt: opskriftssiden har de samme afvigelser fra rækker og kolonner som før 2.1.0 (390 og 1440 px). Efter den fjernede sektion står «Opdater med Claude», «Print» og «Slet» uændret.

## 2.1.0 · Indlæsningsskærm og «Vores side» fjernet (opdatering 4a-2)
- Ved start dækker en indlæsningsskærm hele siden: en gryde med damp og teksten «Åbner Kogebog…». Den står i `index.html` med egen CSS, så den ses, før resten er hentet. Den forsvinder (på 0,18 s), når startsiden er tegnet, de gemte placeringer er sat på plads, og skrifterne er klar, højst 3 sekunder efter. Derfor ses hverken «Henter…», tomme felter eller felter, der hopper på plads.
- Går det langsomt (8 sekunder), står der «Det tager længere end ventet. Tjek, at du har internet.» med knappen «Prøv igen».
- Med reduceret bevægelse står gryden stille, og skærmen skifter uden toning.
- «Vores side» er fjernet fra opskrifterne: lærredet, figurerne og billedknapperne. `laerred.js`, Konva (CDN), CSS, de syv figur-ikoner (`hjerte`, `tomat`, `ost`, `baguette`, `aeg`, `cupcake`, `tommel`) og `Ikoner.billede` er slettet. `laerred` er også taget ud af «Sikkerhedskopi» under Indstillinger. Kamera-ikonet er beholdt til billederne i 4e.
- Tabellen `laerred` er slettet i Supabase (13. nov., efter Rasmus' godkendelse). Den havde 0 rækker, så der er ingen kopi. Ingen rækker i `objekter`/`tilpasning` hørte til «Vores side». Kolonnerne var `id uuid`, `opskrift_id uuid`, `slags`, `indhold`, `x`, `y`, `skala`, `rotation`, `oprettet`, med adgangsreglen `alle_kan_alt`.
- Beslutning: indlæsningsskærmen venter på hele den første side (ikke kun skelettet), fordi sider som opskriften viser «Henter…», til data er hentet.
- Beslutning: ingen mindste visningstid. Den toner først ind efter 0,2 s, så en hurtig start ikke blinker.
- `Tilpas.klar()` er ny (den første hentning af placeringer), og app.js venter på den.

## 2.0.3 · Knapper i tips og plus/minus
- Tips: «Rediger» og «Slet» står små og side om side nederst i kortet. De har egne id'er (`tip-rediger`, `tip-slet`), så de ikke længere følger opskriftens «Rediger» (som står øverst til højre) og «Slet».
- Plus og minus er én pille af glas med −, tallet og + inde i (32 px, på linjerne). Gælder alle steder: portioner, «Du mangler lidt», Madplan og Indstillinger.
- Plus og minus under Indstillinger kan tilpasses: hele pillen kan flyttes, og −, tallet og + kan få farve hver for sig, som på Madplan.

## 2.0.2 · Fortryd rydder også i «objekter»
- Tabellen «objekter» er oprettet og i brug: appen gemmer der (tjekket live).
- Rettet: «Fortryd» efter en flytning ryddede ikke pladsen i tabellen, så den kom igen efter genindlæsning. Nu sendes alle kolonner, også de tomme.

## 2.0.1 · Tabellen «objekter»
- `supabase/objekter.sql` opretter tabellen og kopierer felterne fra «tilpasning» (`obj|…`) over i den. Rækkerne i «tilpasning» bliver liggende.
- Findes «objekter», læser appen kun felterne derfra. Ellers kunne et felt, der var fjernet i «objekter», komme igen fra den gamle kopi.
- Git-tags `v1.0.0` til `v2.0.0` er lavet, men kunne ikke skubbes fra sessionen.

## 2.0.0 · Sidebygger, fase 5: de gamle placeringer er regnet om
- Første gang en side vises på en smal (iPhone) og en bred skærm (iPad, Mac), regnes dine gamle pixelplaceringer om til rækkefølge og kant: der, hvor feltet står (efter beskyttelsen mod overlap), bliver dets nye plads. Tekst, størrelse og farver følger med. Placeringer, der gav overlap eller sendte et felt ud af skærmen, bliver til feltets egen plads.
- Felter, der er låst på skærmen, beholder deres forskydning.
- Tabellen «tilpasning» røres ikke. Sikkerhedskopi før omregningen: `supabase/sikkerhedskopi/tilpasning-2026-11-13.json` og `.sql` (lægger den tilbage).
- Beslutning: Omregningen sker i appen, når siden vises, og ikke én gang for alle i databasen. Pladsen afhænger af sidens opbygning og skærmens bredde, og den kendes kun, når siden er tegnet.
- Beslutning: Gamle nøgler til felter, der ikke findes mere (`mp-dagfelt-…`, `kort:…`), regnes ikke om og bliver liggende i «tilpasning».

## 1.10.0 · Sidebygger, fase 4: opskriften som beholder
- Opskriftens dele er datafelter: titel, mærker, beskrivelse, ingredienser, trin, «Hvordan smagte det?», tips og «Vores side». Når du tilpasser, kan de flyttes (også ingredienser og trin ud af de to kolonner), få ramme og farve. Teksten kommer altid fra opskriften og kan ikke ændres her.
- Linjelængde: løbende tekst i opskriften og trin for trin er højst 640 px (40 kolonner, ca. 70 tegn), så linjerne ikke bliver for lange på iPad og Mac.
- `CLAUDE.md` og skabelonen er opdateret: opskriftens dele kan tilpasses, felter flyttes i rækkefølge, lister har skabelon, og Grydelil peger på nøgler.

## 1.9.0 · Sidebygger, fase 3: flyt, tilføj og slet
- Felter flyttes i rækkefølge i stedet for med pixels: «↑ Flyt op», «↓ Flyt ned», «Smallere», «Bredere» (tredjedel, halv, hel, i hele kolonner), «Til den anden side» og «Egen plads» i vinduet, når du trykker på et felt. Feltet flyttes i koden, så tastatur og skærmlæser følger med, og to felter kan aldrig ligge oven på hinanden.
- Træk: hold fingeren på et felt, så vises de steder, det kan lande, som streger. Den nærmeste er markeret med «Her». Slipper du et andet sted, bliver feltet, hvor det var. Siden ruller med mod kanten.
- To pladser pr. felt: smal (iPhone, under 744 px) og bred (iPad og Mac). Flytter du på en bred skærm, ændres kun den brede plads. Har den brede ingen plads, bruges den smalle.
- «＋ Tilføj felt» (når du tilpasser): tekst, knap (til en side i appen eller en adresse på nettet), billede (fra en adresse), afstand (1 eller 2 rækker) og beholder (en ramme). Feltet kommer øverst på det, du kan se. Dine egne felter slettes med «Slet feltet», og beskeden har «Fortryd». Appens egne felter kan skjules, men ikke slettes.
- «Med ramme»/«Uden ramme» på dine egne felter.
- Fortryd og gentag gælder også flytninger, nye og slettede felter. Fortryder du en flytning, går feltet tilbage til sin plads.
- Appen henter tilpasningerne igen, når den får fokus, og siger til, hvis en anden enhed har ændret noget.
- Tip første gang, du tilpasser. Det kan vises igen under Indstillinger («Vis tippet om tilpasning igen»).
- Animationer: et felt glider til sin nye plads på 200 ms (ikke med reduceret bevægelse).
- Beslutning: Felter, der er låst på skærmen, flyttes stadig med pixels (de svæver over siden). Alle andre bruger rækkefølgen.

## 1.8.0 · Sidebygger, fase 2: felter og skabeloner
- Ny model for felterne: et felt, du ændrer, får en række med hele sin stil (og senere sin plads) i tabellen «objekter». Findes tabellen ikke endnu, gemmes rækken i «tilpasning» under nøglen «obj|…». Dine gamle tilpasninger gælder stadig, til feltet ændres. SQL til tabellen: `supabase/objekter.sql`.
- Lister har en skabelon: overskrifterne i «Hvad har du derhjemme?», dagene på Madplan og retterne i dagene. Ændrer du én overskrift (størrelse, farve), ændres alle. «Egen farve til dette felt» giver ét felt en anden farve. Det vises med «● egen farve», når du tilpasser, og «Følg listen igen» fjerner det. Plads, størrelse og tekst følger altid listen.
- Kontrast: vælger du en tekst- og feltfarve, der er svær at læse (under 4,5:1, eller 3:1 for stor tekst), står der «Teksten er svær at læse på den farve. Prøv en mørkere.»
- Tilpasseren kører kun, når siden får nyt indhold, ikke ved beskeder, ure og Grydelil.
- Grydelil peger på felternes id (data-tpid eller tilpasserens nøgle) i stedet for CSS-klasser. Er et felt skjult eller væk, springes trinnet over.
- Beslutning: Dagene på Madplan har fået ét fælles id (`mp-dag`). Deres gamle gemte forskydninger (`mp-dagfelt-en` …) gælder ikke længere. Det var dem, der lagde Dag 1 og Dag 3 oven på hinanden.
- Beslutning: Pladsen gemmes i «objekter» (rækkefølge, kant og bredde for smal og bred skærm) og ikke i en ny kolonne `pos_bred` på «tilpasning». Så kan «pos» blive, som den er, og en ældre version af appen virker stadig.

## 1.7.1 · Opdatering 3 er færdig
- Dine gemte placeringer i tilpasseren gælder igen (`IGNORER_GEMTE = false`). En placering, der ville lægge et felt oven på et andet eller uden for skærmen, ignoreres stadig. Nu tjekkes det igen, når et felt er flyttet tilbage, så to flyttede felter (fx «Sæt ind» og «Ryd» på import) ikke kan ende oven på hinanden.
- Kontrast: dæmpet tekst i mørkt tema er lidt lysere (blyant), og «Er ikke med» på Madplan er mindre dæmpet.
- Beslutning: Gennemgangen af dine placeringer sammen med dig er erstattet af omregningen i opdatering 2 (fase 5), hvor de gamle pixelplaceringer bliver til rækkefølge og kant.

## 1.7.0 · Mac: tastatur og mus (fase 3d)
- Tastatur: Escape lukker det øverste (menu, vindue, forklaring, Grydelils boble eller rundvisning). `/` eller ⌘K (Ctrl+K) søger i opskrifterne (eller i tips, når man er der). ⌘1–5 går til Opskrifter, Tips, Hvad kan jeg lave?, Madplan og Indstillinger. I browseren tager Chrome selv ⌘1–5, så ⌥1–5 virker også.
- Trin for trin: → eller mellemrum er «Næste», ← er «Tilbage».
- Vinduer (ark): fokus flytter ind i vinduet, Tab bliver i det, og fokus kommer tilbage til knappen, man kom fra. På touch flytter fokus kun, når man bruger tastatur, så skærmtastaturet ikke dukker op af sig selv.
- Mac (bred skærm med mus): intet fast nederst over indholdet. Grydelil og «Vis hjælper» står nederst i sidebjælken, og boblen åbner mod højre. Trin for trin har knapperne i siden under trinnet.
- Beslutning: Tryk-flade på 48 px gælder kun touch (fra 1.2.0). Med mus er felterne som før.

## 1.6.1 · Gemte placeringer ignoreres under opdatering 3
- Tilpasserens gemte placeringer (tabellen «tilpasning») ignoreres, til opdatering 3 er færdig. Kun STANDARD i `tilpas.js` gælder (`IGNORER_GEMTE`). Databasen er urørt. Sæt `IGNORER_GEMTE = false`, når opdateringen er færdig.
- Madplan: valgene står i et kort (handlinger til venstre, dagvalg og tal til højre fra 744 px). Dagene står i kolonner under.
- Import-siderne er højst 704 px brede som formularerne.
- Chips har 44 px tryk-flade.

## 1.6.0 · «Hvad kan jeg lave?», madplan og formularer (fase 3c)
- «Hvad kan jeg lave?» i to ruder, når «to ruder» er slået til og skærmen er bred: det, du har derhjemme, i et kort til venstre (ruller for sig), forslagene og «Madplan» til højre. Ellers én kolonne som før, med samme rækkefølge.
- Kategorierne i ingredienslisten kan foldes sammen (tryk på navnet). Valget huskes på enheden.
- «Madplan» står øverst i højre rude og ikke længere over det første forslag.
- Madplan er uændret i opbygningen: dagene står i kolonner (1, 2 eller 3 efter bredden), og valgene står over dem. Beslutning: Valgene blev ikke samlet i et kort, fordi dine gemte placeringer i tilpasseren er målt fra de nuværende steder og ville ende forkert.
- Formularer er altid én kolonne på højst 704 px (44 kolonner). Knapper har deres egen bredde (før var «Gem» 910 px).
- «Gem» sidder ikke længere fast over indholdet, men står i flowet efter sidste felt, så den aldrig dækker kategorier eller sværhedsvalg. Beslutning: Den kan ikke længere ses uden at rulle ned på lange formularer.
- «Fjern linjen» er 44 × 44 px og har eget sted til højre i feltet (teksten kommer aldrig ind under den).
- Navne: «Fortryd» bruges kun om at fortryde en ændring, «Tilbage» om at gå et skridt tilbage og «Annuller» om at forlade en formular.

## 1.5.2 · «Tilbage» i højre rude, værktøjsknapper til højre
- Højre rude har «Tilbage» på første række. Den går til listen alene (ikke til forrige opskrift). Kommer man fra «Hvad kan jeg lave?», går den dertil som før.
- «Tilføj tip» og «Rediger» står helt til højre på samme række som «Tilbage». Standardplaceringerne er skrevet om fra pixels til «ved højre kant, afstand fra kanten» (kant 1), så de passer til alle bredder. Før lå «Tilføj tip» oven på «Tilbage» på brede skærme.
- «Tilføj tip» alene (ny opskrift) står også helt til højre (eget id `tip-alene`).
- Beslutning: Erstatter beslutningen i 1.5.1 om ingen «Luk»-knap. Pladsen på første række var optaget af de to knapper, og det er løst ved at flytte dem til højre.
- Gemte placeringer i databasen er uændrede. Har du selv flyttet knapperne, gælder dine placeringer fortsat.

## 1.5.1 · Rettelser til to ruder (fase 3b)
- To ruder vises kun, når en opskrift er valgt. Uden valgt opskrift står listen alene i fuld bredde (to kolonner fra 744 px). Søgning og filtre bevares, når man åbner en opskrift, og når man går tilbage til listen.
- Listen til venstre er et farvet kort med skygge og kant, så ruderne er tydeligt adskilt. Kortet slutter over navigationsbjælken og følger safe areas (før kunne de nederste rækker ligge bag bjælken på iPad).
- Hele opskriftens navn vises: lange navne brækker over på flere linjer i stedet for at blive klippet med «…». Rækkerne er stadig hele rækker à 32 px.
- Kategori og køkken er valgfelter i ruden (hele navnet, hele listen) i stedet for rækker af chips, der rullede ud af ruden.
- «Tilføj med Claude» og «Importér links» ligger i en «Importér»-menu i ruden, så kun «Ny opskrift» og «Importér» står før søgningen. «Tilbage» udgår i ruden (navigationen findes).
- Ruden er 352 px (før 320). Ingredienser og trin side om side kræver derfor lidt mere plads: 1154 px med touch og 1362 px med mus.
- Beslutning: Ingen «Luk»-knap i højre rude. «Opskrifter» i navigationen går til listen alene. En ekstra tilbage-knap ville ligge oven på «Tilføj tip» og «Rediger», som tilpasserens gemte placeringer lægger på første række.
- Beslutning: Valgfelter i stedet for chips i ruden, fordi 7 kategorier og 11 køkkener ikke kan stå i 328 px uden at fylde meget eller rulle ud af ruden.

## 1.5.0 · Fase 3b: opskrifter og en opskrift
- To ruder som indstilling («Vis to ruder på brede skærme» under Indstillinger). På skærme fra 1024 px står opskriftslisten til venstre og den valgte opskrift til højre. Listen ruller for sig og bliver stående, når man vælger en ny opskrift. Kan slås til og fra uden genindlæsning.
- Er ruden bred nok (ca. 720 px), står ingredienser til venstre og trin til højre i opskriften.
- Tæt opskriftsliste: to linjer pr. opskrift (navn + kategori, køkken og tid) i stedet for kort, med bogstav-overskrifter. To kolonner fra 744 px, når to ruder ikke vises. Listen er ca. 13.700 px høj på iPhone mod 31.400 før.
- «Favoritter» er et filter i listen.
- Filtre: på smalle skærme toner rækken ud i højre side, så man ser, at der er flere. Fra 744 px står de på flere linjer.
- Opskriftssiden: stjernen står ved titlen, «Vores side» er flyttet ned under stjerner og tips, og «Slet» står for sig selv nederst.
- Beslutning: To ruder er som standard slået til med mus (Mac) og fra med touch (iPad). Valget gemmes på enheden.
- Beslutning: «Vores side» er flyttet ned (stod åbent i planen). Det kan let flyttes tilbage.
- Beslutning: Ruderne laves uden container queries, fordi de ville flytte felter, der er låst på skærmen i tilpasseren. Bredden afgøres med media queries.

## 1.4.1 · Rettelser til navigationen
- iPhone på højkant: bjælken sidder lavere (tæt på hjemmestregen). iPad og iPhone på langs er uændret.
- Tilpasserens knap står i navigationen med ikon og lille tekst, når «Tilpas siden» er slået til. Den gør det samme som før (pause og tilpas igen). Krydset «Forlad tilpasseren» er fjernet. Tilpasseren slås fra under Indstillinger.
- «Mere» hedder «Indstillinger».

## 1.4.0 · Fase 3a: navigation og lav højde
- Fem destinationer med ikon og tekst: Opskrifter, Tips, Hvad kan jeg lave?, Madplan og Mere. Den aktuelle er markeret (`aria-current`).
- Bjælke nederst på telefon og tablet. Sidebjælke til venstre på brede skærme med mus (mindst 1024 px, `hover` og `pointer: fine`), med «Kogebog» som vej til forsiden. Valgt efter plads og input, ikke efter enhed.
- Lav højde (højst 520 px, telefon på langs): navigationen står øverst i siden, intet sidder fast på skærmen (heller ikke felter låst i tilpasseren og «Gem»), og Grydelil er skjult.
- Topbjælken er væk. Beskeder vises stadig øverst. «Genindlæs appen» ligger under «Mere». Forsiden nås med «Tilbage» (og «Kogebog» i sidebjælken).
- Alt, der sidder fast nederst (Grydelil, «Gem», trin for trin, tilpasserens knapper), er løftet over bjælken med `--nav-b`. Trin for trin viser ikke navigationen.
- Nyt ikon: `kalender` (Madplan).
- Beslutning: «Hvad kan jeg lave?» beholder sit fulde navn i bjælken (to linjer à 12 px), så siden og bjælken hedder det samme.

## 1.3.0 · Fase 1c: brug og tekster
- Fjern en ingrediens (og fjern en ting i «Tjek ingredienserne») viser «Fortryd» i beskeden. Beskeder står i 4 sekunder, og dem med «Fortryd» i 8.
- Fejl står, til man trykker «Luk», handler eller skifter side, har kant og knap (ikke kun farve) og siger, hvad der skete, og hvad man gør. Fejl i `tilpas.js` er ikke ændret, fordi tilpasseren er et eget system.
- Synlige navne («Antal», «Enhed», «Ingrediens») over felterne i formularen, i listen og i gennemgangen. Placeholder bruges kun til eksempler («fx 2», «fx gulerødder»).
- «Andet» og «Ikke kategoriseret» hedder nu begge «Ikke sorteret» og står i én gruppe. Databasen er uændret (kategorien hedder stadig «Andet»), og Claude bliver bedt om at skrive «Ikke sorteret». «Ret kun ikke sorterede» tager nu også ting i «Andet» med.
- «Du mangler lidt» viser «Viser 20 af 32 retter» og en «Vis flere»-knap.
- Feltet til at tilføje ingredienser står øverst på «Hvad kan jeg lave?», før resultaterne. Grydelils trin passer stadig, fordi de peger på `#hj-boks` og `#forslag-nu`.
- Tydelig fokusring (3 px, kontrast over 5:1 i begge temaer) på skrivefelter i stedet for kun en ændret kant.
- «Fortryd» betyder nu kun fortryd. Knapper, der går tilbage uden at gemme, hedder «Annuller».
- Beslutning (mængde): Mængden bruges ikke til at finde retter. En kort tekst siger det, i stedet for at ændre beregningen. Rasmus kan i stedet vælge, at mængden skal tælle med, men det er en større ændring.
- Ikke ændret: `ENH` i `hjemme.js` og `ENHEDER` i `app.js` og `parseIng` er ikke testet endnu (planen siger, de kun testes, før de kaldes fejl).

## 1.2.0 · Fase 1b: grundting
- Versionen står kun i `index.html` (`window.KOGEBOG`). Den bruges til `?v=` på filerne, til cachens navn i `sw.js` og til teksten «Version … · dato» nederst under «Mere».
- Skrifttyperne (Caveat Brush og Patrick Hand, licens OFL) ligger i `skrifter/` som `.woff2` i stedet for at komme fra Google Fonts. De har `font-display: swap` og en erstatning med samme bredde (`size-adjust`), og `sw.js` gemmer dem.
- `sw.js` sletter gamle versioners cacher, når en ny version tages i brug.
- Tryk-område på 48 px med touch: et tryk op til 8 px over eller under en lille knap rammer knappen. Kun lodret og kun, hvor trykket ikke ligger på noget andet. Med mus og tastatur er intet ændret.
- CSS-dubletter fjernet (hover på knapper, `.knap:active`, `@keyframes hjblink`). Udseendet er uændret.
- Beslutning: Tryk-området laves med JavaScript (`Tryk` i `app.js`) og ikke med `::after`, fordi knapper og tilbage-knapper har `overflow: hidden`, og deres `::before` og `::after` bruges til glans. Rækker af ingredienser og lister med tætte rækker er uændrede og afgøres i opdatering 3.
- Beslutning: Erstatningsskriften (`size-adjust` 76,5 % og 78 %) er målt mod Chalkboard SE. Telefoner uden den skrift bruger standardskriften, og så kan linjeskift afvige lidt, indtil skriften er hentet.

## 1.1.0 · Fase 1a: nettet
- Indholdet er altid et helt antal kolonner à 16 px bredt, og marginlinjen følger kolonnen.
- Kort, rækker, kategorivalg, madplanens chips og knapper står på rækker (32 px) og kolonner (16 px) på alle skærmbredder.
- Skrivefelter vokser i hele rækker.
- Gamle placeringer i tilpasseren rundes kun af på skærmen (data ændres ikke) og flyttes ind på skærmen, hvis de ellers ville ligge uden for eller oven på andre felter.
- Beslutning: Omskrivning af gemte placeringer til nettet hører til opdatering 2 (sidebygger).
