"""Screenshots of the built preview. Takes turns with other runs, because the machine is small.

  PORT=4811 python3 .preview/shoot.py [-w 1280] [-H 860] [-m] [-s] [-f] [-t 3000] name=PATH[@JS] ...
    -m phone (390x844, touch)   -s still (reduced motion)   -f full page   -t wait in ms   -x 2 pixel ratio
    PATH  store.html?page=product&look=paper&panel=0   or   index.html#/app/reviews
    JS    runs after the wait; its result is printed, then the shot is taken 1.2 s later
Files land in .preview/out/<name>.jpg. Prints page errors and any sideways overflow.
"""
import sys, os, asyncio, argparse, fcntl, time
from playwright.async_api import async_playwright
a = argparse.ArgumentParser(); a.add_argument('-w', type=int, default=1280); a.add_argument('-H', type=int, default=860); a.add_argument('-m', action='store_true'); a.add_argument('-s', action='store_true'); a.add_argument('-f', action='store_true'); a.add_argument('-t', type=int, default=2500); a.add_argument('-x', type=float, default=1); a.add_argument('shots', nargs='+')
o = a.parse_args(); out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(out, exist_ok=True)
def turn():
    while True:
        for i in range(2):
            f = open(f'/tmp/bb-turn-{i}', 'w')
            try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB); return f
            except OSError: f.close()
        time.sleep(0.5)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        W, H = (390, 844) if o.m else (o.w, o.H)
        c = await b.new_context(viewport={'width': W, 'height': H}, is_mobile=o.m, has_touch=o.m, device_scale_factor=o.x, reduced_motion='reduce' if o.s else 'no-preference')
        for s in o.shots:
            name, rest = s.split('=', 1); path, _, js = rest.partition('@'); pg = await c.new_page(); logs = []
            pg.on('console', lambda m: logs.append(m.type + ': ' + m.text[:400]) if m.type == 'error' else None); pg.on('pageerror', lambda e: logs.append('ERR ' + str(e)[:600]))
            try:
                await pg.goto(f"http://127.0.0.1:{os.environ.get('PORT', '4801')}/{path}", wait_until='load', timeout=60000); await pg.wait_for_timeout(o.t)
                if js: print(name, '->', await pg.evaluate(js)); await pg.wait_for_timeout(1200)
                await pg.screenshot(path=f'{out}/{name}.jpg', type='jpeg', quality=84, timeout=90000, full_page=o.f)
                over = await pg.evaluate('document.documentElement.scrollWidth - innerWidth')
                print(name, 'ok' if over <= 0 else f'SIDEWAYS OVERFLOW {over}px', *dict.fromkeys(logs), sep=' | ', flush=True)
            except Exception as e: print(name, 'FAILED', str(e)[:300], flush=True)
            await pg.close()
        await b.close()
lock = turn(); asyncio.run(main())
