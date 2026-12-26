"""DOMINO: one review falls, it knocks the next. From above they draw a gold star. 300 frames, 30 fps, 150 BPM."""
import os; H=os.path.dirname(os.path.abspath(__file__)); src=open(H+'/dive.py').read(); exec(src.split('# ---------- phone')[0].replace("os.path.dirname(os.path.abspath(__file__))","H"))
from PIL import Image as PI
def star2(ro,ri): return [(math.sin(k*math.pi/5)*(ro if k%2==0 else ri),math.cos(k*math.pi/5)*(ro if k%2==0 else ri)) for k in range(10)]
CW,CH,SP,DT=.36,.46,.148,.62; F0=26
# the way of the line: a run-up, then three stars inside each other
def ring(ro,rev=0):
    A=star2(ro,ro*.47); P=[]
    for k in range(10):
        a,b=V((*A[(k+5)%10],0)),V((*A[(k+6)%10],0)); n=12; P+=[a+(b-a)*(i/n) for i in range(n)]
    return P
def smooth(P,it): 
    for _ in range(it): P=[P[0]]+[(P[i-1]+P[i]*2+P[i+1])/4 for i in range(1,len(P)-1)]+[P[-1]]
    return P
st=[V((-.0+math.sin(i/9)*.35,-9.2+i*.2,0)) for i in range(38)]; way=st+ring(3.35)[1:]+ring(2.3)[1:-1]+ring(1.28)[:-6]; way=smooth(way,3)
LEN=[0]; [LEN.append(LEN[-1]+(way[i]-way[i-1]).length) for i in range(1,len(way))]
def at(s):
    s=max(0,min(LEN[-1]-1e-4,s)); i=next(k for k in range(1,len(LEN)) if LEN[k]>=s); u=(s-LEN[i-1])/(LEN[i]-LEN[i-1]+1e-9); return way[i-1].lerp(way[i],u),(way[i]-way[i-1]).normalized()
N=int(LEN[-1]/SP); print('dominoes',N,'last falls at',F0+N*DT)
gold=pbr('gold',(1,.55,.07),.85,.24,.12,1); gb=pbr('goldback',(1,.47,.045),.75,.27,.1,1); cols=[img_mat(f's{i}',f'card{i}',.55,1) for i in range(6)]; ph=[img_mat(f'p{i}',f'photo{i}',.55,1) for i in range(3)]
ms=[]
for i,mm in enumerate(cols[2:5]+ph): ms.append((lambda o:(o.data,bpy.data.objects.remove(o))[0])(slab(f'd{i}',[(x,z+CH/2) for x,z in outline(CW,CH,.035,4)],.03,gb,mm)))
# every card is cropped to the same shape, so the picture keeps its own proportions
for i,me in enumerate(ms):
    X=[v.co.x for v in me.vertices]
    for l in me.loops: me.uv_layers[0].data[l.index].uv.x=1-me.uv_layers[0].data[l.index].uv.x
    f=['card2','card3','card4','photo0','photo1','photo2'][i]; w,h=PI.open(f'{H}/tex/{f}.png').size; k=(CW/CH)/(w/h)
    for l in me.uv_layers[0].data:
        if k<1: l.uv.x=l.uv.x*k
        else: l.uv.y=1-(1-l.uv.y)/k
