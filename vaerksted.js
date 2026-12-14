// Værkstedet: Designer, standardfarver, Ingrediensværktøjet (ingvaerktoej.js) og billedlageret.
// Kun Rasmus (rollen «udvikler» i tabellen roller) kan åbne det, og databasen tillader kun ham at skrive (profiler fase 7). Koden fra opdatering 4d-1 er fjernet.
const Vaerksted = (() => {
  const oplaast = () => !!Konto.aktivId() && Profil.erUdvikler();
  const maaDesigner = oplaast;
  // Er Designer tændt uden at måtte være det, slukkes den
  const haandhaev = () => { if (typeof Tilpas !== 'undefined' && Tilpas.til() && !maaDesigner()) Tilpas.saet(false); };

  // Designer-afsnittet, flyttet hertil fra Indstillinger (felterne beholder deres data-tpid)
  function oplaastSide() {
    app.innerHTML = `${Ikoner.tilbage('#/profil')}
      <h2>Værkstedet</h2>
      <h2>Designer</h2>
      <label class="skift"><input type="checkbox" id="tilpastil" ${Tilpas.til() ? 'checked' : ''}> <span>Åbn Designer</span></label>
      <p class="lille">Designer flytter, tilføjer og skjuler felter og skifter tekst og farver. Ændringerne gælder alle, der bruger kogebogen.</p>
      <label class="skift"><input type="checkbox" id="blodtil" ${Blod.til() ? 'checked' : ''}> <span>Blød regel (prøve)</span></label>
      <p class="lille">Alt lægges på gitteret af appen selv, knapper bliver 56 px og mærker 40 px. Kun på denne enhed. Siden genindlæses.</p>
      <button type="button" class="knap" id="tilpastip">Vis tippet om Designer igen</button>
      <button class="knap annuller" id="tilpasnul">Nulstil alle tekster</button>
      <p class="lille" data-tpid="mere|hvor-højt-vinduet-til-at-tilpasse-et-felt-må-blive-i-procent-af-skærmen">Hvor højt Designers vindue må blive, i procent af skærmen.</p>
      <div class="stepper" data-tpid="mere-tilpashoejde" role="group" aria-label="Højde på Designers vindue">
        <button type="button" class="rund felt felt-s" data-tpid="mere-minus" id="tphned" aria-label="Lavere">${ik('fjern')}</button>
        <input id="tphoejde" class="felt felt-s" data-tpid="mere-tal" type="text" inputmode="numeric" autocomplete="off" value="${tilpasHoejde()}" aria-label="Højde i procent">
        <button type="button" class="rund felt felt-s" data-tpid="mere-plus" id="tpop" aria-label="Højere">${ik('plus')}</button><span class="stepper-enhed">%</span></div>
      ${Farver.html()}
      <h2>Ingredienser</h2>
      <p class="lille">Ryd op i ingredienserne: læg dubletter sammen, og flyt ord som «finthakket» fra navnet til linjen i opskriften.</p>
      <a class="knap" data-tpid="vaerksted-ingredienser" href="#/vaerksted/ingredienser">${ik('gulerod')} Åbn Ingrediensværktøjet</a>
      <h2>Anmeldelser</h2>
      <p class="lille">Anmeldelser, klager, tilmeldingen og gennemsigtighedsrapporten.</p>
      <a class="knap" data-tpid="vaerksted-anmeldelser" href="#/vaerksted/anmeldelser">${ik('flag')} Åbn anmeldelserne</a>
      <h2>Foreslåede tips</h2>
      <p class="lille">Tips, som brugerne har foreslået til appens tips. Godkend, ret eller afvis dem.</p>
      <a class="knap" data-tpid="vaerksted-tips" href="#/vaerksted/tips">${ik('paere')} Åbn forslagene</a>
      <h2>Private opskrifter</h2>
      <p class="lille">Kun til fejlretning eller hjælp, som ejeren har bedt om. Ejeren ser det i sin log.</p>
      <a class="knap" data-tpid="vaerksted-adgang" href="#/vaerksted/adgang">${ik('laasop')} Åbn en privat opskrift</a>
      <h2>Billeder</h2>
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
    Farver.start(app);
    $('#tilpastil').addEventListener('change', e => Tilpas.saet(e.target.checked));
    $('#blodtil').addEventListener('change', e => Blod.saet(e.target.checked));
    $('#tilpastip').addEventListener('click', () => Tilpas.tipIgen());
    const saetHoejde = n => { const v = Math.max(20, Math.min(90, Math.round(Number(n)) || 33)); lager.gem('tilpasHoejde', v); $('#tphoejde').value = v; };
    $('#tphned').addEventListener('click', () => saetHoejde(tilpasHoejde() - 5));
    $('#tpop').addEventListener('click', () => saetHoejde(tilpasHoejde() + 5));
    $('#tphoejde').addEventListener('change', e => saetHoejde(e.target.value));
    $('#tilpasnul').addEventListener('click', async () => { if (await bekraeft('Vil du sætte alle tekster og størrelser tilbage?', 'Nulstil')) { Tilpas.nulstil(); toast('Teksterne er nulstillet'); } });
  }

  async function side(under) { // under: «ingredienser» = Ingrediensværktøjet, «anmeldelser» = køen (fase 9), «tips» = foreslåede tips (fase 10), «adgang» = en privat opskrift (fase 12)
    if (Konto.aktivId()) await Profil.klar;
    if (!oplaast()) { app.innerHTML = `${Ikoner.tilbage('#/profil')}<h2>Værkstedet</h2><p class="tekst">Værkstedet er kun for Rasmus. Det er hans værktøj til at lave appen.</p>`; return; }
    return under === 'ingredienser' ? IngVaerktoej.side() : under === 'anmeldelser' ? Anmeld.koe() : under === 'tips' ? TipForslag.koe() : under === 'adgang' ? RasmusAdgang.side() : oplaastSide();
  }
  if (Konto.aktivId()) Profil.klar.then(haandhaev); else haandhaev(); // rollen kendes først, når profilen er hentet
  return { side, oplaast, maaDesigner, haandhaev };
})();
