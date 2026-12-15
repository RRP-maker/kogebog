// Børn (profiler og husstande, fase 11): statussiderne for et barn (venter på en forælder, pause, 15 år), samtykkelinket
// (#/samtykke/<token>), siden for forældre (#/profil/boern og #/profil/boern/<id>) og de fire tilladelser (valg 16-18 og 33).
// Hvem der må hvad, afgøres i databasen (supabase/profiler/11-boern.sql). Databasens egne fejlbeskeder vises med Deling.svarTekst.
const Boern = (() => {
  const dato = d => new Date(String(d).length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' });
  const om30 = d => new Date(new Date(d).getTime() + 30 * 864e5);
  const gen = Om.genitiv;
  const MAANEDER = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
  const TILLADELSER = [
    ['dele_ude', 'Dele uden for husstanden', 'Dele opskrifter med venner og bestemte personer og foreslå tips til alle.'],
    ['venner', 'Have venner', 'Sende og sige ja til venneanmodninger.'],
    ['modtage_ude', 'Få opskrifter fra andre', 'Få opskrifter fra venner og andre uden for husstanden.'],
    ['findes', 'Kunne findes ved søgning', 'Andre kan finde navnet ved at søge. Det skal også slås til under Venner.']];
  const fejlTekst = (e, std) => Deling.svarTekst(e, std);
  // Efter «Slet konto»: filerne i lageret ryddes, og kontoen logges ud på enheden (som i privatliv.js)
  async function efterSletning(m, besked) {
    fetch(`${SUPABASE_URL}/functions/v1/rydning`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', keepalive: true }).catch(() => {});
    if (m) { await Konto.logUd(m, false); lager.gem('besked', besked); Konto.genstart('#/log-ind'); }
  }

  // ---------- Barnets egne sider, når kontoen ikke er aktiv ----------
  const fod = () => { const k = Konto.aktiv(); return `<div class="rakke">
      ${k ? `<button type="button" class="knap" data-h="kontoUd" data-v="${esc(k.id)}" data-tpid="bn-log-ud">Log ud</button>` : ''}
      <a class="knap" data-tpid="bn-om" href="#/om/boern">${ik('hjaelp')} Til børn og unge</a></div>`; };
  const tjekIgen = `<button type="button" class="knap" data-tpid="bn-tjek" data-h="boernTjek">${ik('genindlaes')} Tjek igen</button>`;
  function spaerret() {
    const k = Profil.konto() || {};
    if (k.status === 'laast') return venter(k);
    if (k.status === 'pause') { // Spærret konto (Sider E, 2.60.0)
      app.innerHTML = `<div class="venter-ill" aria-hidden="true">${ik('gryde')}<span class="ur-p">${ik('ur')}</span></div>
        <h1 class="midt-t">Din konto er på pause</h1>
        <p class="lille midt">Din forælder har trukket sit ja tilbage. Derfor kan du ikke bruge Kogebogen lige nu.</p>
        <div class="kort glas" data-tpid="bn-slettes"><p class="lille">Kontoen bliver slettet den <b data-tpdata>${dato(om30(k.pause_fra))}</b>. Du får en mail 7 dage før.</p></div>
        <button type="button" class="knap hoved bred" data-tpid="bn-bed" data-h="boernBed">${ik('person')} Bed din forælder om et nyt ja</button>
        <button type="button" class="knap bred" data-tpid="pv-hent" data-h="privatlivHent">${ik('hent')} Hent dine opskrifter</button>
        <p class="lille midt" id="pv-status" role="status" data-tpdata></p>
        <button type="button" class="knap bred" data-tpid="bn-tjek" data-h="boernTjek">${ik('genindlaes')} Tjek igen</button>
        <a class="link midt-l" data-tpid="bn-skift" href="#/profil/konti">Skift konto</a>`;
      return;
    }
    if (k.status === 'accept') return femten();
    app.innerHTML = `<h2>Kontoen bliver slettet</h2><p class="tekst">Du kan ikke bruge kontoen mere.</p>${fod()}`;
  }

  // Børn B (Sider E, 2.60.0): tre trin. Kontoen er lavet, en forælder siger ja, gå i gang.
  function venter(k) {
    const navn = (Konto.aktiv() || {}).navn || '';
    app.innerHTML = `<h1>Næsten klar${navn ? `, <span data-tpdata>${esc(navn)}</span>` : ''}</h1>
      <ol class="trin3 kort glas" data-tpid="bn-trin">
        <li class="gjort"><div class="besk-top"><span class="nr hik" aria-hidden="true">${ik('tjek')}</span><span class="besk-t"><strong>Din konto er lavet</strong><small>Navn og ikon er gemt</small></span></div></li>
        <li class="nu" aria-current="step"><div class="besk-top"><span class="nr hik" aria-hidden="true">2</span><span class="besk-t"><strong>En forælder siger ja</strong><small>Send linket til din mor eller far, eller lad dem skanne QR-koden</small></span></div>
          <div class="to-knap"><button type="button" class="knap" data-tpid="bn-qr" data-h="boernLink">Vis QR-kode</button><button type="button" class="knap hoved" data-tpid="bn-lav-link" data-h="boernSend">Send link</button></div></li>
        <li><div class="besk-top"><span class="nr hik" aria-hidden="true">3</span><span class="besk-t"><strong>Gå i gang</strong><small>Tryk «Tjek igen», når din forælder har sagt ja</small></span></div></li></ol>
      <p class="lille">Din forælder bestemmer, hvad du må. Fx om du må have venner.</p>
      <button type="button" class="knap bred" data-tpid="bn-tjek" data-h="boernTjek">${ik('genindlaes')} Tjek igen</button>
      <p class="lille">Siger ingen ja inden den <span data-tpdata>${dato(om30(k.oprettet || Date.now()))}</span>, bliver kontoen slettet igen.</p>
      <details class="ko-privat" data-tpid="bn-privat"><summary>Sådan bruger Kogebogen dine data</summary>${Om.BOERN}</details>
      ${fod()}
      <button type="button" class="link midt-l" data-tpid="bn-slet" data-h="boernSletMig">Slet kontoen</button>`;
  }

  function femten() {
    app.innerHTML = `<h2>Du er 15 nu</h2>
      <p class="tekst">Nu bestemmer du selv over din konto. Din forælder kan ikke se dine private opskrifter mere, og du må selv dele og få venner. «Kan findes ved søgning» er stadig slået fra, til du selv slår det til.</p>
      <p class="tekst">Fra nu af gælder de samme vilkår som for voksne. Læs dem, og tryk «Jeg accepterer» for at bruge Kogebogen videre.</p>
      <div class="rakke"><button type="button" class="knap" data-tpid="vk-vilkaar" data-h="omArk" data-v="vilkaar">Læs vilkårene</button>
        <button type="button" class="knap" data-tpid="vk-privatliv" data-h="omArk" data-v="privatliv">Læs privatlivsteksten</button></div>
      <button type="button" class="knap hoved" data-tpid="vk-accepter" data-h="boernAccepter">${ik('tjek')} Jeg accepterer</button>
      <p class="lille">Vil du ikke? Så kan du slette kontoen. Alt, du har lavet, bliver slettet.</p>
      <div class="rakke"><button type="button" class="knap annuller" data-tpid="bn-slet" data-h="boernSletMig">Slet kontoen</button>
        ${Konto.aktiv() ? `<button type="button" class="knap" data-h="kontoUd" data-v="${esc(Konto.aktivId())}" data-tpid="bn-log-ud">Log ud</button>` : ''}</div>`;
  }

  // ---------- Samtykkelinket (#/samtykke/<token>) ----------
  async function samtykke(token) {
    const titel = 'Sig ja til et barns konto';
    if (!Konto.aktiv()) {
      lager.gem('ventendeLink', `#/samtykke/${token}`);
      const kv = await api('rpc/link_kort', { method: 'POST', body: { token } }).catch(() => null);
      if (!kv || kv.slags !== 'samtykke') { app.innerHTML = `${Ikoner.tilbage('#/log-ind')}${Profil.linkDoed(titel)}`; return; }
      const navn = `<span data-tpdata>${esc(kv.fra || 'Et barn')}</span>`;
      app.innerHTML = `${Ikoner.tilbage('#/log-ind')}${Profil.forhaand('person', `Sig ja til <span data-tpdata>${esc(gen(kv.fra || 'barnet'))}</span> konto`, `${navn} er under 15 år`, 'sk-top')}
        <p class="tekst">${navn} vil bruge Kogebogen og beder dig om lov. Kun en forælder med forældremyndighed kan sige ja.</p>
        <p class="lille">Log ind, eller opret en konto som voksen. Så kommer du tilbage hertil.</p>
        <a class="knap hoved bred" data-tpid="sk-log-ind" href="#/log-ind">${ik('laasop')} Log ind eller opret konto</a>`;
      return;
    }
    henter();
    await Profil.klar;
    const id = visning;
    let v;
    try { v = await api('rpc/link_vis', { method: 'POST', body: { token } }); }
    catch (e) { console.error(e); if (id === visning) app.innerHTML = `${Ikoner.tilbage('#/profil')}<h2>${titel}</h2><p class="tekst">${ingenNet(e) ? 'Ingen forbindelse. Tjek nettet, og prøv igen.' : 'Linket virker ikke mere. Det kan være for gammelt eller allerede brugt. Bed barnet om et nyt.'}</p>`; return; }
    if (id !== visning) return;
    if (v.slags !== 'samtykke' || !v.fra) { app.innerHTML = `${Ikoner.tilbage('#/profil')}<h2>${titel}</h2><p class="tekst">Linket er til noget andet. Bed om et nyt.</p>`; return; }
    if (!Profil.erVoksen()) { app.innerHTML = `${Ikoner.tilbage('#/profil')}<h2>${titel}</h2><p class="tekst">Kun en voksen kan sige ja. Giv linket til din forælder.</p>`; return; }
    const navn = v.fra.navn, n = esc(navn);
    const mine = Profil.alleHus().filter(h => h.medlemmer.some(m => m.id === Profil.mig() && m.voksen));
    const aar = new Date().getFullYear();
    app.innerHTML = `${Ikoner.tilbage('#/profil')}
      ${Profil.forhaand(v.fra.ikon, `Sig ja til <span data-tpdata>${esc(gen(navn))}</span> konto`, `<span data-tpdata>${n}</span> er under 15 år`, 'sk-barn')}
      <p class="tekst"><span data-tpdata>${n}</span> vil bruge Kogebogen. Efter loven skal en forælder sige ja.</p>
      <h2>Det siger du ja til</h2>
      ${Om.SAMTYKKE(navn)}
      <form id="sk-form" novalidate>
        <p class="fejlboks" id="sk-fejl" role="alert" tabindex="-1" hidden></p>
        <label class="skift" data-tpid="sk-myndighed"><input type="checkbox" id="sk-myndighed"> <span>Jeg har forældremyndigheden over <span data-tpdata>${n}</span></span></label>
        <fieldset class="kilde-valg" data-tpid="sk-foedt"><legend>Hvornår er <span data-tpdata>${n}</span> født?</legend>
          <p class="lille" id="sk-foedt-hint">Kogebogen gemmer kun datoen for 15-årsdagen. Så ved appen, hvornår <span data-tpdata>${n}</span> selv bestemmer.</p>
          <div class="to-felt"><span class="felt-g"><label for="sk-maaned">Måned</label>
          <select id="sk-maaned" data-tpid="sk-maaned" autocomplete="off" data-hint="sk-foedt-hint" aria-describedby="sk-foedt-hint"><option value="">Vælg</option>${MAANEDER.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('')}</select>
          </span><span class="felt-g"><label for="sk-aar">År</label>
          <select id="sk-aar" data-tpid="sk-aar" autocomplete="off" data-hint="sk-foedt-hint" aria-describedby="sk-foedt-hint"><option value="">Vælg</option>${Array.from({ length: 16 }, (_, i) => aar - i).map(a => `<option value="${a}">${a}</option>`).join('')}</select></span></div></fieldset>
        ${mine.length === 1 ? `<fieldset class="seg-rod" data-tpid="sk-husstand" id="sk-husstand"><legend>Skal <span data-tpdata>${n}</span> være med i <span data-tpdata>${esc(mine[0].navn)}</span>?</legend>
          <div class="seg"><label class="knap"><input type="radio" name="sk-hus" value="${esc(mine[0].id)}" class="sr"><span>Ja</span></label><label class="knap"><input type="radio" name="sk-hus" value="" class="sr"><span>Ikke nu</span></label></div>
          <p class="lille">I en husstand deler I varer, madplan og indkøb. Du kan også invitere <span data-tpdata>${n}</span> senere.</p></fieldset>`
        : mine.length ? `<fieldset class="kilde-valg" data-tpid="sk-husstand" id="sk-husstand"><legend>Skal <span data-tpdata>${n}</span> med i en husstand?</legend>
          ${mine.map(h => `<label class="skift"><input type="radio" name="sk-hus" value="${esc(h.id)}"> <span>Ja, i <span data-tpdata>${esc(h.navn)}</span></span></label>`).join('')}
          <label class="skift"><input type="radio" name="sk-hus" value=""> <span>Ikke nu</span></label>
          <p class="lille">I en husstand deler I varer, madplan og indkøb. Du kan også invitere <span data-tpdata>${n}</span> senere.</p></fieldset>` : ''}
        <div class="to-knap" data-tpid="sk-svar"><a class="knap annuller" data-tpid="sk-annuller" href="#/profil">Annuller</a>
          <button type="submit" class="knap gem" data-tpid="sk-ja">${ik('tjek')} Sig ja</button></div>
      </form>`;
    const form = $('#sk-form'), boks = $('#sk-fejl'), knap = $('[type=submit]', form);
    const fejl = (felt, t) => {
      form.querySelectorAll('[aria-invalid]').forEach(f => { f.removeAttribute('aria-invalid'); f.setAttribute('aria-describedby', f.dataset.hint || ''); });
      boks.textContent = t; boks.hidden = false;
      if (felt) { felt.setAttribute('aria-invalid', 'true'); felt.setAttribute('aria-describedby', ['sk-fejl', felt.dataset.hint].filter(Boolean).join(' ')); felt.focus(); } else boks.focus();
    };
    form.addEventListener('submit', async e => {
      e.preventDefault(); boks.hidden = true;
      const myn = $('#sk-myndighed'), md = $('#sk-maaned'), ar = $('#sk-aar'), hv = form.querySelector('input[name=sk-hus]:checked');
      if (!myn.checked) return fejl(myn, `Sæt hak, hvis du har forældremyndigheden. Har du ikke det, så giv linket til en, der har.`);
      if (!md.value) return fejl(md, 'Vælg måneden.');
      if (!ar.value) return fejl(ar, 'Vælg året.');
      if (mine.length && !hv) return fejl(form.querySelector('input[name=sk-hus]'), 'Vælg en husstand eller «Ikke nu».');
      knap.disabled = true;
      try {
        const barn = await api('rpc/barn_godkend', { method: 'POST', body: { token, foraeldremyndighed: true, maaned: Number(md.value), aar: Number(ar.value),
          tekstversion: Om.SAMTYKKE_VERSION, husstand: hv && hv.value ? hv.value : null } });
        lager.gem('besked', `${navn} kan nu bruge Kogebogen.`);
        Konto.genstart('#/profil/boern/' + enc(barn)); // husstandene hentes forfra
      } catch (err) { console.error(err); knap.disabled = false; fejl(null, fejlTekst(err, 'Dit ja blev ikke gemt. Prøv igen om lidt.')); }
    });
  }

  // ---------- Siden for forældre og voksne i barnets husstande ----------
  let B = [];
  const hent = async () => (B = await api('rpc/mine_boern', { method: 'POST', body: {} }) || []);
  const venterAntal = b => (b.venter || []).length;
  // Alderen regnes ud fra datoen, barnet fylder 15 (det eneste, appen gemmer om alderen)
  function alder(b) { if (!b.femten) return ''; const f = new Date(b.femten + 'T12:00:00'), nu = new Date(); let a = 15 - (f.getFullYear() - nu.getFullYear()); if (new Date(nu.getFullYear(), f.getMonth(), f.getDate()) > nu) a -= 1; return a >= 0 && a < 15 ? `${a} år` : ''; }
  function underTekst(liste) {
    const n = liste.reduce((s, b) => s + venterAntal(b), 0);
    return n ? (n === 1 ? 'Et barn venter på dit ja' : `${n} ting venter på dit ja`) : liste.map(b => b.navn).join(', ');
  }
  function statusTekst(b) {
    if (!b.foraelder) return 'Du kan give lov';
    if (b.status === 'pause') return `På pause. Slettes den ${dato(b.slettes)}`;
    if (venterAntal(b)) return 'Venter på dit ja';
    return 'Du administrerer';
  }
  async function liste() {
    henter();
    const id = visning;
    try { await hent(); } catch (e) { console.error(e); if (id === visning) app.innerHTML = `${Ikoner.tilbage('#/profil')}<h1>Børn</h1><p class="tekst">${fejlTekst(e, 'Børnene kunne ikke hentes. Prøv igen om lidt.')}</p>`; return; }
    if (id !== visning) return;
    // Børn A: «Venter på dit ja» står øverst (et kort pr. barn og husstand), så børnene i dine husstande
    const venter = B.filter(b => b.foraelder).flatMap(b => (b.venter || []).map(h => ({ b, h })));
    const kort = ({ b, h }) => Profil.besked({ ikon: b.ikon, navn: esc(b.navn), tekst: `Vil med i husstanden ${esc(h.navn)}`, tpid: 'bn-venter', tpinst: b.id + h.id,
      lille: h.voksne.length ? `Voksne i husstanden: ${esc(h.voksne.join(', '))}.` : 'Der er ingen voksne i husstanden.',
      nej: `<button type="button" class="knap" data-tpid="bn-hus-nej" data-h="boernHus" data-v="${esc(b.id)}:${esc(h.id)}:nej" aria-label="Nej tak til ${esc(h.navn)} for ${esc(b.navn)}">Nej tak</button>`,
      ja: `<button type="button" class="knap gem" data-tpid="bn-hus-ja" data-h="boernHus" data-v="${esc(b.id)}:${esc(h.id)}:ja" aria-label="Ja tak til ${esc(h.navn)} for ${esc(b.navn)}">Ja tak</button>` });
    const raekke = b => `<a class="pr-rk" data-tpid="pr-barn" data-tpinst="${esc(b.id)}" href="#/profil/boern/${enc(b.id)}">${Profil.avatar(b.ikon)}<span class="pr-rk-t"><span data-tpdata>${esc(b.navn)}${alder(b) ? `, ${alder(b)}` : ''}</span><small data-tpdata>${esc(statusTekst(b))}</small></span><span class="pil" aria-hidden="true">${ik('frem')}</span></a>`;
    app.innerHTML = `${Ikoner.tilbage('#/profil')}
      <h1>Børn</h1>
      <p class="lille">Børn under 15 år, du administrerer, eller som er med i en af dine husstande.</p>
      ${venter.length ? `<h2>Venter på dit ja</h2>${venter.map(kort).join('')}` : ''}
      <h2>${Profil.alleHus().length > 1 ? 'Børn i dine husstande' : 'Børn i din husstand'}</h2>
      ${B.length ? `<div class="kort pr-rk-liste" data-tpid="pr-boern-liste">${B.map(raekke).join('')}</div>`
        : '<p class="tomt">Her er ingen børn. Har et barn sendt dig et link, så åbn det her på enheden.</p>'}
      <p class="lille">Alt er slået fra, til en voksen slår det til. Vil et barn have en konto, opretter barnet den selv og sender dig et link. Så siger du ja her i appen.</p>`;
  }

  async function barn(bid) {
    henter();
    const id = visning;
    try { await hent(); } catch (e) { console.error(e); if (id === visning) app.innerHTML = `${Ikoner.tilbage('#/profil/boern')}<h2>Børn</h2><p class="tekst">${fejlTekst(e, 'Siden kunne ikke hentes. Prøv igen om lidt.')}</p>`; return; }
    if (id !== visning) return;
    const b = B.find(x => x.id === bid);
    if (!b) { app.innerHTML = `${Ikoner.tilbage('#/profil/boern')}<p class="tomt">Barnet findes ikke her. Det kan være fyldt 15 eller slettet.</p>`; return; }
    const n = esc(b.navn), g = esc(gen(b.navn)), t = b.tilladelser || {};
    const pause = b.status === 'pause', hus = (b.husstande || []).map(h => h.navn).join(', ');
    const lov = ([k, navn, hint]) => `<label class="kontaktr" for="bn-k-${k}" data-tpid="bn-lov-raekke" data-tpinst="${k}"><span class="kr-t"><span class="kr-n">${navn}</span><small id="bn-h-${k}">${hint}</small></span>
      <input type="checkbox" class="kontakt" id="bn-k-${k}" data-lov="${k}" aria-describedby="bn-h-${k}"${t[k] ? ' checked' : ''}${pause ? ' disabled' : ''}></label>`;
    const voksenRk = (p, hoejre) => `<li class="pr-rk" data-tpid="bn-foraelder" data-tpinst="${esc(p.id)}">${Profil.avatar(p.ikon)}<span class="pr-rk-t"><span data-tpdata>${p.id === Profil.mig() ? 'Dig' : esc(p.navn)}</span><small data-tpdata>${hoejre.under}</small></span>${hoejre.knap || ''}</li>`;
    app.innerHTML = `${Ikoner.tilbage('#/profil/boern')}
      <section class="kort pr-kort" data-tpid="bn-top"><div class="pr-top"><span class="avatar" aria-hidden="true">${ik(b.ikon || 'person')}</span>
        <div class="pr-navn"><h1 class="pr-navnet" data-tpdata>${n}</h1><small data-tpdata>${[alder(b), hus].filter(Boolean).map(esc).join(' · ')}</small></div></div></section>
      ${b.foraelder ? (pause ? `<p class="fejlboks" data-tpid="bn-pause">Kontoen er på pause og bliver slettet den ${dato(b.slettes)}.</p>`
        : b.femten ? `<p class="lille" data-tpdata>Bestemmer selv fra den ${dato(b.femten)}.</p>` : '') : ''}
      ${b.foraelder && venterAntal(b) ? `<h2>Venter på dit ja</h2>${b.venter.map(h => Profil.besked({ ikon: b.ikon, navn: n, tekst: `Vil med i husstanden ${esc(h.navn)}`, tpid: 'bn-venter', tpinst: h.id,
          lille: h.voksne.length ? `Voksne i husstanden: ${esc(h.voksne.join(', '))}.` : 'Der er ingen voksne i husstanden.',
          nej: `<button type="button" class="knap" data-tpid="bn-hus-nej" data-h="boernHus" data-v="${esc(b.id)}:${esc(h.id)}:nej">Nej tak</button>`,
          ja: `<button type="button" class="knap gem" data-tpid="bn-hus-ja" data-h="boernHus" data-v="${esc(b.id)}:${esc(h.id)}:ja">Ja tak</button>` })).join('')}` : ''}
      <h2>Det må <span data-tpdata>${n}</span></h2>
      <div class="kort" data-tpid="bn-lov" role="group" aria-label="Det må ${n}">${TILLADELSER.map(lov).join('')}</div>
      <p class="lille">Alt er slået fra, til en voksen slår det til. Det gælder med det samme.</p>
      ${!b.foraelder ? `<p class="lille">Du er voksen i en af <span data-tpdata>${g}</span> husstande, så du kan give lov. Kun en administrerende voksen kan se de private opskrifter og trække samtykket tilbage.</p>` : `
      <h2>Administrerende voksne</h2>
      <ul class="kort pr-rk-liste" data-tpid="bn-voksne">${b.foraeldre.map(p => voksenRk(p, { under: `Administrerer ${n}` })).join('')}</ul>
      ${(b.kan_blive_foraelder || []).map(p => `<button type="button" class="knap bred" data-tpid="bn-goer-foraelder" data-tpinst="${esc(p.id)}" data-h="boernForaelder" data-v="${esc(b.id)}:${esc(p.id)}">Gør ${esc(p.navn)} til administrerende</button>`).join('')}
      ${(b.kan_blive_foraelder || []).length ? `<p class="lille">Andre voksne i <span data-tpdata>${g}</span> husstande kan give lov. Gør du dem til administrerende, kan de også se de private opskrifter, sige ja til nye husstande og trække samtykket tilbage.</p>` : ''}
      <h2><span data-tpdata>${g}</span> opskrifter</h2>
      ${b.opskrifter.length ? `<div class="kort pr-rk-liste" data-tpid="bn-opskrifter">${b.opskrifter.map(o => `<a class="pr-rk" data-tpid="bn-opskrift" href="#/opskrifter/${enc(o.id)}">${ik(o.privat ? 'laas' : 'gryde')}<span class="pr-rk-t"><span data-tpdata>${esc(o.titel || 'Uden titel')}</span>${o.privat ? '<small>Privat</small>' : ''}</span><span class="pil" aria-hidden="true">${ik('frem')}</span></a>`).join('')}</div>`
        : `<p class="tomt"><span data-tpdata>${n}</span> har ingen opskrifter endnu.</p>`}
      <p class="lille">Du kan se dem, også de private, indtil <span data-tpdata>${n}</span> fylder 15. Det står i teksten til børn.</p>
      <h2>Samtykke</h2>
      <div class="kort" data-tpid="bn-samtykke">
      ${pause ? `<p class="tekst">Giver du lov igen, kan <span data-tpdata>${n}</span> bruge Kogebogen igen med det samme.</p>
          <button type="button" class="knap hoved bred" data-tpid="bn-igen" data-h="boernIgen" data-v="${esc(b.id)}">${ik('tjek')} Giv lov igen</button>`
        : `<p class="tekst">Du kan trække dit ja tilbage når som helst. Så sættes kontoen på pause og bliver slettet efter 30 dage, medmindre en administrerende voksen giver lov igen.</p>
          <button type="button" class="knap annuller bred" data-tpid="bn-traek" data-h="boernTraek" data-v="${esc(b.id)}">Træk dit ja tilbage</button>`}</div>
      <h2>Slet kontoen</h2>
      <p class="lille">Alt, <span data-tpdata>${n}</span> har lavet, bliver slettet med det samme.</p>
      <button type="button" class="knap slet bred" data-tpid="bn-slet-barn" data-h="boernSlet" data-v="${esc(b.id)}">${ik('slet')} Slet <span data-tpdata>${g}</span> konto</button>`}`;
    app.querySelectorAll('input[data-lov]').forEach(f => f.addEventListener('change', async () => {
      f.disabled = true;
      try { await api('rpc/barn_tilladelse', { method: 'POST', body: { barn: b.id, hvad: f.dataset.lov, til: f.checked } }); toast(f.checked ? 'Slået til' : 'Slået fra'); }
      catch (e) { console.error(e); f.checked = !f.checked; fejlbesked(fejlTekst(e, 'Det blev ikke gemt. Prøv igen om lidt.')); }
      finally { f.disabled = false; }
    }));
  }

  const find = id => B.find(x => x.id === id) || { navn: 'barnet' };
  // Samtykkelinket laves på knappen. Et link virker én gang i 14 dage.
  const DEL_TEKST = 'Vil du sige ja til, at jeg bruger Kogebogen?';
  async function samtykkeLink(el) {
    el.disabled = true;
    try { return location.origin + location.pathname + '#/samtykke/' + enc(await api('rpc/link_opret', { method: 'POST', body: { art: 'samtykke' } })); }
    catch (e) { console.error(e); fejlbesked(fejlTekst(e, 'Linket blev ikke lavet. Prøv igen om lidt.')); return null; }
    finally { el.disabled = false; }
  }
  const linkArk = url => Deling.linkArk({ titel: 'Link til din forælder', url, qrNavn: 'QR-kode med linket til din forælder', delTekst: DEL_TEKST,
    tekst: '<p class="lille">Send linket til din forælder, eller lad din forælder skanne QR-koden. Din forælder skal logge ind som voksen og sige ja. Linket virker én gang i 14 dage.</p>' });
  Object.assign(H, {
    boernTjek() { Konto.genstart('#/'); },
    async boernLink(el) { const url = await samtykkeLink(el); if (url) linkArk(url); },
    // «Send link»: telefonens del-menu, hvis den findes, ellers arket med QR og kopiér
    async boernSend(el) {
      const url = await samtykkeLink(el); if (!url) return;
      if (!navigator.share) return linkArk(url);
      try { await navigator.share({ text: DEL_TEKST, url }); } catch (e) { if (e.name !== 'AbortError') linkArk(url); }
    },
    // Pause: forælderen giver lov igen under Profil › Børn. Linket åbner appen.
    boernBed() {
      Deling.linkArk({ titel: 'Bed om et nyt ja', url: location.origin + location.pathname + '#/profil/boern', qrNavn: 'QR-kode med linket til Kogebogen',
        delTekst: 'Vil du give mig lov til at bruge Kogebogen igen? Du gør det under Profil › Børn.',
        tekst: '<p class="lille">Send beskeden til din forælder. Din forælder åbner Kogebogen, går til Profil › Børn, vælger dig og trykker «Giv lov igen».</p>' });
    },
    async boernAccepter(el) {
      el.disabled = true;
      try { await api('rpc/femten_accepter', { method: 'POST', body: { version: Om.VERSION } }); lager.gem('besked', 'Tak. Nu bestemmer du selv.'); Konto.genstart('#/'); }
      catch (e) { console.error(e); el.disabled = false; fejlbesked(fejlTekst(e, 'Dit svar blev ikke gemt. Prøv igen om lidt.')); }
    },
    async boernSletMig(el) {
      if (!(await bekraeft('Vil du slette din konto? Alt, du har lavet, bliver slettet. Det kan ikke fortrydes.', 'Slet'))) return;
      el.disabled = true;
      try { await api('rpc/konto_slet', { method: 'POST', body: {} }); }
      catch (e) { console.error(e); el.disabled = false; return fejlbesked(fejlTekst(e, 'Kontoen er ikke slettet. Prøv igen om lidt.')); }
      await efterSletning(Konto.aktivId(), 'Din konto er slettet.');
    },
    async boernHus(el) {
      const [bid, hid, svar] = el.dataset.v.split(':');
      el.disabled = true;
      try {
        await api(`rpc/barn_husstand_${svar === 'ja' ? 'godkend' : 'afvis'}`, { method: 'POST', body: { barn: bid, husstand: hid } });
        toast(svar === 'ja' ? `${find(bid).navn} er med i husstanden` : 'Du har sagt nej'); barn(bid);
      } catch (e) { console.error(e); el.disabled = false; fejlbesked(fejlTekst(e, 'Dit svar blev ikke gemt. Prøv igen om lidt.')); }
    },
    async boernForaelder(el) {
      const [bid, pid] = el.dataset.v.split(':'), b = find(bid), p = (b.kan_blive_foraelder || []).find(x => x.id === pid) || { navn: 'den voksne' };
      if (!(await bekraeft(`Vil du gøre ${p.navn} til administrerende voksen? ${p.navn} kan så se ${gen(b.navn)} private opskrifter, sige ja til nye husstande og trække samtykket tilbage.`, 'Gør til administrerende'))) return;
      el.disabled = true;
      try { await api('rpc/foraelder_tilfoej', { method: 'POST', body: { barn: bid, voksen: pid } }); toast(`${p.navn} administrerer nu ${b.navn}`); barn(bid); }
      catch (e) { console.error(e); el.disabled = false; fejlbesked(fejlTekst(e, 'Det blev ikke gemt. Prøv igen om lidt.')); }
    },
    async boernTraek(el) {
      const b = find(el.dataset.v);
      const slettes = dato(om30(Date.now()));
      if (!(await bekraeft(`Vil du trække dit ja tilbage? ${b.navn} kan ikke bruge Kogebogen, og kontoen bliver slettet den ${slettes}, medmindre en forælder giver lov igen.`, 'Træk tilbage'))) return;
      el.disabled = true;
      try { await api('rpc/samtykke_traek', { method: 'POST', body: { barn: b.id } }); toast('Kontoen er på pause'); barn(b.id); }
      catch (e) { console.error(e); el.disabled = false; fejlbesked(fejlTekst(e, 'Det blev ikke gemt. Prøv igen om lidt.')); }
    },
    boernIgen(el) {
      const b = find(el.dataset.v);
      const d = ark(`<h2>Giv lov igen</h2>${Om.SAMTYKKE(b.navn)}
        <div class="rakke"><button type="button" class="knap annuller" data-tpid="fortryd" data-h="lukArk">Annuller</button>
          <button type="button" class="knap hoved" id="bn-igen-ja">${ik('tjek')} Giv lov igen</button></div>`);
      $('.ark-bag', d).addEventListener('click', lukArk);
      $('#bn-igen-ja', d).addEventListener('click', async e => {
        const k = e.currentTarget; k.disabled = true;
        try { await api('rpc/samtykke_igen', { method: 'POST', body: { barn: b.id, tekstversion: Om.SAMTYKKE_VERSION } }); lukArk(); toast(`${b.navn} kan bruge Kogebogen igen`); barn(b.id); }
        catch (err) { console.error(err); k.disabled = false; fejlbesked(fejlTekst(err, 'Dit ja blev ikke gemt. Prøv igen om lidt.')); }
      });
    },
    async boernSlet(el) {
      const b = find(el.dataset.v);
      if (!(await bekraeft(`Vil du slette ${gen(b.navn)} konto? Alt, ${b.navn} har lavet, bliver slettet. Det kan ikke fortrydes.`, 'Slet'))) return;
      el.disabled = true;
      try { await api('rpc/konto_slet', { method: 'POST', body: { barn: b.id } }); }
      catch (e) { console.error(e); el.disabled = false; return fejlbesked(fejlTekst(e, 'Kontoen er ikke slettet. Prøv igen om lidt.')); }
      await efterSletning(null);
      toast(`${gen(b.navn)} konto er slettet`); location.hash = '#/profil/boern';
    }
  });

  return { spaerret, samtykke, liste, barn, hent, underTekst };
})();
