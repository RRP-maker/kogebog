// Venner og deling uden for husstanden (profiler og husstande, fase 10, valg 19-22).
// Venner (#/profil/venner), venne-link og QR, landingssiderne #/ven/<token> og #/del/<token>, arket «Hvem kan se den?»,
// «Giv opskriften videre», «Kopiér til mine» og en delt importeret opskrift (uden billedet fra kilden).
// Databasen afgør, hvem der må hvad (10-deling.sql). Alt går gennem api().
const Deling = (() => {
  const mig = () => Konto.aktivId();
  const adresse = sti => location.origin + location.pathname + sti;
  // Databasens egne beskeder (42501 og raise) er skrevet til brugeren. Andre fejl får en standardtekst.
  function svarTekst(e, std = 'Det virkede ikke. Prøv igen om lidt.') {
    if (ingenNet(e)) return 'Ingen forbindelse. Tjek nettet, og prøv igen.';
    try { const j = JSON.parse(String(e.message).replace(/^\d+ /, '')); if (j && j.message && /^(42501|P0001)$/.test(j.code)) return j.message; } catch (x) { /* ikke JSON */ }
    return std;
  }
  const person = (p, hoejre = '', tpid = 've-person') => `<li class="pr-rk" data-tpid="${tpid}" data-tpinst="${esc(p.id)}">${Profil.avatar(p.ikon)}<span class="pr-rk-t"><a class="pe-link" href="#/profil/person/${enc(p.id)}"><span data-tpdata>${esc(p.navn)}</span></a>${p.brugernavn ? `<small data-tpdata>@${esc(p.brugernavn)}</small>` : ''}</span>${hoejre}</li>`;
  const miniKnap = (h, v, tekst, kl = '', navn = '') => `<button type="button" class="knap mini${kl ? ' ' + kl : ''}" data-h="${h}" data-v="${esc(v)}"${navn ? ` aria-label="${esc(navn)}"` : ''}>${tekst}</button>`;

  // ---------- Et link med QR-kode og «Del» (invitation, venne-link, «Send til en person») ----------
  function linkArk({ titel, tekst, url, delTekst, qrNavn }) {
    const d = ark(`<h2>${titel}</h2>
      ${tekst}
      <div class="qr-ramme">${QR.svg(url, qrNavn || 'QR-kode med linket')}</div>
      <label for="dl-url">Linket</label>
      <input id="dl-url" type="text" readonly value="${esc(url)}" autocomplete="off">
      <div class="rakke"><button class="knap annuller" type="button" data-tpid="fortryd" data-h="lukArk">Luk</button>
        ${navigator.share ? '<button class="knap" type="button" id="dl-del">Del</button>' : ''}
        <button class="knap hoved" type="button" id="dl-kopier">${ik('tjek')} Kopiér linket</button></div>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    $('#dl-url', d).addEventListener('focus', e => e.target.select());
    $('#dl-kopier', d).addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(url); toast('Linket er kopieret'); }
      catch (e) { const f = $('#dl-url'); f.focus(); f.select(); toast('Markér linket, og kopiér det'); }
    });
    const del = $('#dl-del', d);
    if (del) del.addEventListener('click', () => navigator.share({ title: 'Kogebogen', text: delTekst, url }).catch(() => {}));
    return d;
  }

  // ---------- Venner (#/profil/venner) ----------
  let V = null; // svaret fra mine_venner
  const FANER = ['venner', 'find', 'inviter']; let venFane = 'venner'; // fanen huskes, når siden tegnes igen efter et svar
  const hentVenner = async () => (V = await api('rpc/mine_venner', { method: 'POST', body: {} }));
  async function venner() {
    const id = visning;
    henter();
    try { await hentVenner(); }
    catch (e) { console.error(e); if (id === visning) app.innerHTML = `${Ikoner.tilbage('#/profil')}<h2>Venner</h2><p class="tekst">${svarTekst(e, 'Vennerne kunne ikke hentes. Prøv igen om lidt.')}</p>`; return; }
    if (id !== visning) return;
    const v = V;
    const delt = await delte();
    if (id !== visning) return;
    if (!FANER.includes(venFane) || (venFane === 'venner' && !v.venner.length && !v.fra_mig.length)) venFane = v.venner.length || v.fra_mig.length ? 'venner' : 'find';
    const antalOps = pid => delt.filter(x => x.ejer === pid).length;
    const kort = p => { const n = antalOps(p.id); return Profil.venkort(p, n ? `${n} ${n === 1 ? 'opskrift' : 'opskrifter'}` : 'Ven', { href: '#/profil/person/' + enc(p.id), tpid: 've-person' }); };
    const venterRaekker = v.fra_mig.map(p => person(p, miniKnap('venFjern', p.id, 'Træk tilbage', '', 'Træk anmodningen til ' + p.navn + ' tilbage'), 've-venter')).join('');
    const mine = `<div class="vengitter" data-tpid="ve-gitter">${v.venner.map(kort).join('')}<button type="button" class="kort venkort ny" data-tpid="ve-ny" data-h="venFane" data-v="find">${ik('plus')}<strong>Find en ven</strong></button></div>
      ${v.venner.length ? '' : '<p class="tomt">Du har ingen venner endnu. Send dit venne-link, eller find dem ved søgning.</p>'}
      ${venterRaekker ? `<h2>Venter på svar</h2><ul class="kort pr-rk-liste" data-tpid="ve-venter-liste">${venterRaekker}</ul>` : ''}`;
    const find = `<form id="ve-soeg-form" role="search" novalidate>
        <label for="ve-soeg">Søg efter navn eller @brugernavn</label><small id="ve-soeg-hint">Du finder kun dem, der selv har slået «Kan findes ved søgning» til.</small>
        <div class="soegblok" data-tpid="ve-soegblok"><input id="ve-soeg" data-tpid="ve-soeg" type="search" autocomplete="off" maxlength="40" aria-describedby="ve-soeg-hint"><button type="submit" class="knap mini soeg-omfang" data-tpid="ve-soeg-knap">Søg</button></div>
      </form>
      <div id="ve-resultat" aria-live="polite"></div>
      <label class="skift" for="ve-findes" data-tpid="ve-findes"><input type="checkbox" id="ve-findes"${v.kan_findes ? ' checked' : ''}${v.maa_findes || v.kan_findes ? '' : ' disabled'} aria-describedby="ve-findes-hint"> <span>Kan findes ved søgning</span></label>
      <small id="ve-findes-hint">${v.kan_findes ? 'Andre kan finde dig, når de skriver dit navn eller brugernavn. De ser kun navn, brugernavn og ikon.' : v.maa_findes ? 'Slår du det til, kan andre finde dig, når de skriver dit navn eller brugernavn. De ser kun navn, brugernavn og ikon.' : 'Din forælder skal give lov, før andre kan finde dig.'}</small>`;
    const inviter = `<h2>Dit venne-link</h2>
      <p class="lille">Send linket, eller lad en ven skanne QR-koden. Den, der åbner det, kan sende dig en venneanmodning. Linket virker i 14 dage.</p>
      <button type="button" class="knap" data-tpid="ve-link" data-h="venneLink">${ik('link')} Vis dit venne-link</button>`;
    const fane = (k, navn, tael) => `<button type="button" class="chip${venFane === k ? ' valgt' : ''}" role="tab" id="ve-fane-${k}" aria-selected="${venFane === k}" aria-controls="ve-panel-${k}" data-tpid="ve-fane-${k}" data-h="venFane" data-v="${k}">${navn}${tael ? ` <small class="tael" data-tpdata>${tael}</small>` : ''}</button>`;
    const panel = (k, html) => `<section id="ve-panel-${k}" role="tabpanel" aria-labelledby="ve-fane-${k}" data-tpid="ve-panel-${k}"${venFane === k ? '' : ' hidden'}>${html}</section>`;
    app.innerHTML = `${Ikoner.tilbage('#/profil')}
      <h1>Venner</h1>
      <p class="lille">Du vælger selv, hvilke opskrifter dine venner kan se. I ser hinandens navn og ikon, ikke mail.</p>
      ${!v.maa_venner ? '<p class="tekst">Din forælder skal give lov, før du kan få venner.</p>' : `
      ${v.til_mig.length ? `<h2>Venter på dit svar <small class="tael" data-tpdata>${v.til_mig.length}</small></h2>${v.til_mig.map(p => Profil.besked({ ikon: p.ikon, navn: esc(p.navn), tekst: 'Vil være venner med dig', tpid: 've-anmodning', tpinst: p.id,
        nej: miniKnap('venSvar', 'nej:' + p.id, 'Nej tak', '', 'Nej tak til ' + p.navn), ja: miniKnap('venSvar', 'ja:' + p.id, 'Ja tak', 'gem', 'Ja tak til ' + p.navn) })).join('')}` : ''}
      <div class="filter filter-egne" data-tpid="ve-faner" role="tablist" aria-label="Venner"><div class="kapsel"><div class="kapsel-rul" data-glid=".chip.valgt">${fane('venner', 'Venner', v.venner.length || '')}${fane('find', 'Find')}${fane('inviter', 'Inviter')}</div></div></div>
      ${panel('venner', mine)}${panel('find', find)}${panel('inviter', inviter)}`}`;
    Glid.alle(app);
    const f = $('#ve-findes');
    if (f) f.addEventListener('change', async () => {
      f.disabled = true;
      try {
        await api(`konti?id=eq.${enc(mig())}`, { method: 'PATCH', body: { kan_findes: f.checked } });
        V.kan_findes = f.checked; $('#ve-findes-hint').textContent = f.checked ? 'Andre kan finde dig, når de skriver dit navn eller brugernavn. De ser kun navn, brugernavn og ikon.' : 'Slår du det til, kan andre finde dig, når de skriver dit navn eller brugernavn. De ser kun navn, brugernavn og ikon.'; toast(f.checked ? 'Andre kan nu finde dig ved søgning' : 'Ingen kan finde dig ved søgning');
      } catch (e) { console.error(e); f.checked = !f.checked; fejlbesked(svarTekst(e, 'Det blev ikke gemt. Prøv igen om lidt.')); }
      f.disabled = !V.maa_findes && !f.checked;
    });
    const form = $('#ve-soeg-form');
    if (form) form.addEventListener('submit', async e => {
      e.preventDefault();
      const felt = $('#ve-soeg'), q = felt.value.trim(), ud = $('#ve-resultat');
      if (q.length < 2) { ud.innerHTML = '<p class="fejlboks">Skriv mindst to bogstaver.</p>'; felt.focus(); return; }
      ud.innerHTML = '<p class="lille henter-sen">Søger…</p>';
      let r;
      try { r = await api('rpc/profil_soeg', { method: 'POST', body: { tekst: q } }); }
      catch (err) { console.error(err); ud.innerHTML = `<p class="fejlboks">${esc(svarTekst(err, 'Søgningen virkede ikke. Prøv igen om lidt.'))}</p>`; return; }
      const status = p => V.venner.some(x => x.id === p.id) ? '<span class="lille">Ven</span>'
        : V.fra_mig.some(x => x.id === p.id) ? '<span class="lille">Venter på svar</span>'
        : V.til_mig.some(x => x.id === p.id) ? miniKnap('venSvar', 'ja:' + p.id, 'Ja tak', 'hoved', 'Ja tak til ' + p.navn)
        : miniKnap('venAnmod', p.id, 'Send anmodning', 'hoved', 'Send venneanmodning til ' + p.navn);
      r.forEach(p => fundne.set(p.id, p));
      ud.innerHTML = r.length ? `<ul class="kort pr-rk-liste">${r.map(p => person(p, status(p), 've-fundet')).join('')}</ul>`
        : '<p class="tomt">Ingen passer. Personen har måske ikke slået «Kan findes ved søgning» til. Send dit venne-link i stedet.</p>';
    });
  }

  // ---------- En andens profil (#/profil/person/<id>, udkast 2: «Mettes profil») ----------
  // Tre tilstande: ikke venner, venner og i samme husstand. Kun personer, man må se (profilens RLS: kan_se_profil), eller som lige er fundet ved søgning.
  const fundne = new Map(); // id -> { navn, ikon, brugernavn } fra den seneste søgning (en fremmed kan ikke hentes på id)
  async function personSide(pid) {
    const id = visning;
    if (pid === mig()) { location.replace('#/profil'); return; }
    henter();
    let p, v, ops, delt;
    try {
      [p, v, ops, delt] = await Promise.all([api(`profiler?id=eq.${enc(pid)}&select=id,navn,ikon,brugernavn`).then(r => r[0] || fundne.get(pid) || null), hentVenner(),
        api(`opskrifter?ejer=eq.${enc(pid)}&select=id,titel,kategori,koekken,husstand_id&order=titel`).catch(() => []), delte()]);
    } catch (e) { console.error(e); if (id === visning) app.innerHTML = `${Ikoner.tilbage('#/profil/venner')}<p class="tekst">${svarTekst(e, 'Profilen kunne ikke hentes. Prøv igen om lidt.')}</p>`; return; }
    if (id !== visning) return;
    if (!p) { app.innerHTML = `${Ikoner.tilbage('#/profil/venner')}<h1>Profil</h1><p class="tekst">Du kan ikke se den her profil. Find personen under Venner, eller bed om et venne-link.</p><a class="knap" href="#/profil/venner">${ik('venner')} Venner</a>`; return; }
    const navn = esc(p.navn), ven = v.venner.some(x => x.id === pid), venter = v.fra_mig.some(x => x.id === pid), spoerger = v.til_mig.some(x => x.id === pid);
    const hus = Profil.alleHus().filter(h => (h.medlemmer || []).some(m => m.id === pid && m.godkendt)), styrer = Profil.alleHus().filter(h => h.styrer && !hus.includes(h));
    const venskab = ven ? `<span class="ok">${ik('tjek')}I er venner</span><button type="button" class="knap mini annuller" data-tpid="pe-fjern" data-h="venFjern" data-v="${esc(pid)}">Fjern som ven</button>`
      : venter ? `<span class="ok vent">${ik('ur')}Venter på svar</span>`
      : spoerger ? `<button type="button" class="knap hoved" data-tpid="pe-ja" data-h="venSvar" data-v="ja:${esc(pid)}">${ik('tjek')} Ja tak</button><p class="lille">${navn} vil være venner med dig.</p>`
      : v.maa_venner ? `<button type="button" class="knap hoved" data-tpid="pe-anmod" data-h="venAnmod" data-v="${esc(pid)}">Send anmodning</button>`
      : '<p class="lille">Din forælder skal give lov, før du kan få venner.</p>';
    const husstand = hus.length ? `<span class="ok">${ik('tjek')}I bor sammen</span><p class="lille" data-tpdata>${esc(hus.map(h => h.navn).join(', '))}</p>`
      : styrer.length ? `${styrer.map(h => `<button type="button" class="knap" data-tpid="pe-inviter" data-h="profilInviter" data-v="${esc(h.id)}">Invitér til ${styrer.length > 1 ? esc(h.navn) : 'min husstand'}</button>`).join('')}<p class="lille">Du får et link, som du sender til ${navn}.</p>`
      : '<p class="lille">Kun voksne i en husstand kan invitere.</p>';
    const alle = new Map(hus.length ? [] : ops.map(o => [o.id, o])); // i samme husstand ser I alle hinandens opskrifter i Opskrifter: her står kun det, der er delt uden for husstanden
    delt.filter(o => o.ejer === pid && !alle.has(o.id)).forEach(o => alle.set(o.id, { ...o, laast: o.begraenset }));
    const ret = o => `<a class="pe-ret" data-tpid="pe-ret" href="#/opskrifter/${o.id}"><span class="thumb ${o.kategori ? katKl(o.kategori) : 'kat kat-andet'}" aria-hidden="true">${ik(katIkon(o.kategori))}</span>
      <span class="ret-t"><span data-tpdata>${esc(o.titel || 'Uden titel')}</span>${o.kategori ? `<small class="kt" data-tpdata>${esc([o.kategori, o.koekken].filter(Boolean).join(' · '))}</small>` : ''}</span>
      <span class="pil" aria-hidden="true">${ik(o.laast ? 'laas' : 'frem')}</span></a>`;
    app.innerHTML = `${Ikoner.tilbage('#/profil/venner')}
      <section class="kort pr-kort" data-tpid="pe-kort"><div class="pr-top"><span class="avatar" aria-hidden="true">${ik(p.ikon || 'person')}</span>
        <div class="pr-navn"><h1 class="pr-navnet" data-tpdata>${navn}</h1>${p.brugernavn ? `<small data-tpdata>@${esc(p.brugernavn)}</small>` : ''}</div></div></section>
      <div class="par" data-tpid="pe-par">
        <div class="kort flise" style="--bf:var(--ik-himmel)" data-tpid="pe-venskab"><span class="fl-hoved">${ik('venner')}<strong>Venskab</strong></span>${venskab}</div>
        <div class="kort flise" style="--bf:var(--ik-mynte)" data-tpid="pe-husstand"><span class="fl-hoved">${ik('hus')}<strong>Husstand</strong></span>${husstand}</div>
      </div>
      <h2>Opskrifter</h2>
      ${hus.length ? `<p class="lille">I bor sammen, så I ser alle hinandens opskrifter under <a href="#/opskrifter">Opskrifter</a>.</p>` : ''}
      ${alle.size ? `<p class="lille">Delt med dig</p><div class="kort pe-liste" data-tpid="pe-liste">${[...alle.values()].map(ret).join('')}</div>`
        : hus.length ? '' : `<p class="tomt">${navn} har ikke delt opskrifter med dig endnu.</p>`}`;
  }

  // ---------- Landingssider for links (#/ven/<token>, #/del/<token>) ----------
  // Uden login huskes linket, og man sendes tilbage hertil efter log ind (Profil.start). Siden viser, hvad linket er, før man siger ja (S10).
  const LINK = { ven: { titel: 'En venneanmodning', slags: 'ven', ude: 'Nogen vil gerne være venner med dig i Kogebogen.' },
    del: { titel: 'En opskrift til dig', slags: 'opskrift', ude: 'Nogen vil dele en opskrift med dig i Kogebogen.' } };
  // Før login: afsenderens navn og hvad linket er (link_kort, kun for et gyldigt link)
  const kortVis = token => api('rpc/link_kort', { method: 'POST', body: { token } }).catch(() => null);
  async function landing(art, token) {
    const L = LINK[art];
    if (!Konto.aktiv()) {
      lager.gem('ventendeLink', `#/${art}/${token}`);
      const kv = await kortVis(token);
      app.innerHTML = `${Ikoner.tilbage('#/')}<h2>${L.titel}</h2>
        <p class="tekst">${kv && kv.fra ? (art === 'ven' ? `<span data-tpdata>${esc(kv.fra)}</span> vil gerne være venner med dig i Kogebogen.`
          : `<span data-tpdata>${esc(kv.fra)}</span> vil dele opskriften «<span data-tpdata>${esc(kv.opskrift || '')}</span>» med dig.`) : L.ude} Log ind, eller opret en konto, så kan du sige ja.</p>
        <a class="knap hoved" data-tpid="ln-log-ind" href="#/log-ind">${ik('laasop')} Log ind eller opret konto</a>`;
      return;
    }
    henter();
    let v;
    try { v = await api('rpc/link_vis', { method: 'POST', body: { token } }); }
    catch (e) { console.error(e); app.innerHTML = `${Ikoner.tilbage('#/profil')}<h2>${L.titel}</h2><p class="tekst">${ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Linket virker ikke mere. Det kan være for gammelt eller allerede brugt. Bed om et nyt.'}</p>`; return; }
    if (v.slags !== L.slags) { app.innerHTML = `${Ikoner.tilbage('#/profil')}<h2>${L.titel}</h2><p class="tekst">Linket er til noget andet. Bed om et nyt.</p>`; return; }
    const fra = `<span data-tpdata>${esc(v.fra ? v.fra.navn : 'En bruger')}</span>`;
    app.innerHTML = `${Ikoner.tilbage('#/profil')}
      <h2>${L.titel}</h2>
      ${art === 'ven' ? `<p class="tekst">${fra} vil gerne være venner med dig.</p>
          <p class="lille">Som venner kan I dele opskrifter med hinanden. I ser hinandens navn og ikon, ikke mail.</p>`
        : `<p class="tekst">${fra} vil dele opskriften «<span data-tpdata>${esc(v.opskrift || '')}</span>» med dig.</p>
          <p class="lille">Siger du ja, finder du den under Opskrifter, når du trykker på «Delt med mig». Linket virker kun én gang.</p>`}
      <div class="rakke"><button class="knap annuller" type="button" data-tpid="ln-nej" data-h="linkNej">Nej tak</button>
        <button class="knap hoved" type="button" data-tpid="ln-ja" data-h="linkJa" data-v="${esc(art)}:${esc(token)}">${ik('tjek')} Ja tak</button></div>`;
  }

  // ---------- Arket «Hvem kan se den?» (valg 20, kun ejeren) ----------
  async function hvemArk(r) {
    let modt = [], v = V;
    try { [modt, v] = await Promise.all([api('rpc/opskrift_modtagere_vis', { method: 'POST', body: { opskrift: r.id } }), hentVenner()]); }
    catch (e) { console.error(e); return fejlbesked(svarTekst(e, 'Delingen kunne ikke hentes. Prøv igen om lidt.')); }
    const hs = Profil.alleHus(), valgt = new Set(modt.map(m => m.id));
    const andre = modt.filter(m => !v.venner.some(x => x.id === m.id)), importeret = !r.ophav || r.ophav === 'importeret';
    // Hvem kan se den? A (Sider B): tre trin som valg (Kun mig, husstanden, husstanden og venner). Venner vælges under det tredje. Publicér kommer i fase 13.
    const nuTrin = r.deles_med_venner || modt.length ? 'venner' : r.husstand_id ? 'hus:' + r.husstand_id : 'privat';
    const valg = (v, ikon, titel, under) => `<label class="valgk kort" data-tpid="hv-${v === 'privat' || v === 'venner' ? v : 'hus'}"><input type="radio" name="hv-trin" value="${esc(v)}" class="sr"${nuTrin === v ? ' checked' : ''}><span class="okc" aria-hidden="true" data-del>${ik('tjek')}</span>${ik(ikon)}<span class="ret-t"><span>${titel}</span><small>${under}</small></span></label>`;
    const vennerHtml = !v.maa_dele ? '' : `<div class="hv-venner" data-tpid="hv-venner">
          ${hs.length > 1 ? `<label for="hv-hus">Husstanden</label><select id="hv-hus" name="hv-hus">${hs.map(h => `<option value="${esc(h.id)}"${r.husstand_id === h.id ? ' selected' : ''}>${esc(h.navn)}</option>`).join('')}<option value=""${r.husstand_id ? '' : ' selected'}>Ingen husstand</option></select>` : ''}
          <fieldset class="kilde-valg"><legend>Venner</legend>
          ${v.venner.length ? `<label class="skift"><input type="checkbox" name="hv-alle"${r.deles_med_venner ? ' checked' : ''}> <span>Alle dine venner</span></label>
            ${v.venner.map(p => `<label class="skift"><input type="checkbox" name="hv-ven" value="${esc(p.id)}"${valgt.has(p.id) ? ' checked' : ''}> <span data-tpdata>${esc(p.navn)}</span></label>`).join('')}`
            : '<p class="lille">Du har ingen venner endnu. <a href="#/profil/venner">Find venner</a></p>'}</fieldset>
          ${andre.length ? `<fieldset class="kilde-valg" data-tpid="hv-andre"><legend>Har fået den med et link</legend>
            ${andre.map(p => `<label class="skift"><input type="checkbox" name="hv-ven" value="${esc(p.id)}" checked> <span data-tpdata>${esc(p.navn)}</span></label>`).join('')}</fieldset>
            <small>Fjern fluebenet, så kan personen ikke se opskriften mere.</small>` : ''}
        </div>`; // vises kun under «Husstanden og venner» (sættes ind, så motoren giver den nøgler)
    const d = ark(`<h2>Hvem kan se den?</h2>
      <form id="hv-form" novalidate>
        <p class="fejlboks" id="hv-fejl" role="alert" tabindex="-1" hidden></p>
        <div class="valgk-gruppe" role="radiogroup" aria-labelledby="ark-titel">
          ${valg('privat', 'laas', 'Kun mig', 'Privat')}
          ${hs.map(h => valg('hus:' + h.id, 'hus', `<span data-tpdata>${esc(h.navn)}</span>`, 'Alle i husstanden kan se og tilpasse')).join('')}
          ${v.maa_dele ? valg('venner', 'venner', hs.length ? 'Husstanden og venner' : 'Venner', 'Venner kan kun læse') : ''}
        </div>
        ${!v.maa_dele ? '<p class="lille">Din forælder skal give lov, før du kan dele uden for husstanden.</p>' : `
        ${nuTrin === 'venner' ? vennerHtml : ''}
        <label class="skift" data-tpid="hv-kopier"><input type="checkbox" name="hv-kopier"${r.maa_kopieres ? ' checked' : ''}> <span>Venner må kopiere den</span></label>
        <small>De får deres egen kopi, som de selv ejer.</small>
        <button type="button" class="knap" data-tpid="hv-send" data-h="sendTilPerson">${ik('person')} Send til en person</button>
        <small>Et link, der virker én gang i 14 dage. Personen behøver ikke være din ven eller kunne findes.</small>
        ${importeret ? '<p class="lille">Opskriften er importeret. Uden for husstanden ser de alt undtagen billedet fra kilden. Det vises kun i husstanden af hensyn til den, der tog det.</p>' : ''}`}
        <button class="knap gem bred" data-tpid="gem" type="submit">${ik('tjek')} Færdig</button>
      </form>
      <h3>Giv opskriften videre</h3>
      <p class="lille">Så ejer en anden den. Du kan ikke ændre den mere.</p>
      <button type="button" class="knap" data-tpid="hv-giv" data-h="givVidere">Giv opskriften videre</button>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    d.dataset.opskrift = r.id;
    const form = $('#hv-form', d), boks = $('#hv-fejl', d);
    // Gemmer valgene. «Send til en person» og «Giv opskriften videre» kalder den først, så intet går tabt, når arket skifter
    d._gem = async knap => {
      boks.hidden = true; knap.disabled = true;
      const trin = (form.querySelector('input[name=hv-trin]:checked') || {}).value || 'privat', venner = trin === 'venner';
      const hus = trin.startsWith('hus:') ? trin.slice(4) : venner ? (form.elements['hv-hus'] ? form.elements['hv-hus'].value || null : (hs[0] || {}).id || null) : null;
      const alle = venner && !!(form.elements['hv-alle'] && form.elements['hv-alle'].checked); // «Kun mig» og en husstand fjerner delingen med venner
      const kopier = !!(form.elements['hv-kopier'] && form.elements['hv-kopier'].checked);
      const nu = new Set(venner ? [...form.querySelectorAll('input[name=hv-ven]:checked')].map(x => x.value) : []);
      const ret = {};
      if (hus !== (r.husstand_id || null)) ret.husstand_id = hus;
      if (v.maa_dele && alle !== !!r.deles_med_venner) ret.deles_med_venner = alle;
      if (v.maa_dele && kopier !== !!r.maa_kopieres) ret.maa_kopieres = kopier;
      try {
        if (Object.keys(ret).length) await api(`opskrifter?id=eq.${enc(r.id)}`, { method: 'PATCH', body: ret });
        if (v.maa_dele) {
          for (const p of nu) if (!valgt.has(p)) await api('rpc/opskrift_del', { method: 'POST', body: { opskrift: r.id, profil: p, ja: true } });
          for (const p of valgt) if (!nu.has(p)) await api('rpc/opskrift_del', { method: 'POST', body: { opskrift: r.id, profil: p, ja: false } });
        }
        knap.disabled = false;
        const aendret = Object.keys(ret).length || [...nu].some(p => !valgt.has(p)) || [...valgt].some(p => !nu.has(p));
        Object.assign(r, ret); valgt.clear(); nu.forEach(p => valgt.add(p));
        return { ok: true, aendret };
      } catch (err) { console.error(err); knap.disabled = false; boks.textContent = svarTekst(err, 'Delingen blev ikke gemt. Prøv igen om lidt.'); boks.hidden = false; boks.focus(); return { ok: false }; }
    };
    form.addEventListener('change', e => { if (e.target.name !== 'hv-trin') return; const vv = $('.hv-venner', d); if (e.target.value === 'venner' && !vv && vennerHtml) $('.valgk-gruppe', d).insertAdjacentHTML('afterend', vennerHtml); else if (e.target.value !== 'venner' && vv) vv.remove(); });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const s = await d._gem(e.submitter || $('[type=submit]', form));
      if (s.ok) { lukArk(); toast('Gemt'); route(); }
    });
  }

  // Linjen under titlen: hvem kan se opskriften. n: antal personer i opskrift_modtagere (kun ejeren kan læse dem)
  function linje(r, n = 0) {
    if (!mig()) return '';
    if (r.ejer !== mig()) return Profil.erMedlem(r.husstand_id) ? '' : `Delt med dig af <span data-tpdata>${esc(Profil.navnPaa(r.ejer) || 'en anden')}</span>.`;
    const dele = [r.husstand_id ? `husstanden <span data-tpdata>${esc(Profil.husNavn(r.husstand_id) || 'du ikke er med i mere')}</span>` : '',
      r.deles_med_venner ? 'alle dine venner' : '', n ? (n === 1 ? '1 person mere' : `${n} personer mere`) : ''].filter(Boolean);
    if (!dele.length) return 'Privat. Kun du kan se den.';
    return `Delt med ${dele.length === 1 ? dele[0] : dele.slice(0, -1).join(', ') + ' og ' + dele[dele.length - 1]}.`;
  }

  // ---------- Delt med mig (filtret i opskriftslisten) ----------
  // Opskrifter uden for ens husstande, man har fået delt. Importerede kommer kun med navn, ingredienser, noter og kilde (begraenset).
  const delte = () => api('rpc/delt_med_mig', { method: 'POST', body: {} }).catch(e => { console.error(e); return []; });
  const begraenset = rid => api(`rpc/delt_med_mig?id=eq.${enc(rid)}`, { method: 'POST', body: {} }).then(r => r[0] || null);

  // En importeret opskrift, delt uden for husstanden (valg 22, succeskriterie 7)
  async function begraensetSide(r, maal) {
    const id = visning, [bil, fav] = await Promise.all([Billeder.hentFor(r.id), Profil.favoritter('id,profil_id,husstand_id', `opskrift_id=eq.${enc(r.id)}`).catch(() => [])]); // kun egne billeder kan hentes
    await Profil.indlaesNavne([r.ejer]);
    if (id !== visning) return;
    const grp = ingGrupper(r), trin = trinAf(r);
    maal.innerHTML = `${maal === app ? Ikoner.tilbage(opskriftFra || '#/opskrifter', 'skaerm') : rudeLuk()}
      <div class="titelrakke opsk-felt" data-tpid="opsk-titel"><h1>${esc(r.titel)}</h1></div>
      <p class="chips opsk-felt" data-tpid="opsk-chips"><span class="kilde-maerke">${ik('hent')} Importeret opskrift</span></p>
      <p class="lille opsk-felt" data-tpid="opsk-deling">Delt med dig af <span data-tpdata>${esc(Profil.navnPaa(r.ejer) || 'en anden')}</span>.</p>
      <div class="opsk-felt skaerm" data-tpid="opsk-favoritter">${favKnapper(r.id, fav.filter(Profil.erMin), null)}</div>
      ${Billeder.toppen(bil, r.titel)}
      ${trin.length ? `<a class="knap hoved stor skaerm" data-tpid="lav-retten" href="#/opskrifter/${esc(r.id)}/lav">▶ Lav retten trin for trin</a>` : ''}
      <section class="opsk-felt" data-tpid="opsk-ingredienser"><h2 class="opsk">Ingredienser</h2>${r.portioner ? `<p class="lille">${r.portioner} ${r.portioner === 1 ? 'portion' : 'portioner'}</p>` : ''}
        <ul class="ing">${grp.length ? grp.map(g => (g.navn ? `<li class="grp">${esc(g.navn)}</li>` : '') + g.ing.map(i => `<li><span>${esc(visIng(i))}</span></li>`).join('')).join('') : '<li class="lille">Ingen ingredienser.</li>'}</ul></section>
      ${r.noter ? `<section class="opsk-felt" data-tpid="opsk-noter"><h2 class="opsk">Noter</h2><p class="tekst" data-tpdata>${esc(r.noter)}</p></section>` : ''}
      <section class="opsk-felt" data-tpid="opsk-trin"><h2 class="opsk">Sådan gør du</h2>
        ${trin.length ? trinGrupper(trin).map(g => `${g.navn ? `<h3 class="trin-over">${esc(g.navn)}</h3>` : ''}<ol class="trin" style="counter-reset: trin ${g.trin[0].i}">${g.trin.map(t => `<li>${esc(t.t)}${
          t.del.length ? `<ul class="deltrin">${t.del.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>`).join('') : '<p class="lille">Der er ingen trin.</p>'}</section>
      <section class="opsk-felt" data-tpid="opsk-kilde">
        <p class="lille">Billedet fra kilden vises kun i husstanden, der har gemt opskriften, af hensyn til den, der tog det.</p>
        ${r.kilde_url ? `<a class="knap" data-tpid="opsk-kilde-link" href="${esc(r.kilde_url)}" target="_blank" rel="noopener noreferrer">${ik('hent')} Se opskriften hos kilden</a>` : `<p class="lille">Linket til kilden er ikke gemt. Spørg <span data-tpdata>${esc(Profil.navnPaa(r.ejer) || 'den, der delte den')}</span>, hvor opskriften kommer fra.</p>`}</section>
      <div class="rakke skaerm">${r.maa_kopieres ? `<button class="knap" data-tpid="kopier" data-h="kopierTilMine" data-v="${esc(r.id)}">${ik('plus')} Kopiér til mine</button>` : ''}
        <button class="knap" data-tpid="anmeld" data-h="anmeldDelt" data-v="${esc(r.id)}">${ik('flag')} Anmeld</button></div>`;
    maal._delt = r;
  }

  // «Kopiér til mine»: kopien lægges i en af ens husstande eller er privat
  function kopierArk(rid, titel) {
    const hs = Profil.alleHus(), nu = Profil.husstandId();
    const d = ark(`<h2>Kopiér til mine</h2>
      <p class="lille">Du ejer kopien. Ændrer den anden sin opskrift, ændres din kopi ikke.</p>
      <form id="kp-form" novalidate>
        <fieldset class="kilde-valg" data-tpid="kp-hvor"><legend>Hvor skal kopien ligge?</legend>
          ${hs.map(h => `<label class="skift"><input type="radio" name="kp-hus" value="${esc(h.id)}"${h.id === nu ? ' checked' : ''}> <span>Husstanden <span data-tpdata>${esc(h.navn)}</span></span></label>`).join('')}
          <label class="skift"><input type="radio" name="kp-hus" value=""${nu ? '' : ' checked'}> <span>Privat, kun dig</span></label></fieldset>
        <div class="rakke"><button class="knap annuller" type="button" data-tpid="fortryd" data-h="lukArk">Annuller</button><button class="knap gem" data-tpid="gem" type="submit">${ik('tjek')} Kopiér</button></div>
      </form>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    $('#kp-form', d).addEventListener('submit', async e => {
      e.preventDefault();
      const knap = e.submitter || $('[type=submit]', d); knap.disabled = true;
      try {
        const ny = await api('rpc/opskrift_kopier', { method: 'POST', body: { opskrift: rid, husstand: e.target.elements['kp-hus'].value || null } });
        lukArk(); toast(`«${titel}» er kopieret til dine opskrifter`); location.hash = '#/opskrifter/' + ny;
      } catch (err) { console.error(err); knap.disabled = false; fejlbesked(svarTekst(err, 'Opskriften blev ikke kopieret. Prøv igen om lidt.')); }
    });
  }

  // «Giv opskriften videre» fra arket: nogen i husstanden (straks) eller en ven (tilbud)
  async function givArk(rid) {
    let v = V;
    try { v = await hentVenner(); } catch (e) { console.error(e); }
    const hus = new Map();
    Profil.alleHus().forEach(h => h.medlemmer.forEach(m => { if (m.godkendt && m.id !== mig()) hus.set(m.id, m); }));
    const venner = (v ? v.venner : []).filter(p => !hus.has(p.id));
    if (!hus.size && !venner.length) return fejlbesked('Der er ingen at give den til. Invitér nogen til din husstand, eller find venner.');
    const valg = p => `<label class="skift"><input type="radio" name="gv-til" value="${esc(p.id)}"> <span data-tpdata>${esc(p.navn)}</span></label>`;
    const d = ark(`<h2>Giv opskriften videre</h2>
      <form id="gv-form" novalidate>
        <p class="fejlboks" id="gv-fejl" role="alert" hidden></p>
        ${hus.size ? `<fieldset class="kilde-valg"><legend>I din husstand</legend>${[...hus.values()].map(valg).join('')}</fieldset><small>Får den med det samme.</small>` : ''}
        ${venner.length ? `<fieldset class="kilde-valg"><legend>Venner</legend>${venner.map(valg).join('')}</fieldset><small>Får et tilbud, de skal sige ja til inden 14 dage. Indtil da er den stadig din.</small>` : ''}
        <div class="rakke"><button class="knap annuller" type="button" data-tpid="fortryd" data-h="lukArk">Annuller</button><button class="knap hoved" type="submit">Giv den videre</button></div>
      </form>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    $('#gv-form', d).addEventListener('submit', async e => {
      e.preventDefault();
      const til = (e.target.querySelector('input[name=gv-til]:checked') || {}).value, boks = $('#gv-fejl', d);
      if (!til) { boks.textContent = 'Vælg, hvem der skal have opskriften.'; boks.hidden = false; return; }
      const knap = e.submitter || $('[type=submit]', d); knap.disabled = true;
      try {
        const s = await api('rpc/opskrift_overdrag', { method: 'POST', body: { opskrift: rid, til } });
        lukArk(); toast(s === 'overdraget' ? 'Opskriften er givet videre' : 'Tilbuddet er sendt'); route();
      } catch (err) { console.error(err); knap.disabled = false; boks.textContent = svarTekst(err, 'Opskriften blev ikke givet videre. Prøv igen om lidt.'); boks.hidden = false; }
    });
  }

  Object.assign(H, {
    venFane(el) {
      venFane = el.dataset.v;
      app.querySelectorAll('[role=tab]').forEach(c => { const paa = c.dataset.v === venFane; c.classList.toggle('valgt', paa); c.setAttribute('aria-selected', paa); });
      app.querySelectorAll('[role=tabpanel]').forEach(pn => { pn.hidden = pn.id !== 've-panel-' + venFane; });
      if (typeof Blod !== 'undefined') Blod.ret(); // motoren lægger den fane, der nu vises (skjulte felter er ikke lagt)
      const t = app.querySelector(`[role=tab][data-v="${venFane}"]`); if (t) Glid.saet(t.parentNode, t);
      if (venFane === 'find') { const f = $('#ve-soeg'); if (f && matchMedia('(pointer: fine)').matches) f.focus(); }
    },
    async venSvar(el) {
      const [svar, p] = el.dataset.v.split(':'); el.disabled = true;
      try { await api('rpc/ven_svar', { method: 'POST', body: { profil: p, ja: svar === 'ja' } }); toast(svar === 'ja' ? 'I er nu venner' : 'Anmodningen er afvist'); }
      catch (e) { console.error(e); el.disabled = false; return fejlbesked(svarTekst(e)); }
      if (location.hash.startsWith('#/profil/venner')) venner(); else route();
    },
    async venAnmod(el) {
      el.disabled = true;
      try {
        const s = await api('rpc/ven_anmod', { method: 'POST', body: { profil: el.dataset.v } });
        await hentVenner();
        if (location.hash.startsWith('#/profil/person/')) route(); else el.outerHTML = `<span class="lille">${s === 'venner' ? 'Ven' : 'Venter på svar'}</span>`;
        toast(s === 'venner' ? 'I er nu venner' : 'Anmodningen er sendt');
      } catch (e) { console.error(e); el.disabled = false; fejlbesked(svarTekst(e)); }
    },
    async venFjern(el) {
      const p = [...V.venner, ...V.fra_mig].find(x => x.id === el.dataset.v), n = p ? p.navn : 'personen';
      const ven = V.venner.some(x => x.id === el.dataset.v);
      if (ven && !(await bekraeft(`Vil du fjerne ${n} som ven? I kan ikke længere se de opskrifter, I har delt med hinanden.`, 'Fjern'))) return;
      el.disabled = true;
      try { await api('rpc/ven_fjern', { method: 'POST', body: { profil: el.dataset.v } }); toast(ven ? `${n} er fjernet` : 'Anmodningen er trukket tilbage'); if (location.hash.startsWith('#/profil/person/')) { await hentVenner(); route(); } else venner(); }
      catch (e) { console.error(e); el.disabled = false; fejlbesked(svarTekst(e)); }
    },
    async venneLink(el) {
      el.disabled = true;
      let t;
      try { t = await api('rpc/link_opret', { method: 'POST', body: { art: 'ven' } }); }
      catch (e) { console.error(e); el.disabled = false; return fejlbesked(svarTekst(e, 'Linket blev ikke lavet. Prøv igen om lidt.')); }
      el.disabled = false;
      linkArk({ titel: 'Dit venne-link', url: adresse('#/ven/' + t), delTekst: 'Vil du være min ven i Kogebogen?', qrNavn: 'QR-kode med dit venne-link',
        tekst: '<p class="lille">Send linket, eller lad din ven skanne QR-koden med kameraet. Linket virker i 14 dage.</p>' });
    },
    async sendTilPerson(el) {
      const a = el.closest('#ark'), rid = a.dataset.opskrift, g = await a._gem(el);
      if (!g.ok) return;
      if (g.aendret) toast('Dine valg er gemt');
      el.disabled = true;
      let t;
      try { t = await api('rpc/link_opret', { method: 'POST', body: { art: 'opskrift', opskrift: rid } }); }
      catch (e) { console.error(e); el.disabled = false; return fejlbesked(svarTekst(e, 'Linket blev ikke lavet. Prøv igen om lidt.')); }
      linkArk({ titel: 'Send til en person', url: adresse('#/del/' + t), delTekst: 'Jeg deler en opskrift med dig i Kogebogen.', qrNavn: 'QR-kode med linket til opskriften',
        tekst: '<p class="lille">Linket virker én gang i 14 dage. Den, der åbner det først og siger ja, kan se opskriften. Du kan fjerne personen igen under «Hvem kan se den?».</p>' });
    },
    async givVidere(el) {
      const a = el.closest('#ark'), g = await a._gem(el);
      if (g.ok) { if (g.aendret) toast('Dine valg er gemt'); givArk(a.dataset.opskrift); }
    },
    linkNej() { location.hash = '#/profil'; },
    async linkJa(el) {
      const [art, token] = el.dataset.v.split(':'); el.disabled = true;
      try {
        const s = await api('rpc/link_brug', { method: 'POST', body: { token } });
        if (art === 'ven') { toast(s && s.venter ? 'Anmodningen er sendt. Din ven skal sige ja.' : 'I er nu venner'); location.hash = '#/profil/venner'; }
        else { toast('Opskriften er delt med dig'); location.hash = '#/opskrifter/' + s.opskrift; }
      } catch (e) { console.error(e); el.disabled = false; fejlbesked(/dit eget link/.test(e.message) ? 'Det er dit eget link. Send det til en anden.' : svarTekst(e, 'Det virkede ikke. Linket kan være for gammelt. Prøv igen om lidt.')); }
    },
    kopierTilMine(el) { kopierArk(el.dataset.v, (S && S.r && S.r.id === el.dataset.v ? S.r : (el.closest('#app, .rude-indhold') || {})._delt || {}).titel || 'Opskriften'); },
    anmeldDelt(el) { const r = (el.closest('#app, .rude-indhold') || {})._delt; if (r) Anmeld.ark(Anmeld.valgFor(r, [])); },
    hvemKanSe() { if (S && S.r) hvemArk(S.r); }
  });

  return { venner, landing, linkArk, linje, delte, begraenset, begraensetSide, svarTekst, hentVenner, personSide, husk: p => fundne.set(p.id, p) }; // husk: en person fundet i Opskrifternes søgning kan åbnes
})();
