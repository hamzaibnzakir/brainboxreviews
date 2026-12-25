import sys, asyncio, json
from playwright.async_api import async_playwright
# shot.py W H mobile name=route[@js] ...
async def main():
    W, H, mob = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3] == '1'
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        c = await b.new_context(viewport={'width': W, 'height': H}, is_mobile=mob, has_touch=mob); pg = await c.new_page(); logs = []
        pg.on('console', lambda m: logs.append(m.type + ': ' + m.text[:700]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text else None); pg.on('pageerror', lambda e: logs.append('ERR ' + str(e)[:900]))
        first = True
        for a in sys.argv[4:]:
            name, rest = a.split('=', 1); route, _, js = rest.partition('@')
            if first: await pg.goto('http://127.0.0.1:4801/#' + route, wait_until='domcontentloaded', timeout=60000); first = False
            else: await pg.evaluate("r=>{location.hash='#'+r}", route)
            await pg.wait_for_timeout(5200)
            if js: print(name, await pg.evaluate(js)); await pg.wait_for_timeout(2600)
            await pg.screenshot(path=f'.preview/out/{name}.jpg', type='jpeg', quality=86, timeout=60000)
            print(name, await pg.evaluate("[document.querySelector('.bb-stage')?.className, document.documentElement.scrollWidth, innerWidth]"), flush=True)
        print('\n'.join(dict.fromkeys(logs))[:2500]); await b.close()
asyncio.run(main())
