"""LOCKS: a loop of 192 frames. Eight padlocks a round, one springs open on every second beat; the words on them are features."""
from lib3d import *
import lib3d; lib3d.NF=N=192; T=24; W=2*math.pi; DY=3.1
WORDS=(sys.argv[-1].split('|') if '|' in sys.argv[-1] else ['PHOTOS','VIDEOS','WIDGETS','REPLIES','Q&A','BADGES','REMINDERS','CSV IMPORT'])
studio((.80,.42,.02),(.5,.25,.03),(1,.68,.2),(1.6,1.5,1.35),.78); backdrop((.98,.50,.035),-1.45,6,5)
vio=pbr('vio',(.13,.06,.85),0,.2,0,1); lil=pbr('lil',(.34,.2,1),0,.22,.03,1); wh=pbr('wh',(.9,.88,.96),0,.25,.03,.8); steel=pbr('st',(.75,.74,.82),1,.16); dk=pbr('dk',(.03,.015,.12),.2,.3,0,1); gold=pbr('gold',(1,.55,.07),.9,.18,.14,1); g2=pbr('g2',(.13,.75,.32),0,.25,.12,1)
F=bpy.data.fonts.load(H+'/bri800.ttf'); F.pack()
def text(t,m,size,d,parent,loc): c=bpy.data.curves.new(t,'FONT'); c.body=t; c.font=F; c.size=size; c.extrude=d; c.align_x='CENTER'; c.align_y='CENTER'; c.materials.append(m); o=add(bpy.data.objects.new(t,c),parent); o.location=loc; o.rotation_euler=(math.pi/2,0,0); return o
def shackle(p):
    c=bpy.data.curves.new('sh','CURVE'); c.dimensions='3D'; c.bevel_depth=.15; c.bevel_resolution=6; c.use_fill_caps=True; s=c.splines.new('POLY'); P=[(-.62,-.5)]+[(-.62*math.cos(a*math.pi/24),.55+.62*math.sin(a*math.pi/24)) for a in range(25)]+[(.62,-.5)]; s.points.add(len(P)-1)
    for i,(x,z) in enumerate(P): s.points[i].co=(x,0,z,1)
    c.materials.append(steel); return add(bpy.data.objects.new('sh',c),p)
# the locks stand in a line that walks towards the camera's left; the front one opens
mv=lambda f:(lambda k,u:k+ease((u-11)/12))(math.floor(f/T),f-T*math.floor(f/T)); DX=3.35
for i in range(-4,13):
    hit=i*T; g=empty(f'g{i}'); j=empty(f'j{i}',g); m=(vio,lil)[i%2]; prim('box',f'b{i}',m,(0,0,0),(2.35,.95,1.9),bev=.3,parent=j); prim('box',f'pl{i}',wh,(0,-.47,0),(2.0,.08,.74),bev=.035,parent=j); wd=WORDS[i%8]; text(wd,dk,min(.54,2.75/len(wd)),.006,j,(0,-.518,.0))
    for s in (-1,1): prim('cyl',f'n{i}{s}',steel,(s*.62,0,.95),(.4,.4,.14),bev=.03,parent=j)
    sh=empty(f'sh{i}',j); sh.location=(.62,0,.95); so=shackle(sh); so.location=(-.62,0,0)
    def o_(f,hit=hit): u=f-hit; return 0 if u<0 else 1-math.exp(-u/2.6)*math.cos(u*.62)
    bake(sh,lambda f:{'loc':(.62,0,.95+.42*o_(f)),'rot':(0,0,-.75*o_(f))})
    bake(j,lambda f:(lambda u:{'loc':(0,0,(.62*math.sin(math.pi*min(1,u/11)) if 0<=u<=11 else 0)-(.10*math.sin(math.pi*max(0,min(1,(u+7)/7))) if -7<=u<0 else 0)),'rot':(0,(.05*math.sin(u*2.4) if -7<=u<0 else 0),(.22*math.sin(math.pi*min(1,u/11)) if 0<=u<=11 else 0)),'s':(1+(.05*math.sin(math.pi*(u+7)/7) if -7<=u<0 else 0),1,1-(.10*math.sin(math.pi*(u+7)/7) if -7<=u<0 else 0))})(f-hit))
    bake(g,lambda f:(lambda x:{'loc':(x*DX,abs(x)**1.35*1.1,-.5),'rot':(0,0,x*.32),'s':1.0-.12*min(1,abs(x))})(i-mv(f)))
    tk=slab(f'tk{i}',[(-.30,.02),(-.19,.13),(-.07,.0),(.21,.29),(.32,.18),(-.07,-.22)],.09,wh,wh,.02); tb=prim('cyl',f'tb{i}',g2,(0,0,0),(.98,.98,.2),(math.pi/2,0,0),bev=.05); q=empty(f'q{i}',j); q.location=(1.02,-.62,.92); tk.parent=q; tk.location=(0,-.15,0); tb.parent=q; bake(q,lambda f:{'s':max(.001,back((f-hit-2)/9,3)) if f>hit+2 else .001})
sm=slab('sm',star2(.13,.065),.05,vio,vio,.014); me=sm.data; bpy.data.objects.remove(sm); sm=slab('sm2',star2(.13,.065),.05,wh,wh,.014); me2=sm.data; bpy.data.objects.remove(sm)
for h in range(-2,9):
    for k in range(20):
        a=R.uniform(-.3,3.44); v=R.uniform(.10,.27); y=R.uniform(-.13,.02); w=R.uniform(-.4,.4); h0=h*T; o=add(bpy.data.objects.new(f'p{h}_{k}',me if k%2 else me2))
        bake(o,lambda f:(lambda u:(lambda q:{'loc':(math.cos(a)*(.5+v*q),-.3+y*q,.75+math.sin(a)*(.4+v*q)-.006*u*u),'rot':(w*u,w*u*.7,a),'s':max(.001,1.5-u/17),'hide':u<0 or u>25})((1-.92**max(0,u))/.08))(f-h0))
cam,tg=camera(46,4)
bake(cam,lambda f:{'loc':(.5*math.sin(W*f/N),-11.2,1.7+.15*math.cos(W*f/N))}); bake(tg,lambda f:{'loc':(0,0,.42+.05*math.exp(-(f%T)/3)*math.cos((f%T)*1.7))})
area('k',(-5,-8,9),(0,0,0),4,620,(1,.97,.92)); area('r',(6,3,7),(0,0,0),4,420,(1,.8,.7)); area('f',(5,-9,2),(0,0,0),4,170,(1,.92,1))
finish(N)
