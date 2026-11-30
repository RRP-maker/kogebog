// Konto: login mod Supabase Auth over REST, uden pakker (plan for profiler og husstande, valg 1-3).
// Fase 1 (loginforsøg): rå udgave, som kun bruges af proeve-login.html. Fase 4 bygger appens login på den.
// Gemmes på enheden (localStorage): listen over konti med fornyelsestoken og hvilken konto der er aktiv.
// Adgangstokenet ligger kun i hukommelsen og hentes igen med fornyelsestokenet, når siden åbnes.
const Konto = (() => {
  const AUTH = SUPABASE_URL + '/auth/v1';
  const K_KONTI = 'kogebog_konti', K_AKTIV = 'kogebog_konto_aktiv', K_PKCE = 'kogebog_pkce';
  const laes = (k, std) => { try { const v = localStorage.getItem(k); return v == null ? std : JSON.parse(v); } catch (e) { return std; } };
  const skriv = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privat tilstand */ } };

  let adgang = null;   // { token, udloeber (ms), id }
  let fornyer = null;  // løfte, så to kald ikke fornyer samtidig (et fornyelsestoken kan kun bruges én gang)

  // Supabase' fejlkoder til korte danske tekster. Et forkert login siger ikke, om mailen findes (valg 15).
  const FEJL = {
    invalid_credentials: 'Mail eller adgangskode passer ikke.',
    otp_expired: 'Koden er for gammel eller forkert. Bed om en ny kode.',
    over_email_send_rate_limit: 'Der er sendt for mange mails lige nu. Vent lidt, og prøv igen.',
    over_request_rate_limit: 'For mange forsøg. Vent lidt, og prøv igen.',
    email_address_invalid: 'Mailadressen ser forkert ud.',
    email_address_not_authorized: 'Mails kan endnu ikke sendes til den adresse (mailudbyderen mangler).',
    weak_password: 'Adgangskoden skal have mindst 8 tegn.',
    user_already_exists: 'Der findes allerede en konto med den mail. Log ind i stedet.',
    email_not_confirmed: 'Mailen er ikke bekræftet endnu. Skriv koden fra mailen.',
    signup_disabled: 'Man kan ikke oprette sig lige nu.',
    provider_disabled: 'Den måde at logge ind på er ikke slået til endnu.',
    validation_failed: 'Noget mangler eller er forkert udfyldt.',
    flow_state_not_found: 'Login med Google blev ikke færdigt. Prøv igen.',
    bad_code_verifier: 'Login med Google kom tilbage et andet sted, end det startede.',
    refresh_token_not_found: 'Du er logget ud. Log ind igen.',
    refresh_token_already_used: 'Du er logget ud. Log ind igen.',
    session_not_found: 'Du er logget ud. Log ind igen.'
  };
  class KontoFejl extends Error { constructor(kode, tekst, status) { super(tekst); this.kode = kode; this.status = status; } }

  async function kald(sti, { method = 'POST', body, token } = {}) {
    const headers = { apikey: SUPABASE_ANON_KEY };
    if (body) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    let res;
    try { res = await fetch(AUTH + sti, { method, headers, cache: 'no-store', body: body && JSON.stringify(body) }); }
    catch (e) { throw new KontoFejl('net', 'Ingen forbindelse. Tjek nettet, og prøv igen.', 0); }
    const tekst = await res.text();
    let svar = null; try { svar = tekst ? JSON.parse(tekst) : null; } catch (e) { /* ikke JSON */ }
    if (!res.ok) {
      const kode = (svar && (svar.error_code || svar.code || svar.error)) || String(res.status);
      throw new KontoFejl(kode, FEJL[kode] || 'Noget gik galt (' + kode + '). Prøv igen.', res.status);
    }
    return svar;
  }

  // ---------- Konti på enheden ----------
  const konti = () => laes(K_KONTI, []);
  const aktivId = () => laes(K_AKTIV, null);
  const aktiv = () => konti().find(k => k.id === aktivId()) || null;

  // En ny session: gem kontoen (eller opdatér den), gør den aktiv, og læg adgangstokenet i hukommelsen
  function modtagSession(s) {
    if (!s || !s.access_token || !s.user) throw new KontoFejl('ingen_session', 'Login gav ingen session.', 0);
    const u = s.user, liste = konti().filter(k => k.id !== u.id);
    const gammel = konti().find(k => k.id === u.id) || {};
    liste.push({ ...gammel, id: u.id, mail: u.email, maade: (u.app_metadata && u.app_metadata.provider) || 'email',
      fornyelse: s.refresh_token, fornyet: Date.now(), oprettet: gammel.oprettet || Date.now() });
    skriv(K_KONTI, liste); skriv(K_AKTIV, u.id);
    adgang = { token: s.access_token, udloeber: Date.now() + (s.expires_in || 3600) * 1000, id: u.id };
    return u;
  }

  // Adgangstoken til den aktive konto. Fornyes, når der er under et minut tilbage.
  async function token({ tving = false } = {}) {
    const k = aktiv();
    if (!k) return null;
    if (!tving && adgang && adgang.id === k.id && adgang.udloeber - Date.now() > 60000) return adgang.token;
    if (!fornyer) fornyer = (async () => {
      try { modtagSession(await kald('/token?grant_type=refresh_token', { body: { refresh_token: k.fornyelse } })); return adgang.token; }
      catch (e) {
        if (e.status === 400 || e.status === 401 || e.status === 403) glem(k.id); // tokenet duer ikke mere: kontoen er logget ud på enheden
        throw e;
      } finally { fornyer = null; }
    })();
    return fornyer;
  }

  function glem(id) {
    skriv(K_KONTI, konti().filter(k => k.id !== id));
    if (aktivId() === id) skriv(K_AKTIV, null);
    if (adgang && adgang.id === id) adgang = null;
  }

  // Skift genindlæser siden, så intet fra den forrige konto bliver i siden eller i hukommelsen (valg 3)
  function skift(id) { skriv(K_AKTIV, id); adgang = null; location.reload(); }

  async function logUd(id = aktivId()) {
    const k = konti().find(x => x.id === id);
    if (!k) return;
    try { if (id === aktivId()) await kald('/logout?scope=local', { token: await token() }); } catch (e) { /* logges ud på enheden alligevel */ }
    glem(id);
  }

  // ---------- Engangskode på mail ----------
  const kodeSend = mail => kald('/otp', { body: { email: mail, create_user: true } });
  async function kodeTjek(mail, kode, type = 'email') {
    const ren = String(kode).replace(/\D/g, ''); // mellemrum og bindestreger fra en indsat kode ignoreres
    return modtagSession(await kald('/verify', { body: { type, email: mail, token: ren } }));
  }

  // ---------- Adgangskode ----------
  // Opret: Supabase sender en bekræftelsesmail med en kode. Den tjekkes med kodeTjek(mail, kode, 'signup').
  async function opret(mail, kode) {
    const s = await kald('/signup', { body: { email: mail, password: kode } });
    if (s && s.access_token) return { bruger: modtagSession(s), bekraeft: false };
    return { bruger: null, bekraeft: true };
  }
  const logInd = async (mail, kode) => modtagSession(await kald('/token?grant_type=password', { body: { email: mail, password: kode } }));

  // ---------- Google med PKCE ----------
  const b64url = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function google(tilbage = location.origin + location.pathname) {
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    skriv(K_PKCE, { verifier, tid: Date.now() });
    const p = new URLSearchParams({ provider: 'google', redirect_to: tilbage, code_challenge: challenge, code_challenge_method: 's256' });
    location.assign(AUTH + '/authorize?' + p);
  }
  // Kaldes, når siden åbnes: findes ?code= (eller ?error=) fra Google, byttes koden til en session
  async function modtagRetur() {
    const p = new URLSearchParams(location.search);
    const kode = p.get('code'), fejl = p.get('error_description') || p.get('error');
    if (!kode && !fejl) return null;
    history.replaceState(null, '', location.pathname); // koden må ikke blive i adressen
    if (fejl) throw new KontoFejl(p.get('error_code') || 'oauth', 'Google: ' + fejl, 0);
    const pkce = laes(K_PKCE, null); skriv(K_PKCE, null);
    if (!pkce) throw new KontoFejl('bad_code_verifier', FEJL.bad_code_verifier + ' (ingen nøgle på denne side)', 0);
    return modtagSession(await kald('/token?grant_type=pkce', { body: { auth_code: kode, code_verifier: pkce.verifier } }));
  }

  // ---------- Til prøvesiden ----------
  const hvem = async () => kald('/user', { method: 'GET', token: await token() });
  const udloeber = () => adgang ? adgang.udloeber : null;

  return { konti, aktiv, aktivId, token, skift, logUd, glem, kodeSend, kodeTjek, opret, logInd, google, modtagRetur, hvem, udloeber, KontoFejl };
})();
