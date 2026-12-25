import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        async def go(n,w,h,routes,nogl=False,**k):
            c=await b.new_context(viewport={'width':w,'height':h},**k); g=await c.new_page(); e=[]
            g.on('pageerror',lambda x:e.append(str(x)[:300]))
            if nogl: await g.add_init_script("HTMLCanvasElement.prototype.getContext=(o=>function(t,...a){return t=='webgl2'?null:o.call(this,t,...a)})(HTMLCanvasElement.prototype.getContext)")
            await g.goto('http://127.0.0.1:4801/#'+routes[0],wait_until='domcontentloaded')
            for i,r in enumerate(routes):
                await g.evaluate("r=>{location.hash='#'+r}",r); await g.wait_for_timeout(3600); await g.screenshot(path=f'.preview/out/{n}{i}.jpg',type='jpeg'); print(n,r,await g.evaluate("[document.querySelector('.bb-stage').className,document.documentElement.scrollWidth,innerWidth]"),e)
            await c.close()
        await go('ng',1280,800,['/app','/app/reviews','/app/requests','/app/import'],nogl=True)
        await go('rm',1280,800,['/app','/app/import'],reduced_motion='reduce')
        await go('ph',390,844,['/app','/app/reviews'],is_mobile=True,has_touch=True)
        # leak check: hop between pages and count live canvases
        g=await b.new_page(); w=[]; g.on('console',lambda m:w.append(m.text[:160]) if 'context' in m.text.lower() else None); await g.goto('http://127.0.0.1:4801/#/app',wait_until='domcontentloaded')
        for i in range(24): await g.evaluate("r=>{location.hash='#'+r}",['/app/reviews','/app','/app/requests','/app/import'][i%4]); await g.wait_for_timeout(450)
        await g.wait_for_timeout(2500); print('after 24 page hops:',await g.evaluate("[document.querySelectorAll('canvas').length,document.querySelector('.bb-stage').className]"),w[:3]); await b.close()
asyncio.run(main())
