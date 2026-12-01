// QR-kode uden pakke (valg 19): bytes, fejlrettelse M, version 1-10 (op til 213 tegn). QR.svg(tekst) giver en SVG.
// Bygget efter ISO/IEC 18004: Reed-Solomon i GF(256), fast placering af mønstre, de otte masker og strafpoint for at vælge den bedste.
const QR = (() => {
  // [fejlrettelse pr. blok, [[antal blokke, data pr. blok], …]] for niveau M
  const EC = [null, [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]], [16, [[4, 27]]],
    [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]]];
  const AL = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  const EXP = new Array(512), LOG = new Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
  function rs(data, n) {
    let g = [1];
    for (let i = 0; i < n; i++) { const ng = new Array(g.length + 1).fill(0); g.forEach((c, j) => { ng[j] ^= c; ng[j + 1] ^= mul(c, EXP[i]); }); g = ng; }
    const r = new Array(n).fill(0);
    for (const d of data) { const f = d ^ r.shift(); r.push(0); for (let j = 0; j < n; j++) r[j] ^= mul(g[j + 1], f); }
    return r;
  }
  const kap = v => EC[v][1].reduce((a, [b, d]) => a + b * d, 0);

  function kodeord(tekst) {
    const bytes = [...new TextEncoder().encode(tekst)];
    let v = 1;
    while (v <= 10 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > kap(v) * 8) v++;
    if (v > 10) throw new Error('Teksten er for lang til en QR-kode.');
    const cap = kap(v), bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    put(0, Math.min(4, cap * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
    for (let p = 0; data.length < cap; p++) data.push(p % 2 ? 0x11 : 0xec);
    const [ecn, gr] = EC[v], blokke = [], ecs = [];
    let k = 0;
    for (const [b, d] of gr) for (let i = 0; i < b; i++) { const bl = data.slice(k, k += d); blokke.push(bl); ecs.push(rs(bl, ecn)); }
    const ud = [];
    for (let i = 0; i < Math.max(...blokke.map(b => b.length)); i++) blokke.forEach(bl => { if (i < bl.length) ud.push(bl[i]); });
    for (let i = 0; i < ecn; i++) ecs.forEach(e => ud.push(e[i]));
    return { v, ud };
  }

  const MASKE = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
    (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];

  function matrix(tekst) {
    const { v, ud } = kodeord(tekst), n = 17 + 4 * v;
    const M = [...Array(n)].map(() => new Array(n).fill(0)), F = [...Array(n)].map(() => new Array(n).fill(false));
    const fn = (x, y, on) => { M[y][x] = on ? 1 : 0; F[y][x] = true; };
    const finder = (x0, y0) => { for (let dy = -1; dy <= 7; dy++) for (let dx = -1; dx <= 7; dx++) {
      const x = x0 + dx, y = y0 + dy; if (x < 0 || y < 0 || x >= n || y >= n) continue;
      const d = Math.max(Math.abs(dx - 3), Math.abs(dy - 3)); fn(x, y, d !== 2 && d !== 4);
    } };
    for (let i = 0; i < n; i++) { fn(6, i, i % 2 === 0); fn(i, 6, i % 2 === 0); }
    finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
    const al = AL[v];
    al.forEach((a, i) => al.forEach((b, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) fn(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    // Formatet (niveau M og masken) skrives i T: M for at reservere pladsen, kopien for hver maske
    const format = (maske, T = M) => {
      let r = maske; // niveau M = 00
      for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((maske << 10) | r) ^ 0x5412, s = (x, y, i) => { T[y][x] = (b >>> i) & 1; F[y][x] = true; };
      for (let i = 0; i <= 5; i++) s(8, i, i);
      s(8, 7, 6); s(8, 8, 7); s(7, 8, 8);
      for (let i = 9; i < 15; i++) s(14 - i, 8, i);
      for (let i = 0; i < 8; i++) s(n - 1 - i, 8, i);
      for (let i = 8; i < 15; i++) s(8, n - 15 + i, i);
      T[n - 8][8] = 1; F[n - 8][8] = true;
    };
    format(0); // reserverer pladsen
    if (v >= 7) {
      let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const b = (v << 12) | r;
      for (let i = 0; i < 18; i++) { const on = (b >>> i) & 1, a = n - 11 + i % 3, c = Math.floor(i / 3); fn(a, c, on); fn(c, a, on); }
    }
    let i = 0;
    for (let h = n - 1; h >= 1; h -= 2) {
      if (h === 6) h = 5;
      for (let t = 0; t < n; t++) for (let j = 0; j < 2; j++) {
        const x = h - j, op = ((h + 1) & 2) === 0, y = op ? n - 1 - t : t;
        if (!F[y][x]) { M[y][x] = i < ud.length * 8 ? (ud[i >> 3] >>> (7 - (i & 7))) & 1 : 0; i++; }
      }
    }
    let bedst = null, point = Infinity;
    for (let m = 0; m < 8; m++) {
      const A = M.map((r, y) => r.map((c, x) => F[y][x] ? c : c ^ (MASKE[m](x, y) ? 1 : 0)));
      format(m, A);
      const p = straf(A);
      if (p < point) { point = p; bedst = A; }
    }
    return bedst;
  }

  function straf(A) {
    const n = A.length; let p = 0, moerk = 0;
    const linje = l => {
      for (let i = 0, k = 1; i < n; i++, k++) if (i === n - 1 || l[i] !== l[i + 1]) { if (k >= 5) p += k - 2; k = 0; }
      const s = l.join('');
      for (const m of ['10111010000', '00001011101']) for (let i = s.indexOf(m); i >= 0; i = s.indexOf(m, i + 1)) p += 40;
    };
    for (let y = 0; y < n; y++) { linje(A[y]); linje(A.map(r => r[y])); }
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = A[y][x]; if (c === A[y][x + 1] && c === A[y + 1][x] && c === A[y + 1][x + 1]) p += 3; }
    A.forEach(r => r.forEach(c => { moerk += c; }));
    return p + 10 * Math.floor(Math.abs(moerk * 100 / (n * n) - 50) / 5);
  }

  // SVG med 4 moduler hvid kant. Farverne kommer fra rollerne --qr og --paa-qr (mørkt på lyst, også i mørk visning)
  function svg(tekst, navn = 'QR-kode') {
    const A = matrix(tekst), n = A.length, s = n + 8;
    let d = '';
    A.forEach((r, y) => r.forEach((c, x) => { if (c) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
    return `<svg class="qr" viewBox="0 0 ${s} ${s}" role="img" aria-label="${navn}" shape-rendering="crispEdges"><rect width="${s}" height="${s}" class="qr-bag"/><path d="${d}" class="qr-prik"/></svg>`;
  }
  return { svg, matrix };
})();
