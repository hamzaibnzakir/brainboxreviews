import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await (await b.new_context(viewport={'width':1280,'height':900})).new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)[:400])); pg.on('console', lambda m: errs.append(m.text[:300]) if m.type=='error' else None); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        S=lambda n: pg.screenshot(path=f'.preview/out/{n}.jpg',type='jpeg',quality=86,timeout=60000); T=lambda s: pg.evaluate("s=>document.querySelector(s)?.textContent?.trim()",s); go=lambda r: pg.evaluate("r=>{location.hash='#'+r}",r)
        await pg.goto(f'http://127.0.0.1:{__import__("os").environ.get("PORT","4801")}/index.html#/app/reviews', wait_until='domcontentloaded'); await pg.wait_for_selector('.bb-stage.is-ready',timeout=30000); await pg.wait_for_timeout(2500)
        print('deck:', await T('.bb-deck h2'), '| top:', await T('.bb-pcard:not([aria-hidden=true]) h3'))
        box=await (await pg.query_selector('.bb-pcard:not([aria-hidden=true])')).bounding_box(); x,y=box['x']+150,box['y']+290
        await pg.mouse.move(x,y); await pg.mouse.down(); await pg.mouse.move(x+90,y+5,steps=6); await pg.wait_for_timeout(200); await S('drag'); await pg.mouse.move(x+190,y+8,steps=4); await pg.mouse.up(); await pg.wait_for_timeout(300); await S('fly'); await pg.wait_for_timeout(2500)
        print('after throw right:', await T('.bb-deck h2'), '| top:', await T('.bb-pcard:not([aria-hidden=true]) h3'), '| toast', await T('.toast'))
        await pg.keyboard.press('ArrowLeft'); await pg.wait_for_timeout(2000); print('after key left:', await T('.bb-deck h2'), '| top:', await T('.bb-pcard:not([aria-hidden=true]) h3'))
        await pg.keyboard.press('z'); await pg.wait_for_timeout(1500); print('after undo:', await T('.bb-deck h2'), '| top:', await T('.bb-pcard:not([aria-hidden=true]) h3'))
        await pg.keyboard.press('r'); await pg.wait_for_timeout(1500); await pg.fill('#bb-quick-reply','Thanks so much, enjoy it'); await S('flip'); await pg.click('.bb-pcard__back button[type=submit]'); await pg.wait_for_timeout(900); print('reply toast:', await T('.toast'))
        for i in range(5):
            await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(1500)
        print('end:', await T('.bb-deck h2'), await T('.bb-deck__copy p')); await S('done')
        await pg.click('text=Wall'); await pg.wait_for_timeout(1500); await pg.evaluate("document.querySelector('.bb-wall').scrollIntoView()"); await pg.wait_for_timeout(700); await S('wall')
        print('wall cards', await pg.evaluate("document.querySelectorAll('.bb-wcard').length"))
        await go('/app/import'); await pg.wait_for_timeout(4000); await pg.set_input_files('input[type=file]','.preview/test.csv'); await pg.wait_for_timeout(5200); await S('import2'); print('import:', await T('.bb-import h2'), '|', await T('.bb-import__copy p'))
        await pg.evaluate("()=>{const s=document.querySelector('s-select[name=minRating]');s.value='4';s.dispatchEvent(new Event('change',{bubbles:true}))}"); await pg.wait_for_timeout(700); print('4+ filter:', await T('.bb-import h2'))
        await pg.click('.bb-import button[type=submit]'); await pg.wait_for_timeout(5500); print('imported toast:', await T('.toast'), '| back to:', await T('.bb-import h2')); 
        await go('/app'); await pg.wait_for_timeout(4500); c0=await T('.bb-hero__copy p'); await pg.click('text=Send a new review'); await pg.wait_for_timeout(1000); await S('arrive'); await pg.wait_for_timeout(2500); print('live:', c0, '->', await T('.bb-hero__copy p'))
        await pg.click('text=See a brand new store'); await pg.wait_for_timeout(5500); await S('new'); print('new store:', await T('.bb-hero h2'), '|', await T('.bb-hero__next'))
        await go('/app/reviews'); await pg.wait_for_timeout(1500); await S('newreviews'); print('stages on empty reviews:', await pg.evaluate("document.querySelectorAll('.bb-stage').length"))
        print('ERRORS', list(dict.fromkeys(errs))[:6]); await b.close()
asyncio.run(main())
