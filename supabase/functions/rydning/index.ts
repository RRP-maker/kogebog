// Supabase Edge Function: rydning (profiler fase 8).
// Sletter filer i lageret, hvis række er slettet (køen adgang.slet_filer), og sender mailen før sletning af en konto uden login i 24 måneder.
// Kaldes af det daglige job (pg_cron og pg_net) og af appen lige efter «Slet konto». Funktionen tager ingen input:
// den gør kun det, databasen siger er forfaldent, så den kan kaldes uden login («Verify JWT» slået fra).
// Ingen nøgler i koden: SUPABASE_URL og nøglen sætter Supabase selv. BREVO_API_KEY er en secret. Mangler den, sendes ingen mail,
// og så slettes heller ingen konto for manglende login (databasen sletter først 30 dage efter, at mailen er sendt).
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const svar = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const URL_ = Deno.env.get('SUPABASE_URL') ?? '';
function noegle(): string { // den gamle service_role-nøgle, ellers den nye hemmelige nøgle
  const gammel = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (gammel) return gammel;
  try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); return k.default ?? Object.values(k)[0] ?? ''; } catch { return ''; }
}
const KEY = noegle();
const hoved = (): Record<string, string> => ({ apikey: KEY, ...(KEY.startsWith('eyJ') ? { Authorization: `Bearer ${KEY}` } : {}), 'Content-Type': 'application/json' });

async function rpc(navn: string, body: unknown) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${navn}`, { method: 'POST', headers: hoved(), body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${navn}: ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

async function sletFiler(filer: string[]): Promise<string[]> {
  const slettet: string[] = [];
  for (let i = 0; i < filer.length; i += 100) {
    const del = filer.slice(i, i + 100);
    const r = await fetch(`${URL_}/storage/v1/object/opskrift-billeder`, { method: 'DELETE', headers: hoved(), body: JSON.stringify({ prefixes: del }) });
    if (r.ok) slettet.push(...del); else console.error('Lageret:', r.status, await r.text());
  }
  return slettet;
}

type Mail = { id: string; mail: string; navn: string; dato: string };
async function sendMail(m: Mail, api: string): Promise<boolean> {
  const tekst = `Hej ${m.navn}\n\nDu har ikke logget ind i Kogebogen i 2 år. Derfor bliver din konto slettet den ${m.dato}.\n\n` +
    `Vil du beholde den, så log ind før: https://rrp-maker.github.io/kogebog/\n\n` +
    `Vil du have dine opskrifter med, kan du hente dem under Profil > Privatliv og data > Hent dine data.\n\n` +
    `Gør du ingenting, slettes kontoen og alt, du har lavet. Opskrifter, du har givet videre, bliver hos dem, der har fået dem.\n\nKogebogen`;
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST', headers: { 'api-key': api, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'Kogebog', email: 'cookingbookrefslund@gmail.com' }, to: [{ email: m.mail }],
      subject: `Din konto i Kogebogen slettes den ${m.dato}`, textContent: tekst }),
  });
  if (!r.ok) console.error('Mail:', r.status, await r.text());
  return r.ok;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return svar({ ok: false, fejl: 'Brug POST.' }, 405);
  if (!URL_ || !KEY) return svar({ ok: false, fejl: 'Funktionen mangler sin nøgle.' }, 500);
  try {
    const { filer = [], mails = [] } = await rpc('rydning_hent', {}) ?? {};
    const slettet = await sletFiler(filer);
    const api = Deno.env.get('BREVO_API_KEY'), advaret: string[] = [];
    if (api) for (const m of mails as Mail[]) if (await sendMail(m, api)) advaret.push(m.id);
    await rpc('rydning_faerdig', { filer: slettet, advarede: advaret });
    return svar({ ok: true, filer: slettet.length, mails: advaret.length, mails_venter: mails.length - advaret.length });
  } catch (e) {
    console.error(e);
    return svar({ ok: false, fejl: 'Rydningen fejlede.' }, 500);
  }
});
