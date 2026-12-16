// Privatliv og data (profiler og husstande, fase 8): «Hent dine data» (zip), «Slet konto» med overdragelse og Beskeder (tilbud om opskrifter).
// Sletningen sker i én låst funktion (konto_slet). Filerne i lageret slettes af Edge-funktionen «rydning» lige efter og hver nat.
const Privatliv = (() => {
  const dato = t => new Date(t).toLocaleDateString('da-DK', { day: 'numeric', month: 'long' });
  const bytes = t => new TextEncoder().encode(t);

  // ---------- Zip uden komprimering (STORE) og uden pakke (valg 28) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function zip(filer) { // [{ navn, data: Uint8Array }] -> Blob. Navne i UTF-8 (bit 11).
    const d = new Date(), tid = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dag = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const dele = [], central = []; let pos = 0;
    for (const f of filer) {
      const n = bytes(f.navn), crc = crc32(f.data), str = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20], [6, 0x0800], [10, tid], [12, dag], [14, crc, 4], [18, str, 4], [22, str, 4], [26, n.length]]
        .forEach(([o, v, l]) => l === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
      const c = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20], [6, 20], [8, 0x0800], [12, tid], [14, dag], [16, crc, 4], [20, str, 4], [24, str, 4], [28, n.length], [42, pos, 4]]
        .forEach(([o, v, l]) => l === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
      dele.push(h, n, f.data); central.push(c, n);
      pos += 30 + n.length + str;
    }
    const cl = central.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [8, filer.length], [10, filer.length], [12, cl, 4], [16, pos, 4]].forEach(([o, v, l]) => l === 4 ? e.setUint32(o, v, true) : e.setUint16(o, v, true));
    return new Blob([...dele, ...central, e], { type: 'application/zip' });
  }
  const filnavn = t => (String(t || 'opskrift').replace(/[\\/:*?"<>|#%]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'opskrift');

  function laesMig(d, mangler) {
    return `Dine data fra Kogebogen, hentet ${new Date(d.hentet).toLocaleString('da-DK')}.

kogebog-data.json
Alt, Kogebogen har gemt om dig: din konto og mail, profil og indstillinger, dine husstande med varer, madplan og indkøb, dine opskrifter og tips, dine favoritter, dine svar på «Hvordan smagte det?», venner, links, tilbud og samtykker. Filen kan åbnes i en teksteditor.

billeder/
Billederne til dine opskrifter. Ved hvert billede i kogebog-data.json står filnavnet under "fil".
${mangler ? `\n${mangler} billeder kunne ikke hentes. Hent dine data igen senere.\n` : ''}
Filen indeholder din mail. Gem den et sikkert sted.
`;
  }

  // ---------- Privatliv og data (#/profil/privatliv): Privatliv og data B, løfter øverst og links under ----------
  const rk = (href, tekst, under, tpid) => `<a class="pr-rk" data-tpid="${tpid}" href="${href}"><span class="pr-rk-t"><span>${tekst}</span><small>${under}</small></span><span class="pil" aria-hidden="true">${ik('frem')}</span></a>`;
  function side(c) {
    if (c === 'slet') return slet();
    if (c === 'hent') return hentSide();
    if (c === 'hvem') return hvemSide();
    if (c === 'rasmus') return rasmusSide();
    app.innerHTML = `${Ikoner.tilbage('#/profil')}
      <h1>Privatliv og data</h1>
      <section class="kort loefte" data-tpid="pv-loefter">
        <h2>Kort sagt</h2>
        <ul class="loefte-liste">${['Ingen reklamer, ingen sporing', 'Dine data bliver ikke solgt', 'Data ligger i Sverige', 'Du kan hente og slette alt'].map(t => `<li>${ik('tjek')}<span>${t}</span></li>`).join('')}</ul>
        <a class="knap" data-tpid="pv-hele-teksten" href="#/om/privatliv">Læs hele privatlivsteksten</a>
      </section>
      <div class="kort pr-rk-liste indl" data-tpid="pv-liste">
        ${rk('#/profil/privatliv/hvem', 'Hvem kan se hvad?', 'Husstand, venner og dig', 'pv-hvem')}
        ${rk('#/profil/privatliv/hent', 'Hent dine data', 'Én zip-fil med alt', 'pv-hent-raekke')}
        ${rk('#/profil/privatliv/rasmus', 'Rasmus’ adgang', 'Se, hvornår han har åbnet noget', 'pv-rasmus')}
        ${rk('#/profil/privatliv/slet', 'Slet konto', 'Giv opskrifterne videre først', 'pv-slet-raekke')}
      </div>`;
  }
  function hvemSide() {
    app.innerHTML = `${Ikoner.tilbage('#/profil/privatliv')}
      <h1>Hvem kan se hvad?</h1>
      <p class="tekst">Din husstand ser det, du deler med husstanden. Andre ser kun det, du selv deler med dem. Ingen ser din mail.</p>
      <p class="tekst">Publicerer du en opskrift, kan alle med linket læse den, også uden konto. Den står ikke i lister eller søgninger.</p>
      <p class="lille">Læs mere i <a href="#/om/privatliv">privatlivsteksten</a>.</p>`;
  }
  function hentSide() {
    app.innerHTML = `${Ikoner.tilbage('#/profil/privatliv')}
      <h1>Hent dine data</h1>
      <p class="tekst">Alt, Kogebogen har gemt om dig, i én zip-fil: dine opskrifter med billeder, tips, favoritter, husstande og indstillinger. Filen indeholder din mail, så gem den et sikkert sted.</p>
      <button type="button" class="knap hoved" data-tpid="pv-hent" data-h="privatlivHent">${ik('hent')} Hent dine data</button>
      <p class="lille" id="pv-status" role="status" data-tpdata></p>`;
  }
  function rasmusSide() {
    app.innerHTML = `${Ikoner.tilbage('#/profil/privatliv')}
      <h1>Rasmus’ adgang</h1>
      <p class="tekst">Rasmus åbner kun en opskrift, du ikke har delt med ham, hvis du beder om hjælp, eller hvis en fejl ikke kan rettes på anden måde. Hver gang står her med en begrundelse.</p>
      <div id="pv-log" aria-live="polite"><p class="lille henter-sen">Henter…</p></div>`;
    RasmusAdgang.log($('#pv-log'));
  }

  async function hent(knap) {
    const st = $('#pv-status'), vis = t => { if (st) st.textContent = t; };
    knap.disabled = true; vis('Henter dine data…');
    try {
      const d = await api('rpc/min_eksport', { method: 'POST', body: {} });
      if (Profil.erUdvikler()) d.appens_tips = await api('tips?ejer=is.null&select=*&order=oprettet'); // Rasmus: appens tips har ingen ejer, men er hans arbejde
      const filer = [], billeder = (d.opskrifter || []).flatMap(o => (o.billeder || []).map((b, i) => ({ o, b, i })));
      let mangler = 0;
      for (const [n, x] of billeder.entries()) {
        vis(`Henter billede ${n + 1} af ${billeder.length}…`);
        const navn = `billeder/${filnavn(x.o.titel)}-${x.o.id.slice(0, 8)}-${x.i + 1}.jpg`;
        try { filer.push({ navn, data: await Billeder.hentFil(x.b.sti) }); x.b.fil = navn; }
        catch (e) { console.error(e); x.b.fil = null; mangler++; }
      }
      filer.unshift({ navn: 'LÆS MIG.txt', data: bytes(laesMig(d, mangler)) }, { navn: 'kogebog-data.json', data: bytes(JSON.stringify(d, null, 2)) });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(zip(filer));
      a.download = `kogebog-data-${String(d.hentet).slice(0, 10)}.zip`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      vis(mangler ? `Filen er hentet, men ${mangler} billeder mangler. Prøv igen senere.` : 'Filen er hentet. Du finder den under Hentet (Overførsler).');
    } catch (e) {
      console.error(e);
      vis(ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Dine data blev ikke hentet. Prøv igen om lidt.');
    } finally { knap.disabled = false; }
  }

  // ---------- Slet konto (#/profil/privatliv/slet) ----------
  // Lige så kort som tilmeldingen: hvad der slettes, opskrifterne (giv videre eller slet, A3) og én knap.
  async function slet() {
    henter();
    const id = visning, m = Profil.mig();
    let opsk = [], hus = [], venner = [];
    try {
      [opsk, hus] = await Promise.all([api(`opskrifter?ejer=eq.${enc(m)}&select=id,titel&order=titel`), api('rpc/mine_husstande', { method: 'POST', body: {} })]);
      const v = await api('venskaber?accepteret=not.is.null&select=fra,til').catch(() => []);
      const ids = v.map(x => x.fra === m ? x.til : x.fra);
      if (ids.length) venner = await api(`profiler?id=in.(${ids.map(enc).join(',')})&select=id,navn`);
    } catch (e) {
      console.error(e);
      if (id !== visning) return;
      app.innerHTML = `${Ikoner.tilbage('#/profil/privatliv')}<h2>Slet konto</h2><p class="tekst">${ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Siden kunne ikke hentes. Prøv igen om lidt.'}</p>`;
      return;
    }
    if (id !== visning) return;
    // Hvem kan få opskrifterne: nogen i husstanden (straks) og venner (et tilbud, de skal sige ja til)
    const til = new Map();
    (hus || []).forEach(h => h.medlemmer.forEach(x => { if (x.godkendt && x.id !== m) til.set(x.id, { navn: x.navn, hus: true }); }));
    venner.forEach(x => { if (!til.has(x.id)) til.set(x.id, { navn: x.navn, hus: false }); });
    const valg = [...til].sort((a, b) => a[1].navn.localeCompare(b[1].navn, 'da'))
      .map(([pid, x]) => `<option value="${esc(pid)}">Giv til ${esc(x.navn)}${x.hus ? '' : ' (skal sige ja)'}</option>`).join('');
    const giv = {}; // opskrift-id -> modtager. Står her og ikke i felterne, fordi felterne ligger i et ark, der lukkes.
    const vaelger = (vid, tpid, v, inst = '') => `<select id="${vid}" data-tpid="${tpid}"${inst}><option value="">Slettes</option>${valg.replace(`value="${esc(v || '')}"`, `value="${esc(v || '')}" selected`)}</select>`;
    const kanGive = opsk.length && til.size;
    app.innerHTML = `${Ikoner.tilbage('#/profil/privatliv')}
      <form id="sl-form" novalidate>
        <div class="trist" aria-hidden="true">${ik('slet')}</div>
        <h1 class="midt-t">Vil du slette din konto?</h1>
        <p class="lille midt">Alt, du har lavet, bliver slettet. Det kan ikke fortrydes.</p>
        <p class="fejlboks" id="sl-fejl" role="alert" tabindex="-1" hidden></p>
        <h2>Det sker</h2>
        <ul class="sl-liste">
          <li>Din profil, din mail og dine indstillinger slettes.</li>
          <li>Dine opskrifter og deres billeder slettes, medmindre du giver dem videre.</li>
          <li>Dine tips og dine egne favoritter slettes. Tips, Rasmus har godkendt til alle, bliver i appen uden dit navn.</li>
          <li>Du forlader dine husstande. Dine svar på «Hvordan smagte det?» bliver i husstanden uden dit navn.</li>
        </ul>
        <div class="kort pr-rk-liste indl" data-tpid="sl-liste">
          ${kanGive ? `<button type="button" class="pr-rk" id="sl-giv" data-tpid="sl-giv"><span class="pr-rk-t"><span>Giv opskrifterne videre</span><small id="sl-opsummering" aria-live="polite" data-tpdata></small></span><span class="pil" aria-hidden="true">${ik('frem')}</span></button>`
            : `<div class="pr-rk" data-tpid="sl-opskrifter"><span class="pr-rk-t"><span>Dine opskrifter (${opsk.length})</span><small id="sl-opsummering" aria-live="polite" data-tpdata></small></span></div>`}
          <a class="pr-rk" data-tpid="sl-kopi" href="#/profil/privatliv/hent"><span class="pr-rk-t"><span>Hent en kopi</span><small>Zip-fil med alt</small></span><span class="pil" aria-hidden="true">${ik('frem')}</span></a>
        </div>
        <label for="sl-bekraeft">Skriv SLET for at bekræfte</label>
        <input id="sl-bekraeft" data-tpid="sl-bekraeft" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false">
        <button type="submit" class="knap slet bred" data-tpid="sl-slet" disabled>${ik('slet')} Slet min konto</button>
        <a class="knap bred" data-tpid="sl-annuller" href="#/profil/privatliv">Nej, behold den</a>
      </form>`;
    const form = $('#sl-form'), boks = $('#sl-fejl'), knap = $('[type=submit]', form), tekstFelt = $('#sl-bekraeft');
    const opsummer = () => {
      const g = Object.keys(giv).length, s = opsk.length - g;
      $('#sl-opsummering').textContent = !opsk.length ? 'Du har ingen opskrifter'
        : !kanGive ? `${s === 1 ? '1 opskrift' : s + ' opskrifter'} slettes. Der er ingen at give dem til.`
        : `${s === 1 ? '1 opskrift' : s + ' opskrifter'} slettes${g ? `, ${g === 1 ? '1 gives' : g + ' gives'} videre` : ''}`;
    };
    $('#sl-giv')?.addEventListener('click', () => {
      const d = ark(`<h2>Giv opskrifterne videre</h2>
        <p class="lille">Nogen i din husstand får opskriften med det samme. En ven får et tilbud, som de skal sige ja til inden 14 dage. Siger de nej, slettes opskriften.</p>
        <div class="sl-raekke" data-tpid="sl-alle"><label for="sl-alle">Alle opskrifter</label>${vaelger('sl-alle', 'sl-alle-valg', opsk.every(o => giv[o.id] === giv[opsk[0].id]) ? giv[opsk[0].id] : '')}</div>
        <div class="sl-opskrifter">${opsk.map((o, i) => `<div class="sl-raekke" data-tpid="sl-opskrift" data-tpinst="${esc(o.id)}"><label for="sl-o${i}" data-tpdata>${esc(o.titel || 'Uden titel')}</label>${vaelger('sl-o' + i, 'sl-opskrift-valg', giv[o.id], ` data-o="${esc(o.id)}"`)}</div>`).join('')}</div>
        <div class="rakke"><button type="button" class="knap hoved" data-h="lukArk">Færdig</button></div>`);
      const enkelte = [...d.querySelectorAll('select[data-o]')], alle = $('#sl-alle', d);
      const saet = (id, v) => { if (v) giv[id] = v; else delete giv[id]; };
      alle.addEventListener('change', () => { enkelte.forEach(s => { s.value = alle.value; saet(s.dataset.o, alle.value); }); opsummer(); });
      enkelte.forEach(s => s.addEventListener('change', () => { saet(s.dataset.o, s.value); alle.value = enkelte.every(x => x.value === s.value) ? s.value : ''; opsummer(); }));
    });
    opsummer();
    tekstFelt.addEventListener('input', () => { knap.disabled = tekstFelt.value.trim().toUpperCase() !== 'SLET'; });
    const fejl = t => { boks.textContent = t; boks.hidden = false; boks.focus(); };
    form.addEventListener('submit', async e => {
      e.preventDefault(); boks.hidden = true;
      if (tekstFelt.value.trim().toUpperCase() !== 'SLET') return;
      knap.disabled = true;
      try { await api('rpc/konto_slet', { method: 'POST', body: { giv } }); }
      catch (err) {
        console.error(err); knap.disabled = false;
        return fejl(ingenNet(err) ? 'Ingen forbindelse. Din konto er ikke slettet. Tjek nettet, og prøv igen.'
          : /anden person|lov af en voksen/.test(err.message) ? 'En af dem, du vil give opskrifter til, kan ikke tage imod dem. Vælg en anden, eller lad opskriften blive slettet. Din konto er ikke slettet.'
          : 'Din konto er ikke slettet. Prøv igen om lidt.');
      }
      // Filerne i lageret: funktionen gør kun det, databasen har lagt i køen, og kræver derfor intet login
      fetch(`${SUPABASE_URL}/functions/v1/rydning`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', keepalive: true }).catch(() => {});
      await Konto.logUd(m, false);
      lager.gem('besked', 'Din konto er slettet.');
      Konto.genstart('#/log-ind');
    });
  }

  // ---------- Beskeder (#/profil/beskeder): venneanmodninger, tilbud om opskrifter (valg 27), afgørelser og svar på forslag til appens tips ----------
  const tilbud = () => api('rpc/mine_tilbud', { method: 'POST', body: {} });
  async function beskeder() {
    henter();
    const id = visning;
    let t, m, v, ts, hi, gm;
    try { [t, m, v, ts, hi, gm] = await Promise.all([tilbud(), Anmeld.hent(), Deling.hentVenner(), TipForslag.svar(), invitationer(), Deling.gemte()]); }
    catch (e) {
      console.error(e);
      if (id === visning) app.innerHTML = `${Ikoner.tilbage('#/profil')}<h2>Beskeder</h2><p class="tekst">${ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Beskederne kunne ikke hentes. Prøv igen om lidt.'}</p>`;
      return;
    }
    if (id !== visning) return;
    // Beskeder A: «Venter på dit svar» (venneanmodninger og tilbud om opskrifter, med svarknapper) og «Tidligere» (afgørelser, advarsler og svar)
    const venter = v.til_mig.length + t.length + hi.length, tidligere = Anmeld.beskederHtml(m) + TipForslag.svarHtml(ts) + gemtHtml(gm);
    const venKort = p => Profil.besked({ ikon: p.ikon, navn: esc(p.navn), tekst: 'Vil være venner med dig', tpid: 've-anmodning', tpinst: p.id,
      nej: `<button type="button" class="knap" data-h="venSvar" data-v="nej:${esc(p.id)}" aria-label="Nej tak til ${esc(p.navn)}">Nej tak</button>`,
      ja: `<button type="button" class="knap gem" data-h="venSvar" data-v="ja:${esc(p.id)}" aria-label="Ja tak til ${esc(p.navn)}">Ja tak</button>` });
    const tilbudKort = x => Profil.besked({ ikon: x.fra && x.fra.ikon, navn: x.fra ? esc(x.fra.navn) : 'En tidligere bruger', tekst: `Vil give dig opskriften «${esc(x.titel)}»`, tpid: 'pv-tilbud', tpinst: x.opskrift,
      lille: `Siger du ja, bliver den din og privat, til du deler den.${x.fra ? '' : ' Siger du nej, slettes den.'} Svar senest ${dato(x.udloeber)}.`,
      nej: `<button type="button" class="knap" data-tpid="pv-tilbud-nej" data-h="tilbudSvar" data-v="nej:${esc(x.opskrift)}">Nej tak</button>`,
      ja: `<button type="button" class="knap gem" data-tpid="pv-tilbud-ja" data-h="tilbudSvar" data-v="ja:${esc(x.opskrift)}">Tag imod</button>` });
    // En invitation til en husstand (husstand_inviter, 2.60.1): Nej tak eller Gå med. Siger man ja, bliver man også venner.
    const invKort = x => Profil.besked({ ikon: x.fra && x.fra.ikon, navn: x.fra ? esc(x.fra.navn) : 'En tidligere bruger', tekst: `Inviterer dig til husstanden «${esc(x.navn)}»`, tpid: 'pv-invitation', tpinst: x.husstand,
      lille: `I deler opskrifter, tips, varer derhjemme, madplan og indkøb${x.fra ? ', og I bliver venner' : ''}. Svar senest ${dato(x.udloeber)}.`,
      nej: `<button type="button" class="knap" data-tpid="pv-inv-nej" data-h="invitationSvar" data-v="nej:${esc(x.husstand)}">Nej tak</button>`,
      ja: `<button type="button" class="knap gem" data-tpid="pv-inv-ja" data-h="invitationSvar" data-v="ja:${esc(x.husstand)}">Gå med</button>` });
    app.innerHTML = `${Ikoner.tilbage('#/profil')}
      <h1>Beskeder</h1>
      ${venter ? `<h2>Venter på dit svar <small class="tael" data-tpdata>${venter}</small></h2>
        ${hi.map(invKort).join('')}${v.til_mig.map(venKort).join('')}${t.map(tilbudKort).join('')}` : ''}
      ${tidligere.trim() ? `<h2>Tidligere</h2><div class="tidl" data-tpid="pv-tidligere">${tidligere}</div>` : ''}
      ${!venter && !tidligere.trim() ? '<p class="tomt">Ingen beskeder lige nu. Her kommer invitationer, venneanmodninger, tilbud om opskrifter og svar fra Rasmus.</p>' : ''}`;
  }

  // Gemte publicerede opskrifter, der ikke er publiceret mere (fase 13): titlen, hvorfor og hvornår. Ved «fjernet» Rasmus' regel, uden navne.
  const GEMT_GRUND = { privat: 'Ejeren har trukket den tilbage, så den ikke er publiceret mere.', slettet: 'Ejeren har slettet den.' };
  function gemtHtml(gm) {
    const ud = (gm || []).filter(g => g.forsvandt);
    if (!ud.length) return '';
    return `<h3>Gemte opskrifter, der er væk</h3>
      <ul class="ko-liste">${ud.map(g => `<li data-tpid="pv-gemt" data-tpinst="${esc(g.id)}">
        <p class="tekst">«<span data-tpdata>${esc(g.titel)}</span>» kan ikke ses mere (${dato(g.forsvandt)}).</p>
        <p class="lille">${g.grund === 'fjernet' ? `Rasmus har fjernet den, fordi den bryder ${g.grundlag === 'lov' ? 'loven' : '<a href="#/om/vilkaar">vilkårene</a>'}${g.regel ? `: <span data-tpdata>${esc(g.regel)}</span>` : ''}.` : GEMT_GRUND[g.grund] || ''}</p>
        <button type="button" class="knap" data-tpid="pv-gemt-fjern" data-h="gemtFjern" data-v="${esc(g.id)}">Fjern beskeden</button></li>`).join('')}</ul>`;
  }
  const invitationer = () => api('rpc/mine_invitationer', { method: 'POST', body: {} }).then(r => r || []);

  Object.assign(H, {
    privatlivHent(el) { hent(el); },
    async invitationSvar(el) {
      const [svar, hid] = el.dataset.v.split(':'), ja = svar === 'ja';
      el.disabled = true;
      try {
        const r = await api('rpc/husstand_invitation_svar', { method: 'POST', body: { husstand: hid, ja } });
        if (!ja) { toast('Du har sagt nej tak'); return beskeder(); }
        if (r && r.venter) { toast('Du er sat på ventelisten. En voksen skal sige ja.'); return beskeder(); }
        lager.gem('besked', r && r.ven ? 'Du er med i husstanden, og I er nu venner.' : 'Du er med i husstanden.');
        Konto.genstart('#/profil/husstande/' + enc(hid)); // husstandene hentes forfra
      } catch (e) {
        console.error(e); el.disabled = false;
        fejlbesked(ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : /findes ikke længere/.test(e.message) ? 'Invitationen er udløbet eller trukket tilbage.' : 'Dit svar blev ikke gemt. Prøv igen om lidt.');
      }
    },
    async tilbudSvar(el) {
      const [svar, o] = el.dataset.v.split(':');
      el.disabled = true;
      try {
        await api('rpc/overdragelse_svar', { method: 'POST', body: { opskrift: o, ja: svar === 'ja' } });
        toast(svar === 'ja' ? 'Opskriften er din nu' : 'Du har sagt nej tak');
        beskeder();
      } catch (e) {
        console.error(e); el.disabled = false;
        fejlbesked(ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : /findes ikke længere/.test(e.message) ? 'Tilbuddet er udløbet eller trukket tilbage.' : 'Dit svar blev ikke gemt. Prøv igen om lidt.');
      }
    }
  });

  return { side, slet, beskeder, tilbud, invitationer, zip };
})();
