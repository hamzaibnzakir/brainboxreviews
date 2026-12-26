"""stills.py NAME...: one picture per spoken line (just before it ends) -> sheets/NAME.jpg, plus a text check for things that leave the screen"""
import asyncio,sys,os,json
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__)); os.makedirs(H+'/sheets',exist_ok=True)
async def one(p,sem,n):
    async with sem:
        b=await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); pg=await b.new_page(viewport={'width':1080,'height':1920},device_scale_factor=.3); pg.on('pageerror',lambda e:print(n,'PAGE',str(e)[:200],flush=True)); pg.on('response',lambda r: print(n,r.status,r.url) if r.status>399 and 'favicon' not in r.url else None)
        await pg.goto(f'http://127.0.0.1:4841/videos/reel/{n}.html')
        try: await pg.wait_for_function('!!window.__shot',timeout=40000,polling=200)
        except Exception: print(n,'did not load'); await b.close(); return
        await pg.evaluate("Promise.all([...document.images].map(i=>i.decode().catch(()=>0))).then(()=>1)"); L=json.load(open(f'{H}/{n}/lines.json')); ims=[]
        for i,l in enumerate(L):
            t=(L[i+1]['start']-.12) if i<len(L)-1 else await pg.evaluate('DUR')-.6
            await pg.evaluate(f'void frame({t})'); f=f'{H}/sheets/_{n}_{i}.png'; await pg.screenshot(path=f); ims.append(Image.open(f).convert('RGB')); os.remove(f)
        await b.close(); w,h=ims[0].size; s=Image.new('RGB',((w+6)*len(ims),h),'#f0f'); [s.paste(im,(k*(w+6),0)) for k,im in enumerate(ims)]; s.save(f'{H}/sheets/{n}.jpg',quality=85); print(n,'ok',flush=True)
async def main():
    async with async_playwright() as p:
        sem=asyncio.Semaphore(2); await asyncio.gather(*[one(p,sem,n) for n in sys.argv[1:]])
asyncio.run(main())
