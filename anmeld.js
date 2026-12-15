// Anmeldelser (profiler og husstande, fase 9, valg 29): «Anmeld» på opskrifter og appens tips, beskeder om afgørelser,
// klage og Rasmus' kø i Værkstedet (#/vaerksted/anmeldelser). Alt går gennem låste funktioner i databasen (9-anmeldelser.sql).
// DSA art. 16 (anmeldelse og kvittering), 17 (begrundelse), 18 (politiet), 20 (klage), 21 (udenretslige organer), 22 og 23.
const Anmeld = (() => {
  const GRUNDE = [
    ['ophavsret', 'Andres tekst eller billeder uden lov'],
    ['personoplysninger', 'Oplysninger om andre uden deres lov'],
    ['kraenkende', 'Krænkende, truende eller hadefuldt'],
    ['farligt', 'Farligt for helbred eller sikkerhed'],
    ['boern', 'Skadeligt for børn'],
    ['svindel', 'Svindel eller reklame'],
    ['andet', 'Noget andet, der er ulovligt eller bryder vilkårene']
  ];
  const grundTekst = g => (GRUNDE.find(x => x[0] === g) || [, g])[1];
  const HANDLING = { fjernet: 'fjernet for alle andre end ejeren', deling_stoppet: 'delingen uden for husstanden er stoppet', ingen: 'intet gjort' };
  const dato = t => new Date(t).toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' });
  const tid = t => new Date(t).toLocaleString('da-DK', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const fejlTekst = (e, standard) => ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.'
    : (/[A-ZÆØÅ][^"]*\./.exec((e && e.message || '').replace(/^\d+\s*/, '').replace(/^.*"message":"([^"]+)".*$/, '$1')) || [standard])[0];

  // Fejl: én boks øverst (role=alert), og feltet får aria-invalid og peger på boksen. Samme mønster som visFejl i konti.js.
  function fejlVed(form, boks, felt, tekst) {
    form.querySelectorAll('[aria-invalid]').forEach(f => { f.removeAttribute('aria-invalid'); f.setAttribute('aria-describedby', f.dataset.hint || ''); });
    boks.textContent = tekst; boks.hidden = false;
    if (!felt) return boks.focus();
    const maal = felt.closest('fieldset') || felt;
    maal.setAttribute('aria-invalid', 'true'); maal.setAttribute('aria-describedby', [boks.id, felt.dataset.hint].filter(Boolean).join(' '));
    felt.focus();
  }

  // ---------- Arket «Anmeld» (sidekort 2.3) ----------
  // valg: [{ emne: 'opskrift' | 'tip', id, navn }]. Navn og mail sendes med (art. 16(2)(c)) og står i arket.
  async function ark_(valg) {
    if (!valg.length) return;
    const navn = Profil.navn(); let mail = '';
    try { const u = await Konto.bruger(); mail = (u && u.email) || ''; } catch (e) { console.error(e); }
    const d = ark(`<h2>Anmeld</h2>
      <form id="an-form" novalidate>
        <p class="fejlboks" id="an-fejl" role="alert" tabindex="-1" hidden></p>
        <p class="lille">Alle felter skal udfyldes.</p>
        ${valg.length > 1 ? `<fieldset class="kilde-valg" data-tpid="vindue:Anmeld|hvad"><legend>Hvad vil du anmelde?</legend>
          ${valg.map((v, i) => `<label class="skift"><input type="radio" name="an-hvad" value="${i}"> <span data-tpdata>${v.emne === 'tip' ? 'Tippet' : 'Opskriften'} «${esc(v.navn)}»</span></label>`).join('')}</fieldset>`
        : `<p class="tekst" data-tpdata>${valg[0].emne === 'tip' ? 'Tippet' : 'Opskriften'} «${esc(valg[0].navn)}»</p>`}
        <fieldset class="kilde-valg" data-tpid="vindue:Anmeld|grund"><legend>Hvad er problemet?</legend>
          ${GRUNDE.map(([v, t]) => `<label class="skift"><input type="radio" name="an-grund" value="${v}"> <span>${t}</span></label>`).join('')}</fieldset>
        <label for="an-tekst">Forklar, hvad der er galt</label>
        <small id="an-tekst-hint">Skriv fx, hvor teksten er kopieret fra, eller hvad der er farligt. Mindst 10 tegn.</small>
        <textarea id="an-tekst" rows="4" maxlength="2000" data-hint="an-tekst-hint" aria-describedby="an-tekst-hint"></textarea>
        <p class="lille">Rasmus ser dit navn${navn ? ` (<span data-tpdata>${esc(navn)}</span>)` : ''} og din mail${mail ? ` (<span data-tpdata>${esc(mail)}</span>)` : ''}, så han kan svare dig. Ejeren ser dem ikke.</p>
        <label class="skift"><input type="checkbox" id="an-tro"> <span>Jeg mener i god tro, at oplysningerne er rigtige</span></label>
        <p class="lille">Er nogen i fare lige nu, så ring 112.</p>
        <div class="rakke"><button class="knap annuller" type="button" data-tpid="fortryd" data-h="lukArk">Annuller</button>
          <button class="knap hoved" type="submit" data-tpid="an-send">Send anmeldelse</button></div>
      </form>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    const form = $('#an-form', d), boks = $('#an-fejl', d);
    const fejl = (t, felt) => fejlVed(form, boks, felt, t);
    form.addEventListener('submit', async e => {
      e.preventDefault(); boks.hidden = true;
      const i = valg.length > 1 ? form.elements['an-hvad'].value : '0', grund = form.elements['an-grund'].value;
      const tekst = $('#an-tekst', d).value.trim(), tro = $('#an-tro', d).checked;
      if (i === '') return fejl('Vælg, hvad du vil anmelde.', form.querySelector('[name=an-hvad]'));
      if (!grund) return fejl('Vælg, hvad problemet er.', form.querySelector('[name=an-grund]'));
      if (tekst.length < 10) return fejl('Forklar med mindst 10 tegn, hvad der er galt.', $('#an-tekst', d));
      if (!tro) return fejl('Sæt kryds ved «Jeg mener i god tro …» for at sende.', $('#an-tro', d));
      const v = valg[Number(i)], knap = form.querySelector('[type=submit]');
      knap.disabled = true;
      try {
        const svar = await api('rpc/anmeld', { method: 'POST', body: { emne: v.emne, id: v.id, grund, forklaring: tekst, god_tro: true } });
        lukArk();
        toast(`Tak. Rasmus har fået din anmeldelse ${tid(svar.modtaget)}. Du får svar under Profil › Beskeder.`, { bliv: true });
      } catch (err) {
        console.error(err); knap.disabled = false;
        fejl(fejlTekst(err, 'Anmeldelsen blev ikke sendt. Prøv igen om lidt.'));
      }
    });
  }

  // Opskriftssiden: hvad kan anmeldes her? Opskriften (ikke ens egen) og appens tips, der står i trinene.
  function valgFor(r, appTips) {
    const v = [];
    if (r.ejer !== Konto.aktivId()) v.push({ emne: 'opskrift', id: r.id, navn: r.titel });
    appTips.forEach(t => v.push({ emne: 'tip', id: t.id, navn: t.titel }));
    return v;
  }

  // ---------- Beskeder (#/profil/beskeder) ----------
  async function hent() { return api('rpc/mine_anmeldelser', { method: 'POST', body: {} }); }
  const antal = m => m ? m.afgoerelser.length + m.anmeldt.length + m.advarsler.length : 0;
  const klageLinje = (x, rolle) => {
    if (x.klage) return `<p class="lille">Du klagede ${dato(x.klage.modtaget)}. ${x.klage.afgjort
      ? `Svar ${dato(x.klage.afgjort)}: afgørelsen ${x.klage.resultat === 'omgjort' ? 'er ændret' : 'blev stående'}. <span data-tpdata>${esc(x.klage.svar || '')}</span>`
      : 'Rasmus ser på det.'}</p>`;
    if (new Date(x.klag_til) < new Date()) return '';
    return `<p class="lille">Er du uenig, kan du klage senest ${dato(x.klag_til)}. Du kan også gå til et ${`<a href="${Om.ODS}" target="_blank" rel="noopener">godkendt udenretsligt organ</a>`} eller klage til <a href="${Om.DIGST}" target="_blank" rel="noopener">Digitaliseringsstyrelsen</a>.</p>
      <button type="button" class="knap" data-tpid="pv-klag" data-h="anmeldKlag" data-v="${esc(x.id)}" data-rolle="${rolle}">Klag over afgørelsen</button>`;
  };
  function beskederHtml(m) {
    if (!antal(m)) return '';
    const afg = m.afgoerelser.map(x => `<li class="kort" data-tpid="pv-afgoerelse" data-tpinst="${esc(x.id)}">
        <p class="tekst"><strong data-tpdata>${x.emne === 'tip' ? 'Tippet' : 'Opskriften'} «${esc(x.titel || '')}»</strong></p>
        <p class="tekst">${x.emne === 'tip' ? 'Tippet' : 'Opskriften'} er ${HANDLING[x.handling]}. Rasmus afgjorde det selv ${dato(x.afgjort)}, uden automatik.</p>
        <p class="lille">Hvad skete der: <span data-tpdata>${esc(x.fakta || '')}</span></p>
        <p class="lille">Regel: <span data-tpdata>${esc(x.regel || '')}</span> (${x.grundlag === 'lov' ? 'loven' : '<a href="#/om/vilkaar">vilkårene</a>'})</p>
        <p class="lille">Begrundelse: <span data-tpdata>${esc(x.begrundelse || '')}</span></p>
        ${x.handling === 'fjernet' && x.opskrift ? '<p class="lille">Du kan stadig se opskriften. Andre kan ikke.</p>' : ''}
        ${klageLinje(x, 'ejer')}</li>`).join('');
    const egne = m.anmeldt.map(x => `<li class="kort" data-tpid="pv-anmeldt" data-tpinst="${esc(x.id)}">
        <p class="tekst"><strong data-tpdata>${x.emne === 'tip' ? 'Tippet' : 'Opskriften'} «${esc(x.titel || '')}»</strong></p>
        <p class="lille">Du anmeldte den ${dato(x.modtaget)}.</p>
        ${x.afgjort ? `<p class="lille">Afgjort ${dato(x.afgjort)} af Rasmus: ${HANDLING[x.handling]}.${x.aendret ? ' Ejeren klagede, og afgørelsen er ændret, så den vises igen.' : ''}</p>
          <p class="lille">Begrundelse: <span data-tpdata>${esc(x.begrundelse || '')}</span></p>${klageLinje(x, 'anmelder')}`
          : '<p class="lille">Modtaget. Rasmus ser på den.</p>'}</li>`).join('');
    const adv = m.advarsler.map(x => `<li class="kort" data-tpid="pv-advarsel">
        <p class="tekst"><strong>${x.slags === 'pause' ? 'Pause' : 'Advarsel'}</strong></p>
        <p class="tekst">${dato(x.givet)}: ${x.grund === 'ulovligt_indhold' ? 'tydeligt ulovlige opskrifter' : x.grund === 'grundloese_anmeldelser' ? 'anmeldelser uden grund' : 'klager uden grund'}.</p>
        ${x.slags === 'pause' ? `<p class="lille">Til ${dato(x.til)} ${x.grund === 'ulovligt_indhold' ? 'kan du ikke dele uden for husstanden' : 'behandles dine anmeldelser og klager ikke'}.</p>` : '<p class="lille">Sker det igen, kan du få en pause. Se punkt 8 i <a href="#/om/vilkaar">vilkårene</a>.</p>'}
        <p class="lille">Begrundelse: <span data-tpdata>${esc(x.begrundelse || '')}</span></p>
        <p class="lille">Er du uenig, så skriv til <a href="mailto:${Om.MAIL}">${Om.MAIL}</a>.</p></li>`).join('');
    return `${afg ? `<h3>Afgørelser om dit indhold</h3><ul class="ko-liste pv-anm">${afg}</ul>` : ''}
      ${adv ? `<h3>Advarsler</h3><ul class="ko-liste pv-anm">${adv}</ul>` : ''}
      ${egne ? `<h3>Dine anmeldelser</h3><ul class="ko-liste pv-anm">${egne}</ul>` : ''}`;
  }

  function klagArk(id) {
    const d = ark(`<h2>Klag over afgørelsen</h2>
      <form id="kl-form" novalidate>
        <p class="fejlboks" id="kl-fejl" role="alert" tabindex="-1" hidden></p>
        <label for="kl-tekst">Hvorfor er du uenig?</label>
        <small id="kl-hint">Rasmus ser på afgørelsen igen og svarer under Beskeder. Det er gratis. Mindst 10 tegn.</small>
        <textarea id="kl-tekst" rows="4" maxlength="2000" data-hint="kl-hint" aria-describedby="kl-hint"></textarea>
        <div class="rakke"><button class="knap annuller" type="button" data-tpid="fortryd" data-h="lukArk">Annuller</button>
          <button class="knap hoved" type="submit" data-tpid="kl-send">Send klage</button></div>
      </form>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    const form = $('#kl-form', d), boks = $('#kl-fejl', d), felt = $('#kl-tekst', d);
    form.addEventListener('submit', async e => {
      e.preventDefault(); boks.hidden = true;
      const t = felt.value.trim();
      if (t.length < 10) return fejlVed(form, boks, felt, 'Skriv mindst 10 tegn om, hvorfor du er uenig.');
      const knap = form.querySelector('[type=submit]'); knap.disabled = true;
      try {
        await api('rpc/klag', { method: 'POST', body: { anmeldelse: id, forklaring: t } });
        lukArk(); toast('Tak. Rasmus har fået din klage.'); Privatliv.beskeder();
      } catch (err) { console.error(err); knap.disabled = false; boks.textContent = fejlTekst(err, 'Klagen blev ikke sendt. Prøv igen om lidt.'); boks.hidden = false; boks.focus(); }
    });
  }

  // ---------- Rasmus' kø (#/vaerksted/anmeldelser) ----------
  async function koe() {
    henter();
    const id = visning;
    let an, kl, aaben;
    try {
      [an, kl, aaben] = await Promise.all([
        api('anmeldelser?select=*&order=paalidelig.desc,modtaget.asc&or=(afgjort.is.null,afgjort.gt.' + new Date(Date.now() - 180 * 864e5).toISOString() + ')'),
        api('klager?select=*,anmeldelser(titel,emne,ejer,anmelder,anmelder_navn,handling,begrundelse)&afgjort=is.null&order=modtaget.asc'),
        api('rpc/tilmelding_aaben', { method: 'POST', body: {} })]);
    } catch (e) {
      console.error(e);
      if (id === visning) app.innerHTML = `${Ikoner.tilbage('#/vaerksted')}<h2>Anmeldelser</h2><p class="tekst">${ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Køen kunne ikke hentes. Prøv igen om lidt.'}</p>`;
      return;
    }
    if (id !== visning) return;
    const ejere = [...new Set(an.map(a => a.ejer).filter(Boolean))];
    await Profil.indlaesNavne(ejere).catch(() => {});
    const aabne = an.filter(a => !a.afgjort), afgjorte = an.filter(a => a.afgjort).reverse().slice(0, 20);
    const indhold = a => {
      const i = a.indhold || {};
      if (a.emne === 'tip') return `<p class="lille" data-tpdata>${esc(i.tekst || '')}</p>`;
      return `<details><summary class="lille">Det, anmelderen kunne se</summary><div class="lille" data-tpdata>
        ${i.beskrivelse ? `<p>${esc(i.beskrivelse)}</p>` : ''}
        <p>Ingredienser: ${esc((i.ingredienser || []).map(x => typeof x === 'string' ? x : x.t || x.n || '').filter(Boolean).join(', '))}</p>
        ${i.fremgangsmaade ? `<p>${esc(String(i.fremgangsmaade)).replace(/\n/g, '<br>')}</p>` : ''}
        ${i.noter ? `<p>Noter: ${esc(i.noter)}</p>` : ''}${i.kilde_url ? `<p>Kilde: ${esc(i.kilde_url)}</p>` : ''}
        ${i.billeder ? `<p>${i.billeder} billeder</p>` : ''}</div></details>`;
    };
    // Hver anmeldelse og klage er en række, der folder sig ud (details). Selve indholdet er som før.
    const raekke = (tpid, id, ikon, titel, under, krop, ny) => `<details class="vk-rk${ny ? ' ny' : ''}" data-tpid="${tpid}" data-tpinst="${esc(id)}"><summary class="pr-rk">${ik(ikon)}<span class="pr-rk-t"><span data-tpdata>${esc(titel)}</span><small data-tpdata>${esc(under)}</small></span><span class="pil" aria-hidden="true">${ik('frem')}</span></summary><div class="vk-rk-krop">${krop}</div></details>`;
    const kortKrop = a => `
        ${a.paalidelig ? '<p class="lille">Pålidelig indberetter: behandles først.</p>' : ''}
        <p class="lille">${grundTekst(a.grund)} · modtaget ${tid(a.modtaget)}${a.ejer && Profil.navnPaa(a.ejer) ? ` · ejer <span data-tpdata>${esc(Profil.navnPaa(a.ejer))}</span>` : ''}</p>
        <p class="lille">Anmelder: <span data-tpdata>${esc(a.anmelder_navn || 'slettet konto')}${a.anmelder_mail ? `, ${esc(a.anmelder_mail)}` : ''}</span></p>
        <p class="tekst" data-tpdata>«${esc(a.forklaring || '')}»</p>
        ${indhold(a)}
        ${a.adresse && a.emne === 'opskrift' && !a.afgjort ? `<p class="lille"><a href="${esc(a.adresse.replace(/^https:\/\/rrp-maker\.github\.io\/kogebog\//, ''))}">Åbn opskriften</a></p>` : ''}
        ${a.politi ? `<p class="lille">Politiet fik besked ${tid(a.politi)}.</p>` : ''}
        <div class="rakke">${a.afgjort ? '' : `<button type="button" class="knap" data-h="akPaalidelig" data-v="${esc(a.id)}" data-ja="${!a.paalidelig}">${a.paalidelig ? 'Ikke pålidelig' : 'Pålidelig indberetter'}</button>`}
          <button type="button" class="knap" data-h="akPoliti" data-v="${esc(a.id)}">Fare for liv eller sikkerhed</button></div>
        ${a.afgjort ? `<p class="lille">Afgjort ${tid(a.afgjort)}: ${HANDLING[a.handling]}. <span data-tpdata>${esc(a.begrundelse || '')}</span></p>
          <div class="rakke"><button type="button" class="knap" data-h="akTvist" data-v="${esc(a.id)}">Registrér tvist</button>
          ${a.ejer && a.handling !== 'ingen' ? `<button type="button" class="knap" data-h="akAdvar" data-v="${esc(a.ejer)}" data-grund="ulovligt_indhold" data-anm="${esc(a.id)}">Advar ejeren</button>` : ''}
          ${a.anmelder && a.handling === 'ingen' ? `<button type="button" class="knap" data-h="akAdvar" data-v="${esc(a.anmelder)}" data-grund="grundloese_anmeldelser" data-anm="${esc(a.id)}">Advar anmelderen</button>` : ''}</div>`
          : `<button type="button" class="knap hoved" data-h="akAfgoer" data-v="${esc(a.id)}" data-emne="${a.emne}">Afgør</button>`}`;
    const kort = a => raekke('ak-kort', a.id, a.emne === 'tip' ? 'paere' : 'gryde', `${a.emne === 'tip' ? 'Tippet' : 'Opskriften'} «${a.titel || ''}»`,
      `${grundTekst(a.grund)} · ${a.afgjort ? `afgjort ${tid(a.afgjort)}` : `modtaget ${tid(a.modtaget)}`}${a.paalidelig && !a.afgjort ? ' · pålidelig indberetter' : ''}`, kortKrop(a), !a.afgjort);
    const klageKrop = k => `
        <p class="lille">Over «<span data-tpdata>${esc(k.anmeldelser && k.anmeldelser.titel || '')}</span>» · ${tid(k.modtaget)}</p>
        <p class="lille">Afgørelsen: ${HANDLING[k.anmeldelser && k.anmeldelser.handling] || ''}. <span data-tpdata>${esc(k.anmeldelser && k.anmeldelser.begrundelse || '')}</span></p>
        <p class="tekst" data-tpdata>«${esc(k.forklaring || '')}»</p>
        <button type="button" class="knap hoved" data-h="akKlage" data-v="${esc(k.id)}" data-rolle="${k.rolle}">Svar på klagen</button>
        ${k.klager ? `<button type="button" class="knap" data-h="akAdvar" data-v="${esc(k.klager)}" data-grund="grundloese_klager" data-anm="${esc(k.anmeldelse_id)}">Advar for klager uden grund</button>` : ''}`;
    const klage = k => raekke('ak-klage', k.id, 'flag', `Klage fra ${k.rolle === 'ejer' ? 'ejeren' : 'anmelderen'}`, `Over «${k.anmeldelser && k.anmeldelser.titel || ''}» · ${tid(k.modtaget)}`, klageKrop(k), true);
    const f = Vaerksted.fane.ak, liste = h => `<div class="kort pr-rk-liste" data-tpid="ak-liste">${h}</div>`;
    app.innerHTML = `${Ikoner.tilbage('#/vaerksted')}
      <h1>Anmeldelser</h1>
      ${Vaerksted.faner('ak', f, [['venter', 'Venter', aabne.length || ''], ['afgjort', 'Afgjort'], ['klager', 'Klager', kl.length || ''], ['rapport', 'Rapport']])}
      ${Vaerksted.panel('ak', f, 'venter', `${aabne.length ? liste(aabne.map(kort).join('')) : '<p class="tomt">Ingen anmeldelser venter.</p>'}
        <p class="lille">Pålidelige indberettere står først (DSA art. 22). Afgør hurtigt og selv, uden automatik. Skriv fakta uden navne: de gemmes i gennemsigtighedsdatabasens format.</p>`)}
      ${Vaerksted.panel('ak', f, 'afgjort', `${afgjorte.length ? liste(afgjorte.map(kort).join('')) : '<p class="tomt">Ingen afgjorte de sidste 6 måneder.</p>'}`)}
      ${Vaerksted.panel('ak', f, 'klager', kl.length ? liste(kl.map(klage).join('')) : '<p class="tomt">Ingen klager venter.</p>')}
      ${Vaerksted.panel('ak', f, 'rapport', `<h2>Tilmelding</h2>
      <label class="skift"><input type="checkbox" id="ak-tilmelding" ${aaben ? 'checked' : ''}> <span>Alle voksne kan oprette en konto</span></label>
      <p class="lille">Slået fra: kun dem med en invitation.</p>
      <h2>Rapport og begrundelser</h2>
      <p class="lille">Gennemsigtighedsrapporten skal ud senest 28. februar for året før. Begrundelserne kan hentes samlet i databasens format.</p>
      <div class="rakke"><a class="knap" href="#/om/gennemsigtighed">Se rapporten</a>
        <button type="button" class="knap" id="ak-sor">${ik('hent')} Hent begrundelser (JSON)</button></div>`)}`;
    $('#ak-tilmelding').addEventListener('change', async e => {
      const ja = e.target.checked;
      try { await api('rpc/tilmelding_saet', { method: 'POST', body: { aaben: ja } }); toast(ja ? 'Alle voksne kan nu oprette en konto' : 'Kun inviterede kan oprette en konto'); }
      catch (err) { console.error(err); e.target.checked = !ja; fejlbesked('Det blev ikke gemt. Prøv igen om lidt.'); }
    });
    $('#ak-sor').addEventListener('click', async () => {
      try {
        const aar = new Date().getFullYear(), sor = await api('rpc/begrundelser_eksport', { method: 'POST', body: { aar } });
        const el = document.createElement('a');
        el.href = URL.createObjectURL(new Blob([JSON.stringify(sor, null, 2)], { type: 'application/json' }));
        el.download = `kogebog-begrundelser-${aar}.json`; document.body.append(el); el.click(); el.remove();
      } catch (err) { console.error(err); fejlbesked('Begrundelserne kunne ikke hentes. Prøv igen om lidt.'); }
    });
  }

  // Afgørelse (art. 17): handling, grundlag, regel, fakta (uden navne) og begrundelse til ejeren og anmelderen
  function afgoerArk(id, emne) {
    const d = ark(`<h2>Afgør anmeldelsen</h2>
      <form id="af-form" novalidate>
        <p class="fejlboks" id="af-fejl" role="alert" tabindex="-1" hidden></p>
        <fieldset class="kilde-valg"><legend>Hvad gør du?</legend>
          <label class="skift"><input type="radio" name="af-h" value="ingen"> <span>Intet. Det er ikke ulovligt og bryder ikke vilkårene</span></label>
          <label class="skift"><input type="radio" name="af-h" value="fjernet"> <span>Fjern ${emne === 'tip' ? 'tippet' : 'opskriften for alle andre end ejeren'}</span></label>
          ${emne === 'opskrift' ? '<label class="skift"><input type="radio" name="af-h" value="deling_stoppet"> <span>Stop delingen uden for husstanden</span></label>' : ''}</fieldset>
        <div id="af-mere" hidden>
          <fieldset class="kilde-valg"><legend>Hvad er brudt?</legend><div class="valgrakke">
            <label><input type="radio" name="af-g" value="lov"> <span>Loven</span></label>
            <label><input type="radio" name="af-g" value="vilkaar"> <span>Vilkårene</span></label></div></fieldset>
          <label for="af-regel">Regel</label><small>Fx «Ophavsretsloven § 2» eller «Vilkår punkt 4».</small>
          <input id="af-regel" type="text" maxlength="300" autocomplete="off">
          <label for="af-fakta">Fakta</label><small>Hvad du har set. Ingen navne: teksten gemmes til gennemsigtighedsdatabasen.</small>
          <textarea id="af-fakta" rows="3" maxlength="2000"></textarea>
        </div>
        <label for="af-begr">Begrundelse til ejeren og anmelderen</label><small>Kort og venlig. Mindst 10 tegn.</small>
        <textarea id="af-begr" rows="3" maxlength="2000"></textarea>
        <div class="rakke"><button class="knap annuller" type="button" data-h="lukArk">Annuller</button>
          <button class="knap hoved" type="submit">Gem afgørelsen</button></div>
      </form>`);
    const form = $('#af-form', d), boks = $('#af-fejl', d);
    form.addEventListener('change', () => { $('#af-mere', d).hidden = !form.elements['af-h'].value || form.elements['af-h'].value === 'ingen'; });
    form.addEventListener('submit', async e => {
      e.preventDefault(); boks.hidden = true;
      const h = form.elements['af-h'].value, g = form.elements['af-g'].value;
      const fejl = t => { boks.textContent = t; boks.hidden = false; boks.focus(); };
      if (!h) return fejl('Vælg, hvad du gør.');
      if (h !== 'ingen' && !g) return fejl('Vælg, om det er loven eller vilkårene.');
      const knap = form.querySelector('[type=submit]'); knap.disabled = true;
      try {
        await api('rpc/anmeldelse_afgoer', { method: 'POST', body: { anmeldelse: id, handling: h, grundlag: h === 'ingen' ? null : g,
          regel: $('#af-regel', d).value.trim() || null, fakta: $('#af-fakta', d).value.trim() || null, begrundelse: $('#af-begr', d).value.trim() } });
        lukArk(); toast('Afgørelsen er gemt. Ejeren og anmelderen kan se den under Beskeder.'); koe();
      } catch (err) { console.error(err); knap.disabled = false; fejl(fejlTekst(err, 'Afgørelsen blev ikke gemt. Prøv igen om lidt.')); }
    });
  }

  function klageArk(id, rolle) {
    const d = ark(`<h2>Svar på klagen</h2>
      <form id="ks-form" novalidate>
        <p class="fejlboks" id="ks-fejl" role="alert" tabindex="-1" hidden></p>
        <fieldset class="kilde-valg"><legend>Afgørelsen</legend>
          <label class="skift"><input type="radio" name="ks-r" value="fastholdt"> <span>Bliver stående</span></label>
          <label class="skift"><input type="radio" name="ks-r" value="omgjort"> <span>${rolle === 'ejer' ? 'Ændres: indholdet vises igen' : 'Ændres: anmeldelsen åbnes igen, og du afgør den på ny'}</span></label></fieldset>
        <label for="ks-svar">Svar til den, der klagede</label><small>Mindst 10 tegn.</small>
        <textarea id="ks-svar" rows="3" maxlength="2000"></textarea>
        <div class="rakke"><button class="knap annuller" type="button" data-h="lukArk">Annuller</button>
          <button class="knap hoved" type="submit">Send svar</button></div>
      </form>`);
    const form = $('#ks-form', d), boks = $('#ks-fejl', d);
    form.addEventListener('submit', async e => {
      e.preventDefault(); boks.hidden = true;
      const r = form.elements['ks-r'].value;
      if (!r) { boks.textContent = 'Vælg, om afgørelsen bliver stående eller ændres.'; boks.hidden = false; boks.focus(); return; }
      const knap = form.querySelector('[type=submit]'); knap.disabled = true;
      try {
        await api('rpc/klage_afgoer', { method: 'POST', body: { klage: id, omgjort: r === 'omgjort', svar: $('#ks-svar', d).value.trim() } });
        lukArk(); toast('Svaret er sendt'); koe();
      } catch (err) { console.error(err); knap.disabled = false; boks.textContent = fejlTekst(err, 'Svaret blev ikke gemt. Prøv igen om lidt.'); boks.hidden = false; boks.focus(); }
    });
  }

  // Art. 23: advarsel først, så pause (1-90 dage)
  function advarArk(profil, grund, anm) {
    const d = ark(`<h2>Advarsel eller pause</h2>
      <form id="av-form" novalidate>
        <p class="fejlboks" id="av-fejl" role="alert" tabindex="-1" hidden></p>
        <p class="lille">${grund === 'ulovligt_indhold' ? 'Gentagne, tydeligt ulovlige opskrifter.' : grund === 'grundloese_anmeldelser' ? 'Mange anmeldelser uden grund.' : 'Mange klager uden grund.'} En pause kræver en advarsel først.</p>
        <fieldset class="kilde-valg"><legend>Hvad giver du?</legend>
          <label class="skift"><input type="radio" name="av-s" value="0"> <span>En advarsel</span></label>
          <label class="skift"><input type="radio" name="av-s" value="30"> <span>En pause på 30 dage</span></label>
          <label class="skift"><input type="radio" name="av-s" value="90"> <span>En pause på 90 dage</span></label></fieldset>
        <label for="av-begr">Begrundelse til personen</label><small>Mindst 10 tegn.</small>
        <textarea id="av-begr" rows="3" maxlength="2000"></textarea>
        <div class="rakke"><button class="knap annuller" type="button" data-h="lukArk">Annuller</button>
          <button class="knap hoved" type="submit">Gem</button></div>
      </form>`);
    const form = $('#av-form', d), boks = $('#av-fejl', d);
    form.addEventListener('submit', async e => {
      e.preventDefault(); boks.hidden = true;
      const s = form.elements['av-s'].value;
      if (s === '') { boks.textContent = 'Vælg en advarsel eller en pause.'; boks.hidden = false; boks.focus(); return; }
      const knap = form.querySelector('[type=submit]'); knap.disabled = true;
      try {
        await api('rpc/advarsel_giv', { method: 'POST', body: { profil, grund, pause_dage: Number(s), begrundelse: $('#av-begr', d).value.trim(), anmeldelse: anm } });
        lukArk(); toast('Gemt. Personen kan se det under Beskeder.');
      } catch (err) { console.error(err); knap.disabled = false; boks.textContent = fejlTekst(err, 'Det blev ikke gemt. Prøv igen om lidt.'); boks.hidden = false; boks.focus(); }
    });
  }

  function politiArk(id) {
    const d = ark(`<h2>Fare for liv eller sikkerhed</h2>
      <p class="ark-tekst">Er der mistanke om en forbrydelse, der truer nogens liv eller sikkerhed, skal politiet have besked straks (DSA art. 18).</p>
      <ul class="sl-liste"><li>Akut fare: ring 112.</li><li>Ellers: ring 114, eller anmeld på <a href="https://politi.dk/anmeld" target="_blank" rel="noopener">politi.dk/anmeld</a>.</li>
        <li>Giv dem opskriften, anmeldelsen og det, du ved.</li></ul>
      <div class="rakke"><button class="knap annuller" type="button" data-h="lukArk">Annuller</button>
        <button class="knap hoved" type="button" id="po-ja">${ik('tjek')} Jeg har givet politiet besked</button></div>`);
    $('#po-ja', d).addEventListener('click', async e => {
      e.currentTarget.disabled = true;
      try { await api('rpc/anmeldelse_politi', { method: 'POST', body: { anmeldelse: id } }); lukArk(); toast('Gemt'); koe(); }
      catch (err) { console.error(err); fejlbesked('Det blev ikke gemt. Prøv igen om lidt.'); }
    });
  }

  function tvistArk(id) {
    const i = new Date().toISOString().slice(0, 10);
    const d = ark(`<h2>Registrér tvist</h2>
      <form id="tv-form" novalidate>
        <p class="lille">En sag hos et udenretsligt organ (DSA art. 21). Kun tal gemmes til rapporten.</p>
        <label for="tv-mod">Modtaget</label><input id="tv-mod" type="date" value="${i}">
        <label for="tv-afg">Afgjort (tom, hvis den ikke er afgjort)</label><input id="tv-afg" type="date">
        <label for="tv-res">Resultat</label><select id="tv-res"><option value="">Ikke afgjort</option><option value="fastholdt">Afgørelsen blev stående</option>
          <option value="delvist">Delvist ændret</option><option value="omgjort">Ændret</option><option value="ingen_afgoerelse">Ingen afgørelse</option></select>
        <label class="skift"><input type="checkbox" id="tv-gen"> <span>Resultatet er gennemført</span></label>
        <div class="rakke"><button class="knap annuller" type="button" data-h="lukArk">Annuller</button><button class="knap hoved" type="submit">Gem</button></div>
      </form>`);
    $('#tv-form', d).addEventListener('submit', async e => {
      e.preventDefault();
      const afg = $('#tv-afg', d).value || null, res = $('#tv-res', d).value || null;
      if (!!afg !== !!res) return fejlbesked('Udfyld både dato og resultat, eller ingen af dem.');
      try {
        await api('rpc/tvist_registrer', { method: 'POST', body: { anmeldelse: id, modtaget: $('#tv-mod', d).value, afgjort: afg, resultat: res, gennemfoert: res ? $('#tv-gen', d).checked : null } });
        lukArk(); toast('Tvisten er registreret');
      } catch (err) { console.error(err); fejlbesked('Det blev ikke gemt. Prøv igen om lidt.'); }
    });
  }

  Object.assign(H, {
    anmeldKlag(el) { klagArk(el.dataset.v); },
    akAfgoer(el) { afgoerArk(el.dataset.v, el.dataset.emne); },
    akKlage(el) { klageArk(el.dataset.v, el.dataset.rolle); },
    akAdvar(el) { advarArk(el.dataset.v, el.dataset.grund, el.dataset.anm || null); },
    akPoliti(el) { politiArk(el.dataset.v); },
    akTvist(el) { tvistArk(el.dataset.v); },
    async akPaalidelig(el) {
      el.disabled = true;
      try { await api('rpc/anmeldelse_paalidelig', { method: 'POST', body: { anmeldelse: el.dataset.v, ja: el.dataset.ja === 'true' } }); koe(); }
      catch (err) { console.error(err); el.disabled = false; fejlbesked('Det blev ikke gemt. Prøv igen om lidt.'); }
    }
  });

  return { ark: ark_, valgFor, hent, antal, beskederHtml, koe };
})();
