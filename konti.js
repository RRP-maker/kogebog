// Skærmene til konti (profiler og husstande, fase 4): log ind, opret konto og konti på denne enhed.
// Selve login ligger i konto.js. Ét spørgsmål ad gangen (valg 14). Fejl står øverst og ved feltet, og fokus flyttes til feltet (som i vaerksted.js).
// Indtil databasen låses (fase 7), virker appen også uden login. Kun inviterede kan oprette en konto (tilmeldingsvagten i databasen, valg 8).
const Konti = (() => {
  const ALDER = 'tilmeldingAlder'; // tidspunktet for svaret «Nej» til «Er du under 15 år?», så det ikke skal gives igen efter Google. Gælder en time.
  const IKON = 'gryde'; // alle får gryden, til profilikonerne kommer (fase 5)
  const over15 = () => Date.now() - lager.hent(ALDER, 0) < 3600000;
  let T = {}; // forløbet: { ny, id, mail, type }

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

  // Kort privatlivstekst ved tilmeldingen (lovgivning §12.1, udkast). Godkendes og flyttes til «Om Kogebogen» i fase 9.
  const privatliv = `<details class="ko-privat" data-tpid="ko-privat"><summary>Sådan bruger Kogebogen dine data</summary>
    <ul class="lille" data-tpdata>
      <li>Rasmus Refslund Pedersen driver Kogebogen som privatperson og er dataansvarlig.</li>
      <li>Kogebogen gemmer din mail, dit navn og det, du laver: opskrifter, billeder, tips, varer, madplan og indkøb.</li>
      <li>Det bruges kun til, at appen virker for dig og dem, du deler med. Ingen ser din mail.</li>
      <li>Ingen reklamer, ingen sporing, intet salg af data. Data ligger hos Supabase i Sverige.</li>
      <li>Vil du have dine data eller slette din konto, så skriv til Rasmusrefslund@outlook.dk.</li>
    </ul></details>`;

  // ---------- Efter login ----------
  // Har kontoen en profil, gemmes navnet på enheden. Ellers skal den have et navn først. Siden hentes forfra (valg 3).
  async function efterLogin() {
    let p = [];
    try { p = await api(`profiler?id=eq.${enc(Konto.aktivId())}&select=navn,ikon`); } catch (e) { console.error(e); /* navnetrinnet tjekker igen */ }
    if (p.length) { Konto.gemProfil(p[0]); lager.gem('besked', `Du er logget ind som ${p[0].navn}.`); Konto.genstart('#/'); }
    else Konto.genstart(over15() ? '#/opret-konto/navn' : '#/opret-konto');
    return new Promise(() => {}); // siden genindlæses
  }
  // Kaldes, før første side vises: Google kommer tilbage med ?code=, og en besked fra før genindlæsningen vises
  async function start() {
    try { if (await Konto.modtagRetur()) return efterLogin(); }
    catch (e) { console.error(e); lager.gem('besked', { fejl: tekstAf(e) }); if (!/^#\/(log-ind|opret-konto)/.test(location.hash)) location.replace('#/log-ind'); }
    const b = lager.hent('besked', null);
    if (b) { lager.fjern('besked'); setTimeout(() => b.fejl ? fejlbesked(b.fejl) : toast(b), 300); }
  }

  // ---------- Mail (log ind og opret konto) ----------
  function mailTrin() {
    const { ny } = T, kendt = T.id && Konto.konti().find(k => k.id === T.id);
    const andre = ny ? [] : Konto.konti().filter(k => k.fornyelse && k.id !== Konto.aktivId());
    app.innerHTML = `${Ikoner.tilbage(ny ? '#/opret-konto' : '#/profil/konti')}
      <h2 data-tpdata>${ny ? 'Opret konto' : kendt ? 'Log ind som ' + esc(kendt.navn || 'kontoen') : 'Log ind'}</h2>
      ${kendt && kendt.beskyttet ? '<p class="lille">Kontoen er beskyttet, så du skal logge ind for at bruge den.</p>' : ''}
      ${fejlBoks}
      <form id="ko-form" novalidate>
        <label for="ko-mail" class="lille">Mail</label>
        <input id="ko-mail" class="felt felt-m" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" enterkeyhint="send" value="${esc(T.mail || '')}">
        <button type="submit" class="knap hoved" data-tpid="ko-send-kode">${ik('tjek')} Send en kode til mailen</button>
        <button type="button" class="knap" id="ko-til-adg" data-tpid="ko-til-adgangskode">${ik('laas')} ${ny ? 'Vælg en adgangskode i stedet' : 'Brug adgangskode i stedet'}</button>
      </form>
      <p class="lille">Eller brug din Google-konto.</p>
      <button type="button" class="knap" id="ko-google" data-tpid="ko-google">Fortsæt med Google</button>
      ${ny ? privatliv : `${andre.length ? `<h2>Konti på denne enhed</h2>
        <div class="rakke">${andre.map(k => `<button type="button" class="knap" data-h="kontoSkift" data-v="${esc(k.id)}" data-tpid="ko-skift">Skift til <span data-tpdata>${esc(k.navn || 'kontoen')}</span></button>`).join('')}</div>` : ''}
        <h2>Ny i Kogebogen?</h2>
        <p class="lille">Du skal have en invitation for at oprette en konto.</p>
        <a class="knap" data-tpid="ko-opret-link" href="#/opret-konto">${ik('plus')} Opret konto</a>`}`;
    const mail = $('#ko-mail');
    if (!T.mail) mail.focus();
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
        try { await Konto.kodeSend(T.mail, ny); T.type = 'email'; kodeTrin(); }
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
    const { ny } = T;
    app.innerHTML = `${Ikoner.tilbage(ny ? '#/opret-konto' : '#/profil/konti')}
      <h2>Skriv koden fra mailen</h2>
      <p class="lille" data-tpdata>Vi har sendt en kode på 6 cifre til ${esc(T.mail)}${ny ? '' : ', hvis der er en konto med den mail'}. Koden virker i 10 minutter. Kom den ikke, så se i spam.</p>
      ${T.type === 'signup' ? '<p class="lille">Har du allerede en konto med den mail, kommer der ingen kode. Log ind i stedet.</p>' : ''}
      ${fejlBoks}
      <form id="ko-form" novalidate>
        <label for="ko-kode" class="lille">Kode</label>
        <input id="ko-kode" class="felt felt-m" type="text" inputmode="numeric" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" enterkeyhint="go">
        <button type="submit" class="knap hoved" data-tpid="ko-log-ind">${ik('tjek')} ${ny ? 'Fortsæt' : 'Log ind'}</button>
      </form>
      <div class="rakke">
        ${T.type === 'signup' ? '' : `<button type="button" class="knap" id="ko-igen" data-tpid="ko-ny-kode">${ik('genindlaes')} Send en ny kode</button>`}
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
        try { await Konto.kodeTjek(T.mail, kode, T.type); await efterLogin(); }
        catch (err) { console.error(err); visFejl(felt, tekstAf(err)); }
      });
    });
    // 6 cifre skrevet eller sat ind: koden sendes med det samme
    felt.addEventListener('input', () => { if (felt.value.replace(/\D/g, '').length === 6 && !form.querySelector('[type=submit]').disabled) form.requestSubmit(); });
    $('#ko-igen')?.addEventListener('click', e => travl(e.currentTarget, async () => {
      nulstilFejl();
      try { await Konto.kodeSend(T.mail, T.ny); toast('Der er sendt en ny kode'); felt.value = ''; felt.focus(); }
      catch (err) { console.error(err); visFejl(felt, tekstAf(err)); }
    }));
    $('#ko-skiftmail').addEventListener('click', mailTrin);
  }

  // ---------- Adgangskode ----------
  function adgangskodeTrin() {
    const { ny } = T;
    app.innerHTML = `${Ikoner.tilbage(ny ? '#/opret-konto' : '#/profil/konti')}
      <h2>${ny ? 'Vælg en adgangskode' : 'Log ind med adgangskode'}</h2>
      <p class="lille" data-tpdata>Mail: ${esc(T.mail)}</p>
      ${fejlBoks}
      <form id="ko-form" novalidate>
        <input type="email" autocomplete="username" value="${esc(T.mail)}" hidden>
        <label for="ko-adgk" class="lille">Adgangskode</label>
        ${ny ? '<p class="lille" id="ko-adgk-hint">Mindst 8 tegn. Flere ord i træk er lette at huske, fx «gryde sol cykel kage».</p>' : ''}
        <input id="ko-adgk" class="felt felt-m" type="password" autocomplete="${ny ? 'new-password' : 'current-password'}" autocapitalize="off" spellcheck="false" enterkeyhint="go"${ny ? ' data-hint="ko-adgk-hint" aria-describedby="ko-adgk-hint"' : ''}>
        <label class="skift"><input type="checkbox" id="ko-vis"> <span>Vis adgangskoden</span></label>
        <button type="submit" class="knap hoved" data-tpid="ko-adg-ok">${ik('tjek')} ${ny ? 'Fortsæt' : 'Log ind'}</button>
      </form>
      ${ny ? '' : '<p class="lille">Glemt adgangskoden? Log ind med en kode på mail i stedet.</p>'}
      <div class="rakke">
        ${ny ? '' : `<button type="button" class="knap" id="ko-til-kode" data-tpid="ko-til-kode">Send en kode til mailen</button>`}
        <button type="button" class="knap" id="ko-skiftmail" data-tpid="ko-skift-mail">Skift mail</button>
      </div>`;
    const felt = $('#ko-adgk'), form = $('#ko-form');
    felt.focus();
    $('#ko-vis').addEventListener('change', e => { felt.type = e.target.checked ? 'text' : 'password'; });
    form.addEventListener('submit', e => {
      e.preventDefault(); nulstilFejl();
      const kode = felt.value;
      if (!kode) return visFejl(felt, 'Skriv din adgangskode.');
      if (ny && kode.length < 8) return visFejl(felt, 'Adgangskoden skal have mindst 8 tegn.');
      travl(form.querySelector('[type=submit]'), async () => {
        try {
          if (!ny) { await Konto.logInd(T.mail, kode); return efterLogin(); }
          const r = await Konto.opret(T.mail, kode);
          if (r.bekraeft) { T.type = 'signup'; return kodeTrin(); }
          await efterLogin();
        } catch (err) { console.error(err); felt.value = ''; visFejl(felt, tekstAf(err)); } // adgangskoden bevares ikke efter et forkert forsøg
      });
    });
    $('#ko-til-kode')?.addEventListener('click', e => travl(e.currentTarget, async () => {
      try { await Konto.kodeSend(T.mail, false); T.type = 'email'; kodeTrin(); }
      catch (err) { console.error(err); visFejl(null, tekstAf(err)); }
    }));
    $('#ko-skiftmail').addEventListener('click', mailTrin);
  }

  // ---------- Log ind ----------
  function logInd(id) { T = { ny: false, id: id || null }; mailTrin(); }

  // ---------- Opret konto: alder, mail, kode eller adgangskode, navn ----------
  function opret(trin) {
    const k = Konto.aktiv();
    if (!trin) return alderTrin(k);
    if (trin === 'boern') return boernSide(k);
    if (trin === 'navn') return navnTrin(k);
    if (!over15()) return location.replace('#/opret-konto');
    T = { ny: true }; mailTrin();
  }

  // Spørgsmålet kommer først, så et barn ikke får en konto uden en forælders ja (valg 8 og 14)
  function alderTrin(k) {
    app.innerHTML = `${Ikoner.tilbage(k && !k.navn ? null : '#/log-ind')}
      <h2>Opret konto</h2>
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
      if (v === 'ja') { lager.fjern(ALDER); location.hash = '#/opret-konto/boern'; return; }
      lager.gem(ALDER, Date.now());
      location.hash = k && !k.navn ? '#/opret-konto/navn' : '#/opret-konto/mail';
    });
  }

  async function boernSide(k) {
    if (k && !k.navn) await Konto.logUd(k.id); // en konto fra Google uden profil bliver ikke til noget
    app.innerHTML = `${Ikoner.tilbage('#/opret-konto')}
      <h2>Børnekonti kommer snart</h2>
      <p>Snart kan børn under 15 år få deres egen konto, når en forælder har sagt ja. Indtil da kan du bruge Kogebogen sammen med en voksen.</p>
      <a class="knap" data-tpid="ko-til-forsiden" href="#/">${ik('hus')} Til forsiden</a>`;
  }

  function navnTrin(k) {
    if (!k) return location.replace('#/log-ind');
    if (k.navn) return location.replace('#/');
    if (!over15()) return location.replace('#/opret-konto');
    app.innerHTML = `${Ikoner.tilbage(null)}
      <h2>Hvad skal vi kalde dig?</h2>
      ${fejlBoks}
      <form id="ko-form" novalidate>
        <label for="ko-navn" class="lille">Navn</label>
        <p class="lille" id="ko-navn-hint">Din husstand og dine venner ser navnet. Du kan ændre det senere.</p>
        <input id="ko-navn" class="felt felt-m" type="text" autocomplete="nickname" autocapitalize="words" maxlength="40" enterkeyhint="done" data-hint="ko-navn-hint" aria-describedby="ko-navn-hint">
        <button type="submit" class="knap gem" data-tpid="ko-opret-profil">${ik('tjek')} Opret profil</button>
      </form>
      ${privatliv}
      <button type="button" class="knap annuller" id="ko-fortryd" data-tpid="ko-fortryd">Fortryd og log ud</button>`;
    const felt = $('#ko-navn'), form = $('#ko-form');
    felt.focus();
    form.addEventListener('submit', e => {
      e.preventDefault(); nulstilFejl();
      const navn = felt.value.trim().replace(/\s+/g, ' ');
      if (!navn) return visFejl(felt, 'Skriv dit navn.');
      if (navn.length > 40) return visFejl(felt, 'Navnet må højst have 40 tegn.');
      travl(form.querySelector('[type=submit]'), async () => {
        try {
          await api('rpc/profil_opret', { method: 'POST', body: { navn, ikon: IKON, under_15: false } });
          Konto.gemProfil({ navn, ikon: IKON }); lager.fjern(ALDER);
          lager.gem('besked', `Velkommen, ${navn}. Din konto er klar.`); Konto.genstart('#/');
        } catch (err) {
          if (/allerede en profil/.test(err.message)) return efterLogin();
          console.error(err); visFejl(felt, ingenNet(err) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Profilen blev ikke oprettet. Prøv igen om lidt.');
        }
      });
    });
    $('#ko-fortryd').addEventListener('click', async () => { await Konto.logUd(k.id); Konto.genstart('#/'); });
  }

  // ---------- Konti på denne enhed (sidekort: #/profil/konti) ----------
  // Tilbage går til Indstillinger, til Profil findes (fase 5)
  function enhed() {
    const liste = Konto.konti(), a = Konto.aktivId();
    app.innerHTML = `${Ikoner.tilbage('#/mere')}
      <h2>Konti på denne enhed</h2>
      ${liste.length ? '<p class="lille">Skift mellem konti uden at logge ind igen. Hver konto ser kun sit eget.</p>'
        : '<p class="lille">Du er ikke logget ind. Appen virker uden login lidt endnu. Snart skal alle have en konto.</p>'}
      <ul class="ko-liste">${liste.map(k => {
        const navn = esc(k.navn || 'Ny konto'), mig = k.id === a;
        return `<li class="kort ko-konto" data-tpid="ko-konto" data-tpinst="${esc(k.id)}">
          <span class="ko-top"><span class="ko-ikon" aria-hidden="true">${ik(k.ikon || IKON)}</span><strong data-tpdata>${navn}</strong></span>
          <span class="lille">${mig ? 'Du bruger den nu' : k.fornyelse ? 'Logget ind' : k.beskyttet ? 'Beskyttet. Log ind for at bruge den.' : 'Logget ud'}</span>
          ${mig ? `<label class="skift"><input type="checkbox" id="ko-beskyt" data-tpid="ko-beskyt" ${k.beskyttet ? 'checked' : ''}> <span>Beskyt kontoen</span></label>
            <p class="lille">Når du skifter til en anden konto, skal du logge ind igen for at komme tilbage, og tekst, du ikke har gemt, slettes. Slå det til, hvis andre bruger denne enhed.</p>` : ''}
          <div class="rakke">
            ${mig ? '' : `<button type="button" class="knap hoved" data-h="kontoSkift" data-v="${esc(k.id)}" data-tpid="ko-skift">${k.fornyelse ? 'Skift til' : 'Log ind som'} <span data-tpdata>${navn}</span></button>`}
            <button type="button" class="knap" data-h="kontoUd" data-v="${esc(k.id)}" data-tpid="ko-log-ud" aria-label="Log ud af ${navn}">Log ud</button>
          </div></li>`;
      }).join('')}</ul>
      <a class="knap" data-tpid="ko-tilfoej" href="#/log-ind">${ik('plus')} ${liste.length ? 'Tilføj konto' : 'Log ind'}</a>`;
    $('#ko-beskyt')?.addEventListener('change', e => {
      Konto.beskyt(a, e.target.checked);
      toast(e.target.checked ? 'Kontoen er beskyttet' : 'Kontoen er ikke beskyttet mere');
    });
  }

  Object.assign(H, {
    kontoSkift(el) { Konto.skift(el.dataset.v); },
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
