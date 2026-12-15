// Rasmus' adgang til private opskrifter (profiler og husstande, fase 12, valg 30, lovgivning K1 og K9).
// Rasmus: «Åbn en privat opskrift» i Værkstedet (#/vaerksted/adgang). Kun formålene fejlretning og hjælp, ejeren har bedt om, og altid med en begrundelse.
// Ejeren: loggen under Profil › Privatliv og data. Alt går gennem rasmus_aabn, som skriver loggen først (supabase/profiler/12-rasmus-adgang.sql). Ingen billeder.
const RasmusAdgang = (() => {
  const FORMAAL = { fejlretning: 'Fejlretning', hjaelp: 'Hjælp, som du bad om' };
  const tid = t => new Date(t).toLocaleString('da-DK', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

  // ---------- Rasmus (#/vaerksted/adgang) ----------
  function side() {
    app.innerHTML = `${Ikoner.tilbage('#/vaerksted')}
      <h1>Private opskrifter</h1>
      <div class="kort vk-opm" data-tpid="ra-info">${ik('laasop')}<span class="pr-rk-t"><strong>Alt skrives i ejerens log</strong><small>Kun til læsning. Ingen kan rette.</small></span></div>
      <p class="lille">Kun når en fejl ikke kan findes med tal, id'er eller logs, eller når ejeren har bedt om hjælp. Ikke ved anmeldelser og ikke for at forbedre appen. Ejeren ser formålet og begrundelsen under Privatliv og data. Billeder vises ikke. Loggen kan kun ejeren læse.</p>
      <div id="ra-svar"></div>
      <button type="button" class="knap hoved" data-tpid="ra-aabn-ark" data-h="raAabn">${ik('laasop')} Åbn en privat opskrift</button>`;
  }

  function formArk() {
    const d = ark(`<h2>Åbn en privat opskrift</h2>
      <form id="ra-form" novalidate>
        <p class="fejlboks" id="ra-fejl" role="alert" tabindex="-1" hidden></p>
        <label for="ra-id">Link eller id til opskriften</label>
        <input id="ra-id" data-tpid="ra-id" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" data-hint="ra-id-hint" aria-describedby="ra-id-hint">
        <small id="ra-id-hint">Fx linket, ejeren har sendt, eller id'et fra fejlbeskeden.</small>
        <fieldset class="kilde-valg" data-tpid="ra-formaal" id="ra-formaal"><legend>Formål</legend>
          <label class="skift"><input type="radio" name="ra-formaal" value="fejlretning"> <span>Fejlretning</span></label>
          <label class="skift"><input type="radio" name="ra-formaal" value="hjaelp"> <span>Hjælp, som ejeren har bedt om</span></label></fieldset>
        <label for="ra-grund">Begrundelse</label>
        <small id="ra-grund-hint">Ejeren læser den. Skriv fx «Du bad om hjælp på mail 1. dec.» eller hvilken fejl du leder efter.</small>
        <textarea id="ra-grund" data-tpid="ra-grund" rows="3" maxlength="500" data-hint="ra-grund-hint" aria-describedby="ra-grund-hint"></textarea>
        <div class="rakke"><button type="button" class="knap annuller" data-tpid="fortryd" data-h="lukArk">Annuller</button>
          <button type="submit" class="knap hoved" data-tpid="ra-aabn">${ik('laasop')} Åbn opskriften</button></div>
      </form>`);
    $('.ark-bag', d).addEventListener('click', lukArk);
    const form = $('#ra-form', d), boks = $('#ra-fejl', d), knap = $('[type=submit]', form);
    const fejl = (felt, t) => { // samme mønster som samtykket i boern.js
      form.querySelectorAll('[aria-invalid]').forEach(f => { f.removeAttribute('aria-invalid'); f.setAttribute('aria-describedby', f.dataset.hint || ''); });
      boks.textContent = t; boks.hidden = false;
      if (felt) { felt.setAttribute('aria-invalid', 'true'); felt.setAttribute('aria-describedby', ['ra-fejl', felt.dataset.hint].filter(Boolean).join(' ')); felt.focus(); } else boks.focus();
    };
    form.addEventListener('submit', async e => {
      e.preventDefault(); boks.hidden = true;
      const idFelt = $('#ra-id', d), grund = $('#ra-grund', d), fm = form.querySelector('input[name=ra-formaal]:checked');
      const oid = (idFelt.value.match(UUID) || [])[0];
      if (!oid) return fejl(idFelt, 'Sæt linket eller id\'et til opskriften ind.');
      if (!fm) return fejl(form.querySelector('input[name=ra-formaal]'), 'Vælg et formål.');
      if (grund.value.trim().length < 5) return fejl(grund, 'Skriv en begrundelse. Ejeren kan læse den.');
      knap.disabled = true;
      try { const r = await api('rpc/rasmus_aabn', { method: 'POST', body: { opskrift: oid, formaal: fm.value, begrundelse: grund.value.trim() } }); lukArk(); vis(r); }
      catch (err) { console.error(err); fejl(null, Deling.svarTekst(err, 'Opskriften kunne ikke åbnes. Prøv igen om lidt.')); }
      finally { knap.disabled = false; }
    });
  }
  Object.assign(H, { raAabn() { formArk(); } });

  // Kun til læsning. Samme opbygning som en delt importeret opskrift (deling.js), uden knapper.
  function vis(r) {
    const grp = ingGrupper(r), trin = trinAf(r), svar = $('#ra-svar');
    svar.innerHTML = `<article class="kort" data-tpid="ra-opskrift">
      <p class="lille">Åbnet og skrevet i ejerens log. Kun til læsning.</p>
      <h3 data-tpdata>${esc(r.titel || 'Uden titel')}</h3>
      ${r.beskrivelse ? `<p class="tekst" data-tpdata>${esc(r.beskrivelse)}</p>` : ''}
      <h3>Ingredienser</h3>${r.portioner ? `<p class="lille">${r.portioner} ${r.portioner === 1 ? 'portion' : 'portioner'}</p>` : ''}
      <ul class="ing">${grp.length ? grp.map(g => (g.navn ? `<li class="grp">${esc(g.navn)}</li>` : '') + g.ing.map(i => `<li><span>${esc(visIng(i))}</span></li>`).join('')).join('') : '<li class="lille">Ingen ingredienser.</li>'}</ul>
      ${r.noter ? `<h3>Noter</h3><p class="tekst" data-tpdata>${esc(r.noter)}</p>` : ''}
      <h3>Sådan gør du</h3>
      ${trin.length ? trinGrupper(trin).map(g => `${g.navn ? `<h3 class="trin-over">${esc(g.navn)}</h3>` : ''}<ol class="trin" style="counter-reset: trin ${g.trin[0].i}">${g.trin.map(t => `<li>${esc(t.t)}${
        t.del.length ? `<ul class="deltrin">${t.del.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>`).join('') : '<p class="lille">Der er ingen trin.</p>'}
      <p class="lille">Id <span data-tpdata>${esc(r.id)}</span>. Ejer <span data-tpdata>${esc(r.ejer)}</span>. ${r.husstand_id ? 'I en husstand' : 'Privat'}. ${r.billeder ? `${r.billeder} ${r.billeder === 1 ? 'billede' : 'billeder'}, vises ikke.` : 'Ingen billeder.'}</p>
    </article>`;
    svar.querySelector('article').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  // ---------- Ejeren: loggen under Profil › Privatliv og data ----------
  async function log(maal) {
    if (!maal) return;
    let l, titler = {};
    try {
      l = await api('rasmus_adgang?select=opskrift_id,formaal,begrundelse,tidspunkt&order=tidspunkt.desc');
      const ids = [...new Set(l.map(x => x.opskrift_id).filter(Boolean))];
      if (ids.length) (await api(`opskrifter?id=in.(${ids.map(enc).join(',')})&select=id,titel`)).forEach(o => { titler[o.id] = o.titel; });
    } catch (e) { console.error(e); maal.innerHTML = `<p class="lille">${ingenNet(e) ? 'Ingen forbindelse. Loggen kunne ikke hentes.' : 'Loggen kunne ikke hentes. Prøv igen om lidt.'}</p>`; return; }
    maal.innerHTML = !l.length ? '<p class="tomt">Rasmus har ikke åbnet nogen af dine opskrifter.</p>'
      : `<ul class="ko-liste pv-log">${l.map((x, i) => `<li data-tpid="pv-log" data-tpinst="${i}">
          <p class="tekst"><span data-tpdata>${esc(tid(x.tidspunkt))}</span>: «<span data-tpdata>${esc(titler[x.opskrift_id] || 'En opskrift, du ikke har mere')}</span>»</p>
          <p class="lille">${FORMAAL[x.formaal] || esc(x.formaal)}. Rasmus skrev: <span data-tpdata>${esc(x.begrundelse)}</span></p></li>`).join('')}</ul>`;
  }

  return { side, log };
})();
