// Blød regel (opdatering 5): layoutmotoren. Slået til for alle fra 2.54.0 (valg 13). Der er ingen anden vej.
// Motoren lægger alt i <main> og i arket på 8 px-gitteret (valg 3), så det ikke afhænger af, at nogen husker en klasse:
// - kasser (kort, felter, knapper, rækker) får top og højde i hele trin (8 px), regnet fra linjerne
// - fri tekst (uden for kasser) får luft over sig (0-31 px), så grundlinjen står på linjen. Grundlinjen måles pr. skrift, størrelse og linjehøjde (rod A), den antages ikke
// - elementet efter fri tekst starter på næste hele trin (det lægger sig selv)
// - i en række får kasserne en bredde i hele trin, så den næste starter på et trin
// Margener bliver til Mellemrum-elementer (valg 5): intet har afstand af sig selv, al luft er et element, som Designer kan se.
// Hvert element, motoren lægger, får en nøgle (data-bn) ud fra sidens sti og placering, eller data-tpid (valg 2: opt-out, ikke en hvidliste).
// Indmaden i knapper, links, felter og tekst er dele af elementet. Andet, der er en del af et element, markeres data-del.
// Motoren måler samlet og skriver samlet (to-tre layoutberegninger pr. kørsel), så siden ikke bliver træg.
const Blod = (() => {
  document.documentElement.classList.add('blod');
  const MR = [8, 16, 24, 32, 48, 64]; // mellemrummets størrelser
  const css = v => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(v)) || 0;
  const mod = (a, m) => ((a % m) + m) % m;
  const op = (v, m) => { const r = mod(v, m); return r < .5 || r > m - .5 ? Math.round(v / m) * m : Math.ceil(v / m) * m; }; // op til næste hele trin (en halv px er støj)
  const SKIP = 'script, style, template, br, wbr, .rk-pil, #gitter, #tp-pladser, .tp-ark, #toast, #hjaelper, #hjaelper-vis, .h-boble';
  const KONTROL = 'a, button, input, select, textarea, summary, img, svg, canvas, video, iframe, table, [role=button], [role=link], .knap, .chip, .rund, .fane, .tilbage, .kontakt, .stepper, .avatar, .hik, .trist, .ok-m'; // en tæller (− 1 +) er én kasse: dens knapper står, hvor CSS lægger dem
  const pyntet = cs => cs.backgroundImage !== 'none' || !/^(transparent|rgba\(.*,\s*0\))$/.test(cs.backgroundColor) || parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderBottomWidth) > 0 || cs.boxShadow !== 'none';
  const pseudo = el => { for (const p of ['::before', '::after']) { const c = getComputedStyle(el, p); if (c.content !== 'none' && c.position === 'absolute' && pyntet(c) && parseFloat(c.width) >= el.offsetWidth * .8) return true; } return false; }; // en flade tegnet med ::before (fx mærker)
  const tekstNoder = el => [...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim());
  const ude = cs => cs.position === 'absolute' || cs.position === 'fixed';
  // Hvilken slags element: kol (beholder, der lægges indeni), boks (pyntet beholder, fx et kort: på trin og lagt indeni), tekst, kasse eller raekke (børnene står side om side). null: ikke i flowet.
  let husk = new WeakMap(), nyeNoder = true; // slags pr. element: gemmes, til siden får nye elementer eller ny bredde
  function slags(el, cs) { let v = husk.get(el); if (v === undefined) { v = slags0(el, cs); husk.set(el, v); } return v; }
  const ruller = cs => /auto|scroll/.test(cs.overflowX) && /flex/.test(cs.display) && !/column/.test(cs.flexDirection) && cs.flexWrap === 'nowrap';
  function slags0(el, cs) {
    if (el.matches(SKIP) || cs.display === 'none' || ude(cs) || !el.getClientRects().length) return null;
    if (el.classList.contains('mellemrum') || el.classList.contains('plads') || el.matches(KONTROL)) return 'kasse';
    if (ruller(cs)) return 'kasse'; // en række, der ruller vandret: indholdet flyttes af rulningen, så motoren lægger rækken som én kasse (børnene får stadig nøgler)
    const enKol = /grid/.test(cs.display) && cs.gridTemplateColumns.trim().split(/\s+/).length === 1; // et gitter med én kolonne er en lodret liste
    if (/flex|grid/.test(cs.display) && tekstNoder(el)) return pyntet(cs) || pseudo(el) ? 'kasse' : 'tekst'; // ord direkte i en flex-boks: en tekstblok
    if (/flex|grid/.test(cs.display)) return ((/flex/.test(cs.display) && /column/.test(cs.flexDirection)) || enKol) && !tekstNoder(el) ? (pyntet(cs) ? 'boks' : 'kol') : 'raekke';
    if (/^inline/.test(cs.display)) return 'kasse';
    const b = [...el.children].filter(c => !c.matches(SKIP));
    const tekst = tekstNoder(el) || (b.length && b.every(c => /^inline/.test(getComputedStyle(c).display) || c.matches('svg, img'))); // kun ord og ikoner: en tekstblok
    if (tekst || !b.length) return pyntet(cs) || !tekst || pseudo(el) ? 'kasse' : 'tekst';
    return pyntet(cs) ? 'boks' : 'kol';
  }
  // Grundlinjen pr. skrift: afstanden fra toppen af en linje til grundlinjen, målt i et usynligt felt uden for siden
  let maal = null; const base = {};
  function grundlinje(cs) {
    const k = cs.fontFamily + '|' + cs.fontSize + '|' + cs.lineHeight + '|' + cs.fontWeight;
    if (base[k] !== undefined) return base[k];
    if (!maal) { maal = document.createElement('div'); maal.setAttribute('aria-hidden', 'true'); maal.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;pointer-events:none'; document.documentElement.append(maal); }
    const d = document.createElement('div'); d.style.cssText = `font-family:${cs.fontFamily};font-size:${cs.fontSize};line-height:${cs.lineHeight};font-weight:${cs.fontWeight};white-space:nowrap;margin:0;padding:0`;
    d.innerHTML = 'Hg<span style="display:inline-block;width:0;height:0"></span>'; maal.append(d);
    base[k] = d.lastChild.getBoundingClientRect().top - d.getBoundingClientRect().top; d.remove();
    return base[k];
  }
  // Nøgler ud fra placeringen: fra nærmeste anker (data-tpid eller id) ned til elementet, med klasse og nummer blandt søskende af samme slags
  const sideNavn = () => (location.hash || '#/').replace(/^#\/?/, '').split('/').filter(Boolean).map(s => /\d/.test(s) ? ':id' : s).join('/') || 'forside'; // samme regel som i tilpas.js
  const tael = x => !x.classList.contains('mellemrum') && !x.classList.contains('plads');
  const slugA = t => String(t || '').toLowerCase().replace(/[^a-zæøå]+/g, '-').replace(/^-|-$/g, '');
  const INDHOLD = () => (typeof Tilpas !== 'undefined' && Tilpas.INDHOLD) || '[data-tpdata]';
  // En liste af data (fx opskriftskort): ens søskende, der viser data. De deler én nøgle (skabelonen) og flyttes som listen (valg 11).
  let listeHusk = new WeakMap(); // pr. kørsel: svaret pr. element
  const iListe = (x, s, p) => {
    if (!p) return false; let v = listeHusk.get(x); if (v !== undefined) return v;
    v = [...p.children].some(y => y !== x && tael(y) && sig(y) === s) && (x.matches(INDHOLD()) || !!x.querySelector(INDHOLD()));
    listeHusk.set(x, v); return v;
  };
  const sig = x => x.tagName.toLowerCase() + (x.classList[0] && !/^(tp-|valgt|aaben|paa)/.test(x.classList[0]) ? '.' + x.classList[0] : '');
  function sti(el) {
    const dele = [];
    for (let x = el; x && x.id !== 'app' && x !== document.body; x = x.parentElement) {
      if (x !== el && x.dataset.tpid) { dele.unshift(x.dataset.tpid); return dele.join('>'); }
      if (x.classList.contains('ark-kort')) { const h = x.querySelector('h2, h3'); dele.unshift('vindue:' + (slugA(h && (h.dataset.orgtekst || h.textContent)) || 'vindue')); return dele.join('>'); } // et popupvindue: samme vindue har samme nøgler på alle sider
      if (x !== el && x.id && /^[a-zæøå][\w-]*$/i.test(x.id)) { dele.unshift('#' + x.id); return dele.join('>'); }
      const s = sig(x), p = x.parentElement;
      if (iListe(x, s, p)) { if (x === el) el.dataset.bnl = ''; dele.unshift(s + ':*'); continue; } // et element i en liste af data: skabelonens nøgle
      if (x === el) delete el.dataset.bnl;
      const n = p ? [...p.children].filter(y => tael(y) && sig(y) === s).indexOf(x) : 0;
      dele.unshift(s + (n > 0 ? ':' + n : ''));
    }
    return sideNavn() + '|' + dele.join('>');
  }
  const UI = () => (typeof Tilpas !== 'undefined' && Tilpas.UI) || '.tp-ark';
  function noegle(el, side) {
    if (el.dataset.del !== undefined || el.classList.contains('plads') || el.closest(UI())) { delete el.dataset.bn; return; } // Designers egne vinduer og knapper. Data får en nøgle (fase 3): plads og stil kan ændres, indholdet ikke
    let k;
    if (el.classList.contains('mellemrum')) { let n = el.nextElementSibling; while (n && n.classList.contains('plads')) n = n.nextElementSibling; if (!n) return; k = 'mr:' + (n.dataset.tpid || sti(n)); } // mellemrummet hører til elementet efter det
    else k = el.dataset.tpid || sti(el); // i en liste deler elementerne skabelonens data-tpid
    if (el.dataset.bn !== k) { el.dataset.bn = k; nyBn = true; }
  }
  let nyBn = false; // nye nøgler: Designer skal se dem (data-flyt sættes i tilpas.js)
  // Margener bliver til mellemrum (én gang pr. element). Flex lægger margener sammen, blok tager den største.
  function mellemrum(beh, born, csB) {
    const flex = /flex/.test(csB.display); let forrige = 0;
    for (const x of born) {
      if (x.dataset.b !== undefined) { forrige = 0; continue; }
      const cs = getComputedStyle(x), mt = Math.max(0, parseFloat(cs.marginTop) || 0), mb = Math.max(0, parseFloat(cs.marginBottom) || 0);
      const v = flex ? forrige + mt : Math.max(forrige, mt);
      x._mr = v < 4 ? 0 : MR.reduce((b, m) => Math.abs(m - v) < Math.abs(b - v) ? m : b, MR[0]);
      forrige = mb;
    }
  }
  // Indre radius (valg 8): et hjørne, der står i et hjørne af sin ramme (nærmere end rammens dobbelte radius), får rammens radius minus afstanden (mindst halvdelen af rammens og mindst 8 px), så de deler midtpunkt. Andre hjørner beholder deres egen.
  // En knap får samme radius på alle hjørner (den skal være symmetrisk). Piller og cirkler, der ikke er knapper (kontakter, chips, runde knapper), beholder deres form. Rammen er nærmeste pyntede forfader med radius.
  const HJ = ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'], HJCSS = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius'];
  function radier() {
    for (const x of document.querySelectorAll('[data-brad]')) { HJCSS.forEach(k => x.style.removeProperty(k)); delete x.dataset.brad; } // motorens egne radier ryddes først
    const ramme = new Map();
    for (const rod of roedder()) for (const el of rod.querySelectorAll('*')) {
      if (el.matches(SKIP) || el.closest('.glidboble, .rk-pil, .mellemrum')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || /fixed|sticky/.test(cs.position) || !(pyntet(cs) || /^(IMG|PICTURE|VIDEO|CANVAS)$/.test(el.tagName))) continue;
      const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
      let f = el.parentElement, F = null; while (f && !F) { F = ramme.get(f); f = f.parentElement; }
      const halv = Math.min(r.width, r.height) / 2;
      let rad = HJ.map(k => Math.min(parseFloat(cs['border' + k + 'Radius']) || 0, halv));
      const knap = el.matches('.knap, a.knap'), pille = Math.min(...rad) >= halv - 1;
      if (F && (knap || !pille)) {
        const [R, RR] = F, dl = r.left - R.left, dr = R.right - r.right, dt = r.top - R.top, db = R.bottom - r.bottom;
        const ny = [[dl, dt], [dr, dt], [dl, db], [dr, db]].map(([dx, dy], i) => { const g = Math.max(dx, dy); return dx > -.5 && dy > -.5 && RR[i] > .5 && g < 2 * RR[i] - .5 ? Math.max(8, RR[i] / 2, RR[i] - g) : null; /* video 2: koncentrisk, men aldrig under halvdelen af rammens radius, og op til dobbelt afstand, derefter sin egen */ });
        if (ny.some(v => v !== null)) {
          const v = knap ? HJ.map(() => Math.min(...ny.filter(x => x !== null))) : ny.map((x, i) => x === null ? rad[i] : x);
          if (v.some((x, i) => Math.abs(Math.min(x, halv) - rad[i]) > .5)) { v.forEach((x, i) => el.style.setProperty(HJCSS[i], x + 'px')); el.dataset.brad = ''; rad = v.map(x => Math.min(x, halv)); }
        }
      }
      if (rad.some(x => x > .5)) ramme.set(el, [r, rad]);
    }
  }
  // Én kørsel: 1) nye elementer: margener aflæses og bliver til mellemrum, 2) motorens egne mål ryddes, 3) alt måles, 4) alt skrives
  let iGang = false; const set = new WeakSet(); // elementer, der er tjekket for forskydninger
  function laeg() {
    if ((typeof Tilpas !== 'undefined' && Tilpas.traek && Tilpas.traek())) return; // mens et felt trækkes i Designer, står siden stille (den lægges igen, når feltet slippes)
    const t0 = performance.now(); iGang = true; listeHusk = new WeakMap();
    // et eftersyn uden at rydde: det, modellen ikke forudså, rettes med det, der mangler
    nyBn = false;
    try { laeg0(); for (let i = 0; i < 6 && laeg0(true); i++); radier(); } finally { vagt.takeRecords(); iGang = false; document.documentElement.classList.remove('b-maaler'); } // eftersyn, til intet ændres (Safari lægger kasser om i flere trin og har brug for flere end to)
    if (nyBn && typeof Tilpas !== 'undefined' && Tilpas.igen) Tilpas.igen();
    if (typeof Raekke !== 'undefined') Raekke.igen(); // pilene følger rækkerne, når motoren har flyttet dem
    if (typeof Glid !== 'undefined') Glid.alle(document, false); // og glasmarkeringen følger det valgte, som motoren kan have flyttet (uden straks: en boble, der er ved at glide, glider videre)
    sidst = performance.now() - t0; antal++;
  }
  let sidst = 0, antal = 0, tider = [];
  function roedder() {
    const r = [document.getElementById('app')], a = document.querySelector('#ark .ark-kort');
    if (a) r.push(a);
    return r.filter(Boolean);
  }
  function laeg0(efter) {
    const nye0 = !efter && nyeNoder; if (!efter) nyeNoder = false;
    if (nye0) husk = new WeakMap();
    const side = sideNavn();
    // 1) nye elementer i kol-beholdere: aflæs margener (én læsning), indsæt mellemrum (én skrivning)
    const nye = [];
    const find = (beh, csB) => {
      const born = flad(beh);
      if (/grid/.test(csB.display)) return born.forEach(x => { const cs = getComputedStyle(x), s = slags(x, cs); if (s === 'kol' || s === 'boks') find(x, cs); }); // i et gitter bliver margener og afstand, hvor de er
      const nyeHer = born.filter(x => x.dataset.b === undefined && !x.classList.contains('mellemrum'));
      if (nyeHer.length) { mellemrum(beh, born, csB); nye.push(...nyeHer); }
      for (const x of born) { const cs = getComputedStyle(x), s = slags(x, cs); if (s === 'kol' || s === 'boks') find(x, cs); else if (s === 'raekke') [...x.children].forEach(c => { const cc = getComputedStyle(c), sc = slags(c, cc); if (sc === 'kol' || sc === 'boks') find(c, cc); }); }
    };
    // mellemrum, hvis element er fjernet, går med
    document.querySelectorAll('#app .mellemrum, #ark .mellemrum').forEach(m => { const n = m.nextElementSibling; if (!n || n.classList.contains('mellemrum')) m.remove(); });
    if (nye0) roedder().forEach(r => find(r, getComputedStyle(r)));
    // håndsatte forskydninger (position: relative med top) fjernes på alt nyt, så intet står ved siden af sin plads
    const flyttede = [];
    // en pyntet beholder (kort, kapsel, søgeblok) får kant + polstring i hele trin foroven og til venstre, så indholdet starter på et trin
    const pol = [], gap = [];
    if (nye0) for (const r of roedder()) for (const x of r.querySelectorAll('*')) {
      if (set.has(x)) continue; set.add(x);
      const cs = getComputedStyle(x); if (cs.position === 'relative' && parseFloat(cs.top)) flyttede.push(x);
      if (x.children.length && !/^inline$|contents|none/.test(cs.display) && !x.matches('a, button, svg, .knap, .chip, .rund, .tilbage, .fane') && pyntet(cs)) {
        const bt = parseFloat(cs.borderTopWidth), pt = parseFloat(cs.paddingTop), bl = parseFloat(cs.borderLeftWidth), pl = parseFloat(cs.paddingLeft), T = 8;
        const br = parseFloat(cs.borderRightWidth), pr = parseFloat(cs.paddingRight), nt = op(bt + pt, T) - bt, nl = op(bl + pl, T) - bl, nr = op(br + pr, T) - br; // også højre: det, der står ude til højre, starter på et trin
        if (Math.abs(nt - pt) > .25 || Math.abs(nl - pl) > .25 || Math.abs(nr - pr) > .25) pol.push([x, nt, nl, nr]);
      }
      if (/flex|grid/.test(cs.display)) { // afstand mellem børnene i hele trin
        const g8 = v => { v = parseFloat(v) || 0; return v ? Math.max(8, Math.round(v / 8) * 8) : 0; }, cg = parseFloat(cs.columnGap) || 0, rg = parseFloat(cs.rowGap) || 0;
        if (g8(cg) !== cg || g8(rg) !== rg) gap.push([x, g8(rg), g8(cg)]);
      }
    }
    flyttede.forEach(x => { x.dataset.btop = ''; });
    gap.forEach(([x, r, c]) => { x.dataset.bgap = ''; x.style.setProperty('--b-gap', r + 'px ' + c + 'px'); });
    pol.forEach(([x, t, l, r]) => { x.dataset.bpol = ''; x.style.setProperty('--b-pt', t + 'px'); x.style.setProperty('--b-pl', l + 'px'); x.style.setProperty('--b-pr', r + 'px'); });
    for (const x of nye) {
      if (x._mr) {
        const m = document.createElement('div'); m.className = 'mellemrum'; m.setAttribute('aria-hidden', 'true'); m.dataset.m = m.dataset.m0 = x._mr; m.style.setProperty('--mr', x._mr + 'px'); m.dataset.b = ''; x.before(m);
        noegle(m, side); const v = typeof Tilpas !== 'undefined' && Tilpas.mrAf ? Tilpas.mrAf(m.dataset.bn) : null; // størrelsen, der er valgt i Designer (fase 3)
        if (v !== null && v !== undefined) { m.dataset.m = v; m.style.setProperty('--mr', v + 'px'); }
      }
      x.dataset.b = ''; delete x._mr;
    }
    const t1 = performance.now();
    // 2) ryd motorens mål
    if (!efter) document.querySelectorAll('[data-bop], [data-bh], [data-bw], [data-bra]').forEach(x => { delete x.dataset.bop; delete x.dataset.bh; delete x.dataset.bw; delete x.dataset.bra; x.style.removeProperty('--b-op'); x.style.removeProperty('--b-h'); x.style.removeProperty('--b-w'); });
    if (nye0) husk = new WeakMap(); const t2 = performance.now();
    // 3) mål og regn: y er positionen nu, S er det, der er lagt til over elementet i denne kørsel
    document.documentElement.classList.add('b-maaler'); // mål uden hover- og trykskalering (ellers voksede en knap, man holdt musen over, ved hver kørsel)
    const skriv = [], l0 = css('--l0'), R = css('--raekke') || 32, T = css('--trin') || 8;
    const main = document.getElementById('app'), mr = main.getBoundingClientRect(), mcs = getComputedStyle(main);
    const top0 = mr.top + scrollY + parseFloat(mcs.paddingTop) + parseFloat(mcs.borderTopWidth);
    const egenM = (x, cs) => x.tagName === 'LEGEND' ? (x.dataset.bop !== undefined ? parseFloat(cs.paddingTop) || 0 : 0) : x.dataset.bop !== undefined ? parseFloat(cs.marginTop) || 0 : x.dataset.b === undefined ? parseFloat(cs.marginTop) || 0 : 0; // margen, der ikke er blevet til et mellemrum (fx i et gitter), eller motorens egen fra sidst. En legend flyttes med polstring (Safari ser bort fra dens margen)
    const ret = (d, m, cur) => efter && d > m / 2 && cur - (m - d) >= 0 ? d - m : d; // i eftersynet må luften også blive mindre
    const ty = x => { const t = x.style.translate; return t ? parseFloat(t.split(' ')[1]) || 0 : 0; }; // Designers gamle forskydning tælles ikke med
    // En række: børnene står side om side. Hvert barn får top på et trin (det, der var centreret, lægges på nærmeste trin), højde i hele trin og en bredde i hele trin, så det næste starter på et trin.
    const rad = (x, cs, r, S, O, linje, fri) => {
      const grid = /grid/.test(cs.display), linjer = grid || cs.flexWrap !== 'nowrap', born = [...x.children].map(c => [c, getComputedStyle(c)]).filter(([c, cc]) => slags(c, cc));
      const rk = born.map(([c]) => c.getBoundingClientRect()), indTop = r.top + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop);
      // linjerne (i et gitter eller en ombrudt række) tages oppefra, og det, en linje vokser, skubber de næste ned.
      // En række, der ikke ombrydes, er én linje (2.56.0: før fik hvert barn sin egen, og en tæller blev lagt i trappe).
      const lin = [];
      const mt = born.map(([, cc]) => rk.length && parseFloat(cc.marginTop) || 0), kt = i => rk[i].top - mt[i]; // linjen findes ud fra kanten med margen (to ruder: listen har -16 px og står i samme linje som opskriften)
      born.map((b, i) => i).sort((a, b) => kt(a) - kt(b)).forEach(i => { const l = lin.find(L => !linjer || Math.abs(kt(L[0]) - kt(i)) < 2); if (l) l.push(i); else lin.push([i]); });
      let A = 0;
      for (const L of lin) {
        const top = linjer ? Math.min(...L.map(i => rk[i].top)) : indTop, SL = S + A;
        let gl = 0, ny = 0; // linjens nederste kant før og efter
        for (const i of L) {
          const [c, cc] = born[i], rc = rk[i], sc = slags(c, cc), off = rc.top - top;
          noegle(c, side); if (sc === 'kasse' && ruller(cc)) { noegleIndeni(c); rulBredder(c); }
          let d = 0, g = 0;
          if (sc === 'tekst' && fri) { // tekst i en række (fx «Vis hjælperen» ved en kontakt): grundlinjen på linjen
            const b = rc.top + scrollY - ty(c) + SL + parseFloat(cc.borderTopWidth) + parseFloat(cc.paddingTop) + grundlinje(cc);
            let dl = mod(linje - b, R); if (dl > R / 2 && off + dl - R >= 0) dl -= R;
            if (Math.abs(dl) > .25) { d = dl; skriv.push([c, 'ra', off + d]); }
          } else {
            const dd = mod(O - (rc.top + scrollY - ty(c) + SL), T), strakt = /stretch|normal/.test(cc.alignSelf === 'auto' ? cs.alignItems : cc.alignSelf) && rc.height >= r.height - 1;
            if (!strakt && dd > .25 && dd < T - .25) { d = dd; skriv.push([c, 'ra', off + d]); } // et udstrakt barn følger rækken
            if (sc === 'kol' || sc === 'boks') g = walk(c, SL + d, sc === 'kol' && fri && !pyntet(cc), O, linje); // en upyntet kolonne (fx opskriften i to ruder) har fri tekst på linjerne
            else if (sc === 'raekke') g = rad(c, cc, rc, SL + d, O, linje, fri && !pyntet(cc));
            if (sc !== 'kol') { const h = rc.height + g, hr = op(h, T); if (hr - h > .5 && !c.matches('svg, img')) { skriv.push([c, 'h', hr]); g += hr - h; } }
            const w = rc.width, wr = op(w, T);
            if (wr - w > .5 && cc.flexGrow !== '1' && !grid && !c.matches('svg, img')) skriv.push([c, 'w', wr]);
          }
          gl = Math.max(gl, rc.bottom); ny = Math.max(ny, rc.bottom + d + g);
        }
        A += Math.max(0, ny - gl);
      }
      return A; // rækken vokser med det, linjerne vokser
    };
    const walk = (beh, S, fri, O, linje) => { // returnerer, hvor meget beholderen vokser
      let acc = 0;
      for (const x of flad(beh)) {
        const cs = getComputedStyle(x), s = slags(x, cs);
        if (!s) { if (ude(cs) && x.closest('#app, #ark')) noegle(x, side); continue; }
        noegle(x, side);
        const r = x.getBoundingClientRect(), y = r.top + scrollY - ty(x) + S + acc;
        if (s === 'kol') { acc += walk(x, S + acc, fri, O, linje); continue; }
        if (s === 'tekst') noegleIndeni(x);
        if (s === 'kasse' && ruller(cs)) { noegleIndeni(x); rulBredder(x); } // også mærker og lister inde i en tekstblok kan vælges i Designer (fase 3)
        if (s === 'tekst' && fri) {
          const b = y + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop) + grundlinje(cs);
          const em = egenM(x, cs), d = ret(mod(linje - b, R), R, em);
          if (Math.abs(d) > .25 && Math.abs(d) < R - .25) { skriv.push([x, 'op', d + em]); acc += d; }
          continue;
        }
        const em = egenM(x, cs), d = ret(mod(O - y, T), T, em), dd = Math.abs(d) > .25 && Math.abs(d) < T - .25 ? d : 0;
        if (dd) skriv.push([x, 'op', dd + em]);
        let vokser = 0;
        if (s === 'raekke') vokser = rad(x, cs, r, S + acc + dd, O, linje, fri && !pyntet(cs));
        else if (s === 'boks') vokser = walk(x, S + acc + dd, false, O, linje); // et kort o.l.: indholdet lægges inden i
        const h = r.height + vokser, hr = op(h, T);
        if (hr - h > .5) skriv.push([x, 'h', hr]);
        acc += dd + (hr - r.height);
      }
      return acc;
    };
    const rulBredder = x => { for (const c of x.children) { const cc = getComputedStyle(c); if (!slags(c, cc) || c.matches('svg, img')) continue; const w = c.getBoundingClientRect().width, wr = op(w, T); if (wr - w > .5) skriv.push([c, 'w', wr]); } }; // i en rulle-række: hvert barn er hele trin bredt, så de står på gitteret side om side
    const noegleIndeni = x => { for (const c of x.children) { if (c.matches(SKIP) || c.matches('svg, img')) continue; const d = getComputedStyle(c).display; if (d !== 'inline' && d !== 'none' && d !== 'contents') noegle(c, side); noegleIndeni(c); } };
    const raster = mod(top0, R), linje = mod(raster + l0 - 1, R); // linjen ligger --l0 under rækkens top: grundlinjen står oven på den
    walk(main, 0, true, mod(top0, T), linje);
    const ark = document.querySelector('#ark .ark-kort');
    if (ark) { const ar = ark.getBoundingClientRect(), acs = getComputedStyle(ark); walk(ark, 0, false, mod(ar.top + scrollY + parseFloat(acs.borderTopWidth) + parseFloat(acs.paddingTop), T), 0); }
    document.querySelectorAll('#nav > *, #nav a, #nav button').forEach(x => noegle(x, side));
    document.documentElement.classList.remove('b-maaler');
    const t3 = performance.now();
    // 4) skriv (og tæl, hvad der faktisk ændres: eftersynet stopper, når intet ændres)
    let aendret = 0;
    const saet = (x, a, p, v) => { const g = x.dataset[a] !== undefined ? parseFloat(x.style.getPropertyValue(p)) : NaN; if (!(Math.abs(g - v) <= .25)) aendret++; x.dataset[a] = ''; x.style.setProperty(p, v + 'px'); };
    for (const [x, k, v] of skriv) {
      if (k === 'op') saet(x, 'bop', '--b-op', v);
      else if (k === 'h') saet(x, 'bh', '--b-h', v);
      else if (k === 'ra') saet(x, 'bra', '--b-op', v);
      else saet(x, 'bw', '--b-w', v);
    }
    tider = [t1, t2, t3, performance.now()];
    return aendret;
  }
  // Børnene i flowet. display: contents tæller ikke selv: dens børn står i beholderens flow.
  const flad = beh => [...beh.children].filter(x => !(beh.tagName === 'DETAILS' && !beh.open && x.tagName !== 'SUMMARY')).flatMap(x => getComputedStyle(x).display === 'contents' ? flad(x) : [x]); // en lukket details viser kun sin summary
  let plan;
  const igen = () => { cancelAnimationFrame(plan); plan = requestAnimationFrame(laeg); };
  const UDEN = '.mellemrum, .plads, .rk-pil, #tp-sikker, #toast, #ure, #hjaelper, #hjaelper-vis, #gitter, #tp-pladser, .h-boble';
  const nyt = n => n.nodeType === 1 && !n.matches(UDEN);
  const vagt = new MutationObserver(recs => { if (iGang) return; if (recs.some(r => [...r.addedNodes, ...r.removedNodes].some(nyt))) { nyeNoder = true; igen(); } });
  {
    vagt.observe(document.body, { childList: true, subtree: true });
    let rt; addEventListener('resize', () => { nyeNoder = true; igen(); clearTimeout(rt); rt = setTimeout(() => { nyeNoder = true; igen(); }, 300); }); // ny bredde: gitre og rækker kan skifte form, og bjælken lægger sig om lidt efter
    if (document.fonts) { document.fonts.ready.then(igen); document.fonts.addEventListener('loadingdone', () => { for (const k in base) delete base[k]; nyeNoder = true; igen(); }); }
    if (window.ResizeObserver) addEventListener('DOMContentLoaded', () => { const ro = new ResizeObserver(igen); ['#app', '.top', '#nav', '#ure'].forEach(q => { const e = document.querySelector(q); if (e) ro.observe(e); }); }); // også det over siden: flytter det sig, flytter linjerne
  }
  const ret = () => { nyeNoder = true; laeg(); }; // Designer: «Vis afvigelser» lægger hele siden forfra først
  return { til: () => true, igen, laeg, ret, tid: () => sidst, tider: () => tider, antal: () => antal, MR };
})();
