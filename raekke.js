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
    const skridt = () => Math.max(120, sc.clientWidth * .8);
    p.v.addEventListener('click', () => sc.scrollTo({ left: paaTrin(sc.scrollLeft - skridt(), sc), behavior: rolig() ? 'auto' : 'smooth' }));
    p.h.addEventListener('click', () => sc.scrollTo({ left: paaTrin(sc.scrollLeft + skridt(), sc), behavior: rolig() ? 'auto' : 'smooth' }));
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
    sc.style.setProperty('--ud-v', v ? 'var(--rk-ud)' : '0px'); sc.style.setProperty('--ud-h', h ? 'var(--rk-ud)' : '0px');
    p.v.hidden = !v; p.h.hidden = !h;
    if (!v && !h) return;
    const sr = sc.getBoundingClientRect(), kr = [...sc.children].map(c => c.getBoundingClientRect()).filter(r => r.height); // midt på det, der står i rækken (rækken kan have polstring til tryk-fladerne)
    const o = kr.length ? Math.min(...kr.map(r => r.top)) - sr.top : 0, u = kr.length ? Math.max(...kr.map(r => r.bottom)) - sr.top : sc.offsetHeight;
    const T = sc.offsetTop + (o + u - (v ? p.v : p.h).offsetHeight) / 2; // målt på en pil, der vises (en skjult er 0 høj)
    p.v.style.top = p.h.style.top = T + 'px';
    p.v.style.left = sc.offsetLeft + 'px';
    p.h.style.left = (sc.offsetLeft + sc.offsetWidth - p.h.offsetWidth) + 'px';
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
