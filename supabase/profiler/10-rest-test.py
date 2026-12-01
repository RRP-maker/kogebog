# Fase 10: deling uden for husstanden og tips over REST og lageret, uden om appen (succeskriterie 7 og 11).
# Kræver testkontiene fase9-a (A, Testhus), fase9-b (S, Testhus), fase9-r (R, udvikler, Testhus) og fase10-v (V, Vhus)
# med adgangskoden i .tpw (ikke i repoet). Laver en importeret opskrift og et tip, som bliver liggende til skærmbillederne.
# Kør: python3 10-rest-test.py /sti/til/.tpw
import io, json, sys, urllib.request, urllib.error
from PIL import Image
URL = 'https://sufyfmpsiiaajmbxpbkp.supabase.co'; KEY = 'sb_publishable_b_edLQ_kWh7sUeVN9ZLn4A_-UhpRLQU'
PW = open(sys.argv[1]).read().strip()

def kald(sti, tok=None, metode='GET', body=None, ekstra={}, raa=None, ct='application/json'):
    h = {'apikey': KEY, 'Content-Type': ct, **ekstra}
    if tok: h['Authorization'] = 'Bearer ' + tok
    data = raa if raa is not None else (json.dumps(body).encode() if body is not None else None)
    r = urllib.request.Request(URL + sti, data=data, headers=h, method=metode)
    try:
        s = urllib.request.urlopen(r, timeout=30); b = s.read()
        return s.status, (json.loads(b) if b and b[:1] in b'[{"' else b[:80])
    except urllib.error.HTTPError as e: return e.code, e.read()[:200]

def login(mail):
    st, b = kald('/auth/v1/token?grant_type=password', None, 'POST', {'email': mail, 'password': PW})
    assert st == 200, (mail, st, b); return b['access_token']

A, S, R, V = (login(m) for m in ['fase9-a@kogebog.invalid', 'fase9-b@kogebog.invalid', 'fase9-r@kogebog.invalid', 'fase10-v@kogebog.invalid'])
rpc = lambda tok, f, **k: kald('/rest/v1/rpc/' + f, tok, 'POST', k)
res = []
def t(navn, ok, info=''): res.append(('ok  ' if ok else 'FEJL') + ' ' + navn + (f' ({info})' if info and not ok else ''))

hus = kald('/rest/v1/rpc/mine_husstande', A, 'POST', {})[1][0]['id']
st, o = kald('/rest/v1/opskrifter', A, 'POST', {'titel': 'Testgryde fra nettet', 'kilde': 'importeret', 'husstand_id': hus, 'portioner': 4, 'kategori': 'Hovedret',
    'ingredienser': [{'m': 2, 'e': 'dl', 'n': 'mel'}], 'fremgangsmaade': 'Rør det hele sammen\nBag i 20 min', 'noter': 'Brug grov mel', 'kilde_url': 'https://eksempel.dk/gryde'},
    {'Prefer': 'return=representation'})
oid = o[0]['id']; t('A opretter importeret opskrift', st == 201)
t('Mærket er låst som importeret', o[0]['ophav'] == 'importeret' and o[0]['ejer'] is not None)
jpg = io.BytesIO(); Image.new('RGB', (8, 8), (200, 120, 40)).save(jpg, 'JPEG'); jpg = jpg.getvalue()
for navn, kilde in [('kilde', True), ('eget', False)]:
    for end in ['.jpg', '-s.jpg']:
        st, b = kald(f'/storage/v1/object/opskrift-billeder/{oid}/{navn}{end}', A, 'POST', raa=jpg, ct='image/jpeg'); t(f'A lægger {navn}{end} i lageret', st == 200, b)
    st, b = kald('/rest/v1/opskrift_billeder', A, 'POST', {'opskrift_id': oid, 'sti': f'{oid}/{navn}', 'forside': kilde, 'raekke': 0 if kilde else 1, 'fra_kilde': kilde})
    t(f'A gemmer billedet {navn}', st == 201, b)

# Venner med et venne-link
tok = rpc(A, 'link_opret', art='ven')[1]
st, b = rpc(V, 'link_vis', token=tok); t('V ser venne-linket med navn', st == 200 and b['fra']['navn'] == 'Testa', b)
st, b = rpc(V, 'link_brug', token=tok); t('V bruger venne-linket (anmodning)', st == 200 and b['venter'] is True, b)
st, b = rpc(A, 'mine_venner'); t('A ser anmodningen', any(p['navn'] == 'Testv' for p in b['til_mig']), b)
vid = next(p['id'] for p in b['til_mig'] if p['navn'] == 'Testv')
st, b = rpc(A, 'ven_svar', profil=vid, ja=True); t('A siger ja', st in (200, 204), b)

# Før delingen: V ser intet
st, b = rpc(V, 'delt_med_mig'); t('V ser intet før delingen', st == 200 and not any(x['id'] == oid for x in b), b)
st, b = kald(f'/rest/v1/opskrifter?id=eq.{oid}', A, 'PATCH', {'deles_med_venner': True}, {'Prefer': 'return=representation'}); t('A deler med alle venner', st == 200 and b[0]['deles_med_venner'], b)
st, b = kald(f'/rest/v1/opskrifter?id=eq.{oid}', S, 'PATCH', {'maa_kopieres': True}); t('S (husstand) ændrer delingen', st >= 400, st)

