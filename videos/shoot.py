import asyncio,sys
from playwright.async_api import async_playwright
from PIL import Image
async def main():
    ids=sys.argv[1:] or list('123456')
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for i in ids:
            pg=await b.new_page(viewport={'width':1080,'height':1920}); pg.on('console',lambda m:None if 'GPU stall' in m.text else print(i,m.text)); pg.on('pageerror',lambda e:print(i,e)); await pg.goto(f'http://127.0.0.1:4841/{i}.html'); await pg.wait_for_timeout(1200)
            if await pg.evaluate("!!window.SHOT"):
                await pg.wait_for_function("!!window.__shot",timeout=60000,polling=200); await pg.wait_for_timeout(300); await pg.evaluate("void window.__shot(window.SHOT)"); await pg.wait_for_timeout(400)
            await pg.screenshot(path=f'f{i}.png'); await pg.close()
        await b.close()
    from PIL import ImageDraw,ImageFont; im=Image.new('RGB',(3*540+80,2*1030+40),'#e9e9ee'); dr=ImageDraw.Draw(im); ft=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',27); L=['1  One order builds a star','2  Which one?','3  Shopify said no','4  Too perfect','5  Your first five','6  The mug']
    for n,i in enumerate('123456'):
        try: im.paste(Image.open(f'f{i}.png').convert('RGB').resize((540,960),Image.LANCZOS),(20+(n%3)*560,20+(n//3)*1030)); dr.text((26+(n%3)*560,994+(n//3)*1030),L[n],fill='#1a0f3d',font=ft)
        except Exception as e: print(e)
    im.save('sheet.jpg',quality=88)
asyncio.run(main())
