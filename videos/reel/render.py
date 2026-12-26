"""render.py NAME [still t1,t2,..] [from to]: exact frames -> NAME/f/*.jpg; with no extra words it makes the whole video"""
import asyncio, sys, os, json, time, subprocess
from playwright.async_api import async_playwright
n=sys.argv[1]; H=os.path.dirname(os.path.abspath(__file__)); PORT=int(os.environ.get('PORT','4841')); W=int(os.environ.get('WORKERS','2')); FPS=30
A=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
async def open_(p):
    b=await p.chromium.launch(args=A); pg=await b.new_page(viewport={'width':1080,'height':1920}); pg.on('console',lambda m:print('LOG',m.text[:300],flush=True) if m.type=='error' else None); pg.on('pageerror',lambda e:print('PAGE',e,flush=True)); await pg.goto(f'http://127.0.0.1:{PORT}/videos/reel/{n}.html'); await pg.wait_for_function('!!window.__shot',timeout=90000,polling=200); await pg.evaluate("Promise.all([...document.images].map(i=>i.decode().catch(()=>0))).then(()=>document.fonts.ready).then(()=>1)"); return b,pg
async def shot(pg,t,f):
    await pg.evaluate(f'void frame({t})')
    for k in range(3):
        try: return await pg.screenshot(path=f,type='jpeg',quality=94,timeout=90000)
        except Exception as e: print('again',t,flush=True)
async def main():
    async with async_playwright() as p:
        if len(sys.argv)>2 and sys.argv[2]=='still':
            b,pg=await open_(p); os.makedirs(H+f'/{n}/s',exist_ok=True); T=[float(x) for x in sys.argv[3].split(',')]
            for i,t in enumerate(T): await shot(pg,t,H+f'/{n}/s/{i:03d}.jpg')
            print(await pg.evaluate('DUR')); await b.close()
            from PIL import Image,ImageDraw
            c=8; r=(len(T)+c-1)//c; im=Image.new('RGB',(c*250,r*445),'#fff'); d=ImageDraw.Draw(im)
            for i,t in enumerate(T): im.paste(Image.open(H+f'/{n}/s/{i:03d}.jpg').resize((245,436)),((i%c)*250,(i//c)*445)); d.text(((i%c)*250+6,(i//c)*445+4),f'{t:.2f}',fill='red')
            im.save(H+f'/{n}/sheet.jpg',quality=86); return
        b,pg=await open_(p); D=await pg.evaluate('DUR'); json.dump(dict(dur=D,cues=sorted(await pg.evaluate('cues')),**await pg.evaluate('AUDIO')),open(H+f'/{n}/cues.json','w')); await b.close(); N=int(D*FPS); os.makedirs(H+f'/{n}/f',exist_ok=True); t0=time.time()
        async def work(k):
            b,pg=await open_(p)
            for i in range(k,N,W): await shot(pg,i/FPS,H+f'/{n}/f/{i:05d}.jpg')
            await b.close()
        await asyncio.gather(*[work(k) for k in range(W)]); print(N,'frames',round(time.time()-t0),'s',flush=True)
    subprocess.run([sys.executable,H+'/sound.py',H+'/'+n],check=True)
    subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-framerate',str(FPS),'-i',H+f'/{n}/f/%05d.jpg','-i',H+f'/{n}/mix.wav','-frames:v',str(N),'-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709:out_range=tv','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',H+f'/{n}/{n}.mp4'],check=True); print('done')
asyncio.run(main())
