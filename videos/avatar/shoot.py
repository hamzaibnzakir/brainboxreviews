import asyncio
from playwright.async_api import async_playwright
from PIL import Image,ImageDraw,ImageFont
def polish(m,i):
    from PIL import ImageEnhance as E,ImageFilter
    if i not in '12': return m
    m=E.Color(m).enhance(1.28); m=E.Contrast(m).enhance(1.14); m=E.Brightness(m).enhance(1.12); return m.filter(ImageFilter.UnsharpMask(3,70,2))
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for i in '1234':
            pg=await b.new_page(viewport={'width':1080,'height':1080},device_scale_factor=1.75); pg.on('pageerror',lambda e:print(i,e)); await pg.goto(f'http://127.0.0.1:4841/videos/avatar/{i}.html')
            if i in '12': await pg.wait_for_function('!!window.__shot',timeout=60000,polling=200); await pg.evaluate('void __shot(SHOT)')
            await pg.wait_for_timeout(300); await pg.screenshot(path=f'r{i}.png'); polish(Image.open(f'r{i}.png').convert('RGB').resize((1080,1080),Image.LANCZOS),i).save(f'{i}.png'); await pg.close()
        await b.close()
    F=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s)
    def circ(i,s):
        m=Image.new('L',(s*4,s*4)); ImageDraw.Draw(m).ellipse((0,0,s*4-1,s*4-1),fill=255); return Image.open(f'{i}.png').resize((s,s),Image.LANCZOS),m.resize((s,s),Image.LANCZOS)
    im=Image.new('RGB',(1720,1000),'#fff'); d=ImageDraw.Draw(im); d.rectangle((860,0,1720,1000),fill='#101114'); 
    im=Image.new('RGB',(1720,900),'#ffffff'); d=ImageDraw.Draw(im); d.rectangle((0,560,1720,900),fill='#101114')
    for n,i in enumerate('1234'):
        x=40+n*425; a,m=circ(i,370); im.paste(a,(x,100),m); d.text((x,30),'ABCD'[n],fill='#1a0f3d',font=F(46))
        X=x
        for s in (120,72,40): a,m=circ(i,s); im.paste(a,(X,730-s//2),m); X+=s+30
    d.text((40,585),'In the comments and on a phone',fill='#8b8b95',font=F(26)); im.save('choose.png')
asyncio.run(main())
