"""MARBLE: a loop of 96 frames. Marbles roll down a never-ending spiral; every gate turns one from violet to gold and a star pops."""
from lib3d import *
import lib3d; lib3d.NF=N=96; RR=2.15; P=2.5; W=2*math.pi   # one full turn in 96 frames, P lower
studio((.010,.005,.045),(.05,.025,.17),(.13,.07,.42),(2.2,1.9,2.3),.8)
vio=pbr('vio',(.12,.055,.85),.0,.12,0,1); gold=pbr('gold',(1,.55,.07),.92,.16,.10,1); wh=pbr('wh',(.80,.78,.92),0,.25,0,1); deep=pbr('deep',(.05,.02,.3),.2,.22,0,1); lamp=glow('lamp',(1,.62,.16),5); lampv=glow('lampv',(.42,.25,1),4)
TOP,BOT=2.6,-4.2   # turns
def pos(t,r=RR,dz=0): a=t*W; return V((r*math.cos(a),r*math.sin(a),-P*t+dz))
def spiral(name,prof,m,n=64,sm=True):
    """prof: open or closed list of (radius offset, height)"""
    k=len(prof); T0=[-TOP+i/n for i in range(int((TOP-BOT)*n)+1)]; vs=[tuple(pos(t,RR+x,z)) for t in T0 for x,z in prof]; fs=[(i*k+j,i*k+(j+1)%k,(i+1)*k+(j+1)%k,(i+1)*k+j) for i in range(len(T0)-1) for j in range(k)]
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); me.materials.append(m); [setattr(p,'use_smooth',sm) for p in me.polygons]; import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); return add(bpy.data.objects.new(name,me))
def circ(cx,cz,r,n=14): return [(cx+r*math.cos(2*math.pi*i/n),cz+r*math.sin(2*math.pi*i/n)) for i in range(n)]
A=[math.radians(200+140*i/16) for i in range(17)]; r0,r1=.40,.50
spiral('track',[(r0*math.cos(a),r0*math.sin(a)) for a in A]+[(r1*math.cos(a),r1*math.sin(a)) for a in A[::-1]],wh)
for s in (-1,1): spiral(f'rail{s}',circ(s*.46,-.15,.05),gold)
spiral('light',circ(0,-.56,.045,10),lampv)
# the middle: a tall pole with a gold thread
prim('cyl','pole',deep,(0,0,-P*.8),(1.5,1.5,40),bev=.01); 
RR0=RR; RR=.78; spiral('thread',circ(0,1.0,.05,10),gold); RR=RR0
for k in range(-6,10): t=-TOP+.25*k*2+.1; 
for k in range(int(-TOP*4),int(-BOT*4)): # arms carry the track
    t=k/4+.125; a=t*W; p=pos(t,1.2,-.6); prim('cyl',f'arm{k}',vio,p,(.13,.13,1.5),(math.pi/2,0,a+math.pi/2),bev=.02)
# marbles: eight on a turn
M=8; SP=1/M
for i in range(-22,30):
    b=prim('ball',f'm{i}',vio,scale=(.66,.66,.66)); g=prim('ball',f'g{i}',gold,scale=(.66,.66,.66)); q=empty(f'q{i}'); st=slab(f'ms{i}',star2(.2,.1),.03,glow(f'w{i}',(1,.95,.8),1.4) if i==-22 else bpy.data.materials['w-22'],bpy.data.materials['w-22'],0,parent=q)
    t0=i*SP
    def mv(f,t0=t0): t=t0+f/N; return {'loc':pos(t,RR,-.06)}
    # the gate sits at whole half turns that travel with nobody: they stay where they are
    def gate(f,t0=t0): return (t0+f/N)-GT
    GT=.0
    bake(b,lambda f:{**mv(f),'rot':(0,0,0),'hide':(t0+f/N)>=GT}); bake(g,lambda f:{**mv(f),'hide':(t0+f/N)<GT}); bpy.data.objects.remove(st); bpy.data.objects.remove(q)
# a gate that turns with the camera is not needed: the camera stands still and the spiral feeds it
def gt(t,m,k):
    a=t*W; g=empty(f'gate{k}'); g.location=pos(t); g.rotation_euler=(0,0,a); o=torus(f'gr{k}',.74,.10,m,(0,0,.08),(math.pi/2,0,0),g); o2=torus(f'gl{k}',.60,.03,lamp,(0,0,.08),(math.pi/2,0,0),g); return g,o,o2
g,go,gl=gt(0,vio,0); lg=logo3(vio,pbr('fw',(1,1,1),0,.3,.8),g); lg.location=(0,-.05,1.16); lg.scale=(.36,)*3; lg.rotation_euler=(0,0,math.radians(0))
bake(g,lambda f:{'s':1+.13*math.exp(-(f%12)/2.6)})
pl=bpy.data.lights.new('pl','POINT'); pl.color=(1,.6,.2); pl.shadow_soft_size=.3; po=add(bpy.data.objects.new('pl',pl)); po.location=pos(0)+V((0,-.9,.6)); ip('LINEAR')
for f in range(-1,N+1): pl.energy=30+190*math.exp(-(f%12)/3); pl.keyframe_insert('energy',frame=f)
ip('BEZIER')
# little stars fly off the gate each time
sm=slab('sm',star2(.11,.055),.045,gold,gold,.012); me=sm.data; bpy.data.objects.remove(sm); C=pos(0)
for h in range(-2,8):
    for j in range(7):
        a=R.uniform(0,6.28); v=R.uniform(.05,.12); y=R.uniform(-.09,.0); w=R.uniform(-.35,.35); h0=h*12; o=add(bpy.data.objects.new(f'p{h}_{j}',me))
        def pf(f,a=a,v=v,y=y,w=w,h0=h0): u=f-h0; q=(1-.92**max(0,u))/.08; return {'loc':(C.x+math.cos(a)*(.7+v*q),C.y+y*q-.1,C.z+.1+math.sin(a)*(.7+v*q)-.0035*u*u),'rot':(w*u,w*u*.6,a),'s':max(.001,1.2-u/20),'hide':u<0 or u>20}
        bake(o,pf)
# dust that drifts
for i in range(46):
    x,y,z=R.uniform(-7,7),R.uniform(3,10),R.uniform(-8,6); o=add(bpy.data.objects.new(f'd{i}',me)); ph=R.uniform(0,6.28); s=R.uniform(.4,1.3); bake(o,lambda f:{'loc':(x+.25*math.sin(W*f/N+ph),y,z+.25*math.cos(W*f/N+ph)),'rot':(W*f/N*R.choice((1,)),0,ph),'s':s})
g.location=pos(0)
cam,tg=camera(38,2.2); aim=math.radians(-52)
bake(cam,lambda f:{'loc':(5.6+.3*math.sin(W*f/N),-9.6,2.9+.25*math.cos(W*f/N))}); bake(tg,lambda f:{'loc':(.55,-.4,-.55)})
area('k',(-6,-8,8),(0,0,0),4,700,(1,.93,.9)); area('r',(6,5,4),(0,0,0),4,900,(.5,.32,1)); area('l',(-7,1,-4),(0,0,-2),4,600,(.9,.4,1)); area('f',(7,-7,0),(0,0,-1),3,240,(1,.85,.8))
finish(N)
