const API = SUPABASE_URL + '/rest/v1/';
const $ = (s, rod = document) => rod.querySelector(s);
const app = $('#app');
let visning = 0; // tæller sider, så et langsomt svar ikke overskriver en nyere side

const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const enc = encodeURIComponent;
// Gitterets mål står ét sted: --trin, --kol, --raekke og --tryk-touch i style.css. Her og i tilpas.js læses de derfra. Tallet 8 er kun reserven, hvis style.css endnu ikke er hentet.
const maal = v => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(v)) || 0, TRIN_PX = () => maal('--trin') || 8, KOL = () => maal('--kol') || 2 * TRIN_PX(), RAEKKE = () => maal('--raekke') || 4 * TRIN_PX(), TRYK_TOUCH = () => maal('--tryk-touch') || 6 * TRIN_PX();

// Små ting, der kun gemmes på denne enhed (hjælper til/fra, konti på enheden, kladder)
// Kladder (tekst, man er i gang med) gemmes pr. konto, så en anden konto på enheden ikke kan se dem (valg 9). Uden login: som før.
const KLADDER = new Set(['importTekst', 'nyTekst', 'linksFaerdig', 'hjcSvar', 'hjcNye', 'ivSvar', 'opdaterEgen', 'opdaterEgenSvar', 'opdatFoer', 'tipsEgen', 'tipsEgenSvar']);
// Indstillinger følger kontoen (valg 9): med login ligger de samlet i `kogebog_ind@<konto>` og sendes til databasen (Profil.indAendret). Uden login som før.
const INDSTILLINGER = new Set(['tema', 'lyd', 'glas', 'soegtype', 'egneStandard', 'filterStandard', 'toRuder', 'opskriftVisning', 'hjaelper_skjult', 'intro_set', 'husstand']); // husstand: den viste husstand eller 'alle' (valg 12)
const lager = {
  noegle(k) { const id = KLADDER.has(k) && Konto.aktivId(); return 'kogebog_' + k + (id ? '@' + id : ''); },
  // Kontoens indstillinger på enheden (null uden login). Første gang overtager kontoen enhedens egne indstillinger, så udseendet ikke skifter ved login.
  ind() {
    const id = Konto.aktivId(); if (!id) return null;
    const n = 'kogebog_ind@' + id;
    try {
      const g = localStorage.getItem(n);
      if (g != null) return JSON.parse(g) || {};
      const o = {};
      INDSTILLINGER.forEach(k => { const v = localStorage.getItem('kogebog_' + k); if (v != null) o[k] = JSON.parse(v); });
      localStorage.setItem(n, JSON.stringify(o)); return o;
    } catch (e) { return {}; }
  },
  hent(k, standard) {
    const o = INDSTILLINGER.has(k) && this.ind();
    if (o) return k in o ? o[k] : standard;
    try { const v = localStorage.getItem(this.noegle(k)); return v == null ? standard : JSON.parse(v); } catch (e) { return standard; }
  },
  gem(k, v) {
    const o = INDSTILLINGER.has(k) && this.ind();
    if (o) { o[k] = v; try { localStorage.setItem('kogebog_ind@' + Konto.aktivId(), JSON.stringify(o)); } catch (e) { /* privat tilstand */ } if (typeof Profil !== 'undefined') Profil.indAendret(); return; }
    try { localStorage.setItem(this.noegle(k), JSON.stringify(v)); } catch (e) { /* privat tilstand */ }
  },
  fjern(k) {
    const o = INDSTILLINGER.has(k) && this.ind();
    if (o) { delete o[k]; try { localStorage.setItem('kogebog_ind@' + Konto.aktivId(), JSON.stringify(o)); } catch (e) { /* privat tilstand */ } if (typeof Profil !== 'undefined') Profil.indAendret(); return; }
    try { localStorage.removeItem(this.noegle(k)); } catch (e) { /* privat tilstand */ }
  }
};
// Udseende: «auto» følger telefonen, «lys» og «moerk» er dit eget valg
const Tema = (() => {
  const mq = matchMedia('(prefers-color-scheme: dark)');
  const valg = () => { const v = lager.hent('tema', 'auto'); return v === 'lys' || v === 'moerk' ? v : 'auto'; };
  const anvend = () => {
    const v = valg(), moerk = v === 'moerk' || (v === 'auto' && mq.matches);
    document.documentElement.dataset.tema = moerk ? 'moerk' : 'lys';
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue('--papir').trim();
  };
  mq.addEventListener('change', anvend);
  // Udskrift er altid på lyst papir
  let foer = null;
  addEventListener('beforeprint', () => { foer = document.documentElement.dataset.tema; document.documentElement.dataset.tema = 'lys'; });
  addEventListener('afterprint', () => { if (foer) document.documentElement.dataset.tema = foer; foer = null; });
  return { valg, saet(v) { lager.gem('tema', v); anvend(); }, anvend };
})();
Tema.anvend();

// ---------- Supabase (REST, ingen pakker) ----------
// Med login sendes den aktive kontos token (Konto.hoved). Et udløbet token fornyes, og kaldet prøves én gang til.
async function api(sti, { method = 'GET', body, flet } = {}, igen = false) {
  const headers = await Konto.hoved();
  if (body) headers['Content-Type'] = 'application/json';
  if (method === 'POST' || method === 'PATCH') headers.Prefer = 'return=representation' + (flet === 'ignorer' ? ',resolution=ignore-duplicates' : flet ? ',resolution=merge-duplicates' : '');
  const res = await fetch(API + sti, { method, headers, cache: 'no-store', body: body && JSON.stringify(body) });
  if (res.status === 401 && headers.Authorization && !igen) { await Konto.token({ tving: true }); return api(sti, { method, body, flet }, true); }
  if (!res.ok) throw new Error(res.status + ' ' + await res.text());
  if (method === 'DELETE') return null;
  const t = await res.text(); // en funktion uden svar (void) giver en tom krop
  return t ? JSON.parse(t) : null;
}

// ---------- Typer ----------
const OPSKRIFT_KAT = ['Hovedret', 'Forret', 'Salat', 'Dessert', 'Tilbehør', 'Drikke']; // faste forslag til opskrifters kategori. Man kan altid skrive en ny.
// Kategoriens farve (style.css, --kat-…). Egne kategorier får «andet». Navnet står altid ved siden af farven.
const katIkon = k => ({ hovedret: 'gryde', forret: 'tomat', salat: 'skaal', dessert: 'kage', 'tilbehør': 'broed', drikke: 'kande' }[String(k || '').trim().toLowerCase()] || 'gryde'); // ikonet i en ret uden billede (udkast 2)
const katKl = k => 'kat kat-' + ({ hovedret: 'hovedret', forret: 'forret', salat: 'salat', dessert: 'dessert', 'tilbehør': 'tilbehoer', drikke: 'drikke' }[String(k || '').trim().toLowerCase()] || 'andet');
const OPSKRIFT_KOEKKEN = ['Dansk', 'Italiensk', 'Asiatisk', 'Spansk', 'Mexicansk', 'Fransk', 'Indisk', 'Amerikansk', 'Græsk', 'Mellemøstlig']; // faste forslag til køkken. Man kan altid skrive et nyt.
const TYPER = {
  opskrifter: {
    navn: 'Opskrifter', ny: 'Ny opskrift', rediger: 'Tilpas opskriften',
    tom: 'Der er ingen opskrifter endnu. Tryk på «Ny opskrift» for at skrive den første.',
    bekraeft: 'Vil du slette opskriften? Den kan ikke hentes tilbage.', slettet: 'Opskriften er slettet',
    felter: [
      { n: 'kilde', l: 'Hvor kommer opskriften fra?', t: 'kilde', hint: 'Skift, hvis den er sat forkert.' },
      { n: 'titel', l: 'Navn', t: 'text', kraevet: true },
      { n: 'beskrivelse', l: 'Kort beskrivelse', t: 'textarea', rows: 2 },
      { n: 'kategori', l: 'Kategori', t: 'kategori', hint: 'Vælg en af forslagene, eller skriv en ny.' },
      { n: 'koekken', l: 'Køkken', t: 'koekken', hint: 'Hvor kommer retten fra? Vælg et af forslagene, eller skriv et nyt.' },
      { n: 'svaerhed', l: 'Sværhed', t: 'valg', valg: [[1, '1 · Meget let'], [2, '2 · Let'], [3, '3 · Middel'], [4, '4 · Svær'], [5, '5 · Meget svær']] },
      { n: 'portioner', l: 'Antal portioner', t: 'number' },
      { n: 'tid_minutter', l: 'Tid i minutter', t: 'number', trin: 5, enhed: 'min' },
      { n: 'ingredienser', l: 'Ingredienser', t: 'ingredienser', hint: 'Én ingrediens i hvert felt. Skriv mængden først, fx «2 dl mælk». Skal den hakkes eller skæres, så skriv det efter et komma, fx «2 løg, finthakket». Tryk på «overskrift» for at sætte en overskrift over en ingrediens, fx Sovs eller Kødboller.' },
      { n: 'fremgangsmaade', l: 'Trin', t: 'trin', hint: 'Ét trin i hvert felt. Tryk på «deltrin» for at lave små skridt under et trin, og på «overskrift» for at dele trinene op, fx i sovs og kød. Skriv tiden med, fx «Kog i 10 minutter», så kan man starte et ur.' },
      { n: 'noter', l: 'Dine noter', t: 'textarea', rows: 3, hint: 'Dine egne råd til retten, fx «Halv portion chili til børnene». De følger med, når du deler opskriften.' },
      { n: 'kilde_url', l: 'Link til kilden', t: 'url', hint: 'Hvor opskriften kommer fra, fx en hjemmeside. Deler du en importeret opskrift uden for husstanden, ser de linket i stedet for trinene.' },
      { n: 'skjul_forslag', l: 'Foreslå ikke denne ret i madplanen', t: 'tjek', hint: 'Sæt kryds, hvis retten ikke skal dukke op som forslag. Det gælder kun husstandens madplan.' } // gemmes i tabellen skjul_forslag pr. husstand, ikke på opskriften
    ]
  },
  tips: {
    navn: 'Tips', ny: 'Nyt tip', rediger: 'Tilpas tippet',
    tom: 'Der er ingen tips endnu. Et tip er et lille råd, fx «Kom salt i vandet, før pastaen».',
    bekraeft: 'Vil du slette tippet? Det kan ikke hentes tilbage.', slettet: 'Tippet er slettet',
    felter: [
      { n: 'titel', l: 'Navn', t: 'text', kraevet: true, hint: 'Skriv det, som det står i opskrifterne, fx «koge ris». Så bliver ordet til et link.' },
      { n: 'tekst', l: 'Tip', t: 'textarea', rows: 5, kraevet: true },
      { n: 'opskrift_id', l: 'Hører til opskrift', t: 'opskrift', hint: 'Valgfrit. Tippet vises i tips-listen ved den opskrift. Står ordet i andre opskrifters trin, finder appen dem selv.' }
    ]
  }
};

// ---------- Små hjælpere ----------
let tt;
// Beskeder: står i 4 sekunder (8 med «Fortryd»). En fejl (valg.bliv) står, til man trykker «Luk», handler eller skifter side.
function toast(tekst, valg = {}) {
  const el = $('#toast'), luk = () => el.classList.remove('vis');
  clearTimeout(tt);
  const t = document.createElement('span'); t.className = 'toast-tekst'; t.textContent = tekst;
  el.replaceChildren(t);
  const knap = (navn, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-knap'; b.textContent = navn; b.addEventListener('click', fn); el.append(b); };
  if (valg.fortryd) knap('Fortryd', () => { luk(); valg.fortryd(); });
  if (valg.handling) knap(valg.handling[0], () => { luk(); valg.handling[1](); });
  if (valg.bliv || valg.staa) knap('Luk', luk); // staa: står som bliv, men er ikke en fejl
  el.setAttribute('role', valg.bliv ? 'alert' : 'status');
  el.classList.toggle('fejl', !!valg.bliv);
  el.classList.add('vis');
  if (!valg.bliv && !valg.staa) tt = setTimeout(luk, valg.fortryd ? 8000 : 4000);
}
const fejlbesked = tekst => toast(tekst, { bliv: true });
// Kategorien «Andet» i databasen og en ingrediens uden kategori vises begge som «Ikke sorteret»
const IKKE_SORTERET = 'Ikke sorteret';
const katNavn = k => !k || k.navn_norm === 'andet' ? IKKE_SORTERET : k.navn;
window.addEventListener('hashchange', () => { const el = $('#toast'); if (el.classList.contains('fejl')) el.classList.remove('vis'); });
// Glasboble, der glider hen under det valgte (NavBar, SearchFilter og ThemeSwitch fra designsystemet, opdatering 5).
// Gruppen skal have position (relative, fixed). data-glid på gruppen er vælgeren for det valgte. straks: uden bevægelse (første gang og ved ny størrelse).
const Glid = (() => {
  const roligt = matchMedia('(prefers-reduced-motion: reduce)');
  function saet(gruppe, aktiv, straks) {
    if (!gruppe) return;
    let b = gruppe.querySelector(':scope > .glidboble');
    if (!b) { b = document.createElement('span'); b.className = 'glidboble'; b.setAttribute('aria-hidden', 'true'); b.innerHTML = '<span></span>'; gruppe.prepend(b); straks = true; }
    gruppe.classList.add('glid-klar');
    if (!aktiv || aktiv.offsetParent !== gruppe) { b.classList.remove('vist'); return; } // skjult (fx Tilpas) eller ikke i gruppen
    const chip = aktiv.classList.contains('chip'), ind = chip ? parseFloat(getComputedStyle(aktiv, '::before').top) || 0 : 0; // chippens flade (::before) sidder lidt inde foroven og forneden
    b.classList.toggle('straks', !!straks || !b.classList.contains('vist'));
    b.style.transform = `translate(${aktiv.offsetLeft}px, ${aktiv.offsetTop + ind}px)`;
    b.style.width = aktiv.offsetWidth + 'px'; b.style.height = (aktiv.offsetHeight - 2 * ind) + 'px';
    b.style.borderRadius = getComputedStyle(aktiv, chip ? '::before' : null).borderRadius;
    b.style.setProperty('--bf', getComputedStyle(aktiv).getPropertyValue('--bf'));
    if (b.classList.contains('straks')) { void b.offsetWidth; requestAnimationFrame(() => b.classList.remove('straks')); }
    else if (!roligt.matches) { b.classList.add('flytter'); clearTimeout(b.tid); b.tid = setTimeout(() => b.classList.remove('flytter'), 260); }
    b.classList.add('vist');
  }
  const alle = (rod = document, straks = true) => rod.querySelectorAll('[data-glid]').forEach(g => saet(g, g.querySelector(g.dataset.glid), straks));
  const nav = straks => saet($('#nav'), $('#nav a[aria-current=page]'), straks);
  // Bjælken skifter størrelse og knapper (sidebjælke, Tilpas, Designer): boblen følger med uden at glide
  new ResizeObserver(() => nav(true)).observe($('#nav'));
  new MutationObserver(() => nav(true)).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', () => alle(document, true));
  if (document.fonts) document.fonts.ready.then(() => { nav(true); alle(document, true); });
  return { saet, alle, nav };
})();
const info = t => { app.innerHTML = `<p class="tomt">${t}</p>`; };
const henter = () => { app.innerHTML = '<p class="tomt henter">Henter…</p>'; };

// ---------- Skydere ----------
// Den fyldte del af banen følger tommelfingeren: --p (0 til 1) sættes her, når skyderen flyttes og når en side sætter værdien (kald skyderSynk bagefter).
const skyderP = el => { const a = Number(el.min || 0), b = Number(el.max || 100); el.style.setProperty('--p', b > a ? Math.min(1, Math.max(0, (Number(el.value) - a) / (b - a))) : 0); };
const skyderSynk = rod => (rod || document).querySelectorAll('input[type=range]').forEach(skyderP);
document.addEventListener('input', e => { if (e.target.matches && e.target.matches('input[type=range]')) skyderP(e.target); });

// ---------- Sideskift ----------
// Det nye indhold glider ind, når det er klar (ikke mens der står «Henter…»).
let indKlar = false, foerste = true, dybde = 0, indTimer;
function spilInd() {
  app.classList.remove('sideud', 'sideind');
  void app.offsetWidth; // start animationen forfra
  app.classList.add('sideind');
  clearTimeout(indTimer); indTimer = setTimeout(() => app.classList.remove('sideind'), 700);
}
new MutationObserver(() => {
  if (indKlar && app.firstChild && !$('.henter', app)) { indKlar = false; spilInd(); }
}).observe(app, { childList: true });
// ---------- Sideskift med View Transitions (2.36.0) ----------
// Browseren tager et billede af den gamle side og toner over til den nye. Billedet på kortet og billedet øverst på opskriften glider over i hinanden.
// Den gamle side står højst VT_MAKS ms (samme tid som ventetiden på «Henter…»), så toner den over til «Henter…», og siden glider ind, når den er klar. Uden understøttelse, med reduceret bevægelse, i to ruder og i Designer bruges klasserne sideud/sideind.
const VT_MAKS = 150;
let aktivVT = null;
const ventMs = ms => new Promise(r => setTimeout(r, ms));
const kanVT = () => !!document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches
  && !document.body.classList.contains('tilpas-menu') && !document.body.classList.contains('tilpas-form');
const opskId = h => (/^#\/opskrifter\/([^/?]+)$/.exec(h) || [])[1];
// Billedet får et navn, hvis det er i syne (et billede uden for skærmen ville flyve ind udefra)
function navngivBillede(erOpskriften, rid) {
  let bil;
  if (erOpskriften) bil = $('.opsk-billeder .bil-stor img', app);
  else { const a = [...app.querySelectorAll('a.op-link')].find(l => l.getAttribute('href') === '#/opskrifter/' + rid); bil = a && $('img:is(.thumb, .op-gbil)', a.closest('.op-raekke, .op-gkort')); }
  if (!bil) return;
  const r = bil.getBoundingClientRect();
  if (!r.width || r.bottom < 0 || r.top > innerHeight) return;
  bil.style.viewTransitionName = 'opsk-bil'; bil.dataset.vtn = '';
}
async function skiftMedVT(id, forrige, vis) {
  const rod = document.documentElement, nyId = opskId(location.hash), gammelId = opskId(forrige);
  if (gammelId) navngivBillede(true, gammelId); else if (nyId) navngivBillede(false, nyId); // den gamle side
  rod.dataset.vt = app.dataset.retning;
  let sent = false, t;
  const vt = aktivVT = document.startViewTransition(async () => {
    if (id !== visning) return;
    // Mens billedet af den gamle side står, går ventetiden på «Henter…» i stå: den skal vises med det samme, når tiden er gået
    const grænse = new Promise(r => { t = setTimeout(() => { sent = true; indKlar = true; app.querySelectorAll('.henter, .henter-sen').forEach(e => { e.style.animationDelay = '0s'; }); r(); }, VT_MAKS); });
    await Promise.race([vis(true), grænse]);
    clearTimeout(t);
    if (sent) return; // «Henter…» står der: ingen billede at følge
    const im = $('.opsk-billeder .bil-stor img', app);
    if (im && !im.complete) await Promise.race([im.decode().catch(() => {}), ventMs(400)]);
    if (nyId) navngivBillede(true, nyId); else if (gammelId) navngivBillede(false, gammelId); // den nye side
  });
  vt.ready.catch(() => {});
  vt.updateCallbackDone.catch(() => {});
  await vt.finished.catch(() => {});
  document.querySelectorAll('[data-vtn]').forEach(el => { el.style.viewTransitionName = ''; delete el.dataset.vtn; });
  if (aktivVT === vt) { aktivVT = null; rod.removeAttribute('data-vt'); }
}
// Uden net virker appen ikke (punkt 56): svar fra Supabase gemmes ikke på enheden (sw.js), så siden siger det i stedet
const ingenNet = e => !navigator.onLine || e instanceof TypeError || (e && e.kode === 'net');
function fejl(e) {
  console.error(e);
  app.innerHTML = `<div class="fejlboks">${ingenNet(e) ? 'Ingen forbindelse. Appen virker, når du er på nettet igen.' : 'Siden kunne ikke hentes. Tjek internettet, og prøv igen.'}</div>
    <button class="knap" data-h="igen">${ik('genindlaes')} Prøv igen</button>`;
}
const ik = Ikoner.svg;
const KILDER = { egen: 'Min egen opskrift', importeret: 'Importeret opskrift' }; // mærket på en opskrift (kolonnen `kilde`)
const kildeAf = r => r && r.kilde === 'importeret' ? 'importeret' : 'egen';
const vaert = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } }; // «valdemarsro.dk» i stedet for hele adressen
const stjernetekst = n => Ikoner.stjerner(n);
function chips(r) {
  return [
    r.kategori && { kl: katKl(r.kategori), t: esc(r.kategori) },
    r.koekken && esc(r.koekken),
    r.kilde && { kl: 'kilde-maerke', t: `${ik(kildeAf(r) === 'egen' ? 'blyant' : 'hent')} ${esc(Profil.maerkeTekst(r))}` },
    r.svaerhed && `<span aria-label="Sværhed ${r.svaerhed} af 5">Sværhed ${stjernetekst(r.svaerhed)}</span>`,
    r.tid_minutter && `${ik('ur')} ${r.tid_minutter} min`
  ].filter(Boolean);
}
const linjer = t => String(t || '').split('\n').map(s => s.trim().replace(/^(\d+[.)]|[-•*])\s+/, '')).filter(Boolean);

// Ark: lille vindue nedefra. Bruges til bekræftelse og til at oprette tip på stedet.
// Med tastatur: fokus flytter ind i vinduet, Tab bliver i det, og når det lukkes, kommer fokus tilbage, hvor det var.
let arkFoer = null, medTastatur = false; // på touch flytter fokus kun, når man bruger tastatur, så skærmtastaturet ikke dukker op af sig selv
addEventListener('keydown', e => { if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') medTastatur = true; }, true);
addEventListener('pointerdown', () => { medTastatur = false; }, true);
function ark(html) {
  const foer = $('#ark') ? arkFoer : document.activeElement;
  lukArk(true);
  const d = document.createElement('div');
  d.id = 'ark';
  d.innerHTML = `<div class="ark-bag"></div><div class="ark-kort" role="dialog" aria-modal="true">${html}</div>`;
  document.body.append(d);
  const h = d.querySelector('.ark-kort h2, .ark-kort h3'); // vinduet får sin overskrift som navn i skærmlæsere
  if (h) { h.id = h.id || 'ark-titel'; d.querySelector('.ark-kort').setAttribute('aria-labelledby', h.id); }
  arkFoer = foer;
  if (medTastatur || !matchMedia('(pointer: coarse)').matches) setTimeout(() => { if (d.isConnected && !d.contains(document.activeElement)) { const f = d.querySelector('.ark-kort input:not([type=hidden]), .ark-kort textarea, .ark-kort select, .ark-kort button, .ark-kort a[href]'); if (f) f.focus({ preventScroll: true }); } }, 60);
  return d;
}
// Menuer åbner fra deres knap (opdatering 5, valg 10): menuen vokser ud af knappen, så man ser, hvor den kom fra.
// Gælder alle menuer (billedmenuen, Designers «Tilføj» og nye menuer). Bundark, der ikke er menuer, kommer stadig nedefra. Med reduceret bevægelse står menuen bare der.
function menuFra(menu, knap) {
  if (!menu || !knap || !document.documentElement.classList.contains('blod')) return;
  menu.style.animation = 'none'; // målt uden den animation, der måske allerede kører (fx arkets egen)
  const m = menu.getBoundingClientRect(), k = knap.getBoundingClientRect();
  menu.style.animation = '';
  menu.style.transformOrigin = `${Math.round(k.left + k.width / 2 - m.left)}px ${Math.round(k.top + k.height / 2 - m.top)}px`;
  menu.classList.remove('menu-ind'); void menu.offsetWidth; menu.classList.add('menu-ind');
}
// Vinduet glider ned og toner ud. «straks» fjerner det med det samme, fx når et nyt vindue afløser det.
function lukArk(straks) {
  const a = $('#ark');
  if (!a) return;
  if (straks !== true && a.contains(document.activeElement) && arkFoer && arkFoer.isConnected && arkFoer !== document.body) arkFoer.focus({ preventScroll: true });
  if (straks === true || matchMedia('(prefers-reduced-motion: reduce)').matches) { a.remove(); return; }
  a.removeAttribute('id'); a.classList.add('ark-ud');
  setTimeout(() => a.remove(), 260);
}
function bekraeft(tekst, ja = 'Slet') {
  return new Promise(svar => {
    const d = ark(`<p class="ark-tekst">${esc(tekst)}</p><div class="rakke">
      <button class="knap" data-svar="0">Behold</button><button class="knap ${ja === 'Slet' || ja === 'Ryd' ? 'slet' : ja === 'Nulstil' || ja === 'Fjern' ? 'annuller' : 'hoved'}" data-svar="1">${ja === 'Slet' ? ik('slet') + ' ' : ''}${esc(ja)}</button></div>`);
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-svar]');
      if (b || e.target.closest('.ark-bag')) { lukArk(); svar(!!b && b.dataset.svar === '1'); }
    });
  });
}

// ---------- Dubletter: samme opskriftsnavn ----------
const navnNoegle = t => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
const findNavn = (liste, titel, undtag) => { const n = navnNoegle(titel); return n ? liste.find(o => o.id !== undtag && navnNoegle(o.titel) === n) : null; };
// Spørger, hvad der skal ske med opskrifter, der allerede findes. Svarer 'gem', 'spring' eller null (annuller).
function spoergDublet(dubletter, antal) {
  return new Promise(svar => {
    const en = antal === 1, d0 = dubletter[0];
    const tekst = en ? `«${d0.titel}» findes allerede.` : dubletter.length === 1 ? `«${d0.titel}» findes allerede.` : `${dubletter.length} af opskrifterne findes allerede.`;
    const se = d0.id ? `<a class="knap hel" href="#/opskrifter/${d0.id}" data-svar="se">Se opskriften</a>` : '';
    const d = ark(`<p class="ark-tekst">${esc(tekst)}</p><div class="rakke">${en || dubletter.length === 1 ? se : ''}
      <button class="knap gem" data-svar="gem">${en ? 'Gem alligevel' : 'Gem alle'}</button>
      ${en ? '' : '<button class="knap" data-svar="spring">Spring over dem</button>'}
      <button class="knap annuller" data-svar="nej">Annuller</button></div>`);
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-svar]');
      if (!b && !e.target.closest('.ark-bag')) return;
      const v = b ? b.dataset.svar : 'nej';
      lukArk(); svar(v === 'gem' || v === 'spring' ? v : null);
    });
  });
}

