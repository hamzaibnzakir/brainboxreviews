"""PHONE2: four see-through shots of 72 frames for the motion edits. 0 fan of phones, 72 layers, 144 hand of cards, 216 letter."""
from lib3d import *
import lib3d; lib3d.NF=N=288; W2=2*math.pi; r2=math.radians
from PIL import Image as PI
studio((0,0,0),(.05,.025,.17),(.18,.09,.55),(2.3,2.1,2.4),.85)
vio=pbr('vio',(.13,.06,.85),0,.2,.03,1); gold=pbr('gold',(1,.55,.07),.9,.18,.14,1); wh=pbr('wh',(.93,.91,.97),0,.28,.04,.8); stl=pbr('stl',(.30,.27,.40),1,.2); blk=glow('blk',(0,0,0),0); LEN=pbr('lens',(.01,.01,.02),.5,.1,0,1); lil=pbr('lil',(.55,.45,1),0,.25,.03,.8)
IM={n:img_mat(n,n,.90) for n in ('base','scrB','scrA','scrC','scrD','summary','card0','card1','card2','card3','card4','card5','photo0','photo1','photo2')}
def phone(n,scr,p=None,w=1.176,h=2.548):
    g=empty(n,p); b=slab(n+'b',outline(w+.07,h+.07,.2),.13,stl,stl,.028,parent=g); b.location.y=.004; z=slab(n+'z',outline(w+.036,h+.036,.185),.004,blk,stl,parent=g); z.location.y=-.0025; s=slab(n+'s',outline(w,h,.165),.003,IM[scr],stl,parent=g); s.location.y=-.005
    c=slab(n+'c',outline(.46,.46,.12),.03,stl,stl,.012,parent=g); c.location=(-.32,.134,.98); [prim('cyl',f'{n}l{i}',LEN,(x,.17,z),(.19,.19,.05),(math.pi/2,0,0),bev=.01,parent=g) for i,(x,z) in enumerate(((-.42,1.08),(-.42,.87),(-.22,.98)))]; return g
def piece(n,f,w,p,d=.03): a,b=PI.open(f'{H}/tex/{f}.png').size; return slab(n,outline(w,w*b/a,.05*w,8),d,IM[f],wh,.006,parent=p)
def shot(k,cam_loc,aim,lens,fst):
    O=V((60*k,0,0)); g=empty(f'S{k}'); g.location=O; c=bpy.data.cameras.new(f'cam{k}'); c.lens=lens; c.sensor_fit='VERTICAL'; c.sensor_height=36; o=add(bpy.data.objects.new(f'cam{k}',c)); t=empty(f'tg{k}'); q=o.constraints.new('TRACK_TO'); q.target=t; q.track_axis='TRACK_NEGATIVE_Z'; q.up_axis='UP_Y'; c.dof.use_dof=True; c.dof.focus_object=t; c.dof.aperture_fstop=fst
    bake(o,lambda f:{'loc':O+V(cam_loc((f-72*k)/72))}); bake(t,lambda f:{'loc':O+V(aim((f-72*k)/72))}); m=sc.timeline_markers.new(f'm{k}',frame=72*k); m.camera=o
    for n,l,e,col in (('k',(-5,-7,6),420,(1,.95,.92)),('r',(6,4,4),700,(.55,.38,1)),('f',(6,-7,-2),150,(1,.85,.95)),('b',(-6,4,-3),420,(.9,.5,1))): L=area(f'{n}{k}',O+V(l),O,3.2,e,col)
    if k==0: sc.camera=o
    return g
E3=lambda u:1-(1-max(0,min(1,u)))**3
# ---- 0: one phone comes up spinning, becomes three, they turn round and close again
g=shot(0,lambda u:(.9*math.sin(u*2-1),-7.4+.5*u,.35),lambda u:(0,0,0),40,4)
for i,(n,s,side) in enumerate((('pB','scrB',-1),('pA','scrA',0),('pC','scrD',1))):
    p=phone(n,s,g)
    def fn(f,side=side):
        a=back((f-2)/20,1.6); o_=back((f-20-abs(side)*2)/16,1.5); c=ease((f-54)/16); sp=ease((f-50)/22); k=o_*(1-c)
        return {'loc':(side*1.32*k,abs(side)*.75*k+.012*(side+1)*(1-k)*8*0+(.3*abs(side))*(1-k),-5.2*(1-a)-.12*abs(side)*k+.05*math.sin(f/9+side)),'rot':(r2(-8)*(1-k*.3),r2(-side*7)*k,r2(-500)*(1-E3((f-2)/30))+r2(side*24)*k+sp*W2),'s':1.18-.12*abs(side)*k}
    bake(p,fn)
# ---- 1: the page comes apart in layers
g=shot(1,lambda u:(4.6*math.sin(.75+u*.7),-4.6*math.cos(.75+u*.7),3.6-.5*u),lambda u:(0,0,.62),40,3.2)
tl=empty('tl',g); p=phone('pD','scrC',tl); 
bake(tl,lambda f:(lambda u:{'loc':(0,0,-.7),'rot':(r2(-90)*E3(u/18),0,r2(18)*(1-E3(u/18))),'s':1.05})(f-72))
LY=[('summary',1.0,0,.55),('photo0',.5,-.29,-.40),('photo1',.5,.29,-.40),('card3',1.0,0,-.95),('card4',1.0,0,.05)]
for i,(f0,w,x,z) in enumerate(LY):
    o=piece(f'ly{i}',f0,w,tl)
    bake(o,lambda f:(lambda u:{'loc':(x*(1+.25*u),-.03-(.42+.40*i)*u+.02*math.sin(f/7+i),z),'s':max(.001,.6+.4*min(1,u*3)),'hide':u<.02,'rot':(0,0,0)})(back((f-72-12-i*4)/18,1.3)*(1-ease((f-72-62)/10))))
