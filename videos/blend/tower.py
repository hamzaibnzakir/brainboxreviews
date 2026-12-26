"""TOWER: a loop of 96 frames. On every beat a new block lands on an endless tower."""
from lib3d import *
import lib3d; lib3d.NF=N=96; T=12; HH=.72; W=2*math.pi
studio((.90,.155,.36),(.5,.10,.26),(1,.42,.62),(1.7,1.45,1.6),.8)
C=[(.13,.06,.85),(.93,.90,.97),(1,.50,.05),(.42,.24,1)]; M=[pbr(f'm{i}',c,0,.22,.03,1) for i,c in enumerate(C)]; gold=pbr('gold',(1,.55,.07),.9,.18,.12,1); wh=pbr('wh',(.94,.92,.98),0,.28,.05,.8); vio=M[0]; lit=glow('lit',(1,.9,.95),1.6)
land=lambda i:i*T
for i in range(-9,11):
    g=empty(f'g{i}'); m=M[i%4]; w=(2.9,2.6,2.9,2.6)[i%4]; prim('box',f'b{i}',m,(0,0,HH/2),(w,w,HH-.03),bev=.17,parent=g); sm=(gold,vio,wh,gold)[i%4]
    for a in range(4):
        for k in ((-1,0,1) if i%2 else (0,)):
            s=slab(f's{i}{a}{k}',star2(.24 if i%2 else .30,.115 if i%2 else .145),.09,sm,sm,.025,parent=g); q=a*W/4; d=V((math.sin(q),-math.cos(q),0)); s.location=d*(w/2+.045)+V((math.cos(q),math.sin(q),0))*k*.72+V((0,0,HH/2)); s.rotation_euler=(0,0,q)
    def gf(f,i=i):
        u=f-land(i); top=(i-f/T)*HH; tw=i*W/32
        if u<0: v=max(0,-u)/9; z=5.2*v**1.7*1.6; r=v*1.1
        else: z=0; r=0
        # every landing squeezes the blocks under it, the new one the most
        e=f-math.floor(f/T)*T; dep=math.floor(f/T)-i; k=(.30*math.exp(-dep*.75)*math.exp(-e/2.6)*math.cos(e*.75)) if u>=0 else 0
        below=sum(.30*math.exp(-(dep+j)*.75)*math.exp(-e/2.6)*math.cos(e*.75)*HH for j in range(1,7)) if u>=0 else 0
        return {'loc':(0,0,top+z-below),'rot':(r*.5,r*.35,tw+r),'s':(1+k*.32,1+k*.32,1-k),'hide':u<-14,'deep':1}
    bake(g,gf)
sm=slab('sm',star2(.13,.065),.05,gold,gold,.014); me=sm.data; bpy.data.objects.remove(sm); sm=slab('sm2',star2(.13,.065),.05,wh,wh,.014); me2=sm.data; bpy.data.objects.remove(sm)
for h in range(-2,9):
    for k in range(12):
        a=W*k/12+R.uniform(-.2,.2); v=R.uniform(.10,.2); vz=R.uniform(.02,.10); w=R.uniform(-.4,.4); h0=h*T; o=add(bpy.data.objects.new(f'p{h}_{k}',me if k%2 else me2))
        bake(o,lambda f:(lambda u:(lambda q:{'loc':(math.cos(a)*(1.5+v*q),math.sin(a)*(1.5+v*q),.05+vz*u-.008*u*u-(u/T)*HH),'rot':(w*u,w*u*.7,a),'s':max(.001,1.4-u/15),'hide':u<0 or u>20})((1-.9**max(0,u))/.1))(f-h0))
# rings of light run out from the landing
for h in range(-2,9): r=torus(f'r{h}',1.0,.022,lit); bake(r,lambda f:{'loc':(0,0,-((f-h*T)/T)*HH+.02),'s':(1.7+out((f-h*T)/12)*1.7,)*2+(1,),'hide':f<h*T or f>h*T+10})
for i in range(18):
    x,y,z=R.uniform(-8,8),R.uniform(4,11),R.uniform(-10,9); r0=R.uniform(.25,.7); o=slab(f'fs{i}',star2(r0,r0*.5),.2,(wh,M[3],gold)[i%3],(wh,M[3],gold)[i%3],.05); p=R.uniform(0,6.28); bake(o,lambda f:{'loc':(x,y,z+.35*math.sin(W*f/N+p)),'rot':(.4*math.sin(W*f/N+p),0,W*f/N+p)})
cam,tg=camera(40,2.6)
bake(cam,lambda f:{'loc':(5.4+.4*math.sin(W*f/N),-10.4,4.4+.3*math.cos(W*f/N))}); bake(tg,lambda f:{'loc':(0,0,.55-.06*math.exp(-(f%T)/2.5)*math.cos((f%T)*1.8))})
area('k',(-5,-7,9),(0,0,0),4,700,(1,.95,.92)); area('r',(7,4,5),(0,0,0),4,600,(1,.6,.95)); area('f',(6,-8,-1),(0,0,-1),4,220,(.9,.85,1))
finish(N)
