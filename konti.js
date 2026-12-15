// Skærmene til konti (profiler og husstande, fase 4): log ind eller opret konto i ét, og konti på denne enhed.
// Selve login ligger i konto.js. Ét spørgsmål ad gangen (valg 14). Fejl står øverst og ved feltet, og fokus flyttes til feltet (som i vaerksted.js).
// Indtil databasen låses (fase 7), virker appen også uden login. Kun inviterede kan oprette en konto (tilmeldingsvagten i databasen, valg 8).
const Konti = (() => {
  const ALDER = 'tilmeldingAlder'; // svaret på «Er du under 15 år?» ({ t, barn }), så det ikke skal gives igen efter Google. Gælder en time.
  const IKON = 'person'; // reserve, hvis en konto ingen ikon har
  const svaret = () => { const s = lager.hent(ALDER, null), t = s && (s.t || s); return t && Date.now() - t < 3600000 ? { barn: !!s.barn } : null; };
  let T = {}; // forløbet: { id, mail }

  // ---------- Fejl ----------
  const fejlBoks = '<p class="fejlboks" id="ko-fejl" role="alert" hidden></p>';
  const nulstilFejl = () => {
    const b = $('#ko-fejl'); if (b) { b.hidden = true; b.textContent = ''; }
    document.querySelectorAll('#app [aria-invalid]').forEach(f => { f.removeAttribute('aria-invalid'); f.setAttribute('aria-describedby', f.dataset.hint || ''); });
  };
  const visFejl = (felt, tekst) => {
    const b = $('#ko-fejl'); b.textContent = tekst; b.hidden = false;
    if (!felt) return b.focus();
    felt.setAttribute('aria-invalid', 'true'); felt.setAttribute('aria-describedby', ['ko-fejl', felt.dataset.hint].filter(Boolean).join(' ')); felt.focus();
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
    app.innerHTML = `${Ikoner.tilbage(ude && !Konto.konti().length ? null : '#/profil/konti')}
      <h2 data-tpdata>${kendt ? 'Log ind som ' + esc(kendt.navn || 'kontoen') : 'Log ind eller opret konto'}</h2>
      ${ude && !kendt ? '<p class="tekst" id="ko-kun-inviterede">Kogebogen kræver en konto.</p>' : ''}
      ${kendt && kendt.beskyttet ? '<p class="lille">Kontoen er beskyttet, så du skal logge ind for at bruge den.</p>' : ''}
      ${fejlBoks}
      <button type="button" class="knap" id="ko-google" data-tpid="ko-google">Fortsæt med Google</button>
      <p class="lille" id="ko-ny">Eller brug din mail. Er du ny, laver vi din konto.</p>
      <form id="ko-form" novalidate>
        <label for="ko-mail" class="lille">Mail</label>
        <input id="ko-mail" class="felt felt-m" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" enterkeyhint="send" value="${esc(T.mail || '')}">
        <button type="submit" class="knap hoved" data-tpid="ko-send-kode">${ik('tjek')} Send en kode til mailen</button>
        <button type="button" class="knap" id="ko-til-adg" data-tpid="ko-til-adgangskode">${ik('laas')} Brug adgangskode i stedet</button>
      </form>
      ${privatliv}
      ${andre.length ? `<h2>Konti på denne enhed</h2>
        <div class="rakke">${andre.map(k => `<button type="button" class="knap" data-h="kontoSkift" data-v="${esc(k.id)}" data-tpid="ko-skift">Skift til <span data-tpdata>${esc(k.navn || 'kontoen')}</span></button>`).join('')}</div>` : ''}`;
    // Er tilmeldingen ikke åben for alle (fase 9), står det her
    api('rpc/tilmelding_aaben', { method: 'POST', body: {} }).then(aaben => {
      if (aaben) return;
      const t = $('#ko-kun-inviterede'), n = $('#ko-ny');
      if (t) t.textContent = 'Kogebogen kræver en konto. Lige nu kan kun dem, der har fået en invitation, lave en ny.';
      if (n) n.textContent = 'Eller brug din mail. Er du ny, laver vi din konto, hvis du har en invitation.';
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

  // ---------- Opret konto: alder, mail, kode eller adgangskode, navn ----------
  // En ny konto (efter koden eller Google): alder, adgangskode (kun med mail) og navn
  function opret(trin) {
    const k = Konto.aktiv();
    if (trin === 'boern') return boernSide();
    if (!k) return location.replace('#/log-ind');
    if (k.navn) return location.replace('#/');
    if (!trin) return alderTrin(k);
    if (!svaret()) return location.replace('#/opret-konto');
    if (trin === 'adgangskode') return nyAdgangskodeTrin(k);
    navnTrin(k);
  }

  // Spørgsmålet kommer lige efter koden. Et barn under 15 får en låst konto, til en forælder siger ja (fase 11). Er børnekonti ikke åbne, slettes den igen (valg 8 og 14)
  function alderTrin(k) {
    app.innerHTML = `${Ikoner.tilbage(null)}
      <h2>Ny konto</h2>
      ${fejlBoks}
      <form id="ko-form" novalidate>
        <fieldset class="kilde-valg" data-tpid="ko-alder"><legend>Er du under 15 år?</legend>
          <div class="valgrakke">
            <label><input type="radio" name="alder" value="ja"> <span>Ja</span></label>
            <label><input type="radio" name="alder" value="nej"> <span>Nej</span></label>
          </div></fieldset>
        <p class="lille">Vi spørger, fordi børn under 15 år skal have lov af en forælder.</p>
        <button type="submit" class="knap hoved" data-tpid="ko-fortsaet">Fortsæt</button>
      </form>`;
    $('#ko-form').addEventListener('submit', e => {
      e.preventDefault(); nulstilFejl();
      const v = ($('#ko-form input[name=alder]:checked') || {}).value;
      if (!v) return visFejl($('#ko-form input[name=alder]'), 'Vælg Ja eller Nej.');
      lager.gem(ALDER, { t: Date.now(), barn: v === 'ja' });
      location.hash = k.maade === 'email' ? '#/opret-konto/adgangskode' : '#/opret-konto/navn';
    });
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

  function nyAdgangskodeTrin(k) {
    app.innerHTML = `${Ikoner.tilbage(null)}
      <h2>Vælg en adgangskode</h2>
      ${fejlBoks}
      <form id="ko-form" novalidate>
        <input type="email" autocomplete="username" value="${esc(T.mail || '')}" hidden>
        <label for="ko-adgk" class="lille">Adgangskode</label>
        <p class="lille" id="ko-adgk-hint">Mindst 8 tegn. Flere ord i træk er lette at huske, fx «gryde sol cykel kage». Du kan altid logge ind med en kode på mail i stedet.</p>
        <input id="ko-adgk" class="felt felt-m" type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false" enterkeyhint="go" data-hint="ko-adgk-hint" aria-describedby="ko-adgk-hint">
        <label class="skift"><input type="checkbox" id="ko-vis"> <span>Vis adgangskoden</span></label>
        <button type="submit" class="knap hoved" data-tpid="ko-adg-ok">${ik('tjek')} Fortsæt</button>
      </form>`;
    const felt = $('#ko-adgk'), form = $('#ko-form');
    felt.focus();
    $('#ko-vis').addEventListener('change', e => { felt.type = e.target.checked ? 'text' : 'password'; });
    form.addEventListener('submit', e => {
      e.preventDefault(); nulstilFejl();
      if (!felt.value) return visFejl(felt, 'Vælg en adgangskode.');
      if (felt.value.length < 8) return visFejl(felt, 'Adgangskoden skal have mindst 8 tegn.');
      travl(form.querySelector('[type=submit]'), async () => {
        try { await Konto.vaelgAdgangskode(felt.value); location.hash = '#/opret-konto/navn'; }
        catch (err) { console.error(err); visFejl(felt, tekstAf(err)); }
      });
    });
  }

  function navnTrin(k) {
    const barn = (svaret() || {}).barn;
    app.innerHTML = `${Ikoner.tilbage(null)}
      <h2>Navn og ikon</h2>
      ${fejlBoks}
      <form id="ko-form" novalidate>
        <label for="ko-navn" class="lille">Navn</label>
        <p class="lille" id="ko-navn-hint">${barn ? 'Brug gerne kun dit fornavn. ' : ''}Din husstand og dine venner ser navnet og ikonet. Du kan ændre dem senere.</p>
        <input id="ko-navn" class="felt felt-m" type="text" autocomplete="nickname" autocapitalize="words" maxlength="40" enterkeyhint="done" data-hint="ko-navn-hint" aria-describedby="ko-navn-hint">
        ${Profil.ikonValg(Profil.tilfaeldigtIkon())}
        ${barn ? `<details class="ko-privat" data-tpid="ko-boern-privat" open><summary>Sådan bruger Kogebogen dine data</summary>${Om.BOERN}</details>
          <p class="lille">Bagefter skal en forælder sige ja, før du kan bruge Kogebogen.</p>`
        : '<p class="lille">Når du opretter profilen, accepterer du <button type="button" class="link" data-h="omArk" data-v="vilkaar">vilkårene</button>. Læs også <button type="button" class="link" data-h="omArk" data-v="privatliv">privatlivsteksten</button>.</p>'}
        <button type="submit" class="knap gem" data-tpid="ko-opret-profil">${ik('tjek')} Opret profil</button>
      </form>
      <button type="button" class="knap annuller" id="ko-fortryd" data-tpid="ko-fortryd">Fortryd, og slet den nye konto</button>`;
    const felt = $('#ko-navn'), form = $('#ko-form');
    felt.focus();
    form.addEventListener('submit', e => {
      e.preventDefault(); nulstilFejl();
      const navn = felt.value.trim().replace(/\s+/g, ' '), ikon = (form.querySelector('input[name=ikon]:checked') || {}).value;
      if (!navn) return visFejl(felt, 'Skriv dit navn.');
      if (!ikon) return visFejl(form.querySelector('input[name=ikon]'), 'Vælg et ikon.');
      if (navn.length > 40) return visFejl(felt, 'Navnet må højst have 40 tegn.');
      travl(form.querySelector('[type=submit]'), async () => {
        try {
          await api('rpc/profil_opret', { method: 'POST', body: { navn, ikon, under_15: !!barn, vilkaar: barn ? null : Om.VERSION } });
          Konto.gemProfil({ navn, ikon }); lager.fjern(ALDER);
          lager.gem('besked', barn ? `Hej ${navn}. Nu skal en forælder sige ja.` : `Velkommen, ${navn}. Din konto er klar.`); Konto.genstart('#/');
        } catch (err) {
          if (/allerede en profil/.test(err.message)) return efterLogin();
          if (/Børnekonti kommer snart/.test(err.message)) { lager.fjern(ALDER); await fortryd(k); return Konto.genstart('#/opret-konto/boern'); } // børnekonti er ikke åbne endnu
          console.error(err); visFejl(felt, ingenNet(err) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Profilen blev ikke oprettet. Prøv igen om lidt.');
        }
      });
    });
    $('#ko-fortryd').addEventListener('click', e => travl(e.currentTarget, async () => { await fortryd(k); Konto.genstart('#/'); }));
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