// ---------- Ingredienser: mængde, enhed, navn ----------
const ENHEDER = ['g', 'kg', 'rulle', 'ruller', 'stilk', 'stilke', 'dryp', 'ml', 'cl', 'dl', 'l', 'tsk', 'spsk', 'stk', 'knsp', 'nip', 'dåse', 'dåser', 'fed', 'bundt', 'pk', 'pakke', 'pakker', 'skive', 'skiver', 'håndfuld', 'glas', 'kop', 'kopper', 'pose', 'poser', 'bakke', 'bakker', 'stængel', 'stængler', 'knivspids', 'shot'];
const BROEK = { '½': 0.5, '¼': 0.25, '¾': 0.75, '1/2': 0.5, '1/4': 0.25, '3/4': 0.75 };
function tal(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (v == null) return null;
  const s = String(v).trim();
  if (s in BROEK) return BROEK[s];
  const n = parseFloat(s.replace(',', '.'));
  return isFinite(n) ? n : null;
}
// Gør et ingrediensnavn simpelt: «finthakket løg» og «løg skåret i tynde skiver» bliver til «løg». Forkortelser skrives ud («hakk» -> «hakket»).
// Bruges kun under «Hvad kan jeg lave?» og i ingrediensdatabasen. Selve opskriften beholder navnene, som de står.
// Rigtige produkter som «hakkede tomater» og «hakket svinekød» beholdes.
const FORKORT = [[/\bfinthakk\b/gi, 'finthakket'], [/\bgrofthakk\b/gi, 'grofthakket'], [/\bhakk\b/gi, 'hakket'], [/\brev\b/gi, 'revet'], [/\bskr\b/gi, 'skrællet']];
const PRODUKT = /^(hakkede|flåede|knuste|pillede|hele|tørrede) tomater\b|^hakket (okse|svine|kalve|lamme|kylling|kalkun|and|blandet )?\s?kød$|^hakket (okse|svine|kalve|lamme|kylling|kalkun)kød$/i;
const TILBEREDT = /\b(finthakket|finthakkede|grofthakket|grofthakkede|hakket|hakkede|revet|revne|skåret|skårne|snittet|snittede|pillet|pillede|skrællet|skrællede|presset|pressede|knust|knuste|smuldret|smuldrede|fint|groft)\b/gi;
function simpel(navn) {
  let n = String(navn).trim();
  FORKORT.forEach(([r, t]) => { n = n.replace(r, t); });
  if (PRODUKT.test(n)) return n;
  let s = n.replace(/\([^)]*\)/g, ' ').replace(/,.*$/, ' ').replace(/\b(skåret|skårne|snittet|snittede|i tern|i skiver|i tynde|i strimler|i både|i stykker|i bidder)\b.*$/i, ' ').replace(TILBEREDT, ' ').replace(/\s+/g, ' ').trim();
  return s || n;
}
// Deler et navn i selve varen og forberedelsen: «finthakket løg» bliver til { n: 'løg', f: 'finthakket' } (opdatering 4c).
// Varen findes med «simpel». Det, der blev taget væk, er forberedelsen.
function delIng(navn) {
  let n = String(navn).trim();
  FORKORT.forEach(([r, t]) => { n = n.replace(r, t); });
  const s = simpel(n);
  if (s === n) return { n, f: '' };
  const pudset = t => t.replace(/[()]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;.:]+|[\s,;.:]+$/g, '');
  const i = n.toLowerCase().indexOf(s.toLowerCase()), ord = s.toLowerCase().split(' ');
  return { n: s, f: i >= 0 ? [n.slice(0, i), n.slice(i + s.length)].map(pudset).filter(Boolean).join(', ')
    : pudset(n.split(/\s+/).filter(o => !ord.includes(o.toLowerCase())).join(' ')) };
}
// En linje er mængde, enhed og navn. Det efter første komma er forberedelsen: «2 løg, finthakket» (et komma i en parentes tæller ikke).
function parseIng(linje) {
  const s = String(linje).trim().replace(/^[-•*]\s*/, '');
  const m = s.match(/^(\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾])\s*(.*)$/);
  const rest = m && m[2] ? m[2] : s, d = rest.match(/^((?:[^,(]|\([^)]*\))+),\s*(.*)$/);
  const tekst = d && d[1].trim() ? d[1].trim() : rest, f = d && d[1].trim() ? d[2].trim() : '';
  if (!m || !m[2]) return { m: null, e: '', n: tekst, ...(f && { f }) };
  const ord = tekst.split(/\s+/);
  let e = '';
  if (ord.length > 1 && ENHEDER.includes(ord[0].toLowerCase().replace(/\.$/, ''))) e = ord.shift().replace(/\.$/, '');
  return { m: tal(m[1]), e, n: ord.join(' '), ...(f && { f }) };
}
function normIng(x) {
  if (typeof x === 'string') return parseIng(x);
  if (!x || typeof x !== 'object') return null;
  const n = String(x.n ?? x.navn ?? x.name ?? '').trim();
  if (!n) return null;
  const f = String(x.f ?? x.forberedelse ?? x.tilberedning ?? '').trim(), id = typeof x.id === 'string' ? x.id : '', t = id && typeof x.t === 'string' ? x.t.trim() : ''; // t: et alias, som det står i opskriften
  const eller = Array.isArray(x.eller) ? x.eller.filter(v => typeof v === 'string') : null; // en af flere varer (Styr på ingredienser)
  const el = id && Array.isArray(x.el) ? x.el.filter(v => typeof v === 'string') : null, og = id && Array.isArray(x.og) ? x.og.filter(v => typeof v === 'string') : null; // el: eller-varer, og: og-varer ved siden af id (teksten står, som den er)
  return { m: tal(x.m ?? x.maengde ?? x['mængde'] ?? x.antal), e: String(x.e ?? x.enhed ?? '').trim(), n, ...(f && { f }), ...(id && { id }), ...(t && { t }), ...(el && el.length && { el }), ...(og && og.length && { og }), ...(eller && eller.length && { eller }) };
}
// ingredienser gemmes som en liste. Et element { g: "Sovs" } er en overskrift, resten er ingredienser.
// En ingrediens er { m: mængde, e: enhed, n: navn, id: ingrediensens id i kataloget, f: forberedelse, t: teksten, som den står i opskriften }. «id» og «n» sættes ved «Gem» (Katalog.knyt).
// «t» sættes kun, når teksten er et alias (fx «kyllingefilet» for kyllingebryst). Så vises teksten, som den står, mens søgning og «Hvad kan jeg lave?» går på ingrediensen.
// En linje med en af flere varer har «eller»: [id, …] i stedet for «id». Navnet, der vises, kommer fra kataloget (Katalog.navn). «n» er en kopi, hvis kataloget ikke er hentet.
// (Ældre kode ignorerer overskrifterne, så de gør ingen skade.)
function ingListe(r) {
  return (Array.isArray(r.ingredienser) ? r.ingredienser : []).map(x =>
    x && typeof x === 'object' && typeof x.g === 'string' ? (x.g.trim() ? { g: x.g.trim() } : null) : normIng(x)).filter(Boolean);
}
const ingAf = r => ingListe(r).filter(x => !('g' in x));
// [{ navn: null | "Sovs", ing: [...] }, ...]. Første gruppe har intet navn, hvis der står ingredienser før første overskrift.
function ingGrupper(r) {
  const ud = [{ navn: null, ing: [] }];
  for (const x of ingListe(r)) {
    if ('g' in x) ud.push({ navn: x.g, ing: [] }); else ud[ud.length - 1].ing.push(Katalog.medNavn(x)); // navnet fra kataloget
  }
  return ud.filter((g, i) => g.ing.length || (i > 0 && g.navn));
}
// fremgangsmaade er tekst: ét trin pr. linje. En linje, der starter med mellemrum, er et deltrin under trinnet over.
// En linje, der starter med «# », er en overskrift (fx «# Sovs»). Den gælder for alle trin under sig, til næste overskrift: trinnet får g = «Sovs».
// Overskrifter er ikke trin: de tæller ikke med i nummereringen, i «Trin 2 af 6» eller i billedernes trin.
const TRINRENS = /^(\d+[.)]|[-•*])\s+/;
function trinAf(r) {
  const ud = [];
  let g = null;
  for (const raa of String(r.fremgangsmaade || '').split('\n')) {
    const over = /^\s*#\s*(\S.*)$/.exec(raa);
    if (over) { g = over[1].trim(); continue; }
    const t = raa.trim().replace(TRINRENS, '');
    if (!t) continue;
    if (/^\s/.test(raa) && ud.length) ud[ud.length - 1].del.push(t); else ud.push({ t, del: [], ...(g && { g }) });
  }
  return ud;
}
const trinTilTekst = trin => trin.map((t, i) => [...(t.g && t.g !== (trin[i - 1] || {}).g ? ['# ' + t.g] : []), t.t, ...t.del.map(d => '  ' + d)].join('\n')).join('\n');
// [{ navn: null | "Sovs", trin: [{ ...trin, i }] }, ...]: trinene i rækkefølge, delt op ved hver ny overskrift. «i» er trinnets nummer (fra 0) i hele retten.
function trinGrupper(trin) {
  const ud = [];
  trin.forEach((t, i) => {
    if (!ud.length || ud[ud.length - 1].navn !== (t.g || null)) ud.push({ navn: t.g || null, trin: [] });
    ud[ud.length - 1].trin.push({ ...t, i });
  });
  return ud;
}
function visTal(n) {
  const d = n >= 100 ? 0 : n >= 1 ? 1 : 2;
  return String(Math.round(n * 10 ** d) / 10 ** d).replace('.', ',');
}
const visIng = (i, faktor = 1) => [i.m != null ? visTal(i.m * faktor) : '', i.e, i.n].filter(Boolean).join(' ') + ((f => f ? ', ' + f : '')(typeof Katalog !== 'undefined' && Katalog.fVist ? Katalog.fVist(i) : i.f)); // «2 løg, finthakket». Forberedelsen uden en vare, der allerede står i navnet

// ---------- Begreber: ord i en opskrift, der har et tip ----------
function begreberAf(tips) {
  return [
    ...tips.filter(t => t.titel).map(t => ({ type: 'tips', id: t.id, navn: t.titel.trim(), tekst: t.tekst }))
  ].filter(b => b.navn.length > 1).sort((a, b) => b.navn.length - a.navn.length);
}
const BOGSTAV = /[a-zæøåéü0-9]/;
function medBegreber(tekst, begreber) {
  const lav = tekst.toLowerCase(), fund = [];
  for (const b of begreber) {
    const n = b.navn.toLowerCase();
    let i = -1;
    while ((i = lav.indexOf(n, i + 1)) !== -1) {
      const foer = lav[i - 1], efter = lav[i + n.length];
      if ((foer && BOGSTAV.test(foer)) || (efter && BOGSTAV.test(efter))) continue;
      if (fund.some(f => i < f.s + f.l && f.s < i + n.length)) continue;
      fund.push({ s: i, l: n.length, b });
    }
  }
  fund.sort((a, b) => a.s - b.s);
  let ud = '', p = 0;
  for (const f of fund) {
    ud += esc(tekst.slice(p, f.s)) + `<button type="button" class="begreb" data-tpid="begreb" data-h="begreb" data-v="${f.b.type}:${f.b.id}">${esc(tekst.slice(f.s, f.s + f.l))}</button>`;
    p = f.s + f.l;
  }
  return ud + esc(tekst.slice(p));
}
let kendteBegreber = [];

