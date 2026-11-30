// Konto: login mod Supabase Auth over REST, uden pakker (plan for profiler og husstande, valg 1-4).
// Gemmes på enheden (lager): listen over konti (id, navn, ikon, måde, fornyelsestoken, beskyttet) og hvilken konto der er aktiv.
// Mailen gemmes ikke på enheden (andre på enheden må ikke se den). Adgangstokenet ligger kun i hukommelsen.
// Skærmene (log ind, opret konto, konti på enheden) ligger i konti.js.
const Konto = (() => {
  const AUTH = SUPABASE_URL + '/auth/v1';
  const K_KONTI = 'konti', K_AKTIV = 'konto_aktiv', K_PKCE = 'pkce'; // i lager: kogebog_konti osv.

  let adgang = null;   // { token, udloeber (ms), id }
  let fornyer = null;  // løfte, så to kald i samme fane ikke fornyer samtidig

  // Supabase' fejlkoder til korte danske tekster. Et forkert login siger ikke, om mailen findes (valg 15).
  const FEJL = {
    invalid_credentials: 'Mail eller adgangskode passer ikke.',
    otp_expired: 'Koden passer ikke, eller den er for gammel. Prøv igen, eller bed om en ny kode.',
    over_email_send_rate_limit: 'Der er sendt for mange mails lige nu. Vent et par minutter, og prøv igen.',
    over_request_rate_limit: 'For mange forsøg. Vent et par minutter, og prøv igen.',
    email_address_invalid: 'Skriv mailen som navn@eksempel.dk.',
    email_address_not_authorized: 'Mails kan ikke sendes til den adresse lige nu.',
    weak_password: 'Adgangskoden skal have mindst 8 tegn.',
    user_already_exists: 'Der findes allerede en konto med den mail. Log ind i stedet.',
    email_exists: 'Der findes allerede en konto med den mail. Log ind i stedet.',
    email_not_confirmed: 'Mailen er ikke bekræftet endnu. Log ind med en kode på mail i stedet.',
    signup_disabled: 'Man kan ikke oprette en konto lige nu.',
    provider_disabled: 'Den måde at logge ind på er ikke slået til.',
    validation_failed: 'Noget mangler eller er skrevet forkert.',
    flow_state_not_found: 'Login med Google blev ikke færdigt. Prøv igen.',
    flow_state_expired: 'Login med Google tog for lang tid. Prøv igen.',
    bad_code_verifier: 'Login med Google kom tilbage et andet sted, end det startede. Prøv igen.',
    refresh_token_not_found: 'Du er logget ud. Log ind igen.',
    refresh_token_already_used: 'Du er logget ud. Log ind igen.',
    session_not_found: 'Du er logget ud. Log ind igen.',
    same_password: 'Vælg en anden adgangskode end den, du har nu.',
    reauthentication_needed: 'Log ind igen, og prøv så igen.',
    invitation: 'Du skal have en invitation for at oprette en konto. Spørg den, der bad dig bruge Kogebogen.'
  };
  class KontoFejl extends Error { constructor(kode, tekst, status) { super(tekst); this.kode = kode; this.status = status; } }

  async function kald(sti, { method = 'POST', body, token, keepalive = false } = {}) {
    const headers = { apikey: SUPABASE_ANON_KEY };
    if (body) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    let res;
    try { res = await fetch(AUTH + sti, { method, headers, cache: 'no-store', keepalive, body: body && JSON.stringify(body) }); }
    catch (e) { throw new KontoFejl('net', 'Ingen forbindelse. Tjek nettet, og prøv igen.', 0); }
    const tekst = await res.text();
    let svar = null; try { svar = tekst ? JSON.parse(tekst) : null; } catch (e) { /* ikke JSON */ }
    if (!res.ok) {
      let kode = (svar && (svar.error_code || svar.code || svar.error)) || String(res.status);
      if (/invitation/i.test((svar && (svar.msg || svar.message || svar.error_description)) || '')) kode = 'invitation'; // tilmeldingsvagten i databasen
      throw new KontoFejl(kode, FEJL[kode] || 'Det virkede ikke (' + kode + '). Prøv igen om lidt.', res.status);
    }
    return svar;
  }

  // ---------- Konti på enheden ----------
  const konti = () => lager.hent(K_KONTI, []);
  const aktivId = () => lager.hent(K_AKTIV, null);
  const aktiv = () => konti().find(k => k.id === aktivId()) || null;
  const ret = (id, aendr) => lager.gem(K_KONTI, konti().map(k => k.id === id ? { ...k, ...aendr } : k));
  const saetAktiv = id => id ? lager.gem(K_AKTIV, id) : lager.fjern(K_AKTIV);

  // Siden hentes forfra, så intet fra den forrige konto bliver i siden eller i hukommelsen (valg 3).
  // Først venter den (højst 3 sekunder) på, at en beskyttet konto er logget ud hos Supabase.
  const afventer = new Set();
  async function genstart(hash = '#/') {
    await Promise.race([Promise.allSettled([...afventer]), new Promise(r => setTimeout(r, 3000))]);
    history.replaceState(null, '', location.pathname + hash); location.reload();
  }

  // Sessionen lukkes hos Supabase, så fornyelsestokenet ikke kan bruges igen. Uden adgangstoken i hukommelsen fornyes først.
  async function logudHos(k) {
    const t = adgang && adgang.id === k.id && adgang.udloeber > Date.now() + 10000 ? adgang.token
      : (await kald('/token?grant_type=refresh_token', { body: { refresh_token: k.fornyelse } })).access_token;
    await kald('/logout?scope=local', { token: t, keepalive: true });
  }

  // Kontoens kladder (lager-nøgler, der ender på @id) slettes, når kontoen logges ud eller forlades som beskyttet
  function sletKladder(id) {
    try { Object.keys(localStorage).filter(n => n.endsWith('@' + id)).forEach(n => localStorage.removeItem(n)); } catch (e) { /* privat tilstand */ }
  }

  // Man går fra en konto. En beskyttet konto mister sit token og sine kladder på enheden og logges ud hos Supabase (valg 4)
  function forlad(k) {
    if (!k || !k.beskyttet || !k.fornyelse) return;
    sletKladder(k.id);
    const ud = logudHos(k).catch(() => { /* tokenet er slettet på enheden alligevel */ });
    afventer.add(ud); ud.finally(() => afventer.delete(ud));
    ret(k.id, { fornyelse: null });
    if (aktivId() === k.id) { saetAktiv(null); adgang = null; }
  }

  // En ny session: gem kontoen (eller opdatér den), gør den aktiv, og læg adgangstokenet i hukommelsen
  function modtagSession(s) {
    if (!s || !s.access_token || !s.user) throw new KontoFejl('ingen_session', 'Login gav ingen session. Prøv igen.', 0);
    const u = s.user, foer = aktiv();
    if (foer && foer.id !== u.id) forlad(foer);
    const gammel = konti().find(k => k.id === u.id) || {};
    lager.gem(K_KONTI, [...konti().filter(k => k.id !== u.id), { ...gammel, id: u.id, maade: (u.app_metadata && u.app_metadata.provider) || 'email',
      fornyelse: s.refresh_token, fornyet: Date.now(), oprettet: gammel.oprettet || Date.now() }]);
    saetAktiv(u.id);
    adgang = { token: s.access_token, udloeber: Date.now() + (s.expires_in || 3600) * 1000, id: u.id };
    return u;
  }

  // Tokenet duer ikke mere (logget ud et andet sted, eller for gammelt): kontoen bliver i listen, men skal logge ind igen
  function udlogget(k) {
    ret(k.id, { fornyelse: null }); if (aktivId() === k.id) saetAktiv(null); adgang = null;
    lager.gem('besked', `${k.navn || 'Kontoen'} er logget ud. Log ind igen.`);
    genstart('#/log-ind/' + k.id);
  }

  // Adgangstoken til den aktive konto. Fornyes, når der er under et minut tilbage.
  // Et fornyelsestoken kan kun bruges én gang, så fornyelsen låses på tværs af faner (Web Locks), og tokenet læses først inde i låsen.
  async function token({ tving = false } = {}) {
    const k = aktiv();
    if (!k) return null;
    if (!tving && adgang && adgang.id === k.id && adgang.udloeber - Date.now() > 60000) return adgang.token;
    if (!fornyer) {
      const forny = async () => {
        const nu = aktiv();
        if (!nu || nu.id !== k.id || !nu.fornyelse) throw new KontoFejl('session_not_found', FEJL.session_not_found, 401);
        modtagSession(await kald('/token?grant_type=refresh_token', { body: { refresh_token: nu.fornyelse } }));
        return adgang.token;
      };
      fornyer = (navigator.locks ? navigator.locks.request('kogebog-fornyelse', forny) : forny())
        .catch(e => { if (e.status === 400 || e.status === 401 || e.status === 403) udlogget(k); throw e; })
        .finally(() => { fornyer = null; });
    }
    return fornyer;
  }

  // Overskrifter til kald til Supabase (REST, lager og funktioner): med den aktive kontos token, ellers uden login
  async function hoved() {
    const h = { apikey: SUPABASE_ANON_KEY }, t = await token();
    if (t) h.Authorization = 'Bearer ' + t;
    return h;
  }

  // Skift: en konto uden token (beskyttet eller logget ud) skal logge ind først
  function skift(id) {
    const til = konti().find(k => k.id === id), foer = aktiv();
    if (!til) return;
    if (foer && foer.id !== id) forlad(foer);
    if (!til.fornyelse) return genstart('#/log-ind/' + id);
    saetAktiv(id); adgang = null; genstart('#/');
  }

  // hos = false: kontoen er slettet hos Supabase (privatliv.js), så der er ingen session at lukke
  async function logUd(id = aktivId(), hos = true) {
    const k = konti().find(x => x.id === id);
    if (!k) return;
    try { if (hos && k.fornyelse) await logudHos(k); } catch (e) { /* logges ud på enheden alligevel */ }
    lager.gem(K_KONTI, konti().filter(x => x.id !== id)); sletKladder(id);
    if (aktivId() === id) { saetAktiv(null); adgang = null; }
  }

  const beskyt = (id, til) => ret(id, { beskyttet: !!til });
  // Kontoens egne oplysninger hos Supabase (mailen vises kun på ens egen Profil)
  const bruger = async () => kald('/user', { method: 'GET', token: await token() });
  const gemProfil = ({ navn, ikon }) => ret(aktivId(), { navn, ikon });

  // ---------- Engangskode på mail ----------
  // Log ind eller opret konto i ét: findes kontoen ikke, og mailen er inviteret, oprettes den. Uden invitation sendes ingen mail,
  // men svaret er det samme, så appen ikke afslører, hvem der har en konto (valg 15)
  async function kodeSend(mail) {
    try { await kald('/otp', { body: { email: mail, create_user: true } }); }
    catch (e) { if (!['invitation', 'otp_disabled', 'signup_disabled', 'user_not_found'].includes(e.kode)) throw e; }
  }
  async function kodeTjek(mail, kode, type = 'email') {
    const ren = String(kode).replace(/\D/g, ''); // mellemrum og bindestreger fra en indsat kode ignoreres
    return modtagSession(await kald('/verify', { body: { type, email: mail, token: ren } }));
  }

  // ---------- Adgangskode ----------
  // En ny konto vælger sin adgangskode efter koden fra mailen
  const vaelgAdgangskode = async kode => kald('/user', { method: 'PUT', body: { password: kode }, token: await token() });
  const logInd = async (mail, kode) => modtagSession(await kald('/token?grant_type=password', { body: { email: mail, password: kode } }));

  // ---------- Google med PKCE ----------
  const b64url = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function google(tilbage = location.origin + location.pathname) {
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    lager.gem(K_PKCE, { verifier, tid: Date.now() });
    const p = new URLSearchParams({ provider: 'google', redirect_to: tilbage, code_challenge: challenge, code_challenge_method: 's256' });
    location.assign(AUTH + '/authorize?' + p);
  }
  // Kaldes, når siden åbnes: findes ?code= (eller ?error=) fra Google, byttes koden til en session
  async function modtagRetur() {
    const p = new URLSearchParams(location.search);
    const kode = p.get('code'), fejl = p.get('error_description') || p.get('error');
    if (!kode && !fejl) return null;
    history.replaceState(null, '', location.pathname + location.hash); // koden må ikke blive i adressen
    if (fejl) throw /invitation/i.test(fejl) ? new KontoFejl('invitation', FEJL.invitation, 403) : new KontoFejl(p.get('error_code') || 'oauth', 'Login med Google virkede ikke. Prøv igen.', 0);
    const pkce = lager.hent(K_PKCE, null); lager.fjern(K_PKCE);
    if (!pkce) throw new KontoFejl('bad_code_verifier', FEJL.bad_code_verifier, 0);
    return modtagSession(await kald('/token?grant_type=pkce', { body: { auth_code: kode, code_verifier: pkce.verifier } }));
  }

  // En anden fane har skiftet konto: denne fane hentes forfra, så den ikke blander to konti
  addEventListener('storage', e => { if (e.key === 'kogebog_' + K_AKTIV && e.newValue !== e.oldValue) location.reload(); });

  return { konti, aktiv, aktivId, token, hoved, bruger, skift, logUd, beskyt, gemProfil, genstart, kodeSend, kodeTjek, vaelgAdgangskode, logInd, google, modtagRetur, KontoFejl };
})();
