"""Music and effects for the loop videos. All made from numbers, so all ours. python sound.py out/NAME (needs cues.json there)"""
import sys, os, json, subprocess, numpy as np, soundfile as sf
H=os.path.dirname(os.path.abspath(__file__)); import importlib.util as iu; _s=iu.spec_from_file_location('kit',H+'/../reel/sound.py'); K=iu.module_from_spec(_s); _s.loader.exec_module(K)
SR,T,bp,lp,hp,norm,sweep,st,verb,S=(getattr(K,x) for x in 'SR T bp lp hp norm sweep st verb S'.split())
F=lambda m:440*2**((m-69)/12); b=.4
def cow(m,d=.22): t=T(d); f=F(m); x=np.sign(np.sin(2*np.pi*f*t))+np.sign(np.sin(2*np.pi*f*1.482*t)); return bp(x,f*.9,min(9000,f*4.5))*(np.exp(-t*15)+.35*np.exp(-t*5))*np.minimum(1,(d-t)*60)
def bell(m,d=.9): t=T(d); f=F(m); return sum(a*np.sin(2*np.pi*f*r*t)*np.exp(-t*k) for a,r,k in ((1,1,5),(.5,2.76,9),(.3,5.4,16)))*np.minimum(1,(d-t)*30)
def mar(m,d=.5): t=T(d); f=F(m); return (np.sin(2*np.pi*f*t)*np.exp(-t*9)+.35*np.sin(2*np.pi*f*3.93*t)*np.exp(-t*24)+.12*np.sin(2*np.pi*f*9.2*t)*np.exp(-t*50))*np.minimum(1,(d-t)*40)
def saw(m,d,cut=2600): t=T(d); f=F(m); x=sum(2*((f*k*t+p)%1)-1 for k,p in ((1,0),(1.006,.3),(.994,.7))); return lp(x,cut)*np.minimum(1,t*90)*np.minimum(1,(d-t)*30)
def e808(m0,m1,d,drive=2.4): t=T(d); f=F(m1)+(F(m0)-F(m1))*np.exp(-t*18); p=2*np.pi*np.cumsum(f)/SR; x=np.sin(p); return np.tanh(x*drive*np.exp(-t*.9))*np.minimum(1,t*400)*np.minimum(1,(d-t)*25)
def kick(d=.3): t=T(d); return np.tanh((sweep(190,45,d,7)*np.exp(-t*10)+hp(K.noise(d),3000)*np.exp(-t*220)*.35)*2.4)
def clap(d=.24): t=T(d); return bp(K.noise(d),900,7000)*(np.exp(-t*24)+.8*np.exp(-((t-.011)/.004)**2)+.7*np.exp(-((t-.024)/.004)**2))
def snap(d=.12): t=T(d); return bp(K.noise(d),1600,5200)*np.exp(-t*60)+.6*np.sin(2*np.pi*1750*t)*np.exp(-t*70)
def hat(d=.05,o=0): d=.2 if o else d; t=T(d); return hp(K.noise(d),8200)*np.exp(-t*(20 if o else 100))
ROOT={'phonk':[33,33,29,31],'jersey':[33,29,36,31],'trap':[28,28,31,26],'glass':[33,40,29,36]}
RIFF=[[0,None,0,3,None,0,7,None,5,None,3,0,None,-2,0,None],[12,None,None,12,10,None,7,None,12,None,None,15,None,12,10,7],[0,0,None,7,None,None,5,3,0,None,3,None,-2,None,0,None],[7,None,5,None,3,None,5,7,None,3,None,0,None,None,3,5]]
def music(dur,style,seed=1,quiet=()):
    r=np.random.default_rng(seed); n=int((dur+2)*SR); D=np.zeros((n,2)); M=np.zeros((n,2)); L=np.zeros(n); duck=np.ones(n); N=int(round(dur/b)); root=ROOT[style]; k0=(seed*5)%5-2; rf=RIFF[seed%4]; rf2=RIFF[(seed+1)%4]
    def put(Y,x,at,g=1.,pan=0.):
        p=int(at*SR)
        if p>=n or p<0: return
        x=x[:n-p]
        if Y.ndim==1: Y[p:p+len(x)]+=x*g
        else: Y[p:p+len(x),0]+=x*g*(1-max(0,pan)); Y[p:p+len(x),1]+=x*g*(1+min(0,pan))
    def kk(q,g=1.):
        put(D,kick(),q*b,.95*g); p=int(q*b*SR); e=1-.75*np.exp(-T(.28)*13); duck[p:p+len(e)]=np.minimum(duck[p:p+len(e)],e[:max(0,n-p)])
    q=lambda x:any(a<=x<c for a,c in quiet)
    for bar in range((N+3)//4):
        o=bar*4; ro=root[(bar//1)%4]+k0; last=bar%4==3; full=not q(o)
        if style=='phonk':
            if full: [kk(o+x) for x in (0,1.5,2.75 if bar%2 else 2.5)]; put(D,clap(),(o+2)*b,.6)
            for i in range(16): put(D,hat(),(o+i*.25)*b,.17 if i%4==2 else .09,(-.3,.3)[i%2])
            for i,x in enumerate(rf if bar%4<2 else rf2):
                if x is not None: put(M,cow(69+k0-12*(0 if seed%2 else 0)+x),(o+i*.25)*b,.23 if full else .13,.15*(-1)**i)
            if full: put(L,e808(ro+12,ro,1.4*b),o*b,.62); put(L,e808(ro,ro,.9*b),(o+1.5)*b,.55); put(L,e808(ro+7,ro+(3 if last else 0),1.3*b),(o+2.5)*b,.55)
        elif style=='jersey':
            if full: [kk(o+x) for x in (0,1,2,2.75,3.5)]; [put(D,clap(),(o+x)*b,.45) for x in (1,3)]; put(D,snap(),(o+2.5)*b,.4,.3)
            for i in range(8): put(D,hat(o=i%2),(o+i*.5)*b,.15 if i%2 else .1)
            ch=[0,3 if (bar%4) in (0,) else 4,7,10+(bar%2)]
            for i,x in enumerate((0,.75,1.5,2.25,3,3.5)): [put(M,saw(ro+24+c,.2,1500+500*(i%3)+(1200 if full else 0)),(o+x)*b,.07,(-.4,.4,-.2,.2)[j]) for j,c in enumerate(ch)]
            for i,x in enumerate(rf): put(M,mar(ro+48+(x%12)),(o+i*.25)*b,.12,.3*(-1)**i) if x is not None and bar%2 else None
            if full: [put(L,e808(ro+5,ro,l*b,1.5),(o+x)*b,.5) for x,l in ((0,.9),(1.5,.45),(2,.7),(2.75,.7),(3.5,.45))]
        elif style=='trap':
            if full: [kk(o+x) for x in ((0,2.75) if bar%2 else (0,1.5))]; put(D,clap(),(o+2)*b,.65); put(D,snap(),(o+2)*b,.35)
            for i in range(16 if not last else 28): put(D,hat(),(o+(i*.25 if not last or i<10 else 2.5+(i-10)/12))*b,.12+.04*(i%2),.4*np.sin(i))
            for i,x in enumerate(rf2):
                if x is not None and i%2==0 or i in (3,11): put(M,bell(ro+48+((x or 0)%12)),(o+i*.25)*b,.15,.35*(-1)**(i//2))
            if full: put(L,e808(ro+12,ro,2.2*b,2.8),o*b,.62); put(L,e808(ro,ro+(5 if last else 0),1.2*b,2.8),(o+2.75)*b,.55)
        else:
            if full: [kk(o+x,.8) for x in (0,2)]; [put(D,snap(),(o+x)*b,.5) for x in (1,3)]
            for i in range(8): put(D,hat(o=i%4==3),(o+i*.5+(.04 if i%2 else 0))*b,.10)
            sc=[0,3,7,10,12,15,19,22]; 
            for i in range(16): put(M,mar(ro+36+sc[(i*3+bar*2+seed)%8]),(o+i*.25)*b,.17 if i%4==0 else .11,.5*np.sin(i*1.3))
            put(M,saw(ro+24,4*b,700),o*b,.05); put(M,saw(ro+31,4*b,700),o*b,.04)
            if full: [put(L,e808(ro+12,ro+12,l*b,1.2),(o+x)*b,.42) for x,l in ((0,1.3),(1.5,.4),(2,.9),(3,.8))]
        if last and full: # a small turn before the next part
            for i in range(6): put(D,clap(),(o+3.25+i*.125)*b,.16+.05*i,(-.4,.4)[i%2])
    M2=np.stack([verb(M[:,i],1.2,.28,7000)[:n] for i in (0,1)],1)
    Y=D*1.25+(M2*2.0+(L*.40+hp(np.tanh(L*2.2),170)*.30)[:,None])*duck[:,None]; Y=np.stack([hp(Y[:,i],34) for i in (0,1)],1); return np.tanh(Y*.9)[:int(dur*SR)]
def mix(d):
    c=json.load(open(d+'/cues.json')); dur=c['dur']; n=int(round(dur*SR)); FX=np.zeros((n+4*SR,2)); cache={}
    for t,name,g,*a in c['cues']:
        k=(name,tuple(a)); x=cache.get(k); x=cache.setdefault(k,S[name](*a)) if x is None else x; lead={'riser':len(x),'whoosh':int(len(x)*.55)}.get(name,0); p=max(0,int(t*SR)-lead); x=x[max(0,lead-int(t*SR)):]; x=x[:len(FX)-p]; FX[p:p+len(x)]+=x*g
    FX=np.stack([verb(FX[:,i],.9,.12)[:n] for i in (0,1)],1); m=c['music']; B=norm(music(dur,m['style'],m.get('seed',1),[tuple(x) for x in m.get('quiet',())]),.85)
    if c.get('voice'):   # [[wav, second], ...]: the voice stands in front, music and effects step back while it speaks
        from scipy.signal import resample_poly
        V=np.zeros(n)
        for f,t in c['voice']:
            v,sr=sf.read(f); v=v.mean(1) if v.ndim>1 else v; v=resample_poly(v,SR,sr); v=hp(v,85); v=v+.22*hp(v,3500); e=np.sqrt(lp(v**2,9).clip(1e-9)); v=v*np.minimum(1,(.12/e.clip(.02))**.38); p=int(t*SR); v=v[:n-p]; V[p:p+len(v)]+=v
        V=norm(V,.8); env=np.sqrt(lp(V**2,5).clip(0)); dk=(1/(1+env*8))[:,None]; VV=np.stack([V,V],1)
        Y=VV*1.25+B*m.get('gain',.62)*.62*(.3+.7*dk)+FX*m.get('fx',.42)*.8*(.4+.6*dk); Y=np.tanh(Y*1.05); sf.write(d+'/raw.wav',Y,SR); q=np.abs(V)>.05; R0=(Y-np.tanh(VV*1.25*1.05)).mean(1); print('voice over the rest %.1f dB'%(10*np.log10(((1.25*V[q])**2).mean()/(R0[q]**2).mean())))
        subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-i',d+'/raw.wav','-af','loudnorm=I=-14:TP=-1.2:LRA=9','-ar','48000',d+'/mix.wav'],check=True); return
    Y=B*m.get('gain',.62)+FX*m.get('fx',.42); e=int(.06*SR); Y[-e:]*=np.linspace(1,0,e)[:,None]; Y=np.tanh(Y*1.1); sf.write(d+'/raw.wav',Y,SR)
    subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-i',d+'/raw.wav','-af','loudnorm=I=-14:TP=-1.2:LRA=9','-ar','48000',d+'/mix.wav'],check=True); r=lambda x:20*np.log10(np.sqrt((x**2).mean())+1e-9); print('mix',round(dur,2),'s music/effects %.1f / %.1f dB'%(r(B*m.get('gain',.62)),r(FX*m.get('fx',.42))))
if __name__=='__main__': mix(sys.argv[1])