// ---------- Ure ----------
function tidISek(tekst) {
  const m = String(tekst).match(/(\d+(?:[.,]\d+)?)\s*(sekunder|sekund|sek|minutter|minut|min|timer|time)(?![a-zæøå])/i);
  if (!m) return 0;
  const n = parseFloat(m[1].replace(',', '.')), e = m[2].toLowerCase();
  return Math.round(n * (e.startsWith('s') ? 1 : e.startsWith('m') ? 60 : 3600));
}
const visTid = s => { s = Math.max(0, Math.ceil(s)); const t = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (t ? t + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const visVarighed = s => s >= 3600 ? `${visTal(s / 3600)} time${s === 3600 ? '' : 'r'}` : s >= 60 ? `${visTal(s / 60)} min` : `${s} sek`;
let ure = [], urNr = 0;
function startUr(navn, sek) {
  ure.push({ id: ++urNr, navn, slut: Date.now() + sek * 1000, sek, varslet: false, faerdig: false });
  Lyd.spil('klik'); tegnUre();
  Hjaelper.sig(`Uret er startet: ${visVarighed(sek)}. Jeg siger til, når tiden er gået.`, { nu: true });
}
function tegnUre() {
  $('#ure').innerHTML = ure.map(u => `<div class="ur${u.faerdig ? ' faerdig' : ''}" data-ur="${u.id}">
    <span>${ik('ur')} <b>${u.faerdig ? 'Færdig!' : visTid((u.slut - Date.now()) / 1000)}</b> ${esc(u.navn)}</span>
    <button type="button" data-h="stopUr" data-v="${u.id}" aria-label="Stop uret">×</button></div>`).join('');
  document.documentElement.style.setProperty('--ure-h', $('#ure').offsetHeight + 'px'); // så «Tilføj tip» ikke skjuler sig bag urene
  document.querySelectorAll('[data-urvis]').forEach(el => {
    const u = ure.find(x => x.navn === el.dataset.urvis);
    el.textContent = u ? (u.faerdig ? 'Tiden er gået!' : visTid((u.slut - Date.now()) / 1000)) : '';
  });
}
setInterval(() => {
  if (!ure.length) return;
  for (const u of ure) {
    const rest = (u.slut - Date.now()) / 1000;
    if (!u.varslet && u.sek > 120 && rest <= 60 && rest > 0) { u.varslet = true; Hjaelper.sig(`Husk uret: Der er 1 minut tilbage af «${u.navn}».`); }
    if (!u.faerdig && rest <= 0) {
      u.faerdig = true; Lyd.spil('ur');
      if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
      toast('Tiden er gået: ' + u.navn);
      Hjaelper.sig(`Ding! Tiden er gået: «${u.navn}».`, { glad: true, nu: true });
    }
  }
  tegnUre();
}, 500);

// ---------- Router ----------
let opskriftFra = null; // kom man til opskriften fra madplanen, fører tilbage-knappen dertil
const spor = []; // browserens historik: plads k (gemt i history.state.kb) = siden. Bruges til at lade Tilbage og Frem bruge historikken, når siden er den samme, så browserens egne knapper passer sammen med appens
let sporNu = -1, sporRetning = null;
function foelgSpor() { // ny side lægges efter den nuværende (det, der lå foran, glemmes). Tilbage og frem i historikken flytter kun pladsen.
  const k = history.state && history.state.kb;
  if (Number.isInteger(k)) { sporRetning = sporNu < 0 || k === sporNu ? null : k < sporNu ? 'tilbage' : 'frem'; sporNu = k; }
  else { sporNu++; spor.length = sporNu; sporRetning = null; history.replaceState({ kb: sporNu }, ''); }
  spor[sporNu] = location.hash || '#/';
}
// «Tilbage» går ét niveau op (en underside til siden over, en øverste side til forsiden), ikke til den side, man sidst så. «Frem» findes kun efter et Tilbage og husker siderne, man gik tilbage fra. Går man et andet sted hen, glemmes de.
let fremStak = [], knap = null, sidsteHash = null; // knap: {hash, retning} = det skift, en af knapperne har sat i gang
function foelgKnap() {
  const h = location.hash || '#/';
  if (h === sidsteHash) return;
  sidsteHash = h;
  if (knap && knap.hash === h) sporRetning = sporRetning || knap.retning; else fremStak.length = 0;
  knap = null;
}
const FREM_NAVN = { '#/opskrifter': 'Opskrifter', '#/tips': 'Tips', '#/forslag/madplan': 'Madplan', '#/profil': 'Profil', '#/': 'forsiden' };
const fremNavn = h => FREM_NAVN[h] || (/^#\/opskrifter\/[^/]+$/.test(h) ? 'opskriften' : 'siden');
// Tilbage og Frem er én pille (Ikoner.tilbage), som altid vises. Siderne giver den deres Tilbage; her får Frem sit link, når der er en side at gå frem til (ellers er den grå).
// Sider uden egen pille (forsiden og formularer) får en med grå Tilbage. Ikke i trin for trin, i to ruder uden pille, og mens siden hentes.
function opdaterTf() {
  let tf = app.querySelector('.tf');
  if (!tf) {
    if (document.body.dataset.side === 'lav' || document.body.classList.contains('ruder-vist') || !app.firstElementChild || app.querySelector('.henter')) return;
    app.insertAdjacentHTML('afterbegin', Ikoner.tilbage(null));
    tf = app.firstElementChild;
  }
  const fr = tf.querySelector('.tf-frem'), maal = fremStak[fremStak.length - 1];
  if (maal) {
    if (fr.getAttribute('href') !== maal) { const t = 'Frem til ' + fremNavn(maal); fr.setAttribute('href', maal); fr.setAttribute('aria-label', t); fr.title = t; }
    fr.removeAttribute('aria-disabled'); fr.removeAttribute('role');
  } else if (fr.hasAttribute('href')) {
    fr.removeAttribute('href'); fr.setAttribute('role', 'link'); fr.setAttribute('aria-disabled', 'true'); fr.setAttribute('aria-label', 'Frem'); fr.title = 'Frem';
  }
}
new MutationObserver(opdaterTf).observe(app, { childList: true, subtree: true });
const FANER = new Set(['#/opskrifter', '#/tips', '#/forslag/madplan', '#/profil']); // menuens faner: skift mellem dem er hyppige og står på samme niveau, så kun en kort fade, ingen sidebevægelse
const UD_MS = { samme: 70, andet: 90 }; // det gamle toner ud (samme tal som --ud-tid i style.css)
const UDEN_BJAELKE = new Set(['log-ind', 'opret-konto', 'konto', 'invitation', 'ven', 'del', 'samtykke']);
async function route() {
  if (/^#\/(forslag|hjemme)\/?$/.test(location.hash)) { location.replace('#/forslag/madplan'); return; } // «Hvad kan jeg lave?» er fjernet: ingredienserne står nu i madplanen
  if (/^#\/mere\/?$/.test(location.hash)) { location.replace('#/profil/indstillinger'); return; } // Indstillinger ligger nu under Profil
  const id = ++visning;
  const forrige = sidsteHash;
  if (aktivVT) { try { aktivVT.skipTransition(); } catch (e) { /* intet at springe over */ } }
  foelgSpor(); foelgKnap();
  lukArk(); slipSkaerm(); sidsteValg = ''; navTilpas(null);
  Hjaelper.side(null);
  const dele = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent), [a, b, c, d] = dele;
  // En konto uden profil (navn) skal have et navn, før den kan bruge appen (profil_opret)
  const k = Konto.aktiv();
  if (k && !k.navn && !['opret-konto', 'log-ind', 'profil', 'om'].includes(a)) { location.replace('#/opret-konto'); return; }
  if (!k && !['log-ind', 'opret-konto', 'invitation', 'ven', 'del', 'samtykke', 'om', 'se'].includes(a) && !(a === 'profil' && b === 'konti')) { location.replace('#/log-ind'); return; } // databasen er låst: uden login er der intet at vise (profiler fase 7)
  // Et barn, der venter på en forælder, er på pause eller lige er fyldt 15 (fase 11), ser kun sin statusside (#/konto), Om og kontiene
  const spaer = Profil.spaerret();
  if (spaer && !['konto', 'om', 'log-ind', 'opret-konto'].includes(a) && !(a === 'profil' && b === 'konti')) { location.replace('#/konto'); return; }
  if (!spaer && a === 'konto') { location.replace('#/'); return; }
  app.dataset.retning = FANER.has(location.hash) && FANER.has(forrige) ? 'samme' : sporRetning || (dele.length > dybde ? 'frem' : dele.length < dybde ? 'tilbage' : 'samme');
  dybde = dele.length;
  if (a === 'forslag' && b === 'madplan') opskriftFra = location.hash; else if (a !== 'opskrifter' || !b) opskriftFra = null;
  if (a !== 'opskrifter') FIL = null; // søgning og filtre huskes kun, mens man er i opskrifterne
  // To ruder (brede skærme, indstilling): kun når en opskrift er valgt. Listen til venstre bliver stående, og kun opskriften til højre skiftes
  const iRuder = ruderAktiv() && a === 'opskrifter' && !!b && b !== 'ny' && !c, bliv = iRuder && !!app.querySelector('.ruder');
  document.body.classList.toggle('ruder-vist', iRuder);
  if (!iRuder) rudeFuld = false; document.body.classList.toggle('rude-fuld', iRuder && rudeFuld); // fuld skærm er midlertidig: slukker, når man lukker opskriften
  // Selve sidebygningen. Med View Transitions (medVT) står den gamle side, til den nye er klar
  const vis = async (medVT) => {
  foerste = false; indKlar = !bliv && !medVT;
  window.scrollTo(0, 0);
  document.body.classList.toggle('uden-bjaelke', UDEN_BJAELKE.has(a) || (a === 'se' && !k)); // en publiceret opskrift uden login: ingen bjælke // Sider E: log ind, opret konto, statussiden og links har hverken bjælke eller Grydelil
  document.body.dataset.side = c === 'lav' ? 'lav' : a === 'profil' && b === 'indstillinger' ? 'mere' : (a || 'forside'); // Indstillinger beholder sit gamle sidenavn, så Designers ids og Hjælperens mål passer
  // Navigationen viser, hvor man er
  const sted = a === 'forslag' && b === 'madplan' ? 'madplan' : ({ opskrifter: 'opskrifter', opdater: 'opskrifter', import: 'opskrifter', tips: 'tips', tipsimport: 'tips', mere: 'profil', vaerksted: 'profil', profil: 'profil', invitation: 'profil', ven: 'profil', samtykke: 'profil', konto: 'profil', del: 'opskrifter', 'log-ind': 'profil', 'opret-konto': 'profil', om: 'profil' })[a] || 'forside';
  document.querySelectorAll('#nav a').forEach(l => { if (l.dataset.nav === sted) l.setAttribute('aria-current', 'page'); else l.removeAttribute('aria-current'); });
  Glid.nav();
  try {
    if (a === 'konto') return Boern.spaerret();
    if (a === 'forslag' && b === 'madplan') return await Madplan.side(c);
    if (a === 'forslag' && b === 'nye') return await Hjemme.gennemgang();
    if (a === 'import') return LinkImport.side();
    if (a === 'opdater' && b) return await ClaudeEkstra.opdaterSide(b);
    if (a === 'tipsimport') return await ClaudeEkstra.tipsSide();
    if (a === 'mere') return mereSide();
    if (a === 'log-ind') return Konti.logInd(b);
    if (a === 'opret-konto') return Konti.opret(b);
    if (a === 'profil') {
      if (!b) return await Profil.side();
      if (b === 'indstillinger') return c === 'glas' ? glasSide() : mereSide();
      if (b === 'konti') return Konti.enhed();
      if (b === 'husstande') return await (c && d === 'forlad' ? Profil.forlad(c) : c ? Profil.husstand(c) : Profil.husstande());
      if (b === 'privatliv') return await Privatliv.side(c);
      if (b === 'beskeder') return await Privatliv.beskeder();
      if (b === 'venner') return await Deling.venner();
      if (b === 'person' && c) return await Deling.personSide(c);
      if (b === 'boern') return await (c ? Boern.barn(c) : Boern.liste());
      location.replace('#/profil'); return;
    }
    if (a === 'om') return await Om.side(b);
    if (a === 'invitation' && b) return await Profil.invitation(b);
    if ((a === 'ven' || a === 'del') && b) return await Deling.landing(a, b);
    if (a === 'samtykke' && b) return await Boern.samtykke(b);
    if (a === 'se' && b) return await Deling.offentligSide(b);
    if (a === 'vaerksted') return await Vaerksted.side(b, c);
    if (!TYPER[a]) { document.body.dataset.side = 'forside'; return await forside(); }
    if (b === 'ny') return await formular(a);
    if (c === 'rediger') return await formular(a, b);
    if (a === 'opskrifter' && b && c === 'lav') return await lavSide(b);
    if (iRuder) return await ruderSide(b);
    if (a === 'opskrifter' && b) return await opskriftSide(b);
    return await liste(a);
  } catch (e) { fejl(e); }
  };
  if (!bliv && !foerste && app.firstChild) {
    if (kanVT()) return skiftMedVT(id, forrige, vis);
    app.classList.remove('sideind'); app.classList.add('sideud');
    await new Promise(r => setTimeout(r, app.dataset.retning === 'samme' ? UD_MS.samme : UD_MS.andet));
    if (id !== visning) return;
  }
  return vis(false);
}
window.addEventListener('hashchange', route);

// ---------- Forside ----------
// Udkast 2 (2.56.0): ugens madplan øverst og fire fliser med samme farve som bjælkens punkter. Favoritterne står i Opskrifter (stjernen).
const flise = (href, bf, ikon, titel, under, tpid, ekstra = '') => `<a class="kort flise" style="--bf:var(${bf})" data-tpid="${tpid}" href="${href}"${ekstra}>${ik(ikon)}<strong>${titel}</strong><small id="${tpid}-u" data-tpdata>${under}</small></a>`;
async function forside() {
  const id = visning;
  app.innerHTML = `<h1 class="forsidetitel">Hvad skal vi lave?</h1>
    <a class="kort fs-uge" id="fs-uge" data-tpid="fs-uge" href="#/forslag/madplan"><span class="fs-uge-hoved"><span>Madplan · denne uge</span><span class="fs-se">Se alle</span></span><span class="lille henter-sen">Henter…</span></a>
    <div class="fliser" data-tpid="fs-fliser">
      ${flise('#/opskrifter', '--ik-gryde', 'gryde', 'Opskrifter', '&nbsp;', 'fs-opskrifter')}
      ${flise('#/forslag/madplan', '--ik-mynte', 'kalender', 'Madplan', '&nbsp;', 'fs-madplan')}
      ${flise('#/tips', '--ik-smoer', 'paere', 'Tips', 'Fra husstanden', 'fs-tips')}
      ${flise('#/forslag/madplan', '--ik-rosa', 'kurv', 'Indkøb', '&nbsp;', 'fs-indkoeb', ' data-mp="koeb"')}
    </div>
    <div id="fs-beskeder"></div>`;
  Hjaelper.side([
    { tekst: 'Her er ugens madplan. Tryk for at se hele planen.', maal: 'fs-uge', bev: 'skridt' },
    { tekst: 'Tryk på Opskrifter, når du vil finde en ret.', maal: 'fs-opskrifter', bev: 'salto' },
    { tekst: 'Her er Tips. Det er små råd til køkkenet.', maal: 'fs-tips', bev: 'skridt' },
    { tekst: 'Indkøb viser, hvad du mangler at købe til madplanen.', maal: 'fs-indkoeb', bev: 'hop' }]);
  tilfoejTilHjem();
  if (Konto.aktivId()) beskedKort(id);
  await Profil.klar;
  const hus = Profil.viste()[0] || null, saet = (tpid, t) => { const e = $(`#${tpid}-u`); if (e) e.textContent = t; };
  api('opskrifter?select=id').then(r => { if (id === visning) saet('fs-opskrifter', r.length ? `${r.length} ${r.length === 1 ? 'ret' : 'retter'}` : 'Ingen endnu'); }).catch(e => console.error(e)); // hurtigt, mens madplanen regnes ud
  let st = null, fejl = false;
  try { st = hus ? await Madplan.status(hus) : null; } catch (e) { console.error(e); fejl = true; }
  if (id !== visning) return;
  saet('fs-madplan', !hus ? 'Kræver en husstand' : !st ? '' : st.planlagt ? `${st.planlagt} ${st.planlagt === 1 ? 'dag' : 'dage'} planlagt` : 'Ingen dage planlagt');
  saet('fs-indkoeb', !st ? '' : st.mangler ? `${st.mangler} ${st.mangler === 1 ? 'vare mangler' : 'varer mangler'}` : 'Intet at købe');
  const uge = $('#fs-uge'); if (!uge) return;
  const titel = hus && Profil.flere() ? `Madplan · <span data-tpdata>${esc(Profil.husNavn(hus))}</span>` : 'Madplan · denne uge';
  let krop;
  if (!hus) { uge.href = '#/profil/husstande'; krop = '<span class="fs-i-dag">Madplanen hører til en husstand. Tryk for at oprette eller finde din.</span>'; }
  else if (!st) krop = `<span class="fs-i-dag">${fejl ? 'Madplanen kunne ikke hentes. Tryk for at prøve igen.' : ''}</span>`;
  else {
    const fra = st.iDag > 0 ? Math.min(st.iDag - 1, Math.max(0, st.dage.length - 5)) : 0, vis = st.dage.slice(fra, fra + 5);
    const dag = (d, i) => `<span class="fs-dag${i === st.iDag ? ' i-dag' : ''}"${i === st.iDag ? ' aria-current="date"' : ''}>${i === st.iDag ? '<span class="boble" aria-hidden="true"></span>' : ''}<small>${d.dato ? d.dato.toLocaleDateString('da-DK', { weekday: 'short' }).slice(0, 3) : 'dag'}</small><b>${d.dato ? d.dato.getDate() : i + 1}</b></span>`;
    const idag = st.iDag >= 0 ? st.dage[st.iDag] : null, f = st.dage[0];
    const tekst = !st.planlagt ? 'Ingen retter endnu. Tryk for at lave en madplan.'
      : idag ? (idag.retter.length ? `I dag: ${esc(idag.retter.join(' og '))}` : 'I dag: ingen ret')
      : f.dato && f.dato > new Date() ? `Planen starter ${esc(f.dato.toLocaleDateString('da-DK', { weekday: 'long', day: 'numeric', month: 'long' }))}.`
      : f.dato ? 'Madplanen er slut. Tryk for at lave en ny.' : f.retter.length ? `Dag 1: ${esc(f.retter.join(' og '))}` : 'Tryk for at se madplanen.';
    krop = (st.planlagt ? `<span class="fs-dage">${vis.map((d, j) => dag(d, fra + j)).join('')}</span>` : '') + `<span class="fs-i-dag" data-tpdata>${tekst}</span>`;
  }
  uge.innerHTML = `<span class="fs-uge-hoved"><span>${titel}</span><span class="fs-se">Se alle</span></span>${krop}`;
}
// Flisen «Mine opskrifter» (Profil) åbner Opskrifter med filteret «Mine»
document.addEventListener('click', e => { const v = e.target.closest && e.target.closest('a[data-vis]'); if (v) FIL = { vis: v.dataset.vis }; }, true);
// Kortet «Beskeder» (udkast 2): på Profil altid, på forsiden kun når noget venter på ens svar
const beskedLink = (under, tpid) => `<a class="kort pr-besked" data-tpid="${tpid}" href="#/profil/beskeder">${ik('brev')}<span class="pr-besked-t"><strong>Beskeder</strong><small data-tpdata>${esc(under)}</small></span><span class="pil" aria-hidden="true">${ik('frem')}</span></a>`;
// Kortet «Beskeder» på forsiden (sidekort S6): kun når noget venter på ens svar (invitationer, venneanmodninger og tilbud om opskrifter). Intet tal på fanen.
async function beskedKort(id) {
  const [t, v, hi] = await Promise.all([Privatliv.tilbud().catch(() => []), Deling.hentVenner().catch(() => null), Privatliv.invitationer().catch(() => [])]);
  const n = t.length + (v ? v.til_mig.length : 0) + hi.length, el = $('#fs-beskeder');
  if (id !== visning || !el || !n) return;
  el.innerHTML = beskedLink(n === 1 ? 'Noget venter på dit svar' : `${n} ting venter på dit svar`, 'forside-beskeder');
}
// iPhone/iPad i en browser (ikke som app på hjemmeskærmen): Hjælperen viser, hvordan man lægger Kogebog på hjemmeskærmen. Én gang pr. gang siden åbnes.
let hjemVist = false;
function tilfoejTilHjem() {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const app = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  if (!ios || app || hjemVist) return;
  hjemVist = true;
  Hjaelper.sig('Læg Kogebog på hjemmeskærmen, så åbner den som en rigtig app:\n1. Tryk på Del-knappen i Safari (firkanten med en pil op).\n2. Rul ned, og tryk på «Føj til hjemmeskærm».\n3. Tryk på «Tilføj» øverst til højre.', { stor: true });
}
// Med login og en husstand åbner stjernen på kortet et ark med «Min favorit» og «Husstandens favorit» (planens alternativ til valg 37: to knapper med tekst er for brede på kortet ved 390 px)
const favArk = () => !!Konto.aktivId() && Profil.viste().length > 0;
// Husstandens navn øverst på sider med husstandens indhold, når man er i flere husstande (valg 12). Linker til Husstande, hvor man skifter.
const husLinje = tpid => Konto.aktivId() && Profil.flere() ? `<p class="lille mp-husnavn" data-tpid="${tpid}"><a href="#/profil/husstande">${Profil.alle() ? 'Alle husstande' : `Husstand: <span data-tpdata>${esc(Profil.husNavn(Profil.husstandId()))}</span>`}</a></p>` : '';
// Knapperne «Min favorit» og «Husstandens favorit». rader: favoritterne for opskriften. hus: opskriftens husstand.
// Husstandens knap vises kun for den husstand, opskriften er delt med, og kun når den er vist (punkt 72: andre husstande kan ikke se opskriften).
function favKnapper(rid, rader, hus) {
  const hs = Profil.viste().filter(h => h === hus);
  const knap = (hus, tekst, paa, tpid) => `<button type="button" class="knap favvalg${paa ? ' valgt' : ''}" data-tpid="${tpid}" data-h="favorit" data-r="${rid}"${hus ? ` data-hus="${hus}"` : ''} aria-pressed="${paa}">${ik(paa ? 'stjerne' : 'stjerne0')} ${tekst}</button>`;
  return `<div class="rakke favrakke" id="favrakke-${rid}" data-hus="${hus || ''}">${knap('', 'Min favorit', rader.some(Profil.erMin), 'favorit')}${hs.map(h =>
    knap(h, 'Husstandens favorit', rader.some(f => f.husstand_id === h), 'favorit-hus')).join('')}</div>`;
}
// ---------- Lister ----------
let L = {}; // data til den liste, der vises
let FIL = null; // opskriftslistens søgning og filtre, så de overlever skiftet mellem listen alene og to ruder
// Filtrene over søgefeltet (profiler fase 10, valg 13): Alle, Mine (jeg ejer den), Husstanden (de viste husstande) og Delt med mig (uden for husstanden).
// Standarden vælges under Indstillinger. «Mine egne» (ikke importeret) er afløst.
const VIS = ['alle', 'mine', 'hus', 'delt'];
const visStandard = () => { const v = lager.hent('filterStandard', 'alle'); return VIS.includes(v) ? v : 'alle'; };
const husOrd = () => !Profil.flere() ? 'Husstanden' : Profil.alle() ? 'Husstandene' : Profil.husNavn(Profil.husstandId()) || 'Husstanden';
const visNavn = k => ({ alle: 'Alle', mine: 'Mine', hus: husOrd(), delt: 'Delt med mig' })[k];
const VIS_TOM = { mine: 'Du ejer ingen opskrifter endnu. Tryk på «Ny opskrift».', hus: 'Der er ingen opskrifter i husstanden endnu.', delt: 'Ingen har delt en opskrift med dig endnu. Når en ven gør det, eller når du gemmer en publiceret opskrift, står den her.' };
const visOk = r => L.vis === 'mine' ? r.ejer === Konto.aktivId() : L.vis === 'hus' ? Profil.viste().includes(r.husstand_id) : L.vis === 'delt' ? !!r.delt : true;
const SOEG = { begge: ['Alt', 'Ret, vare eller person'], navn: ['Navn', 'Søg i navne'], ing: ['Ingredienser', 'Søg i ingredienser'], person: ['Personer', 'Søg efter en person'] }; // «begge» hedder Alt (Sider B) og finder også personer
// Visningerne af opskrifterne (Sider B): valget huskes og følger kontoen
const OP_VIS = [['liste', 'Liste'], ['gitter', 'Gitter'], ['hylder', 'Hylder']];
const opVis = () => { const v = lager.hent('opskriftVisning', 'liste'); return OP_VIS.some(x => x[0] === v) ? v : 'liste'; };
// To ruder: en indstilling under Indstillinger, gemt på enheden. Standard: slået til med mus (Mac), fra med touch. Virker kun på brede skærme.
const BRED = matchMedia('(min-width: 1024px)');
const toRuder = () => { const v = lager.hent('toRuder', null); return v === null ? matchMedia('(hover: hover) and (pointer: fine)').matches : !!v; };
const ruderAktiv = () => toRuder() && BRED.matches;
let rudeFuld = false; // to ruder: opskriften fylder hele bredden, og listen er skjult (knappen ved siden af Luk)
const iOpskrifter = () => /^#\/opskrifter(\/(?!ny$)[^/]+)?$/.test(location.hash);
BRED.addEventListener('change', () => { if (toRuder() && iOpskrifter()) route(); });
const HENTER = '<p class="tomt henter-sen">Henter…</p>';
// Ruller kun listen (ikke siden), så den valgte opskrift kan ses
function visValgt() {
  const p = $('#rude-liste'), v = p && p.querySelector('.op-raekke[aria-current]');
  if (!v) return;
  const a = v.getBoundingClientRect(), b = p.getBoundingClientRect(), R = RAEKKE(), oppe = 2 * R, nede = 3 * R; // luft over og under den valgte: to og tre rækker
  if (a.top < b.top + oppe) p.scrollTop -= Math.ceil((b.top + oppe - a.top) / R) * R; else if (a.bottom > b.bottom - nede) p.scrollTop += Math.ceil((a.bottom - b.bottom + nede) / R) * R;
}
async function ruderSide(rid) {
  const id = visning;
  if (!app.querySelector('.ruder')) {
    app.innerHTML = '<div class="ruder"><div id="rude-liste" class="rude-liste"></div><div id="rude-indhold" class="rude-indhold"></div></div>';
    await liste('opskrifter', $('#rude-liste'));
    if (id !== visning) return;
  }
  L.valgt = rid; tegnListe();
  const h = $('#rude-indhold');
  h.classList.remove('trinind'); void h.offsetWidth; h.classList.add('trinind');
  await opskriftSide(rid, h); visValgt();
}
async function liste(type, maal = app) {
  const id = visning, T = TYPER[type];
  if (maal === app) henter(); else maal.innerHTML = HENTER;
  await Profil.klar;
  const [alleRader, ekstra, bil, , delt, gemte] = await Promise.all([
    api(`${type}?select=*&order=${type === 'opskrifter' ? 'titel' : 'oprettet.desc'}`),
    type === 'tips' ? api('opskrifter?select=id,titel,fremgangsmaade,ejer,husstand_id&order=titel') : type === 'opskrifter' ? Profil.favoritter() : [],
    type === 'opskrifter' ? Billeder.hentForsider() : {}, type === 'opskrifter' && Katalog.sikr(), // søgningen bruger kataloget
    type === 'opskrifter' && Konto.aktivId() ? Deling.delte() : [],
    type === 'opskrifter' && Konto.aktivId() ? Deling.gemte() : []
  ]);
  if (id !== visning) return;
  // Med login: opskrifterne i de viste husstande, ens egne og dem, der er delt med en (delt). Tips: ens egne og husstandens (appens tips står kun i opskrifterne, valg 36). Rasmus ser også appens tips, så han kan rette dem.
  let rader;
  if (type === 'opskrifter') {
    const d = new Map(delt.map(x => [x.id, x]));
    rader = alleRader.filter(r => Profil.opskriftVises(r) || d.has(r.id)).map(r => Profil.opskriftVises(r) ? r : { ...r, delt: true });
    const har = new Set(rader.map(r => r.id)), begr = delt.filter(x => !har.has(x.id)).map(x => ({ ...x, kilde: 'importeret', delt: true, begraenset: true }));
    begr.forEach(x => har.add(x.id));
    const gem = gemte.filter(g => !g.forsvandt && !har.has(g.opskrift)).map(g => ({ id: g.opskrift, titel: g.titel, delt: true, gemt: true })); // gemte publicerede (fase 13): åbnes som den offentlige side
    begr.push(...gem);
    if (begr.length) { rader.push(...begr); rader.sort((a, b) => (a.titel || '').localeCompare(b.titel || '', 'da')); }
    await Profil.indlaesNavne(delt.map(x => x.ejer)); // «Delt af …» på kortet
    if (id !== visning) return;
  } else rader = alleRader.filter(t => t.ejer ? Profil.tipVises(t) : Profil.erUdvikler());
  const fil = type === 'opskrifter' && FIL ? FIL : {}, rude = maal !== app;
  L = { type, rader, tipVis: 'alle', q: fil.q || '', kat: fil.kat || '', koekken: fil.koekken || '', kunFav: !!fil.kunFav, vis: fil.vis ?? visStandard(), valgt: '', soeg: SOEG[lager.hent('soegtype', 'begge')] ? lager.hent('soegtype', 'begge') : 'begge', visning: opVis(), navne: {}, fav: new Set(), min: new Set(), bil };
  if (type === 'tips') L.iOpskrifter = tipsOpskrifter(rader, ekstra.filter(Profil.opskriftVises));
  if (type === 'opskrifter') { L.fav = new Set(ekstra.map(f => f.opskrift_id)); L.min = new Set((favArk() ? ekstra : ekstra.filter(Profil.erMin)).map(f => f.opskrift_id)); } // fav: filtret «Favoritter» (mine og husstandens). min: stjernen på kortet (med husstand: alle slags)
  const unik = n => [...new Set(rader.map(r => r[n]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'da')), kat = unik('kategori'), koek = unik('koekken');
  if (L.kat && !kat.includes(L.kat)) L.kat = '';
  if (L.koekken && !koek.includes(L.koekken)) L.koekken = '';
  const valg = (id, h, navn, alle, liste, nu) => `<select id="${id}" data-hs="${h}" aria-label="${navn}"><option value="">${alle}</option>${liste.map(k => `<option${k === nu ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>`;
  const soegKnap = `<button type="button" class="knap mini soeg-omfang" data-tpid="soeg-omfang" data-h="soegSkift" aria-label="Søg i: ${SOEG[L.soeg][0]}. Tryk for at skifte.">${SOEG[L.soeg][0]}</button>`;
  // «Favoritter» er en rund stjerne, lige så høj som rækkerne. En kapsel er en ramme, der står stille, med en rulle-del indeni: kun chipsene ruller og tones ud (Raekke).
  const favChip = `<button type="button" class="favstjerne${L.kunFav ? ' valgt' : ''}" data-tpid="kun-favoritter" data-h="kunFav" aria-pressed="${L.kunFav}" aria-label="Kun favoritter">${ik(L.kunFav ? 'stjerne' : 'stjerne0')}</button>`;
  const kapsel = indhold => `<div class="kapsel"><div class="kapsel-rul" data-glid=".chip.valgt">${indhold}</div></div>`;
  // Søg og filtrer (opdatering 6, profiler fase 10): Alle, Mine, Husstanden og Delt med mig i én kapsel. «Favoritter» står foran kategorierne (i ruden for sig, under valgfelterne).
  const egneChip = `<div class="filter filter-egne" data-tpid="bjaelke-egne" role="group" aria-label="Vis opskrifter">${kapsel(VIS.map(k =>
    `<button type="button" class="chip${L.vis === k ? ' valgt' : ''}" data-tpid="vis-${k}" data-h="visFilter" data-v="${k}" aria-pressed="${L.vis === k}">${esc(visNavn(k))}</button>`).join(''))}</div>`;
  // Søgefeltet og «Begge / Navn / Ingredienser» hænger sammen i ét felt: valgene sidder lige under søgefeltet
  // Søgefeltet er én glasrække (felt M): skrivefeltet og en knap, der skifter mellem Begge, Navn og Ingredienser
  // Sider B (2.57.0): søgefeltet står over filtrene (udkast 2)
  const soeg = `<div class="soegblok" data-tpid="bjaelke-soeg">${ik('soeg')}<input id="soeg" data-tpid="soeg" type="search" placeholder="${SOEG[L.soeg][1]}" aria-label="Søg i opskrifter" autocomplete="off" value="${esc(fil.qr || '')}">${soegKnap}</div>${egneChip}`;
  // Én knap «Ny opskrift»: et ark med «Skriv selv», «Fra et link» og «Fra billede eller fil» (Sider B)
  const nyKnap = `<button type="button" class="knap hoved" data-tpid="ny-opskrift" data-h="nyArk" aria-haspopup="dialog">${ik('plus')} ${T.ny}</button>`;
  // I ruden til venstre er der kun smal plads: ingen «Tilbage» (navigationen findes), én «Importér»-menu og valgfelter i stedet for rækker af chips, der ruller væk
  const hoved = rude && type === 'opskrifter' ? `<h1>${T.navn}</h1>${husLinje(type === 'opskrifter' ? 'opskrifter-husnavn' : 'tips-husnavn')}
    <div class="rakke rude-knapper">
      ${nyKnap}
    </div>
    ${rader.length ? `${soeg}
      <div class="rude-valg" data-r="kat">${kat.length ? valg('valg-kat', 'katValg', 'Kategori', 'Alle kategorier', kat, L.kat) : ''}${koek.length ? valg('valg-koek', 'koekkenValg', 'Køkken', 'Alle køkkener', koek, L.koekken) : ''}</div>
      <div class="filter" data-tpid="bjaelke-favoritter" role="group" aria-label="Favoritter">${favChip}</div>` : ''}` : `${Ikoner.tilbage('#/')}
    ${type === 'opskrifter' ? `<div class="titel-knap" data-tpid="op-titel"><h1>${T.navn}</h1>${nyKnap}</div>${husLinje('opskrifter-husnavn')}` : `<div class="titel-knap" data-tpid="tips-titel"><h1>${T.navn}</h1><a class="knap hoved" data-tpid="tips-ny" href="#/tips/ny">${ik('plus')} ${T.ny}</a></div>${husLinje('tips-husnavn')}
    <div class="filter filter-egne" data-tpid="tips-filter" role="group" aria-label="Vis tips">${kapsel(tipValg().map(([k, n]) =>
      `<button type="button" class="chip${L.tipVis === k ? ' valgt' : ''}" data-tpid="tips-vis-${k}" data-h="tipFilter" data-v="${k}" aria-pressed="${L.tipVis === k}">${n}</button>`).join(''))}</div>`}
    ${type === 'opskrifter' && rader.length ? `${soeg}
      ${kat.length ? `<div class="filter" data-r="kat" data-tpid="bjaelke-kategori" role="group" aria-label="Kategori">${favChip}${kapsel(`<button class="chip${L.kat ? '' : ' valgt'}" data-h="kat" data-v="">Alle</button>${kat.map(k => `<button class="chip ${katKl(k)}${k === L.kat ? ' valgt' : ''}" data-h="kat" data-v="${esc(k)}">${esc(k)}</button>`).join('')}`)}</div>` : ''}
      ${koek.length ? `<div class="filter" data-r="koekken" data-tpid="bjaelke-koekken" role="group" aria-label="Køkken">${kapsel(`<button class="chip${L.koekken ? '' : ' valgt'}" data-tpid="koekken-alle" data-h="koekken" data-v="">Alle køkkener</button>${koek.map(k => `<button class="chip${k === L.koekken ? ' valgt' : ''}" data-h="koekken" data-v="${esc(k)}">${esc(k)}</button>`).join('')}`)}</div>` : ''}` : ''}`;
  // Antal og visning (Liste, Gitter, Hylder). I ruden er der kun listen.
  const visvalg = type === 'opskrifter' && rader.length ? rude ? '<p class="lille" id="op-antal" data-tpid="op-antal" data-tpdata></p>' : `<p class="lille" id="op-antal" data-tpid="op-antal" data-tpdata></p><div class="op-antal" data-tpid="op-vis">${`<div class="visvalg" data-tpid="op-visvalg" role="group" aria-label="Vis som">${OP_VIS.map(([k, n]) =>
    `<button type="button" class="vis-k${L.visning === k ? ' valgt' : ''}" data-del data-h="opVisning" data-v="${k}" aria-pressed="${L.visning === k}" aria-label="${n}" title="${n}">${ik(k)}</button>`).join('')}</div>`}</div>` : '';
  maal.innerHTML = `${hoved}${visvalg}
    <div id="liste"${type === 'opskrifter' ? ` class="oplist op-${rude ? 'liste' : L.visning}"` : ' class="tavle"'}></div>`;
  Glid.alle(maal);
  tegnListe();
  const s = $('#soeg');
  if (s) s.addEventListener('input', () => { L.q = s.value.trim().toLowerCase(); tegnListe(); });
  Hjaelper.side(type === 'opskrifter' ? [
    { tekst: 'Vil du lave en ny ret? Tryk her. Du kan skrive selv eller hente den fra et link eller en fil.', maal: 'ny-opskrift', bev: 'salto' },
    { tekst: 'Skriv en ret, en ingrediens eller en person. Så finder jeg det.', maal: 'soeg', bev: 'dans', valgfri: true },
    { tekst: 'Vælg, om jeg skal søge i alt, kun navne, ingredienser eller personer.', maal: 'soeg-omfang', bev: 'skridt', valgfri: true },
    { tekst: 'Vil du se retterne som liste, gitter eller hylder? Vælg her.', maal: 'op-visvalg', bev: 'hop', valgfri: true },
    { tekst: 'Tryk på en kategori eller et køkken for at sortere.', maal: 'bjaelke-kategori', bev: 'hop', valgfri: true },
    { tekst: 'Tryk på en ret for at åbne den.', maal: 'opskrift-raekke', bev: 'rul', valgfri: true }] : [
    { tekst: 'Skriv dit eget tip her. Det er et lille råd.', maal: 'tips-ny', bev: 'salto' },
    { tekst: 'Står tipsets navn i en opskrift, bliver ordet blåt. Tryk på det.', maal: 'tip-kort', bev: 'rul', valgfri: true }]);
}
function tegnListe() {
  const { type, rader, q, kat, koekken, soeg } = L, T = TYPER[type];
  if (type === 'opskrifter') FIL = { q, qr: ($('#soeg') || {}).value || '', kat, koekken, kunFav: L.kunFav, vis: L.vis };
  const iNavn = r => (r.titel || '').toLowerCase().includes(q), iIng = r => ingAf(r).some(i => Katalog.soegeord(i).some(t => t.includes(q))); // også aliaser, varianter og fællesnavn
  const filtre = r => (!kat || r.kategori === kat) && (!koekken || r.koekken === koekken) && (!L.kunFav || L.fav.has(r.id)) && (type !== 'opskrifter' || visOk(r));
  if (type === 'tips') return tegnTips(rader.filter(r => !q || iNavn(r)));
  // Personer (Sider B): med «Alt» og «Personer» finder søgningen også dem, der har lavet opskrifterne. Personer står øverst, så «Opskrifter af …».
  const personer = q && (soeg === 'begge' || soeg === 'person') ? opPersoner(q) : [];
  const af = new Set(personer.map(p => p.id));
  const vis = rader.filter(r => filtre(r) && (!q || (soeg === 'person' ? false : soeg === 'navn' ? iNavn(r) : soeg === 'ing' ? iIng(r) : iNavn(r) || iIng(r))) && !af.has(r.ejer));
  const hans = personer.map(p => ({ p, l: rader.filter(r => r.ejer === p.id && filtre(r)) }));
  const nRet = vis.length + hans.reduce((n, x) => n + x.l.length, 0);
  const antal = $('#op-antal');
  if (antal) antal.textContent = (personer.length ? `${personer.length} ${personer.length === 1 ? 'person' : 'personer'} · ` : '') + `${nRet} ${nRet === 1 ? 'ret' : 'retter'}${q ? '' : ' · A–Å'}`;
  const vis_ = $('#liste').classList.contains('op-liste') ? 'liste' : L.visning, tegn = l => opVisning(l, vis_);
  let html = '';
  if (personer.length) html += `<h2 class="op-gruppe">Personer</h2><div class="kort op-kort" data-tpid="op-personer">${personer.map(opPerson).join('')}</div>`
    + hans.filter(x => x.l.length).map(x => `<h2 class="op-gruppe">Opskrifter af <mark data-tpdata>${esc(x.p.navn)}</mark></h2>${tegn(x.l)}`).join('');
  if (vis.length) html += (personer.length ? '<h2 class="op-gruppe">Opskrifter</h2>' : '') + tegn(vis);
  $('#liste').innerHTML = html || `<p class="tomt">${rader.length ? (soeg === 'person' ? (q.length < 2 ? 'Skriv mindst to bogstaver i et navn.' : 'Ingen personer passer. Kan du ikke finde en ven, så send dit venne-link under Profil › Venner.') : L.kunFav && !q && !kat && !koekken ? 'Du har ingen favoritter endnu. Tryk på stjernen i en opskrift.' : L.vis !== 'alle' && !q && !kat && !koekken && !L.kunFav ? VIS_TOM[L.vis] : L.vis !== 'alle' ? `Ingen opskrifter under «${esc(visNavn(L.vis))}» passer. Tryk på «Alle» for at se dem alle.` : 'Ingen opskrifter passer. Prøv et andet ord.') : T.tom}</p>`;
  if (soeg === 'person' && q.length >= 2) opSoegFremmede(q);
}
// ---------- Visningerne (Sider B): Liste, Gitter og Hylder ----------
const opBil = (r, kl) => L.bil[r.id] ? `<img class="${kl}" src="${Billeder.url(L.bil[r.id], true)}" alt="" loading="lazy">` : `<span class="${kl} ${r.kategori ? katKl(r.kategori) : 'kat kat-andet'}" aria-hidden="true">${ik(katIkon(r.kategori))}</span>`;
const opStj = r => r.gemt ? '' : `<button type="button" class="rund rund-s op-stj" data-h="kortFav" data-v="${r.id}"${favArk() ? ` aria-haspopup="dialog" aria-label="Favoritter: ${esc(r.titel)}${L.min.has(r.id) ? '. Er en favorit' : ''}"` : ` aria-pressed="${L.min.has(r.id)}" aria-label="Favorit: ${esc(r.titel)}"`}>${ik(L.min.has(r.id) ? 'stjerne' : 'stjerne0')}</button>`;
const opHvem = r => r.gemt ? `${ik('verden')} Gemt` : r.delt ? `Delt af <span data-tpdata>${esc(Profil.navnPaa(r.ejer) || 'en anden')}</span>` : Konto.aktivId() && r.ejer === Konto.aktivId() && !r.husstand_id ? `${ik('laas')} Privat` : '';
const opHus = r => Konto.aktivId() && Profil.alle() && r.husstand_id && Profil.husNavn(r.husstand_id) ? `<span data-tpdata>${esc(Profil.husNavn(r.husstand_id))}</span>` : '';
function opRaekke(r) { // én ret i listen: billede eller kategoriens ikon, navnet, kategori og køkken, hvem og stjernen. Hele rækken åbner opskriften.
  const kk = [r.kategori, r.koekken].filter(Boolean).map(esc).join(' · '), hvem = [opHus(r), opHvem(r)].filter(Boolean).join(' · ');
  return `<div class="op-raekke${r.id === L.valgt ? ' valgt' : ''}" data-tpid="opskrift-raekke"${r.id === L.valgt ? ' aria-current="true"' : ''}>${opBil(r, 'thumb')}
    <a class="op-link ret-t" href="#/opskrifter/${r.id}"><span data-tpdata>${esc(r.titel)}</span>${kk ? `<small class="kt ${r.kategori ? katKl(r.kategori) : ''}" data-tpdata>${kk}</small>` : ''}${hvem ? `<small class="op-merk">${hvem}</small>` : ''}</a>${opStj(r)}</div>`;
}
function opGkort(r) { // et kort i gitteret og på hylderne: billede, stjerne, navn og tid
  const tid = [r.tid_minutter && `${ik('ur')} ${r.tid_minutter} min`, r.delt && esc(Profil.navnPaa(r.ejer) || '')].filter(Boolean).join(' · ');
  return `<div class="kort op-gkort" data-tpid="opskrift-kort"><a class="op-link" href="#/opskrifter/${r.id}">${opBil(r, 'op-gbil')}<span class="op-gt" data-tpdata>${esc(r.titel)}</span></a>
    <div class="op-gbund"><small class="op-gtid">${tid}</small>${opStj(r)}</div></div>`;
}
const HYLDE_NAVN = { hovedret: 'Hovedretter', forret: 'Forretter', salat: 'Salater', dessert: 'Desserter', 'tilbehør': 'Tilbehør', drikke: 'Drikke' };
function opVisning(liste, vis) {
  if (vis === 'gitter') return `<div class="op-gitter">${liste.map(opGkort).join('')}</div>`;
  if (vis === 'hylder') { // én række pr. gruppe: Favoritter først, så kategorierne. Rækkerne får pile af Raekke.
    const g = new Map(), fav = liste.filter(r => L.fav.has(r.id));
    liste.forEach(r => { const k = r.kategori || ''; if (!g.has(k)) g.set(k, []); g.get(k).push(r); });
    const hylde = (navn, l, tpid) => `<h2 class="op-gruppe">${esc(navn)} <small>${l.length}</small></h2><div class="op-hylde" data-tpid="${tpid}" role="list">${l.map(r => opGkort(r).replace('<div class="kort op-gkort"', '<div role="listitem" class="kort op-gkort"')).join('')}</div>`;
    return (fav.length && !L.kunFav ? hylde('Favoritter', fav, 'hylde-favoritter') : '') + [...g].sort((a, b) => !a[0] ? 1 : !b[0] ? -1 : a[0].localeCompare(b[0], 'da'))
      .map(([k, l]) => hylde(k ? HYLDE_NAVN[k.toLowerCase()] || k : 'Uden kategori', l, 'hylde-kategori')).join('');
  }
  return `<div class="kort op-kort" data-tpid="op-liste">${liste.map(opRaekke).join('')}</div>`;
}
// Personer, der passer på søgningen: dem, der har lavet opskrifter, man kan se (ikke en selv), og fra «Personer» også dem, der kan findes ved søgning.
function opPersoner(q) {
  const mig = Konto.aktivId(), m = new Map();
  for (const r of L.rader) if (r.ejer && r.ejer !== mig && !m.has(r.ejer)) { const navn = Profil.navnPaa(r.ejer) || (Profil.medlem(r.ejer) || {}).navn; if (navn) m.set(r.ejer, { id: r.ejer, navn, ikon: (Profil.medlem(r.ejer) || {}).ikon }); }
  for (const p of L.fremmede || []) if (p.id !== mig && !m.has(p.id)) m.set(p.id, p);
  const ql = q.replace(/^@/, '');
  return [...m.values()].filter(p => p.navn.toLowerCase().includes(ql) || (p.brugernavn || '').toLowerCase().startsWith(ql)).sort((a, b) => a.navn.localeCompare(b.navn, 'da'));
}
function opPerson(p) {
  const n = L.rader.filter(r => r.ejer === p.id).length, hus = Profil.medlem(p.id) ? 'i husstanden' : '';
  return `<a class="op-raekke op-person" data-tpid="op-person" href="#/profil/person/${esc(p.id)}"><span class="avatar mini" aria-hidden="true">${ik(p.ikon || 'person')}</span>
    <span class="ret-t"><span data-tpdata>${esc(p.navn)}</span><small>${[p.brugernavn && '@' + esc(p.brugernavn), hus, n ? `${n} ${n === 1 ? 'opskrift' : 'opskrifter'}` : ''].filter(Boolean).join(' · ')}</small></span>
    <span class="pil" aria-hidden="true">${ik('frem')}</span></a>`;
}
let opSoegT = 0, opSoegtSidst = '';
function opSoegFremmede(q) { // «Personer»: spørger også databasen (kun dem, der kan findes). Svaret huskes, så profilen kan åbnes.
  if (q === opSoegtSidst) return;
  clearTimeout(opSoegT);
  opSoegT = setTimeout(async () => {
    opSoegtSidst = q;
    let r = [];
    try { r = await api('rpc/profil_soeg', { method: 'POST', body: { tekst: q } }); } catch (e) { console.error(e); return; }
    if (L.q !== q || L.soeg !== 'person') return;
    r.forEach(p => Deling.husk(p));
    L.fremmede = r; tegnListe();
  }, 350);
}
// Tips (Sider C, Tips C): en seddeltavle. Hvert tip er en seddel med en nål, hvem der skrev det og hvor mange opskrifter det bruges i.
// Et tip, man selv ejer (og appens tips for Rasmus), kan åbnes: et ark med Tilpas, Foreslå og Slet. Husstandens tips kan kun læses.
const TIP_STATUS = { personlig: 'Kun dig og husstanden kan se det.', foreslaaet: 'Foreslået til appens tips. Venter på Rasmus.', afvist: 'Ikke med i appens tips. Du og husstanden kan stadig se det.' };
const TIP_FARVER = ['--fl-smoer', '--fl-mynte', '--fl-rosa', '--fl-himmel']; // feltfarverne: teksten (--paa-felt) kan altid læses på dem, i begge temaer
const tipValg = () => [['alle', 'Alle'], ['mine', 'Mine'], ['hus', 'Husstanden'], ...(Profil.erUdvikler() ? [['app', 'Appens']] : [])];
const tipEgen = r => { const mig = Konto.aktivId(); return r.ejer === mig || (!r.ejer && Profil.erUdvikler()); };
function tipSeddel(r, i) {
  const til = L.iOpskrifter[r.id] || [], mig = Konto.aktivId(), egen = tipEgen(r);
  const af = r.ejer && r.ejer !== mig ? Profil.medlem(r.ejer) : null, hvem = r.ejer === mig ? { navn: 'dig', ikon: (Profil.medlem(mig) || {}).ikon } : af;
  const titel = r.titel ? esc(r.titel) : 'Uden navn';
  return `<article class="kort seddel" style="--s:var(${TIP_FARVER[i % TIP_FARVER.length]})" data-tpid="tip-kort" id="tip-${r.id}"><span class="naal" aria-hidden="true"></span>
    ${egen ? `<button type="button" class="tip-aaben" data-tpid="tip-aaben" data-h="tipArk" data-v="${esc(r.id)}" aria-haspopup="dialog"><strong class="tipt" data-tpdata>${titel}</strong><span class="tip-sr"> Åbn valgene</span></button>` : `<strong class="tipt" data-tpdata>${titel}</strong>`}
    <p class="tekst" data-tpdata>${esc(r.tekst)}</p>
    <div class="tipfod">${hvem ? `<span class="avatar mini" role="img" aria-label="Skrevet af ${esc(hvem.navn)}">${ik(hvem.ikon || 'person')}</span>` : '<span class="avatar mini" role="img" aria-label="Appens tip">' + ik('paere') + '</span>'}
      ${til.length ? `<details class="brugt-i" data-del><summary>i ${til.length} ${til.length === 1 ? 'opskrift' : 'opskrifter'}</summary><ul>${til.map(o => `<li><a href="#/opskrifter/${o.id}">${esc(o.titel)}</a></li>`).join('')}</ul></details>` : ''}</div></article>`;
}
function tegnTips(vis) {
  const mig = Konto.aktivId(), v = L.tipVis || 'alle';
  const dem = vis.filter(t => v === 'mine' ? t.ejer === mig : v === 'hus' ? t.ejer && t.ejer !== mig : v === 'app' ? !t.ejer : true);
  $('#liste').innerHTML = dem.length ? dem.map(tipSeddel).join('')
    : `<p class="tomt">${!L.rader.length ? 'Du har ingen tips endnu. Tryk på «Nyt tip». Appens tips står i opskrifterne, ved de blå ord.' : v === 'mine' ? 'Du har ingen egne tips endnu.' : v === 'hus' ? 'Ingen i husstanden har skrevet tips endnu.' : 'Ingen tips passer.'}</p>`;
}
// Arket på et tip: status og valgene. Slet bruger den samme bekræftelse som før.
function tipArk(id) {
  const r = L.rader.find(x => x.id === id); if (!r || !tipEgen(r)) return;
  const mig = Konto.aktivId(), f = TipForslag.knap(r);
  ark(`<h2 data-tpdata>${esc(r.titel || 'Tippet')}</h2>
    ${mig && r.ejer === mig && TIP_STATUS[r.status] ? `<p class="lille">${TIP_STATUS[r.status]}</p>` : !r.ejer ? '<p class="lille">Et af appens tips. Alle kan se det i opskrifterne.</p>' : ''}
    <div class="valgk-gruppe">
      <a class="knap tilpas bred" data-tpid="tip-rediger" href="#/tips/${esc(id)}/rediger">${ik('blyant')} Tilpas tippet</a>
      ${f ? f.replace('knap mini', 'knap bred') : ''}
      <button type="button" class="knap slet bred" data-tpid="tip-slet" data-h="slet" data-v="tips:${esc(id)}">${ik('slet')} Slet tippet</button></div>
    <button type="button" class="knap annuller bred" data-h="lukArk">Luk</button>`).querySelector('.ark-bag').addEventListener('click', lukArk);
}

// Hvilke opskrifter et tip indgår i: dem, hvor tippets navn står i et trin (som det blå ord), og den opskrift, tippet er valgt til. {tip-id: [{id, titel}]}
function tipsOpskrifter(tips, opskrifter) {
  const b = begreberAf(tips), ud = {};
  const tilfoej = (tid, o) => { const l = ud[tid] = ud[tid] || []; if (!l.some(x => x.id === o.id)) l.push({ id: o.id, titel: o.titel }); };
  for (const o of opskrifter) {
    for (const t of trinAf(o)) for (const x of [t.t, ...t.del]) for (const m of medBegreber(x, b).matchAll(/data-v="tips:([^"]+)"/g)) tilfoej(m[1], o);
    for (const t of tips) if (t.opskrift_id === o.id) tilfoej(t.id, o);
  }
  for (const l of Object.values(ud)) l.sort((x, y) => x.titel.localeCompare(y.titel, 'da'));
  return ud;
}
// ---------- Opskrift ----------
let S = null; // den opskrift, der vises
const portValg = {};
async function opskriftSide(rid, maal = app) {
  const id = visning, iRude = maal !== app;
  if (iRude) maal.innerHTML = HENTER; else henter();
  const q = `opskrift_id=eq.${enc(rid)}`;
  await Profil.klar;
  const [rr, tips, fav, stj, bil, modt] = await Promise.all([
    api(`opskrifter?id=eq.${enc(rid)}&select=*`), api('tips?select=*&order=oprettet.desc'),
    Profil.favoritter('id,profil_id,husstand_id', q), hentSvar(q), Billeder.hentFor(rid),
    Konto.aktivId() ? api(`opskrift_modtagere?${q}&select=profil_id`).catch(() => []) : [], Katalog.sikr() // navnene kommer fra kataloget
  ]);
  if (id !== visning) return;
  const r = rr[0];
  if (r) await Profil.indlaesNavne([r.ophav, r.ejer]); // navnet i mærket «[navn]s opskrift» og «Delt med dig af …»
  if (!r && Konto.aktivId()) { // en importeret opskrift, delt uden for husstanden: kun navn, ingredienser, noter og kilde (valg 22)
    const d = await Deling.begraenset(rid).catch(e => { console.error(e); return null; });
    if (id !== visning) return;
    if (d) return Deling.begraensetSide({ ...d, kilde: 'importeret' }, maal);
    const o = await Deling.offentligHent(rid); // en publiceret opskrift, man har gemt (fase 13)
    if (id !== visning) return;
    if (o) return Deling.offentligSide(rid, maal, o);
  }
  if (!r) { if (maal !== app) maal.innerHTML = '<p class="tomt">Opskriften findes ikke længere. Vælg en anden i listen.</p>'; else info('Opskriften findes ikke længere.<br><a href="#/opskrifter">Tilbage til Opskrifter</a>'); return; }
  const venter = await ordnVedAabning(r); // regler bruges stille; resten spørges der om i et felt øverst
  // Det, der mangler derhjemme (Sider B): husstandens liste «Det har jeg derhjemme». Kun når husstanden har skrevet noget på den.
  let har = null;
  if (r.husstand_id && Profil.viste().includes(r.husstand_id)) { try { const h = await api(`hjemme?husstand_id=eq.${enc(r.husstand_id)}&select=ingrediens_id`); if (h.length) har = new Set(h.map(x => x.ingrediens_id)); } catch (e) { console.error(e); } if (id !== visning) return; }
  S = { r, tips: tips.filter(Profil.tipVises), fav: fav.some(Profil.erMin), favs: fav, stj, bil, har, port: portValg[rid] || r.portioner || 4 };
  kendteBegreber = begreberAf(S.tips);
  const mig = Konto.aktivId(), deling = Deling.linje(r, modt.length), ude = !!mig && r.ejer !== mig && !Profil.erMedlem(r.husstand_id); // ude: delt med en uden for husstanden
  const c = chips(r);
  // En opskrift A, klassisk (Sider B): billede, navn, chips, deling, favoritter, «Lav retten», ingredienser med portioner og det, der mangler derhjemme, trin, noter og svar
  maal.innerHTML = `${iRude ? rudeLuk() : ''}<div class="topr opsk-top">${iRude ? '' : Ikoner.tilbage(opskriftFra || '#/opskrifter', 'skaerm')}
      ${vaerktoej(Profil.kanRette(r) ? `<a class="knap tilpas" data-tpid="rediger" href="#/opskrifter/${r.id}/rediger" aria-label="Tilpas">${ik('blyant')}<span class="smal-skjul"> Tilpas</span></a>` : '')}</div>
    ${venter.length ? '<div id="ordn" class="opsk-felt skaerm" data-tpid="opsk-ordn"></div>' : ''}
    ${Billeder.toppen(bil, r.titel)}
    <div class="titelrakke opsk-felt" data-tpid="opsk-titel"><h1>${esc(r.titel)}</h1>
      ${mig ? '' : `<button id="favknap" data-tpid="favorit" class="favknap skaerm" data-h="favorit" aria-pressed="${S.fav}" aria-label="Favorit">${ik(S.fav ? 'stjerne' : 'stjerne0')}</button>`}</div>
    ${c.length ? `<p class="chips opsk-felt" data-tpid="opsk-chips">${c.map(x => x.kl ? `<span class="${x.kl}">${x.t}</span>` : `<span>${x}</span>`).join('')}</p>` : ''}
    ${deling ? `<div class="opsk-felt deling-rakke" data-tpid="opsk-deling"><p class="lille">${ik(r.publiceret ? 'verden' : r.husstand_id ? 'hus' : 'laas')} ${deling}</p>${mig && r.ejer === mig ? `<button type="button" class="knap mini skaerm" data-tpid="hvem-kan-se" data-h="hvemKanSe" aria-haspopup="dialog" aria-label="Hvem kan se den? Skift">Skift</button>` : ''}</div>` : ''}
    ${r.fjernet && mig && r.ejer === mig ? `<p class="fejlboks skaerm" data-tpid="opsk-fjernet">Rasmus har fjernet opskriften efter en anmeldelse. Kun du kan se den. Se hvorfor, og klag, under <a href="#/profil/beskeder">Beskeder</a>.</p>` : ''}
    ${mig ? `<div class="opsk-felt skaerm" data-tpid="opsk-favoritter">${favKnapper(r.id, fav, r.husstand_id)}</div>` : ''}
    ${r.beskrivelse ? `<p class="tekst opsk-felt" data-tpid="opsk-beskrivelse">${esc(r.beskrivelse)}</p>` : ''}
    <button class="knap hoved stor skaerm" data-tpid="lav-retten" data-h="lav">▶ Lav retten trin for trin</button>
    <div class="opsk-ruder" data-tpid="opsk-ruder"><section class="opsk-felt" data-tpid="opsk-ingredienser">
    <div class="opsk-ing-hoved"><h2 class="opsk">Ingredienser</h2>
    <div class="portioner skaerm" data-tpid="portioner"><div class="stepper" role="group" aria-label="Antal portioner">
      <button type="button" class="rund felt felt-s" data-h="port" data-v="-1" aria-label="Færre portioner">${ik('fjern')}</button>
      <input id="portinp" class="felt felt-s" type="text" inputmode="numeric" autocomplete="off" value="" aria-label="Antal portioner"><span id="portvis" class="stepper-enhed inde"></span>
      <button type="button" class="rund felt felt-s" data-h="port" data-v="1" aria-label="Flere portioner">${ik('plus')}</button></div></div></div>
    <p class="lille opsk-mangler" id="opsk-mangler" data-tpid="opsk-mangler" hidden></p>
    <ul class="ing" id="ing"></ul></section><section class="opsk-felt" data-tpid="opsk-trin">
    <h2 class="opsk">Sådan gør du</h2>
    <div id="trin"></div></section></div>
    ${r.noter ? `<section class="opsk-felt" data-tpid="opsk-noter"><h2 class="opsk">Noter</h2><p class="tekst" data-tpdata>${esc(r.noter)}</p></section>` : ''}
    ${r.kilde_url ? `<p class="lille opsk-felt" data-tpid="opsk-kildelink">Kilde: <a href="${esc(r.kilde_url)}" target="_blank" rel="noopener noreferrer" data-tpdata>${esc(vaert(r.kilde_url))}</a></p>`
      : kildeAf(r) === 'importeret' && Profil.kanRette(r) ? '<p class="lille skaerm" data-tpid="opsk-ingen-kilde">Kilden er ikke gemt. Tryk på «Tilpas», og sæt linket ind under «Link til kilden».</p>' : ''}
    ${ude ? '' : `<div class="opsk-felt skaerm" data-tpid="opsk-smag"><h2 class="skaerm opsk">Hvordan smagte det?</h2>
    <div id="stjerner" class="skaerm"></div></div>`}
    <div class="rakke skaerm">${ude && r.maa_kopieres ? `<button class="knap" data-tpid="kopier" data-h="kopierTilMine" data-v="${r.id}">${ik('plus')} Kopiér til mine</button>` : ''}
      <button class="knap" data-tpid="print" data-h="print">Print</button>
      ${mig && !Profil.erUdvikler() && Anmeld.valgFor(r, appTipsI(r)).length ? `<button class="knap" data-tpid="anmeld" data-h="anmeld">${ik('flag')} Anmeld</button>` : ''}</div>
    ${Profil.kanSlette(r) ? `<div class="rakke skaerm sletrakke"><button class="knap slet" data-tpid="slet" data-h="slet" data-v="opskrifter:${r.id}">${ik('slet')} Slet opskriften</button></div>` : ''}`;
  tegnIng(); tegnTrin(); tegnStjerner();
  if (venter.length) ordnFelt(r, venter, maal);
  Hjaelper.side([
    { tekst: mig ? 'Tryk her. Så bliver retten din favorit. Husstandens favorit ser alle i husstanden.' : 'Tryk på stjernen. Så bliver retten en favorit.', maal: 'favorit', bev: 'salto' },
    { tekst: 'Skal I være flere? Tryk på plus og minus.', maal: 'portioner', bev: 'skridt' },
    { tekst: 'Tryk på et blåt ord. Så forklarer jeg det.', maal: 'begreb', bev: 'dans', valgfri: true },
    { tekst: 'Klar? Tryk her, så går vi trin for trin.', maal: 'lav-retten', bev: 'rul' }]);;
}
// ---------- Eksisterende opskrifter (Styr på ingredienser, fase 7) ----------
// Ved åbning bruges regler stille på linjer uden vare. Linjer, der venter (uden vare, eller med en vare, hvis navn står for flere: «salt og peber»), spørges der om i et felt øverst.
// «Ikke nu» og «Skjul» ændrer intet, så der spørges igen næste gang. Intet gemmes uden en regel eller et svar.
// En ændring gemmes kun, hvis opskriften ikke er ændret, siden den blev hentet (to enheder).
async function gemLinjer(r, liste) {
  const nu = await api(`opskrifter?id=eq.${enc(r.id)}&select=ingredienser`);
  if (!nu[0] || JSON.stringify(nu[0].ingredienser) !== JSON.stringify(r.ingredienser)) return false;
  const res = await api(`opskrifter?id=eq.${enc(r.id)}`, { method: 'PATCH', body: { ingredienser: liste } });
  r.ingredienser = res[0].ingredienser;
  return true;
}
async function ordnVedAabning(r) {
  if (!Katalog.klar()) return []; // kataloget er ikke hentet (fx uden net): så ligner alle linjer uordnede
  let liste = ingListe(r);
  if (!liste.some(Katalog.skalOrdnes)) return [];
  try {
    await Katalog.hent(); // et frisk katalog, før noget ændres eller spørges om
    const s = Katalog.ordnStille(liste);
    if (s.aendret && await gemLinjer(r, s.liste)) liste = ingListe(r);
  } catch (e) { console.error(e); return []; }
  return liste.filter(Katalog.venter).map(Katalog.tekstAf);
}
function ordnFelt(r, tekster, maal) {
  const felt = $('#ordn', maal);
  if (!felt) return;
  Katalog.afklar(tekster, { ordn: true }).then(async svar => {
    if (!svar) return felt.remove(); // «Skjul»
    const foer = ingListe(r), liste = Katalog.ordn(foer, svar), aendret = JSON.stringify(liste) !== JSON.stringify(foer);
    try {
      if (aendret && !(await gemLinjer(r, liste))) { toast('Opskriften er ændret, mens du svarede. Svarene er ikke gemt.'); return opskriftSide(r.id, maal); }
    } catch (e) { console.error(e); toast('Svarene blev ikke gemt. Tjek internettet, og prøv igen.'); return opskriftSide(r.id, maal); }
    felt.remove(); tegnIng();
    if (aendret) toast('Gemt');
    const h = $('h2.opsk', maal); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  });
}
// Appens tips (uden ejer), hvis ord står i opskriftens trin. Kan anmeldes fra opskriften (fase 9).
const appTipsI = r => S.tips.filter(t => !t.ejer).filter(t => trinAf(r).some(x => [x.t, ...x.del].some(y => medBegreber(y, begreberAf([t])).includes('data-h'))));
// To ruder: den store side til højre har Luk (listen alene) og fuld skærm (skjuler listen midlertidigt) i stedet for Tilbage
const rudeLuk = () => `<div class="rude-luk skaerm"><a class="tilbage luk direkte" data-tpid="rude-luk" href="#/opskrifter" aria-label="Luk" title="Luk">${ik('luk')}</a>${Ikoner.rund(rudeFuld ? 'lilleskaerm' : 'fuldskaerm', rudeFuld ? 'Vis listen igen' : 'Fuld skærm', `data-tpid="rude-fuld" data-h="rudeFuld" aria-pressed="${rudeFuld}"`)}</div>`;
// Knapperne øverst. «Tilføj tip» sidder fast øverst til venstre, mens man ruller. Ekstra knapper kommer til højre.
const vaerktoej = (hoejre = '') => `<div class="topr-h skaerm" data-tpid="opsk-vaerktoej"><button type="button" class="knap hjaelp"${hoejre ? '' : ' data-tpid="tip-alene"'} data-h="nytBegreb" aria-label="Tilføj tip">${ik('paere')}<span class="smal-skjul"> Tilføj tip</span></button>${hoejre}</div>`; // Tilføj tip og Tilpas i rækken med Tilbage (Sider B)
// Overskrift (fx «Sovs») i en liste af ingredienser
const ingOverskrift = navn => `<li class="grp">${esc(navn)}</li>`;
function tegnIng() {
  const grp = ingGrupper(S.r), f = S.port / (S.r.portioner || S.port);
  $('#portinp').value = S.port; $('#portvis').textContent = S.port === 1 ? 'portion' : 'portioner';
  const mangler = i => S.har && i.id && !S.har.has(i.id) && !erBasis(String(i.n || '').toLowerCase()), n = grp.reduce((t, g) => t + g.ing.filter(mangler).length, 0);
  $('#ing').innerHTML = grp.length ? grp.map(g => (g.navn ? ingOverskrift(g.navn) : '') + g.ing.map(i => `<li${mangler(i) ? ' class="mangler"' : ''}><span>${esc(visIng(i, f))}</span>${mangler(i) ? `<span class="mangler-ik" role="img" aria-label="Mangler derhjemme">${ik('kurv')}</span>` : ''}</li>`).join('')).join('')
    : '<li class="lille">Ingen ingredienser endnu. Tryk på «Tilpas» for at skrive dem.</li>';
  const m = $('#opsk-mangler'); if (m) { m.hidden = !n; m.textContent = n ? `${n === 1 ? '1 vare mangler' : n + ' varer mangler'} derhjemme. De er markeret med en kurv.` : ''; }
}
function tegnTrin() {
  const trin = trinAf(S.r), b = kendteBegreber;
  $('#trin').innerHTML = trin.length ? trinGrupper(trin).map(g => `${g.navn ? `<h3 class="trin-over">${esc(g.navn)}</h3>` : ''}<ol class="trin" style="counter-reset: trin ${g.trin[0].i}">${g.trin.map(t => `<li>${medBegreber(t.t, b)}${
    t.del.length ? `<ul class="deltrin">${t.del.map(d => `<li>${medBegreber(d, b)}</li>`).join('')}</ul>` : ''}${Billeder.trinHtml(S.bil || [], t.i)}</li>`).join('')}</ol>`).join('')
    : '<p class="lille">Der er ingen trin endnu. Tryk på «Tilpas» for at skrive dem.</p>';
}
// «Hvordan smagte det?» (valg 37): svarene hører til en husstand og en person. Én gruppe pr. vist husstand med ens egne stjerner og de andres svar med navn og ikon.
async function hentSvar(q) {
  const hs = Profil.viste();
  return hs.length ? api(`stjerner?${q}&husstand_id=in.(${hs.join(',')})&select=id,antal,profil_id,husstand_id`) : [];
}
function smagHtml(stj) {
  const mig = Konto.aktivId();
  const hs = Profil.viste();
  if (!hs.length) return '<p class="lille">Svarene hører til en husstand. Du er ikke med i en husstand endnu.</p>';
  return hs.map(h => {
    const egne = stj.filter(s => s.husstand_id === h), min = (egne.find(s => s.profil_id === mig) || {}).antal || 0, navn = Profil.husNavn(h);
    const andre = egne.filter(s => s.profil_id !== mig);
    return `<div class="smag-hus">${Profil.flere() ? `<h3 class="smag-navn" data-tpdata>${esc(navn)}</h3>` : ''}
      <div class="stjernevalg" role="group" aria-label="Dine stjerner${Profil.flere() ? ' i ' + esc(navn) : ''}">${[1, 2, 3, 4, 5].map(n =>
        `<button class="${n <= min ? 'til' : ''}" data-h="stjerne" data-v="${n}" data-hus="${h}" aria-label="${n} stjerne${n > 1 ? 'r' : ''}" aria-pressed="${n === min}">${ik(n <= min ? 'stjerne' : 'stjerne0')}</button>`).join('')}</div>
      ${andre.length ? `<ul class="ko-liste smag-liste">${andre.map(s => { const m = s.profil_id && Profil.medlem(s.profil_id);
        return `<li class="ko-top"><span class="ko-ikon" aria-hidden="true">${ik(m ? m.ikon : 'person')}</span><span data-tpdata>${m ? esc(m.navn) : 'En tidligere i husstanden'}</span><span class="smag-st" aria-label="${s.antal} af 5 stjerner">${stjernetekst(s.antal)}</span></li>`; }).join('')}</ul>` : ''}
      <p class="lille">${min ? 'Du kan ændre dine stjerner.' : 'Giv stjerner, når du har lavet retten.'}${andre.length ? '' : ' Ingen andre i husstanden har svaret endnu.'}</p></div>`;
  }).join('');
}
function tegnStjerner() { const el = $('#stjerner'); if (el) el.innerHTML = smagHtml(S.stj); }
// ---------- Trin for trin ----------
let K = null, skaermlaas = null;
async function holdSkaerm() { try { if (navigator.wakeLock) skaermlaas = await navigator.wakeLock.request('screen'); } catch (e) { /* ikke vigtigt */ } }
function slipSkaerm() { if (skaermlaas) { skaermlaas.release().catch(() => {}); skaermlaas = null; } }
async function lavSide(rid) {
  const id = visning;
  henter();
  const q = `opskrift_id=eq.${enc(rid)}`;
  await Profil.klar;
  const [rr, alleTips, stj, bil] = await Promise.all([api(`opskrifter?id=eq.${enc(rid)}&select=*`), api('tips?select=*'), hentSvar(q), Billeder.hentFor(rid), Katalog.sikr()]);
  if (id !== visning) return;
  let r = rr[0];
  if (!r && Konto.aktivId()) { const d = await Deling.begraenset(rid).catch(() => null); if (id !== visning) return; if (d) r = { ...d, kilde: 'importeret' }; } // delt importeret opskrift (trinene deles fra 2.47.2)
  const tips = alleTips.filter(Profil.tipVises);
  if (!r) return info('Opskriften findes ikke længere.<br><a href="#/opskrifter">Tilbage til Opskrifter</a>');
  kendteBegreber = begreberAf(tips);
  K = { r, bil, trin: trinAf(r), i: -1, port: portValg[rid] || r.portioner || 4, talt: false, afkr: {} };
  S = { r, tips, stj, port: K.port, fav: false };
  holdSkaerm();
  tegnLav();
  Hjaelper.side([
    { tekst: 'Her kan du se, hvor langt du er.', maal: 'lav-fremgang', bev: 'hop' },
    { tekst: 'Her står, hvad du skal gøre. Ét trin ad gangen.', maal: 'lav-trin', bev: 'skridt' },
    { tekst: 'Står der en tid? Tryk her for at starte et ur.', maal: 'ur', bev: 'dans', valgfri: true },
    { tekst: 'Tryk her, når trinnet er klaret. Så går vi videre.', maal: ['opskrifter/:id/lav|start', 'lav-naeste'], bev: 'salto' }]);;
}
const urKnap = (tekst, navn, stor) => {
  const sek = tidISek(tekst);
  if (!sek) return '';
  const igang = ure.some(u => u.navn === navn);
  return `<div class="lav-ur"><button class="knap${stor ? ' stor' : ''}" data-tpid="ur" data-h="ur" data-v="${sek}" data-navn="${esc(navn)}">${ik('ur')} ${igang ? 'Start uret igen' : 'Start ur'}: ${visVarighed(sek)}</button>
    <b class="urvis" data-urvis="${esc(navn)}"></b></div>`;
};
function tegnLav() {
  const { r, trin, i } = K, n = trin.length;
  let midte, naeste = 'Næste ›';
  if (i === -1) {
    const grp = ingGrupper(r), f = K.port / (r.portioner || K.port);
    midte = `<h1>Find tingene frem</h1><p class="lille">${K.port} ${K.port === 1 ? 'portion' : 'portioner'}</p>
      <ul class="ing tjek">${grp.map(g => (g.navn ? ingOverskrift(g.navn) : '') + g.ing.map(x => `<li><label><input type="checkbox"> <span>${esc(visIng(x, f))}</span></label></li>`).join('')).join('')
        || '<li class="lille">Der står ingen ingredienser.</li>'}</ul>`;
    naeste = n ? 'Start ›' : 'Færdig';
  } else if (i < n) {
    // Lav retten B (Sider B): alle trin på én side. De klarede er grå med et flueben, det aktuelle står stort i et kort med ur og deltrin, og de næste står under.
    const farve = j => j < i ? 'var(--gem)' : j === i ? 'var(--hovedhandling)' : 'var(--rude-kant)', a = j => (j / n * 100).toFixed(3) + '%', b = j => `calc(${((j + 1) / n * 100).toFixed(3)}% - ${j < n - 1 ? 6 : 0}px)`;
    const prikker = `<div class="lav-prikker" aria-hidden="true" style="background: linear-gradient(to right, ${trin.map((_, j) => `${farve(j)} ${a(j)} ${b(j)}, transparent ${b(j)} ${a(j + 1)}`).join(', ')})"></div>`; // én flade med n stykker (ingen børn, der skal på gitteret)
    midte = `${prikker}<p class="lille lav-af">Trin ${i + 1} af ${n}</p><ol class="lav-fokus">${trin.map((t, j) => {
      const navn = `${r.titel}, trin ${j + 1}`, over = t.g && t.g !== (trin[j - 1] || {}).g ? `<li class="lav-over" aria-hidden="true">${esc(t.g)}</li>` : '';
      if (j !== i) return `${over}<li class="lav-t${j < i ? ' gjort' : ''}"><span class="lav-nr" aria-hidden="true">${j < i ? ik('tjek') : j + 1}</span><span>${j < i ? '<span class="sr">Klaret: </span>' : ''}${medBegreber(t.t, kendteBegreber)}</span></li>`;
      return `${over}<li class="lav-t nu kort" aria-current="step" id="lav-nu"><span class="lav-nr" aria-hidden="true">${j + 1}</span><div class="lav-nu-t">${Billeder.trinHtml(K.bil, j)}<p class="lav-trin">${medBegreber(t.t, kendteBegreber)}</p>${urKnap(t.t, navn, true)}
        ${t.del.length ? `<ul class="ing tjek lav-del">${t.del.map((d, k) => `<li><label><input type="checkbox" data-del="${j}:${k}" ${K.afkr[j + ':' + k] ? 'checked' : ''}> <span>${medBegreber(d, kendteBegreber)}</span></label>${urKnap(d, `${navn}.${k + 1}`)}</li>`).join('')}</ul>` : ''}</div></li>`;
    }).join('')}</ol>`;
    naeste = i === n - 1 ? `Færdig ${ik('tjek')}` : `Trin ${i + 1} er klaret ›`;
  } else {
    // Træk fra: i den viste husstand. I «Alle husstande» spørger knapperne, hvilken husstand (én knap pr. husstand)
    const hs = Konto.aktivId() ? Profil.viste() : [null];
    midte = `<h1>Velbekomme!</h1><p class="tekst">Du har lavet ${esc(r.titel)}. Hvordan smagte det?</p><div id="stjerner">${smagHtml(S.stj)}</div>
      <div class="traek" id="traek">${K.traek ? `<p class="tekst">${esc(K.traek)}</p>` : !hs.length ? '' : `<p class="tekst">Skal ingredienserne trækkes fra i «Hvad har du derhjemme?»</p>
        ${hs.map(h => `<button type="button" class="knap felt felt-m hoved" data-tpid="traek-ja" data-h="traekFra"${h ? ` data-v="${h}"` : ''}>${hs.length > 1 ? `Træk fra i <span data-tpdata>${esc(Profil.husNavn(h))}</span>` : 'Ja, træk fra'}</button>`).join('')}
        <button type="button" class="knap felt felt-m" data-tpid="traek-nej" data-h="traekNej">Nej tak</button>`}</div>`;
    naeste = '';
  }
  app.innerHTML = `<div class="lav">
    <div class="lav-top"><a class="rund rund-s luk" data-tpid="luk" href="#/opskrifter/${r.id}" aria-label="Luk" title="Luk">${ik('luk')}</a>
      <span class="lav-titel" data-tpdata>${i === -1 ? 'Før du går i gang' : i < n ? esc(r.titel) : 'Færdig'}</span></div>
    ${i >= 0 && i < n ? '' : `<progress data-tpid="lav-fremgang" max="${n + 1}" value="${i + 1}" aria-label="Hvor langt du er"></progress>`}
    <div class="lav-midte" data-tpid="lav-trin">${midte}</div>
    <div class="lav-bund">
      ${i >= 0 && i < n ? Ikoner.rund('tilbage', i ? 'Forrige trin' : 'Tilbage til ingredienserne', 'data-tpid="lav-forrige" data-h="lavTrin" data-v="-1"', 'lav-forrige') : `<button class="knap stor" data-h="lavTrin" data-v="-1" ${i === -1 ? 'disabled' : ''}>‹ Tilbage</button>`}
      ${naeste ? `<button class="knap stor hoved"${i >= 0 ? ' data-tpid="lav-naeste"' : ''} data-h="lavTrin" data-v="1">${naeste}</button>` : `<a class="knap stor hoved" href="#/opskrifter/${r.id}">Til opskriften</a>`}
    </div></div>`;
  tegnUre();
  const nu = $('#lav-nu'); // det aktuelle trin rulles ind, uden glid ved reduceret bevægelse
  if (nu && i > 0) nu.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); else window.scrollTo(0, 0);
  if (i === n && !K.talt) {
    K.talt = true;
    Hjaelper.glad('Flot klaret! Du har lavet hele retten.');
  }
}

// ---------- Redigering af ingredienser og trin: ét skrivefelt pr. linje ----------
const ORD_OVERSKRIFT = 'overskrift'; // ordet i knappen, der deler ingredienserne op (fx Sovs, Kødboller)
function rkHtml(ed, { art = 'ing', niv = 0, tekst = '' } = {}) {
  const fjern = '<button type="button" class="rk-fjern" data-h="rkFjern" aria-label="Fjern linjen" title="Fjern linjen">' + Ikoner.svg('fjern') + '</button>';
  if (ed === 'ing') {
    const o = art === 'over';
    return `<div class="rk${o ? ' over' : ''}" data-art="${o ? 'over' : 'ing'}">
      <div class="rk-felt"><textarea class="rk-tekst" rows="1" enterkeyhint="next" autocomplete="off" aria-label="${o ? 'Overskrift' : 'Ingrediens'}"
        placeholder="${o ? 'Overskrift, fx Sovs' : 'fx 2 dl mælk'}">${esc(tekst)}</textarea>${fjern}</div>
      <button type="button" class="rk-knap" data-h="rkSkift" aria-label="Skift til ${o ? 'ingrediens' : ORD_OVERSKRIFT}"><b>${o ? ik('gulerod') : 'Aa'}</b><small>${o ? 'ingrediens' : ORD_OVERSKRIFT}</small></button>
      <button type="button" class="rk-knap" data-h="rkNy" aria-label="Tilføj ingrediens"><b>＋</b><small>ingrediens</small></button></div>`;
  }
  if (art === 'over') return `<div class="rk over" data-art="over" data-niv="h">
    <div class="rk-felt"><textarea class="rk-tekst" rows="1" enterkeyhint="next" autocomplete="off" aria-label="Overskrift" placeholder="Overskrift, fx Sovs">${esc(tekst)}</textarea>${fjern}</div>
    <button type="button" class="rk-knap" data-h="rkSkift" aria-label="Skift til trin"><b>＋</b><small>trin</small></button></div>`;
  return `<div class="rk" data-niv="${niv}">
    <div class="rk-felt"><span class="rk-mark" aria-hidden="true"></span><textarea class="rk-tekst" rows="1" enterkeyhint="next" autocomplete="off"
      aria-label="${niv ? 'Deltrin' : 'Trin'}" placeholder="${niv ? 'Deltrin, fx Hak løget' : 'Skriv et trin'}">${esc(tekst)}</textarea>${fjern}</div>
    ${niv ? '' : `<button type="button" class="rk-knap" data-h="rkSkift" aria-label="Tilføj ${ORD_OVERSKRIFT} over trinnet"><b>Aa</b><small>${ORD_OVERSKRIFT}</small></button>`}
    <button type="button" class="rk-knap" data-h="rkNy" data-v="trin" aria-label="Tilføj trin"><b>＋</b><small>trin</small></button>
    <button type="button" class="rk-knap" data-h="rkNy" data-v="del" aria-label="Tilføj deltrin"><b>${ik('deltrin')}</b><small>deltrin</small></button></div>`;
}
function edRader(ed, rad) { // linjerne i et redigeringsfelt (ingredienser eller trin) ud fra en opskrift
  const rader = ed === 'ing' ? ingListe(rad).map(Katalog.medNavn).map(x => 'g' in x ? { art: 'over', tekst: x.g } : { art: 'ing', tekst: visIng(x) })
    : trinAf(rad).flatMap((t, i, alle) => [...(t.g && t.g !== (alle[i - 1] || {}).g ? [{ art: 'over', tekst: t.g }] : []), { niv: 0, tekst: t.t }, ...t.del.map(d => ({ niv: 1, tekst: d }))]);
  return (rader.length ? rader : [{}]).map(r => rkHtml(ed, r)).join('');
}
function edFelt(f, rad) {
  const ed = f.t === 'trin' ? 'trin' : 'ing';
  return `<div class="edfelt"><h3 class="ed-titel">${f.l}</h3>${f.hint ? `<small>${f.hint}</small>` : ''}
    <div class="ed ed-${ed}" data-ed="${ed}" data-tpid="ed-${ed === 'ing' ? 'ingredienser' : 'trin'}" id="ed_${f.n}">${edRader(ed, rad)}</div></div>`;
}
const rkFelt = rk => rk.querySelector('.rk-tekst');
function rkVokser(t) { if (!t.scrollHeight) return; t.style.height = 'auto'; const R = RAEKKE(); t.style.height = Math.max(2 * R, Math.ceil((t.scrollHeight + t.offsetHeight - t.clientHeight) / R - 0.02) * R) + 'px'; } // hele rækker
function rkFokus(rk) { const t = rkFelt(rk); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
function rkIndsaet(ed, efter, data, fokus = true, foer = false) {
  const tmp = document.createElement('template');
  tmp.innerHTML = rkHtml(ed.dataset.ed, data).trim();
  const rk = tmp.content.firstElementChild;
  if (efter) efter[foer ? 'before' : 'after'](rk); else ed.append(rk);
  rkVokser(rkFelt(rk));
  if (fokus) rkFokus(rk);
  return rk;
}
function rkGruppeSlut(rk) { // sidste deltrin under et trin (eller trinnet selv)
  let sidste = rk;
  if (rk.dataset.niv === '0') while (sidste.nextElementSibling && sidste.nextElementSibling.dataset.niv === '1') sidste = sidste.nextElementSibling;
  return sidste;
}
function rkEnter(rk) { // retur: videre til næste felt, eller lav et nyt
  const ed = rk.closest('.ed'), naeste = rk.nextElementSibling, tom = !rkFelt(rk).value.trim();
  if (naeste) return rkFokus(naeste);
  if (ed.dataset.ed === 'ing') { if (!tom) rkIndsaet(ed, null, { art: 'ing' }); return; }
  if (rk.dataset.niv === '1' && tom) { rk.dataset.niv = '0'; rkFelt(rk).placeholder = 'Skriv et trin'; return; } // tomt deltrin + retur = nyt trin
  rkIndsaet(ed, null, { niv: rk.dataset.niv === '1' ? 1 : 0 });
}
function rkInput(t) { // vokser med teksten, og delt tekst med linjeskift (indsat) bliver til flere felter
  rkVokser(t);
  if (!t.value.includes('\n')) return;
  const rk = t.closest('.rk'), ed = rk.closest('.ed'), trin = ed.dataset.ed === 'trin';
  const dele = t.value.split('\n').map(x => x.trim().replace(trin ? TRINRENS : /^[-•*]\s+/, '')).filter(Boolean);
  t.value = dele.shift() || ''; rkVokser(t);
  let efter = rk;
  for (const d of dele) efter = rkIndsaet(ed, efter, { art: trin ? undefined : rk.dataset.art, niv: rk.dataset.niv === 'h' ? 0 : rk.dataset.niv, tekst: d }, false);
  rkFokus(efter);
}
function laesIngEd(ed) {
  const ud = [];
  for (const rk of ed.querySelectorAll('.rk')) {
    const t = rkFelt(rk).value.replace(/\s*\n\s*/g, ' ').trim();
    if (t) ud.push(rk.dataset.art === 'over' ? { g: t } : parseIng(t));
  }
  return ud;
}
function laesTrinEd(ed) {
  const ud = [];
  let ejer = false, g = null; // hører deltrinnet til et trin med tekst? Og under hvilken overskrift står trinnet?
  for (const rk of ed.querySelectorAll('.rk')) {
    const t = rkFelt(rk).value.replace(/\s*\n\s*/g, ' ').trim().replace(TRINRENS, '');
    if (rk.dataset.niv !== '1') ejer = !!t && rk.dataset.niv !== 'h';
    if (rk.dataset.niv === 'h') { g = t || null; continue; }
    if (!t) continue;
    if (rk.dataset.niv === '1' && ejer && ud.length) ud[ud.length - 1].del.push(t); else ud.push({ t, del: [], ...(g && { g }) });
  }
  return ud.length ? trinTilTekst(ud) : null;
}

// ---------- Formular (opret / rediger) ----------
function felt(f, rad, ekstra) {
  const v = rad[f.n];
  const m = `id="f_${f.n}"${f.n === 'titel' ? ' data-tpid="navn"' : ''} name="${f.n}"` + (f.kraevet ? ' required' : '');
  let input;
  if (f.t === 'ingredienser' || f.t === 'trin') return edFelt(f, rad);
  if (f.t === 'kilde') return `<fieldset class="kilde-valg" data-tpid="kilde-valg"><legend>${f.l}</legend>
    <div class="filter-gruppe">${Object.entries(KILDER).map(([k, t]) => `<label class="chip" data-tpid="kilde-${k}"><input type="radio" name="kilde" value="${k}"${kildeAf(rad) === k ? ' checked' : ''}><span>${t.replace(' opskrift', '')}</span></label>`).join('')}</div>
    <small>${f.hint}</small></fieldset>`;
  if (f.t === 'tjek') return `<label class="skift tjekfelt" for="f_${f.n}"><input id="f_${f.n}" name="${f.n}" type="checkbox"${v ? ' checked' : ''}> <span>${f.l}</span></label>
    ${f.hint ? `<small>${f.hint}</small>` : ''}`;
  if (f.t === 'textarea') input = `<textarea ${m} rows="${f.rows || 4}">${esc(v)}</textarea>`;
  else if (f.t === 'number') input = `<div class="stepper trin-felt" role="group" aria-label="${f.l}"><button type="button" class="rund" data-h="trin" data-v="-1" aria-label="Færre">${ik('fjern')}</button><input ${m} type="text" inputmode="numeric" autocomplete="off" data-trin="${f.trin || 1}" value="${esc(v)}"><button type="button" class="rund" data-h="trin" data-v="1" aria-label="Flere">${ik('plus')}</button>${f.enhed ? `<span class="stepper-enhed">${f.enhed}</span>` : ''}</div>`; // Stepper (opdatering 7): − og + går i trin, og feltet kan stadig skrives i
  else if (f.t === 'valg') input = `<select ${m}><option value="">Vælg</option>${f.valg.map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  else if (f.t === 'opskrift') input = `<select ${m}><option value="">Ingen bestemt opskrift</option>${
    ekstra.map(o => `<option value="${o.id}"${o.id === v ? ' selected' : ''}>${esc(o.titel)}</option>`).join('')}</select>`;
  else if (f.t === 'kategori' || f.t === 'koekken') { // forslagene står som knapper under feltet, så man ser dem, før man skriver
    const ko = f.t === 'koekken', kat = [...new Set([...(ko ? OPSKRIFT_KOEKKEN : OPSKRIFT_KAT), ...ekstra.map(o => o[f.n]).filter(Boolean)])], nu = String(v || '').trim().toLowerCase();
    input = `<input ${m} type="text" value="${esc(v)}" autocomplete="off">
      <div class="katvalg" role="group" aria-label="Forslag til ${ko ? 'køkken' : 'kategori'}">${kat.map(k => `<button type="button" class="chip${k.toLowerCase() === nu ? ' valgt' : ''}" data-h="vaelgKat" data-f="${f.n}" data-v="${esc(k)}">${esc(k)}</button>`).join('')}</div>`;
  }
  else if (f.t === 'url') input = `<input ${m} type="url" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="https://…" value="${esc(v)}" autocomplete="off">`;
  else input = `<input ${m} type="text" value="${esc(v)}" autocomplete="off">`;
  return `<label for="f_${f.n}">${f.l}${f.kraevet ? '' : ' <span>(kan springes over)</span>'}</label>
    ${f.hint ? `<small>${f.hint}</small>` : ''}${input}`;
}
function laesFelter(form, felter, visFejl) {
  const data = {};
  for (const f of felter) {
    if (f.t === 'ingredienser') { data[f.n] = laesIngEd($('#ed_' + f.n, form)); continue; }
    if (f.t === 'trin') { data[f.n] = laesTrinEd($('#ed_' + f.n, form)); continue; }
    if (f.t === 'tjek') { data[f.n] = form.elements[f.n].checked; continue; }
    if (f.t === 'kilde') { const k = form.querySelector('input[name=kilde]:checked'); data[f.n] = k ? k.value : 'egen'; continue; }
    const el = form.elements[f.n], v = el.value.trim();
    if (f.kraevet && !v) { visFejl(`Skriv noget i feltet «${f.l}».`); el.focus(); return null; }
    if (f.t === 'number' || f.t === 'valg') {
      const n = v === '' ? null : Number(v);
      if (n !== null && !(Number.isInteger(n) && n >= 0)) { visFejl(`«${f.l}» skal være et helt tal, fx 4.`); el.focus(); return null; }
      data[f.n] = n;
    } else if (f.t === 'url' && v && !/^https?:\/\/\S+$/i.test(v)) { visFejl(`«${f.l}» skal starte med https:// eller http://, fx https://eksempel.dk/opskrift.`); el.setAttribute('aria-invalid', 'true'); el.focus(); return null; }
    else data[f.n] = v === '' ? null : v;
  }
  return data;
}
// Bjælken i tilstanden Tilpas (opdatering 4b): Fortryd, Gentag, Gem, Tilføj tip og Annuller erstatter navigationen, mens formularen er åben.
// null rydder tilstanden (ved hvert sideskift). Fortryd og Gentag tager formularens indhold tilbage: én skridt pr. pause i skrivningen eller pr. tilføjet eller fjernet linje.
function navTilpas(v) {
  const nav = $('#nav');
  nav.querySelectorAll('.nav-tilpas').forEach(x => x.remove());
  document.body.classList.toggle('tilpas-form', !!v);
  if (!v) return null;
  const knap = (ikon, tekst, attr, kl = '', tag = 'button') => `<${tag} class="nav-knap nav-tilpas${kl ? ' ' + kl : ''}" ${tag === 'button' && !/type=/.test(attr) ? 'type="button" ' : ''}${attr}><span>${ik(ikon)}</span><span>${tekst}</span></${tag}>`;
  const mark = document.getElementById('tilpas-fortryd') || null; // Designers knapper står efter
  // Sider B: bjælken er en gem-bjælke med to brede knapper (Annuller eller Tilbage, og Næste eller Gem). Fortryd og Gentag står i siden ved Tilbage.
  const html = knap('annuller', 'Annuller', `id="nav-venstre" data-tpid="nav-annuller" href="${v.tilbage}"`, 'annuller bred', 'a')
    + knap('tjek', 'Gem', 'id="nav-gem" data-tpid="nav-gem" type="submit" form="form"', 'gem bred');
  if (mark) mark.insertAdjacentHTML('beforebegin', html); else nav.insertAdjacentHTML('beforeend', html);
  let form, foer = [], efter = [], sidst = null, timer = 0, iGang = false;
  const u = $('#nav-fortryd'), g = $('#nav-gentag');
  const BIL = '#bil-ed'; // billedsektionen ligger i formularen, men Fortryd rører den ikke
  const elementer = () => [...form.elements].filter(e => !e.closest(BIL));
  const billede = () => { const k = form.cloneNode(true), b = k.querySelector(BIL); if (b) b.innerHTML = ''; return { html: k.innerHTML, v: elementer().map(e => e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value) }; };
  const opdater = () => { u.disabled = !foer.length; g.disabled = !efter.length; };
  const lagre = () => { clearTimeout(timer); timer = 0; if (!iGang && form.isConnected) sidst = billede(); };
  const aendret = () => { if (iGang) return; if (!timer && sidst) { foer.push(sidst); if (foer.length > 50) foer.shift(); efter = []; opdater(); } clearTimeout(timer); timer = setTimeout(lagre, 700); };
  const saet = b => {
    iGang = true; const bil = form.querySelector(BIL); form.innerHTML = b.html;
    const sted = form.querySelector(BIL); if (bil && sted) sted.replaceWith(bil);
    elementer().forEach((e, i) => { if (e.type === 'checkbox' || e.type === 'radio') e.checked = b.v[i]; else if (b.v[i] !== undefined) e.value = b.v[i]; });
    form.querySelectorAll('.rk-tekst').forEach(rkVokser); vagt.takeRecords(); iGang = false; sidst = billede(); opdater();
    if (svar.efter) svar.efter(); // fx Ny opskrift: det trin, man står på, vises igen
  };
  const vagt = new MutationObserver(r => { if (r.some(x => !x.target.closest(BIL))) aendret(); }); // linjer, der tilføjes eller fjernes. Tekstfelter melder change, når man trykker væk: det tæller ikke som en ny ændring.
  u.addEventListener('click', () => { if (timer) lagre(); if (!foer.length) return; efter.push(billede()); saet(foer.pop()); toast('Fortrudt'); });
  g.addEventListener('click', () => { if (!efter.length) return; foer.push(billede()); saet(efter.pop()); toast('Gentaget'); });
  const svar = { efter: null, start(f) { form = f; sidst = billede(); f.addEventListener('input', e => { if (!e.target.closest(BIL)) aendret(); }); f.addEventListener('change', e => { if (e.target.matches('select, [type=checkbox], [type=radio]') && !e.target.closest(BIL)) aendret(); }); vagt.observe(f, { childList: true, subtree: true }); } };
  return svar;
}
let formVisTrin = null; // Ny opskrift: viser et trin (sættes af formular)
async function formular(type, rid) {
  formVisTrin = null;
  const id = visning, T = TYPER[type];
  henter();
  const [r, ekstra] = await Promise.all([
    rid ? api(`${type}?id=eq.${enc(rid)}&select=*`) : [],
    type === 'tips' ? api('opskrifter?select=id,titel&order=titel') : type === 'opskrifter' ? api('opskrifter?select=id,titel,kategori,koekken') : [], type === 'opskrifter' && Katalog.sikr()
  ]);
  if (id !== visning) return;
  if (rid && !r[0]) return info(`Den findes ikke længere.<br><a href="#/${type}">Tilbage</a>`);
  const rad = r[0] || {};
  const bilRader = type === 'opskrifter' && rid ? await Billeder.hentFor(rid) : [];
  if (id !== visning) return;
  const tilbage = rid && type !== 'tips' ? `#/${type}/${rid}` : `#/${type}`;
  await Profil.klar;
  // «Foreslå ikke» (2.55.1): gælder husstanden, retten hører til, ellers den husstand, man arbejder i. Uden husstand vises feltet ikke.
  const forslagHus = type === 'opskrifter' ? (rad.husstand_id && Profil.viste().includes(rad.husstand_id) ? rad.husstand_id : Profil.arbejdsHus()) : null;
  if (forslagHus && rid) {
    try { rad.skjul_forslag = (await api(`skjul_forslag?husstand_id=eq.${enc(forslagHus)}&opskrift_id=eq.${enc(rid)}&select=opskrift_id`)).length > 0; } catch (e) { console.error(e); }
    if (id !== visning) return;
  } else rad.skjul_forslag = false;
  const felter = T.felter.filter(f => f.n !== 'skjul_forslag' || forslagHus).map(f => f.n === 'skjul_forslag' && Profil.flere()
    ? { ...f, hint: `Sæt kryds, hvis retten ikke skal dukke op som forslag i madplanen for ${esc(Profil.husNavn(forslagHus))}.` } : f);
  // «Hvem kan se den?» (punkt 37 og 44): kun for en ny opskrift og for ejeren. Husstanden er den viste. I «Alle husstande» er intet valgt, og man skal vælge.
  // Sider B: en række med valget og «Skift», som åbner et vindue (Kun mig eller en husstand). Venner og links vælges på opskriften.
  const op = type === 'opskrifter', ny = op && !rid;
  const hvem = op && Konto.aktivId() && (!rid || rad.ejer === Konto.aktivId());
  const hvemNu = rid ? (rad.husstand_id || 'privat') : Profil.husstandId() || (Profil.viste().length ? '' : 'privat');
  const hvemHuse = Profil.viste().concat(rid && rad.husstand_id && !Profil.viste().includes(rad.husstand_id) && Profil.husNavn(rad.husstand_id) ? [rad.husstand_id] : []);
  const hvemTekst = v => v === 'privat' ? `${ik('laas')} <span>Kun mig</span>` : v ? `${ik('hus')} <span>Husstanden <span data-tpdata>${esc(Profil.husNavn(v))}</span></span>` : `${ik('hus')} <span>Vælg, hvem der kan se den</span>`;
  const hvemFelt = hvem ? `<div class="ff-hvem" data-tpid="ed-hvem"><h3 class="ed-titel" id="hvem-h">Hvem kan se den?</h3>
      <input type="hidden" name="hvem" value="${esc(hvemNu)}">
      <div class="hvem-r"><span class="hvem-t" id="hvem-tekst">${hvemTekst(hvemNu)}</span><button type="button" class="knap mini" data-tpid="hvem-skift" data-h="hvemFormSkift" aria-haspopup="dialog" aria-describedby="hvem-tekst">Skift</button></div>
      <p class="fejlboks" id="hvem-fejl" role="alert" hidden></p></div>` : '';
  const fMap = n => felter.find(f => f.n === n), fH = n => fMap(n) ? felt(fMap(n), rad, ekstra) : '';
  const fra = ny ? (/^#\/opskrifter\/ny\/(link|fil|egen)$/.exec(location.hash) || [])[1] || '' : '';
  const laest = '<p class="lille laest" hidden></p>';
  const topr = `<div class="topr form-top">${Ikoner.tilbage(tilbage)}<div class="topr-h" data-tpid="form-knapper">${Ikoner.rund('fortryd', 'Fortryd', 'id="nav-fortryd" data-tpid="form-fortryd" disabled')}${Ikoner.rund('gentag', 'Gentag', 'id="nav-gentag" data-tpid="form-gentag" disabled')}${
    op && rid && Profil.kanSlette(rad) ? `<button type="button" class="knap mini slet" data-tpid="form-slet" data-h="slet" data-v="opskrifter:${esc(rid)}">${ik('slet')} Slet</button>` : ''}</div></div>`;
  if (!op) app.innerHTML = `${topr}<h1>${rid ? T.rediger : T.ny}</h1>
    <form id="form" novalidate>${felter.map(f => felt(f, rad, ekstra)).join('')}<div id="formfejl"></div></form>`;
  else if (ny) { // Ny opskrift C (Sider B): fire trin. 1 Hvorfra (uden for formularen, så Fortryd ikke rører det), 2 Om retten, 3 Ingredienser og 4 Trin.
    const valgk = (v, ikon, titel, under) => `<label class="valgk kort" data-tpid="ny-${v}"><input type="radio" name="ny-hvorfra" value="${v}" class="sr"${fra === v ? ' checked' : ''}><span class="okc" aria-hidden="true" data-del>${ik('tjek')}</span>${ik(ikon)}<span class="ret-t"><span>${titel}</span><small>${under}</small></span></label>`;
    app.innerHTML = `${topr}<h1>${T.ny}</h1>
    <ol class="trinbar" aria-label="Trin">${['Hvorfra', 'Om retten', 'Ingredienser', 'Trin'].map((t, i) => `<li data-n="${i + 1}">${i + 1} ${t}</li>`).join('')}</ol>
    <section class="ny-hvorfra" data-trin="1" aria-labelledby="ny-h1"><h2 class="fri" id="ny-h1" tabindex="-1">Hvor kommer den fra?</h2>
      <div class="valgk-gruppe" role="radiogroup" aria-labelledby="ny-h1">
        ${valgk('link', 'link', 'Et link', 'En opskrift fra nettet')}
        <div class="ny-ind" data-for="link"${fra === 'link' ? '' : ' hidden'}><label for="ny-link">Linket til opskriften</label>
          <input id="ny-link" type="url" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="https://…" autocomplete="off">
          <p class="lille">Har du mange links? <a href="#/import" data-tpid="ny-mange">Importér dem alle på én gang</a>.</p></div>
        ${valgk('fil', 'kamera', 'En fil', 'Word, PDF, tekst, mail eller en gemt hjemmeside')}
        <div class="ny-ind" data-for="fil"${fra === 'fil' ? '' : ' hidden'}><button type="button" class="knap" data-tpid="ny-vaelg-fil" data-h="nyFil">Vælg fil</button>
          <p class="lille" id="ny-filnavn" aria-live="polite">Ingen fil valgt endnu.</p>
          <input type="file" id="ny-fil" hidden accept=".txt,.md,.html,.htm,.eml,.json,.csv,.tsv,.rtf,.docx,.pdf,text/plain,text/html,application/pdf,message/rfc822,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></div>
        ${valgk('egen', 'blyant', 'Min egen', 'Du skriver den selv')}
        <div class="ny-ind" data-for="egen"${fra === 'egen' ? '' : ' hidden'}><label for="ny-tekst">Skriv opskriften, som du vil</label>
          <small id="ny-tekst-hint">Navnet øverst, så ingredienserne og trinnene på hver sin linje. Kogebogen sætter det op i trin 2-4.</small>
          <textarea id="ny-tekst" rows="8" data-husk="nyTekst" aria-describedby="ny-tekst-hint"></textarea>
          <button type="button" class="knap" data-tpid="ny-felter" data-h="nyFelter">Udfyld felterne én for én ›</button></div>
      </div>
      <p class="lille" id="ny-note">Kogebogen læser opskriften og udfylder trin 2-4. Du ser dem igennem, før du gemmer.</p>
      <div id="ny-fejl" role="alert"></div></section>
    <form id="form" novalidate>
      <input type="radio" name="kilde" value="${fra === 'egen' || !fra ? 'egen' : 'importeret'}" checked hidden>
      <section class="ny-sek" data-trin="2" aria-labelledby="ny-h2" hidden><h2 class="fri" id="ny-h2" tabindex="-1">Om retten</h2>${laest}
        <section id="bil-ed" class="edfelt bil-ed" data-tpid="ed-billeder" aria-labelledby="bil-h"></section>
        ${['titel', 'beskrivelse', 'kategori', 'koekken', 'svaerhed', 'portioner', 'tid_minutter'].map(fH).join('')}</section>
      <section class="ny-sek" data-trin="3" aria-labelledby="ny-h3" hidden><h2 class="fri" id="ny-h3" tabindex="-1">Ingredienser</h2>${laest}${fH('ingredienser')}</section>
      <section class="ny-sek" data-trin="4" aria-labelledby="ny-h4" hidden><h2 class="fri" id="ny-h4" tabindex="-1">Trin</h2>${laest}${fH('fremgangsmaade')}
        ${['noter', 'kilde_url'].map(fH).join('')}${hvemFelt}${fH('skjul_forslag')}</section>
      <div id="formfejl"></div>
    </form>`;
    $('#ny-tekst').value = lager.hent('nyTekst', '');
  } else { // Tilpas A (Sider B): alt på én side i kort. Slet øverst, Annuller og Gem i bjælken.
    const kort = (tpid, titel, indhold) => `<section class="kort sek" data-tpid="${tpid}" aria-label="${titel}"><h2>${titel}</h2>${indhold}</section>`;
    app.innerHTML = `${topr}<h1>${T.rediger}</h1>
    <form id="form" novalidate>
      <section class="kort sek" data-tpid="sek-billeder" aria-labelledby="bil-h"><div id="bil-ed" class="edfelt bil-ed" data-tpid="ed-billeder"></div></section>
      ${kort('sek-om', 'Om retten', ['titel', 'beskrivelse', 'kategori', 'koekken', 'svaerhed', 'portioner', 'tid_minutter'].map(fH).join(''))}
      ${kort('sek-ing', 'Ingredienser', fH('ingredienser'))}
      ${kort('sek-trin', 'Trin', fH('fremgangsmaade'))}
      ${kort('sek-mere', 'Mere', ['noter', 'kilde_url'].map(fH).join('') + hvemFelt + fH('skjul_forslag') + fH('kilde'))}
      <div id="formfejl"></div>
    </form>`;
  } // Billederne ligger uden for Fortryd (se navTilpas). Gem og Annuller står i bjælken (gem-bjælken).
  const hist = navTilpas({ tilbage });
  const form = $('#form');
  // Ny opskrift: trinnene. vis(n) viser trin n, sætter trinbjælken og knapperne i bjælken
  let trinNu = ny ? (fra ? 1 : 1) : 0, imp = null; // imp: { kat } når scriptet har læst opskriften (link, fil eller tekst)
  const vaelgt = () => (app.querySelector('input[name=ny-hvorfra]:checked') || {}).value || '';
  function visTrin(n, fokus = true) {
    if (!ny) return;
    trinNu = n;
    app.querySelectorAll('[data-trin]').forEach(x => { x.hidden = x.dataset.trin !== String(n); });
    app.querySelectorAll('.trinbar li').forEach(li => { const m = Number(li.dataset.n); li.classList.toggle('paa', m <= n); li.classList.toggle('nu', m === n); if (m === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    const v = $('#nav-venstre'), g = $('#nav-gem');
    if (v) { v.lastElementChild.textContent = n > 1 ? 'Tilbage' : 'Annuller'; v.firstElementChild.innerHTML = ik(n > 1 ? 'tilbage' : 'annuller'); v.classList.toggle('annuller', n === 1); }
    if (g) {
      const h = n === 1 ? (vaelgt() === 'egen' ? ($('#ny-tekst').value.trim() ? 'Læs teksten' : 'Næste') : vaelgt() ? 'Læs og gå videre' : 'Næste') : n < 4 ? 'Næste' : 'Gem';
      g.lastElementChild.textContent = h; g.firstElementChild.innerHTML = ik(n < 4 ? 'frem' : 'tjek'); g.classList.toggle('gem', n === 4); g.classList.toggle('hoved', n < 4);
    }
    if (fokus) { window.scrollTo(0, 0); const hh = $(`#ny-h${n}`); if (hh) hh.focus({ preventScroll: true }); }
  }
  hist.efter = () => visTrin(trinNu, false);
  if (ny) {
    visTrin(1, false);
    const hvorfra = () => { const v = vaelgt(); app.querySelectorAll('.ny-ind').forEach(x => { x.hidden = x.dataset.for !== v; }); visTrin(1, false); };
    formVisTrin = visTrin;
    app.querySelector('.valgk-gruppe').addEventListener('change', e => { if (e.target.name === 'ny-hvorfra') { if (!imp) form.elements.kilde.value = e.target.value === 'egen' ? 'egen' : 'importeret'; hvorfra(); $('#ny-fejl').innerHTML = ''; const f = app.querySelector(`.ny-ind[data-for="${e.target.value}"] input:not([type=file]), .ny-ind[data-for="${e.target.value}"] textarea`); if (f) f.focus(); } });
    $('#ny-tekst').addEventListener('input', () => visTrin(1, false));
    $('#ny-fil').addEventListener('change', e => { const f = e.target.files[0]; nyFil = f || null; $('#ny-filnavn').textContent = f ? `Valgt: ${f.name}` : 'Ingen fil valgt endnu.'; });
    $('#nav-venstre').addEventListener('click', e => { if (trinNu > 1) { e.preventDefault(); visTrin(trinNu - 1); } });
  }
  Hjaelper.side(op ? [
    ...(ny ? [{ tekst: 'Vælg, hvor opskriften kommer fra. Så læser jeg den for dig.', maal: 'ny-link', bev: 'salto', valgfri: true }] : []),
    { tekst: 'Start med navnet på retten.', maal: 'navn', bev: 'salto' },
    { tekst: 'Skriv én ingrediens i hvert felt. Tryk på retur for et nyt felt.', maal: 'ed-ingredienser', bev: 'skridt', valgfri: true },
    { tekst: 'Skriv ét trin i hvert felt. Korte trin er lettest at følge.', maal: 'ed-trin', bev: 'dans', valgfri: true },
    { tekst: ny ? 'Tryk her for at gå videre. Til sidst står der Gem.' : 'Tryk på Gem, når du er færdig.', maal: 'nav-gem', bev: 'rul' }] : [
    { tekst: 'Giv tippet et navn. Står navnet i en opskrift, bliver ordet et link.', maal: 'navn', bev: 'salto' },
    { tekst: 'Tryk på Gem, når du er færdig.', maal: 'nav-gem', bev: 'rul' }]);
  form.querySelectorAll('.rk-tekst').forEach(rkVokser);
  hist.start(form);
  const trinNuTekst = () => trinAf({ fremgangsmaade: laesTrinEd($('#ed_fremgangsmaade', form)) }).map(t => t.t);
  const bil = op ? Billeder.formular($('#bil-ed'), bilRader, trinNuTekst) : null; // billederne sendes først ved «Gem» (ligger uden for Fortryd)
  if (bil) { let bt; const trinAendret = () => { clearTimeout(bt); bt = setTimeout(bil.trinNu, 300); }; form.addEventListener('input', trinAendret); form.addEventListener('click', trinAendret); }
  // Scriptet har læst opskriften (Ny opskrift, trin 1): felterne i trin 2-4 udfyldes og mærkes «Læst fra …»
  function fyld(r, hvorfra, url) {
    const d = r.data, el = form.elements;
    for (const n of ['titel', 'kategori', 'koekken', 'svaerhed', 'portioner', 'tid_minutter']) if (el[n] && d[n] != null) el[n].value = d[n];
    if (url && el.kilde_url) el.kilde_url.value = url;
    $('#ed_ingredienser', form).innerHTML = edRader('ing', d); $('#ed_fremgangsmaade', form).innerHTML = edRader('trin', d);
    form.querySelectorAll('.rk-tekst').forEach(rkVokser); markerKat();
    form.elements.kilde.value = hvorfra === 'teksten' ? 'egen' : 'importeret';
    imp = { kat: r.kat || {} };
    form.querySelectorAll('.laest').forEach(p => { p.innerHTML = `${ik('tjek')} Læst fra ${hvorfra}. Ret, hvis noget er forkert.`; p.hidden = false; });
    if (r.billede && bil) LinkImport.billedeBlob(r.billede).then(b => bil.fraKilde(b)).catch(e => { console.error(e); toast('Billedet fra linket kunne ikke hentes. Du kan tage dit eget.'); });
  }
  let nyFil = null;
  const nyFejl = t => { $('#ny-fejl').innerHTML = t ? `<p class="fejlboks">${t}</p>` : ''; };
  async function hvorfraVidere() { // «Læs og gå videre» i trin 1
    const v = vaelgt(), g = $('#nav-gem');
    nyFejl('');
    if (!v) return nyFejl('Vælg, hvor opskriften kommer fra.');
    if (v === 'egen' && !$('#ny-tekst').value.trim()) return visTrin(2);
    let r, hvorfra, url = null;
    const laeser = t => { g.disabled = true; g.lastElementChild.textContent = t; };
    try {
      if (v === 'link') {
        url = $('#ny-link').value.trim();
        if (!url) { $('#ny-link').focus(); return nyFejl('Sæt et link ind, fx https://eksempel.dk/opskrift.'); }
        if (LinkImport.flere(url)) return nyFejl('Der står flere links. Brug <a href="#/import">Importér dem alle på én gang</a>, eller sæt kun ét link ind.');
        if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
        laeser('Læser opskriften…'); r = await LinkImport.laesLink(url); hvorfra = 'linket';
      } else if (v === 'fil') {
        if (!nyFil) return nyFejl('Vælg en fil først.');
        laeser('Læser filen…'); r = await LinkImport.laesFil(nyFil); hvorfra = 'filen';
      } else { r = LinkImport.laesTekst($('#ny-tekst').value); hvorfra = 'teksten'; }
    } finally { g.disabled = false; visTrin(1, false); }
    if (r.fejl) return nyFejl(esc(r.fejl));
    fyld(r, hvorfra, url); visTrin(2);
  }
  form.addEventListener('input', e => { if (e.target.classList.contains('rk-tekst')) rkInput(e.target); });
  form.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing && e.target.classList.contains('rk-tekst')) { e.preventDefault(); rkEnter(e.target.closest('.rk')); }
  });
  form.addEventListener('beforeinput', e => { // telefoner sender ikke altid Enter som tast
    if (e.target.classList.contains('rk-tekst') && (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph')) { e.preventDefault(); rkEnter(e.target.closest('.rk')); }
  });
  if (op) { // hjælperen siger til, hvis navnet allerede findes
    let sidstNavn = '', dubTimer;
    const titelEl = form.elements.titel;
    titelEl.addEventListener('input', () => {
      clearTimeout(dubTimer);
      dubTimer = setTimeout(() => {
        const o = findNavn(ekstra, titelEl.value, rid);
        if (!o) { sidstNavn = ''; return; }
        if (navnNoegle(o.titel) === sidstNavn) return;
        sidstNavn = navnNoegle(o.titel);
        Hjaelper.sig(`Hov, du har allerede en opskrift, der hedder «${o.titel}».`, { nu: true, knap: { tekst: 'Se opskriften', href: `#/opskrifter/${o.id}` } });
      }, 700);
    });
  }
  if (hvem) form._hvem = { huse: hvemHuse, tekst: hvemTekst, rad }; // til vinduet «Hvem kan se den?» (H.hvemFormSkift)
  let ret = rid; // opskriftens id: nyt efter første «Gem»
  const visFejl = tekst => { $('#formfejl').innerHTML = `<div class="fejlboks">${tekst}</div>`; };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (ny && trinNu < 4) { // Ny opskrift: «Næste» går ét trin frem. Navnet skal stå der, før man går videre fra «Om retten».
      if (trinNu === 1) return hvorfraVidere();
      if (trinNu === 2 && !form.elements.titel.value.trim()) { visFejl('Skriv rettens navn i feltet «Navn».'); form.elements.titel.setAttribute('aria-invalid', 'true'); form.elements.titel.focus(); return; }
      form.elements.titel.removeAttribute('aria-invalid'); $('#formfejl').innerHTML = '';
      return visTrin(trinNu + 1);
    }
    const data = laesFelter(form, felter, visFejl);
    if (!data) { if (ny && !form.elements.titel.value.trim()) { visTrin(2); form.elements.titel.focus(); } return; }
    const skjul = data.skjul_forslag; delete data.skjul_forslag;
    if (hvem) {
      const v = form.elements.hvem && form.elements.hvem.value;
      const hf = $('#hvem-fejl');
      if (!v) { const t = 'Vælg, hvem der kan se opskriften. Tryk på «Skift».'; visFejl(t); hf.textContent = t; hf.hidden = false; const f = $('[data-h=hvemFormSkift]'); if (f) { f.focus({ preventScroll: true }); f.scrollIntoView({ block: 'center' }); } return; }
      hf.hidden = true;
      const ny = v === 'privat' ? null : v;
      if (!ret || ny !== (rad.husstand_id || null)) data.husstand_id = ny; // ved Tilpas sendes delingen kun, når den er ændret
    }
    if (type === 'opskrifter' && !rid) {
      let nu = ekstra; try { nu = await api('opskrifter?select=id,titel'); } catch (err) { console.error(err); }
      const o = findNavn(nu, data.titel);
      if (o && !(await spoergDublet([o], 1))) return;
    }
    let svar = {};
    if (type === 'opskrifter') { // ukendte ingredienser: ét ark med alle spørgsmål, før noget gemmes. «Tilbage» = tilbage til formularen
      try { svar = await Katalog.afklar(ingAf(data).map(i => i.n), { gem: 'Gem opskriften', tilbage: 'Tilbage til opskriften', ...(imp && { imp: true, kat: imp.kat }) }); }
      catch (err) { console.error(err); return visFejl('Ingredienserne kunne ikke tjekkes, og intet er gemt. Tjek internettet, og tryk på «Gem» igen.'); }
      if (!svar) return;
    }
    const knap = $('#nav-gem'), kt = knap.lastElementChild;
    knap.disabled = true; kt.textContent = 'Gemmer…';
    try {
      if (type === 'opskrifter') data.ingredienser = await Katalog.knyt(data.ingredienser, svar, imp ? { claude: imp.kat } : null); // hver linje får ingrediensens id fra kataloget
      const res = ret
        ? await api(`${type}?id=eq.${enc(ret)}`, { method: 'PATCH', body: data })
        : await api(type, { method: 'POST', body: type === 'opskrifter' && !hvem ? { ...data, ...Profil.husstandFelt() } : data }); // husstanden kommer fra «Hvem kan se den?»
      if (!ret) ret = res[0].id; // gik billederne galt, rettes opskriften ved næste «Gem» i stedet for at blive lavet igen
      if (forslagHus && skjul !== undefined && skjul !== !!rad.skjul_forslag) {
        await api(skjul ? 'skjul_forslag?on_conflict=husstand_id,opskrift_id' : `skjul_forslag?husstand_id=eq.${enc(forslagHus)}&opskrift_id=eq.${enc(ret)}`,
          skjul ? { method: 'POST', flet: 'ignorer', body: { husstand_id: forslagHus, opskrift_id: ret } } : { method: 'DELETE' });
        rad.skjul_forslag = skjul;
      }
      if (bil && bil.aendret()) {
        kt.textContent = 'Gemmer billeder…';
        try { await Billeder.gem(bil, ret, trinAf({ fremgangsmaade: data.fremgangsmaade }).map(t => t.t)); }
        catch (err) {
          console.error(err);
          visFejl('Opskriften er gemt, men billederne blev ikke sendt. Tjek internettet, og tryk på «Gem» igen.');
          knap.disabled = false; kt.textContent = 'Gem'; return;
        }
      }
      if (bil) bil.frigiv();
      if (ny) lager.gem('nyTekst', '');
      toast('Gemt'); Hjaelper.glad('Gemt!');
      location.hash = type === 'tips' ? '#/tips' : `#/${type}/${ret}`;
    } catch (err) {
      console.error(err);
      visFejl('Det blev ikke gemt. Tjek internettet, og tryk på «Gem» igen.');
      knap.disabled = false; kt.textContent = 'Gem';
    }
  });
}

document.addEventListener('change', async e => {
  const d = e.target.closest('[data-del]');
  if (d && K) { K.afkr[d.dataset.del] = d.checked; return; } // husk flueben på deltrin
});

// ---------- Forslag til madplanen (ren logik, ingen AI) ----------
const BASIS = ['salt', 'olie', 'vand', 'peber'];
const stamme = s => { s = s.toLowerCase().replace(/[^a-zæøåéü ]/g, '').trim(); return s.length > 4 ? s.replace(/(erne|ene|er|en|et|e|r)$/, '') : s; };
const erBasis = n => BASIS.some(b => n === b || n.endsWith(b) || n.split(' ').includes(b));
// har: et Set med id'er på det, der er derhjemme. En linje er opfyldt efter Katalog.opfyldt (samme regel som madplanen og «træk fra»).
// mangler: varens navn i kataloget (samme vare tæller kun én gang). tekst: vare -> teksten, som den står i opskriften (et alias, fx «kyllingefilet»).
function beregnForslag(opskrifter, har, udenKrydderier) {
  const rader = opskrifter.map(r => {
    // Hver linje har ét krav pr. gruppe: «og» giver flere krav, «eller» er ét krav. Basisvarer og (hvis valgt) krydderier tæller ikke med.
    const set = new Set(), mangler = [], tekst = {};
    let antal = 0;
    for (const i of ingAf(r)) {
      const krav = Katalog.kravAf(i, har).filter(g => !erBasis(simpel(g.navn.toLowerCase())) && !(udenKrydderier && g.kryd));
      if (krav.length) antal++;
      for (const g of krav) if (!g.ok && !set.has(g.k)) { set.add(g.k); mangler.push(g.navn); tekst[g.navn] = g.tekst; }
    }
    return { r, antal, mangler, tekst };
  }).filter(x => x.antal > 0);
  const kan = rader.filter(x => !x.mangler.length), naesten = rader.filter(x => x.mangler.length);
  // Find 1 og 2 ting at købe, som giver flest nye retter
  const kandidater = [...new Set(naesten.flatMap(x => x.mangler))];
  const nye = saet => naesten.filter(x => x.mangler.every(m => saet.includes(m))).map(x => x.r);
  let en = null, to = null;
  for (const a of kandidater) { const n = nye([a]); if (n.length && (!en || n.length > en.retter.length)) en = { koeb: [a], retter: n }; }
  for (let i = 0; i < kandidater.length; i++) for (let j = i + 1; j < kandidater.length; j++) {
    const n = nye([kandidater[i], kandidater[j]]);
    if (n.length > (en ? en.retter.length : 0) && (!to || n.length > to.retter.length)) to = { koeb: [kandidater[i], kandidater[j]], retter: n };
  }
  return { kan: kan.map(x => x.r), naesten: naesten.sort((a, b) => a.mangler.length - b.mangler.length), koeb: [en, to].filter(Boolean) };
}
// Det, der vises for en vare, der mangler: teksten, som den står i opskrifterne. Står den på flere måder, vises varens navn og de andre tekster i parentes.
const visMangler = (vare, tekster) => { const d = [...new Set(tekster.filter(Boolean))]; return d.length <= 1 ? d[0] || vare : `${vare} (${d.filter(t => t !== vare).join(', ')})`; };
let F = []; // opskrifterne, som madplanen vælger imellem
const udenKryd = () => lager.hent('udenKrydderier', false); // «Ignorér krydderier» (madplanens popup med ingredienser)

// ---------- Beskeden til Claude (bruges af «Opdater med Claude») og læsning af svaret ----------
const CLAUDE_BESKED = `Omskriv opskriften nederst til min kogebog-app. Den skal kunne laves af en 10-årig, men uden at være mere detaljeret end nødvendigt.

Regler:
- Skriv på dansk.
- Del retten op i trin. Et trin er en meningsfuld del af arbejdet, fx "Lav kødbollerne" eller "Kog pastaen". Er der flere små handlinger i et trin, så skriv dem som deltrin under trinnet.
- Slå oplagte småting sammen. Skriv fx "Skræl og hak løget" som ét deltrin, ikke to. Er et trin kun én handling, så skriv det uden deltrin.
- Korte sætninger.
- Skriv konkrete værdier: komfurets varme fra 1 til 9, om ovnen skal forvarmes (og til hvor mange grader), og hvor lang tid det tager. Skriv tiden i den sætning, den hører til, fx "Kog i 10 minutter".
- Har retten flere dele, fx sovs og kødboller, så del ingredienserne op i grupper med en overskrift. Har den kun én del, så brug én gruppe med "overskrift": null.
- Har retten flere dele, så giv det første trin i hver del en "overskrift", fx "Sovs" eller "Kød". Den gælder for trinnet og de trin, der kommer efter, til næste overskrift. Har den kun én del, så skriv ingen overskrifter i trinene.
- Mængder skal være tal, fx 2,5 dl skrives som 2.5. Mangler der en mængde (fx "salt"), så udelad "mængde" og "enhed".
- Skriv ingen forkortelser i navne. Skriv "hakket", ikke "hakk", og "revet", ikke "rev".
- En ingrediens' "navn" er kun selve varen, fx "løg". Skal den hakkes, rives eller skæres, så skriv det i "forberedelse", fx "finthakket". Er det et produkt, man køber sådan, så behold navnet, fx "hakkede tomater".
- Giv retten en "kategori" på øverste niveau. Brug præcis en af disse: ${OPSKRIFT_KAT.join(', ')}.
- Giv retten et "køkken" på øverste niveau. Brug en af disse: ${OPSKRIFT_KOEKKEN.join(', ')}. Passer ingen, så skriv et andet kort navn, fx "Thai".
- Giv hver ingrediens en "kategori". Brug præcis en af disse: §KAT§. Passer ingen, så skriv "Ikke sorteret".

Svar KUN med JSON i en kodeblok, uden anden tekst, i præcis dette format:
{
  "navn": "Spaghetti med kødboller",
  "sværhed": 3,
  "tid": 45,
  "portioner": 4,
  "kategori": "Hovedret",
  "køkken": "Italiensk",
  "ingredienser": [
    { "overskrift": "Kødboller", "varer": [
      { "mængde": 500, "enhed": "g", "navn": "hakket svinekød", "kategori": "Kød" },
      { "mængde": 1, "enhed": "stk", "navn": "løg", "forberedelse": "finthakket", "kategori": "Grøntsager" } ] },
    { "overskrift": "Sovs", "varer": [
      { "mængde": 2.5, "enhed": "dl", "navn": "fløde", "kategori": "Mejeri og æg" },
      { "navn": "salt", "kategori": "Krydderier" } ] }
  ],
  "trin": [
    { "overskrift": "Kødboller", "tekst": "Lav kødbollerne.", "deltrin": ["Skræl og hak løget.", "Bland kød, løg og æg i en skål."] },
    { "tekst": "Steg kødbollerne ved varme 6 i 10 minutter.", "deltrin": [] },
    { "overskrift": "Sovs", "tekst": "Kog fløden med salt i 5 minutter." }
  ]
}
"sværhed" er et tal fra 1 til 5. "tid" er minutter i alt. Et trin uden deltrin og overskrift kan skrives som ren tekst.

Her er opskriften:
`;
const FALDBACK_KAT = 'Grøntsager, Frugt, Kød, Fisk og skaldyr, Mejeri og æg, Bønner og linser, Pasta, ris og korn, Krydderier, Konserves';
const rydFoer = {}; // teksten før «Ryd» eller «Sæt ind», så «Fortryd» kan sætte den tilbage
const lavBesked = () => CLAUDE_BESKED.replace('§KAT§', Katalog.kategorier().join(', ') || FALDBACK_KAT);
// Knapperne under et skrivefelt: «Sæt ind» til venstre, «Fortryd» og «Ryd» til højre. Alle tre står der altid (Fortryd er slået fra, til der er noget at fortryde), så rækken ikke flytter sig.
const feltKnapper = (pre, id) => `<div class="felt-knapper"><button type="button" class="knap mini" data-tpid="${pre}-saet" data-h="saetInd" data-v="${id}">Sæt ind</button><span class="hoejre">${Ikoner.rund('fortryd', 'Fortryd', `data-tpid="${pre}-fortryd" data-h="fortrydRyd" data-v="${id}" disabled`)}<button type="button" class="knap mini slet" data-tpid="${pre}-ryd" data-h="rydFelt" data-v="${id}">Ryd</button></span></div>`;
// Læser Claudes svar. Giver { data } eller { fejl } med en besked på dansk.
const tekstAf = x => typeof x === 'string' ? x : (x && (x.tekst ?? x.trin ?? x.beskrivelse)) || '';
const enLinje = t => String(t).replace(/\s*\n\s*/g, ' ').trim();
function laesImport(tekst) {
  const s = String(tekst).replace(/[“”]/g, '"');
  if (!s.trim()) return { fejl: 'Feltet er tomt. Sæt Claudes svar ind først.' };
  const a1 = s.indexOf('['), a2 = s.indexOf('{');
  if (a1 !== -1 && (a2 === -1 || a1 < a2)) { // en liste med flere opskrifter
    const b = s.lastIndexOf(']');
    let l;
    try { l = JSON.parse(s.slice(a1, b + 1)); } catch (e) { return { fejl: 'Svaret kan ikke læses. Der mangler nok noget af teksten. Kopiér hele Claudes svar, og prøv igen.' }; }
    if (!Array.isArray(l) || !l.length) return { fejl: 'Listen er tom. Kopiér hele Claudes svar, og prøv igen.' };
    const liste = [];
    for (let i = 0; i < l.length; i++) {
      const r = laesEn(l[i]);
      if (r.fejl) return { fejl: `Opskrift ${i + 1}: ${r.fejl}` };
      liste.push(r);
    }
    return { liste };
  }
  const a = a2, b = s.lastIndexOf('}');
  if (a === -1 || b <= a) return { fejl: 'Det ligner ikke Claudes svar. Det skal begynde med { og slutte med }. Kopiér hele svaret, og prøv igen.' };
  let j;
  try { j = JSON.parse(s.slice(a, b + 1)); }
  catch (e) { return { fejl: 'Svaret kan ikke læses. Der mangler nok noget af teksten. Kopiér hele Claudes svar, og prøv igen.' }; }
  return laesEn(j);
}
function laesEn(j) {
  if (!j || typeof j !== 'object') return { fejl: 'Svaret har ikke det rigtige format.' };
  const mangler = [];
  const navn = typeof j.navn === 'string' ? j.navn.trim() : '';
  if (!navn) mangler.push('navn');
  // Ingredienser: enten en flad liste eller grupper med overskrift og varer. Gemmes som liste med { g: overskrift } imellem.
  const ing = [], kat = {}; // kat: ingrediens -> kategori fra Claude
  const vare = v => { const i = normIng(v); if (!i) return null; const k = v && typeof v === 'object' ? (v.kategori ?? v.kat) : null; if (k) kat[Katalog.rens(simpel(i.n))] = String(k).trim(); return i; };
  for (const x of Array.isArray(j.ingredienser) ? j.ingredienser : []) {
    const varer = x && (Array.isArray(x.varer) ? x.varer : Array.isArray(x.ingredienser) ? x.ingredienser : null);
    const over = x && typeof x === 'object' ? String(x.overskrift ?? x.gruppe ?? '').trim() : '';
    if (varer) {
      if (over) ing.push({ g: over });
      ing.push(...varer.map(vare).filter(Boolean));
    } else if (over && !(x.navn || x.n || x.name)) ing.push({ g: over });
    else { const i = vare(x); if (i) ing.push(i); }
  }
  if (!ing.some(x => !('g' in x))) mangler.push('ingredienser');
  const trin = [];
  let g = null; // overskriften gælder for dette trin og dem efter, til næste overskrift
  for (const x of Array.isArray(j.trin) ? j.trin : []) {
    const o = x && typeof x === 'object' ? enLinje(x.overskrift ?? x.gruppe ?? '') : '';
    if (o) g = o;
    const t = enLinje(tekstAf(x));
    const del = (x && Array.isArray(x.deltrin ?? x.delt) ? (x.deltrin ?? x.delt) : []).map(d => enLinje(tekstAf(d))).filter(Boolean);
    if (t) trin.push({ t, del, ...(g && { g }) }); else del.forEach(d => trin.push({ t: d, del: [], ...(g && { g }) }));
  }
  if (!trin.length) mangler.push('trin');
  if (mangler.length) return { fejl: `Svaret mangler: ${mangler.join(', ')}. Bed Claude om at svare igen i det rigtige format.` };
  const helt = (v, min, max) => { const n = Math.round(tal(v)); return tal(v) != null && n >= min && n <= max ? n : null; };
  return { data: {
    titel: navn, kategori: typeof j.kategori === 'string' && j.kategori.trim() ? j.kategori.trim() : null,
    koekken: (() => { const k = j['køkken'] ?? j.koekken; return typeof k === 'string' && k.trim() ? k.trim() : null; })(),
    svaerhed: helt(j['sværhed'] ?? j.svaerhed, 1, 5), tid_minutter: helt(j.tid, 0, 6000), portioner: helt(j.portioner, 1, 100),
    ingredienser: ing, fremgangsmaade: trinTilTekst(trin)
  }, kat };
}
function feltHusk(felt) { // gemmer feltets tekst og slår «Fortryd» til
  rydFoer[felt.id] = felt.value;
  const f = document.querySelector(`[data-h="fortrydRyd"][data-v="${felt.id}"]`); if (f) f.disabled = false;
}
async function kopier(tekst) {
  try { await navigator.clipboard.writeText(tekst); return true; }
  catch (e) {
    const t = document.createElement('textarea');
    t.value = tekst; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { /* ingen adgang */ }
    t.remove(); return ok;
  }
}
// Det, der ligger i udklipsholderen lige nu. Tom tekst, hvis der intet er, eller hvis browseren ikke må læse den.
async function laesUdklip() {
  try { return String(await navigator.clipboard.readText()).trim(); } catch (e) { return null; }
}

// ---------- Mere: backup, indstillinger ----------
const tilpasHoejde = () => Math.max(20, Math.min(90, Math.round(Number(lager.hent('tilpasHoejde', 33))) || 33));
const versionstekst = () => {
  const k = window.KOGEBOG; if (!k) return '';
  const d = new Date(k.dato + 'T12:00:00');
  return `Version ${esc(k.version)}${isNaN(d) ? '' : ' · ' + d.toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' })}`;
};
// Indstillinger C: tætte rækker som i iOS. Valg med flere svar åbner et ark (`valgArk`), til/fra er kontakter, Glas har sin egen side.
const TEMAER = [['lys', 'Lys'], ['auto', 'Automatisk'], ['moerk', 'Mørk']];
const temaNavn = () => (TEMAER.find(t => t[0] === Tema.valg()) || TEMAER[1])[1];
function valgArk(titel, navn, valg, nu, ved) {
  const d = ark(`<h2>${esc(titel)}</h2>
    <div class="valgk-gruppe" role="radiogroup" aria-label="${esc(titel)}">${valg.map(([v, t]) => `<label class="valgk kort"><input type="radio" name="${navn}" value="${esc(v)}" class="sr"${v === nu ? ' checked' : ''}><span class="okc" aria-hidden="true" data-del>${ik('tjek')}</span><span class="ret-t"><span>${esc(t)}</span></span></label>`).join('')}</div>
    <div class="rakke"><button type="button" class="knap" data-h="lukArk">Luk</button></div>`);
  d.addEventListener('change', e => { if (e.target.name === navn) { ved(e.target.value); lukArk(); } });
}
function mereSide() {
  const vaerdi = (id, tpid, tekst, v) => `<button type="button" class="pr-rk" id="${id}" data-tpid="${tpid}"><span class="pr-rk-t"><span>${tekst}</span></span><span class="pr-v" data-tpdata>${esc(v)}</span><span class="pil" aria-hidden="true">${ik('frem')}</span></button>`;
  const kontakt = (id, tpid, tekst, til, under = '', kl = '') => `<label class="pr-rk${kl}" for="${id}"><span class="pr-rk-t"><span>${tekst}</span>${under ? `<small>${under}</small>` : ''}</span><input type="checkbox" class="kontakt" id="${id}" data-tpid="${tpid}"${til ? ' checked' : ''}></label>`;
  const sti = (href, tpid, tekst, under) => `<a class="pr-rk" data-tpid="${tpid}" href="${href}"><span class="pr-rk-t"><span>${tekst}</span>${under ? `<small data-tpdata>${under}</small>` : ''}</span><span class="pil" aria-hidden="true">${ik('frem')}</span></a>`;
  app.innerHTML = `${Ikoner.tilbage('#/profil')}
    <h1>Indstillinger</h1>
    <div class="kort pr-rk-liste indl" data-tpid="ind-valg">
      ${vaerdi('udseende', 'udseende', 'Udseende', temaNavn())}
      ${kontakt('vishj', 'vis-hjaelper', 'Vis Grydelil', !Hjaelper.skjult())}
      ${kontakt('lydtil', 'lyde', 'Lyde', Lyd.til())}
      ${vaerdi('filterstd', 'egne-standard', 'Standardfilter', visNavn(visStandard()))}
      ${kontakt('toruder', 'to-ruder', 'To ruder', toRuder(), 'Kun på store skærme', ' kun-bred')}
    </div>
    <div class="kort pr-rk-liste indl" data-tpid="ind-mere">
      ${sti('#/profil/indstillinger/glas', 'ind-glas', 'Glas', Glas.tekst())}
      <button type="button" class="pr-rk" id="velkomst" data-tpid="ind-velkomst"><span class="pr-rk-t"><span>Vis velkomst igen</span></span><span class="pil" aria-hidden="true">${ik('frem')}</span></button>
      <button type="button" class="pr-rk" id="genstart" data-tpid="ind-genstart"><span class="pr-rk-t"><span>Genindlæs appen</span><small>Henter den nyeste version</small></span><span class="pil" aria-hidden="true">${ik('genindlaes')}</span></button>
    </div>
    <p class="lille midt" id="versionstekst">${versionstekst()}</p>`;
  $('#udseende').addEventListener('click', e => valgArk('Udseende', 'tema', TEMAER, Tema.valg(), v => {
    Tema.saet(v); $('#udseende .pr-v').textContent = temaNavn();
  }));
  $('#filterstd').addEventListener('click', e => valgArk('Standardfilter', 'filterstd', VIS.map(k => [k, visNavn(k)]), visStandard(), v => {
    lager.gem('filterStandard', v); FIL = null; $('#filterstd .pr-v').textContent = visNavn(v); toast(`«${visNavn(v)}» er valgt, når du åbner opskrifterne`);
  }));
  $('#vishj').addEventListener('change', e => Hjaelper.vis(e.target.checked));
  $('#toruder').addEventListener('change', e => { lager.gem('toRuder', e.target.checked); toast(e.target.checked ? 'To ruder er slået til' : 'To ruder er slået fra'); });
  $('#lydtil').addEventListener('change', e => { Lyd.saet(e.target.checked); Lyd.spil('klik'); });
  $('#velkomst').addEventListener('click', () => { if (Hjaelper.skjult()) return toast('Slå «Vis Grydelil» til, så kommer han.'); Hjaelper.velkomst(); });
  Hjaelper.side([
    { tekst: 'Vælg lyst eller mørkt udseende.', maal: 'udseende', bev: 'salto' },
    { tekst: 'Her kan du skjule mig. Du kan altid hente mig igen.', maal: 'vis-hjaelper', bev: 'skridt' },
    { tekst: 'Slå lydene til og fra her.', maal: 'lyde', bev: 'hop' }]);
}
function glasSide() {
  app.innerHTML = `${Ikoner.tilbage('#/profil/indstillinger')}${Glas.html()}`;
  Glas.start(app);
}

// ---------- Klik ----------
// Den tekst, man sidst har markeret (bruges, når «Tilføj tip» åbnes)
let sidsteValg = '';
document.addEventListener('selectionchange', () => { const t = String(window.getSelection ? window.getSelection() : '').trim(); if (t) sidsteValg = t; });
document.addEventListener('select', e => {
  const t = e.target;
  if (typeof t.selectionStart === 'number' && t.selectionEnd > t.selectionStart) sidsteValg = t.value.slice(t.selectionStart, t.selectionEnd).trim();
}, true);
const H = {
  rudeFuld() { rudeFuld = !rudeFuld; document.body.classList.toggle('rude-fuld', rudeFuld); const l = $('.rude-luk'); if (l) l.outerHTML = rudeLuk(); rasterIgen(); $('.rude-luk .rund')?.focus(); },
  igen: () => route(),
  vaelgKat(el) { const f = $('#f_' + (el.dataset.f || 'kategori')); if (!f) return; f.value = el.dataset.v; markerKat(); f.dispatchEvent(new Event('input', { bubbles: true })); }, // input: så Fortryd i bjælken ser valget
  async slet(el) {
    const [type, id] = el.dataset.v.split(':');
    if (!await bekraeft(TYPER[type].bekraeft)) return;
    if (type === 'opskrifter' && (await Billeder.hentFor(id)).length) { // først filerne i lageret, så opskriften. Fejler det, er intet slettet.
      try { await Billeder.sletFor(id); } catch (err) { console.error(err); return fejlbesked('Billederne kunne ikke slettes, så opskriften er ikke slettet. Tjek internettet, og prøv igen.'); }
    }
    await api(`${type}?id=eq.${enc(id)}`, { method: 'DELETE' });
    toast(TYPER[type].slettet);
    app.innerHTML = ''; // også listen i to ruder hentes forfra
    if (location.hash === '#/' + type) route(); else location.hash = '#/' + type;
  },
  tipFilter(el) {
    L.tipVis = el.dataset.v;
    el.parentNode.querySelectorAll('.chip[data-h=tipFilter]').forEach(c => { c.classList.toggle('valgt', c === el); c.setAttribute('aria-pressed', c === el); });
    Glid.saet(el.parentNode, el);
    tegnListe();
  },
  tipArk(el) { tipArk(el.dataset.v); },
  katValg(el) { L.kat = el.value; tegnListe(); },
  koekkenValg(el) { L.koekken = el.value; tegnListe(); },
  visFilter(el) {
    L.vis = el.dataset.v;
    el.parentNode.querySelectorAll('.chip[data-h=visFilter]').forEach(c => { c.classList.toggle('valgt', c === el); c.setAttribute('aria-pressed', c === el); });
    Glid.saet(el.parentNode, el);
    tegnListe();
  },
  kunFav(el) { L.kunFav = !L.kunFav; el.classList.toggle('valgt', L.kunFav); el.setAttribute('aria-pressed', L.kunFav); el.innerHTML = ik(L.kunFav ? 'stjerne' : 'stjerne0'); tegnListe(); },
  kat(el) {
    L.kat = el.dataset.v;
    el.parentNode.querySelectorAll('.chip[data-h=kat]').forEach(c => c.classList.toggle('valgt', c === el));
    Glid.saet(el.parentNode, el);
    tegnListe();
  },
  koekken(el) {
    L.koekken = el.dataset.v;
    el.parentNode.querySelectorAll('.chip').forEach(c => c.classList.toggle('valgt', c === el));
    Glid.saet(el.parentNode, el);
    tegnListe();
  },
  nyFil() { $('#ny-fil').click(); },
  nyFelter() { if (formVisTrin) formVisTrin(2); }, // «Jeg vil hellere udfylde felterne én for én»
  hvemFormSkift(knap) { // «Hvem kan se den?» i formularen: Kun mig eller en husstand. Venner og links vælges på opskriften.
    const form = $('#form'), h = form && form._hvem; if (!h) return;
    const nu = form.elements.hvem.value;
    const valg = (v, ikon, titel, under) => `<label class="valgk kort"><input type="radio" name="hv-valg" value="${esc(v)}" class="sr"${nu === v ? ' checked' : ''}><span class="okc" aria-hidden="true" data-del>${ik('tjek')}</span>${ik(ikon)}<span class="ret-t"><span>${titel}</span><small>${under}</small></span></label>`;
    const d = ark(`<h2>Hvem kan se den?</h2><div class="valgk-gruppe" role="radiogroup" aria-labelledby="ark-titel">
      ${valg('privat', 'laas', 'Kun mig', 'Privat')}${h.huse.map(x => valg(x, 'hus', `Husstanden <span data-tpdata>${esc(Profil.husNavn(x))}</span>`, 'Alle i husstanden kan se og tilpasse')).join('')}</div>
      <p class="lille">${h.rad.id ? 'Venner og links vælger du på opskriften under «Skift».' : 'Venner og links vælger du på opskriften, når den er gemt.'}</p>
      <button type="button" class="knap gem" data-tpid="hv-faerdig" data-h="lukArk">${ik('tjek')} Færdig</button>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    d.addEventListener('change', e => {
      if (e.target.name !== 'hv-valg') return;
      form.elements.hvem.value = e.target.value; $('#hvem-tekst').innerHTML = h.tekst(e.target.value);
      $('#hvem-fejl').hidden = true; form.dispatchEvent(new Event('input', { bubbles: true })); // Fortryd ser valget
    });
  },
  nyArk() { // «Ny opskrift»: tre veje ind i Ny opskrift (Sider B). Linkene går til trin 1 med valget sat.
    const v = (k, ikon, titel, under) => `<a class="ark-r" data-tpid="ny-${k}" href="#/opskrifter/ny/${k}">${ik(ikon)}<span class="ret-t"><span>${titel}</span><small>${under}</small></span></a>`;
    const d = ark(`<h2>Ny opskrift</h2><p class="lille">Hvordan vil du lave den?</p>
      ${v('egen', 'blyant', 'Skriv selv', 'Start med en tom opskrift')}${v('link', 'link', 'Fra et link', 'Sæt en adresse ind fra nettet')}${v('fil', 'kamera', 'Fra en fil', 'Word, PDF, tekst, mail eller en gemt hjemmeside')}
      <button type="button" class="knap annuller" data-tpid="ny-annuller" data-h="lukArk">Annuller</button>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
  },
  opVisning(el) { // Liste, Gitter eller Hylder
    L.visning = el.dataset.v; lager.gem('opskriftVisning', L.visning);
    el.parentNode.querySelectorAll('.vis-k').forEach(c => { c.classList.toggle('valgt', c === el); c.setAttribute('aria-pressed', c === el); });
    const l = $('#liste'); OP_VIS.forEach(([k]) => l.classList.toggle('op-' + k, k === L.visning));
    tegnListe();
  },
  soegSkift(el) {
    const k = Object.keys(SOEG); L.soeg = k[(k.indexOf(L.soeg) + 1) % k.length]; lager.gem('soegtype', L.soeg);
    el.textContent = SOEG[L.soeg][0]; el.setAttribute('aria-label', `Søg i: ${SOEG[L.soeg][0]}. Tryk for at skifte.`);
    $('#soeg').placeholder = SOEG[L.soeg][1];
    tegnListe();
  },
  trin(el) { // − og + i en stepper i formularen. input: så Fortryd i bjælken ser ændringen
    const i = el.closest('.stepper').querySelector('input'), t = Number(i.dataset.trin) || 1, nu = Number(i.value.trim() || 0);
    if (!Number.isFinite(nu)) { i.focus(); return; }
    const v = Math.max(0, Math.round(nu / t) * t + Number(el.dataset.v) * t);
    i.value = v > 0 ? v : ''; i.dispatchEvent(new Event('input', { bubbles: true }));
  },
  async kortFav(el) { // favoritknappen på et opskriftskort
    const id = el.dataset.v;
    if (favArk()) { // med husstand: et ark med «Min favorit» og «Husstandens favorit»
      let rader;
      let hus = null;
      try { [rader, [{ husstand_id: hus } = {}]] = await Promise.all([Profil.favoritter('id,profil_id,husstand_id', `opskrift_id=eq.${enc(id)}`), api(`opskrifter?id=eq.${enc(id)}&select=husstand_id`)]); }
      catch (e) { console.error(e); return fejlbesked('Favoritterne kunne ikke hentes. Tjek internettet, og prøv igen.'); }
      const titel = (el.closest('.op-raekke, .op-gkort') || el).querySelector('.op-link');
      const d = ark(`<h2>Favorit</h2><p class="tekst" data-tpdata>${esc(titel ? titel.textContent : '')}</p>${favKnapper(id, rader, hus)}
        <p class="lille">${hus && Profil.viste().includes(hus) ? 'Din favorit ser kun du. Husstandens favorit ser alle i husstanden.' : 'Din favorit ser kun du. Opskriften er ikke delt med den viste husstand, så den kan ikke blive husstandens favorit.'}</p>
        <div class="rakke">${Ikoner.rund('luk', 'Luk', 'data-tpid="fav-luk" data-h="lukArk"')}</div>`);
      $('.ark-bag', d).addEventListener('click', lukArk);
      d._kort = el; d._rader = rader;
      return;
    }
    const til = el.getAttribute('aria-pressed') !== 'true';
    try { await Profil.saetFavorit(id, til); }
    catch (e) { console.error(e); return fejlbesked('Favoritten blev ikke gemt. Tjek internettet, og prøv igen.'); }
    if (L && L.fav) { if (til) { L.fav.add(id); L.min.add(id); } else { L.min.delete(id); L.fav.delete(id); } if (L.kunFav && $('#liste')) return tegnListe(); } // opskriftslisten
    el.setAttribute('aria-pressed', til); el.innerHTML = ik(til ? 'stjerne' : 'stjerne0');
    toast(til ? 'Den er nu en favorit' : 'Ikke længere favorit');
  },
  async favorit(el) {
    if (el && el.dataset.r) { // «Min favorit» eller «Husstandens favorit» (opskriften eller arket fra kortet)
      const rid = el.dataset.r, hus = el.dataset.hus || null, til = el.getAttribute('aria-pressed') !== 'true';
      el.disabled = true;
      try { await Profil.saetFavorit(rid, til, hus); }
      catch (e) { console.error(e); el.disabled = false; return fejlbesked('Favoritten blev ikke gemt. Tjek internettet, og prøv igen.'); }
      const arkEl = el.closest('.ark-kort') && el.closest('.ark-kort').parentElement;
      const rader = arkEl ? arkEl._rader : S && S.r.id === rid ? S.favs : [];
      const passer = f => hus ? f.husstand_id === hus : Profil.erMin(f);
      const ny = til ? [...rader, hus ? { opskrift_id: rid, husstand_id: hus } : { opskrift_id: rid, profil_id: Konto.aktivId() }] : rader.filter(f => !passer(f));
      if (arkEl) arkEl._rader = ny; if (S && S.r.id === rid) { S.favs = ny; S.fav = ny.some(Profil.erMin); }
      document.querySelectorAll(`#favrakke-${rid}`).forEach(r => { r.outerHTML = favKnapper(rid, ny, r.dataset.hus || null); });
      const fokus = document.querySelector(`#favrakke-${rid} [data-tpid="${el.dataset.tpid}"]${hus ? `[data-hus="${hus}"]` : ':not([data-hus])'}`); if (fokus) fokus.focus({ preventScroll: true });
      const nogen = ny.length > 0;
      if (L && L.fav) { if (nogen) { L.fav.add(rid); L.min.add(rid); } else { L.fav.delete(rid); L.min.delete(rid); } }
      if (arkEl && arkEl._kort && arkEl._kort.isConnected) { arkEl._kort.innerHTML = ik(nogen ? 'stjerne' : 'stjerne0'); arkEl._kort.setAttribute('aria-label', arkEl._kort.getAttribute('aria-label').replace(/\. Er en favorit$/, '') + (nogen ? '. Er en favorit' : '')); }
      else if (L && L.kunFav && $('#liste')) tegnListe();
      if (til) Hjaelper.glad(hus ? 'Nu er den husstandens favorit. Alle i husstanden kan se det.' : 'Nu er den din favorit. Du finder den på forsiden.');
      else toast('Ikke længere favorit');
      return;
    }
    try { await Profil.saetFavorit(S.r.id, !S.fav); } catch (e) { console.error(e); return fejlbesked('Favoritten blev ikke gemt. Tjek internettet, og prøv igen.'); }
    S.fav = !S.fav;
    if (L.fav && $('#rude-liste')) { if (S.fav) { L.fav.add(S.r.id); L.min.add(S.r.id); } else { L.fav.delete(S.r.id); L.min.delete(S.r.id); } tegnListe(); }
    const k = $('#favknap'); k.innerHTML = ik(S.fav ? 'stjerne' : 'stjerne0'); k.setAttribute('aria-pressed', S.fav);
    if (S.fav) { k.classList.add('hop'); setTimeout(() => k.classList.remove('hop'), 500); Hjaelper.glad('Den er nu en favorit. Du finder den på forsiden.'); }
    else toast('Ikke længere favorit');
  },
  port(el) {
    S.port = Math.max(1, Math.min(50, S.port + Number(el.dataset.v)));
    portValg[S.r.id] = S.port; tegnIng();
  },
  async stjerne(el) {
    const antal = Number(el.dataset.v), mig = Konto.aktivId();
    // svaret hører til husstanden og personen (valg 37)
    const hus = el.dataset.hus, foer = S.stj.find(s => s.husstand_id === hus && s.profil_id === mig);
    try {
      if (foer) { await api(`stjerner?id=eq.${enc(foer.id)}`, { method: 'PATCH', body: { antal } }); foer.antal = antal; }
      else { const [ny] = await api('stjerner', { method: 'POST', body: { opskrift_id: S.r.id, husstand_id: hus, antal } }); S.stj.push(ny); }
    } catch (e) { console.error(e); return fejlbesked('Stjernerne blev ikke gemt. Tjek internettet, og prøv igen.'); }
    tegnStjerner(); toast('Tak! Dine stjerner er gemt.'); Hjaelper.glad();
  },
  async traekFra(el) {
    K.traek = 'Gemmer…'; tegnLav();
    try {
      const t = await Hjemme.traek(ingAf(K.r), K.port / (K.r.portioner || K.port), el && el.dataset.v);
      K.traek = t.rettet ? `Færdig. Ingredienserne er trukket fra${t.fjernet ? `, og ${t.fjernet} er brugt op og fjernet` : ''}.` : 'Der var ikke noget at trække fra.';
    } catch (err) { console.error(err); K.traek = ''; fejlbesked('Ingredienserne blev ikke trukket fra listen derhjemme. Tjek internettet, og tryk på knappen igen.'); }
    tegnLav();
  },
  traekNej() { K.traek = 'Okay, listen er ikke ændret.'; tegnLav(); },
  lav() { location.hash = `#/opskrifter/${S.r.id}/lav`; },
  lavTrin(el) {
    const foer = K.i;
    K.i = Math.max(-1, Math.min(K.trin.length, K.i + Number(el.dataset.v)));
    if (K.i === foer) return;
    Hjaelper.stille();
    app.dataset.retning = K.i > foer ? 'frem' : 'tilbage';
    tegnLav();
    $('.lav-midte').classList.add('trinind');
  },
  ur(el) {
    ure = ure.filter(u => u.navn !== el.dataset.navn);
    startUr(el.dataset.navn, Number(el.dataset.v));
    el.innerHTML = ik('ur') + ' Start uret igen: ' + visVarighed(Number(el.dataset.v)); // siden bliver stående, hvor den er
  },
  stopUr(el) { ure = ure.filter(u => u.id !== Number(el.dataset.v)); tegnUre(); },
  begreb(el) {
    const [type, id] = el.dataset.v.split(':'), b = kendteBegreber.find(x => x.type === type && x.id === id);
    if (!b) return;
    if (el.classList.contains('udpeget')) { Hjaelper.stille(); return; } // et tryk til på samme ord lukker forklaringen
    Hjaelper.sig(`${b.navn}: ${b.tekst || 'Der er ingen forklaring endnu.'}`, { peg: el, nu: true, hurtig: true }); // kun Grydelil forklarer, og hurtigt, så man ikke venter midt i madlavningen
  },
  anmeld() { if (S && S.r) Anmeld.ark(Anmeld.valgFor(S.r, appTipsI(S.r))); },
  nytBegreb() {
    const valgt = (String(window.getSelection ? window.getSelection() : '').trim() || sidsteValg).slice(0, 60);
    sidsteValg = '';
    const paaOpskrift = !!$('#trin'); // på opskriftssiden opdateres teksten med det samme
    const d = ark(`<h2>Tilføj tip</h2>
      <form id="begrebform" novalidate>
        <label for="b_navn">Ordet fra opskriften</label><small>Skriv det præcis, som det står, fx «koge ris».</small>
        <input id="b_navn" type="text" value="${esc(valgt)}" autocomplete="off">
        <label for="b_tekst">Forklaring</label><textarea id="b_tekst" rows="4"></textarea>
        <div id="arkfejl"></div>
        <div class="rakke"><button class="knap annuller" type="button" data-tpid="fortryd" data-h="lukArk">Annuller</button><button class="knap gem" data-tpid="gem" type="submit">Gem</button></div>
      </form>`);
    const form = $('#begrebform', d);
    $('.ark-bag', d).addEventListener('click', lukArk);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const navn = $('#b_navn').value.trim(), tekst = $('#b_tekst').value.trim();
      if (!navn || !tekst) { $('#arkfejl').innerHTML = '<div class="fejlboks">Skriv både ordet og en forklaring.</div>'; return; }
      try {
        const [ny] = await api('tips', { method: 'POST', body: { titel: navn, tekst } });
        if (!paaOpskrift) { lukArk(); toast('Gemt'); Hjaelper.glad(`Gemt! Nu kan man trykke på «${navn}» i opskrifter, hvor ordet står.`); return; }
        S.tips.push(ny);
        kendteBegreber = begreberAf(S.tips);
        lukArk(); tegnTrin();
        const findes = trinAf(S.r).some(t => [t.t, ...t.del].some(x => medBegreber(x, kendteBegreber.filter(b => b.id === ny.id)).includes('data-h')));
        Hjaelper.glad(findes ? `Gemt! Nu kan man trykke på «${navn}» i opskriften.` : `Gemt! Ordet «${navn}» står ikke i trinene, så der er ikke noget link endnu.`);
        toast('Gemt');
      } catch (err) { console.error(err); $('#arkfejl').innerHTML = '<div class="fejlboks">Det blev ikke gemt. Tjek internettet, og prøv igen.</div>'; }
    });
    $('#b_navn').focus();
  },
  lukArk,
  rkNy(el) {
    const rk = el.closest('.rk'), ed = rk.closest('.ed');
    if (ed.dataset.ed === 'ing') return rkIndsaet(ed, rk, { art: 'ing' });
    if (el.dataset.v === 'del') rkIndsaet(ed, rkGruppeSlut(rk), { niv: 1 });
    else rkIndsaet(ed, rkGruppeSlut(rk), { niv: 0 });
  },
  rkSkift(el) { // en ingrediens eller et trin med tekst får en overskrift over sig. Ellers skifter linjen mellem ingrediens (trin) og overskrift.
    const rk = el.closest('.rk'), ed = rk.closest('.ed'), over = rk.dataset.art === 'over', tekst = rkFelt(rk).value;
    if (!over && tekst.trim()) return rkIndsaet(ed, rk, { art: 'over' }, true, true);
    const ny = rkIndsaet(ed, rk, over ? (ed.dataset.ed === 'trin' ? { niv: 0, tekst } : { art: 'ing', tekst }) : { art: 'over', tekst }, false);
    rk.remove(); rkVokser(rkFelt(ny)); rkFokus(ny);
  },
  async rkFjern(el) {
    const rk = el.closest('.rk'), ed = rk.closest('.ed');
    const grp = [rk];
    if (rk.dataset.niv === '0') for (let x = rk.nextElementSibling; x && x.dataset.niv === '1'; x = x.nextElementSibling) grp.push(x);
    if (grp.slice(1).some(x => rkFelt(x).value.trim()) && !await bekraeft('Vil du fjerne trinnet og dets deltrin?', 'Fjern')) return;
    const naboe = grp[grp.length - 1].nextElementSibling || rk.previousElementSibling;
    grp.forEach(x => x.remove());
    if (!ed.querySelector('.rk')) rkIndsaet(ed, null, ed.dataset.ed === 'ing' ? { art: 'ing' } : { niv: 0 }, false);
    else if (naboe) rkFokus(naboe);
  },
  print() { window.print(); },
  // Ryd, Fortryd og Sæt ind under et skrivefelt (feltKnapper). Ingen af dem sætter fokus i feltet, så tastaturet ikke springer frem.
  rydFelt(el) {
    const felt = $('#' + el.dataset.v);
    if (!felt.value) return;
    feltHusk(felt); felt.value = ''; felt.dispatchEvent(new Event('input', { bubbles: true }));
    toast('Feltet er ryddet');
  },
  fortrydRyd(el) { // sætter teksten fra før «Ryd» eller «Sæt ind» tilbage
    const felt = $('#' + el.dataset.v);
    if (rydFoer[felt.id] != null) { felt.value = rydFoer[felt.id]; delete rydFoer[felt.id]; felt.dispatchEvent(new Event('input', { bubbles: true })); toast('Fortrudt'); }
    el.disabled = true;
  },
  async saetInd(el) { // lægger det kopierede sidst i feltet på en ny linje
    const felt = $('#' + el.dataset.v), t = await laesUdklip();
    if (t === null) { fejlbesked('Appen må ikke læse udklipsholderen. Hold fingeren i feltet, og vælg «Sæt ind».'); return; }
    if (!t) { fejlbesked('Der er ikke noget i udklipsholderen. Kopiér teksten først, og tryk så på «Sæt ind».'); return; }
    const foer = felt.value, mellem = foer && !foer.endsWith('\n') ? '\n' : '';
    feltHusk(felt); felt.value = foer + mellem + t + '\n';
    felt.dispatchEvent(new Event('input', { bubbles: true }));
    felt.scrollTop = felt.scrollHeight; toast('Sat ind');
  }
};
document.addEventListener('input', e => { // teksten i felter med data-husk huskes, også hvis appen lukkes eller opdateres
  if (e.target.dataset && e.target.dataset.husk) lager.gem(e.target.dataset.husk, e.target.value);
});
function markerKat() { document.querySelectorAll('.katvalg .chip').forEach(c => { const f = $('#f_' + (c.dataset.f || 'kategori')); c.classList.toggle('valgt', !!f && c.dataset.v.toLowerCase() === f.value.trim().toLowerCase()); }); }
document.addEventListener('input', e => { if (e.target.id === 'f_kategori' || e.target.id === 'f_koekken') markerKat(); });
document.addEventListener('change', e => {
  if (e.target.matches('select[data-hs]') && H[e.target.dataset.hs]) H[e.target.dataset.hs](e.target);
  if (e.target.id === 'maks') saetMaks(e.target.value);
  if (e.target.id === 'udenkryd') { lager.gem('udenKrydderier', e.target.checked); Madplan.hjemmeAendret(); }
  if (e.target.id === 'portinp') { S.port = Math.max(1, Math.min(50, Math.round(Number(e.target.value)) || S.r.portioner || 4)); portValg[S.r.id] = S.port; tegnIng(); }
});
// ---------- Tastatur (Mac, og iPad med tastatur) ----------
// Escape lukker det øverste: menu, vindue, forklaring, Grydelil. / eller ⌘K søger. ⌘1–5 (eller ⌥1–5 i browseren) går til de fem steder.
// Trin for trin: → eller mellemrum er Næste, ← er Tilbage.
const skriverNu = el => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const STEDER = ['#/opskrifter', '#/tips', '#/forslag/madplan', '#/profil'];
function fokusSoeg(forsoeg = 0) {
  const s = $('#soeg');
  if (s) { s.focus(); s.select(); return; }
  if (forsoeg === 0 && !/^#\/(opskrifter|tips)$/.test(location.hash)) location.hash = /^#\/tips/.test(location.hash) ? '#/tips' : '#/opskrifter';
  if (forsoeg < 30) setTimeout(() => fokusSoeg(forsoeg + 1), 100);
}
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.isComposing) return;
  const mod = e.metaKey || e.ctrlKey, el = document.activeElement;
  if (e.key === 'Escape') {
    const a = $('#ark');
    if (a) { e.preventDefault(); const bag = a.querySelector('.ark-bag'); if (bag) bag.click(); else lukArk(); return; }
    if (window.Hjaelper && Hjaelper.luk && Hjaelper.luk()) return;
    if (skriverNu(el) && !(el.type === 'search' && el.value)) el.blur();
    return;
  }
  if (e.key === 'Tab' && $('#ark')) { // Tab bliver i vinduet
    const f = [...$('#ark').querySelectorAll('.ark-kort a[href], .ark-kort button:not(:disabled), .ark-kort input:not([type=hidden]):not(:disabled), .ark-kort select, .ark-kort textarea')].filter(x => x.offsetParent);
    if (!f.length) return;
    const i = f.indexOf(el);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    return;
  }
  if ($('#ark')) return;
  if ((mod && !e.altKey && e.key.toLowerCase() === 'k') || (e.key === '/' && !mod && !e.altKey && !skriverNu(el))) { e.preventDefault(); fokusSoeg(); return; }
  const nr = /^Digit[1-5]$/.test(e.code) ? Number(e.code.slice(5)) : 0;
  if (nr && !e.shiftKey && ((mod && !e.altKey) || (e.altKey && !mod)) && document.body.dataset.side !== 'lav') { e.preventDefault(); location.hash = STEDER[nr - 1]; return; }
  if (document.body.dataset.side === 'lav' && !mod && !e.altKey && !skriverNu(el)) {
    const paaKnap = el && el.matches && el.matches('button, a[href], summary, label');
    if (e.key === 'ArrowRight' || (e.key === ' ' && !paaKnap)) { const k = $('.lav-bund .hoved'); if (k) { e.preventDefault(); k.click(); } }
    else if (e.key === 'ArrowLeft') { const k = $('.lav-bund [data-v="-1"]'); if (k && !k.disabled) { e.preventDefault(); k.click(); } }
  }
});
document.addEventListener('click', async e => {
  const fr = e.target.closest('a.tf-frem[href]'), tb = !fr && e.target.closest('a.tf-tilbage[href]');
  if (fr && !e.defaultPrevented) { // Frem: til den side, man senest gik tilbage fra
    fremStak.pop(); knap = { hash: fr.hash || '#/', retning: 'frem' };
    if (spor[sporNu + 1] === knap.hash) { e.preventDefault(); history.forward(); }
    return;
  }
  if (tb && !e.defaultPrevented) { // Tilbage: ét niveau op, som knappens eget link siger. Siden, man går fra, huskes til Frem.
    fremStak.push(location.hash || '#/'); knap = { hash: tb.hash || '#/', retning: 'tilbage' };
    if (spor[sporNu - 1] === knap.hash) { e.preventDefault(); history.back(); } // lige den side, man kom fra: historikken holdes pæn
    return;
  }
  const el = e.target.closest('[data-h]');
  if (!el) return;
  const f = H[el.dataset.h];
  if (!f) return;
  try { await f(el, e); }
  catch (err) { console.error(err); fejlbesked(err instanceof TypeError && /fetch|load|network/i.test(err.message) ? 'Der er ikke forbindelse til internettet. Tjek det, og tryk på knappen igen.' : 'Noget gik galt, og det blev ikke gemt. Tryk på knappen igen.'); }
});

// Notesbogens linjer: et net à 32 px, der starter, hvor indholdet i <main> starter. Så står alle rækker, felter og knapper på linjerne.
let rasterTimer;
function rasterIgen() {
  cancelAnimationFrame(rasterTimer);
  rasterTimer = requestAnimationFrame(() => {
    const main = document.querySelector('main'), rod = document.documentElement.style, R = RAEKKE();
    const m = main.getBoundingClientRect(), cs = getComputedStyle(main), y = m.top + scrollY + parseFloat(cs.paddingTop);
    rod.setProperty('--raster', (((Math.round(y) % R) + R) % R) + 'px');
    rod.setProperty('--kol-x', (m.left + scrollX + parseFloat(cs.paddingLeft)) + 'px'); // kolonnens venstre kant: den røde margen følger den
  });
}
new MutationObserver(rasterIgen).observe(app, { childList: true, subtree: true });
addEventListener('resize', rasterIgen);
if (window.ResizeObserver) { const ro = new ResizeObserver(rasterIgen); ['main', '#nav', '#ure'].forEach(q => ro.observe(document.querySelector(q))); }
if (document.fonts) document.fonts.ready.then(rasterIgen);
// Tryk-animation: glansen starter, hvor fingeren rammer
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('.tf-del, .knap, .tilbage, .rund, .rk-knap, .kort, .fane'); // en halvdel af pillen reagerer for sig
  if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
  if (el.classList.contains('tf-del')) return; // pillens runde dele trykkes ind (CSS), de får ikke en glans
  if (el.classList.contains('kort')) { // et kort glimter kun, når selve kortet er knappen. Et felt, en knap eller tom flade inde i det gør ikke.
    const inde = e.target.closest('button, a, input, select, textarea, label, summary, [data-h]');
    if (!(el.matches('a, button, [data-h]') ? inde === el : !!inde && inde.matches('.op-link') && el.contains(inde))) return;
  }
  const r = el.getBoundingClientRect();
  el.style.setProperty('--rx', (e.clientX - r.left) + 'px'); el.style.setProperty('--ry', (e.clientY - r.top) + 'px');
  el.classList.remove('tryk'); void el.offsetWidth; el.classList.add('tryk');
  el.addEventListener('animationend', ev => { if (ev.animationName === 'glans') el.classList.remove('tryk'); }, { once: true });
}, { passive: true });
// ---------- Tryk-område på mindst 48 px (kun touch) ----------
// Små knapper og felter (32 px) kan ikke gøres større uden at flytte rækkerne, så et tryk op til (48 − højde) / 2 over eller under dem rammer dem alligevel.
// Kun lodret, og kun hvis trykket ikke ligger på noget andet, så to naboer aldrig deler et tryk-område. Med mus og tastatur ændres intet.
const Tryk = {
  get MIN() { return TRYK_TOUCH(); },
  KAND: 'a[href], button, [role=button], select, input:not([type=hidden]):not([type=checkbox]):not([type=radio])',
  AKTIV: 'a[href], button, input, select, textarea, label, summary, [role=button]',
  find(x, y) {
    let bedst = null, afst = Infinity, lige = false;
    const MIN = Tryk.MIN; // læses én gang pr. tryk, ikke pr. element
    for (const el of document.querySelectorAll(Tryk.KAND)) {
      if (el.classList.contains('plads') || el.disabled || (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true }))) continue;
      const r = el.getBoundingClientRect();
      if (r.height >= MIN || r.width === 0 || x < r.left || x > r.right) continue;
      const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      if (d <= 0 || d > (MIN - r.height) / 2) continue;
      if (d < afst) { bedst = el; afst = d; lige = false; } else if (d === afst) lige = true;
    }
    return lige ? null : bedst;
  }
};
document.addEventListener('click', e => {
  if (!e.isTrusted || e.detail === 0 || !matchMedia('(pointer: coarse)').matches) return;
  if (e.target.closest && e.target.closest(Tryk.AKTIV)) return;
  const m = Tryk.find(e.clientX, e.clientY);
  if (!m) return;
  e.preventDefault(); e.stopPropagation();
  if (m.matches('input, select')) m.focus(); else m.click();
}, true);
// Indlæsningsskærmen (index.html) skjules, når startsiden er tegnet og skrifterne er klar. Har enheden ikke gemt placeringer før, venter den også på dem fra Supabase,
// så felterne ikke hopper på plads. Højst 3 sekunders ekstra ventetid.
document.addEventListener('DOMContentLoaded', () => {
  (window.CssKlar || Promise.resolve()) // style.css er ikke blokerende (index.html): appen starter, når den er hentet, så målene kan læses
    .then(() => Konti.start()) // login med Google kommer tilbage hertil (?code=), og en besked fra før genindlæsningen vises
    .then(() => Profil.start()) // navn, ikon, rolle, husstande og indstillinger for den aktive konto (højst 3 sekunders ventetid)
    .then(() => { Hjaelper.start(); return route(); })
    .then(() => { Om.tjekVilkaar(); }) // nye vilkår: voksne accepterer (fase 9)
    .then(() => Promise.race([Promise.all([lager.hent('objekter', null) ? 0 : Tilpas.klar(), document.fonts && document.fonts.ready]), new Promise(r => setTimeout(r, 3000))]))
    .then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
    .then(() => window.Indlaes && Indlaes.skjul());
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js?v=' + (window.KOGEBOG ? KOGEBOG.version : '')).catch(() => {});

// Genindlæs-knappen foroven: tømmer den gemte kopi og henter siden forfra, så et nyt push ses uden at lukke appen
async function genindlaes() {
  try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (err) { /* ingen gemt kopi */ }
  try { if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch (err) { /* ingen service worker */ }
  location.reload();
}
document.addEventListener('click', e => { if (e.target.closest('#genstart')) genindlaes(); });
// «Opdater appen» (profiler fase 7): står appen åben med en gammel version (fx fra hjemmeskærmen), får man besked, når der er en ny.
// Versionen læses i index.html, som er det eneste sted, den står. Tjekkes, når appen kommer frem igen, højst hvert 5. minut.
let versionTjekket = 0;
async function tjekVersion() {
  if (document.hidden || !window.KOGEBOG || Date.now() - versionTjekket < 300000) return;
  versionTjekket = Date.now();
  try {
    const m = (await (await fetch('index.html', { cache: 'no-store' })).text()).match(/version: '([^']+)'/);
    if (m && m[1] !== KOGEBOG.version) toast('Der er en ny version af appen.', { staa: true, handling: ['Opdater appen', genindlaes] });
  } catch (err) { /* uden net: prøv næste gang */ }
}
document.addEventListener('visibilitychange', tjekVersion);
setTimeout(tjekVersion, 5000);
