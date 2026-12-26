"""render.py NAME still t1,t2.. | render.py NAME : page loop/x.html?n=NAME -> out/NAME.mp4"""
import asyncio, sys, os, json, time, subprocess
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__)); n=sys.argv[1]; PORT=int(os.environ.get('PORT','4841')); W=int(os.environ.get('WORKERS','2')); FPS=30; O=f'{H}/out/{n}'; os.makedirs(O+'/f',exist_ok=True)
async def open_(p):
    b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1080,'height':1920}); pg.on('console',lambda m:print('LOG',m.text[:300],flush=True) if m.type=='error' else None); pg.on('pageerror',lambda e:print('PAGE',e,flush=True)); await pg.goto(f'http://127.0.0.1:{PORT}/videos/loop/x.html?n={n}'); await pg.wait_for_function('window.READY',timeout=60000); return b,pg
async def shot(pg,t,f): await pg.evaluate(f'draw({t})'); await pg.screenshot(path=f,type='jpeg',quality=93)
async def main():
    async with async_playwright() as p:
        b,pg=await open_(p)
        if len(sys.argv)>2:
            from PIL import Image,ImageDraw
            T=[float(x) for x in sys.argv[3].split(',')]; c=8; r=(len(T)+c-1)//c; im=Image.new('RGB',(c*330,r*586),'#888'); d=ImageDraw.Draw(im)
            for i,t in enumerate(T): await shot(pg,t*.4,O+'/s.jpg'); im.paste(Image.open(O+'/s.jpg').resize((324,576)),((i%c)*330,(i//c)*586)); d.text(((i%c)*330+6,(i//c)*586+4),f'beat {t:g}',fill='red')
            im.save(f'{H}/out/{n}.jpg',quality=88); await b.close(); return
        D=await pg.evaluate('DUR'); json.dump(dict(dur=D,cues=sorted(await pg.evaluate('cues')),**await pg.evaluate('AUDIO')),open(O+'/cues.json','w')); await b.close(); N=round(D*FPS); t0=time.time()
        async def work(k):
            b,pg=await open_(p)
            for i in range(k,N,W): await shot(pg,i/FPS,f'{O}/f/{i:05d}.jpg')
            await b.close()
        await asyncio.gather(*[work(k) for k in range(W)]); print(n,N,'frames',round(time.time()-t0),'s',flush=True)
    subprocess.run([sys.executable,H+'/sound.py',O],check=True)
    subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-framerate',str(FPS),'-i',O+'/f/%05d.jpg','-i',O+'/mix.wav','-frames:v',str(N),'-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709:out_range=tv','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',f'{H}/out/{n}.mp4'],check=True); subprocess.run(['rm','-rf',O+'/f'])
asyncio.run(main())
