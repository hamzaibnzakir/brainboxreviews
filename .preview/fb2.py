"""No WebGL, phone and small widths: PORT=4816 python3 .preview/fb2.py"""
import asyncio, os
from playwright.async_api import async_playwright
P=os.environ.get('PORT','4801')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        async def go(n,w,h,routes,nogl=False,**k):
            c=await b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce',**k); g=await c.new_page(); e=[]
            g.on('pageerror',lambda x:e.append(str(x)[:300]))
            if nogl: await g.add_init_script("HTMLCanvasElement.prototype.getContext=(o=>function(t,...a){return t=='webgl2'?null:o.call(this,t,...a)})(HTMLCanvasElement.prototype.getContext)")
            await g.goto(f'http://127.0.0.1:{P}/index.html#'+routes[0],wait_until='domcontentloaded')
            for i,r in enumerate(routes):
                await g.evaluate("r=>{location.hash='#'+r}",r); await g.wait_for_timeout(1500 if nogl else 4000); await g.screenshot(path=f'.preview/out/{n}{i}.jpg',type='jpeg'); print(n,r,await g.evaluate("[document.querySelector('.bb-stage')?.className,document.documentElement.scrollWidth,innerWidth]"),e)
            await c.close()
        await go('ng',1280,800,['/app','/app/reviews','/app/requests','/app/import','/app/plans'],nogl=True)
        await go('ngp',390,844,['/app','/app/requests'],nogl=True,is_mobile=True)
        await go('ph',390,900,['/app','/app/reviews','/app/requests','/app/import'],is_mobile=True,has_touch=True)
        await go('ps',320,900,['/app'],is_mobile=True,has_touch=True)
        await b.close()
asyncio.run(main())
