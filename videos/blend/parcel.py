"""PARCEL: a loop of 96 frames. Orders go into the machine, reviews come out, one on every second beat."""
from lib3d import *
import lib3d; lib3d.NF=N=96; T=24; D=2.3; W=2*math.pi
studio((.30,.17,.80),(.16,.09,.5),(.42,.3,.95),(1.5,1.35,1.6),.75); backdrop((.20,.11,.78),-1.35)
vio=pbr('vio',(.13,.06,.85),0,.2,0,1); lil=pbr('lil',(.62,.52,1),0,.25,0,.8); wh=pbr('wh',(.88,.86,.95),0,.28,0,.8); dk=pbr('dk',(.03,.015,.12),.2,.3,0,1); belt=pbr('belt',(.05,.03,.18),0,.5); gold=pbr('gold',(1,.55,.07),.9,.18,.12,1); brown=pbr('brown',(.62,.36,.17),0,.6); tape=pbr('tape',(.86,.70,.46),0,.35); gl=pbr('gl',(1,.5,.05),.5,.25,.35,1); red=glow('lamp',(1,.6,.14),4)
mv=lambda f:f/T
prim('box','bed',dk,(0,0,-.36),(34,1.9,.42),bev=.12); [prim('box',f'rail{s}',lil,(0,s*1.02,-.2),(34,.2,.34),bev=.08) for s in (-1,1)]
sl=empty('sl'); [prim('box',f'sl{i}',belt,(i*D/5,0,-.115),(D/5-.05,1.8,.1),bev=.03,parent=sl) for i in range(-50,40)]; bake(sl,lambda f:{'loc':(mv(f)*D,0,0)})
[prim('cyl',f'leg{x}{y}',lil,(x,y,-.95),(.34,.34,.9),bev=.04) for x in (-4,0,4) for y in (-.7,.7)]
# the machine breathes: it swallows on the beat, then pushes out
M=empty('M'); sqf=lambda f:math.exp(-(f%T)/4)*math.cos((f%T)*.55)*.09-.05*ease(((f%T)-17)/6)
bake(M,lambda f:{'s':(1+sqf(f),1+sqf(f),1-sqf(f)),'loc':(0,0,-.1)})
prim('box','body',wh,(0,.15,1.55),(2.9,2.5,3.1),bev=.42,parent=M); prim('box','band',vio,(0,.15,2.95),(3.0,2.6,.62),bev=.24,parent=M)
for s in (-1,1): prim('box',f'mouth{s}',dk,(s*1.42,.05,.86),(.12,1.75,1.72),bev=.05,parent=M); prim('box',f'lip{s}',vio,(s*1.43,.05,1.82),(.34,2.0,.2),bev=.08,parent=M)
lg=logo3(vio,pbr('fw',(1,1,1),0,.3,.8),M); lg.location=(0,-1.16,1.7); lg.scale=(.85,)*3
hat=torus('hat',.55,.13,gold,(0,.1,3.33),parent=M); fun=prim('cyl','lampb',dk,(0,.1,3.36),(.9,.9,.2),bev=.04,parent=M); lamp=prim('ball','lamp',red,(0,.1,3.5),(.72,.72,.66),parent=M)
for i in range(5):
    s=slab(f'ls{i}',star2(.15,.075),.05,red,red,.01,parent=M); s.location=((i-2)*.36,-1.17,.62); bake(s,lambda f,i=i:{'s':1+.7*max(0,1-abs((f%T)-2-i*2.2)/3)})
# boxes in, reviews out
from PIL import Image as PI
fs=['photo0','card3','photo1','card2']; cm=[img_mat(f'c{i}',f,.42,1) for i,f in enumerate(fs)]
for i in range(-10,8):
    b=empty(f'b{i}'); prim('box',f'bx{i}',brown,(0,0,.52),(1.2,1.1,1.02),bev=.035,parent=b); prim('box',f'bt{i}',tape,(0,0,.53),(.24,1.115,1.035),bev=.02,parent=b); st=slab(f'bs{i}',star2(.2,.1),.02,vio,vio,.004,parent=b); st.location=(.36,-.565,.34)
    x=lambda f,i=i:(i+.25+mv(f))*D
    bake(b,lambda f:{'loc':(x(f),0,-.06),'rot':(0,0,.10*math.sin(i*2.1+(0 if i%4 else 0))),'s':1-.55*ease((x(f)+1.5)/1.1),'hide':x(f)>-.4,'deep':1})
    k=i%4; w,h=PI.open(f'{H}/tex/{fs[k]}.png').size; hh=1.75; ww=min(hh*w/h,2.0); hh=ww*h/w; o=slab(f'r{i}',[(a,z+hh/2) for a,z in outline(ww,hh,.1,6)],.09,cm[k],wh); g=empty(f'rg{i}'); o.parent=g; o.location=(0,-.05,0); prim('box',f'rb{i}',vio,(0,0,.02),(ww*.8,.42,.13),bev=.05,parent=g)
    def rf(f,i=i):
        q=(x(f)-1.0)/1.0; a=back(q,2.6); t=(x(f)-2.4)/.9; hop=max(0,1-abs(t))*0
        return {'loc':(x(f),0,-.04+hop),'rot':(0,0,math.radians(20)-.5*(1-ease(q))),'s':max(.001,.45+.55*a) if q>0 else .4,'hide':x(f)<.6,'deep':1}
    bake(g,rf)
    for j in range(5):
        s=slab(f'gs{i}_{j}',star2(.17,.083),.07,gl,gl,.02,parent=g); s.location=((j-2)*.36,0,0)
        def sf(f,j=j): q=(x(f)-2.0-j*.16)/.55; a=back(q,3); return {'loc':((j-2)*.36,-.03,hh*.6+(hh*.4+.28)*a),'rot':(0,0,W*(1-ease(q))),'s':max(.001,min(1.2,a)),'hide':q<=0}
        bake(s,sf)
cam,tg=camera(40,3.4)
bake(cam,lambda f:{'loc':(3.4+.35*math.sin(W*f/N),-11.4,3.6+.2*math.cos(W*f/N))}); bake(tg,lambda f:{'loc':(.62,0,1.5)})
area('k',(-5,-8,9),(0,0,0),4,800,(1,.95,.9)); area('r',(7,4,7),(0,0,0),4,700,(.8,.6,1)); area('f',(7,-8,2),(1,0,1),4,260,(1,.88,.85))
finish(N)