st=[slab(f'lst{i}',star2(.13,.063),.05,gold,gold,.015,parent=tl) for i in range(5)]
for i,o in enumerate(st): bake(o,lambda f:(lambda u:{'loc':((i-2)*.30,-2.42*u-.1,.1),'rot':(r2(72)*u,0,W2*(1-u)),'s':max(.001,1.6*u)})(back((f-72-34-i*3)/13,2)*(1-ease((f-72-62)/10))))
# ---- 2: a hand of review cards fans out, one after the other jumps forward
g=shot(2,lambda u:(.5*math.sin(u*3),-9.6,.6),lambda u:(0,0,.25),44,3.4); FC=['card3','photo0','card4','photo1','card2','photo2','card0']
for i,f0 in enumerate(FC):
    o=piece(f'fc{i}',f0,1.35 if f0[0]=='c' else 1.15,None,.035); pv=empty(f'pv{i}',g); o.parent=pv; a_,b_=PI.open(f'{H}/tex/{f0}.png').size; hh=(1.35 if f0[0]=='c' else 1.15)*b_/a_; o.location=(0,0,2.35)
    def fn(f,i=i):
        u=f-144; op=back((u-6-i*1.2)/18,1.4); cl_=ease((u-60)/11); A=(i-3)*13.5*op*(1-cl_); j=(u-26-i*5)/9; hop=math.sin(math.pi*max(0,min(1,j)))
        return {'loc':(0,-.05*i-.7*hop,-2.35-5.5*(1-back((u+1)/13,1.2))+.35*hop),'rot':(0,r2(A),0),'s':1+.10*hop}
    bake(pv,fn)
# ---- 3: a letter drops, opens, and a five star card comes out of it
g=shot(3,lambda u:(1.5-1.2*u,-7.6+.6*u,1.0+.2*u),lambda u:(0,0,.35),42,3.6); ev=empty('ev',g); w,h=2.7,1.75
bk=slab('evb',outline(w,h,.12,6),.05,vio,vio,.02,parent=ev); bk.location.y=.10
pk=slab('evp',[(-w/2+.03,h/2-.12),(-w/2+.03,-h/2+.1),(-w/2+.1,-h/2+.03),(w/2-.1,-h/2+.03),(w/2-.03,-h/2+.1),(w/2-.03,h/2-.12),(0,-.12)][::-1],.05,lil,lil,.02,parent=ev); pk.location.y=-.10
fl=empty('fl',ev); fl.location=(0,-.07,h/2-.04); fp=slab('evf',[(-w/2+.05,0),(0,-1.02),(w/2-.05,0)][::-1],.045,vio,vio,.02,parent=fl); sl=prim('cyl','seal',gold,(0,-.05,-.86),(.46,.46,.09),(math.pi/2,0,0),bev=.03,parent=fl); ss=slab('ssl',star2(.15,.073),.05,wh,wh,.012,parent=fl); ss.location=(0,-.13,-.86)
bake(ev,lambda f:(lambda u:{'loc':(0,0,-.55+6*(1-min(1,(u+1)/9))**2+(-.16*math.exp(-(u-8)/4)*math.cos((u-8)*.6) if u>8 else 0)),'rot':(0,r2(-14)*(1-E3(u/20)),r2(50)*(1-E3(u/22))+r2(-6)),'s':1})(f-216))
bake(fl,lambda f:(lambda a:{'loc':(0,-.16+.24*max(0,min(1,a*1.6-.6)),h/2-.04),'rot':(-r2(187)*a,0,0)})(back((f-216-16)/12,1.0)))
cd=piece('evc','card3',2.3,ev,.03); bake(cd,lambda f:(lambda a:{'loc':(0,-.03,-.1+1.45*a)})(back((f-216-24)/16,1.6)))
for i in range(5): o=slab(f'es{i}',star2(.27,.13),.10,gold,gold,.03,parent=g); bake(o,lambda f:(lambda a:{'loc':((i-2)*.52*a,-.55*a,.3+(1.95-abs(i-2)*.10)*a+.04*math.sin(f/6+i)),'rot':(0,0,W2*1.5*(1-min(1,a))),'s':max(.001,.9*a),'hide':a<=.01})(back((f-216-38-i*3)/14,2)))
sm=slab('sm',star2(.09,.045),.04,gold,gold,.01); me=sm.data; bpy.data.objects.remove(sm)
for i in range(40):
    a=R.uniform(-.2,3.34); v=R.uniform(.08,.22); w0=R.uniform(-.4,.4); y=R.uniform(-.10,.02); o=add(bpy.data.objects.new(f'ep{i}',me),g); bake(o,lambda f:(lambda u:(lambda q:{'loc':(math.cos(a)*v*q,-.2+y*q,.7+math.sin(a)*v*q-.004*u*u),'rot':(w0*u,w0*u*.7,a),'s':max(.001,1.4-u/30),'hide':u<0 or u>40})((1-.94**max(0,u))/.06))(f-216-30))
finish(N,True)
