"""Gitterscriptet på alle sider, bredder, lyst og mørkt tema og stor tekst (skyens Chrome, Playwright).
Brug: KOGEBOG_MAIL=… KOGEBOG_KODE=… [OP=<opskrift-id> HUS=<husstand-id> PERSON=<profil-id>] [B=390lys,260stor] [S=#/tips,…] python3 tjek/maal.py ud.json [base-url]
Testkontoen logges ind; skrivninger til tabeller og lageret opfanges (intet gemmes). «stor» = 150 % zoom på en 390 px skærm (260 CSS-px).
Opsummering: python3 tjek/maal.py --opsum ud.json"""
import json, sys, asyncio
from playwright.async_api import async_playwright

BASE = sys.argv[2] if len(sys.argv) > 2 else 'https://rrp-maker.github.io/kogebog/'
import os
GITTER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gitter.js')
MAIL, PW = os.environ.get('KOGEBOG_MAIL', ''), os.environ.get('KOGEBOG_KODE', '')
HUS, OP, PERSON = os.environ.get('HUS', ''), os.environ.get('OP', ''), os.environ.get('PERSON', '')

MED0 = ['#/', '#/forslag/madplan', '#/opskrifter', f'#/opskrifter/{OP}', f'#/opskrifter/{OP}/lav', f'#/opskrifter/{OP}/rediger',
       '#/opskrifter/ny', '#/opskrifter/ny/link', '#/opskrifter/ny/fil', '#/opskrifter/ny/egen', '#/tips', '#/tips/ny',
       '#/profil', '#/profil/indstillinger', '#/profil/indstillinger/glas', '#/profil/konti', '#/profil/husstande',
       f'#/profil/husstande/{HUS}', f'#/profil/husstande/{HUS}/forlad', '#/profil/privatliv', '#/profil/privatliv/hvem',
       '#/profil/privatliv/hent', '#/profil/privatliv/rasmus', '#/profil/privatliv/slet', '#/profil/beskeder', '#/profil/venner',
       f'#/profil/person/{PERSON}', '#/profil/boern', '#/om', '#/om/privatliv', '#/om/vilkaar', '#/om/kontakt', '#/om/boern',
       '#/om/gennemsigtighed', '#/om/kilder', '#/import', '#/vaerksted', '#/vaerksted/anmeldelser', '#/vaerksted/ingredienser',
       '#/vaerksted/ingredienser/dtu', '#/vaerksted/ingredienser/regler', '#/vaerksted/ingredienser/claude',
       '#/vaerksted/ingredienser/kopier', '#/vaerksted/tips', '#/vaerksted/adgang', '#/vaerksted/designer', '#/vaerksted/billeder', '#/forslag/nye', f'#/opdater/{OP}', '#/tipsimport']
MED = [h for h in MED0 if not h.endswith('/') and '//' not in h]  # sider med et id springes over, hvis id'et mangler
UDEN = ['#/log-ind', '#/opret-konto', '#/se/00000000-0000-0000-0000-000000000000', '#/om']
import os
BREDDER0 = [(340, 'lys'), (390, 'lys'), (430, 'lys'), (744, 'lys'), (820, 'lys'), (1024, 'lys'), (390, 'moerk'), (1024, 'moerk'), (260, 'stor')]

BREDDER = [x for x in BREDDER0 if not os.environ.get('B') or f'{x[0]}{x[1]}' in os.environ['B'].split(',')]
if os.environ.get('S'): MED = [h for h in MED if any(k in h for k in os.environ['S'].split(','))]; UDEN = []

async def blok(route):  # skrivninger til tabeller opfanges; rpc (læsning) og login går igennem
    r = route.request
    if r.method in ('POST', 'PATCH', 'DELETE', 'PUT') and '/rest/v1/' in r.url and '/rest/v1/rpc/' not in r.url:
        return await route.fulfill(status=201, body='[]', headers={'content-type': 'application/json'})
    if '/storage/v1/object/' in r.url and r.method in ('POST', 'PUT', 'DELETE'):
        return await route.fulfill(status=200, body='{}')
    await route.continue_()

async def maal(ctx, sider, bredde, tema, ud, fejl):
    page = await ctx.new_page()
    page.on('console', lambda m: m.type == 'error' and fejl.append((bredde, tema, page.url, m.text[:200])))
    page.on('pageerror', lambda e: fejl.append((bredde, tema, page.url, 'pageerror ' + str(e)[:200])))
    await page.goto(BASE + sider[0], wait_until='networkidle')
    for h in sider:
        try:
            await page.evaluate('h => { location.hash = h }', h)
            await page.wait_for_timeout(250)
            await page.wait_for_load_state('networkidle')
            await page.wait_for_timeout(700)
            if not await page.evaluate('typeof Gitter !== "undefined"'):
                await page.add_script_tag(path=GITTER)
            r = await page.evaluate('() => { if (typeof Blod !== "undefined") Blod.ret && Blod.ret(); return Gitter.tjek({ trin: 8 }) }')
            ud.append({'side': h, 'endte': await page.evaluate('location.hash'), 'bredde': bredde, 'tema': tema, 'tal': r['tal'], 'fund': r['fund'][:60]})
        except Exception as e:
            ud.append({'side': h, 'bredde': bredde, 'tema': tema, 'fejl': str(e)[:200]})
    await page.close()

async def main():
    ud, fejl = [], []
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}), args=['--no-sandbox'])
        # login én gang og genbrug lageret
        c0 = await b.new_context(viewport={'width': 390, 'height': 844})
        pg = await c0.new_page(); await pg.goto(BASE + '#/log-ind', wait_until='networkidle')
        await pg.evaluate('([m, k]) => Konto.logInd(m, k)', [MAIL, PW]); await pg.wait_for_timeout(1500)
        state = await c0.storage_state(); await c0.close()
        for bredde, tema in BREDDER:
            for login, sider in ((True, MED), (False, UDEN)):
                if not sider: continue
                ctx = await b.new_context(viewport={'width': bredde, 'height': 844 if bredde < 700 else 1180 if bredde < 1000 else 768},
                    color_scheme='dark' if tema == 'moerk' else 'light', reduced_motion='reduce', storage_state=state if login else None,
                    has_touch=bredde < 1000)
                await ctx.route('**/*', blok)
                await maal(ctx, sider, bredde, tema + ('' if login else '-uden'), ud, fejl)
                await ctx.close()
                print(bredde, tema, login, flush=True)
        await b.close()
    json.dump({'maal': ud, 'konsol': fejl}, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)

def opsum(fil):
    import collections
    d = json.load(open(fil))
    print('konsolfejl:', len(d['konsol']), '· sider med fejl:', [m['side'] for m in d['maal'] if 'fejl' in m])
    for m in d['maal']:
        if 'tal' in m and sum(m['tal'].values()):
            c = collections.Counter((f['type'], f['hvor'][-60:], str(f.get('v'))[:24]) for f in m['fund'])
            print(m['bredde'], m['tema'], m['side'][:40], {k: v for k, v in m['tal'].items() if v}, list(c.items())[:3])

if sys.argv[1] == '--opsum': opsum(sys.argv[2])
else: asyncio.run(main())
