# Fase 7: adgang uden om appen over REST og lageret (anon og en testkonto i husstanden). Kræver test/login.py og en testkonto.
import json, urllib.request, urllib.error, login
URL='https://sufyfmpsiiaajmbxpbkp.supabase.co'; KEY='sb_publishable_b_edLQ_kWh7sUeVN9ZLn4A_-UhpRLQU'
def kald(sti, tok=None, metode='GET', body=None, ekstra={}):
    h={'apikey':KEY,'Content-Type':'application/json', **ekstra}
    if tok: h['Authorization']='Bearer '+tok
    r=urllib.request.Request(URL+sti, data=json.dumps(body).encode() if body is not None else None, headers=h, method=metode)
    try:
        s=urllib.request.urlopen(r, timeout=30); b=s.read(); return s.status, (json.loads(b) if b and b[:1] in b'[{' else b[:80])
    except urllib.error.HTTPError as e: return e.code, e.read()[:120]
_, s = login.init('test-fase7@kogebog.invalid', open('.tpw').read().strip()); T=s['access_token']
sti=kald('/rest/v1/opskrift_billeder?select=sti&limit=1', T)[1][0]['sti']
res=[]
def t(navn, ok): res.append(('ok  ' if ok else 'FEJL')+' '+navn)
for hvem, tok in [('anon', None), ('husstand', T)]:
    a = hvem=='anon'
    st,b=kald('/rest/v1/opskrifter?select=id', tok); t(f'{hvem} opskrifter ({st}, {len(b) if isinstance(b,list) else b})', (b==[] ) if a else (st==200 and len(b)>0))
    st,b=kald('/rest/v1/tips?select=id', tok); t(f'{hvem} tips ({len(b) if isinstance(b,list) else st})', (b==[]) if a else len(b)>0)
    for tab in ['madplan','hjemme','favoritter','opskrift_billeder','ingrediens_backup','ingrediens_gennemgang','profiler','konti','medlemmer']:
        st,b=kald(f'/rest/v1/{tab}?select=*', tok); n=len(b) if isinstance(b,list) else None
        t(f'{hvem} læser {tab} ({st}, {n})', (n in (0,None)) if a or tab in ('ingrediens_backup','ingrediens_gennemgang') else n is not None)
    st,b=kald('/rest/v1/madplan?id=eq.vaerksted-kode&select=id', tok); t(f'{hvem} læser Værkstedets kode ({b})', b in ([],) or st>=400)
    st,b=kald('/rest/v1/vaerksted?select=noegle', tok); t(f'{hvem} vaerksted ({b})', b==[{'noegle':'standardfarver'}])
    for tab in ['tilpasning','objekter','ingredienser','ingrediens_kategorier','ingrediens_regler']:
        st,b=kald(f'/rest/v1/{tab}?select=*&limit=1', tok); t(f'{hvem} læser {tab}', st==200 and len(b)==1)
    st,b=kald('/rest/v1/tilpasning?noegle=eq.gem', tok, 'PATCH', {'farve':None}, {'Prefer':'return=representation'}); t(f'{hvem} retter layout ({st},{b if st<300 else ""})', st>=400 or b==[])
    st,b=kald('/rest/v1/ingredienser', tok, 'POST', {'navn':'zz rest','navn_norm':'zz rest'}); t(f'{hvem} skriver i kataloget ({st})', st>=400)
    st,b=kald('/rest/v1/vaerksted?noegle=eq.standardfarver', tok, 'PATCH', {'opdateret':'2026-01-01T00:00:00Z'}, {'Prefer':'return=representation'}); t(f'{hvem} retter farver ({st},{b if st<300 else ""})', st>=400 or b==[])
    st,b=kald('/rest/v1/opskrifter', tok, 'POST', {'titel':'zz rest'}); t(f'{hvem} opretter opskrift uden husstand ({st})', st>=400 if a else True)
    if not a and st<300: kald("/rest/v1/opskrifter?titel=eq.zz%20rest", tok, 'DELETE')
    st,b=kald('/rest/v1/rpc/ingrediens_ret', tok, 'POST', {'p':{}}); t(f'{hvem} ingrediens_ret ({st})', st>=400)
    st,b=kald(f'/storage/v1/object/public/opskrift-billeder/{sti}-s.jpg', tok); t(f'{hvem} offentlig billedadresse ({st})', st>=400)
    st,b=kald('/storage/v1/object/sign/opskrift-billeder', tok, 'POST', {'expiresIn':60,'paths':[sti+'-s.jpg']})
    ok_sign = st==200 and isinstance(b,list) and b and b[0].get('signedURL')
    t(f'{hvem} signerer billede ({st})', (not ok_sign) if a else bool(ok_sign))
    if ok_sign: s2,_=kald('/storage/v1'+b[0]['signedURL']); t(f'{hvem} henter signeret billede ({s2})', s2==200)
    st,b=kald('/storage/v1/object/opskrift-billeder/zz-test/x.jpg', tok, 'POST', {}); t(f'{hvem} lægger fil i fremmed mappe ({st})', st>=400)
    st,b=kald('/functions/v1/hent-opskrift', tok or KEY, 'POST', {'url':'https://example.com'}); t(f'{hvem} hent-opskrift ({st})', st==401 if a else st==200)
print('\n'.join(res)); print(sum(r.startswith('ok') for r in res),'ok,', sum(r.startswith('FEJL') for r in res),'fejl')
