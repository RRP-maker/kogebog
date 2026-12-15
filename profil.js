// Profil (profiler og husstande, fase 5-6): Profil-siden i bjælken, navn og ikon, indstillinger, der følger kontoen,
// favoritter, rollen (Værkstedet), husstandene (valg, medlemmer, invitation, forlad) og invitationslinket.
// Kontoens login ligger i konto.js, skærmene til log ind i konti.js. Alt mod Supabase går gennem api().
const Profil = (() => {
  let P = { navn: null, ikon: null, rolle: null, husstande: [], konto: null }; // det, der er hentet om den aktive konto. husstande: [{ id, navn, styrer, medlemmer: [{ id, navn, ikon, voksen, godkendt }] }]
  let klarOK;
  const klar = new Promise(r => { klarOK = r; }); // opfyldt, når profilen er hentet (eller hentningen fejlede)
  const navne = {}; // id -> visningsnavn, til mærket på opskrifter

  const erUdvikler = () => P.rolle === 'udvikler';
  const mig = () => Konto.aktivId();

  // ---------- Husstandsvalget (valg 12): én husstand eller «Alle husstande», gemt i profilen (indstillingen «husstand») ----------
  const flere = () => P.husstande.length > 1;
  const hus = id => P.husstande.find(h => h.id === id) || null;
  const husNavn = id => (hus(id) || {}).navn || '';
  function valgt() { // husstandens id, 'alle' eller null (ingen husstand)
    const h = P.husstande; if (!h.length) return null;
    const v = lager.hent('husstand', null);
    if (v === 'alle' && h.length > 1) return 'alle';
    return hus(v) ? v : h[0].id;
  }
  const alle = () => valgt() === 'alle';
  const viste = () => { const v = valgt(); return v === 'alle' ? P.husstande.map(h => h.id) : v ? [v] : []; }; // de husstande, siderne viser
  const husstandId = () => { const v = valgt(); return v === 'alle' ? null : v; }; // hvor nye ting havner. I «Alle husstande» spørger siden
  // Husstanden, en husstandsside (Madplan og varerne) arbejder i. I «Alle husstande» sætter siden den.
  let arbejds = null;
  const saetArbejdsHus = id => { arbejds = id; };
  const arbejdsHus = () => arbejds && viste().includes(arbejds) ? arbejds : husstandId();
  const husstandFelt = (el) => { const h = (el && el.value) || husstandId(); return h ? { husstand_id: h } : {}; };
  // Medlemmerne af de viste husstande (Map id -> { navn, ikon }), til navne ved tips og svar
  function medlemmer(ids = viste()) {
    const m = new Map();
    P.husstande.filter(h => ids.includes(h.id)).forEach(h => h.medlemmer.forEach(x => { if (x.godkendt) m.set(x.id, x); }));
    return m;
  }
  const erMedlem = h => !!h && P.husstande.some(x => x.id === h);
  const medlem = id => { for (const h of P.husstande) { const x = h.medlemmer.find(m => m.id === id); if (x) return x; } return null; };
  // Hvad den aktive konto ser og må (databasen afgør det. Her vælger appen kun, hvad der vises, så længe de gamle åbne regler står til fase 7)
  const opskriftVises = r => !mig() || r.ejer === mig() || viste().includes(r.husstand_id);
  const kanRette = r => !mig() || r.ejer === mig() || P.husstande.some(h => h.id === r.husstand_id);
  const kanSlette = r => !mig() || r.ejer === mig();
  const tipVises = t => !mig() || !t.ejer || t.ejer === mig() || medlemmer().has(t.ejer);
  // Lister med en vælger, når «Alle husstande» er valgt, og noget nyt skal høre til én husstand
  const husVaelger = (id, tekst = 'Gem i husstanden') => alle() ? `<label for="${id}">${tekst}</label>
    <select id="${id}" data-tpid="${id}">${P.husstande.map(h => `<option value="${esc(h.id)}">${esc(h.navn)}</option>`).join('')}</select>` : '';
  async function hentHusstande() {
    const h = await api('rpc/mine_husstande', { method: 'POST', body: {} });
    P.husstande = (h || []).map(x => ({ ...x, medlemmer: x.medlemmer || [] }));
    P.husstande.forEach(x => x.medlemmer.forEach(m => { navne[m.id] = m.navn; }));
  }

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
    if (!o || o === 'importeret') return 'Min egen opskrift'; // før mærket blev sat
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
      const [pr, ko, ro] = await Promise.all([
        api(`profiler?id=eq.${enc(id)}&select=navn,ikon,oprettet,brugernavn`), api(`konti?id=eq.${enc(id)}&select=indstillinger,status,voksen_fra,pause_fra`),
        api('roller?select=rolle'), hentHusstande()]);
      P.rolle = ro.some(r => r.rolle === 'udvikler') ? 'udvikler' : null;
      if (ko[0]) P.konto = { status: ko[0].status, voksen_fra: ko[0].voksen_fra, pause_fra: ko[0].pause_fra, oprettet: pr[0] && pr[0].oprettet };
      if (pr[0]) {
        P.navn = pr[0].navn; P.ikon = pr[0].ikon; P.brugernavn = pr[0].brugernavn || ''; navne[id] = pr[0].navn;
        const k = Konto.aktiv();
        if (k && (k.navn !== pr[0].navn || k.ikon !== pr[0].ikon)) { Konto.gemProfil(pr[0]); navIkon(); }
      }
      const s = (ko[0] && ko[0].indstillinger) || {}, lokal = lager.ind() || {};
      if (Object.keys(s).length) {
        if (JSON.stringify(s) !== JSON.stringify(lokal)) { try { localStorage.setItem('kogebog_ind@' + id, JSON.stringify(s)); } catch (e) { /* privat tilstand */ } Tema.anvend(); Glas.anvend(); }
      } else if (Object.keys(lokal).length) indSend(); // første login: enhedens indstillinger bliver kontoens
    })();
    hent.catch(console.error).finally(klarOK);
    api('rpc/konto_set', { method: 'POST', body: {} }).catch(console.error); // «sidst set»: en konto uden login i 24 måneder slettes (valg 35)
    await Promise.race([hent.catch(() => {}), new Promise(r => setTimeout(r, 3000))]);
    // Et link (invitation, venne-link, opskrift), man åbnede, før man loggede ind
    const v = lager.hent('ventendeLink', null);
    if (v) { lager.fjern('ventendeLink'); history.replaceState(null, '', location.pathname + (String(v).startsWith('#/') ? v : '#/invitation/' + enc(v))); }
  }

  // ---------- Favoritter (valg 37): personlige og husstandens ----------
  // Ens egne og de viste husstandes.
  async function favoritter(felter = 'opskrift_id,profil_id,husstand_id', ekstra = '') {
    await klar;
    const id = Konto.aktivId(), hs = viste();
    const filter = `or=(profil_id.eq.${id}${hs.length ? `,husstand_id.in.(${hs.join(',')})` : ''})`;
    return api(`favoritter?${filter}${ekstra ? '&' + ekstra : ''}&select=${felter}`);
  }
  async function saetFavorit(opskriftId, til, husId) {
    const id = Konto.aktivId();
    if (husId) { // husstandens favorit
      if (!til) return api(`favoritter?opskrift_id=eq.${enc(opskriftId)}&husstand_id=eq.${enc(husId)}`, { method: 'DELETE' });
      try { await api('favoritter', { method: 'POST', body: { opskrift_id: opskriftId, husstand_id: husId } }); }
      catch (e) { if (!/23505|409/.test(String(e.message))) throw e; } // en anden i husstanden nåede det først
      return;
    }
    if (til) {
      try { await api('favoritter', { method: 'POST', body: { opskrift_id: opskriftId, profil_id: id } }); }
      catch (e) { if (!/23505|409/.test(String(e.message))) throw e; } // allerede en favorit (fx fra en anden enhed)
    } else await api(`favoritter?opskrift_id=eq.${enc(opskriftId)}&profil_id=eq.${enc(id)}`, { method: 'DELETE' });
  }
  const erMin = f => f.profil_id === Konto.aktivId();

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
    let tilbud = [], anm = null, ven = null, svar = [], boern = [];
    if (k) await Promise.all([Privatliv.tilbud().then(t => { tilbud = t; }), Anmeld.hent().then(m => { anm = m; }), Deling.hentVenner().then(v => { ven = v; }),
      TipForslag.svar().then(s => { svar = s; }), erVoksen() ? Boern.hent().then(b => { boern = b; }) : Promise.resolve()].map(p => p.catch(e => console.error(e))));
    const n = tilbud.length + (ven ? ven.til_mig.length : 0);
    const venter = n ? `${n} venter på dit svar` : Anmeld.antal(anm) || svar.length ? 'Svar og afgørelser' : 'Ingen venter på dit svar';
    const venTekst = !ven ? '' : !ven.maa_venner ? 'Kræver lov' : ven.venner.length ? `${ven.venner.length} ${ven.venner.length === 1 ? 'ven' : 'venner'}` : 'Find venner';
    const v = valgt(), husTekst = !P.husstande.length ? 'Ingen endnu' : flere() ? (v === 'alle' ? 'Alle husstande' : husNavn(v)) : P.husstande[0].navn;
    const rk = (href, ikon, tekst, under, tpid) => `<a class="pr-rk" data-tpid="${tpid}" href="${href}">${ik(ikon)}<span class="pr-rk-t"><span>${esc(tekst)}</span>${under ? `<small>${esc(under)}</small>` : ''}</span><span class="pil" aria-hidden="true">${ik('frem')}</span></a>`;
    app.innerHTML = `${Ikoner.tilbage('#/')}
      <h1>Profil</h1>
      ${k ? `<section class="kort pr-kort" data-tpid="pr-kort">
          <div class="pr-top"><span class="avatar" aria-hidden="true">${ik(ikon)}</span>
            <div class="pr-navn"><strong class="pr-navnet" data-tpdata>${esc(navn || 'Ny konto')}</strong>${P.brugernavn ? `<small data-tpdata>@${esc(P.brugernavn)}</small>` : ''}<small id="pr-mail" data-tpdata>&nbsp;</small></div></div>
          <p class="lille">Din mail ses kun af dig.${erVoksen() ? '' : ' Du er under 15 år, så din forælder kan se dine opskrifter. <a href="#/om/boern">Læs mere</a>.'}</p>
          <button type="button" class="knap tilpas" data-tpid="pr-tilpas" data-h="profilTilpas">${ik('blyant')} Tilpas navn og ikon</button>
        </section>
        ${beskedLink(venter, 'pr-beskeder')}
        <div class="fliser" data-tpid="pr-fliser">
          ${flise('#/profil/husstande', '--ik-mynte', 'hus', 'Husstande', esc(husTekst), 'pr-husstande')}
          ${flise('#/profil/venner', '--ik-himmel', 'venner', 'Venner', esc(venTekst), 'pr-venner')}
          ${flise('#/opskrifter', '--ik-gryde', 'gryde', 'Mine opskrifter', 'Private og delte', 'pr-mine', ' data-vis="mine"')}
          ${flise('#/profil/konti', '--ik-rosa', 'laas', 'Konti', 'På denne enhed', 'pr-konti')}
        </div>`
      : `<p class="lille">Du er ikke logget ind. Kogebogen kræver en konto.</p>
        <a class="knap hoved" data-tpid="pr-log-ind" href="#/log-ind">${ik('laasop')} Log ind</a>`}
      <div class="kort pr-rk-liste" data-tpid="pr-liste">
        ${boern.length ? rk('#/profil/boern', 'hoene', 'Børn', Boern.underTekst(boern), 'pr-boern') : ''}
        ${k ? '' : rk('#/profil/konti', 'laas', 'Konti på denne enhed', '', 'pr-konti')}
        ${rk('#/profil/indstillinger', 'tandhjul', 'Indstillinger', 'Udseende, lyde og hjælperen', 'pr-indstillinger')}
        ${k ? rk('#/profil/privatliv', 'hent', 'Privatliv og data', 'Hent dine data, slet konto', 'pr-privatliv') : ''}
        ${k && erUdvikler() ? rk('#/vaerksted', 'designer', 'Værkstedet', 'Det, der venter, og værktøjer', 'pr-vaerksted') : ''}
        ${rk('#/om', 'hjaelp', 'Om Kogebogen', 'Vilkår, privatliv og kontakt', 'pr-om')}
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
        <label for="pr-bn">Brugernavn (valgfrit)</label><small id="pr-bn-hint">Så kan andre finde netop dig, fx @mette.k. 3-20 tegn: små bogstaver, tal, punktum og bundstreg.</small>
        <p class="fejlboks" id="pr-bn-fejl" role="alert" hidden></p>
        <input id="pr-bn" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="21" value="${P.brugernavn ? '@' + esc(P.brugernavn) : ''}" aria-describedby="pr-bn-hint pr-bn-fejl">
        ${ikonValg(P.ikon || k.ikon)}
        <div class="rakke"><button class="knap annuller" type="button" data-tpid="fortryd" data-h="lukArk">Annuller</button><button class="knap gem" data-tpid="gem" type="submit">${ik('tjek')} Gem</button></div>
      </form>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    const felt = $('#pr-navn', d), fejlBoks = $('#pr-fejl', d), bn = $('#pr-bn', d), bnFejl = $('#pr-bn-fejl', d);
    const bnNorm = () => bn.value.trim().replace(/^@/, '').toLowerCase();
    const bnVis = t => { bnFejl.textContent = t || ''; bnFejl.hidden = !t; if (t) bn.setAttribute('aria-invalid', 'true'); else bn.removeAttribute('aria-invalid'); };
    const bnTjek = async () => { const v = bnNorm(); if (!v || v === P.brugernavn) { bnVis(''); return true; } // tjekkes, når feltet forlades (2.55.0: brugernavn_tjek)
      try { const t = await api('rpc/brugernavn_tjek', { method: 'POST', body: { navn: v } }); bnVis(t || ''); return !t; } catch (e) { console.error(e); return true; } };
    bn.addEventListener('blur', bnTjek);
    const fejl = t => { fejlBoks.textContent = t; fejlBoks.hidden = false; felt.setAttribute('aria-invalid', 'true'); felt.focus(); };
    $('#pr-form', d).addEventListener('submit', async e => {
      e.preventDefault(); fejlBoks.hidden = true; felt.removeAttribute('aria-invalid');
      const navn = felt.value.trim().replace(/\s+/g, ' '), ikon = ($('input[name=ikon]:checked', d) || {}).value;
      if (!navn) return fejl('Skriv dit navn.');
      if (!ikon) return fejl('Vælg et ikon.');
      if (!(await bnTjek())) { bn.focus(); return; }
      const brugernavn = bnNorm() || null;
      const knap = e.submitter || $('[type=submit]', d); knap.disabled = true;
      try {
        await api(`profiler?id=eq.${enc(Konto.aktivId())}`, { method: 'PATCH', body: { navn, ikon, brugernavn } });
        P.navn = navn; P.ikon = ikon; P.brugernavn = brugernavn || ''; navne[Konto.aktivId()] = navn; Konto.gemProfil({ navn, ikon }); navIkon();
        lukArk(); toast('Gemt'); if (location.hash === '#/profil') side();
      } catch (err) { console.error(err); knap.disabled = false; if (/brugernavn/i.test(err.message || '')) { bnVis(Deling.svarTekst(err)); bn.focus(); return; } fejl(ingenNet(err) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Det blev ikke gemt. Prøv igen om lidt.'); }
    });
  }

  // ---------- Husstande (#/profil/husstande) ----------
  // Det eneste sted, man vælger husstand (valg 12). Valget gælder hele appen og følger profilen.
  const antalTekst = h => { const n = h.medlemmer.filter(m => m.godkendt).length; return n === 1 ? 'Kun dig' : `${n} medlemmer`; };
  // Byggeklodser til Sider C (Husstande, Beskeder, Venner og Børn): et lille ikon i en farvet flise, en rund avatar og en stak af avatarer
  const avatar = (ikon, kl = '') => `<span class="avatar mini${kl}" aria-hidden="true">${ik(ikon || 'person')}</span>`;
  const hik = (ikon, bf, kl = '') => `<span class="hik${kl}" style="--bf:var(${bf})" aria-hidden="true">${ik(ikon)}</span>`;
  // Toppen på siderne uden bjælke (Sider E): et stort ikon, en overskrift og en linje under
  const forhaand = (ikon, titel, under = '', tpid = 'forhaand') => `<div class="forhaand" data-tpid="${tpid}">${avatar(ikon, ' xl')}<h1 class="fh-t">${titel}</h1>${under ? `<p class="lille">${under}</p>` : ''}</div>`;
  // Svarknapperne under et link: Nej tak og ja. Uden login går ja til log ind, og linket huskes (ventendeLink).
  const linkSvar = (ja, nejH, jaH, v, tpid) => Konto.aktiv()
    ? `<div class="to-knap" data-tpid="${tpid}"><button type="button" class="knap" data-tpid="${tpid}-nej" data-h="${nejH}">Nej tak</button><button type="button" class="knap gem" data-tpid="${tpid}-ja" data-h="${jaH}" data-v="${esc(v)}">${ja}</button></div>`
    : `<div class="to-knap" data-tpid="${tpid}"><button type="button" class="knap" data-tpid="${tpid}-nej" data-h="linkGlem">Nej tak</button><a class="knap gem" data-tpid="${tpid}-ja" href="#/log-ind">${ja}</a></div>
      <p class="lille midt">Du logger ind først. Har du ingen konto, kan du oprette en.</p>`;
  const linkDoed = (titel, e) => `${forhaand('person', titel)}<p class="tekst">${e && ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Linket virker ikke mere. Det kan være for gammelt eller allerede brugt. Bed om et nyt.'}</p>`;
  const stak = ms => `<span class="stak-av" aria-hidden="true">${ms.slice(0, 3).map(m => avatar(m.ikon)).join('')}</span>`;
  function navneTekst(h) { // «Dig, Mette og Ida» eller «Dig, Far og 2 andre»
    const n = h.medlemmer.filter(m => m.godkendt).map(m => m.id === mig() ? 'Dig' : m.navn).sort((a, b) => (b === 'Dig') - (a === 'Dig'));
    return n.length <= 3 ? n.length > 1 ? n.slice(0, -1).join(', ') + ' og ' + n[n.length - 1] : n[0] || '' : `${n.slice(0, 2).join(', ')} og ${n.length - 2} andre`;
  }
  // Et beskedkort (Beskeder A og Børn A): hvem, hvad, en lille tekst og to svar. «nej» og «ja» er færdige knapper.
  const besked = ({ ikon, navn, tekst, lille = '', tid = '', nej, ja, tpid, tpinst }) => `<article class="kort besk" data-tpid="${tpid}" data-tpinst="${esc(tpinst)}"><div class="besk-top">${avatar(ikon)}<span class="besk-t"><strong data-tpdata>${navn}</strong><small data-tpdata>${tekst}</small></span>${tid ? `<small class="tid">${tid}</small>` : ''}</div>${lille ? `<p class="lille">${lille}</p>` : ''}<div class="to-knap">${nej}${ja}</div></article>`;
  // Et kort i et gitter: personens ikon, navn og en lille tekst. Med et link bliver hele kortet et link.
  const venkort = (p, under, { href = '', ekstra = '', tpid = 've-kort' } = {}) => `<${href ? 'a' : 'div'} class="kort venkort" data-tpid="${tpid}" data-tpinst="${esc(p.id)}"${href ? ` href="${href}"` : ''}><span class="avatar" aria-hidden="true">${ik(p.ikon || 'person')}</span><strong data-tpdata>${esc(p.navn)}</strong>${under ? `<small data-tpdata>${esc(under)}</small>` : ''}${ekstra}</${href ? 'a' : 'div'}>`;
  async function husstande() {
    henter();
    await klar;
    const id = visning;
    try { await hentHusstande(); } catch (e) { console.error(e); } // frisk liste, hvis en anden har ændret noget
    if (id !== visning) return;
    const h = P.husstande, v = valgt();
    const valgHus = (vaerdi, ikon, navn, under, paa, tpinst) => `<label class="valgk kort" data-tpid="pr-vis-hus"${tpinst ? ` data-tpinst="${esc(tpinst)}"` : ''}><input type="radio" name="vis-hus" value="${esc(vaerdi)}" class="sr"${paa ? ' checked' : ''}><span class="okc" aria-hidden="true" data-del>${ik('tjek')}</span>${ik(ikon)}<span class="ret-t"><span data-tpdata>${navn}</span><small data-tpdata>${under}</small></span></label>`;
    const raekke = x => `<a class="pr-rk" data-tpid="pr-hus" data-tpinst="${esc(x.id)}" href="#/profil/husstande/${enc(x.id)}">${hik('hus', '--ik-mynte')}<span class="pr-rk-t"><span data-tpdata>${esc(x.navn)}</span><small data-tpdata>${esc(navneTekst(x))}</small></span>${stak(x.medlemmer.filter(m => m.godkendt))}<span class="pil" aria-hidden="true">${ik('frem')}</span></a>`;
    app.innerHTML = `${Ikoner.tilbage('#/profil')}
      <h1>Husstande</h1>
      <p class="lille">En husstand deler varer derhjemme, madplan, indkøb, favoritter og svar på «Hvordan smagte det?». Alle i husstanden kan se og tilpasse husstandens opskrifter.</p>
      ${flere() ? `<h2>Vis husstand</h2>
        <p class="lille">Det, du vælger, gælder hele appen: opskrifter, tips og madplan. Ved «Alle husstande» står husstandens navn ved hvert punkt.</p>
        <div class="valgk-gruppe" role="radiogroup" aria-label="Vis husstand" data-tpid="pr-vis-husstand">
          ${h.map(x => valgHus(x.id, 'hus', esc(x.navn), esc(antalTekst(x)), v === x.id, x.id)).join('')}
          ${valgHus('alle', 'liste', 'Alle husstande', 'Navnet står ved hver ting', v === 'alle')}</div>` : ''}
      <h2>${h.length === 1 ? 'Din husstand' : 'Dine husstande'}</h2>
      ${h.length ? `<div class="kort pr-rk-liste" data-tpid="pr-hus-liste">${h.map(raekke).join('')}</div>`
        : '<p class="tomt">Du er ikke med i en husstand endnu. Opret en, eller få en invitation af en, du bor sammen med.</p>'}
      <button type="button" class="knap" data-tpid="pr-opret-hus" data-h="profilOpretHus">${ik('plus')} Opret husstand</button>
      <p class="lille">Vil du ind i en anden husstand? Bed en voksen i husstanden om en invitation. Linket åbner du her i appen.</p>`;
    app.querySelectorAll('input[name=vis-hus]').forEach(r => r.addEventListener('change', () => {
      lager.gem('husstand', r.value);
      toast(r.value === 'alle' ? 'Viser alle husstande' : `Viser ${husNavn(r.value)}`);
    }));
  }

  // Én husstand: navn, medlemmer, «Invitér», «Fjern» og «Forlad husstanden»
  async function husstand(hid) {
    henter();
    await klar;
    const id = visning;
    try { await hentHusstande(); } catch (e) { console.error(e); }
    if (id !== visning) return;
    const h = hus(hid);
    if (!h) { app.innerHTML = `${Ikoner.tilbage('#/profil/husstande')}<p class="tomt">Husstanden findes ikke, eller du er ikke med i den.</p>`; return; }
    const voksne = h.medlemmer.some(m => m.godkendt && m.voksen), med = h.medlemmer.filter(m => m.godkendt), ventende = h.medlemmer.filter(m => !m.godkendt);
    // Tallene i husstandskortet: opskrifter og tips (de godkendte medlemmers) og medlemmer. Kan de ikke hentes, står der en streg.
    const [ops, tips] = await Promise.all([api(`opskrifter?husstand_id=eq.${enc(hid)}&select=id`), api(`tips?ejer=in.(${med.map(m => enc(m.id)).join(',')})&select=id`)].map(p => p.then(r => r.length).catch(e => { console.error(e); return '–'; })));
    if (id !== visning) return;
    const nu = valgt() === hid || (!flere() && !!P.husstande.length);
    app.innerHTML = `${Ikoner.tilbage('#/profil/husstande')}
      <section class="kort huskort" style="--bf:var(--ik-mynte)" data-tpid="hus-kort">
        <div class="hk-top">${hik('hus', '--ik-mynte', ' stor')}<span class="hk-t"><h1 class="hk-navn" data-tpdata>${esc(h.navn)}</h1>${nu ? '<span class="nu-m">Vises nu</span>' : ''}</span>
          ${h.styrer ? `<button type="button" class="rund" data-tpid="pr-hus-navn" data-h="profilHusNavn" data-v="${esc(hid)}" aria-label="Tilpas navnet på husstanden">${ik('blyant')}</button>` : ''}</div>
        <div class="hus-tal" data-tpid="hus-tal"><div><b data-tpdata>${ops}</b><span>opskrifter</span></div><div><b data-tpdata>${tips}</b><span>tips</span></div><div><b data-tpdata>${med.length}</b><span>${med.length === 1 ? 'medlem' : 'medlemmer'}</span></div></div>
      </section>
      <h2>Hvem bor her?</h2>
      <div class="vengitter" data-tpid="pr-medlemmer">${med.map(m => venkort(m, `${m.voksen ? 'voksen' : 'barn'}${m.id === mig() ? ', dig' : ''}`, { tpid: 'pr-medlem', href: m.id === mig() ? '' : '#/profil/person/' + enc(m.id),
        ekstra: h.styrer && m.id !== mig() ? `<button type="button" class="knap mini annuller" data-tpid="pr-fjern" data-h="profilFjern" data-v="${esc(hid)}:${esc(m.id)}" aria-label="Fjern ${esc(m.navn)} fra husstanden">Fjern</button>` : '' })).join('')}</div>
      ${ventende.length ? `<p class="lille">${ventende.length} venter på, at en voksen siger ja.</p>` : ''}
      ${h.styrer ? `<button type="button" class="knap bred-v" data-tpid="pr-inviter" data-h="profilInviter" data-v="${esc(hid)}" aria-haspopup="dialog">${ik('plus')} Invitér en mere</button>`
        : `<p class="lille">Kun de voksne i husstanden kan invitere og fjerne medlemmer${voksne ? '' : ', og her er ingen voksne'}.</p>`}
      <a class="knap forlad" data-tpid="pr-forlad" href="#/profil/husstande/${enc(hid)}/forlad">Forlad husstanden</a>`;
  }

  // Arket «Tilpas navn» (husstanden) og «Opret husstand»: ét felt
  function navnArk(titel, nu, hint, gem) {
    const d = ark(`<h2>${titel}</h2>
      <form id="hn-form" novalidate>
        <p class="fejlboks" id="hn-fejl" role="alert" hidden></p>
        <label for="hn-navn">Navn på husstanden</label><small id="hn-hint">${hint}</small>
        <input id="hn-navn" type="text" autocomplete="off" autocapitalize="sentences" maxlength="40" value="${esc(nu)}" aria-describedby="hn-hint">
        <div class="rakke"><button class="knap annuller" type="button" data-tpid="fortryd" data-h="lukArk">Annuller</button><button class="knap gem" data-tpid="gem" type="submit">${ik('tjek')} Gem</button></div>
      </form>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    const felt = $('#hn-navn', d), boks = $('#hn-fejl', d);
    const fejl = t => { boks.textContent = t; boks.hidden = false; felt.setAttribute('aria-invalid', 'true'); felt.focus(); };
    $('#hn-form', d).addEventListener('submit', async e => {
      e.preventDefault(); boks.hidden = true; felt.removeAttribute('aria-invalid');
      const navn = felt.value.trim().replace(/\s+/g, ' ');
      if (!navn) return fejl('Skriv et navn på husstanden.');
      const knap = e.submitter || $('[type=submit]', d); knap.disabled = true;
      try { await gem(navn); }
      catch (err) { console.error(err); knap.disabled = false; fejl(ingenNet(err) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Det blev ikke gemt. Prøv igen om lidt.'); }
    });
  }

  // ---------- Forlad husstanden (#/profil/husstande/<id>/forlad) ----------
  async function forlad(hid) {
    henter();
    await klar;
    const id = visning;
    try { await hentHusstande(); } catch (e) { console.error(e); }
    if (id !== visning) return;
    const h = hus(hid);
    if (!h) { app.innerHTML = `${Ikoner.tilbage('#/profil/husstande')}<p class="tomt">Husstanden findes ikke, eller du er ikke med i den.</p>`; return; }
    const andre = h.medlemmer.filter(m => m.id !== mig());
    const alene = !andre.length, sidsteVoksne = !alene && h.medlemmer.find(m => m.id === mig())?.voksen && !andre.some(m => m.voksen && m.godkendt);
    const andreHus = P.husstande.filter(x => x.id !== hid);
    // Ens opskrifter i husstanden kan gives til et andet medlem (punkt 38). Ellers følger de med.
    let mine = 0;
    try { mine = (await api(`opskrifter?ejer=eq.${enc(mig())}&husstand_id=eq.${enc(hid)}&select=id`)).length; } catch (e) { console.error(e); }
    if (id !== visning) return;
    const modtagere = andre.filter(m => m.godkendt);
    const bliver = andre.filter(m => m.godkendt).map(m => `<div class="pr-rk" data-tpid="fl-bliver" data-tpinst="${esc(m.id)}">${avatar(m.ikon)}<span class="pr-rk-t"><span><span data-tpdata>${esc(m.navn)}</span> bliver</span><small>${m.voksen ? 'Voksen' : 'Barn'}</small></span></div>`).join('');
    app.innerHTML = `${Ikoner.tilbage('#/profil/husstande/' + enc(hid))}
      <div class="trist hus-tr" aria-hidden="true">${ik('hus')}</div>
      <h1 class="midt-t">Vil du forlade <span data-tpdata>${esc(h.navn)}</span>?</h1>
      <p class="lille midt">${alene ? 'Du er den eneste i husstanden. Når du forlader den, slettes den.' : 'Du tager dine opskrifter og tips med. Husstanden beholder varerne, madplanen, indkøbet og favoritterne, og du får en kopi.'}</p>
      ${bliver ? `<div class="kort pr-rk-liste indl" data-tpid="fl-liste" role="list" aria-label="Det her bliver i husstanden">${bliver}</div>` : ''}
      <form id="fl-form" novalidate>
        <p class="fejlboks" id="fl-fejl" role="alert" tabindex="-1" hidden></p>
        <fieldset class="kilde-valg" data-tpid="fl-kopi"><legend>Hvor skal din kopi hen?</legend>
          <label class="skift"><input type="radio" name="fl-maal" value="ny" checked> <span>En ny husstand kun med dig</span></label>
          ${andreHus.map(x => `<label class="skift"><input type="radio" name="fl-maal" value="${esc(x.id)}"> <span>Ind i <span data-tpdata>${esc(x.navn)}</span></span></label>`).join('')}
          ${alene ? '<label class="skift"><input type="radio" name="fl-maal" value="ingen"> <span>Ingen kopi. Slet det hele</span></label>' : ''}</fieldset>
        <p class="lille">Kopien er varerne, madplanen, indkøbet, husstandens favoritter og dine svar på «Hvordan smagte det?».${alene ? ' Vælger du «Ingen kopi», bliver dine opskrifter fra husstanden private.' : ' Husstanden kan ikke se dine opskrifter mere. Dine svar på «Hvordan smagte det?» bliver i husstanden uden dit navn.'}</p>
        ${sidsteVoksne ? `<fieldset class="kilde-valg" data-tpid="fl-boern"><legend>Du er den sidste voksne. Hvad skal der ske med husstanden?</legend>
          <div class="valgrakke">
            <label><input type="radio" name="fl-boern" value="behold"> <span>Behold den til børnene</span></label>
            <label><input type="radio" name="fl-boern" value="slet"> <span>Slet husstanden</span></label>
          </div></fieldset>
          <p class="lille">Beholder du den, styrer børnene den selv. Sletter du den, mister børnene husstandens varer, madplan og indkøb.</p>` : ''}
        ${mine && modtagere.length ? `<fieldset class="kilde-valg" data-tpid="fl-opskrifter"><legend>Dine opskrifter i husstanden (${mine})</legend>
          <label class="skift"><input type="radio" name="fl-giv" value="" checked> <span>Tag dem med</span></label>
          ${modtagere.map(x => `<label class="skift"><input type="radio" name="fl-giv" value="${esc(x.id)}"> <span>Giv dem til <span data-tpdata>${esc(x.navn)}</span></span></label>`).join('')}</fieldset>
          <p class="lille">Giver du dem videre, bliver de i husstanden, og du kan ikke se dem mere.</p>` : ''}
        <button type="submit" class="knap hoved bred" data-tpid="fl-forlad">Forlad ${esc(h.navn)}</button>
        <a class="knap bred" data-tpid="fl-annuller" href="#/profil/husstande/${enc(hid)}">Nej, bliv</a>
      </form>`;
    const form = $('#fl-form'), boks = $('#fl-fejl'), knap = $('[type=submit]', form);
    const fejl = t => { boks.textContent = t; boks.hidden = false; boks.focus(); };
    // Rød knap kun, når noget går tabt (CLAUDE.md)
    form.addEventListener('change', () => {
      const tab = (form.elements['fl-maal'].value === 'ingen') || (form.elements['fl-boern'] && form.elements['fl-boern'].value === 'slet');
      knap.classList.toggle('slet', tab); knap.classList.toggle('hoved', !tab);
      knap.textContent = tab ? 'Forlad og slet husstanden' : `Forlad ${h.navn}`;
    });
    form.addEventListener('submit', async e => {
      e.preventDefault(); boks.hidden = true;
      const maal = form.elements['fl-maal'].value, b = form.elements['fl-boern'] && form.elements['fl-boern'].value;
      const giv = (form.elements['fl-giv'] && form.elements['fl-giv'].value) || null;
      if (sidsteVoksne && !b) return fejl('Vælg, om husstanden skal beholdes til børnene eller slettes.');
      knap.disabled = true;
      try {
        if (maal === 'ingen') await api('rpc/husstand_slet', { method: 'POST', body: { husstand: hid } });
        else await api('rpc/husstand_forlad', { method: 'POST', body: { husstand: hid, maal: maal === 'ny' ? null : maal, slet_husstand: sidsteVoksne ? b === 'slet' : null, giv_til: giv } });
        if (lager.hent('husstand', null) === hid) lager.fjern('husstand');
        lager.gem('besked', maal === 'ingen' ? 'Husstanden er slettet.' : `Du har forladt ${h.navn}. Din kopi er klar.`);
        Konto.genstart('#/profil/husstande'); // alt hentes forfra
      } catch (err) {
        console.error(err); knap.disabled = false;
        fejl(ingenNet(err) ? 'Ingen forbindelse. Du er stadig med i husstanden. Tjek nettet, og prøv igen.' : /vaelg|slettes eller beholdes/.test(err.message) ? 'Vælg, om husstanden skal beholdes til børnene eller slettes.' : 'Du er stadig med i husstanden. Prøv igen om lidt.');
      }
    });
  }

  // Arket «Invitér» (Invitér B): søg blandt venner, eller send et link til en anden. Et link virker én gang i 14 dage.
  // «Invitér» ved en ven sender en invitation, der står under vennens Beskeder (husstand_inviter, 2.60.1). Siger vennen ja, bliver I også venner.
  const invNavn = new Map(); // venners navne i arket, så linket kan vises med navn
  async function inviter(hid, knap) {
    knap.disabled = true;
    let v = null, inv = [];
    try { [v, inv] = await Promise.all([Deling.hentVenner(), api('rpc/husstand_inviterede', { method: 'POST', body: { husstand: hid } }).catch(() => [])]); } catch (e) { console.error(e); }
    knap.disabled = false;
    const h = hus(hid); if (!h) return;
    const med = new Set(h.medlemmer.map(m => m.id)), venner = v && v.maa_venner ? v.venner : [];
    inviterede = new Set(inv || []);
    venner.forEach(p => { invNavn.set(p.id, p.navn); invVen.set(p.id, p); });
    const raekke = p => `<li class="pr-rk" data-tpid="inv-ven" data-tpinst="${esc(p.id)}" data-navn="${esc((p.navn + ' ' + (p.brugernavn || '')).toLowerCase())}">${invRaekke(hid, p, med.has(p.id))}</li>`;
    const d = ark(`<h2>Invitér til <span data-tpdata>${esc(h.navn)}</span></h2>
      ${venner.length ? `<div class="soegblok" data-tpid="inv-soegblok">${ik('soeg')}<input id="inv-soeg" type="search" placeholder="Søg blandt dine venner" aria-label="Søg blandt dine venner" autocomplete="off" aria-controls="inv-liste"></div>
        <h3 class="under">Dine venner</h3>
        <ul class="kort pr-rk-liste ark-liste" id="inv-liste" data-del>${venner.map(raekke).join('')}</ul>
        <p class="tomt" id="inv-ingen" hidden>Ingen af dine venner passer.</p>
        <p class="eller"><span>eller</span></p>` : '<p class="lille">Du har ingen venner at vælge blandt endnu. Send et link i stedet.</p>'}
      <button type="button" class="knap bred" data-tpid="inv-link" data-h="profilInviterLink" data-v="${esc(hid)}">${ik('link')} Send et link til en anden</button>
      <button type="button" class="knap annuller bred" data-tpid="fortryd" data-h="lukArk">Luk</button>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    const f = $('#inv-soeg', d);
    if (f) f.addEventListener('input', () => {
      const q = f.value.trim().toLowerCase(); let n = 0;
      d.querySelectorAll('#inv-liste > li').forEach(li => { const vis = !q || li.dataset.navn.includes(q); li.hidden = !vis; if (vis) n++; });
      $('#inv-ingen', d).hidden = n > 0;
    });
  }
  let inviterede = new Set(); const invVen = new Map();
  // Rækkens indhold: med, inviteret (kan trækkes tilbage) eller Invitér
  const invRaekke = (hid, p, erMed) => { const n = esc(p.navn), inv = inviterede.has(p.id);
    return `${avatar(p.ikon)}<span class="pr-rk-t"><span data-tpdata>${n}</span><small>${erMed ? 'Er allerede med' : inv ? 'Inviteret' : p.brugernavn ? '@' + esc(p.brugernavn) : 'Ven'}</small></span>
      ${erMed ? `<span class="ok-m" role="img" aria-label="Er allerede med">${ik('tjek')}</span>`
        : inv ? `<button type="button" class="knap mini" data-tpid="inv-ven-traek" data-h="profilInviterTraek" data-v="${esc(hid)}:${esc(p.id)}" aria-label="Træk invitationen til ${n} tilbage">Fortryd</button>`
        : `<button type="button" class="knap mini" data-tpid="inv-ven-knap" data-h="profilInviterVen" data-v="${esc(hid)}:${esc(p.id)}" aria-label="Invitér ${n}">Invitér</button>`}`; };
  async function invSend(el, rpc, ny) {
    const [hid, pid] = el.dataset.v.split(':'), navn = invNavn.get(pid) || 'Personen', li = el.closest('li');
    el.disabled = true;
    try { await api('rpc/' + rpc, { method: 'POST', body: { husstand: hid, profil: pid } }); }
    catch (e) { console.error(e); el.disabled = false; return fejlbesked(ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : Deling.svarTekst(e, 'Invitationen blev ikke sendt. Prøv igen om lidt.')); }
    if (ny) inviterede.add(pid); else inviterede.delete(pid);
    if (li) { li.innerHTML = invRaekke(hid, invVen.get(pid) || { id: pid, navn }, false); const k = li.querySelector('button'); if (k) k.focus(); }
    toast(ny ? `${navn} har fået en invitation under Beskeder` : 'Invitationen er trukket tilbage');
  }
  async function inviterLink(hid, knap, navn) {
    knap.disabled = true;
    let t;
    try { t = await api('rpc/link_opret', { method: 'POST', body: { art: 'husstand', husstand: hid } }); }
    catch (e) { console.error(e); knap.disabled = false; return fejlbesked(ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Linket blev ikke lavet. Prøv igen om lidt.'); }
    knap.disabled = false;
    Deling.linkArk({ titel: navn ? `Invitér ${esc(navn)}` : 'Send et link', url: location.origin + location.pathname + '#/invitation/' + enc(t), qrNavn: 'QR-kode med invitationen',
      delTekst: 'Du er inviteret til min husstand i Kogebogen.',
      tekst: `<p class="lille">${navn ? `Send linket til <span data-tpdata>${esc(navn)}</span>` : 'Send linket til den, du vil invitere'}, eller lad dem skanne QR-koden. Den, der åbner det og siger ja, kommer med i husstanden. Linket virker én gang i 14 dage.</p>
        <p class="lille">Kogebogen er stadig lukket for nye konti. Den, du inviterer, skal også have en invitation fra Rasmus for at kunne oprette sig.</p>` });
  }

  // ---------- Invitationen (#/invitation/<token>), A: husstanden og svar ----------
  // Før man er logget ind, viser link_kort kun afsenderens navn og husstandens navn (for et gyldigt link). Linket huskes til efter log ind.
  async function invitation(token) {
    let v;
    if (!Konto.aktiv()) {
      lager.gem('ventendeLink', token);
      v = await api('rpc/link_kort', { method: 'POST', body: { token } }).catch(() => null);
      if (!v || v.slags !== 'husstand') { app.innerHTML = `${Ikoner.tilbage('#/log-ind')}${linkDoed('Invitationen')}`; return; }
      v = { fra: { navn: v.fra, ikon: 'person' }, husstand: v.husstand };
    } else {
      henter();
      try { v = await api('rpc/link_vis', { method: 'POST', body: { token } }); }
      catch (e) { console.error(e); app.innerHTML = `${Ikoner.tilbage('#/profil')}${linkDoed('Invitationen', e)}`; return; }
      if (v.slags !== 'husstand') { app.innerHTML = `${Ikoner.tilbage('#/profil')}${forhaand('person', 'Invitationen')}<p class="tekst">Det her link er ikke en invitation til en husstand.</p>`; return; }
    }
    const fra = esc(v.fra ? v.fra.navn : 'En bruger');
    app.innerHTML = `${Ikoner.tilbage(Konto.aktiv() ? '#/profil' : '#/log-ind')}
      ${forhaand(v.fra && v.fra.ikon, `<span data-tpdata>${fra}</span> inviterer dig`, 'til husstanden', 'inv-top')}
      <div class="kort huskort" style="--bf:var(--ik-mynte)" data-tpid="inv-hus"><div class="hk-top">${hik('hus', '--ik-mynte', ' stor')}<span class="hk-t"><strong class="hk-navn" data-tpdata>${esc(v.husstand || '')}</strong></span></div></div>
      <p class="lille">I en husstand deler I opskrifter, tips, varer derhjemme, madplan og indkøb. Siger du ja, bliver du og <span data-tpdata>${fra}</span> også venner.</p>
      ${linkSvar('Gå med', 'invitationNej', 'invitationJa', token, 'inv')}`;
  }

  Object.assign(H, {
    profilTilpas() { tilpasArk(); },
    profilInviter(el) { inviter(el.dataset.v, el); },
    profilInviterLink(el) { inviterLink(el.dataset.v, el); },
    profilInviterVen(el) { invSend(el, 'husstand_inviter', true); },
    profilInviterTraek(el) { invSend(el, 'husstand_invitation_traek', false); },
    profilHusNavn(el) {
      const hid = el.dataset.v;
      navnArk('Tilpas navn', husNavn(hid), 'Alle i husstanden ser navnet.', async navn => {
        await api(`husstande?id=eq.${enc(hid)}`, { method: 'PATCH', body: { navn } });
        lukArk(); toast('Gemt'); await hentHusstande(); husstand(hid);
      });
    },
    profilOpretHus() {
      navnArk('Opret husstand', '', 'Fx «Hjemme» eller «Sommerhuset». Du kan invitere andre bagefter.', async navn => {
        const ny = await api('rpc/husstand_opret', { method: 'POST', body: { navn } });
        lukArk(); lager.gem('besked', `${navn} er oprettet.`); Konto.genstart('#/profil/husstande/' + enc(ny));
      });
    },
    async profilFjern(el) {
      const [hid, pid] = el.dataset.v.split(':'), m = medlem(pid);
      const n = m ? m.navn : 'medlemmet';
      if (!(await bekraeft(`Vil du fjerne ${n} fra ${husNavn(hid)}? ${n} får en kopi af varerne, madplanen og indkøbet med, og ${genitiv(n)} opskrifter og tips følger med.`, 'Fjern'))) return;
      el.disabled = true;
      try { await api('rpc/medlem_fjern', { method: 'POST', body: { husstand: hid, profil: pid } }); toast(`${n} er fjernet`); await hentHusstande(); husstand(hid); }
      catch (e) { console.error(e); el.disabled = false; fejlbesked(ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Medlemmet blev ikke fjernet. Prøv igen om lidt.'); }
    },
    invitationNej() { lager.fjern('ventendeLink'); location.hash = '#/profil'; },
    linkGlem() { lager.fjern('ventendeLink'); location.hash = '#/log-ind'; },
    async invitationJa(el) {
      el.disabled = true;
      try {
        const svar = await api('rpc/link_brug', { method: 'POST', body: { token: el.dataset.v } });
        if (svar && svar.venter) { toast('Du er sat på ventelisten. En voksen skal sige ja.'); location.hash = '#/profil'; return; }
        lager.gem('besked', svar && svar.ven ? 'Du er med i husstanden, og I er nu venner.' : 'Du er med i husstanden.'); Konto.genstart('#/profil/husstande'); // husstanden hentes forfra
      } catch (e) { console.error(e); el.disabled = false; fejlbesked(/dit eget link/.test(e.message) ? 'Det er dit eget link. Send det til den, du vil invitere.' : ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Det virkede ikke. Linket kan være for gammelt. Prøv igen om lidt.'); }
    }
  });

  // Kontoens status (fase 11): et barn, der venter på en forælder, er på pause eller lige er fyldt 15, kan kun se sin egen statusside
  const spaerret = () => !!Konto.aktivId() && !!P.konto && P.konto.status !== 'aktiv';
  const erVoksen = () => !P.konto || !P.konto.voksen_fra;
  return { start, klar, side, link, forhaand, linkSvar, linkDoed, konto: () => P.konto, spaerret, erVoksen, husstande, husstand, forlad, invitation, avatar, hik, stak, venkort, besked, indAendret, navIkon, erUdvikler, husstandId, husstandFelt, favoritter, saetFavorit, erMin, ikonValg, tilfaeldigtIkon, indlaesNavne, maerkeTekst,
    flere, alle, viste, valgt, husNavn, erMedlem, alleHus: () => P.husstande, medlemmer, medlem, arbejdsHus, saetArbejdsHus, opskriftVises, kanRette, kanSlette, tipVises, husVaelger, mig,
    navn: () => P.navn || (Konto.aktiv() || {}).navn || '', navnPaa: id => navne[id] || '' };
})();
