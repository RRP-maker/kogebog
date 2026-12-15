// Raekke (opdatering 5, fase 4, valg 9): alt, der scrolles vandret, får pile i kanterne, når der er mere at se, udtoning og den valgte scrollet ind.
// Ingen klasse skal huskes: Raekke finder selv elementer i siden og i arket, der kan scrolles vandret (overflow-x auto eller scroll, og indholdet er bredere end rækken). En rude, der også scrolles lodret (fx listen i to ruder), er ikke en række.
// Pilene er knapper med aria-label og et tryk-mål på --tryk-min. De står som søskende efter rækken (absolut, uden for udtoningen), så Designer og motoren ikke ser dem som elementer.
// Kun med blød regel (valg 13), som layoutmotoren.
const Raekke = (() => {
  const til = () => typeof Blod !== 'undefined' && Blod.til();
  const rolig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const VALGT = '.valgt, [aria-pressed="true"], [aria-selected="true"], [aria-current]:not([aria-current="false"]), :checked';
  const reg = new Map(); // række -> { v, h } (pilene)
  const ro = window.ResizeObserver ? new ResizeObserver(es => es.forEach(e => opdater(e.target))) : null;
  const kanScrolle = el => { if (el.scrollWidth <= el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 || el.matches('input, textarea, select, pre, code, table, .rk-pil')) return false; const o = getComputedStyle(el).overflowX; return o === 'auto' || o === 'scroll'; };
  function pil(retning) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'rk-pil rk-pil-' + retning; b.hidden = true; b.dataset.del = '';
    b.setAttribute('aria-label', retning === 'v' ? 'Rul til venstre' : 'Rul til højre');
    b.innerHTML = Ikoner.svg(retning === 'v' ? 'tilbage' : 'frem');
    return b;
  }
  const T = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--trin')) || 8;
  const paaTrin = (x, sc) => Math.max(0, Math.min(sc.scrollWidth - sc.clientWidth, Math.round(x / T()) * T())); // rækken står stille på et helt trin, så chipsene står på gitteret
  // Pilene blader én side: frem gør den første, man ikke kan se helt, til den første, man ser (lige efter venstre pil). Tilbage gør den sidste, man ikke kan se helt, til den sidste, man ser.
  function blad(sc, ret) {
    const s = sc.getBoundingClientRect(), ud = parseFloat(sc.style.getPropertyValue('--ud-fuld')) || 0;
    const fra = s.left + ud, til = s.right - ud; // det, der ses helt: mellem udtoningerne
    const born = [...sc.children].filter(c => !c.matches('.glidboble, .rk-pil') && c.getBoundingClientRect().width);
    let x = sc.scrollLeft;
    if (ret > 0) { const c = born.find(c => c.getBoundingClientRect().right > til + 1); if (c) x += c.getBoundingClientRect().left - fra; else x = sc.scrollWidth; }
    else { const c = [...born].reverse().find(c => c.getBoundingClientRect().left < fra - 1); if (c) x += c.getBoundingClientRect().right - til; else x = 0; }
    sc.scrollTo({ left: paaTrin(x, sc), behavior: rolig() ? 'auto' : 'smooth' });
  }
  // Rul så et barn står i midten (kun vandret: siden flytter sig ikke)
  function midt(sc, el, glid) {
    const s = sc.getBoundingClientRect(), r = el.getBoundingClientRect();
    const x = paaTrin(sc.scrollLeft + (r.left + r.width / 2) - (s.left + s.width / 2), sc);
    if (Math.abs(x - sc.scrollLeft) > 1) sc.scrollTo({ left: x, behavior: glid && !rolig() ? 'smooth' : 'auto' });
  }
  function tilmeld(sc) {
    const p = { v: pil('v'), h: pil('h') };
    reg.set(sc, p); sc.classList.add('raekke-rul');
    sc.after(p.v, p.h);
    p.v.addEventListener('click', () => blad(sc, -1));
    p.h.addEventListener('click', () => blad(sc, 1));
    sc.addEventListener('scroll', () => opdater(sc), { passive: true });
    sc.addEventListener('click', e => { const b = e.target.closest('button, a, label, [role=tab], .chip'); if (b && sc.contains(b)) requestAnimationFrame(() => { const v = sc.querySelector(VALGT); if (v) midt(sc, v.closest('.chip, button, a, label') || v, true); }); });
    if (ro) ro.observe(sc);
    const v = sc.querySelector(VALGT), e = v && (v.closest('.chip, button, a, label') || v);
    if (e) { const s = sc.getBoundingClientRect(), r = e.getBoundingClientRect(); if (r.left < s.left + 1 || r.right > s.right - 1) midt(sc, e, false); } // en ny række: den valgte rulles ind (i midten) med det samme, hvis den ikke ses helt. Ses den, står rækken fra starten
  }
  // Pilene følger rækken (top, venstre og højre kant i samme beholder) og vises kun, når der er mere i den retning
  function opdater(sc) {
    const p = reg.get(sc); if (!p) return;
    if (!sc.isConnected) { p.v.remove(); p.h.remove(); reg.delete(sc); if (ro) ro.unobserve(sc); return; }
    if (sc.nextElementSibling !== p.v) sc.after(p.v, p.h); // Designer har flyttet rækken: pilene går med
    const mer = sc.scrollWidth > sc.clientWidth + 1, x = sc.scrollLeft, maks = sc.scrollWidth - sc.clientWidth;
    const v = mer && x > 1, h = mer && x < maks - 1;
    p.v.hidden = !v; p.h.hidden = !h;
    if (!v && !h) { sc.style.setProperty('--ud-v', '0px'); sc.style.setProperty('--ud-h', '0px'); return; }
    // Ligger rækken i en ramme (fx en kapsel), står pilene inde i rammens ender, lige langt fra kant og top, så rammen omfavner dem. Ellers i rækkens ender.
    const ramme = rammeAf(sc), R = ramme.getBoundingClientRect(), pil = v ? p.v : p.h, P = pil.getBoundingClientRect(), op = (pil.offsetParent || document.body).getBoundingClientRect();
    const ind = Math.max(0, (R.height - P.height) / 2), indX = Math.min(ind, T()), top = R.top + ind, ven = R.left + indX, hoe = R.right - indX - P.width; // ind fra siden højst et trin: i en høj række (fx kort på en hylde) står pilene i kanten, ikke inde over kortene
    const o = pil.offsetParent || document.body, ox = op.left + o.clientLeft - o.scrollLeft, oy = op.top + o.clientTop - o.scrollTop;
    p.v.style.top = p.h.style.top = (top - oy) + 'px'; p.v.style.left = (ven - ox) + 'px'; p.h.style.left = (hoe - ox) + 'px';
    // Udtoningen dækker indholdet under pilen og lidt til: den går fra rækkens kant til pilens inderste kant + et trin
    const S = sc.getBoundingClientRect(), ud = Math.max(0, ven + P.width - S.left) + T();
    sc.style.setProperty('--ud-fuld', ud + 'px');
    sc.style.setProperty('--ud-v', v ? ud + 'px' : '0px'); sc.style.setProperty('--ud-h', h ? ud + 'px' : '0px');
  }
  // Rammen: forælderen, hvis den er pyntet (baggrund, kant eller skygge) og rækken er dens eneste element. Ellers rækken selv.
  function rammeAf(sc) {
    const f = sc.parentElement; if (!f || [...f.children].some(c => c !== sc && !c.classList.contains('rk-pil'))) return sc;
    const cs = getComputedStyle(f); return cs.boxShadow !== 'none' || parseFloat(cs.borderTopWidth) > 0 || !/^(transparent|rgba\(.*,\s*0\))$/.test(cs.backgroundColor) ? f : sc;
  }
  function find() {
    if (!til()) return;
    for (const sc of [...reg.keys()]) opdater(sc);
    for (const rod of [document.getElementById('app'), document.querySelector('#ark .ark-kort')]) {
      if (!rod) continue;
      for (const el of rod.querySelectorAll('*')) if (!reg.has(el) && kanScrolle(el)) tilmeld(el);
    }
  }
  let plan;
  const igen = () => { cancelAnimationFrame(plan); plan = requestAnimationFrame(find); };
  if (til()) {
    const vagt = new MutationObserver(recs => { if (recs.some(r => [...r.addedNodes, ...r.removedNodes].some(n => n.nodeType === 1 && !n.classList.contains('rk-pil')))) igen(); });
    addEventListener('DOMContentLoaded', () => { vagt.observe(document.body, { childList: true, subtree: true }); igen(); });
    addEventListener('resize', igen);
    if (document.fonts) document.fonts.ready.then(igen);
  }
  return { igen, midt };
})();