ip('LINEAR')
for i in range(N):
    p,t=at(i*SP); a=math.atan2(t.y,t.x)-math.pi/2; o=add(bpy.data.objects.new(f'o{i}',ms[(i*7+i//5)%6])); o.rotation_mode='XYZ'; f=F0+i*DT; e=empty(f'e{i}'); e.location=p; e.rotation_euler=(0,0,a); o.parent=e
    th=r_end=math.radians(-74 if i<N-1 else -88)
    for q,k in ((0,0),(2,.05),(4,.2),(6,.5),(8,.88),(9,1.02),(11,.98),(13,1)): o.rotation_euler=(th*k,0,0); o.keyframe_insert('rotation_euler',index=0,frame=f+q)
ip('BEZIER')
# the first push: a gold star rolls in and touches the first card
s0=slab('push',star2(.27,.135),.11,gold,gold,.03); key(s0,0,(-.0,-11.6,.27),(0,0,math.pi/2),1); key(s0,F0,(0,-9.36,.27),(math.radians(-500),0,0) if 0 else (0,math.radians(0),math.pi/2),1)
s0.rotation_mode='XYZ'; key(s0,0,(0,-10.75,.27),(0,math.radians(-480),math.pi/2),1); key(s0,F0-1,(0,-9.42,.27),(0,0,math.pi/2),1); key(s0,F0+8,(0,-9.5,.27),(0,math.radians(-18),math.pi/2),1)
# the big star in the middle rises when the last one falls
FE=int(F0+N*DT)+6; big=slab('big',star2(.8,.4),.26,gold,gold,.09); key(big,0,(0,0,-.02),(math.radians(-90),0,0),.62); key(big,FE,(0,0,.0),(math.radians(-90),0,0),.62); key(big,FE+14,(0,0,1.9),(math.radians(-60),math.radians(8),math.radians(200)),1.5); key(big,FE+40,(0,0,1.7),(math.radians(-70),0,math.radians(372)),1.4)
fl=bpy.data.meshes.new('floor'); fl.from_pydata([(-60,-60,0),(60,-60,0),(60,60,0),(-60,60,0)],[],[(0,1,2,3)]); fl.materials.append(pbr('floor',(.018,.007,.1),.0,.3,0,.5)); add(bpy.data.objects.new('floor',fl))
def area(n,loc,tgt,size,e,col): l=bpy.data.lights.new(n,'AREA'); l.size=size; l.energy=e; l.color=col; o=add(bpy.data.objects.new(n,l)); o.location=loc; o.rotation_euler=(V(tgt)-V(loc)).to_track_quat('-Z','Y').to_euler(); o.visible_glossy=False; return l
area('k',(-7,-8,9),(0,-3,0),4,520,(1,.93,.88)); area('r',(8,5,5),(0,0,0),5,700,(.5,.35,1)); area('b',(-5,9,6),(0,0,0),5,500,(.75,.45,1)); sp=area('sf',(0,-11,9),(0,0,1.7),3,0,(1,.9,.7))
for f,e in ((0,0),(FE,0),(FE+14,900),(299,1000)): sp.energy=e; sp.keyframe_insert('energy',frame=f)
sp2=area('sk',(2.2,-13,3.2),(0,-10,.2),1.5,160,(1,.9,.75))
area('t',(0,0,14),(0,0,0),7,420,(1,.8,.55))
pt=bpy.data.lights.new('burst','POINT'); pt.color=(1,.6,.18); pt.shadow_soft_size=.4; po=add(bpy.data.objects.new('burst',pt)); po.location=(0,0,.9)
for f,e in ((0,0),(FE-1,0),(FE+5,1500),(FE+16,220),(FE+40,160)): pt.energy=e; pt.keyframe_insert('energy',frame=f)
WORLD="""
N=w.node_tree.nodes; L=w.node_tree.links; N.clear(); g=N.new('ShaderNodeTexCoord'); sep=N.new('ShaderNodeSeparateXYZ'); cr=N.new('ShaderNodeValToRGB'); bg=N.new('ShaderNodeBackground'); b2=N.new('ShaderNodeBackground'); mx=N.new('ShaderNodeMixShader'); lp=N.new('ShaderNodeLightPath'); o=N.new('ShaderNodeOutputWorld')
L.new(g.outputs['Generated'],sep.inputs[0]); L.new(sep.outputs[2],cr.inputs[0]); L.new(cr.outputs[0],bg.inputs[0]); b2.inputs[0].default_value=(.012,.006,.05,1); L.new(lp.outputs['Is Camera Ray'],mx.inputs[0]); L.new(bg.outputs[0],mx.inputs[1]); L.new(b2.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],o.inputs[0]); E0=cr.color_ramp.elements; E0[0].color=(.06,.03,.2,1); E0[1].color=(.3,.2,.5,1)
for p,c in ((.12,(.42,.2,.95,1)),(.2,(.06,.03,.22,1)),(.55,(.1,.05,.35,1)),(.66,(1.5,1.35,1.3,1)),(.78,(.12,.07,.4,1))): q=E0.new(p); q.color=c
"""
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; exec(WORLD)
# camera: low and close behind the falling edge, then straight up
cam=bpy.data.cameras.new('cam'); cam.lens=34; cam.sensor_fit='VERTICAL'; cam.sensor_height=36; co=add(bpy.data.objects.new('cam',cam)); sc.camera=co; tg=empty('tg'); c=co.constraints.new('TRACK_TO'); c.target=tg; c.track_axis='TRACK_NEGATIVE_Z'; c.up_axis='UP_Y'
key(co,0,(1.75,-10.9,.62)); key(tg,0,(0,-10.1,.26)); key(co,F0+2,(1.35,-8.2,.5)); key(tg,F0+2,(.05,-9.2,.24))
for f in range(F0+16,120,13):
    s=(f-F0)/DT*SP; p,t=at(s); q,_=at(s+1.9); r=t.cross(V((0,0,1))); u=(f-F0)/92; key(co,f,q+t*(.7-u*.5)+r*(.75+u*.5)+V((0,0,.5+u*2.0))); key(tg,f,p+V((0,0,.15)))
key(co,146,(1.6,-5.6,7.5)); key(tg,146,(0,-.6,0)); key(co,178,(.2,-1.2,14.6)); key(tg,178,(0,-.02,0)); key(co,FE-2,(0,-.5,15.4)); key(tg,FE-2,(0,.0,0)); key(co,FE+12,(0,-3.4,12.2)); key(tg,FE+12,(0,.1,.6)); key(co,299,(0,-6.6,8.4)); key(tg,299,(0,.2,1.1))
cam.dof.use_dof=True; cam.dof.focus_object=tg
for f,a in ((0,.5),(100,.7),(150,3),(299,2)): cam.dof.aperture_fstop=a; cam.dof.keyframe_insert('aperture_fstop',frame=f)
print('FE',FE)
exec('sc.frame_start=0'+src.split('sc.frame_start=0')[1].replace('sc.frame_end=431','sc.frame_end=299').replace('sc.render.film_transparent=True','sc.render.film_transparent=False'))
