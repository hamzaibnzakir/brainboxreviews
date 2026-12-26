"""CUBE: a loop of 96 frames. A puzzle cube turns itself, solved -> chequered -> solved, one turn on every beat."""
from lib3d import *
import lib3d; lib3d.NF=N=96; T=12; W=2*math.pi
studio((.010,.40,.36),(.03,.26,.26),(.20,.75,.68),(1.6,1.7,1.65),.85)
body=pbr('body',(.03,.015,.10),.1,.3,0,1); C=[(.13,.06,.85),(1,.50,.05),(.94,.91,.98),(.98,.20,.14),(.45,.27,1),(1,.78,.10)]; M=[pbr(f'c{i}',c,0,.2,.04,1) for i,c in enumerate(C)]; gold=pbr('gold',(1,.55,.07),.9,.18,.14,1); wh=pbr('wh',(.95,.93,.98),0,.25,.05,.8); vio=M[0]
STAR=[gold,vio,vio,wh,wh,vio]; AX=[V((0,-1,0)),V((0,1,0)),V((1,0,0)),V((-1,0,0)),V((0,0,1)),V((0,0,-1))]
MOV=[('x',0),('y',0),('z',0),None,('x',0),('y',0),('z',0),None]   # middle layers, half a turn each; twice makes it whole again
root=empty('root'); P=1.04
for x in (-1,0,1):
    for y in (-1,0,1):
        for z in (-1,0,1):
            if (x,y,z)==(0,0,0): continue
            g=empty(f'g{x}{y}{z}',root); g.rotation_mode='QUATERNION'; prim('box',f'b{x}{y}{z}',body,(0,0,0),(1.02,1.02,1.02),bev=.12,parent=g)
            for i,a in enumerate(AX):
                if a.dot(V((x,y,z)))<.5: continue
                q=(-a).to_track_quat('Y','Z'); s=slab(f's{x}{y}{z}{i}',outline(.84,.84,.17,6),.07,M[i],M[i],.03,parent=g); s.rotation_mode='QUATERNION'; s.rotation_quaternion=q; s.location=a*.565
                t=slab(f't{x}{y}{z}{i}',star2(.27,.13),.07,STAR[i],STAR[i],.022,parent=g); t.rotation_mode='QUATERNION'; t.rotation_quaternion=q; t.location=a*.60
            p0=V((x,y,z))
            def state(f,p0=p0):
                q=Quaternion(); p=p0.copy(); f=f%N; k=int(f//T)
                for i in range(k+1):
                    m=MOV[i]
                    if not m: continue
                    ax='xyz'.index(m[0])
                    if round(p[ax])!=m[1]: continue
                    w=f-i*T; u=1 if i<k else ease(w/9.5)+.05*math.sin(max(0,w-9.5)*2.2)*math.exp(-max(0,w-9.5)); v=V((0,0,0)); v[ax]=1; r=Quaternion(v,math.pi*u); p=r@p; q=r@q
                    if i<k: p=V([round(c) for c in p])
                return p*P,q
            last=[None]; ip('LINEAR')
            for f in range(-1,N+2):
                p,q=state(f)
                if last[0] is not None and last[0].dot(q)<0: q=-q
                last[0]=q; g.location=p; g.rotation_quaternion=q; g.keyframe_insert('location',frame=f); g.keyframe_insert('rotation_quaternion',frame=f)
            ip('BEZIER')
tilt=empty('tilt'); root.parent=tilt
bake(root,lambda f:{'rot':(0,0,W*f/N+.6)}); bake(tilt,lambda f:{'loc':(0,0,.12*math.sin(2*W*f/N)),'rot':(math.radians(24),0,0),'s':1+.07*math.exp(-(f%T)/3)*(1 if f%48<36 else 2.2)})
sm=slab('sm',star2(.17,.085),.06,gold,gold,.018); me=sm.data; bpy.data.objects.remove(sm); sm=slab('sm2',star2(.17,.085),.06,wh,wh,.018); me2=sm.data; bpy.data.objects.remove(sm)
for h in (-12,36,84,132):
    for k in range(44):
        d=V((R.gauss(0,1),R.gauss(0,1)*.6-.3,R.gauss(0,1))).normalized(); v=R.uniform(.16,.42); w=R.uniform(-.35,.35); a=R.uniform(0,6); o=add(bpy.data.objects.new(f'p{h}_{k}',me if k%2 else me2))
        bake(o,lambda f:(lambda u:{'loc':d*(1.4+v*(1-.94**max(0,u))/.06)-V((0,0,.0028*u*u)),'rot':(w*u,w*u*.7,a),'s':max(.001,1.5-u/26),'hide':u<0 or u>38})(f-h))
for i in range(10): x,y,z=R.uniform(-7,7),R.uniform(5,11),R.uniform(-9,9); o=prim('box',f'fb{i}',M[(0,2,4,1)[i%4]],(x,y,z),(R.uniform(.5,1.1),)*3,bev=.12); p=R.uniform(0,6.28); bake(o,lambda f:{'loc':(x,y,z+.4*math.sin(W*f/N+p)),'rot':(W*f/N+p,p,W*f/N)})
cam,tg=camera(44,3); bake(cam,lambda f:{'loc':(.6*math.sin(W*f/N),-12.4,.5)}); bake(tg,lambda f:{'loc':(0,0,.9)})
area('k',(-5,-8,8),(0,0,0),4,700,(1,.97,.93)); area('r',(7,3,5),(0,0,0),4,600,(.6,1,.95)); area('f',(6,-8,-3),(0,0,0),4,260,(1,.9,1))
finish(N)