# Succeskriterie 7 i rå svar
st, b = kald(f'/rest/v1/opskrifter?id=eq.{oid}&select=*', V); t('V: opskrifter-tabellen giver intet', b == [], b)
st, b = kald(f'/rest/v1/opskrifter?id=eq.{oid}&select=fremgangsmaade', V); t('V: tabellen giver stadig intet', b == [], b)
st, b = rpc(V, 'delt_med_mig'); d = next((x for x in b if x['id'] == oid), None)
t('V: delt_med_mig har opskriften begrænset', d is not None and d['begraenset'], b)
t('V: navn, ingredienser, trin, portioner, noter, kilde (ingen beskrivelse, ingen billeder)', d is not None and set(d) == {'id', 'titel', 'ingredienser', 'fremgangsmaade', 'portioner', 'noter', 'kilde_url', 'ejer', 'ophav', 'begraenset', 'maa_kopieres'}, d and sorted(d))
st, b = kald(f'/rest/v1/opskrift_billeder?opskrift_id=eq.{oid}&select=sti,fra_kilde', V); t('V: kun det egne billede', st == 200 and [x['fra_kilde'] for x in b] == [False], b)
for navn, ok in [('kilde', False), ('eget', True)]:
    st, b = kald('/storage/v1/object/sign/opskrift-billeder', V, 'POST', {'expiresIn': 60, 'paths': [f'{oid}/{navn}-s.jpg']})
    url = st == 200 and isinstance(b, list) and b[0].get('signedURL')
    t(f'V: {"kan" if ok else "kan ikke"} signere {navn}-s.jpg', bool(url) == ok, b)
    st, _ = kald(f'/storage/v1/object/authenticated/opskrift-billeder/{oid}/{navn}.jpg', V); t(f'V: henter {navn}.jpg direkte ({st})', (st == 200) == ok, st)
st, b = kald(f'/rest/v1/opskrifter?id=eq.{oid}', V, 'PATCH', {'titel': 'x'}, {'Prefer': 'return=representation'}); t('V retter opskriften', b == [] or st >= 400, b)
st, b = rpc(V, 'opskrift_kopier', opskrift=oid); t('V kopierer (ikke tilladt endnu)', st >= 400, b)
st, b = kald(f'/rest/v1/profiler?select=navn', V); t('V ser kun egne, venners og husstandens navne', st == 200 and {p['navn'] for p in b} <= {'Testv', 'Testa'}, b)

# Succeskriterie 11: tips
st, tip = kald('/rest/v1/tips', A, 'POST', {'titel': 'testord ti', 'tekst': 'Et tip fra Testa'}, {'Prefer': 'return=representation'}); tid = tip[0]['id']
t('A opretter et personligt tip', st == 201 and tip[0]['status'] == 'personlig')
st, b = kald(f'/rest/v1/tips?id=eq.{tid}', S); t('S (husstand) læser tippet', len(b) == 1, b)
st, b = kald(f'/rest/v1/tips?id=eq.{tid}', V); t('V (ven) læser ikke tippet', b == [], b)
st, b = kald(f'/rest/v1/tips?id=eq.{tid}', S, 'PATCH', {'tekst': 'x'}, {'Prefer': 'return=representation'}); t('S retter tippet', b == [] or st >= 400, b)
st, b = kald(f'/rest/v1/tips?id=eq.{tid}', A, 'PATCH', {'status': 'foreslaaet'}); t('A sætter status uden funktionen', st >= 400, st)
st, b = rpc(A, 'tip_foreslaa', tip=tid, ja=True); t('A foreslår tippet', st in (200, 204), b)
st, b = rpc(A, 'tip_godkend', tip=tid); t('A godkender selv', st >= 400, b)
st, b = rpc(R, 'tip_godkend', tip=tid); t('R godkender', st in (200, 204), b)
st, b = kald(f'/rest/v1/tips?id=eq.{tid}', V); t('V læser det godkendte uden navn', len(b) == 1 and b[0]['ejer'] is None, b)
st, b = kald(f'/rest/v1/tips?id=eq.{tid}', None); t('anon læser det godkendte', b == [] or st >= 400, b)
st, b = kald(f'/rest/v1/tips?id=eq.{tid}', A, 'PATCH', {'tekst': 'x'}, {'Prefer': 'return=representation'}); t('A retter det godkendte', b == [] or st >= 400, b)
st, b = kald('/rest/v1/tip_svar?select=titel,godkendt', A); t('A får svaret', st == 200 and any(x['titel'] == 'testord ti' and x['godkendt'] for x in b), b)
st, b = kald('/rest/v1/tip_svar?select=titel', V); t('V ser ikke A\'s svar', b == [], b)
st, _ = kald(f'/rest/v1/tips?id=eq.{tid}', R, 'DELETE'); st2, b = kald(f'/rest/v1/tips?id=eq.{tid}', V); t('R sletter testtippet igen', b == [], b)

print('\n'.join(res)); print(sum(r.startswith('ok') for r in res), 'ok,', sum(r.startswith('FEJL') for r in res), 'fejl'); print('opskrift', oid)
