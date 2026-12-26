import asyncio,time
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        c=await b.new_context(viewport={'width':1080,'height':1920},device_scale_factor=2/3); pg=await c.new_page(); pg.on('pageerror',lambda e:print(e)); await pg.goto('http://127.0.0.1:4841/clip.html')
        await pg.wait_for_function("!!window.__shot",timeout=60000,polling=200); await pg.wait_for_timeout(400); t=time.time()
        for i in range(192):
            await pg.evaluate(f"void window.FRAME({i/30})"); await pg.screenshot(path=f'c/{i:04d}.jpg',type='jpeg',quality=93)
        print(round(time.time()-t),'s'); await b.close()
import os; os.makedirs('c',exist_ok=True); asyncio.run(main())
