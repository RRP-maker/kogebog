// Forslag til appens tips (profiler og husstande, fase 10, valg 36).
// Ejeren: «Foreslå til alle» og «Træk forslaget tilbage» på sit tip, svaret under Beskeder (tip_svar).
// Rasmus: køen «Foreslåede tips» i Værkstedet (#/vaerksted/tips) med Godkend, Godkend med rettelse og Afvis, og «Læg i appens tips» på sine egne.
// Rasmus ser kun tips, ejeren selv har foreslået (K1). Alt skrives gennem låste funktioner (10-deling.sql).
const TipForslag = (() => {
  const mig = () => Konto.aktivId();
  const fejl = (e, std) => fejlbesked(Deling.svarTekst(e, std));
  const dato = t => new Date(t).toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' }); // som i anmeld.js

  // Knappen på ens eget tip i listen (ekstra i knapper() i app.js)
  function knap(t) {
    if (!mig() || t.ejer !== mig()) return '';
    if (Profil.erUdvikler()) return `<button class="knap mini" data-tpid="tip-appens" data-h="tipTilAppen" data-v="${esc(t.id)}">${ik('gnist')} Læg i appens tips</button>`;
    return t.status === 'foreslaaet' ? `<button class="knap mini annuller" data-tpid="tip-traek" data-h="tipTraek" data-v="${esc(t.id)}">Træk forslaget tilbage</button>`
      : `<button class="knap mini" data-tpid="tip-foreslaa" data-h="tipForeslaa" data-v="${esc(t.id)}">${ik('gnist')} Foreslå til alle</button>`;
  }

  async function foreslaaArk(id) {
    let v = null;
    try { v = await Deling.hentVenner(); } catch (e) { console.error(e); }
    const d = ark(`<h2>Foreslå til alle</h2>
      ${v && !v.maa_dele ? '<p class="tekst">Din forælder skal give lov, før du kan foreslå tips til alle.</p><div class="rakke"><button class="knap annuller" type="button" data-h="lukArk">Luk</button></div>'
      : `<p class="tekst">Rasmus læser dit tip. Godkender han det, bliver det et af appens tips, og alle kan se det i opskrifterne.</p>
      <ul class="lille tf-liste"><li>Tippet står uden dit navn.</li><li>Rasmus kan rette det, og du kan ikke slette det bagefter.</li>
        <li>Det bliver stående, hvis du sletter din konto.</li><li>Skriv med dine egne ord. Kopiér ikke tekst fra bøger eller hjemmesider.</li></ul>
      <p class="lille">Du kan trække forslaget tilbage, indtil Rasmus har svaret.</p>
      <div class="rakke"><button class="knap annuller" type="button" data-tpid="fortryd" data-h="lukArk">Annuller</button>
        <button class="knap hoved" type="button" id="tf-ja">${ik('gnist')} Foreslå til alle</button></div>`}`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    const ja = $('#tf-ja', d);
    if (ja) ja.addEventListener('click', async () => {
      ja.disabled = true;
      try { await api('rpc/tip_foreslaa', { method: 'POST', body: { tip: id, ja: true } }); lukArk(); toast('Forslaget er sendt til Rasmus'); route(); }
      catch (e) { console.error(e); ja.disabled = false; fejl(e, 'Forslaget blev ikke sendt. Prøv igen om lidt.'); }
    });
  }

  // ---------- Svar under Beskeder ----------
  const svar = () => api('tip_svar?select=id,titel,godkendt,begrundelse,oprettet&order=oprettet.desc');
  function svarHtml(ts) {
    if (!ts || !ts.length) return '';
    return `<h3>Dine forslag til appens tips</h3>
      <ul class="ko-liste tf-svar">${ts.map(s => `<li data-tpid="tf-svar" data-tpinst="${esc(s.id)}">
        <p class="tekst">${s.godkendt ? `«<span data-tpdata>${esc(s.titel)}</span>» er nu et af appens tips. Det står uden dit navn i opskrifterne.`
          : `«<span data-tpdata>${esc(s.titel)}</span>» kom ikke med i appens tips. Du og husstanden kan stadig se det.`}</p>
        ${s.begrundelse ? `<p class="lille">Rasmus skrev: <span data-tpdata>${esc(s.begrundelse)}</span></p>` : ''}
        <p class="lille">${dato(s.oprettet)}. Beskeden slettes efter 90 dage.</p>
        <div class="rakke venstre"><button type="button" class="knap mini annuller" data-h="tipSvarFjern" data-v="${esc(s.id)}">Fjern beskeden</button></div></li>`).join('')}</ul>`;
  }

  // ---------- Køen i Værkstedet (#/vaerksted/tips) ----------
  async function koe() {
    const id = visning;
    henter();
    let t, ap;
    try { [t, ap] = await Promise.all([api('tips?status=eq.foreslaaet&select=id,titel,tekst,oprettet&order=oprettet'), api('tips?ejer=is.null&select=id,titel,tekst&order=titel')]); }
    catch (e) { console.error(e); if (id === visning) app.innerHTML = `${Ikoner.tilbage('#/vaerksted')}<h1>Foreslåede tips</h1><p class="tekst">${Deling.svarTekst(e, 'Forslagene kunne ikke hentes.')}</p>`; return; }
    if (id !== visning) return;
    const f = Vaerksted.fane.tf;
    app.innerHTML = `${Ikoner.tilbage('#/vaerksted')}
      <h1>Foreslåede tips</h1>
      <p class="lille">Godkend, ret eller afvis. Tips står uden navn.</p>
      ${Vaerksted.faner('tf', f, [['venter', 'Venter', t.length || ''], ['appens', 'Appens tips', ap.length || '']])}
      ${Vaerksted.panel('tf', f, 'venter', `<p class="lille">Du ser kun tips, som ejeren selv har foreslået. Godkender du et, bliver det et af appens tips uden navn, og du er ansvarlig for indholdet. Tjek, at teksten er skrevet med egne ord. Afviste tips ser kun ejeren, med dit svar.</p>
        ${t.length ? t.map(x => `<article class="kort vk-tip" data-tpid="tf-forslag" data-tpinst="${esc(x.id)}"><strong class="vk-tip-t" data-tpdata>${esc(x.titel)}</strong>
          <p class="tekst" data-tpdata>${esc(x.tekst)}</p><small class="lille">Fra en bruger · ${dato(x.oprettet)}</small>
          <div class="vk-tre"><button class="knap annuller" data-tpid="tf-afvis" data-h="tipAfvis" data-v="${esc(x.id)}">Afvis</button>
            <button class="knap tilpas" data-tpid="tf-ret" data-h="tipRet" data-v="${esc(x.id)}">${ik('blyant')} Ret</button>
            <button class="knap gem" data-tpid="tf-godkend" data-h="tipGodkend" data-v="${esc(x.id)}">${ik('tjek')} Godkend</button></div></article>`).join('')
          : '<p class="tomt">Ingen forslag lige nu.</p>'}`)}
      ${Vaerksted.panel('tf', f, 'appens', ap.length ? `<div class="kort pr-rk-liste" data-tpid="tf-appens">${ap.map(x => `<div class="pr-rk" data-tpid="tf-appens-tip" data-tpinst="${esc(x.id)}">${ik('paere')}<span class="pr-rk-t"><span data-tpdata>${esc(x.titel)}</span></span></div>`).join('')}</div>` : '<p class="tomt">Appen har ingen egne tips endnu.</p>')}`;
    app._forslag = t;
  }
  const forslag = id => (app._forslag || []).find(x => x.id === id) || {};

  // Ét ark til «Godkend med rettelse» og «Afvis»
  function formArk(titel, felter, knapTekst, knapKl, send) {
    const d = ark(`<h2>${titel}</h2>
      <form id="tf-form" novalidate>
        <p class="fejlboks" id="tf-fejl" role="alert" hidden></p>
        ${felter}
        <div class="rakke"><button class="knap annuller" type="button" data-tpid="fortryd" data-h="lukArk">Annuller</button><button class="knap ${knapKl}" type="submit">${knapTekst}</button></div>
      </form>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    $('#tf-form', d).addEventListener('submit', async e => {
      e.preventDefault();
      const boks = $('#tf-fejl', d), knap = e.submitter || $('[type=submit]', d), f = e.target.elements;
      const tom = [...f].find(x => (x.tagName === 'TEXTAREA' || x.type === 'text') && !x.value.trim());
      if (tom) { boks.textContent = tom.dataset.fejl; boks.hidden = false; tom.setAttribute('aria-invalid', 'true'); tom.focus(); return; }
      knap.disabled = true;
      try { await send(f); lukArk(); koe(); }
      catch (err) { console.error(err); knap.disabled = false; boks.textContent = Deling.svarTekst(err); boks.hidden = false; }
    });
  }

  Object.assign(H, {
    tipForeslaa(el) { foreslaaArk(el.dataset.v); },
    async tipTraek(el) {
      el.disabled = true;
      try { await api('rpc/tip_foreslaa', { method: 'POST', body: { tip: el.dataset.v, ja: false } }); toast('Forslaget er trukket tilbage'); route(); }
      catch (e) { console.error(e); el.disabled = false; fejl(e, 'Forslaget blev ikke trukket tilbage. Prøv igen om lidt.'); }
    },
    async tipTilAppen(el) {
      if (!(await bekraeft('Vil du lægge tippet i appens tips? Alle kan se det i opskrifterne, uden navn.', 'Læg i appens tips'))) return;
      el.disabled = true;
      try { await api('rpc/tip_godkend', { method: 'POST', body: { tip: el.dataset.v } }); toast('Tippet er et af appens tips nu'); route(); }
      catch (e) { console.error(e); el.disabled = false; fejl(e); }
    },
    async tipSvarFjern(el) {
      el.disabled = true;
      try { await api(`tip_svar?id=eq.${enc(el.dataset.v)}`, { method: 'DELETE' }); el.closest('li').remove(); toast('Beskeden er fjernet'); }
      catch (e) { console.error(e); el.disabled = false; fejl(e); }
    },
    async tipGodkend(el) {
      if (!(await bekraeft(`Vil du godkende «${forslag(el.dataset.v).titel}»? Det bliver et af appens tips uden navn.`, 'Godkend'))) return;
      el.disabled = true;
      try { await api('rpc/tip_godkend', { method: 'POST', body: { tip: el.dataset.v } }); toast('Godkendt'); koe(); }
      catch (e) { console.error(e); el.disabled = false; fejl(e); }
    },
    tipRet(el) {
      const x = forslag(el.dataset.v);
      formArk('Godkend med rettelse', `<label for="tf-titel">Navn</label><input id="tf-titel" name="titel" type="text" autocomplete="off" value="${esc(x.titel)}" data-fejl="Skriv et navn.">
        <label for="tf-tekst">Tip</label><textarea id="tf-tekst" name="tekst" rows="5" data-fejl="Skriv tippet.">${esc(x.tekst)}</textarea>
        <small>Ejeren får besked om, at tippet er godkendt, men ikke om rettelsen.</small>`, `${ik('tjek')} Godkend`, 'gem',
      f => api('rpc/tip_godkend', { method: 'POST', body: { tip: x.id, titel: f.titel.value.trim(), tekst: f.tekst.value.trim() } }).then(() => toast('Godkendt med rettelse')));
    },
    tipAfvis(el) {
      const x = forslag(el.dataset.v);
      formArk(`Afvis «${esc(x.titel)}»`, `<label for="tf-grund">Begrundelse</label><small id="tf-grund-hint">Ejeren ser den under Beskeder. Skriv kort og venligt, fx «Står allerede i appens tips».</small>
        <textarea id="tf-grund" name="grund" rows="3" maxlength="300" aria-describedby="tf-grund-hint" data-fejl="Skriv en kort begrundelse."></textarea>`, 'Afvis', 'hoved',
      f => api('rpc/tip_afvis', { method: 'POST', body: { tip: x.id, begrundelse: f.grund.value.trim() } }).then(() => toast('Afvist. Ejeren får besked')));
    }
  });

  return { knap, svar, svarHtml, koe };
})();
