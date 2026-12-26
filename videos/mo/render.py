"""render.py NAME still beats | render.py NAME [from to] : page mo/NAME.html -> out/NAME.mp4. SUB = moments per frame."""
import base64, asyncio, sys, os, json, time, subprocess, numpy as np, cv2
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H); import post
n=sys.argv[1]; PORT=int(os.environ.get('PORT','4841')); W=int(os.environ.get('WORKERS','2')); SUB=int(os.environ.get('SUB','5')); FPS=30; O=f'{H}/out/{n}'; os.makedirs(O+'/f',exist_ok=True)
async def open_(p):
    b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1080,'height':1920}); pg.on('console',lambda m:print('LOG',m.text[:300],flush=True) if m.type=='error' else None); pg.on('pageerror',lambda e:print('PAGE',e,flush=True)); await pg.goto(f'http://127.0.0.1:{PORT}/videos/mo/'+(f'{n}.html' if os.path.exists(f'{H}/{n}.html') else f'f.html?n={n}'),wait_until='commit'); await pg.wait_for_function('window.READY||document.readyState=="complete"&&!window.NM',timeout=60000); pg._c=await pg.context.new_cdp_session(pg); await pg.evaluate("Promise.all([...document.images].map(i=>i.decode().catch(()=>0))).then(()=>document.fonts.load('italic 90px ISer')).then(()=>document.fonts.ready).then(()=>1)"); return b,pg
async def moment(pg,t,c=None): p=json.loads(await pg.evaluate(f'draw({t},{t if c is None else c})')); return cv2.imdecode(np.frombuffer(base64.b64decode((await pg._c.send('Page.captureScreenshot',dict(format='jpeg',quality=93,optimizeForSpeed=True)))['data']),np.uint8),1),p
async def one(pg,i,sub):
    """moments are spread over the open shutter; fast frames get more of them, so blur stays smooth"""
    at=lambda u:(i+(u-.5)*.6)/FPS; im,P=await moment(pg,at(.5),i/FPS)
    if sub<2: return post.finish([im],P,i)
    a,_=await moment(pg,at(0.),i/FPS); d=np.abs(a[::6,::6].astype(int)-im[::6,::6]).mean()
    if d<.25: return post.finish([im],P,i)
    k=sub if d<3 else round(sub*1.7) if d<9 else round(sub*2.4); ims=[a,im]
    for q in range(1,k): 
        if q*2!=k: ims.append((await moment(pg,at(q/k),i/FPS))[0])
    return post.finish(ims,P,i)
async def main():
    async with async_playwright() as p:
        b,pg=await open_(p)
        if len(sys.argv)>2 and sys.argv[2]=='still':
            T=[float(x) for x in sys.argv[3].split(',')]; c=10; r=(len(T)+c-1)//c; S=np.full((r*486,c*274,3),120,np.uint8)
            for i,t in enumerate(T): im=cv2.resize(await one(pg,round(t*12),6),(270,480),interpolation=cv2.INTER_AREA); cv2.putText(im,f'{t:g}',(8,20),0,.5,(80,80,255),1,16); S[(i//c)*486:(i//c)*486+480,(i%c)*274:(i%c)*274+270]=im
            cv2.imwrite(f'{H}/out/{n}.jpg',S,[1,90]); await b.close(); return
        D=await pg.evaluate('DUR'); N=round(D*FPS); a,z=(int(sys.argv[2]),int(sys.argv[3])) if len(sys.argv)>3 else (0,N); json.dump(dict(dur=D,cues=sorted(await pg.evaluate('cues')),music=await pg.evaluate('MU'),voice=[[f'{H}/V/{f}',t] for f,t in await pg.evaluate('window.VOICE||[]')]),open(O+'/cues.json','w')); await b.close(); t0=time.time()
        async def work(k):
            b,pg=await open_(p)
            for i in range(a+k,z,W): cv2.imwrite(f'{O}/f/{i:05d}.jpg',await one(pg,i,SUB),[1,94])
            await b.close()
        await asyncio.gather(*[work(k) for k in range(W)]); print(n,z-a,'frames',round(time.time()-t0),'s',flush=True)
    if z<N: return
    subprocess.run([sys.executable,H+'/../loop/sound.py',O],check=True)
    subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-framerate',str(FPS),'-i',O+'/f/%05d.jpg','-i',O+'/mix.wav','-frames:v',str(N),'-c:v','libx264','-preset','medium','-crf','20','-maxrate','12M','-bufsize','24M','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709:out_range=tv','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',f'{H}/out/{n}.mp4'],check=True)
asyncio.run(main())
