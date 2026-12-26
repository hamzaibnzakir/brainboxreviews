"""TUNNEL: a loop of 96 frames. Flying through a tunnel of real-looking review cards and gold star frames, one frame on every beat."""
from lib3d import *
import lib3d; lib3d.NF=N=96; W=2*math.pi; SEG=3.0; K=4   # 8 beats, each beat flies SEG; the pattern repeats after K beats... twice in the loop
studio((.012,.006,.05),(.10,.05,.32),(.25,.14,.7),(1.6,1.4,2),.8)
gold=pbr('gold',(1,.55,.07),.9,.2,.16,1); lampg=glow('lg',(1,.6,.14),3.2); lampv=glow('lv',(.36,.2,1),3.2); vio=pbr('vio',(.12,.055,.85),0,.2,0,1); edge=pbr('ed',(.7,.66,.9),0,.3)
CARD=[img_mat(f't{i}',f,.36,1) for i,f in enumerate(['card0','card1','card2','card3','card4','card5','photo0','photo1','photo2'])]
from PIL import Image as PI
SZ=[PI.open(f'{H}/tex/{f}.png').size for f in ['card0','card1','card2','card3','card4','card5','photo0','photo1','photo2']]; ms=[]
for i,(w,h) in enumerate(SZ): k=1.5/max(w,h) if i<6 else 1.15/max(w,h); o=slab(f'c{i}',outline(w*k,h*k,.07,5),.05,CARD[i],edge); ms.append(o.data); bpy.data.objects.remove(o)
def starring(name,ro,m,r):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=4; s=c.splines.new('POLY'); P=star2(ro,ro*.56); s.points.add(9); s.use_cyclic_u=True
    for i,(x,z) in enumerate(P): s.points[i].co=(x,0,z,1)
    c.materials.append(m); return c
sg=starring('sg',3.0,gold,.11); sl=starring('sl',2.82,lampg,.035); sv=starring('sv',3.0,vio,.13); svl=starring('svl',2.8,lampv,.035)
world=empty('world')
Rk=random.Random(8); pat=[]
for k in range(K):
    for j in range(9): pat.append((k,j,Rk.randrange(9),Rk.uniform(-.25,.25),Rk.uniform(2.35,3.0),Rk.uniform(-.7,.7),Rk.uniform(-.25,.25)))
for rep in range(-1,12):
    for k in range(K):
        y=(rep*K+k)*SEG
        if y>120: continue
        for a,b in (((sg,sl),) if k%2==0 else ((sv,svl),)): 
            for d in (a,b): o=add(bpy.data.objects.new(f'r{y}{d.name}',d),world); o.location=(0,y+SEG/2,0); o.rotation_euler=(0,k*W/20,0)
    for k,j,m,da,rr,dy,tw in pat:
        y=(rep*K+k)*SEG+dy
        if y>105: continue
        a=(j+.5*(k%2))/9*W+da*.6; o=add(bpy.data.objects.new(f'k{rep}{k}{j}',ms[m]),world); o.location=(rr*math.cos(a),y,rr*math.sin(a))
        # they lean towards the one who flies through
        d=V((-math.cos(a),0,-math.sin(a)))*.8+V((0,-1,0)); q=(-d).to_track_quat('Y','Z'); o.rotation_mode='QUATERNION'; o.rotation_quaternion=q
# one spin of the whole tunnel is a fifth of a turn times two: the star frames close, the cards must not turn
f2y=lambda f:(f/12+ .0)*SEG
def push(f): b=math.floor(f/12); u=f/12-b; return (b+mix(u,out(u*1.0),.42))*SEG
hero=slab('hero',star2(.62,.3),.24,gold,gold,.08); 
cam,tg=camera(24,2.4)
bake(cam,lambda f:{'loc':(.35*math.sin(W*f/N),push(f)-3.6,.35*math.cos(W*f/N))}); bake(tg,lambda f:{'loc':(0,push(f)+1.2,0)}); bake(hero,lambda f:{'loc':(.22*math.sin(W*f/N+.6),push(f)+1.2,.22*math.cos(W*f/N*2)),'rot':(.2*math.sin(W*f/N),.0,W*f/48),'s':1+.16*math.exp(-(f%12)/3)})
for n,off,e,c in (('a',-3,150,(1,.9,.85)),('b',4,260,(.6,.45,1)),('c',12,500,(.6,.35,1))):
    l=bpy.data.lights.new(n,'POINT'); l.energy=e; l.color=c; l.shadow_soft_size=.6; o=add(bpy.data.objects.new(n,l)); bake(o,lambda f:{'loc':(.6,push(f)+off,1.0)})
finish(N)
