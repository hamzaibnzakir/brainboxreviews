"""Clicks through the store widgets like a shopper, in every look."""
import asyncio, os
from playwright.async_api import async_playwright
P = f"http://127.0.0.1:{os.environ.get('PORT', '4801')}/store.html?panel=0&delay=60"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for look in ('glass', 'paper', 'poster', 'clean'):
            c = await b.new_context(viewport={'width': 1200, 'height': 850}, reduced_motion='reduce'); pg = await c.new_page(); er = []; out = []
            pg.on('pageerror', lambda e: er.append(str(e)[:200])); pg.set_default_timeout(9000)
            async def T(s): return (await pg.evaluate("s=>document.querySelector(s)?.innerText||null", s) or '').replace('\n', ' ')[:70]
            async def N(s): return await pg.evaluate("s=>document.querySelectorAll(s).length", s)
            async def step(name, f):
                try: out.append(f"{name}: {await f()}")
                except Exception as e: out.append(f"{name}: FAILED {str(e)[:220]}")
            await pg.goto(f'{P}&page=product&look={look}&sent=published&brainbox-core.floating_tab=true'); await pg.wait_for_selector('.bb-review')
            async def more():
                a = await N('#bb-reviews .bb-review'); await pg.click('#bb-reviews .bb-more'); await pg.wait_for_timeout(500); return f"{a} -> {await N('#bb-reviews .bb-review')}"
            async def filt():
                btns = pg.locator('#bb-reviews .bb-rate__b, #bb-reviews .bb-bar'); k = await btns.count(); idx = [i for i in range(k) if '4' in (await btns.nth(i).inner_text())][0]
                await btns.nth(idx).click(); await pg.wait_for_timeout(500); r = await pg.evaluate("[...document.querySelectorAll('#bb-reviews .bb-review .bb-stars')].map(s=>s.querySelectorAll('.is-on').length).filter((x,i,a)=>a.indexOf(x)===i).join()")
                await btns.nth(idx).click(); await pg.wait_for_timeout(500); return f"only {r} stars, then {await N('#bb-reviews .bb-review')} back"
            async def light():
                await pg.locator('#bb-reviews .bb-gallery .bb-thumb').first.click(); await pg.wait_for_timeout(500); a = await N('.bb-dialog'); await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(300); s = await T('.bb-dialog'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(500); return f"open {a}, '{s[:40]}', after Esc {await N('.bb-dialog')}"
            async def write():
                await pg.locator('#bb-reviews .bb-summary .bb-btn--primary').click(); await pg.wait_for_selector('#bb-reviews form'); await pg.wait_for_timeout(700)
                await pg.evaluate("document.querySelector('#bb-reviews form input[name=rating][value=\"4\"]').click()"); await pg.fill('#bb-reviews form [name=title]', 'Test title'); await pg.fill('#bb-reviews form [name=body]', 'Test body from a shopper.'); await pg.fill('#bb-reviews form [name=name]', 'Ada T.')
                await pg.locator('#bb-reviews form button[type=submit]').click(); await pg.wait_for_timeout(1800); return await T('#bb-reviews .bb-form-box') or await T('#bb-reviews .bb-thanks')
            async def ask():
                await pg.locator('#bb-questions button').first.click(); await pg.wait_for_selector('#bb-questions form'); await pg.fill('#bb-questions form [name=body]', 'Is it heavy to hold?'); await pg.fill('#bb-questions form [name=name]', 'Ada'); await pg.locator('#bb-questions form button[type=submit]').click(); await pg.wait_for_timeout(700); return await T('#bb-questions .bb-thanks')
            async def tab():
                await pg.locator('.bb-floating button').first.click(); await pg.wait_for_selector('.bb-dialog .bb-review'); s = await N('.bb-dialog .bb-seal'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(700); return f"drawer seals {s}, after Esc {await N('.bb-dialog')}"
            for n, f in (('more', more), ('filter', filt), ('photos', light), ('write', write), ('ask', ask), ('tab', tab)): await step(n, f)
            await pg.goto(f'{P}&page=home&look={look}'); await pg.wait_for_timeout(600); await pg.evaluate("document.querySelector('[data-bb-widget=carousel]').scrollIntoView()"); await pg.wait_for_timeout(1500)
            async def car():
                f = "()=>{const w=document.querySelector('[data-bb-widget=carousel]').getBoundingClientRect(),m=w.left+w.width/2;let b=null,d=1e9;document.querySelectorAll('[data-bb-widget=carousel] figure, [data-bb-widget=carousel] .bb-card').forEach(c=>{const r=c.getBoundingClientRect(),x=Math.abs(r.left+r.width/2-m)-r.width/4;if(x<d){d=x;b=c}});return b&&b.innerText.replace(/\\n/g,' ').slice(0,26)}"
                a = await pg.evaluate(f); await pg.locator('[data-bb-widget=carousel] button[aria-label="Next"]').click(); await pg.wait_for_timeout(1300); return f"'{a}' -> '{await pg.evaluate(f)}'"
            await step('carousel', car)
            print(f'== {look}\n  ' + '\n  '.join(out) + f'\n  errors {er}', flush=True); await c.close()
        await b.close()
asyncio.run(main())
