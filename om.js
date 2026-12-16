// Om Kogebogen (profiler og husstande, fase 9): vilkår, privatlivstekst, gennemsigtighed, kontakt og kilder.
// Teksterne er udkastet fra lovgivning §12, rettet til det, appen gør. Alle sider kan læses uden login (DSA art. 12, GDPR art. 13).
// Ændres vilkår eller privatlivstekst væsentligt, så skift VERSION. Så skal alle voksne acceptere igen (tjekVilkaar).
const Om = (() => {
  const VERSION = '2026-12-16'; // 16. dec.: Publicér (fase 13)
  const MAIL = 'Rasmusrefslund@outlook.dk';
  const mailLink = `<a href="mailto:${MAIL}" data-tpdata>${MAIL}</a>`;
  const ODS = 'https://digital-strategy.ec.europa.eu/en/policies/dsa-out-court-dispute-settlement';
  const DIGST = 'https://digst.dk/';
  const versionDato = new Date(VERSION + 'T12:00:00').toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' });
  const ud = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;

  // ---------- Teksterne ----------
  const KORT = `<ul class="lille" data-tpdata>
      <li>Rasmus Refslund Pedersen driver Kogebogen som privatperson og er dataansvarlig.</li>
      <li>Kogebogen gemmer din mail, dit navn og ikon, dit brugernavn, hvis du vælger et, dine indstillinger og det, du laver: opskrifter, billeder, tips, varer, madplan og indkøb.</li>
      <li>Det bruges kun til, at appen virker for dig og dem, du deler med.</li>
      <li>Din husstand ser det, du deler med husstanden. Andre ser kun det, du selv deler med dem. Ingen ser din mail.</li>
      <li>Publicerer du en opskrift, kan alle med linket læse den, også uden konto.</li>
      <li>Ingen reklamer, ingen sporing, intet salg af data. Data ligger hos Supabase i Sverige.</li>
      <li>Du kan hente dine data og slette din konto under Profil.</li>
    </ul>`;

  const PRIVATLIV = `
    <h3>Hvem er ansvarlig?</h3>
    <p class="tekst">Rasmus Refslund Pedersen, ${mailLink}. Kogebogen er en gratis app uden firma bag.</p>
    <h3>Hvad gemmes, og hvorfor?</h3>
    <ul class="sl-liste">
      <li>Mail: til login og mails om din konto.</li>
      <li>Navn og ikon: så din husstand og dine venner kan se, hvem du er. Brugernavnet er valgfrit og gør det lettere at skelne to med samme navn.</li>
      <li>Indstillinger: så appen ser ens ud på alle dine enheder.</li>
      <li>Opskrifter, billeder, tips, varer, madplan, indkøb og venner: det er selve appen.</li>
      <li>Hvornår du sidst brugte appen: så konti, ingen bruger, kan slettes. Hvilke måneder du har brugt appen, tælles til rapporten om aktive brugere. Kun antallet gemmes, når måneden er slut.</li>
      <li>Anmeldelser og klager: dit navn, din mail og det, du skriver, for at behandle dem og svare dig.</li>
      <li>Forslag til appens tips: Rasmus' svar til dig. Svaret slettes efter 90 dage.</li>
      <li>Publicerede opskrifter: hvornår du publicerede, og om dit navn skal vises.</li>
      <li>Gemte opskrifter: hvilke publicerede opskrifter du har gemt, så du kan finde dem og få besked, hvis de forsvinder.</li>
      <li>Invitationer til en husstand: hvem der inviterede hvem. De slettes, når der er svaret, eller efter 14 dage.</li>
      <li>Under 15 år: datoen for din 15-årsdag og hvem der gav samtykket og hvornår. Datoen slettes på dagen.</li>
      <li>Når Rasmus åbner en af dine opskrifter: hvornår, formålet og hans begrundelse, så du kan se det. Loggen slettes med din konto.</li>
    </ul>
    <h3>Grundlag</h3>
    <p class="tekst">Fra 15 år: aftalen om at bruge appen (GDPR art. 6, stk. 1, litra b). Under 15 år: samtykke fra en forælder (art. 6, stk. 1, litra a, og art. 8). Anmeldelser, klager og rapporten: pligterne i forordningen om digitale tjenester (art. 6, stk. 1, litra c). Når Rasmus åbner en opskrift for at rette en fejl eller hjælpe dig: interessen i, at appen virker (art. 6, stk. 1, litra f).</p>
    <h3>Hvem kan se hvad?</h3>
    <ul class="sl-liste">
      <li>Husstanden: det, du deler med husstanden.</li>
      <li>Venner og bestemte personer: kun det, du deler med dem. Importerede opskrifter deles uden billedet fra kilden.</li>
      <li>Andre brugere: dit navn, brugernavn og ikon, kun hvis du selv har slået «Kan findes ved søgning» til. Det er slået fra fra start.</li>
      <li>Alle med linket: en opskrift, du selv har publiceret, med dine egne billeder til den. Dit navn står på, medmindre du slår det fra. Den står ikke i lister eller søgninger. Du kan trække den tilbage når som helst, men det, andre har set eller gemt imens, kan ikke hentes tilbage. Børn under 15 og importerede opskrifter kan ikke publiceres. Giver du en publiceret opskrift videre, forbliver den publiceret uden navn, til den nye ejer vælger.</li>
      <li>Har nogen gemt en af dine publicerede opskrifter, ser de kun titlen og opskriften, ikke hvem du er, medmindre dit navn står på.</li>
      <li>Et tip, du foreslår til alle: Rasmus ser det, når du har foreslået det. Godkender han det, ser alle det uden dit navn.</li>
      <li>Forældre: et barn under 15 års opskrifter, også de private.</li>
      <li>Anmelder du noget, ser Rasmus dit navn og din mail. Ejeren af det, du anmelder, ser dem ikke.</li>
      <li>Rasmus kan teknisk se alt i databasen. Han åbner kun en privat opskrift, hvis du beder om hjælp til den, eller hvis en fejl ikke kan rettes på anden måde. Hver gang står i din log under Profil › Privatliv og data. Han læser ikke private opskrifter for at forbedre appen eller for at behandle en anmeldelse.</li>
    </ul>
    <h3>Hvem hjælper med at drive appen?</h3>
    <ul class="sl-liste">
      <li>Supabase: database, login og billeder. Data ligger i Sverige.</li>
      <li>Brevo: sender mails med koder og beskeder om din konto.</li>
      <li>GitHub: viser appens filer og ser din IP-adresse.</li>
      <li>Google, hvis du logger ind med Google.</li>
    </ul>
    <p class="tekst">Nogle af dem har support eller underleverandører i USA. Overførslen sker efter EU-US Data Privacy Framework og EU's standardkontrakter.</p>
    <h3>Hvor længe?</h3>
    <p class="tekst">Så længe du har din konto. En konto uden login i 24 måneder slettes. Du får en mail 30 dage før. En børnekonto på pause slettes efter 30 dage, og barnet og forældrene får en mail 7 dage før. En børnekonto, som ingen forælder har sagt ja til inden 30 dage, slettes. Navne, mails og tekst i anmeldelser og klager slettes 6 måneder efter afgørelsen. Tallene til rapporten gemmes uden navne. Sikkerhedskopier slettes efter 30 dage, så noget, du har slettet, kan findes i en kopi i op til 30 dage.</p>
    <h3>Dine rettigheder</h3>
    <p class="tekst">Du kan se, rette, hente og slette dine data i appen. Du kan gøre indsigelse og klage over behandlingen ved at skrive til ${mailLink}. Du kan også klage til ${ud('https://www.datatilsynet.dk', 'Datatilsynet')}.</p>
    <h3>Cookies</h3>
    <p class="tekst">Appen gemmer kun det, der skal til for login og dine indstillinger. Derfor er der intet cookiebanner.</p>
    <h3>Ændringer</h3>
    <p class="tekst">Ændrer teksten sig væsentligt, får du besked i appen. Version ${versionDato}.</p>`;

  const VILKAAR = `
    <ol class="sl-liste">
      <li><strong>Hvem står bag?</strong> Rasmus Refslund Pedersen, ${mailLink}. Appen er gratis og drives uden firma.</li>
      <li><strong>Hvem må bruge den?</strong> Alle. Er du under 15 år, skal en forælder godkende din konto.</li>
      <li><strong>Det må du dele:</strong> dine egne opskrifter, billeder og tips. Importerede opskrifter deles uden for husstanden uden billedet fra kilden. Publicerer du en opskrift, skal tekst og billeder være dine egne.</li>
      <li><strong>Det må du ikke dele:</strong> andres billeder eller tekst uden lov, oplysninger om andre personer uden deres lov, og indhold, der krænker, truer, er farligt eller på anden måde ulovligt.</li>
      <li><strong>Dine tips til alle.</strong> Foreslår du et tip til appens tips, og godkender Rasmus det, må appen vise det til alle uden dit navn, rette det og beholde det, også hvis du sletter din konto. Skriv det med dine egne ord.</li>
      <li><strong>Anmeldelser.</strong> Ser du en opskrift eller et af appens tips, du mener er ulovligt eller bryder vilkårene, så tryk «Anmeld». Rasmus læser alle anmeldelser selv. Der bruges ingen automatik. Du får svar under Profil › Beskeder.</li>
      <li><strong>Det kan Rasmus gøre:</strong> fjerne en opskrift for alle andre end ejeren, stoppe en deling eller fjerne et af appens tips. Ejeren får altid besked med en begrundelse.</li>
      <li><strong>Gentagne brud.</strong> Deler du flere gange tydeligt ulovligt indhold, kan du miste retten til at dele uden for husstanden i op til 90 dage. Anmelder eller klager du mange gange uden grund, kan dine anmeldelser og klager blive afvist i op til 90 dage. Du får altid en advarsel først.</li>
      <li><strong>Klage.</strong> Er du uenig i en afgørelse, kan du klage gratis i appen inden for 6 måneder. Rasmus ser selv på klagen. Du kan også gå til et ${ud(ODS, 'godkendt udenretsligt organ')} eller klage til ${ud(DIGST, 'Digitaliseringsstyrelsen')}. Du kan altid gå til domstolene.</li>
      <li><strong>Fare for liv eller sikkerhed.</strong> Viser en opskrift eller en anmeldelse mistanke om en forbrydelse, der truer nogens liv eller sikkerhed, giver Rasmus politiet besked.</li>
      <li><strong>Ingen reklamer og ingen anbefalinger.</strong> Appen viser ingen reklamer og vælger ikke indhold for dig. Rækkefølgen vælger du selv.</li>
      <li><strong>Slet din konto</strong> når som helst under Profil › Privatliv og data. Lukker appen, får du mindst 30 dages varsel og kan hente dine data.</li>
      <li><strong>Ændringer</strong> i vilkårene får du besked om i appen, før de gælder.</li>
      <li><strong>Dansk ret</strong> gælder.</li>
    </ol>
    <h3>Kort til børn og unge</h3>
    <p class="tekst">Del kun dine egne opskrifter og billeder. Skriv ikke om andre uden at spørge. Ser du noget, der er ubehageligt, så tryk «Anmeld», eller fortæl det til en voksen. Rasmus læser det selv.</p>
    <p class="lille">Version ${versionDato}.</p>`;

  // Til børn og unge (lovgivning §12.3, GDPR art. 12(1)): vises ved tilmeldingen under 15 og under Om
  const BOERN = `
    <h3>Det her gemmer Kogebogen om dig</h3>
    <ul class="sl-liste">
      <li>Din mail, dit navn og dit ikon. Din mail ser ingen andre.</li>
      <li>Dine opskrifter, billeder, tips og det, du skriver.</li>
      <li>Hvornår du fylder 15. Så ved appen, hvornår du selv bestemmer. Din forælder skriver det.</li>
      <li>Hvem der sagde ja for dig, og hvornår.</li>
    </ul>
    <h3>Hvem kan se det?</h3>
    <ul class="sl-liste">
      <li>Din husstand ser det, du deler med husstanden.</li>
      <li>Din forælder kan se alle dine opskrifter, også de private, indtil du fylder 15.</li>
      <li>Rasmus, som laver appen, kigger kun i dine private opskrifter, hvis du beder om hjælp, eller hvis noget er gået i stykker.</li>
    </ul>
    <h3>Det bestemmer du og din forælder</h3>
    <ul class="sl-liste">
      <li>Du kan ikke dele uden for husstanden, få venner eller få opskrifter fra andre, før en voksen siger ja.</li>
      <li>Du kan ikke publicere opskrifter, så alle kan se dem, før du fylder 15.</li>
      <li>Vil du med i en ny husstand, skal din forælder sige ja.</li>
      <li>Siger ingen forælder ja inden 30 dage, bliver din nye konto slettet igen.</li>
      <li>Din forælder kan sætte din konto på pause. Så bliver den slettet efter 30 dage. Du får en mail 7 dage før.</li>
    </ul>
    <h3>Når du fylder 15</h3>
    <p class="tekst">Så bestemmer du selv. Din forælder kan ikke se dine private opskrifter mere, og du siger selv ja til vilkårene.</p>
    <h3>Er du i tvivl?</h3>
    <p class="tekst">Spørg din forælder, eller skriv til Rasmus: ${mailLink}.</p>`;
  // Det, forælderen siger ja til (valg 16). Skiftes teksten, så skift SAMTYKKE_VERSION: den gemmes med hvert samtykke (art. 7(1)).
  const SAMTYKKE_VERSION = '2026-12-14'; // 14. dec.: brugernavn tilføjet
  const genitiv = n => /[sxz]$/i.test(n) ? n + "'" : n + 's';
  const SAMTYKKE = navn => { const n = esc(navn), g = esc(genitiv(navn)); return `
    <ul class="sl-liste" data-tpdata>
      <li>${n} får sin egen konto. Kogebogen gemmer ${g} mail, navn og ikon, et brugernavn, hvis ${n} vælger et, og det, ${n} laver.</li>
      <li>Du kan se alle ${g} opskrifter, også de private, indtil ${n} fylder 15.</li>
      <li>${n} kan ikke dele uden for husstanden, have venner, få opskrifter fra andre eller findes ved søgning, før en voksen giver lov. Det gør du og de andre voksne i ${g} husstande under Profil › Børn.</li>
      <li>Vil ${n} med i en ny husstand, skal en forælder sige ja.</li>
      <li>Du kan trække dit ja tilbage når som helst. Så sættes kontoen på pause og slettes efter 30 dage.</li>
      <li>Når ${n} fylder 15, bestemmer ${n} selv, og du kan ikke se de private opskrifter mere.</li>
    </ul>
    <p class="lille">Læs også <button type="button" class="link" data-h="omArk" data-v="privatliv">privatlivsteksten</button> og <button type="button" class="link" data-h="omArk" data-v="vilkaar">vilkårene</button>.</p>`; };

  const KONTAKT = `
    <p class="tekst">Skriv til ${mailLink}. Et menneske svarer, normalt inden for 7 dage.</p>
    <p class="tekst">Myndigheder og brugere bruger samme adresse. Sprog: dansk og engelsk.</p>
    <p class="tekst">Er en opskrift eller et tip ulovligt, så brug «Anmeld» ved det. Så kan du følge sagen under Profil › Beskeder.</p>
    <h3>Contact (English)</h3>
    <p class="tekst">Single point of contact for authorities and users (DSA art. 11-12): ${mailLink}. Languages: Danish and English.</p>`;

  const KILDER = `
    <p class="lille" data-tpdata>Mange ingrediensnavne stammer fra DTU Fødevareinstituttet, Fødevaredatabasen (Frida), version 6.1, frida.fooddata.dk. Licens: ${ud('https://creativecommons.org/licenses/by/4.0/deed.da', 'CC BY 4.0')}. Navnene er ændret: tilstande som «rå» er fjernet, og navnene er sat i ental.</p>
    <p class="lille">Skrifterne Caveat Brush og Patrick Hand har licensen SIL Open Font License.</p>`;

  const SIDER = {
    vilkaar: { titel: 'Vilkår', html: () => VILKAAR, fra: true },
    privatliv: { titel: 'Privatlivstekst', html: () => PRIVATLIV, fra: true },
    gennemsigtighed: { titel: 'Gennemsigtighed' },
    kontakt: { titel: 'Kontakt', html: () => KONTAKT, spoerg: false },
    boern: { titel: 'Til børn og unge', html: () => BOERN },
    kilder: { titel: 'Kilder', html: () => KILDER }
  };
  const raekke = (href, tekst, under, tpid) => `<a class="pr-rk" data-tpid="${tpid}" href="${href}"><span class="pr-rk-t"><span>${esc(tekst)}</span><small>${esc(under)}</small></span><span class="pil" aria-hidden="true">${ik('frem')}</span></a>`;

  // ---------- #/om og #/om/<side> ----------
  async function side(b) {
    const tilbage = Konto.aktivId() ? '#/profil' : '#/log-ind';
    if (!b) {
      app.innerHTML = `${Ikoner.tilbage(tilbage)}
        <h1>Om Kogebogen</h1>
        <p class="lille">Kogebogen er en gratis app uden reklamer. Rasmus laver den i sin fritid.</p>
        <div class="kort pr-rk-liste indl" data-tpid="om-liste">
          ${raekke('#/om/vilkaar', 'Vilkår', 'Reglerne for appen', 'om-vilkaar')}
          ${raekke('#/om/privatliv', 'Privatlivstekst', 'Dine data', 'om-privatliv')}
          ${raekke('#/om/boern', 'Til børn og unge', 'Under 15 år', 'om-boern')}
          ${raekke('#/om/gennemsigtighed', 'Gennemsigtighed', 'Anmeldelser i tal', 'om-gennemsigtighed')}
          ${raekke('#/om/kontakt', 'Kontakt', 'Skriv til Rasmus', 'om-kontakt')}
          ${raekke('#/om/kilder', 'Kilder', 'Ingrediensnavne', 'om-kilder')}
        </div>
        <a class="kort pr-rk brev-k" data-tpid="om-ide" href="mailto:${MAIL}">${ik('brev')}<span class="pr-rk-t"><span>Har du en idé eller en fejl?</span><small>Skriv til Rasmus. Han svarer selv.</small></span></a>
        <p class="lille midt">${versionstekst()}</p>`;
      return;
    }
    const s = SIDER[b];
    if (!s) { location.replace('#/om'); return; }
    if (b === 'gennemsigtighed') return gennemsigtighed();
    app.innerHTML = `${Ikoner.tilbage('#/om')}<h1>${s.titel}</h1>${s.fra ? `<p class="lille">Gælder fra ${versionDato}.</p>` : ''}${s.html()}
      ${s.spoerg === false ? '' : '<p class="lille">Spørgsmål? <a href="#/om/kontakt">Skriv til Rasmus</a></p>'}`;
  }

  // Tekst i et ark, fx fra tilmeldingen, så formularen ikke forlades
  // efter: kaldes, når arket lukkes (fx tilbage til «Jeg accepterer»)
  function visArk(navn, efter) {
    const s = SIDER[navn];
    if (!s || !s.html) return;
    const d = ark(`<h2>${s.titel}</h2><div class="om-ark">${s.html()}</div>
      <div class="rakke"><button type="button" class="knap" data-tpid="om-luk" id="om-luk">${efter ? 'Tilbage' : 'Luk'}</button></div>`);
    const luk = () => efter ? efter() : lukArk();
    $('#om-luk', d).addEventListener('click', luk);
    $('.ark-bag', d).addEventListener('click', luk);
  }

  // ---------- Gennemsigtighed (DSA art. 15 og 24) ----------
  const KAT = {
    STATEMENT_CATEGORY_INTELLECTUAL_PROPERTY_INFRINGEMENTS: 'Andres tekst eller billeder uden lov',
    STATEMENT_CATEGORY_DATA_PROTECTION_AND_PRIVACY_VIOLATIONS: 'Oplysninger om andre uden deres lov',
    STATEMENT_CATEGORY_ILLEGAL_OR_HARMFUL_SPEECH: 'Krænkende, truende eller hadefuldt',
    STATEMENT_CATEGORY_RISK_FOR_PUBLIC_SECURITY: 'Farligt for helbred eller sikkerhed',
    STATEMENT_CATEGORY_PROTECTION_OF_MINORS: 'Skadeligt for børn',
    STATEMENT_CATEGORY_SCAMS_AND_FRAUD: 'Svindel eller reklame',
    STATEMENT_CATEGORY_OTHER_VIOLATION_TC: 'Andet, der bryder vilkårene',
    STATEMENT_CATEGORY_NOT_SPECIFIED_NOTICE: 'Andet'
  };
  const tal = n => n == null ? '–' : String(n).replace('.', ',');
  const maaned = d => new Date(d + 'T12:00:00').toLocaleDateString('da-DK', { month: 'long', year: 'numeric' });

  async function gennemsigtighed(aar) {
    henter();
    const id = visning;
    aar = aar || new Date().getFullYear();
    let g;
    try { g = await api('rpc/gennemsigtighed', { method: 'POST', body: { aar } }); }
    catch (e) {
      console.error(e);
      if (id === visning) app.innerHTML = `${Ikoner.tilbage('#/om')}<h1>Gennemsigtighed</h1><p class="tekst">${ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Tallene kunne ikke hentes. Prøv igen om lidt.'}</p>`;
      return;
    }
    if (id !== visning) return;
    const a = g.anmeldelser, k = g.klager, t = g.tvister, p = g.pauser, aktive = g.aktive || [];
    const nu = new Date().getFullYear(), faerdig = aar < nu;
    const seks = aktive.slice(-7, -1).length ? aktive.slice(-7, -1) : aktive; // de seneste hele måneder, ellers den løbende
    const snit = seks.length ? Math.round(seks.reduce((s, x) => s + x.antal, 0) / seks.length) : 0;
    const kat = Object.entries(a.pr_kategori || {});
    const raekke = (navn, v) => `<tr><th scope="row">${navn}</th><td>${tal(v)}</td></tr>`;
    app.innerHTML = `${Ikoner.tilbage('#/om')}
      <h1>Gennemsigtighed</h1>
      <p class="tekst">Her står, hvor mange anmeldelser, afgørelser og klager Kogebogen har haft, efter forordningen om digitale tjenester (DSA art. 15 og 24). Tallene har ingen navne.</p>
      <label for="gs-aar" class="lille">År</label>
      <select id="gs-aar" class="felt felt-m" data-tpid="gs-aar">${(g.aar_med_tal || [aar]).map(y => `<option value="${y}" ${y === aar ? 'selected' : ''}>${y}</option>`).join('')}</select>
      <p class="lille">${faerdig ? `Rapporten for ${aar}. Lavet ${new Date(g.lavet).toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' })}.` : `${aar} er ikke slut. Tallene ændrer sig, til rapporten udkommer senest 28. februar ${aar + 1}.`}</p>
      <h3>Aktive brugere</h3>
      <p class="tekst">Gennemsnitligt ${tal(snit)} aktive brugere om måneden${seks.length ? ` (${maaned(seks[0].maaned)}${seks.length > 1 ? ` til ${maaned(seks[seks.length - 1].maaned)}` : ''})` : ''}. Tallet opdateres hver 6. måned.</p>
      <h3>Anmeldelser</h3>
      <table class="gs-tabel" data-tpid="gs-anmeldelser"><tbody>
        ${raekke('Anmeldelser i alt', a.i_alt)}
        ${raekke('Fra pålidelige indberettere', a.paalidelige)}
        ${raekke('Fjernet eller deling stoppet efter loven', a.handling_lov)}
        ${raekke('Fjernet eller deling stoppet efter vilkårene', a.handling_vilkaar)}
        ${raekke('Intet gjort', a.ingen_handling)}
        ${raekke('Venter på en afgørelse', a.aabne)}
        ${raekke('Tid til afgørelse (median, timer)', a.median_timer)}
        ${raekke('Givet videre til politiet', a.politi)}
      </tbody></table>
      ${kat.length ? `<h3>Hvad anmeldelserne handlede om</h3><table class="gs-tabel"><tbody>${kat.map(([n, v]) => raekke(KAT[n] || n, v)).join('')}</tbody></table>` : ''}
      <p class="lille">Rasmus behandler alt selv. Der bruges ingen automatik, og Kogebogen fjerner ikke indhold af egen drift. Ingen myndigheder har bedt om at fjerne indhold eller om oplysninger.</p>
      <h3>Klager over afgørelser</h3>
      <table class="gs-tabel" data-tpid="gs-klager"><tbody>
        ${raekke('Klager i alt', k.i_alt)}
        ${raekke('Fra ejere, hvis indhold blev fjernet', k.over_fjernet)}
        ${raekke('Fra anmeldere', k.over_ingen_handling)}
        ${raekke('Afgørelsen blev stående', k.fastholdt)}
        ${raekke('Afgørelsen blev ændret', k.omgjort)}
        ${raekke('Tid til svar (median, timer)', k.median_timer)}
        ${raekke('Sager hos et udenretsligt organ', t.i_alt)}
        ${raekke('Pause for gentagne ulovlige opskrifter', p.ulovligt_indhold)}
        ${raekke('Pause for anmeldelser uden grund', p.grundloese_anmeldelser)}
        ${raekke('Pause for klager uden grund', p.grundloese_klager)}
      </tbody></table>
      <p class="lille">Afgørelserne gemmes i det format, som EU's gennemsigtighedsdatabase bruger. De sendes ikke dertil, fordi tilmeldingen er lukket for små tjenester som Kogebogen.</p>
      <button type="button" class="knap" data-tpid="gs-csv" id="gs-csv">${ik('hent')} Hent rapporten (CSV i en zip-fil)</button>`;
    $('#gs-aar').addEventListener('change', e => gennemsigtighed(Number(e.target.value)));
    $('#gs-csv').addEventListener('click', () => csv(g));
  }

  // Rapporten som CSV-filer efter skabelonen i forordning 2024/2835, bilag I (den engelske CSV-udgave er delt i dele).
  // Kolonner og indikatorer er skrevet af efter EUR-Lex. Den officielle CSV-fil kunne ikke hentes fra skyen, så overskrifter i
  // del 8 og 11 er ikke sammenlignet ord for ord (se status for fase 9). Kategorinumre: bilag I, del II, afsnit 1.
  const KAT_NR = {
    STATEMENT_CATEGORY_ANIMAL_WELFARE: 1, STATEMENT_CATEGORY_CONSUMER_INFORMATION: 2, STATEMENT_CATEGORY_CYBER_VIOLENCE: 3,
    STATEMENT_CATEGORY_CYBER_VIOLENCE_AGAINST_WOMEN: 4, STATEMENT_CATEGORY_DATA_PROTECTION_AND_PRIVACY_VIOLATIONS: 5,
    STATEMENT_CATEGORY_ILLEGAL_OR_HARMFUL_SPEECH: 6, STATEMENT_CATEGORY_INTELLECTUAL_PROPERTY_INFRINGEMENTS: 7,
    STATEMENT_CATEGORY_NEGATIVE_EFFECTS_ON_CIVIC_DISCOURSE_OR_ELECTIONS: 8, STATEMENT_CATEGORY_PROTECTION_OF_MINORS: 9,
    STATEMENT_CATEGORY_RISK_FOR_PUBLIC_SECURITY: 10, STATEMENT_CATEGORY_SCAMS_AND_FRAUD: 11, STATEMENT_CATEGORY_SELF_HARM: 12,
    STATEMENT_CATEGORY_UNSAFE_AND_PROHIBITED_PRODUCTS: 13, STATEMENT_CATEGORY_VIOLENCE: 14, STATEMENT_CATEGORY_OTHER_VIOLATION_TC: 15,
    STATEMENT_CATEGORY_NOT_SPECIFIED_NOTICE: 17
  };
  const csvTekst = rk => rk.map(l => l.map(v => v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',')).join('\r\n');
  function csv(g) {
    const a = g.anmeldelser, k = g.klager, t = g.tvister, p = g.pauser, SV = 'Kogebog', HOST = 'Only for providers of hosting services, including online platforms';
    const OP = 'Only for providers of online platforms', per = `${g.fra}/${g.til}`, kt = k.pr_type || {}, ej = kt.ejer || {}, an = kt.anmelder || {};
    const filer = {};
    filer['Part 1 - Report Identification'] = [['Applicability', 'Service', 'Indicator', 'Value'],
      ['All', SV, 'Name of the service provider', 'Rasmus Refslund Pedersen'],
      ['All', SV, 'Date of the publication of the report', new Date().toISOString().slice(0, 10)],
      ['All', SV, 'Date of the publication of the latest previous report', ''],
      ['All', SV, 'Starting date of reporting period', g.fra],
      ['All', SV, 'Ending date of reporting period', g.til]];
    filer['Part 3 - Member states orders (1.2.1)'] = [['Applicability', 'Service', 'Reporting period', 'Category of illegal content', 'Description of the sub-category "Other"', 'Scope',
      'Number of orders to act against illegal content received', 'Number of specific items of information included in the total number of orders to act against illegal content',
      'Median time to inform the authority of the receipt of the order to act against illegal content', 'Median time to give effect to the order to act against illegal content'],
      ['All', SV, per, 'TOTAL', '', 'TOTAL', 0, 0, '', '']];
    filer['Part 3 - Member states orders (1.2.2)'] = [['Applicability', 'Service', 'Reporting period', 'Category of illegal content', 'Description of the sub-category "Other"', 'Scope',
      'Number of orders to provide information', 'Median time to inform the authority of the receipt of the order to provide information', 'Median time to give effect to the order to provide information'],
      ['All', SV, per, 'TOTAL', '', 'TOTAL', 0, '', '']];
    const N = ['Applicability', 'Service', 'Reporting period', 'Category of illegal content', 'Description of the sub-category "Other"', 'Number of notices received',
      'Number of notices received from Trusted flaggers', 'Number of specific items of information included in the total number of notices',
      'Number of specific items of information included in the total number of notices by Trusted Flaggers (Trusted Flagger notices)', 'Median time to take action',
      'Median time to take action (Trusted Flagger notices)', 'Number of actions taken on the basis of the law', 'Number of actions taken on the basis of the law (Trusted Flagger notices)',
      'Number of actions taken on the basis of the terms and conditions of the service', 'Number of actions taken on the basis of the terms and conditions of the service (Trusted Flagger notices)'];
    const nr = (navn, x) => [HOST, SV, per, navn, '', x.i_alt, x.paalidelige, x.i_alt, x.paalidelige, x.median_timer, x.median_timer_paalidelige, x.lov, x.lov_paalidelige, x.vilkaar, x.vilkaar_paalidelige];
    filer['Part 4 - Notices'] = [N, nr('TOTAL', { i_alt: a.i_alt, paalidelige: a.paalidelige, median_timer: a.median_timer, median_timer_paalidelige: a.median_timer_paalidelige,
      lov: a.handling_lov, lov_paalidelige: a.handling_lov_paalidelige, vilkaar: a.handling_vilkaar, vilkaar_paalidelige: a.handling_vilkaar_paalidelige }),
      ...(a.rader || []).map(x => nr('Category ' + (KAT_NR[x.kategori] || 17), x))];
    const EGNE = ['Number of measures taken at the provider\'s own initiative', 'Number of measures taken after detection with solely automated means', 'Visibility restriction Removal',
      'Visibility restriction Disable', 'Visibility restriction Demoted', 'Visibility restriction Age restricted', 'Visibility restriction Interaction restricted', 'Visibility restriction Labelled',
      'Visibility restriction Other', 'Monetary restriction Suspension', 'Monetary restriction Termination', 'Monetary restriction Other', 'Provision of the service Suspension',
      'Provision of the service Termination', 'Account restriction Suspension', 'Account restriction Termination'];
    filer['Part 5 - Own initiative illegal'] = [['Applicability', 'Service', 'Reporting period', 'Category of illegal content', 'Description of the sub-category "Other"', ...EGNE],
      [HOST, SV, per, 'TOTAL', '', ...EGNE.map(() => 0)]];
    filer['Part 6 - Own initiative TC'] = [['Applicability', 'Service', 'Reporting period', 'Category of incompatibility with the provider\'s terms and conditions', 'Description of the sub-category "Other"', ...EGNE],
      [HOST, SV, per, 'TOTAL', '', ...EGNE.map(() => 0)]];
    const A7 = [['Applicability', 'Service', 'Reporting period', 'Section', 'Indicator', 'Scope', 'Value', 'Contextual information']];
    const r7 = (sek, ind, scope, v, ktx = '') => A7.push([OP, SV, per, sek, ind, scope, v, ktx]);
    const IK = 'Internal complaints mechanism', ODS = 'Out-of-court dispute settlement', REC = 'Suspensions of repeated offenders';
    r7(IK, 'Number of complaints submitted to the internal-complaints mechanism', 'Total number', k.i_alt);
    r7(IK, 'Number of restrictions newly imposed as a result of an internal complaint', 'Total number', an.omgjort || 0, 'A reversed decision reopens the notice for a new decision.');
    const kl = (ind, x) => { r7(IK, ind, 'Total number', x.i_alt || 0); r7(IK, ind, 'Decisions upheld', x.fastholdt || 0); r7(IK, ind, 'Decisions partially reversed', 0);
      r7(IK, ind, 'Decisions reversed', x.omgjort || 0); r7(IK, ind, 'Decisions omitted', 0); r7(IK, ind, 'Median time', x.median_timer, 'Hours'); };
    kl('Complaint regarding a decision to remove or disable access to or restrict visibility of information', ej);
    ['Complaint regarding a decision to suspend or terminate the provision of the service', 'Complaint regarding a decision to suspend or terminate an account',
      'Complaint regarding a decision to restrict the ability to monetise information', 'Complaint regarding a decision not to take action on a notice submitted by a Trusted Flagger in accordance with Article 16']
      .forEach(ind => kl(ind, {}));
    kl('Complaint regarding a decision not to take action on a notice submitted in accordance with Article 16', an);
    const ind = 'Number of disputes submitted to out-of-court dispute settlement bodies';
    r7(ODS, ind, 'Total number', t.i_alt); r7(ODS, ind, 'Decisions upheld', t.fastholdt); r7(ODS, ind, 'Decisions partially reversed', t.delvist);
    r7(ODS, ind, 'Decisions reversed', t.omgjort); r7(ODS, ind, 'Decisions omitted', t.ingen_afgoerelse); r7(ODS, ind, 'Median time', t.median_dage, 'Days');
    r7(ODS, ind, 'Percentage of outcomes implemented', t.i_alt ? Math.round(100 * t.gennemfoert / t.i_alt) : '');
    r7(REC, 'Number of suspensions enacted for the provision of manifestly illegal content', 'Total number', p.ulovligt_indhold, 'Sharing outside the household suspended.');
    r7(REC, 'Number of suspensions enacted for the provision of manifestly unfounded notices', 'Total number', p.grundloese_anmeldelser);
    r7(REC, 'Number of suspensions enacted for the provision of manifestly unfounded complaints', 'Total number', p.grundloese_klager);
    filer['Part 7 - Appeals and recidivism'] = A7;
    filer['Part 8 - Automated means'] = [['Applicability', 'Service', 'Reporting period', 'Section', 'Indicator', 'Scope', 'Value', 'Contextual Information'],
      [HOST, SV, per, 'Automated means', 'Measures taken solely by automated means', 'Total number', 0, 'No automated means are used. All notices and complaints are handled by a human.']];
    filer['Part 11 - Qualitative'] = [['Indicator', 'Value'],
      ['Content moderation', 'All notices and complaints are reviewed by one person (the provider). No automated detection or decisions.'],
      ['Statements of reasons (Art. 24(5))', 'Stored in the DSA Transparency Database format but not submitted: onboarding is closed to micro enterprises.'],
      ['Average monthly active recipients (Art. 24(2))', `Published on the page «Gennemsigtighed»: ${(g.aktive || []).map(x => x.maaned.slice(0, 7) + '=' + x.antal).join('; ')}`]];
    const enc8 = t => new TextEncoder().encode('﻿' + t);
    const zipfil = Privatliv.zip(Object.entries(filer).map(([n, rk]) => ({ navn: `${n}.csv`, data: enc8(csvTekst(rk)) })));
    const el = document.createElement('a');
    el.href = URL.createObjectURL(zipfil);
    el.download = `kogebog-gennemsigtighed-${g.aar}.zip`;
    document.body.append(el); el.click(); el.remove();
    setTimeout(() => URL.revokeObjectURL(el.href), 60000);
  }

  // ---------- Nye vilkår: voksne accepterer, når VERSION skifter ----------
  let tjekket = false;
  async function tjekVilkaar() {
    if (tjekket || !Konto.aktivId() || Profil.spaerret() || /^#\/(om|log-ind|opret-konto|invitation|profil\/privatliv)/.test(location.hash)) return;
    tjekket = true;
    let k;
    try { [k] = await api(`konti?id=eq.${enc(Konto.aktivId())}&select=vilkaar_version,voksen_fra`); } catch (e) { console.error(e); return; }
    if (k && !k.voksen_fra && k.vilkaar_version !== VERSION) accepter(!!k.vilkaar_version);
  }
  function accepter(nye) {
    const d = ark(`<h2>${nye ? 'Nye vilkår' : 'Vilkår for Kogebogen'}</h2>
      <p class="ark-tekst">${nye ? 'Vilkårene er ændret.' : 'Kogebogen har fået vilkår og en privatlivstekst.'} Læs dem, og tryk «Jeg accepterer» for at bruge appen videre.</p>
      <div class="rakke"><button type="button" class="knap" data-tpid="vk-vilkaar" data-v="vilkaar">Læs vilkårene</button>
        <button type="button" class="knap" data-tpid="vk-privatliv" data-v="privatliv">Læs privatlivsteksten</button></div>
      <p class="lille">Vil du ikke acceptere, kan du <a href="#/profil/privatliv/slet" data-h="lukArk">slette din konto</a>. Du kan hente dine data først under Profil › Privatliv og data.</p>
      <div class="rakke"><button type="button" class="knap hoved" data-tpid="vk-accepter" id="vk-ja">${ik('tjek')} Jeg accepterer</button></div>`);
    d.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => visArk(b.dataset.v, () => accepter(nye))));
    $('#vk-ja', d).addEventListener('click', async e => {
      const knap = e.currentTarget; knap.disabled = true;
      try { await api('rpc/vilkaar_accepter', { method: 'POST', body: { version: VERSION } }); lukArk(); toast('Tak. Vilkårene er accepteret.'); }
      catch (err) { console.error(err); knap.disabled = false; fejlbesked(ingenNet(err) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Dit svar blev ikke gemt. Prøv igen om lidt.'); }
    });
  }

  Object.assign(H, { omArk(el) { visArk(el.dataset.v); } });

  return { VERSION, MAIL, ODS, DIGST, KORT, BOERN, SAMTYKKE, SAMTYKKE_VERSION, genitiv, side, visArk, tjekVilkaar };
})();
