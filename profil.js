// Profil (profiler og husstande, fase 5): Profil-siden i bjælken, navn og ikon, indstillinger, der følger kontoen,
// personlige favoritter, rollen (Værkstedet), husstanden og invitationslinket.
// Kontoens login ligger i konto.js, skærmene til log ind i konti.js. Alt mod Supabase går gennem api().
const Profil = (() => {
  let P = { navn: null, ikon: null, rolle: null, husstande: [] }; // det, der er hentet om den aktive konto
  let klarOK;
  const klar = new Promise(r => { klarOK = r; }); // opfyldt, når profilen er hentet (eller hentningen fejlede)
  const navne = {}; // id -> visningsnavn, til mærket på opskrifter

  const erUdvikler = () => P.rolle === 'udvikler';
  // Er man i præcis én husstand, hører nye ting (opskrifter, stjerner) til den. Flere husstande: fase 6.
  const husstandId = () => P.husstande.length === 1 ? P.husstande[0].id : null;
  const husstandFelt = () => { const h = husstandId(); return h ? { husstand_id: h } : {}; };

  // Navnet i genitiv: «Mettes opskrift», «Rasmus' opskrift»
  const genitiv = n => /[sxz]$/i.test(n) ? n + "'" : n + 's';
  async function indlaesNavne(ids) {
    const nye = [...new Set((ids || []).filter(i => i && /^[0-9a-f-]{36}$/.test(i) && !(i in navne)))];
    if (!nye.length || !Konto.aktivId()) return;
    try { (await api(`profiler?id=in.(${nye.join(',')})&select=id,navn`)).forEach(p => { navne[p.id] = p.navn; }); } catch (e) { console.error(e); }
    nye.forEach(i => { if (!(i in navne)) navne[i] = null; });
  }
  // Mærket på en opskrift (valg 21): «Importeret opskrift» eller «[navn]s opskrift». Er kontoen slettet: «En tidligere brugers opskrift».
  function maerkeTekst(r) {
    if (r && r.kilde === 'importeret') return 'Importeret opskrift';
    const o = r && r.ophav;
    if (!o || o === 'importeret' || !Konto.aktivId()) return 'Min egen opskrift'; // uden login, eller før mærket blev sat
    return navne[o] ? `${genitiv(navne[o])} opskrift` : 'En tidligere brugers opskrift';
  }

  // ---------- Indstillinger, der følger kontoen (valg 9) ----------
  // lager (app.js) gemmer dem pr. konto på enheden, og herfra sendes de til konti.indstillinger. Serverens kopi vinder, når der er en.
  let sendTid = null;
  async function indSend() {
    sendTid = null;
    const id = Konto.aktivId(), o = id && lager.ind();
    if (!o) return;
    try { await api(`konti?id=eq.${enc(id)}`, { method: 'PATCH', body: { indstillinger: o } }); } catch (e) { console.error(e); }
  }
  function indAendret() { clearTimeout(sendTid); sendTid = setTimeout(indSend, 700); }
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && sendTid) { clearTimeout(sendTid); indSend(); } });

  // ---------- Bjælken ----------
  function navIkon() {
    const e = document.querySelector('#nav a[data-nav=profil] [data-ikon]'), k = Konto.aktiv();
    if (e) e.innerHTML = Ikoner.svg(k && k.ikon || 'person');
  }

  // ---------- Start (før første side) ----------
  async function start() {
    const id = Konto.aktivId();
    navIkon();
    if (!id) { klarOK(); return; }
    const hent = (async () => {
      const [pr, ko, ro, me] = await Promise.all([
        api(`profiler?id=eq.${enc(id)}&select=navn,ikon`), api(`konti?id=eq.${enc(id)}&select=indstillinger`),
        api('roller?select=rolle'), api(`medlemmer?profil_id=eq.${enc(id)}&select=husstand_id,godkendt,husstande(id,navn)`)]);
      P.rolle = ro.some(r => r.rolle === 'udvikler') ? 'udvikler' : null;
      P.husstande = me.filter(m => m.godkendt && m.husstande).map(m => ({ id: m.husstand_id, navn: m.husstande.navn }));
      if (pr[0]) {
        P.navn = pr[0].navn; P.ikon = pr[0].ikon; navne[id] = pr[0].navn;
        const k = Konto.aktiv();
        if (k && (k.navn !== pr[0].navn || k.ikon !== pr[0].ikon)) { Konto.gemProfil(pr[0]); navIkon(); }
      }
      const s = (ko[0] && ko[0].indstillinger) || {}, lokal = lager.ind() || {};
      if (Object.keys(s).length) {
        if (JSON.stringify(s) !== JSON.stringify(lokal)) { try { localStorage.setItem('kogebog_ind@' + id, JSON.stringify(s)); } catch (e) { /* privat tilstand */ } Tema.anvend(); Glas.anvend(); }
      } else if (Object.keys(lokal).length) indSend(); // første login: enhedens indstillinger bliver kontoens
    })();
    hent.catch(console.error).finally(klarOK);
    await Promise.race([hent.catch(() => {}), new Promise(r => setTimeout(r, 3000))]);
    // En invitation, man åbnede, før man loggede ind
    const v = lager.hent('ventendeLink', null);
    if (v) { lager.fjern('ventendeLink'); history.replaceState(null, '', location.pathname + '#/invitation/' + enc(v)); }
  }

  // ---------- Favoritter (personlige, valg 37). Husstandens favoritter kommer i fase 6. ----------
  // Med login: ens egne og husstandens. Uden login: som før (alle uden ejer).
  async function favoritter(felter = 'opskrift_id,profil_id', ekstra = '') {
    await klar;
    const id = Konto.aktivId(), hs = P.husstande.map(h => h.id);
    const filter = id ? `or=(profil_id.eq.${id}${hs.length ? `,husstand_id.in.(${hs.join(',')})` : ''})` : 'profil_id=is.null';
    return api(`favoritter?${filter}${ekstra ? '&' + ekstra : ''}&select=${felter}`);
  }
  async function saetFavorit(opskriftId, til) {
    const id = Konto.aktivId();
    if (!id) {
      if (til) await api('favoritter?on_conflict=opskrift_id,bruger_id', { method: 'POST', flet: true, body: { opskrift_id: opskriftId, bruger_id: FAELLES } });
      else await api(`favoritter?opskrift_id=eq.${enc(opskriftId)}&profil_id=is.null`, { method: 'DELETE' });
    } else if (til) await api('favoritter?on_conflict=opskrift_id,bruger_id', { method: 'POST', flet: true, body: { opskrift_id: opskriftId, bruger_id: id, profil_id: id } });
    else await api(`favoritter?opskrift_id=eq.${enc(opskriftId)}&profil_id=eq.${enc(id)}`, { method: 'DELETE' });
  }
  const erMin = f => Konto.aktivId() ? f.profil_id === Konto.aktivId() : true; // uden login er alle «mine»

  // ---------- Ikonvalg (bruges her og ved tilmeldingen) ----------
  const ikonValg = valgt => `<div class="ikonvalg-rod" role="radiogroup" aria-labelledby="ikonvalg-l" data-tpid="ikonvalg"><p class="lille" id="ikonvalg-l">Ikon</p>
    <div class="ikonvalg">${Ikoner.PROFIL.map(([id, navn]) => `<label><input type="radio" name="ikon" value="${id}"${id === valgt ? ' checked' : ''}><span class="ikonvalg-i" aria-hidden="true">${ik(id)}</span><span class="ikonvalg-t">${esc(navn)}</span></label>`).join('')}</div>
  </div>`;
  const tilfaeldigtIkon = () => Ikoner.PROFIL[Math.floor(Math.random() * Ikoner.PROFIL.length)][0];

  // ---------- Profil-siden (#/profil) ----------
  const link = (href, ikon, tekst, under, tpid) => `<a class="knap pr-link" data-tpid="${tpid}" href="${href}"><span class="pr-link-i">${ik(ikon)}</span><span class="pr-link-t">${esc(tekst)}${under ? `<small data-tpdata>${esc(under)}</small>` : ''}</span></a>`;
  async function side() {
    const k = Konto.aktiv();
    if (k) await Promise.race([klar, new Promise(r => setTimeout(r, 1500))]);
    const navn = (k && (P.navn || k.navn)) || '', ikon = (k && (P.ikon || k.ikon)) || 'person';
    const husnavne = P.husstande.map(h => h.navn).join(', ');
    app.innerHTML = `${Ikoner.tilbage('#/')}
      <h2>Profil</h2>
      ${k ? `<section class="kort pr-kort" data-tpid="pr-kort">
          <div class="pr-top"><span class="pr-ikon" aria-hidden="true">${ik(ikon)}</span>
            <div class="pr-navn"><strong data-tpdata>${esc(navn || 'Ny konto')}</strong><span class="lille" id="pr-mail" data-tpdata>&nbsp;</span></div></div>
          <button type="button" class="knap tilpas" data-tpid="pr-tilpas" data-h="profilTilpas">${ik('blyant')} Tilpas navn og ikon</button>
        </section>
        <p class="lille">Din mail ses kun af dig.</p>
        <a class="knap" data-tpid="pr-skift" href="#/profil/konti">${ik('person')} Skift konto</a>`
      : `<p class="lille">Du er ikke logget ind. Appen virker uden login lidt endnu. Snart skal alle have en konto.</p>
        <a class="knap hoved" data-tpid="pr-log-ind" href="#/log-ind">${ik('laasop')} Log ind</a>`}
      <div class="pr-liste">
        ${k ? link('#/profil/husstande', 'hus', 'Husstande', husnavne || 'Du er ikke med i en husstand endnu', 'pr-husstande') : ''}
        ${link('#/profil/konti', 'laas', 'Konti på denne enhed', '', 'pr-konti')}
        ${link('#/profil/indstillinger', 'tandhjul', 'Indstillinger', 'Udseende, lyde og hjælperen', 'pr-indstillinger')}
        ${!k || erUdvikler() ? link('#/vaerksted', 'designer', 'Værkstedet', 'Designer og ingredienser', 'pr-vaerksted') : ''}
      </div>`;
    if (k) Konto.bruger().then(u => { const e = $('#pr-mail'); if (e && u && u.email) e.textContent = u.email; }).catch(() => {});
  }

  // Arket «Tilpas navn og ikon»
  function tilpasArk() {
    const k = Konto.aktiv(); if (!k) return;
    const d = ark(`<h2>Tilpas navn og ikon</h2>
      <form id="pr-form" novalidate>
        <p class="fejlboks" id="pr-fejl" role="alert" hidden></p>
        <label for="pr-navn">Navn</label><small id="pr-navn-hint">Din husstand og dine venner ser navnet og ikonet.</small>
        <input id="pr-navn" type="text" autocomplete="nickname" autocapitalize="words" maxlength="40" value="${esc(P.navn || k.navn || '')}" aria-describedby="pr-navn-hint">
        ${ikonValg(P.ikon || k.ikon)}
        <div class="rakke"><button class="knap annuller" type="button" data-tpid="fortryd" data-h="lukArk">Annuller</button><button class="knap gem" data-tpid="gem" type="submit">${ik('tjek')} Gem</button></div>
      </form>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    const felt = $('#pr-navn', d), fejlBoks = $('#pr-fejl', d);
    const fejl = t => { fejlBoks.textContent = t; fejlBoks.hidden = false; felt.setAttribute('aria-invalid', 'true'); felt.focus(); };
    $('#pr-form', d).addEventListener('submit', async e => {
      e.preventDefault(); fejlBoks.hidden = true; felt.removeAttribute('aria-invalid');
      const navn = felt.value.trim().replace(/\s+/g, ' '), ikon = ($('input[name=ikon]:checked', d) || {}).value;
      if (!navn) return fejl('Skriv dit navn.');
      if (!ikon) return fejl('Vælg et ikon.');
      const knap = e.submitter || $('[type=submit]', d); knap.disabled = true;
      try {
        await api(`profiler?id=eq.${enc(Konto.aktivId())}`, { method: 'PATCH', body: { navn, ikon } });
        P.navn = navn; P.ikon = ikon; navne[Konto.aktivId()] = navn; Konto.gemProfil({ navn, ikon }); navIkon();
        lukArk(); toast('Gemt'); if (location.hash === '#/profil') side();
      } catch (err) { console.error(err); knap.disabled = false; fejl(ingenNet(err) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Det blev ikke gemt. Prøv igen om lidt.'); }
    });
  }

  // ---------- Husstande (#/profil/husstande) ----------
  async function husstande() {
    henter();
    await klar;
    const id = visning;
    const h = P.husstande;
    if (id !== visning) return;
    app.innerHTML = `${Ikoner.tilbage('#/profil')}
      <h2>Husstande</h2>
      <p class="lille">En husstand deler varer derhjemme, madplan og indkøb.</p>
      ${h.length ? `<div class="pr-liste">${h.map(x => link('#/profil/husstande/' + enc(x.id), 'hus', x.navn, '', 'pr-hus')).join('')}</div>`
        : '<p class="tomt">Du er ikke med i en husstand endnu. Få en invitation af en, du bor sammen med.</p>'}`;
  }

  // Én husstand: medlemmer og «Invitér»
  async function husstand(hid) {
    henter();
    await klar;
    const id = visning;
    const [hus, med] = await Promise.all([api(`husstande?id=eq.${enc(hid)}&select=id,navn`), api(`medlemmer?husstand_id=eq.${enc(hid)}&select=profil_id,godkendt,profiler(navn,ikon)`)]);
    if (id !== visning) return;
    if (!hus.length) { app.innerHTML = `${Ikoner.tilbage('#/profil/husstande')}<p class="tomt">Husstanden findes ikke, eller du er ikke med i den.</p>`; return; }
    app.innerHTML = `${Ikoner.tilbage('#/profil/husstande')}
      <h2 data-tpdata>${esc(hus[0].navn)}</h2>
      <h3>Medlemmer</h3>
      <ul class="ko-liste pr-medlemmer">${med.filter(m => m.godkendt).map(m => `<li class="ko-top" data-tpid="pr-medlem" data-tpinst="${esc(m.profil_id)}"><span class="ko-ikon" aria-hidden="true">${ik(m.profiler && m.profiler.ikon || 'person')}</span><strong data-tpdata>${esc(m.profiler ? m.profiler.navn : 'Ukendt')}</strong>${m.profil_id === Konto.aktivId() ? '<span class="lille"> (dig)</span>' : ''}</li>`).join('')}</ul>
      <button type="button" class="knap hoved" data-tpid="pr-inviter" data-h="profilInviter" data-v="${esc(hid)}">${ik('plus')} Invitér</button>`;
  }

  // Arket «Invitér»: et link, der virker i 14 dage
  async function inviter(hid, knap) {
    knap.disabled = true;
    let t;
    try { t = await api('rpc/link_opret', { method: 'POST', body: { art: 'husstand', husstand: hid } }); }
    catch (e) { console.error(e); knap.disabled = false; return fejlbesked(ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Linket blev ikke lavet. Prøv igen om lidt.'); }
    knap.disabled = false;
    const url = location.origin + location.pathname + '#/invitation/' + enc(t);
    const d = ark(`<h2>Invitér til husstanden</h2>
      <p class="lille">Send linket til den, du vil invitere. Den, der åbner det og siger ja, kommer med i husstanden. Linket virker i 14 dage.</p>
      <p class="lille">Kogebogen er stadig lukket for nye konti. Den, du inviterer, skal også have en invitation fra Rasmus for at kunne oprette sig.</p>
      <label for="pr-url">Linket</label>
      <input id="pr-url" type="text" readonly value="${esc(url)}" autocomplete="off">
      <div class="rakke"><button class="knap annuller" type="button" data-tpid="fortryd" data-h="lukArk">Luk</button>
        ${navigator.share ? '<button class="knap" type="button" id="pr-del">Del</button>' : ''}
        <button class="knap hoved" type="button" id="pr-kopier">${ik('tjek')} Kopiér linket</button></div>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    $('#pr-url', d).addEventListener('focus', e => e.target.select());
    $('#pr-kopier', d).addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(url); toast('Linket er kopieret'); }
      catch (e) { const f = $('#pr-url'); f.focus(); f.select(); toast('Markér linket, og kopiér det'); }
    });
    const del = $('#pr-del', d);
    if (del) del.addEventListener('click', () => navigator.share({ title: 'Kogebogen', text: 'Du er inviteret til min husstand i Kogebogen.', url }).catch(() => {}));
  }

  // ---------- Invitationen (#/invitation/<token>) ----------
  // Før man er logget ind, kan appen ikke se, hvad linket er (databasen svarer kun med login), så siden siger det kort og husker linket.
  async function invitation(token) {
    if (!Konto.aktiv()) {
      lager.gem('ventendeLink', token);
      app.innerHTML = `${Ikoner.tilbage('#/')}
        <h2>Du er inviteret</h2>
        <p class="tekst">Nogen har inviteret dig til en husstand i Kogebogen. Log ind, eller opret en konto, så kan du se, hvem det er, og sige ja.</p>
        <a class="knap hoved" data-tpid="inv-log-ind" href="#/log-ind">${ik('laasop')} Log ind eller opret konto</a>`;
      return;
    }
    henter();
    let v;
    try { v = await api('rpc/link_vis', { method: 'POST', body: { token } }); }
    catch (e) {
      console.error(e);
      app.innerHTML = `${Ikoner.tilbage('#/profil')}<h2>Invitationen</h2><p class="tekst">${ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Linket virker ikke mere. Det kan være for gammelt eller allerede brugt. Bed om et nyt.'}</p>`;
      return;
    }
    if (v.slags !== 'husstand') { app.innerHTML = `${Ikoner.tilbage('#/profil')}<h2>Invitationen</h2><p class="tekst">Det her link er ikke en invitation til en husstand.</p>`; return; }
    const fra = v.fra ? v.fra.navn : 'En bruger';
    app.innerHTML = `${Ikoner.tilbage('#/profil')}
      <h2>Du er inviteret</h2>
      <p class="tekst"><span data-tpdata>${esc(fra)}</span> inviterer dig til husstanden <span data-tpdata>${esc(v.husstand || '')}</span>.</p>
      <p class="lille">I en husstand deler I varer derhjemme, madplan og indkøb.</p>
      <div class="rakke"><button class="knap annuller" type="button" data-tpid="inv-nej" data-h="invitationNej">Nej tak</button>
        <button class="knap hoved" type="button" data-tpid="inv-ja" data-h="invitationJa" data-v="${esc(token)}">${ik('tjek')} Ja tak</button></div>`;
  }

  Object.assign(H, {
    profilTilpas() { tilpasArk(); },
    profilInviter(el) { inviter(el.dataset.v, el); },
    invitationNej() { location.hash = '#/profil'; },
    async invitationJa(el) {
      el.disabled = true;
      try {
        const svar = await api('rpc/link_brug', { method: 'POST', body: { token: el.dataset.v } });
        if (svar && svar.venter) { toast('Du er sat på ventelisten. En voksen skal sige ja.'); location.hash = '#/profil'; return; }
        lager.gem('besked', 'Du er med i husstanden.'); Konto.genstart('#/profil/husstande'); // husstanden hentes forfra
      } catch (e) { console.error(e); el.disabled = false; fejlbesked(/dit eget link/.test(e.message) ? 'Det er dit eget link. Send det til den, du vil invitere.' : ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Det virkede ikke. Linket kan være for gammelt. Prøv igen om lidt.'); }
    }
  });

  return { start, klar, side, husstande, husstand, invitation, indAendret, navIkon, erUdvikler, husstandId, husstandFelt, favoritter, saetFavorit, erMin, ikonValg, tilfaeldigtIkon, indlaesNavne, maerkeTekst };
})();
