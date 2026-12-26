"""PRESS: a loop of 96 frames. On every second beat the press makes a star."""
from lib3d import *
import lib3d; lib3d.NF=N=96; T=24; D=1.75
studio((.70,.67,.88),(.42,.38,.6),(.8,.78,.95),(1.5,1.45,1.4),.75); floor((.62,.58,.86),.4,.2,-1.35)
vio=pbr('vio',(.13,.06,.85),.0,.2,0,1); gold=pbr('gold',(1,.55,.07),.9,.2,.08,1); wh=pbr('wh',(.86,.85,.92),0,.3,0,.7); dk=pbr('dk',(.03,.015,.12),.2,.3,0,1); belt=pbr('belt',(.045,.025,.16),0,.55); lil=pbr('lil',(.5,.4,.95),0,.3,0,.6)
def step(f): k=math.floor(f/T); u=f-k*T; return k+ease((u-8)/11)
def ram(f): u=f%T; return 1-(out((u-4)/7) if u<14 else 1-((max(0,u-20.2))/3.8)**2.4)   # 1 = down
# belt with moving slats
prim('box','bed',dk,(0,0,-.36),(30,1.9,.42),bev=.12); [prim('box',f'rail{s}',vio,(0,s*1.02,-.2),(30,.2,.34),bev=.08) for s in (-1,1)]
sl=empty('slats'); [prim('box',f'sl{i}',belt,(i*D/4,0,-.115),(D/4-.05,1.8,.1),bev=.03,parent=sl) for i in range(-32,33)]
bake(sl,lambda f:{'loc':(step(f)*D%(D) if False else (step(f)*D-8*D*0)%D-(D if False else 0),0,0)} if False else {'loc':(step(f)*D-2*D,0,0)})
# legs
[prim('cyl',f'leg{i}',vio,(x,y,-.95),(.34,.34,.9),bev=.04) for i,(x,y) in enumerate(((-3,-.7),(-3,.7),(3,-.7),(3,.7),(0,-.7),(0,.7)))]
# the press
[prim('cyl',f'post{s}',wh,(s*1.12,.75,1.7),(.24,.24,4.4),bev=.03) for s in (-1,1)]; prim('box','head',vio,(0,.35,3.75),(3.1,1.9,1.15),bev=.3)
lg=logo3(lil,pbr('fw',(1,1,1),0,.3,.5)); lg.location=(0,-.68,3.78); lg.scale=(.44,.44,.44)
R0=empty('ram'); prim('cyl','rod',gold,(0,0,1.95),(.5,.5,2.9),parent=R0); prim('cyl','col',wh,(0,0,.62),(.95,.95,.3),bev=.06,parent=R0); prim('cyl','die',vio,(0,0,.28),(1.45,1.45,.5),bev=.09,parent=R0); prim('cyl','ring',gold,(0,0,.1),(1.5,1.5,.1),bev=.03,parent=R0)
bake(R0,lambda f:{'loc':(0,0,.2+1.75*(1-ram(f)))})
# tokens: plain before the press, a violet coin with a gold star after it
for i in range(-10,8):
    b=prim('cyl',f'b{i}',wh,(0,0,0),(1.25,1.25,.2),bev=.05); c=empty(f'c{i}'); hit=-i*T
    prim('cyl',f'cc{i}',vio,(0,0,0),(1.3,1.3,.17),bev=.05,parent=c); torus(f'cr{i}',.56,.035,gold,(0,0,.085),parent=c); st=slab(f's{i}',star2(.43,.21),.15,gold,gold,.045,parent=c)
    x=lambda f,i=i:(i+step(f))*D
    bake(b,lambda f:{'loc':(x(f),0,.04),'hide':f>=hit}); bake(c,lambda f:{'loc':(x(f),0,.03),'s':(1+.12*math.exp(-(f-hit)/3)*math.cos((f-hit)*.9),)*2+(1-.3*math.exp(-(f-hit)/3)*math.cos((f-hit)*.9),) if f>=hit else 1,'hide':f<hit})
    def sf(f):
        u=(f-hit-6)/16; a=back(u) if u>0 else 0; w=(f-hit)*2*math.pi/72 if f>hit else 0
        return {'loc':(0,.075*math.cos(w)*0-.0,.1+a*.62),'rot':(math.radians(-90+90*min(1,a)),0,w*ease(u)),'s':.8+.35*a}
    st.rotation_mode='XYZ'; bake(st,sf)
# sparks: small stars jump out at every hit
sp=slab('spm',star2(.1,.05),.04,gold,gold,.01); me=sp.data; bpy.data.objects.remove(sp)
for h in range(-1,4):
    for j in range(16):
        a=R.uniform(0,6.28); v=R.uniform(.09,.2); vz=R.uniform(.08,.19); w=R.uniform(-.4,.4); o=add(bpy.data.objects.new(f'p{h}_{j}',me)); h0=h*T
        def pf(f,a=a,v=v,vz=vz,w=w,h0=h0):
            u=f-h0; q=(1-.93**max(0,u))/.07
            return {'loc':(math.cos(a)*(.7+v*q),math.sin(a)*(.7+v*q),.15+vz*u-.0075*u*u),'rot':(w*u,w*u*.7,a),'s':max(.001,1.25-u/22),'hide':u<0 or u>22}
        bake(o,pf)
cam,tg=camera(35,3.2)
bake(cam,lambda f:{'loc':(3.3+.35*math.sin(2*math.pi*f/N),-9.4+.3*math.cos(2*math.pi*f/N),3.5+.05*math.exp(-(f%T)/2)*math.cos((f%T)*2.2))}); bake(tg,lambda f:{'loc':(.35,0,2.25-.07*math.exp(-(f%T)/2.5)*math.cos((f%T)*1.8))})
area('k',(-5,-7,8),(0,0,0),4,520,(1,.95,.9)); area('r',(6,3,6),(0,0,0),3,420,(.7,.6,1)); area('f',(5,-8,2),(0,0,1),4,120,(1,.9,1))
finish(N)
