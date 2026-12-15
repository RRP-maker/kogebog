// Værkstedet (Sider F, 2.61.0): forsiden og undersiderne Designer og Billeder. Ingredienser, Anmeldelser, Tips og Adgang ligger i egne filer.
// Kun Rasmus (rollen «udvikler» i tabellen roller) kan åbne det, og databasen tillader kun ham at skrive (profiler fase 7). Koden fra opdatering 4d-1 er fjernet.
const Vaerksted = (() => {
  const oplaast = () => !!Konto.aktivId() && Profil.erUdvikler();
  const maaDesigner = oplaast;
  // Er Designer tændt uden at måtte være det, slukkes den
  const haandhaev = () => { if (typeof Tilpas !== 'undefined' && Tilpas.til() && !maaDesigner()) Tilpas.saet(false); };

  // Rækken på forsiden og i værktøjslisterne (samme opbygning som rk() på Profil)
  const rk = (href, ikon, tekst, under, tpid) => `<a class="pr-rk" data-tpid="${tpid}" href="${href}">${ik(ikon)}<span class="pr-rk-t"><span>${esc(tekst)}</span>${under ? `<small data-tpdata>${esc(under)}</small>` : ''}</span><span class="pil" aria-hidden="true">${ik('frem')}</span></a>`;
  const antal = r => Array.isArray(r) ? r.length : null; // null = kunne ikke hentes

  // Forsiden (Sider F, Værkstedet B): tal øverst, «Venter på dig» og «Værktøj». Designer og Billeder har hver sin underside.
  async function forside() {
    const id = visning; henter();
    const lav = sti => api(sti).catch(e => { console.error(e); return null; });
    const [g, an, kl, tp] = await Promise.all([lav('ingrediens_gennemgang?select=id'), lav('anmeldelser?select=id&afgjort=is.null'), lav('klager?select=id&afgjort=is.null'), lav('tips?select=id&status=eq.foreslaaet')]);
    if (id !== visning) return;
    const ni = antal(g), na = antal(an), nk = antal(kl), nt = antal(tp);
    const sum = [ni, na, nk, nt].reduce((s, n) => s + (n || 0), 0), ukendt = [ni, na, nk, nt].includes(null);
    const t = n => n === null ? '–' : n, under = (n, ental, flertal, ingen) => n === null ? 'Kunne ikke hentes' : n ? `${n} ${n === 1 ? ental : flertal}` : ingen;
    app.innerHTML = `${Ikoner.tilbage('#/profil')}
      <h1>Værkstedet</h1>
      <div class="kort vk-tal" data-tpid="vk-tal"><span data-tpdata><b class="vk-tal-ing" data-del>${t(ni)}</b>ingredienser</span><span data-tpdata><b class="vk-tal-anm" data-del>${t(na === null && nk === null ? null : (na || 0) + (nk || 0))}</b>anmeldelser</span><span data-tpdata><b class="vk-tal-tips" data-del>${t(nt)}</b>tips</span></div>
      <h2 class="fri">Venter på dig <small class="tael" data-tpdata>${ukendt ? '?' : sum}</small></h2>
      <div class="kort pr-rk-liste" data-tpid="vk-venter">
        ${rk('#/vaerksted/ingredienser', 'gulerod', 'Ingredienser', under(ni, 'venter på gennemgang', 'venter på gennemgang', 'Intet at gennemgå'), 'vaerksted-ingredienser')}
        ${rk('#/vaerksted/anmeldelser', 'flag', 'Anmeldelser', na === null || nk === null ? 'Kunne ikke hentes' : na + nk ? [na ? `${na} ${na === 1 ? 'ny' : 'nye'}` : '', nk ? `${nk} ${nk === 1 ? 'klage' : 'klager'}` : ''].filter(Boolean).join(' og ') : 'Ingen venter', 'vaerksted-anmeldelser')}
        ${rk('#/vaerksted/tips', 'paere', 'Foreslåede tips', under(nt, 'venter', 'venter', 'Ingen venter'), 'vaerksted-tips')}
      </div>
      <h2 class="fri">Værktøj</h2>
      <div class="kort pr-rk-liste" data-tpid="vk-vaerktoej">
        ${rk('#/vaerksted/designer', 'designer', 'Designer', 'Flyt og tilpas sider', 'vaerksted-designer')}
        ${rk('#/vaerksted/adgang', 'laasop', 'Private opskrifter', 'Adgang og log', 'vaerksted-adgang')}
        ${rk('#/vaerksted/billeder', 'kamera', 'Billeder', 'Ryd op i filer', 'vaerksted-billeder')}
      </div>`;
  }

  // Designer (flyttet fra forsiden; felterne beholder deres data-tpid)
  function designerSide() {
    app.innerHTML = `${Ikoner.tilbage('#/vaerksted')}
      <h1>Designer</h1>
      <label class="skift"><input type="checkbox" id="tilpastil" ${Tilpas.til() ? 'checked' : ''}> <span>Åbn Designer</span></label>
      <p class="lille">Designer flytter, tilføjer og skjuler felter og skifter tekst og farver. Ændringerne gælder alle, der bruger kogebogen.</p>
      <button type="button" class="knap" id="tilpastip">Vis tippet om Designer igen</button>
      <button class="knap annuller" id="tilpasnul">Nulstil alle tekster</button>
      <p class="lille" data-tpid="mere|hvor-højt-vinduet-til-at-tilpasse-et-felt-må-blive-i-procent-af-skærmen">Hvor højt Designers vindue må blive, i procent af skærmen.</p>
      <div class="stepper" data-tpid="mere-tilpashoejde" role="group" aria-label="Højde på Designers vindue">
        <button type="button" class="rund felt felt-s" data-tpid="mere-minus" id="tphned" aria-label="Lavere">${ik('fjern')}</button>
        <input id="tphoejde" class="felt felt-s" data-tpid="mere-tal" type="text" inputmode="numeric" autocomplete="off" value="${tilpasHoejde()}" aria-label="Højde i procent">
        <button type="button" class="rund felt felt-s" data-tpid="mere-plus" id="tpop" aria-label="Højere">${ik('plus')}</button><span class="stepper-enhed">%</span></div>
      ${Farver.html()}`;
    Farver.start(app);
    $('#tilpastil').addEventListener('change', e => Tilpas.saet(e.target.checked));
    $('#tilpastip').addEventListener('click', () => Tilpas.tipIgen());
    const saetHoejde = n => { const v = Math.max(20, Math.min(90, Math.round(Number(n)) || 33)); lager.gem('tilpasHoejde', v); $('#tphoejde').value = v; };
    $('#tphned').addEventListener('click', () => saetHoejde(tilpasHoejde() - 5));
    $('#tpop').addEventListener('click', () => saetHoejde(tilpasHoejde() + 5));
    $('#tphoejde').addEventListener('change', e => saetHoejde(e.target.value));
    $('#tilpasnul').addEventListener('click', async () => { if (await bekraeft('Vil du sætte alle tekster og størrelser tilbage?', 'Nulstil')) { Tilpas.nulstil(); toast('Teksterne er nulstillet'); } });
  }

  // Billeder (flyttet fra forsiden)
  function billederSide() {
    app.innerHTML = `${Ikoner.tilbage('#/vaerksted')}
      <h1>Billeder</h1>
      <p class="lille">Se, hvor meget plads billederne fylder, og slet filer, der ikke hører til en opskrift.</p>
      <button type="button" class="knap" id="bil-tjek">${ik('kamera')} Tjek lageret</button>
      <div id="bil-svar" aria-live="polite"></div>`;
    const bilSvar = $('#bil-svar');
    const bilTjek = async () => {
      bilSvar.innerHTML = '<p class="lille">Tjekker…</p>';
      try {
        const g = await Billeder.gennemgang();
        bilSvar.innerHTML = `<p class="tekst">${g.billeder} ${g.billeder === 1 ? 'billede' : 'billeder'} i opskrifterne. ${g.filer} filer i lageret, ${Billeder.kb(g.bytes)} i alt.</p>
          ${g.udenFil ? `<p class="tekst">${g.udenFil} ${g.udenFil === 1 ? 'billede mangler' : 'billeder mangler'} sin fil.</p>` : ''}
          ${g.uden.length ? `<p class="tekst">${g.uden.length} ${g.uden.length === 1 ? 'fil hører' : 'filer hører'} ikke til nogen opskrift (${Billeder.kb(g.udenBytes)}).</p>
            <button type="button" class="knap slet" id="bil-ryd">${ik('slet')} Slet ${g.uden.length === 1 ? 'filen' : 'filerne'}</button>`
            : '<p class="tekst">Ingen filer uden opskrift.</p>'}`;
        const r = $('#bil-ryd');
        if (r) r.addEventListener('click', async () => {
          if (!await bekraeft(`Vil du slette ${g.uden.length} ${g.uden.length === 1 ? 'fil' : 'filer'} uden opskrift? De kan ikke hentes tilbage.`)) return;
          r.disabled = true;
          try { await Billeder.ryd(g.uden); toast('Filerne er slettet'); bilTjek(); } catch (err) { console.error(err); r.disabled = false; fejlbesked('Filerne blev ikke slettet. Tjek internettet, og prøv igen.'); }
        });
      } catch (err) { console.error(err); bilSvar.innerHTML = '<p class="fejlboks">Lageret kunne ikke tjekkes. Er billedlageret sat op? Tjek internettet, og prøv igen.</p>'; }
    };
    $('#bil-tjek').addEventListener('click', bilTjek);
  }

  async function side(under, naeste) { // under: «ingredienser» = Ingrediensværktøjet (naeste: dtu, regler, claude, kopier), «anmeldelser» = køen, «tips» = foreslåede tips, «adgang» = en privat opskrift, «designer» og «billeder»
    if (Konto.aktivId()) await Profil.klar;
    if (!oplaast()) { app.innerHTML = `${Ikoner.tilbage('#/profil')}<h1>Værkstedet</h1><p class="tekst">Værkstedet er kun for Rasmus. Det er hans værktøj til at lave appen.</p>`; return; }
    return under === 'ingredienser' ? IngVaerktoej.side(naeste) : under === 'anmeldelser' ? Anmeld.koe() : under === 'tips' ? TipForslag.koe() : under === 'adgang' ? RasmusAdgang.side() : under === 'designer' ? designerSide() : under === 'billeder' ? billederSide() : forside();
  }
  // Faner (Anmeldelser, Tips): kapsel med chips og ét panel pr. fane. Fanen huskes, mens siden tegnes igen efter en handling.
  const fane = { ak: 'venter', tf: 'venter' };
  const faner = (nogle, valgt, liste) => `<div class="filter filter-egne" data-tpid="${nogle}-faner" role="tablist" aria-label="Vis"><div class="kapsel"><div class="kapsel-rul" data-glid=".chip.valgt">${liste.map(([k, n, t]) =>
    `<button type="button" class="chip${valgt === k ? ' valgt' : ''}" role="tab" id="${nogle}-fane-${k}" aria-selected="${valgt === k}" aria-controls="${nogle}-panel-${k}" data-tpid="${nogle}-fane-${k}" data-h="vkFane" data-g="${nogle}" data-v="${k}">${n}${t ? ` <small class="tael" data-tpdata>${t}</small>` : ''}</button>`).join('')}</div></div></div>`;
  const panel = (nogle, valgt, k, html) => `<section id="${nogle}-panel-${k}" role="tabpanel" aria-labelledby="${nogle}-fane-${k}" data-tpid="${nogle}-panel-${k}"${valgt === k ? '' : ' hidden'}>${html}</section>`;
  Object.assign(H, { vkFane(el) {
    const g = el.dataset.g, k = el.dataset.v; fane[g] = k;
    app.querySelectorAll(`[role=tab][data-g="${g}"]`).forEach(c => { const paa = c === el; c.classList.toggle('valgt', paa); c.setAttribute('aria-selected', paa); });
    app.querySelectorAll(`[role=tabpanel][id^="${g}-panel-"]`).forEach(p => { p.hidden = p.id !== `${g}-panel-${k}`; });
    if (typeof Blod !== 'undefined') Blod.ret(); // motoren lægger den fane, der nu vises
    Glid.saet(el.parentNode, el);
  } });
  if (Konto.aktivId()) Profil.klar.then(haandhaev); else haandhaev(); // rollen kendes først, når profilen er hentet
  return { side, oplaast, maaDesigner, haandhaev, faner, panel, fane, rk };
})();
