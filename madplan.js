// Madplan: én side med planen som gitter og alle valg øverst. Planen og valgene gemmes i Supabase (tabellen madplan, én række pr. husstand) og er ens på alle enheder.
// Med login hører planen og varerne til den viste husstand (valg 12). I «Alle husstande» viser siden en oversigt med en madplan pr. husstand (#/forslag/madplan/<id>).
// Hver dag har tre felter: hovedret, salat og tilbehør, som kan slås til og fra pr. dag eller på alle dage. Retterne vælges, så de mangler nogenlunde de samme varer.
// Fortryd og Gentag husker ændringerne, mens siden er åben. Ren logik, ingen AI.
const Madplan = (() => {
  const VALG = { // navn: [tekst, standard, mindst, højst]
    dage: ['Antal dage', 5, 1, 14],
    i_alt: ['Højst varer at købe i alt', 4, 0, 20]
  };
  let RAEKKE = 'faelles', HUS = null; const SLOTS = ['hoved', 'salat', 'tilbehoer'], NAVN = { hoved: 'Hovedret', salat: 'Salat', tilbehoer: 'Tilbehør' };
  const STD = { dage: 5, i_alt: 4, plan: null }; // plan: [{ paa: { hoved, salat, tilbehoer }, hoved: id, salat: id, tilbehoer: id }]
  let ST = { ...STD }, har = new Set(), P = new Map(), gemTimer, fortrydes = [], gentages = [], aaben = null, BILL = {}; // BILL: forsidebillederne
  const vaerdi = k => { const [, std, min, max] = VALG[k]; return Math.max(min, Math.min(max, Math.round(Number(ST[k])))) || (min > 0 ? std : 0); };
  const gem = straks => {
    clearTimeout(gemTimer);
    const send = () => api('madplan?on_conflict=id', { method: 'POST', flet: true, body: { id: RAEKKE, data: ST, opdateret: new Date().toISOString(), ...(HUS && { husstand_id: HUS }) } })
      .catch(e => { console.error(e); fejlbesked('Madplanen blev ikke gemt. Tjek internettet, og ændr noget for at prøve igen.'); });
    if (straks) return send(); gemTimer = setTimeout(send, 400);
  };
  const foer = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
  // En ret hører til én slags: tilbehør, salat eller hovedret. Drikke og dessert er aldrig med. En salat kendes på ordet «salat» i navnet eller kategorien.
  const slotAf = r => /tilbehør/i.test(r.kategori || '') ? 'tilbehoer' : /drik|dessert/i.test(r.kategori || '') ? null : /salat/i.test((r.kategori || '') + ' ' + (r.titel || '')) ? 'salat' : 'hoved';
  const pool = filter => { const f = beregnForslag(F.filter(r => slotAf(r) && filter(r)), har, udenKryd());
    return [...f.kan.map(r => ({ r, mangler: [] })), ...f.naesten].map(x => ({ ...x, n: [...new Set(x.mangler)] })); }; // ét navn pr. vare (kataloget)
  // Prøv hver ret som den første. Læg derefter den ret til, der giver færrest nye varer at købe
  // (og bruger flest af dem, der allerede skal købes). Den plan med flest dage og kortest indkøbsliste vinder.
  // K0: varer, der allerede skal købes til en anden del af planen. De tæller med i grænsen.
  // En ret må mangle lige så meget, som der må købes i alt (der er ingen grænse pr. ret).
  function vaelgSaet(alle, dage, iAlt, K0 = new Set()) {
    const kand = alle.filter(x => x.mangler.length <= iAlt);
    let bedst = null;
    for (const start of kand) {
      const K = new Set([...K0, ...start.n]), valgt = [start];
      if (K.size > iAlt) continue;
      while (valgt.length < dage) {
        let ny = null, nyScore = null;
        for (const x of kand) {
          if (valgt.includes(x)) continue;
          const nye = x.n.filter(s => !K.has(s)).length;
          if (K.size + nye > iAlt) continue;
          const score = [nye, -(x.n.length - nye), x.n.length];
          if (!ny || foer(score, nyScore)) { ny = x; nyScore = score; }
        }
        if (!ny) break;
        ny.n.forEach(s => K.add(s)); valgt.push(ny);
      }
      const total = valgt.reduce((a, x) => a + x.n.length, 0);
      if (!bedst || valgt.length > bedst.valgt.length || (valgt.length === bedst.valgt.length && (K.size < bedst.K.size || (K.size === bedst.K.size && total < bedst.total)))) bedst = { valgt, K, total };
    }
    return bedst || { valgt: [], K: new Set(K0), total: 0 };
  }
  const tomDag = paa => ({ paa: { hoved: !!paa.hoved, salat: !!paa.salat, tilbehoer: !!paa.tilbehoer }, hoved: null, salat: null, tilbehoer: null });
  const STANDARDDAG = { hoved: true, salat: false, tilbehoer: false };
  // Ældre planer (før dagene fik tre felter) laves om til den nye form.
  function normPlan(p) {
    if (!p) return null;
    const liste = Array.isArray(p) ? p : (p.liste || []).map(d => ({ t: p.t || 'hoved', hoved: d.hoved, salat: d.salat }));
    return liste.map(d => { const paa = d.paa || { hoved: d.t !== 'salat', salat: d.t === 'salat' || d.t === 'begge', tilbehoer: false }; return { ...tomDag(paa), hoved: d.hoved || null, salat: d.salat || null, tilbehoer: d.tilbehoer || null }; });
  }
  const tilstand = () => JSON.stringify({ plan: ST.plan, start: ST.start || null, koebt: ST.koebt || [] }); // det, Fortryd og Gentag husker
  const snap = () => { fortrydes.push(tilstand()); if (fortrydes.length > 30) fortrydes.shift(); gentages = []; };
  const blandet = () => ST.plan.length > 1 && ST.plan.some(d => SLOTS.some(s => !!d.paa[s] !== !!ST.plan[0].paa[s]));
  function saetDage(n) {
    const pl = ST.plan;
    while (pl.length > n) pl.pop();
    while (pl.length < n) pl.push(tomDag(pl.length ? pl[pl.length - 1].paa : STANDARDDAG));
  }
  // Generer: fyld alle felter, der er slået til, med nye retter. Hvilke felter der er til, ændres ikke.
  function nyPlan() {
    const pl = ST.plan, iAlt = vaerdi('i_alt');
    let K = new Set();
    SLOTS.forEach(s => {
      const dd = pl.filter(d => d.paa[s]);
      pl.forEach(d => { if (!d.paa[s]) d[s] = null; });
      if (!dd.length) return;
      const r = vaelgSaet(pool(x => slotAf(x) === s), dd.length, iAlt, K);
      K = r.K;
      dd.forEach((d, j) => { d[s] = r.valgt[j] ? r.valgt[j].r.id : null; });
    });
  }
  const manglerTekst = x => x.mangler.length ? 'Mangler: ' + x.mangler.map(m => x.tekst[m] || m).join(', ') : 'Du har det hele';
  // Dagene har en dato, når planen er lavet med «Generer» (ST.start, fra 2.56.0). Ældre planer har kun «Dag 1», «Dag 2» …
  const KAT = { hoved: 'kat-hovedret', salat: 'kat-salat', tilbehoer: 'kat-tilbehoer' }, IKON = { hoved: 'gryde', salat: 'skaal', tilbehoer: 'broed' };
  const iDagIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dato = (st, i) => { if (!st || !/^\d{4}-\d\d-\d\d$/.test(st)) return null; const [y, m, d] = st.split('-').map(Number); return new Date(y, m - 1, d + i); };
  const dagNr = (st, n) => { const s = dato(st, 0); if (!s) return -1; const [y, m, d] = iDagIso().split('-').map(Number); const i = Math.round((new Date(y, m - 1, d) - s) / 864e5); return i >= 0 && i < n ? i : -1; };
  const kortDato = d => d.toLocaleDateString('da-DK', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/^(\p{L}{3})\p{L}*\.?/u, '$1');
  // Indkøbslisten: varer, som retterne mangler (navn i kataloget -> antal retter og teksterne fra opskrifterne)
  function koebListe() {
    const koeb = new Map();
    ST.plan.forEach(d => SLOTS.forEach(s => { const x = d.paa[s] && d[s] && P.get(d[s]); if (x) x.mangler.forEach(m => { const k = koeb.get(m) || koeb.set(m, { navn: m, antal: 0, tekster: [] }).get(m); k.antal++; k.tekster.push(x.tekst[m]); }); }));
    return koeb;
  }
  // En plads i dagkortet: retten med Byt, eller en tom plads, der åbner listen med retter
  function slotHtml(d, i, s) {
    const x = d.paa[s] && d[s] ? P.get(d[s]) : null;
    if (!x) return `<button type="button" class="mp-ret-rk tom" data-tpid="mp-tom-${s}" data-tpinst="${DAGORD[i]}" data-h="mpTom" data-v="${i}:${s}">
      <span class="thumb stiplet" aria-hidden="true">${ik('plus')}</span><span class="ret-t">${d[s] && d.paa[s] ? 'Retten findes ikke mere. Vælg en anden' : 'Vælg ' + NAVN[s].toLowerCase()}</span></button>`;
    return `<div class="mp-ret-rk" data-tpid="mp-ret-${s}" data-tpinst="${DAGORD[i]}">
      ${BILL[x.r.id] ? `<img class="thumb" src="${Billeder.url(BILL[x.r.id], true)}" alt="" loading="lazy">` : `<span class="thumb ${KAT[s]}" aria-hidden="true">${ik(IKON[s])}</span>`}
      <span class="ret-t"><small class="chip-lille ${KAT[s]}">${NAVN[s]}</small><a href="#/opskrifter/${x.r.id}" data-tpdata>${esc(x.r.titel)}</a></span>
      ${Ikoner.rund('byt', `Byt ${NAVN[s].toLowerCase()} på dag ${i + 1}`, `data-tpid="mp-udskift" data-h="mpUdskift" data-v="${i}:${s}"`)}</div>`;
  }
  const DAGORD = ['en', 'to', 'tre', 'fire', 'fem', 'seks', 'syv', 'otte', 'ni', 'ti', 'elleve', 'tolv', 'tretten', 'fjorten']; // id'er har ingen tal
  let aabenDag = null; // den dag, der er foldet ud (én ad gangen). Standard: i dag, ellers dag 1
  function dagHtml(d, i, synlige, iDag) {
    const retter = synlige.map(s => d.paa[s] && d[s] && P.get(d[s])).filter(Boolean), dt = dato(ST.start, i);
    const kort = retter.length === 1 ? esc(retter[0].r.titel) : retter.length ? `${retter.length} retter` : 'Ingen retter';
    const mrk = dt ? (i === iDag ? 'I dag · ' : '') + kortDato(dt) : '';
    return `<details class="kort mp-dag" name="mp-dage" data-tpid="mp-dag" data-tpinst="${DAGORD[i]}" data-dag="${i}"${i === aabenDag ? ' open' : ''}>
      <summary class="mp-dag-hoved">${ik('kalender')}<span class="mp-dag-navn">Dag ${i + 1}</span><span class="mp-dag-kort" data-tpdata>${kort}</span>${mrk ? `<span class="mp-maerke">${mrk}</span>` : ''}<span class="mp-ned" aria-hidden="true">${ik('frem')}</span></summary>
      ${synlige.map(s => slotHtml(d, i, s)).join('')}</details>`;
  }
  function tegn() {
    const pl = ST.plan;
    const har1 = pl.some(d => SLOTS.some(s => d[s]));
    $('#mp-alle').innerHTML = SLOTS.map(s => { const n = pl.filter(d => d.paa[s]).length; return `<button type="button" class="chip${n ? ' kat ' + KAT[s] : ''}${n && n < pl.length ? ' delvis' : ''}" data-tpid="mp-alle-${s}" data-h="mpAlle" data-v="${s}" aria-pressed="${n === pl.length}">${n ? ik('tjek') : ''}${NAVN[s]}</button>`; }).join('')
      + (blandet() ? '<span class="chip mp-blandet">Blandet</span>' : '');
    const koeb = koebListe(), koebt = new Set((ST.koebt || []).filter(n => koeb.has(n))), retter = pl.reduce((a, d) => a + SLOTS.filter(s => d.paa[s] && d[s]).length, 0);
    $('#mp-tal').innerHTML = `<span data-tpdata><b class="mp-tal-dage" data-del>${pl.length}</b>${pl.length === 1 ? 'dag' : 'dage'}</span><span data-tpdata><b class="mp-tal-retter" data-del>${retter}</b>${retter === 1 ? 'ret' : 'retter'}</span><span data-tpdata><b class="mp-tal-varer" data-del>${koeb.size}</b>${koeb.size === 1 ? 'vare at købe' : 'varer at købe'}</span>`;
    const synlige = SLOTS.filter(s => pl.some(d => d.paa[s])), iDag = dagNr(ST.start, pl.length);
    if (aabenDag === null || aabenDag >= pl.length) aabenDag = iDag >= 0 ? iDag : 0;
    $('#mp-plan').innerHTML = `${synlige.length ? pl.map((d, i) => dagHtml(d, i, synlige, iDag)).join('') : '<p class="tomt">Vælg hovedret, salat eller tilbehør ovenfor.</p>'}
      ${har1 ? `<button type="button" class="knap slet" data-tpid="mp-ryd" data-h="mpRyd">${ik('slet')} Ryd madplan</button>` : ''}
      <section class="kort mp-koeb" data-tpid="mp-koeb"><h2>Det skal du købe</h2>
      ${koeb.size ? `<p class="lille" id="mp-koeb-tal" data-tpdata>${koebt.size ? `${koebt.size} af ${koeb.size} er krydset af` : 'Kryds af, når du har købt det.'}</p>
        <ul class="mp-indkoeb">${[...koeb.values()].map(k => `<li><button type="button" role="checkbox" class="mp-kob" data-tpid="mp-kob" data-h="mpKoebt" data-v="${esc(k.navn)}" aria-checked="${koebt.has(k.navn)}"><span class="mp-tjek" aria-hidden="true">${ik('tjek')}</span><span data-tpdata>${esc(visMangler(k.navn, k.tekster))}${k.antal > 1 ? ` <small>(til ${k.antal} retter)</small>` : ''}</span></button></li>`).join('')}</ul>`
        : `<p class="lille">${har1 ? 'Ingenting. Du har alt, hvad du skal bruge.' : 'Tryk på «Generer ny madplan», så finder jeg retter.'}</p>`}</section>`;
    document.querySelectorAll('#mp-plan details.mp-dag').forEach(e => e.addEventListener('toggle', () => { if (e.open) aabenDag = Number(e.dataset.dag); }));
  }
  // Retter, der kan komme i stedet: de samme regler som valgene (højst mangler pr. ret og i alt), og ikke en ret, der allerede er med.
  function kandidater(dag, s) {
    const d = ST.plan[dag], brugt = new Set(ST.plan.flatMap(x => SLOTS.map(sl => x[sl])).filter(Boolean));
    const K = new Set(); ST.plan.forEach((x, i) => SLOTS.forEach(sl => { const y = x[sl] && P.get(x[sl]); if (y && !(i === dag && sl === s)) y.n.forEach(v => K.add(v)); }));
    return pool(r => slotAf(r) === s).filter(x => x.mangler.length <= vaerdi('i_alt') && (!brugt.has(x.r.id) || x.r.id === d[s]))
      .map(x => ({ x, nye: x.n.filter(v => !K.has(v)).length })).filter(c => K.size + c.nye <= vaerdi('i_alt'))
      .sort((a, b) => a.nye - b.nye || a.x.n.length - b.x.n.length).map(c => c.x);
  }
  function popup(dag, s) {
    aaben = { dag, s };
    const d = ST.plan[dag], liste = kandidater(dag, s).slice(0, 12);
    ark(`<h2>${d[s] ? 'Udskift' : 'Vælg'} ${NAVN[s].toLowerCase()} · Dag ${dag + 1}</h2>
      <small>Retterne følger dine valg: højst ${vaerdi('i_alt')} varer at købe i alt.</small>
      ${liste.length && liste.length < 6 ? '<small>Vil du se flere retter? Tillad flere varer at købe øverst på siden.</small>' : ''}
      <div class="mp-valgliste">${liste.length ? liste.map(x => `<button type="button" class="kort${x.r.id === d[s] ? ' valgt' : ''}" data-tpid="mp-vaelg" data-h="mpVaelg" data-v="${x.r.id}"><strong>${esc(x.r.titel)}</strong><span>${esc(manglerTekst(x))}</span></button>`).join('')
        : '<p class="tomt">Jeg finder ingen retter, der passer. Tillad flere varer at købe øverst på siden.</p>'}</div>
      <div class="rakke">${d[s] ? '<button type="button" class="knap annuller" data-tpid="mp-fjern" data-h="mpFjern">Fjern fra dagen</button>' : ''}${Ikoner.rund('luk', 'Luk', 'data-tpid="mp-luk" data-h="lukArk"')}</div>`);
    $('.ark-bag').addEventListener('click', lukArk);
  }
  // Det, der er derhjemme, er ændret (popupvinduet): regn retterne om, og tegn planen igen. Valgte retter bliver stående.
  function hjemmeAendret() { if (!$('#mp-plan')) return; har = Hjemme.ids(); P = new Map(pool(() => true).map(x => [x.r.id, x])); tegn(); }
  const TRINID = { dage: 'dage', i_alt: 'varer' }; // id'er har ingen tal eller store bogstaver
  const raekke = k => `<div class="mp-rk"><span class="tekst-m" data-tpid="mp-navn-${TRINID[k]}">${VALG[k][0]}</span>
    <div class="stepper" data-tpid="mp-trin-${TRINID[k]}" role="group" aria-label="${VALG[k][0]}">
      <button type="button" class="rund felt felt-s" data-tpid="mp-minus" data-h="mpTrin" data-v="${k}:-1" aria-label="Færre">${ik('fjern')}</button>
      <input class="felt felt-s mp-inp" data-tpid="mp-tal" data-k="${k}" type="text" inputmode="numeric" autocomplete="off" value="${vaerdi(k)}" aria-label="${VALG[k][0]}">
      <button type="button" class="rund felt felt-s" data-tpid="mp-plus" data-h="mpTrin" data-v="${k}:1" aria-label="Flere">${ik('plus')}</button></div></div>`;
  // Oversigten i «Alle husstande»: hver husstand med navn, dagene og antal varer derhjemme
  async function oversigt() {
    const id = visning, hs = Profil.viste();
    const [rk, hj, opsk] = await Promise.all([api(`madplan?husstand_id=in.(${hs.join(',')})&select=husstand_id,data`), api(`hjemme?husstand_id=in.(${hs.join(',')})&select=husstand_id`), api('opskrifter?select=id,titel')]);
    if (id !== visning) return;
    const titel = new Map(opsk.map(o => [o.id, o.titel]));
    app.innerHTML = `${Ikoner.tilbage('#/')}<h1>Madplan</h1>
      <p class="lille">Du ser alle husstande. Vælg én husstand under <a href="#/profil/husstande">Profil › Husstande</a>, eller åbn madplanen her.</p>
      ${hs.map(h => { const d = (rk.find(r => r.husstand_id === h) || {}).data || {}, plan = normPlan(d.plan) || [], n = hj.filter(x => x.husstand_id === h).length;
        const dage = plan.map((x, i) => [i, SLOTS.map(sl => x[sl] && titel.get(x[sl])).filter(Boolean)]).filter(([, t]) => t.length);
        return `<section class="kort mp-hus" data-tpid="mp-hus" data-tpinst="${h}"><h3 class="tekst-l" data-tpdata>${esc(Profil.husNavn(h))}</h3>
          ${dage.length ? `<ul class="ing">${dage.map(([i, t]) => `<li><span>Dag ${i + 1}: <span data-tpdata>${esc(t.join(', '))}</span></span></li>`).join('')}</ul>` : '<p class="lille">Ingen retter i madplanen endnu.</p>'}
          <p class="lille">${n === 1 ? '1 ingrediens' : n + ' ingredienser'} derhjemme.</p>
          <a class="knap hoved" data-tpid="mp-aabn" href="#/forslag/madplan/${enc(h)}" aria-label="Åbn madplanen for ${esc(Profil.husNavn(h))}">Åbn madplanen</a></section>`; }).join('')}`;
  }
  // Hent planen, retterne og det, der er derhjemme, for én husstand (bruges af siden og af forsiden)
  async function hent(hus, medBilleder = true) {
    HUS = hus; RAEKKE = 'faelles';
    const mig = Konto.aktivId(), opQ = HUS ? `&or=(husstand_id.eq.${HUS},ejer.eq.${mig})` : '';
    const [opsk, skjult, hj, rk, , bil] = await Promise.all([api(`opskrifter?select=id,titel,kategori,svaerhed,tid_minutter,ingredienser${opQ}&order=titel`), HUS ? api(`skjul_forslag?husstand_id=eq.${HUS}&select=opskrift_id`) : [], api(`hjemme?select=ingrediens_id${HUS ? `&husstand_id=eq.${HUS}` : ''}`),
      api(HUS ? `madplan?husstand_id=eq.${HUS}&select=id,data` : `madplan?id=eq.${RAEKKE}&select=data`).catch(e => { console.error(e); return []; }), Katalog.sikr(), medBilleder ? Billeder.hentForsider() : null]);
    if (HUS) RAEKKE = (rk[0] && rk[0].id) || 'h:' + HUS; // Hjemme har den gamle række «faelles», nye husstande «h:<id>»
    BILL = bil || {};
    const ikke = new Set(skjult.map(s => s.opskrift_id)); F = opsk.filter(r => !ikke.has(r.id)); // «Foreslå ikke» gælder pr. husstand (2.55.1)
    har = new Set(hj.map(h => h.ingrediens_id));
    ST = { ...STD, ...(rk[0] && rk[0].data) };
    ST.plan = normPlan(ST.plan);
    if (!ST.plan || !ST.plan.length) ST.plan = Array.from({ length: vaerdi('dage') }, () => tomDag(STANDARDDAG));
    ST.dage = ST.plan.length;
    P = new Map(pool(() => true).map(x => [x.r.id, x]));
  }
  // Til forsiden: ugen (dato og retter pr. dag), hvilken dag der er i dag, og hvor mange varer der mangler at blive købt
  async function status(hus) {
    await hent(hus, false); const koeb = koebListe(), koebt = new Set((ST.koebt || []).filter(n => koeb.has(n)));
    const dage = ST.plan.map((d, i) => ({ dato: dato(ST.start, i), retter: SLOTS.map(s => d.paa[s] && d[s] && P.get(d[s])).filter(Boolean).map(x => x.r.titel) }));
    return { dage, iDag: dagNr(ST.start, ST.plan.length), planlagt: dage.filter(d => d.retter.length).length, mangler: koeb.size - koebt.size };
  }
  async function side(hid) {
    const id = visning;
    henter();
    await Profil.klar;
    let hus = null;
    if (Konto.aktivId()) {
      const hs = Profil.viste();
      if (!hs.length) { app.innerHTML = `${Ikoner.tilbage('#/')}<h1>Madplan</h1><p class="tomt">Madplan, varer og indkøb hører til en husstand. Du er ikke med i en husstand endnu.</p><a class="knap hoved" href="#/profil/husstande">${ik('hus')} Husstande</a>`; return; }
      if (hid && !hs.includes(hid)) { location.replace('#/forslag/madplan'); return; }
      if (!hid && Profil.alle()) return oversigt();
      hus = hid || hs[0];
    }
    Profil.saetArbejdsHus(hus); Hjemme.saetHus(hus);
    await hent(hus);
    if (id !== visning) return;
    fortrydes = []; gentages = []; aabenDag = null;
    app.innerHTML = `<div class="topr">${Ikoner.tilbage(hid && Profil.alle() ? '#/forslag/madplan' : '#/')}<div class="topr-h" data-tpid="mp-knapper">${Ikoner.rund('fortryd', 'Fortryd', 'data-tpid="mp-fortryd" data-h="mpFortryd"')}${Ikoner.rund('gentag', 'Gentag', 'data-tpid="mp-gentag" data-h="mpGentag"')}</div></div>
      <h1>Madplan</h1>
      ${HUS ? `<a class="knap mp-hus-pille" data-tpid="mp-husnavn" href="#/profil/husstande" aria-label="Husstand: ${esc(Profil.husNavn(HUS))}. Skift under Husstande">${ik('hus')}<span data-tpdata>${esc(Profil.husNavn(HUS))}</span>${ik('frem')}</a>` : ''}
      <div class="kort mp-tal3" id="mp-tal" data-tpid="mp-tal3"></div>
      <button type="button" class="knap hoved mp-bred" data-tpid="mp-generer" data-h="mpGenerer">Generer ny madplan</button>
      <button type="button" class="knap mp-bred" data-tpid="mp-hjemme" data-h="mpHjemme">${ik('hus')} Det har jeg derhjemme</button>
      <section class="kort mp-indst" data-tpid="mp-indst" aria-label="Valg til madplanen"><h2>Hvad skal med hver dag?</h2>
        <div class="chips mp-alle" id="mp-alle" data-tpid="bjaelke-madplan"></div>
        <div class="mp-valg" data-tpid="mp-valg">${Object.keys(VALG).map(raekke).join('')}</div>
      </section>
      <div id="mp-plan"></div>`;
    tegn();
    if (rulKoeb) { rulKoeb = false; setTimeout(() => { const e = $('.mp-koeb'); if (e && id === visning) e.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, 120); }
    Hjaelper.side([
      { tekst: 'Tryk på «Generer ny madplan», så vælger jeg retterne.', maal: 'mp-generer', bev: 'salto' },
      { tekst: 'Skriv her, hvad du har derhjemme. Så vælger jeg retter, du næsten kan lave.', maal: 'mp-hjemme', bev: 'skridt' },
      { tekst: 'Slå hovedret, salat og tilbehør til eller fra her. Det gælder alle dage.', maal: 'bjaelke-madplan', bev: 'skridt' },
      { tekst: 'Vælg, hvor mange dage og hvor mange varer der må købes.', maal: 'mp-valg', bev: 'hop' },
      { tekst: 'Passer en ret ikke? Tryk på pilene ved retten, og vælg en anden.', maal: ['mp-udskift', 'mp-tom-hoved'], bev: 'dans', valgfri: true },
      { tekst: 'Kryds varerne af, når du har købt dem.', maal: 'mp-koeb', bev: 'rul', valgfri: true }]);
  }
  const saet = (k, v) => {
    const ny = Math.max(VALG[k][2], Math.min(VALG[k][3], Math.round(Number(v)) || 0));
    if (k === 'dage' && ny !== ST.plan.length) { snap(); ST.dage = ny; saetDage(ny); }
    else ST[k] = ny;
    const inp = $(`.mp-inp[data-k="${k}"]`); if (inp) inp.value = vaerdi(k);
    gem(); tegn();
  };
  const goer = f => { snap(); f(); gem(true); tegn(); }; // en ændring af planen, som kan fortrydes
  const flyt = (fra, til, tom) => { if (!fra.length) return toast(tom); til.push(tilstand()); Object.assign(ST, JSON.parse(fra.pop())); ST.dage = ST.plan.length; const inp = $('.mp-inp[data-k="dage"]'); if (inp) inp.value = vaerdi('dage'); gem(true); tegn(); };
  const fyldTomme = (s) => ST.plan.forEach((d, i) => { if (d.paa[s] && !d[s]) { const k = kandidater(i, s)[0]; if (k) d[s] = k.r.id; } });
  Object.assign(H, {
    mpFortryd() { flyt(fortrydes, gentages, 'Der er ikke noget at fortryde.'); },
    mpGentag() { flyt(gentages, fortrydes, 'Der er ikke noget at gentage.'); },
    mpRyd() { if (!ST.plan.some(d => SLOTS.some(s => d[s]))) return toast('Madplanen er allerede tom.'); goer(() => { ST.plan.forEach(d => SLOTS.forEach(s => { d[s] = null; })); ST.koebt = []; }); toast('Madplanen er ryddet. Tryk Fortryd for at få den tilbage.'); },
    mpGenerer() { goer(() => { nyPlan(); ST.start = iDagIso(); ST.koebt = []; aabenDag = 0; }); toast('Ny madplan lavet fra i dag'); },
    mpTom(el) { const [i, s] = el.dataset.v.split(':'); popup(Number(i), s); },
    mpKoebt(el) { // kryds en vare af (gemmes med planen, så hele husstanden ser det)
      const n = el.dataset.v, k = new Set(ST.koebt || []), paa = !k.has(n);
      if (paa) k.add(n); else k.delete(n);
      ST.koebt = [...k]; el.setAttribute('aria-checked', paa); gem();
      const alle = koebListe(), x = [...k].filter(v => alle.has(v)).length, t = $('#mp-koeb-tal');
      if (t) t.textContent = x ? `${x} af ${alle.size} er krydset af` : 'Kryds af, når du har købt det.';
    },
    mpTrin(el) { const [k, d] = el.dataset.v.split(':'); saet(k, vaerdi(k) + Number(d)); },
    mpAlle(el) { // slå et felt til eller fra på alle dage. Når det slås til, får de tomme felter en ret.
      const s = el.dataset.v, til = !ST.plan.every(d => d.paa[s]);
      goer(() => { ST.plan.forEach(d => { d.paa[s] = til; if (!til) d[s] = null; }); if (til) fyldTomme(s); });
    },
    mpUdskift(el) { const [i, s] = el.dataset.v.split(':'); popup(Number(i), s); },
    mpVaelg(el) { const d = ST.plan[aaben.dag], s = aaben.s; lukArk(); goer(() => { d.paa[s] = true; d[s] = el.dataset.v; }); },
    async mpHjemme() { // ingredienserne derhjemme i et popupvindue. Ændringer slår igennem i planen med det samme.
      const d = ark(`<div class="mangler-top"><h2>Ingredienser</h2><button type="button" class="knap slet felt felt-s" data-tpid="mp-ryd-ingredienser" data-h="mpRydHjemme">Ryd ingredienser</button></div>
        <label class="skift" data-tpid="uden-krydderier"><input type="checkbox" id="udenkryd" ${udenKryd() ? 'checked' : ''}> <span>Ignorér krydderier</span></label>
        <div id="hj-boks" data-tpid="hj-boks"></div>
        <div class="rakke"><button type="button" class="knap" data-h="ingOversigt">${ik('tag')} Se alle ingredienser</button>${Ikoner.rund('luk', 'Luk', 'data-tpid="mp-luk" data-h="lukArk"')}</div>`);
      $('.ark-bag', d).addEventListener('click', lukArk);
      await Hjemme.vis($('#hj-boks', d), hjemmeAendret);
    },
    async mpRydHjemme() { // bekræft-vinduet afløser popuppen, så den åbnes igen bagefter
      const ja = await bekraeft('Vil du fjerne alle ingredienser fra listen? Du kan fortryde lige bagefter.', 'Ryd');
      await H.mpHjemme();
      if (ja) await Hjemme.ryd();
    },
    mpFjern() { const d = ST.plan[aaben.dag], s = aaben.s; lukArk(); goer(() => { d[s] = null; d.paa[s] = false; }); } // pladsen er slået fra på den dag, så «Generer» ikke fylder den igen
  });
  let rulKoeb = false; // flisen «Indkøb» på forsiden åbner Madplan ved «Det skal du købe»
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-mp=koeb]')) rulKoeb = true; }, true);
  document.addEventListener('change', e => { if (e.target.classList && e.target.classList.contains('mp-inp')) saet(e.target.dataset.k, e.target.value); });
  return { side, hjemmeAendret, status };
})();
