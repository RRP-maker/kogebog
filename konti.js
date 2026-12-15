// Skærmene til konti (profiler og husstande, fase 4): log ind eller opret konto i ét, og konti på denne enhed.
// Selve login ligger i konto.js. Ét spørgsmål ad gangen (valg 14). Fejl står øverst og ved feltet, og fokus flyttes til feltet (som i vaerksted.js).
// Indtil databasen låses (fase 7), virker appen også uden login. Kun inviterede kan oprette en konto (tilmeldingsvagten i databasen, valg 8).
const Konti = (() => {
  const ALDER = 'tilmeldingAlder'; // svaret på «Er du under 15 år?» ({ t, barn }), så det ikke skal gives igen efter Google. Gælder en time.
  const IKON = 'person'; // reserve, hvis en konto ingen ikon har
  const svaret = () => { const s = lager.hent(ALDER, null), t = s && (s.t || s); return t && Date.now() - t < 3600000 ? { barn: !!s.barn } : null; };
  let T = {}; // forløbet: { id, mail }

  // ---------- Fejl ----------
  const fejlBoks = '<p class="fejlboks" id="ko-fejl" role="alert" tabindex="-1" hidden></p>';
  const nulstilFejl = () => {
    const b = $('#ko-fejl'); if (b) { b.hidden = true; b.textContent = ''; }
    document.querySelectorAll('#app [aria-invalid]').forEach(f => { f.removeAttribute('aria-invalid'); f.setAttribute('aria-describedby', f.dataset.hint || ''); });
  };
  const visFejl = (felt, tekst, fokus = true) => {
    const b = $('#ko-fejl'); b.textContent = tekst; b.hidden = false;
    if (!felt) return b.focus();
    felt.setAttribute('aria-invalid', 'true'); felt.setAttribute('aria-describedby', ['ko-fejl', felt.dataset.hint].filter(Boolean).join(' ')); if (fokus) felt.focus();
  };
  const tekstAf = e => e instanceof Konto.KontoFejl ? e.message : ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Det virkede ikke. Prøv igen om lidt.';
  const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  // Knappen viser, at der arbejdes, og kan ikke trykkes to gange
  async function travl(knap, fn) {
    if (knap.disabled) return;
    knap.disabled = true; knap.setAttribute('aria-busy', 'true');
    try { await fn(); } finally { if (knap.isConnected) { knap.disabled = false; knap.removeAttribute('aria-busy'); } }
  }

  // Kort privatlivstekst ved tilmeldingen (lovgivning §12.1). Teksten står i om.js, så den kun findes ét sted.
  const privatliv = `<details class="ko-privat" data-tpid="ko-privat"><summary>Sådan bruger Kogebogen dine data</summary>${Om.KORT}
    <p class="lille"><a href="#/om/privatliv">Læs hele privatlivsteksten</a> · <a href="#/om/vilkaar">Vilkår</a> · <a href="#/om/gennemsigtighed">Gennemsigtighed</a> · <a href="#/om/kontakt">Kontakt</a></p></details>`;

  // ---------- Efter login ----------
  // Har kontoen en profil, gemmes navnet på enheden. Ellers skal den have et navn først. Siden hentes forfra (valg 3).
  async function efterLogin() {
    let p = [];
    try { p = await api(`profiler?id=eq.${enc(Konto.aktivId())}&select=navn,ikon`); } catch (e) { console.error(e); /* navnetrinnet tjekker igen */ }
    if (p.length) { Konto.gemProfil(p[0]); lager.gem('besked', `Du er logget ind som ${p[0].navn}.`); Konto.genstart('#/'); }
    else Konto.genstart('#/opret-konto'); // ny konto: alder, adgangskode og navn
    return new Promise(() => {}); // siden genindlæses
  }
  // Kaldes, før første side vises: Google kommer tilbage med ?code=, og en besked fra før genindlæsningen vises
  async function start() {
    try { if (await Konto.modtagRetur()) return efterLogin(); }
    catch (e) { console.error(e); lager.gem('besked', { fejl: tekstAf(e) }); if (!/^#\/(log-ind|opret-konto)/.test(location.hash)) location.replace('#/log-ind'); }
    const b = lager.hent('besked', null);
    if (b) { lager.fjern('besked'); setTimeout(() => b.fejl ? fejlbesked(b.fejl) : toast(b), 300); }
  }

  // ---------- Log ind eller opret konto: Google eller mail ----------
  function mailTrin() {
    const kendt = T.id && Konto.konti().find(k => k.id === T.id);
    const andre = Konto.konti().filter(k => k.fornyelse && k.id !== Konto.aktivId());
    const ude = !Konto.aktivId(); // ingen aktiv konto: kogebogen kan ikke ses uden login (profiler fase 7)
    // Log ind B (Sider E, 2.60.0): en velkomst og ét kort med Google, mail og adgangskode
    app.innerHTML = `${Ikoner.tilbage(ude && !Konto.konti().length ? null : '#/profil/konti')}
      <div class="forhaand" data-tpid="ko-velkomst">${kendt ? Profil.avatar(kendt.ikon, ' xl') : `<span class="velk-ikon" aria-hidden="true">${ik('gryde')}</span>`}
        <h1 class="fh-t" data-tpid="ko-velkomst-t">${kendt ? 'Log ind som <span data-tpdata>' + esc(kendt.navn || 'kontoen') + '</span>' : 'Hvad skal vi lave?'}</h1>
        <p class="lille" id="ko-kun-inviterede">${kendt && kendt.beskyttet ? 'Kontoen er beskyttet, så du skal logge ind for at bruge den.' : 'Opskrifter, tips og madplan for hele husstanden.'}</p></div>
      ${fejlBoks}
      <div class="kort glas login-k" data-tpid="ko-login">
        <h2>${kendt ? 'Log ind' : 'Kom i gang'}</h2>
        <button type="button" class="knap tilpas bred" id="ko-google" data-tpid="ko-google">Fortsæt med Google</button>
        <form id="ko-form" novalidate>
          <label for="ko-mail">Eller skriv din mail</label>
          <small id="ko-ny">Er du ny, laver vi din konto.</small>
          <input id="ko-mail" class="felt felt-m" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" enterkeyhint="send" value="${esc(T.mail || '')}" data-hint="ko-ny" aria-describedby="ko-ny">
          <button type="submit" class="knap hoved bred" data-tpid="ko-send-kode">Send en kode</button>
          <button type="button" class="link midt-l" id="ko-til-adg" data-tpid="ko-til-adgangskode">Brug adgangskode</button>
        </form></div>
      ${privatliv}
      ${andre.length ? `<h2>Konti på denne enhed</h2>
        <div class="rakke">${andre.map(k => `<button type="button" class="knap" data-h="kontoSkift" data-v="${esc(k.id)}" data-tpid="ko-skift">Skift til <span data-tpdata>${esc(k.navn || 'kontoen')}</span></button>`).join('')}</div>` : ''}`;
    // Er tilmeldingen ikke åben for alle (fase 9), står det her
    api('rpc/tilmelding_aaben', { method: 'POST', body: {} }).then(aaben => {
      if (aaben) return;
      const n = $('#ko-ny');
      if (n) n.textContent = 'Er du ny, laver vi din konto, hvis du har en invitation.';
    }).catch(() => {});
    const mail = $('#ko-mail');
    const tjek = () => {
      nulstilFejl(); T.mail = mail.value.trim();
      if (!T.mail) { visFejl(mail, 'Skriv din mail.'); return false; }
      if (!MAIL.test(T.mail)) { visFejl(mail, 'Skriv mailen som navn@eksempel.dk.'); return false; }
      return true;
    };
    $('#ko-form').addEventListener('submit', e => {
      e.preventDefault();
      if (!tjek()) return;
      travl(e.submitter || $('#ko-form [type=submit]'), async () => {
        try { await Konto.kodeSend(T.mail); kodeTrin(); }
        catch (err) { console.error(err); visFejl(mail, tekstAf(err)); }
      });
    });
    $('#ko-til-adg').addEventListener('click', () => { if (tjek()) adgangskodeTrin(); });
    $('#ko-google').addEventListener('click', e => travl(e.currentTarget, async () => {
      try { await Konto.google(); } catch (err) { console.error(err); visFejl(null, tekstAf(err)); }
    }));
  }

  // ---------- Kode fra mailen ----------
  function kodeTrin() {
    app.innerHTML = `${Ikoner.tilbage('#/profil/konti')}
      <h2>Skriv koden fra mailen</h2>
      <p class="lille" data-tpdata>Vi har sendt en kode på 6 cifre til ${esc(T.mail)}, hvis du har en konto eller en invitation. Koden virker i 10 minutter. Kom den ikke, så se i spam.</p>
      ${fejlBoks}
      <form id="ko-form" novalidate>
        <label for="ko-kode" class="lille">Kode</label>
        <input id="ko-kode" class="felt felt-m" type="text" inputmode="numeric" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" enterkeyhint="go">
        <button type="submit" class="knap hoved" data-tpid="ko-log-ind">${ik('tjek')} Fortsæt</button>
      </form>
      <div class="rakke">
        <button type="button" class="knap" id="ko-igen" data-tpid="ko-ny-kode">${ik('genindlaes')} Send en ny kode</button>
        <button type="button" class="knap" id="ko-skiftmail" data-tpid="ko-skift-mail">Skift mail</button>
      </div>`;
    const felt = $('#ko-kode'), form = $('#ko-form');
    felt.focus();
    form.addEventListener('submit', e => {
      e.preventDefault(); nulstilFejl();
      const kode = felt.value.replace(/\D/g, '');
      if (!kode) return visFejl(felt, 'Skriv koden fra mailen.');
      if (kode.length !== 6) return visFejl(felt, 'Koden har 6 cifre. Tjek, at du har skrevet dem alle.');
      travl(form.querySelector('[type=submit]'), async () => {
        try { await Konto.kodeTjek(T.mail, kode); await efterLogin(); }
        catch (err) { console.error(err); visFejl(felt, tekstAf(err)); }
      });
    });
    // 6 cifre skrevet eller sat ind: koden sendes med det samme
    felt.addEventListener('input', () => { if (felt.value.replace(/\D/g, '').length === 6 && !form.querySelector('[type=submit]').disabled) form.requestSubmit(); });
    $('#ko-igen').addEventListener('click', e => travl(e.currentTarget, async () => {
      nulstilFejl();
      try { await Konto.kodeSend(T.mail); toast('Der er sendt en ny kode'); felt.value = ''; felt.focus(); }
      catch (err) { console.error(err); visFejl(felt, tekstAf(err)); }
    }));
    $('#ko-skiftmail').addEventListener('click', mailTrin);
  }

  // ---------- Adgangskode (konti, der allerede har en) ----------
  function adgangskodeTrin() {
    app.innerHTML = `${Ikoner.tilbage('#/profil/konti')}
      <h2>Log ind med adgangskode</h2>
      <p class="lille" data-tpdata>Mail: ${esc(T.mail)}</p>
      ${fejlBoks}
      <form id="ko-form" novalidate>
        <input type="email" autocomplete="username" value="${esc(T.mail)}" hidden>
        <label for="ko-adgk" class="lille">Adgangskode</label>
        <input id="ko-adgk" class="felt felt-m" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" enterkeyhint="go">
        <label class="skift"><input type="checkbox" id="ko-vis"> <span>Vis adgangskoden</span></label>
        <button type="submit" class="knap hoved" data-tpid="ko-adg-ok">${ik('tjek')} Log ind</button>
      </form>
      <p class="lille">Glemt adgangskoden? Log ind med en kode på mail i stedet.</p>
      <div class="rakke">
        <button type="button" class="knap" id="ko-til-kode" data-tpid="ko-til-kode">Send en kode til mailen</button>
        <button type="button" class="knap" id="ko-skiftmail" data-tpid="ko-skift-mail">Skift mail</button>
      </div>`;
    const felt = $('#ko-adgk'), form = $('#ko-form');
    felt.focus();
    $('#ko-vis').addEventListener('change', e => { felt.type = e.target.checked ? 'text' : 'password'; });
    form.addEventListener('submit', e => {
      e.preventDefault(); nulstilFejl();
      if (!felt.value) return visFejl(felt, 'Skriv din adgangskode.');
      travl(form.querySelector('[type=submit]'), async () => {
        try { await Konto.logInd(T.mail, felt.value); await efterLogin(); }
        catch (err) { console.error(err); felt.value = ''; visFejl(felt, tekstAf(err)); } // adgangskoden bevares ikke efter et forkert forsøg
      });
    });
    $('#ko-til-kode').addEventListener('click', e => travl(e.currentTarget, async () => {
      try { await Konto.kodeSend(T.mail); kodeTrin(); }
      catch (err) { console.error(err); visFejl(null, tekstAf(err)); }
    }));
    $('#ko-skiftmail').addEventListener('click', mailTrin);
  }

  // ---------- Log ind ----------
  function logInd(id) { T = { id: id || null }; mailTrin(); }

  // ---------- Opret konto (Sider E, 2.60.0): navn C (navn, brugernavn, ikon og alder), adgangskode A (kun med mail), børn B ----------
  // Svarene gemmes på enheden en time (ALDER), så de ikke skal gives igen efter en genindlæsning. Kontoen oprettes først på sidste trin.
  function opret(trin) {
    const k = Konto.aktiv();
    if (trin === 'boern') return boernSide();
    if (!k) return location.replace('#/log-ind');
    if (k.navn) return location.replace('#/');
    if (trin === 'adgangskode' && svaret() && k.maade === 'email') return nyAdgangskodeTrin(k);
    navnTrin(k);
  }

  // Den nye konto slettes (kun en konto uden profil kan det) og logges ud på enheden
  async function fortryd(k) {
    try { await api('rpc/konto_fortryd', { method: 'POST', body: {} }); } catch (e) { console.error(e); }
    await Konto.logUd(k.id);
  }

  function boernSide() {
    app.innerHTML = `${Ikoner.tilbage('#/log-ind')}
      <h2>Børnekonti kommer snart</h2>
      <p>Snart kan børn under 15 år få deres egen konto, når en forælder har sagt ja. Indtil da kan du bruge Kogebogen sammen med en voksen.</p>
      <a class="knap" data-tpid="ko-til-forsiden" href="#/">${ik('hus')} Til forsiden</a>`;
  }

  // Profilen oprettes, og brugernavnet sættes bagefter (profil_opret kender det ikke)
  async function opretProfil(k, s) {
    try {
      await api('rpc/profil_opret', { method: 'POST', body: { navn: s.navn, ikon: s.ikon, under_15: !!s.barn, vilkaar: s.barn ? null : Om.VERSION } });
    } catch (err) {
      if (/allerede en profil/.test(err.message)) return efterLogin();
      if (/Børnekonti kommer snart/.test(err.message)) { lager.fjern(ALDER); await fortryd(k); return Konto.genstart('#/opret-konto/boern'); } // børnekonti er ikke åbne endnu
      throw err;
    }
    let bnFejl = false;
    if (s.bn) { try { await api(`profiler?id=eq.${enc(k.id)}`, { method: 'PATCH', body: { brugernavn: s.bn } }); } catch (e) { console.error(e); bnFejl = true; } }
    Konto.gemProfil({ navn: s.navn, ikon: s.ikon }); lager.fjern(ALDER);
    const bn = bnFejl ? ' Brugernavnet blev ikke gemt. Vælg det igen under Profil.' : '';
    lager.gem('besked', (s.barn ? `Hej ${s.navn}. Nu skal en forælder sige ja.` : `Velkommen, ${s.navn}. Din konto er klar.`) + bn);
    Konto.genstart(s.barn ? '#/konto' : '#/');
    return new Promise(() => {});
  }
  const forbindelse = err => ingenNet(err) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Kontoen blev ikke oprettet. Prøv igen om lidt.';

  // Navn C: viser øverst, hvordan andre ser dig, mens man skriver og vælger
  function navnTrin(k) {
    const s = lager.hent(ALDER, null) || {}, g = svaret() ? s : {};
    const ikon0 = g.ikon || Profil.tilfaeldigtIkon();
    app.innerHTML = `${Ikoner.tilbage(null)}
      <div class="forhaand" data-tpid="ko-forhaand" aria-hidden="true"><span id="ko-fh-av">${Profil.avatar(ikon0, ' xl')}</span>
        <b class="fh-t" id="ko-fh-navn" data-tpdata>${esc(g.navn || 'Dit navn')}</b><small id="ko-fh-bn" data-tpdata>Sådan ser andre dig</small></div>
      <h1 class="sr">Ny konto</h1>
      ${fejlBoks}
      <form id="ko-form" novalidate>
        <label for="ko-navn">Dit navn</label>
        <small id="ko-navn-hint">Din husstand og dine venner ser navnet og ikonet. Du kan ændre dem senere.</small>
        <input id="ko-navn" class="felt felt-m" type="text" autocomplete="nickname" autocapitalize="words" maxlength="40" enterkeyhint="next" value="${esc(g.navn || '')}" data-hint="ko-navn-hint" aria-describedby="ko-navn-hint">
        <label for="ko-bn">Brugernavn (valgfrit)</label>
        <small id="ko-bn-hint">Venner kan finde dig med det. 3-20 tegn: små bogstaver, tal, punktum og bundstreg.</small>
        <input id="ko-bn" class="felt felt-m" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="21" placeholder="@" value="${g.bn ? '@' + esc(g.bn) : ''}" data-hint="ko-bn-hint" aria-describedby="ko-bn-hint">
        ${Profil.ikonValg(ikon0)}
        <fieldset class="seg-rod" data-tpid="ko-alder"><legend>Er du under 15 år?</legend>
          <small id="ko-alder-hint">Vi spørger, fordi børn under 15 år skal have lov af en forælder.</small>
          <div class="seg">
            <label class="knap"><input type="radio" name="alder" value="ja" class="sr"${g.barn === true ? ' checked' : ''} aria-describedby="ko-alder-hint"><span>Ja</span></label>
            <label class="knap"><input type="radio" name="alder" value="nej" class="sr"${g.barn === false ? ' checked' : ''} aria-describedby="ko-alder-hint"><span>Nej</span></label>
          </div></fieldset>
        <div id="ko-barn" hidden><details class="ko-privat" data-tpid="ko-boern-privat"><summary>Sådan bruger Kogebogen dine data</summary>${Om.BOERN}</details>
          <p class="lille">Brug gerne kun dit fornavn. Bagefter skal en forælder sige ja, før du kan bruge Kogebogen.</p></div>
        <p class="lille" id="ko-voksen" hidden>Når du opretter kontoen, accepterer du <button type="button" class="link" data-h="omArk" data-v="vilkaar">vilkårene</button>. Læs også <button type="button" class="link" data-h="omArk" data-v="privatliv">privatlivsteksten</button>.</p>
        <button type="submit" class="knap hoved bred" data-tpid="ko-opret-profil">${k.maade === 'email' ? 'Det er mig ›' : 'Opret konto ›'}</button>
      </form>
      <button type="button" class="link midt-l" id="ko-fortryd" data-tpid="ko-fortryd">Fortryd, og slet den nye konto</button>`;
    const form = $('#ko-form'), felt = $('#ko-navn'), bn = $('#ko-bn');
    const bnNorm = () => bn.value.trim().replace(/^@/, '').toLowerCase();
    const alder = () => { const v = (form.querySelector('input[name=alder]:checked') || {}).value; return v ? v === 'ja' : null; };
    const forhaand = () => {
      $('#ko-fh-navn').textContent = felt.value.trim() || 'Dit navn';
      $('#ko-fh-bn').textContent = (bnNorm() ? '@' + bnNorm() + ' · ' : '') + 'Sådan ser andre dig';
      const i = (form.querySelector('input[name=ikon]:checked') || {}).value; if (i) $('#ko-fh-av').innerHTML = Profil.avatar(i, ' xl');
      const b = alder(); $('#ko-barn').hidden = b !== true; $('#ko-voksen').hidden = b !== false;
    };
    form.addEventListener('input', forhaand); form.addEventListener('change', forhaand); forhaand();
    // Brugernavnet tjekkes, når feltet forlades (som under Profil, brugernavn_tjek)
    const bnTjek = async () => { const v = bnNorm(); if (!v) return ''; try { return await api('rpc/brugernavn_tjek', { method: 'POST', body: { navn: v } }) || ''; } catch (e) { console.error(e); return ''; } };
    bn.addEventListener('blur', async () => { const t = await bnTjek(); if (t) visFejl(bn, t, false); else if (bn.getAttribute('aria-invalid')) nulstilFejl(); });
    form.addEventListener('submit', e => {
      e.preventDefault(); nulstilFejl();
      const navn = felt.value.trim().replace(/\s+/g, ' '), ikon = (form.querySelector('input[name=ikon]:checked') || {}).value, barn = alder();
      if (!navn) return visFejl(felt, 'Skriv dit navn.');
      if (navn.length > 40) return visFejl(felt, 'Navnet må højst have 40 tegn.');
      if (!ikon) return visFejl(form.querySelector('input[name=ikon]'), 'Vælg et ikon.');
      if (barn === null) return visFejl(form.querySelector('input[name=alder]'), 'Svar Ja eller Nej til, om du er under 15 år.');
      travl(form.querySelector('[type=submit]'), async () => {
        const t = await bnTjek(); if (t) return visFejl(bn, t);
        const svar = { t: Date.now(), barn, navn, ikon, bn: bnNorm() || null };
        lager.gem(ALDER, svar);
        if (k.maade === 'email') { location.hash = '#/opret-konto/adgangskode'; return; }
        try { await opretProfil(k, svar); } catch (err) { console.error(err); visFejl(felt, forbindelse(err)); }
      });
    });
    $('#ko-fortryd').addEventListener('click', e => travl(e.currentTarget, async () => { lager.fjern(ALDER); await fortryd(k); Konto.genstart('#/'); }));
  }

  // Adgangskode A: ét felt med krav, der tjekkes undervejs. Man kan springe over og bruge kode på mail.
  // Længde frem for regler om tegn, og ikke en af de mest brugte (NIST SP 800-63B). Listen er kort og fanger kun de værste.
  const MEST_BRUGTE = ['1234567890', '0123456789', '9876543210', '1234567891', '12345678910', '123456789a', 'a123456789', '1111111111', '0000000000', 'aaaaaaaaaa',
    'qwertyuiop', 'qwertyuiopå', 'asdfghjkl', 'asdfghjklæø', 'zxcvbnm123', '1q2w3e4r5t', '1qaz2wsx3edc', 'qwerty1234', 'qwerty12345', '1234qwerty', 'abcdefghij', 'abcd123456',
    'password12', 'password123', 'password1!', 'passw0rd12', 'iloveyou12', 'adgangskode', 'adgangskode1', 'adgangskode123', 'kodeord123', 'kodeordet1', 'hemmelighed', 'kogebogen1', 'kogebog123', 'kogebogen123', 'danmark123', 'sommer2026', 'vinter2026', 'kagemand123'];
  const ADG_MIN = 10;
  function nyAdgangskodeTrin(k) {
    const s = lager.hent(ALDER, null) || {};
    app.innerHTML = `${Ikoner.tilbage('#/opret-konto')}
      <div class="mini-mig" data-tpid="ko-mini-mig">${Profil.avatar(s.ikon)}<span data-tpdata>${esc(s.navn || '')}${s.bn ? ' · @' + esc(s.bn) : ''}</span></div>
      <h1>Vælg en adgangskode</h1>
      <p class="lille">Så kan du logge ind uden at vente på en kode i mailen.</p>
      ${fejlBoks}
      <form id="ko-form" novalidate>
        <input type="email" autocomplete="username" value="${esc(T.mail || '')}" hidden>
        <label for="ko-adgk">Adgangskode</label>
        <div class="pw-r"><input id="ko-adgk" class="felt felt-m" type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false" enterkeyhint="go" data-hint="ko-krav" aria-describedby="ko-krav">
          <button type="button" class="knap mini" id="ko-vis" aria-pressed="false" aria-label="Vis adgangskoden">Vis</button></div>
        <ul class="krav" id="ko-krav" data-tpid="ko-krav"><li data-k="laengde">${ik('tjek')}<span>Mindst ${ADG_MIN} tegn</span></li><li data-k="brugt">${ik('tjek')}<span>Ikke en af de mest brugte</span></li></ul>
        <p class="lille">Tip: tre-fire ord i træk er lette at huske og svære at gætte, fx «gryde sol cykel kage».</p>
        <button type="submit" class="knap hoved bred" data-tpid="ko-adg-ok">Opret konto ›</button>
      </form>
      <button type="button" class="link midt-l" id="ko-spring" data-tpid="ko-spring">Spring over. Jeg bruger kode på mail</button>`;
    const felt = $('#ko-adgk'), form = $('#ko-form'), vis = $('#ko-vis');
    const krav = v => ({ laengde: v.length >= ADG_MIN, brugt: !!v && !MEST_BRUGTE.includes(v.toLowerCase()) && !/^(.)\1+$/.test(v) && v.toLowerCase() !== String(T.mail || '').toLowerCase() });
    const opdater = () => { const r = krav(felt.value); form.querySelectorAll('.krav li').forEach(li => li.classList.toggle('opfyldt', r[li.dataset.k])); };
    felt.addEventListener('input', opdater);
    vis.addEventListener('click', () => { const v = felt.type === 'password'; felt.type = v ? 'text' : 'password'; vis.textContent = v ? 'Skjul' : 'Vis'; vis.setAttribute('aria-pressed', v); vis.setAttribute('aria-label', v ? 'Skjul adgangskoden' : 'Vis adgangskoden'); });
    const opret = async () => { try { await opretProfil(k, s); } catch (err) { console.error(err); visFejl(null, forbindelse(err)); } };
    form.addEventListener('submit', e => {
      e.preventDefault(); nulstilFejl();
      const r = krav(felt.value);
      if (!felt.value) return visFejl(felt, 'Vælg en adgangskode, eller tryk «Spring over».');
      if (!r.laengde) return visFejl(felt, `Adgangskoden skal have mindst ${ADG_MIN} tegn.`);
      if (!r.brugt) return visFejl(felt, 'Den adgangskode bruger mange. Vælg en anden, fx tre-fire ord i træk.');
      travl(form.querySelector('[type=submit]'), async () => {
        if (!T.adgOk) { // vælges kun én gang, også hvis profilen skal prøves igen
          try { await Konto.vaelgAdgangskode(felt.value); T.adgOk = true; }
          catch (err) { console.error(err); return visFejl(felt, tekstAf(err)); }
        }
        await opret();
      });
    });
    $('#ko-spring').addEventListener('click', e => travl(e.currentTarget, opret));
    felt.focus();
  }

  // ---------- Konti på denne enhed (sidekort: #/profil/konti) ----------
  function enhed() {
    const liste = Konto.konti(), a = Konto.aktivId();
    app.innerHTML = `${Ikoner.tilbage('#/profil')}
      <h1>Konti på denne enhed</h1>
      ${liste.length ? '<p class="lille">Skift mellem konti uden at logge ind igen. Hver konto ser kun sit eget.</p>'
        : '<p class="lille">Der er ingen konti på denne enhed endnu.</p>'}
      ${liste.map(k => {
        const navn = esc(k.navn || 'Ny konto'), mig = k.id === a;
        return `<article class="kort konto" data-tpid="ko-konto" data-tpinst="${esc(k.id)}">
          <div class="besk-top">${Profil.avatar(k.ikon || IKON)}<span class="besk-t"><strong data-tpdata>${navn}</strong></span></div>
          <p class="lille">${mig ? 'Du bruger den nu' : k.fornyelse ? 'Logget ind' : k.beskyttet ? 'Beskyttet. Log ind for at bruge den.' : 'Logget ud'}</p>
          ${mig ? `<p class="lille">Beskyttet betyder, at du skal logge ind igen for at komme tilbage til kontoen, og at tekst, du ikke har gemt, slettes. Slå det til, hvis andre bruger denne enhed.</p>` : ''}
          <div class="to-knap">
            <button type="button" class="knap" data-h="kontoUd" data-v="${esc(k.id)}" data-tpid="ko-log-ud" aria-label="Log ud af ${navn}">Log ud</button>
            ${mig ? `<button type="button" class="knap" data-h="kontoBeskyt" data-v="${esc(k.id)}" data-tpid="ko-beskyt" aria-pressed="${k.beskyttet ? 'true' : 'false'}">${ik('laas')} ${k.beskyttet ? 'Beskyttet' : 'Beskyt kontoen'}</button>`
              : `<button type="button" class="knap hoved" data-h="kontoSkift" data-v="${esc(k.id)}" data-tpid="ko-skift">${k.fornyelse ? 'Skift til ' : 'Log ind som '}${navn}</button>`}
          </div></article>`;
      }).join('')}
      <a class="knap bred" data-tpid="ko-tilfoej" href="#/log-ind">${ik('plus')} ${liste.length ? 'Tilføj konto' : 'Log ind'}</a>`;
  }

  Object.assign(H, {
    kontoSkift(el) { Konto.skift(el.dataset.v); },
    kontoBeskyt(el) {
      const k = Konto.konti().find(x => x.id === el.dataset.v); if (!k) return;
      Konto.beskyt(k.id, !k.beskyttet);
      toast(k.beskyttet ? 'Kontoen er ikke beskyttet mere' : 'Kontoen er beskyttet'); enhed();
    },
    async kontoUd(el) {
      const id = el.dataset.v, k = Konto.konti().find(x => x.id === id), mig = id === Konto.aktivId();
      if (!k) return;
      await Konto.logUd(id);
      if (mig) { lager.gem('besked', `${k.navn || 'Kontoen'} er logget ud`); return Konto.genstart('#/profil/konti'); }
      toast(`${k.navn || 'Kontoen'} er logget ud`); enhed();
    }
  });

  return { start, logInd, opret, enhed };
})();
