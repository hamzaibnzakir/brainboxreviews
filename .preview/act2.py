"""Walks through the admin with real clicks: PORT=4816 python3 .preview/act2.py [part ...]"""
import asyncio, os, sys, fcntl
from playwright.async_api import async_playwright
P=os.environ.get('PORT','4801'); parts=sys.argv[1:] or ['hero']
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for still in (True, False):
            c = await b.new_context(viewport={'width':1280,'height':900}, reduced_motion='reduce' if still else 'no-preference')
            pg = await c.new_page(); errs=[]
            pg.on('pageerror', lambda e: errs.append(str(e)[:400])); pg.on('console', lambda m: errs.append(m.text[:300]) if m.type in ('error','warning') else None); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            S=lambda n: pg.screenshot(path=f'.preview/out/{n}.jpg',type='jpeg',quality=86,timeout=90000); T=lambda s: pg.evaluate("s=>document.querySelector(s)?.textContent?.trim()",s)
            if 'hero' in parts:
                await pg.goto(f'http://127.0.0.1:{P}/index.html#/app', wait_until='domcontentloaded'); await pg.wait_for_selector('.bb-stage.is-ready',timeout=60000); await pg.wait_for_timeout(2500 if still else 16000)
                box=await (await pg.query_selector('.bb-hero__star')).bounding_box(); x,y=box['x']+box['width']/2,box['y']+box['height']/2
                if still:
                    await pg.click('.bb-light button:nth-child(3)'); await pg.wait_for_timeout(900); await S('h_only'); await pg.click('.bb-light button:nth-child(3)')
                    await pg.mouse.click(x-40,y+70); await pg.wait_for_timeout(1800); await S('h_open'); print('opened:', await T('.bb-hero__detail'))
                    await pg.click('.bb-hero__close'); await pg.wait_for_timeout(600); print('closed, dialog left:', await pg.evaluate("document.querySelectorAll('.bb-hero__detail').length"))
                else:
                    await S('m_rest'); await pg.mouse.move(x-60,y+60); await pg.wait_for_timeout(3000); await S('m_point'); print('tip:', await T('.bb-tip'), await pg.evaluate("document.querySelector('.bb-hero').style.cssText"))
                    await pg.mouse.move(300,300); await pg.click('text=Send a new review'); 
                    for k in range(5): await pg.wait_for_timeout(1500); await S(f'm_land{k}')
                    await pg.wait_for_timeout(9000); await S('m_landed'); print('text:', await T('.bb-hero__copy p'))
            if 'pages' in parts and not still:
                go=lambda r: pg.evaluate("r=>{location.hash='#'+r}",r)
                await pg.goto(f'http://127.0.0.1:{P}/index.html?plan=pro#/app/questions', wait_until='domcontentloaded'); await pg.wait_for_selector('.bb-ask'); H='.bb-ask .bb-sheet h2'
                print('q1:', await T(H)); await pg.locator('.bb-ask s-text-area textarea').click(); await pg.keyboard.type('Yes, the top rack is fine.'); await pg.wait_for_timeout(300); await S('q_typed'); await pg.keyboard.press('Control+Enter'); await pg.wait_for_timeout(180); await S('q_go'); await pg.wait_for_timeout(1200); print('q2:', await T(H), '| toast', await T('.toast'), '|', await T('.bb-ask__next h3')); await S('q_next')
                await pg.click('text=Skip for now'); await pg.wait_for_timeout(400); print('after skip:', await T(H)); await pg.click('.bb-ask__next li button'); await pg.wait_for_timeout(400); print('after jump:', await T(H))
                for i in range(2): await pg.click('.bb-ask >> text=Hide'); await pg.wait_for_timeout(1300)
                print('end:', await T('.bb-empty')); await pg.click('[role=tab] >> text="Answered"'); await pg.wait_for_timeout(600); await S('q_list'); print('threads', await pg.evaluate("document.querySelectorAll('.bb-thread').length"))
                await go('/app/settings'); await pg.wait_for_timeout(1200)
                logs=[]; pg.on('console', lambda m: logs.append(m.text) if 'settings sent' in m.text else None)
                await pg.locator('s-text-field[name=emailHeading] input').first.click(); await pg.keyboard.press('Control+A'); await pg.keyboard.type('How is it, {customer_name}?'); await pg.click('text=Publish new reviews automatically'); await pg.wait_for_timeout(500)
                print('heading:', await T('.bb-mail__card h3'), '| rule:', await T('.bb-says')); await pg.locator('.bb-mail').scroll_into_view_if_needed(); await S('set_live')
                await pg.evaluate("()=>{const s=document.querySelector('s-select[name=alertMaxRating]');s.value='5';s.dispatchEvent(new Event('change',{bubbles:true}))}"); await pg.wait_for_timeout(300); print('alerts:', await pg.evaluate("document.querySelector('#alerts .bb-says').textContent"))
                await pg.locator('s-button[type=submit] button').last.click(); await pg.wait_for_timeout(900); print('toast', await T('.toast')); print(*logs)
                await go('/app/groups'); await pg.wait_for_timeout(900); await pg.click('text=Create group'); await pg.wait_for_timeout(400); await pg.click('text=Pick products'); await pg.wait_for_timeout(400); await pg.locator('s-text-field[name=name] input').first.click(); await pg.keyboard.type('Mugs'); await pg.wait_for_timeout(200); await S('grp_edit'); await pg.click('text=Save group'); await pg.wait_for_timeout(900); print('groups', await pg.evaluate("[...document.querySelectorAll('.bb-group h2')].map(e=>e.textContent)"), await T('.toast'))
                await go('/app/reviews/r0'); await pg.wait_for_timeout(900); await pg.click('text=Publish'); await pg.wait_for_timeout(900); print('review state:', await T('.bb-state'), await T('.toast')); await pg.locator('s-text-area[name=reply] textarea').click(); await pg.keyboard.type('Thanks Tunde.'); await pg.click('text=Save reply'); await pg.wait_for_timeout(900); print('slip:', await T('.bb-slip__head'), await T('.toast'))
                await go('/app/integrations'); await pg.wait_for_timeout(900); await pg.click('text=Turn off'); await pg.wait_for_timeout(900); print('wires on', await pg.evaluate("document.querySelectorAll('.bb-wires .is-on').length"), await T('.toast'))
            print('still' if still else 'motion', 'ERRORS', list(dict.fromkeys(errs))[:6]); await c.close()
        await b.close()
locks=[open(f'/tmp/bb-turn-{i}','w') for i in range(2)]
import time
def turn():
    while True:
        for f in locks:
            try: fcntl.flock(f, fcntl.LOCK_EX|fcntl.LOCK_NB); return
            except OSError: pass
        time.sleep(.5)
turn(); asyncio.run(main())
