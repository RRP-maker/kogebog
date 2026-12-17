// Gitterscriptet (opdatering 5, valg 4). Indlæses ikke af appen. Køres i skyens browser før hver push, der ændrer layout:
// indsæt filen på en side og kald Gitter.tjek(). Det ændrer intet på siden og giver tællinger og fund pr. type.
// Regler (tolerance 0,6 px, grundlinje 1,5 px):
//   linje       fri tekst (uden for kort, felter og knapper): første og sidste linjes grundlinje står på en baggrundslinje
//   trin        kasser (pyntede flader, felter, knapper, billeder): top, venstre kant og højde i hele trin (8 px), regnet fra linjerne og kolonnens venstre kant
//   overlap     to elementer, der ikke er inden i hinanden, ligger oven på hinanden (ikke et åbent ark over siden bag det)
//   skaerm      noget går ud over skærmen (vandret), uden for en række, der scrolles
//   tryk        tryk-mål under 44 × 44 px (inkl. ::after-flader). Links og begreber inde i løbende tekst er undtaget (WCAG 2.5.8)
//   trykoverlap to tryk-flader overlapper
//   noegle      et element, Designer ikke kan vælge (ingen data-flyt eller data-bn, ikke en del af et andet element). Fra fase 3 har også data en nøgle
// Gitter.tjek({ trin: 8 }) giver { tal: { linje: n, ... }, fund: [{ type, hvor, tekst, v }] }. Gitter.sidst() giver de samme fund med elementet (Designers «Vis afvigelser»).
const Gitter = (() => {
  const TOL = .6, TOLB = 1.5;
  const mod = (a, m) => ((a % m) + m) % m, af = (v, m) => Math.min(mod(v, m), m - mod(v, m));
  const var_ = v => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(v)) || 0;
  const KONTROL = 'a, button, input, select, textarea, summary, img, svg, canvas, video, table, [role=button], .knap, .chip, .rund, .fane, .tilbage, .stepper, .avatar, .hik, .trist, .ok-m'; // en tæller er én kasse (som i blod.js)
  const TRYK = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link]';
  const SKIP = '.rk-pil, #gitter, #tp-pladser, .tp-ark, #toast, #hjaelper, #hjaelper-vis, .h-boble, .plads, .mellemrum, script, style, template';
  const pyntet = cs => cs.backgroundImage !== 'none' || !/^(transparent|rgba\(.*,\s*0\))$/.test(cs.backgroundColor) || parseFloat(cs.borderTopWidth) > 0 || cs.boxShadow !== 'none';
  const pseudo = el => { for (const p of ['::before', '::after']) { const c = getComputedStyle(el, p); if (c.content !== 'none' && c.position === 'absolute' && pyntet(c) && parseFloat(c.width) >= el.offsetWidth * .8) return true; } return false; }; // en flade tegnet med ::before
  const tekstNoder = el => [...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim());
  const synlig = (el, cs) => cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length && el.getBoundingClientRect().width > 0;
  const hvor = el => { const p = []; for (let x = el; x && x.id !== 'app' && x !== document.body && p.length < 4; x = x.parentElement) p.unshift(x.tagName.toLowerCase() + (x.id ? '#' + x.id : '') + (x.classList[0] ? '.' + x.classList[0] : '')); return p.join(' > '); };
  const kort = s => String(s || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  let maal; const base = {};
  function grundlinje(cs) {
    const k = cs.fontFamily + '|' + cs.fontSize + '|' + cs.lineHeight + '|' + cs.fontWeight;
    if (base[k] !== undefined) return base[k];
    if (!maal) { maal = document.createElement('div'); maal.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden'; document.documentElement.append(maal); }
    const d = document.createElement('div'); d.style.cssText = `font-family:${cs.fontFamily};font-size:${cs.fontSize};line-height:${cs.lineHeight};font-weight:${cs.fontWeight};white-space:nowrap`;
    d.innerHTML = 'Hg<span style="display:inline-block;width:0;height:0"></span>'; maal.append(d);
    base[k] = d.lastChild.getBoundingClientRect().top - d.getBoundingClientRect().top; d.remove(); return base[k];
  }
  function tryk(el) { // tryk-fladen: elementet og dets ::after, hvis den er større
    const r = el.getBoundingClientRect(), a = getComputedStyle(el, '::after');
    let f = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    if (el.matches('input[type=checkbox], input[type=radio]') && el.closest('label')) { const q = el.closest('label').getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; } // feltet trykkes gennem sin label
    if (a.content !== 'none' && a.position === 'absolute' && a.pointerEvents !== 'none' && getComputedStyle(el).position !== 'static') {
      const w = parseFloat(a.width), h = parseFloat(a.height), l = r.left + parseFloat(getComputedStyle(el).borderLeftWidth) + parseFloat(a.left), t = r.top + parseFloat(getComputedStyle(el).borderTopWidth) + parseFloat(a.top);
      if (w && h) f = { l: Math.min(f.l, l), t: Math.min(f.t, t), r: Math.max(f.r, l + w), b: Math.max(f.b, t + h) };
    }
    return f;
  }
  const ind = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1;
  let sidst = [];
  function tjek({ trin = 8 } = {}) {
    const fund = [], tal = { linje: 0, trin: 0, overlap: 0, skaerm: 0, tryk: 0, trykoverlap: 0, noegle: 0 }; sidst = [];
    const ny = (type, el, v) => { tal[type]++; fund.push({ type, hvor: hvor(el), tekst: kort(el.textContent), v }); sidst.push({ type, el, v }); };
    const main = document.getElementById('app'), mr = main.getBoundingClientRect(), mcs = getComputedStyle(main);
    const top0 = mr.top + scrollY + parseFloat(mcs.paddingTop), ven0 = mr.left + parseFloat(mcs.paddingLeft);
    const R = var_('--raekke') || 32, linje = mod(mod(top0, R) + var_('--l0') - 1, R);
    const vw = document.documentElement.clientWidth, data = (typeof Tilpas !== 'undefined' && Tilpas.UI) || '.tp-ark'; // kun Designers egne vinduer og knapper er undtaget
    const elementer = [], trykEl = [];
    const gaa = (el, iKasse, rod) => {
      for (const x of el.children) {
        if (x.matches(SKIP) || (el.tagName === 'DETAILS' && !el.open && x.tagName !== 'SUMMARY')) continue; // en lukket details viser kun sin summary
        const cs = getComputedStyle(x); if (!synlig(x, cs)) continue;
        const r = x.getBoundingClientRect(), fri = cs.position === 'fixed' || cs.position === 'sticky';
        if (x.matches(TRYK) && !(x.parentElement && tekstNoder(x.parentElement) && (x.matches('a') ? /^inline$/ : x.matches('button.begreb') ? /^inline/ : /^$/).test(cs.display))) trykEl.push(x); // et ord i en sætning (link eller begreb) er undtaget
        const kontrol = x.matches(KONTROL), inline = /^inline$/.test(cs.display), pcs = x.parentElement && getComputedStyle(x.parentElement);
        const iTekst = /^inline/.test(cs.display) && x.parentElement && (tekstNoder(x.parentElement) || /^inline$/.test(pcs.display)); // en del af en tekst
        if (inline || iTekst || (iKasse && x.matches('svg, img') && !x.matches('.ikon-fri'))) { if (!kontrol) gaa(x, iKasse, rod); continue; } // ikoner inde i en kasse er dele af den
        const kasse = kontrol || pyntet(cs) || pseudo(x), tekst = !kasse && tekstNoder(x);
        if (!fri && cs.position !== 'absolute') {
          elementer.push(x);
          if (!x.dataset.flyt && !x.dataset.bn && !x.closest('[data-del]') && !x.closest(data) && !(x.parentElement && x.parentElement.closest(KONTROL))) ny('noegle', x); // elementet selv skal have en nøgle (fase 3), ikke kun en beholder om det
          if (kasse) {
            const t = r.top + scrollY - rod.y, l = r.left - rod.x;
            const v = [af(t, trin) > TOL && 'top ' + mod(t, trin).toFixed(1), af(l, trin) > TOL && 'venstre ' + mod(l, trin).toFixed(1), af(r.height, trin) > TOL && 'højde ' + r.height.toFixed(1)].filter(Boolean);
            if (v.length && !x.closest('.top')) ny('trin', x, v.join(', '));
          } else if (tekst && !iKasse && rod.fri) {
            const b1 = r.top + scrollY + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop) + grundlinje(cs), lh = parseFloat(cs.lineHeight) || r.height;
            const n = Math.max(1, Math.round((r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth)) / lh)), b2 = b1 + (n - 1) * lh;
            const d1 = af(b1 - linje, R), d2 = af(b2 - linje, R);
            if (d1 > TOLB || d2 > TOLB) ny('linje', x, `grundlinje ${(mod(b1 - linje + R / 2, R) - R / 2).toFixed(1)} px`);
          }
          let scroller = false; for (let p = x.parentElement; p && p !== main; p = p.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)) { scroller = true; break; }
          if (!scroller && (r.right > vw + .5 || r.left < -.5)) ny('skaerm', x, `${r.left.toFixed(0)}–${r.right.toFixed(0)} af ${vw}`);
        }
        if (!kontrol && !fri) gaa(x, iKasse || kasse, rod);
      }
    };
    gaa(main, false, { y: top0, x: ven0, fri: true });
    const ark = document.querySelector('#ark .ark-kort');
    if (ark) { const ar = ark.getBoundingClientRect(), acs = getComputedStyle(ark); gaa(ark, true, { y: ar.top + scrollY + parseFloat(acs.borderTopWidth) + parseFloat(acs.paddingTop), x: ar.left + parseFloat(acs.borderLeftWidth) + parseFloat(acs.paddingLeft), fri: false }); }
    // overlap mellem elementer, der ikke er inden i hinanden
    const kasser = elementer.map(x => { const r = x.getBoundingClientRect(); return [x, { l: r.left, t: r.top, r: r.right, b: r.bottom }]; });
    for (let i = 0; i < kasser.length; i++) for (let j = i + 1; j < kasser.length; j++) {
      const [a, ra] = kasser[i], [b, rb] = kasser[j];
      if (a.contains(b) || b.contains(a) || !ind(ra, rb) || (!!a.closest('#ark') !== !!b.closest('#ark'))) continue; // et åbent ark står over en skærm bag siden
      ny('overlap', b, 'over ' + hvor(a));
    }
    // tryk-mål
    const flader = trykEl.filter(x => !x.disabled).map(x => [x, tryk(x)]);
    for (const [x, f] of flader) if (Math.min(f.r - f.l, f.b - f.t) < 44 - .5) ny('tryk', x, `${(f.r - f.l).toFixed(0)} × ${(f.b - f.t).toFixed(0)}`);
    for (let i = 0; i < flader.length; i++) for (let j = i + 1; j < flader.length; j++) {
      const [a, fa] = flader[i], [b, fb] = flader[j];
      if (a.contains(b) || b.contains(a) || !ind(fa, fb) || (!!a.closest('#ark') !== !!b.closest('#ark'))) continue;
      ny('trykoverlap', b, 'med ' + hvor(a));
    }
    return { tal, fund };
  }
  return { tjek, sidst: () => sidst };
})();
