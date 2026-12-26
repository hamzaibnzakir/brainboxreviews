"""The finishing step: averages the moments of a frame (motion blur), then glow, lens bend, colour split, squeeze, soft grain."""
import numpy as np, cv2
W,Hh=1080,1920; yy,xx=np.mgrid[0:Hh,0:W].astype(np.float32); nx=(xx-W/2)/(W/2); ny=(yy-Hh/2)/(Hh/2); r2=nx*nx*.5+ny*ny*.5; R=np.random.default_rng(3); GR=[R.normal(0,1,(Hh//2,W//2)).astype(np.float32) for _ in range(6)]
def finish(ims,p,i):
    a=np.mean([(im.astype(np.float32)/255)**2 for im in ims],0) if len(ims)>1 else (ims[0].astype(np.float32)/255)**2
    a=np.sqrt(a)
    if p['bend'] or p['zoom']:
        k=1-p['bend']*(1-r2*1.15); k=k/(1+p['zoom']); a=cv2.remap(a,(nx*k+1)*W/2,(ny*k+1)*Hh/2,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
    if p['bloom']>0:
        s=cv2.resize(a,(W//4,Hh//4),interpolation=cv2.INTER_AREA); s=np.clip(s-.28,0,1)*1.35; g=cv2.GaussianBlur(s,(0,0),9)*.55+cv2.GaussianBlur(s,(0,0),30)*.6; a=1-(1-np.clip(a,0,1))*(1-np.clip(cv2.resize(g,(W,Hh))*p['bloom'],0,1))
    c=.0012+p['ca']
    B,G,Rr=cv2.split(a.astype(np.float32)); m=lambda ch,k:cv2.remap(ch,(nx*(1+k*r2)+1)*W/2,(ny*(1+k*r2)+1)*Hh/2,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT); a=cv2.merge([m(B,c),G,m(Rr,-c)])
    if p['squeeze']>0:   # the picture closes to a bright slit with a curved edge
        q=max(.004,1-p['squeeze']); e=q*(1-.10*(nx**2)*(p['squeeze']>0)); m0=np.clip((e-np.abs(ny))*Hh/2/5,0,1)[...,None]; a=a*m0
    g=cv2.resize(GR[i%6],(W,Hh))[...,None]*.010
    return (np.clip(a+g,0,1)*255+.5).astype(np.uint8)
