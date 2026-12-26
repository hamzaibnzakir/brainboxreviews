"""STEPS: a loop of 96 frames. A gold ball hops up a never-ending stair of stars, one hop on every beat."""
from lib3d import *
import lib3d; lib3d.NF=N=96; T=12; W=2*math.pi; ST=V((1.45,.55,.62)); SUP=5; SQ=[(.98,.36,.30),(1,.62,.12),(.13,.06,.85),(.62,.45,1)]
studio((.84,.15,.085),(.5,.12,.1),(.95,.4,.28),(1.7,1.5,1.35),.8)
gold=pbr('gold',(1,.55,.07),.9,.16,.12,1); mats=[pbr(f's{i}',c,0,.24,.03,1) for i,c in enumerate(((.13,.06,.85),(.86,.83,.93),(.98,.42,.08),(.30,.17,1)))]; lit=glow('lit',(1,.72,.25),2.2); wh=pbr('wh',(.9,.88,.96),0,.3)
F=lambda f:(f/T)*1.0
# the world slides towards the camera one step a beat, so the ball stays in the picture
for i in range(-7,17):
    hit=i*T; g=empty(f'g{i}')
    def gf(f,i=i,hit=hit):
        u=f-hit; d=-.17*math.exp(-u/3.2)*math.cos(u*.55) if u>=0 else 0; far=ease((i-f/T-4.2)/3.0); gone=ease((f/T-i-2.6)/2.2)
        return {'loc':ST*(i-f/T)+V((0,0,d-far*5-gone*4.5)),'rot':(0,0,far*1.2-gone*.9)}
    m=mats[i%4]; s=slab(f'st{i}',star2(1.0,.56),.42,m,m,.11,parent=g); s.rotation_euler=(-math.pi/2,0,0); s.location=(0,0,0); bake(g,gf)
    r=torus(f'r{i}',.62,.03,lit,(0,0,.02),parent=g); bake(r,lambda f:{'s':(max(.001,out((f-hit)/9)*1.9),)*2+(1,) if f>=hit else .001,'hide':f<hit or f>hit+9}); r.data.bevel_depth=.035
ball=prim('ball','ball',gold,scale=(.78,.78,.78)); face=empty('bf')
def bf(f):
    u=(f%T)/T; h=1.75*4*u*(1-u); q=min(u,1-u); sq=1-.30*max(0,1-q/.10)+.10*math.sin(math.pi*min(1,q/.25))*(q<.25)
    return {'loc':(0,0,h+.39*sq),'rot':(0,W*f/48,.3),'s':(1/math.sqrt(sq),1/math.sqrt(sq),sq)}
ball.rotation_mode='XYZ'
# the ball wears a star, so it can be seen turning: the scale stays upright because it sits on the parent
sq=empty('sq'); ball.parent=sq; bake(sq,lambda f:{k:v for k,v in bf(f).items() if k!='rot'}); bake(ball,lambda f:{'rot':(0,W*f/48,0)})
for a in range(4):
    e=slab(f'e{a}',star2(.21,.11),.03,wh,wh,.01,parent=ball); d=V((math.sin(a*W/4),0,math.cos(a*W/4))); 
    e.location=d*.375; e.rotation_mode='QUATERNION'; e.rotation_quaternion=(-d).to_track_quat('Y','Z')
for a in (-1,1): e=slab(f'f{a}',star2(.21,.11),.03,wh,wh,.01,parent=ball); d=V((0,a,0)); e.location=d*.375; e.rotation_mode='QUATERNION'; e.rotation_quaternion=(-d).to_track_quat('Y','Z')
sm=slab('sm',star2(.10,.05),.045,gold,gold,.012); me=sm.data; bpy.data.objects.remove(sm)
for h in range(-2,8):
    for j in range(8):
        a=R.uniform(0,6.28); v=R.uniform(.07,.14); vz=R.uniform(.07,.15); w=R.uniform(-.4,.4); h0=h*T; o=add(bpy.data.objects.new(f'p{h}_{j}',me))
        bake(o,lambda f:{'loc':V((math.cos(a)*(.35+v*(f-h0)),math.sin(a)*(.35+v*(f-h0)),.08+vz*(f-h0)-.0085*(f-h0)**2))-ST*((f-h0)/T),'rot':(w*(f-h0),w*(f-h0)*.7,a),'s':max(.001,1.3-(f-h0)/15),'hide':f<h0 or f>h0+18})
# soft balls far away
for i in range(16): x,y,z=R.uniform(-9,11),R.uniform(9,16),R.uniform(-8,9); o=prim('ball',f'fb{i}',mats[(i*3)%4],(x,y,z),(R.uniform(.5,1.8),)*3); p=R.uniform(0,6.28); b0=V((x,y,z)); s0=o.scale.copy(); bake(o,lambda f:{'loc':b0+V((0,0,.5*math.sin(W*f/N+p)))})
cam,tg=camera(40,2.6)
bake(cam,lambda f:{'loc':(-3.9+.3*math.sin(W*f/N),-9.6,4.6+.25*math.cos(W*f/N))}); bake(tg,lambda f:{'loc':(.45,0,.75)})
area('k',(-5,-6,9),(0,0,0),3.5,650,(1,.95,.9)); area('r',(7,5,5),(0,0,0),4,600,(1,.7,.9)); area('f',(5,-8,0),(0,0,0),4,170,(.8,.7,1))
finish(N)
