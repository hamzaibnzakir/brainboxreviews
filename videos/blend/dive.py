"""DIVE: one shot without a cut, 432 frames, 30 fps, 150 BPM (a beat is 12 frames). Run: python dive.py out.blend | python dive.py still 10,60,100 outdir"""
import bpy,sys,math,json,random,os
from mathutils import Vector as V,Euler,Matrix,Quaternion
H=os.path.dirname(os.path.abspath(__file__)); R=random.Random(5); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; PF=bpy.context.preferences.edit; B=12
VIO=(.13,.075,.86); DEEP=(.012,.006,.05); GOLD=(1,.55,.08)
def ip(k): PF.keyframe_new_interpolation_type=k
def key(o,f,loc=None,rot=None,s=None,hide=None):
    if loc is not None: o.location=loc; o.keyframe_insert('location',frame=f)
    if rot is not None: o.rotation_euler=rot; o.keyframe_insert('rotation_euler',frame=f)
    if s is not None: o.scale=(s,s,s) if isinstance(s,(int,float)) else s; o.keyframe_insert('scale',frame=f)
def add(o,parent=None): sc.collection.objects.link(o); o.parent=parent; return o
def empty(n,p=None): o=bpy.data.objects.new(n,None); return add(o,p)
def mat(n): m=bpy.data.materials.new(n); m.use_nodes=True; m.node_tree.nodes.clear(); return m,m.node_tree.nodes,m.node_tree.links
def img_mat(name,file,em=1.,lit=0.):
    m,N,L=mat(name); t=N.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(f'{H}/tex/{file}.png'); t.image.pack(); o=N.new('ShaderNodeOutputMaterial'); e=N.new('ShaderNodeEmission'); e.inputs[1].default_value=em; L.new(t.outputs[0],e.inputs[0]); s=e
    if lit==2:
        p=N.new('ShaderNodeBsdfDiffuse'); L.new(t.outputs[0],p.inputs[0]); q=N.new('ShaderNodeBsdfTranslucent'); L.new(t.outputs[0],q.inputs[0]); a=N.new('ShaderNodeAddShader'); b=N.new('ShaderNodeAddShader'); L.new(p.outputs[0],a.inputs[0]); L.new(q.outputs[0],a.inputs[1]); L.new(a.outputs[0],b.inputs[0]); L.new(e.outputs[0],b.inputs[1]); s=b
    elif lit:
        p=N.new('ShaderNodeBsdfPrincipled'); L.new(t.outputs[0],p.inputs['Base Color']); p.inputs['Roughness'].default_value=.45; a=N.new('ShaderNodeAddShader'); L.new(e.outputs[0],a.inputs[0]); L.new(p.outputs[0],a.inputs[1]); s=a
    L.new(s.outputs[0],o.inputs[0]); return m
def pbr(name,col,metal=0,rough=.4,em=0,coat=0):
    m,N,L=mat(name); p=N.new('ShaderNodeBsdfPrincipled'); p.inputs['Base Color'].default_value=(*col,1); p.inputs['Metallic'].default_value=metal; p.inputs['Roughness'].default_value=rough; p.inputs['Coat Weight'].default_value=coat
    if em: p.inputs['Emission Color'].default_value=(*col,1); p.inputs['Emission Strength'].default_value=em
    o=N.new('ShaderNodeOutputMaterial'); L.new(p.outputs[0],o.inputs[0]); return m
def glow(name,col,k): m,N,L=mat(name); e=N.new('ShaderNodeEmission'); e.inputs[0].default_value=(*col,1); e.inputs[1].default_value=k; o=N.new('ShaderNodeOutputMaterial'); L.new(e.outputs[0],o.inputs[0]); return m
def outline(w,h,r,n=14):
    P=[]
    for cx,cy,a0 in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for i in range(n+1): a=math.radians(a0+90*i/n); P.append((cx+r*math.cos(a),cy+r*math.sin(a)))
    return P
def slab(name,P,d,front,side,bev=0.,uv=None,parent=None):
    """flat shape P (x, z), d thick, front looks to -Y"""
    n=len(P); vs=[(x,0,z) for x,z in P]+[(x,d,z) for x,z in P]; fs=[tuple(range(n))[::-1],tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); me.materials.append(front); me.materials.append(side); me.polygons[0].material_index=0
    for p in me.polygons[1:]: p.material_index=1
    X=[p[0] for p in P]; Z=[p[1] for p in P]; w,h=max(X)-min(X),max(Z)-min(Z); ul=me.uv_layers.new()
    for l in me.loops: c=me.vertices[l.vertex_index].co; ul.data[l.index].uv=((c.x-min(X))/w,(c.z-min(Z))/h)
    me.validate(); me.update(); import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    o=add(bpy.data.objects.new(name,me),parent)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=4; b.limit_method='ANGLE'; b.angle_limit=.9; b.harden_normals=True; [setattr(p,'use_smooth',True) for p in me.polygons]
    return o
white=pbr('edge',(.75,.73,.85),0,.35); steel=pbr('steel',(.33,.3,.42),1,.22); dark=pbr('back',(.05,.035,.12),.6,.3,0,1)
# ---------- phone (1 unit = 1000 screen pixels)
W,HH=1.176,2.548; Pp=json.load(open(H+'/parts.json')); phone=empty('phone'); body=slab('body',outline(W+.07,HH+.07,.2),.13,steel,steel,.028,parent=phone); body.location.y=.004
back=slab('backp',outline(W+.03,HH+.03,.18),.004,dark,dark,parent=phone); back.location.y=.1345
bez=slab('bezel',outline(W+.036,HH+.036,.185),.004,glow('blk',(0,0,0),0),steel,parent=phone); bez.location.y=-.0025
scr=slab('screen',outline(W,HH,.165),.003,img_mat('base','base',.93),steel,parent=phone); scr.location.y=-.005
for i,(x,z) in enumerate(((-.36,1.0),(-.36,.66),(-.02,.83))):   # lenses on the back
    me=bpy.data.meshes.new('l'); import bmesh; bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=48,radius1=.14,radius2=.13,depth=.05); bm.to_mesh(me); bm.free(); me.materials.append(dark); o=add(bpy.data.objects.new('lens',me),phone); o.rotation_euler=(math.pi/2,0,0); o.location=(x,.16,z)
def pos(b): x0,y0,x1,y1=b; return ((x0+x1)/2/1000-W/2,HH/2-(y0+y1)/2/1000,(x1-x0)/1000,(y1-y0)/1000)
part={}
for n,(b,r) in Pp.items():
    x,z,w,h=pos(b); part[n]=(slab(n,outline(w,h,r/1000),.022,img_mat(n,n,.95),white,.004,parent=phone),x,z)
# ---------- review cards that join in
from PIL import Image as PI
CS=[]
for i in range(6):
    w,h=PI.open(f'{H}/tex/card{i}.png').size; CS.append(slab(f'card{i}',outline(w/1000,h/1000,.072),.022,img_mat(f'card{i}',f'card{i}',.95),white,.004))
# ---------- timeline A: the phone comes out of the dark
ip('BEZIER'); r2=math.radians
key(phone,0,(0,26,1.0),(r2(35),r2(-22),r2(-640)),1); key(phone,3*B,(0,.6,0),(r2(4),r2(3),r2(-28)),1); key(phone,4*B,(0,0,0),(0,0,r2(-14))); key(phone,8*B,(0,0,0),(r2(-6),0,r2(10))); key(phone,14*B,(0,0,0),(r2(-8),r2(-2),r2(16)))
# B: the parts lift off, one per half beat
lift=dict(summary=(4*B,-.62,(.02,-.04)),photo0=(4.5*B,-.95,(-.2,-.12)),photo1=(5*B,-1.25,(.24,-.05)))
for n,(o,x,z) in part.items():
    f,dy,(dx,dz)=lift[n]; key(o,f-1,(x,-.03,z),(0,0,0)); key(o,f+7,(x+dx*1.1,dy*1.12,z+dz),(r2(-9 if n=='summary' else 7),r2(3),r2(6 if n!='photo0' else -10))); key(o,f+16,(x+dx,dy,z+dz),(r2(-4),r2(1),r2(3 if n!='photo0' else -6))); key(o,14*B,(x+dx*1.3,dy*1.5,z+dz*1.4),(r2(-8),r2(-2),r2(-5)))
far=[(-3.4,-2.2,1.9),(3.6,-2.6,1.2),(-3.8,-3.2,-1.3),(3.8,-3.6,-1.9),(-3.2,-4.4,.6),(3.4,-5,.2)]; near=[(-1.05,-1.2,1.35),(1.0,-1.5,-.95),(-.95,-2.0,-1.15),(1.02,-1.9,1.35),(-1.5,-2.2,.2),(1.45,-2.5,-.1)]
for i,o in enumerate(CS):
    f=int(5.5*B+i*5); a=1 if near[i][0]<0 else -1; key(o,f,V(far[i])*2.2,(r2(20),r2(40*a),r2(70*a)),.9); key(o,f+16,V(near[i]),(r2(-4),r2(4*a),r2(-26*a)),.9); key(o,14*B+6,V(near[i])*1.08,(r2(6),r2(-3*a),r2(-16*a)),.9)
# D: the gold jar grows out of the fifth star
jar=empty('jar'); bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=64,v_segments=40,radius=1); me=bpy.data.meshes.new('gl'); bm.to_mesh(me); bm.free(); [setattr(p,'use_smooth',True) for p in me.polygons]
m,N,L=mat('glass'); fr=N.new('ShaderNodeLayerWeight'); fr.inputs[0].default_value=.35; tr=N.new('ShaderNodeBsdfTransparent'); e=N.new('ShaderNodeBsdfGlossy'); e.inputs['Roughness'].default_value=.05; mx=N.new('ShaderNodeMixShader'); o=N.new('ShaderNodeOutputMaterial'); L.new(fr.outputs[1],mx.inputs[0]); L.new(tr.outputs[0],mx.inputs[1]); L.new(e.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],o.inputs[0]); m.surface_render_method='BLENDED' if hasattr(m,'surface_render_method') else None; me.materials.append(m); gl=add(bpy.data.objects.new('glassball',me),jar)
bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=64,v_segments=40,radius=.93); bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,.32),plane_no=(0,0,1),clear_outer=True); ed=[x for x in bm.edges if x.is_boundary]; bmesh.ops.contextual_create(bm,geom=ed); me=bpy.data.meshes.new('lq'); bm.to_mesh(me); bm.free(); me.materials.append(pbr('honey',(1,.47,.03),.15,.12,.55,1)); add(bpy.data.objects.new('honey',me),jar)
key(jar,10.5*B,(.33,-.7,.3),(0,0,0),.001); key(jar,12*B,(.36,-1.35,.42),(0,r2(14),0),.34); key(jar,13*B,(.3,-1.8,.35),(0,r2(-8),0),.42); key(jar,16*B,(.0,-2.2,.2),(0,r2(4),0),1.0); key(jar,16*B+6,(0,-2.2,.2),(0,0,0),1.0); ip('CONSTANT'); key(jar,16*B+7,(0,-2.2,.2),(0,0,0),.0001)
# E: inside, the cards become a star
C0=V((0,60,0)); root=empty('root'); root.location=C0; NC=900
A=[(math.sin(k*math.pi/5)*(3.1 if k%2==0 else 1.36),math.cos(k*math.pi/5)*(3.1 if k%2==0 else 1.36)) for k in range(10)]; T=[]
for k in range(10):
    a,b=A[k],A[(k+1)%10]
    for y in (-.95,.95): T.append((V((0,y,0)),V((a[0],0,a[1])),V((b[0],0,b[1])),y))
AR=[((t[1]-t[0]).cross(t[2]-t[0])).length for t in T]
small=[]; mats=[img_mat(f's{i}',f'card{i}',.05,2) for i in range(6)]+[img_mat(f'p{i}',f'photo{i}',.05,2) for i in range(3)]
gm=pbr('goldcard',GOLD,.0,.4,.5); vm=pbr('viocard',VIO,.0,.4,.25)
for i in range(9):
    s=PI.open(f"{H}/tex/{'card%d'%i if i<6 else 'photo%d'%(i-6)}.png").size; h=.3*s[1]/s[0] if i<6 else .34; h=min(h,.4); o=slab(f'm{i}',outline(.3,h,.028,3),.008,mats[i],gm if i%2 else vm); small.append(o.data); bpy.data.objects.remove(o)
ip('BEZIER')
for i in range(NC):
    o=add(bpy.data.objects.new(f'c{i}',small[R.choice((0,1,2,2,3,3,3,4,4,5,6,7,8))]),root); t=R.choices(T,AR)[0]; u,v=R.random(),R.random(); u,v=(1-u,1-v) if u+v>1 else (u,v); p=t[0]+(t[1]-t[0])*u+(t[2]-t[0])*v; n=(t[1]-t[0]).cross(t[2]-t[0]).normalized(); n=n if n.y*t[3]>0 else -n; p=p+n*R.uniform(0,.05)
    q=n.to_track_quat('-Y','Z') if abs(n.z)<.98 else Quaternion(); q=q@Euler((R.gauss(0,.1),R.uniform(-.5,.5),R.gauss(0,.1))).to_quaternion(); er=q.to_euler()
    a=R.uniform(0,6.28); rad=R.uniform(1.6,8); z=R.uniform(-6,6); y=R.uniform(-7,9); sp=R.uniform(.7,1.2)*(5/(rad+2)); r0=Euler((R.uniform(-3,3),R.uniform(-3,3),R.uniform(-3,3)))
    land=int(19*B+R.random()**.7*2.4*B); f0=15*B; st=max(1,(land-14-f0)//3); key(o,0,None,None,.0001); key(o,f0+3,None,None,.0001)
    for j in range(4):
        w=a+sp*j*.62; rr=rad*(1-.12*j); key(o,f0+j*st,(math.cos(w)*rr,y*.55*(1-.2*j)+math.sin(w*1.3)*.8,math.sin(w)*rr*.9+z*.25),Euler((r0.x+j*.9,r0.y+j*.7,r0.z+j*.8)),1 if j else None)
    key(o,land,p,er,1); key(o,24*B-1,p,er,1); d=(p+V((R.gauss(0,.5),-1.2+R.gauss(0,.6),R.gauss(0,.5)))).normalized()*R.uniform(9,17); key(o,24*B+R.randint(12,20),p+d,Euler((er.x+R.uniform(-5,5),er.y+R.uniform(-5,5),er.z+R.uniform(-5,5))),1); key(o,25*B+14,p+d*1.3,None,.001)
    if i==0: o.hide_render=True; 
key(root,15*B,C0,(0,0,r2(-60))); key(root,21*B,C0,(0,0,r2(-18))); key(root,24*B,C0,(0,0,r2(14)))
# F: five gold stars
def star2(ro,ri): return [(math.sin(k*math.pi/5)*(ro if k%2==0 else ri),math.cos(k*math.pi/5)*(ro if k%2==0 else ri)) for k in range(10)]
gold=pbr('gold',(1,.5,.06),1,.2,0,1); ST=[]
for i in range(5):
    o=slab(f'star{i}',star2(.47,.225),.17,gold,gold,.06); ST.append(o); x=(i-2)*.9; f=24*B+i*6; ip('BEZIER'); key(o,23*B,C0+V((x*3,-14,4)),(r2(90),r2(200),0),.001); key(o,f-6,C0+V((x*2.2,-9.5,1.2)),(r2(60),r2(120),r2(40)),3); key(o,f,C0+V((x,-1,0)),(0,0,0),1.05); key(o,f+4,C0+V((x,-1,0)),(0,0,0),.95); key(o,26.5*B,C0+V((x,-1,0)),(0,0,0),1)
    w=i/5*6.283; key(o,28*B,C0+V((math.sin(w)*1.9,-1+math.cos(w)*1.2,.35)),(0,0,r2(180)),.7); key(o,29.5*B,C0+V((math.sin(w+2.2)*1.0,-1+math.cos(w+2.2)*.8,.1)),(0,0,r2(420)),.4); key(o,30*B,C0+V((0,-1,0)),(0,0,r2(540)),.02); key(o,30*B+3,C0+V((0,-1,0)),None,.0001)
# G: the logo
def bub():
    k=1/27.; P=[]
    def arc(cx,cy,r,a0,a1,n=12): [P.append((cx+r*math.cos(math.radians(a0+(a1-a0)*i/n)),cy+r*math.sin(math.radians(a0+(a1-a0)*i/n)))) for i in range(n+1)]
    arc(46,18,14,-90,0); arc(46,38,14,0,90); P.extend([(27,52),(16.5,60.2),(14.8,60.4),(14.3,59.2),(14.3,51.4)]); arc(18,38,14,106,180); arc(18,18,14,180,270); return [((x-32)*k,-(y-31)*k) for x,y in P]
logo=empty('logo'); vio=pbr('violet',(.16,.09,.88),.1,.22,.12,1); lb=slab('bubble',bub()[::-1],.42,vio,vio,.07,parent=logo); lb.location.y=-.21; ls=slab('lstar',star2(.56,.25),.16,glow('wh',(1,1,1),1.35),glow('wh2',(.9,.86,1),1),.02,parent=logo); ls.location=(0,-.3,.12); ls2=slab('lstar2',star2(.56,.25),.16,glow('wh3',(1,1,1),1.35),glow('wh4',(.9,.86,1),1),.02,parent=logo); ls2.location=(0,.3,.12); ls2.rotation_euler=(0,0,math.pi)
key(logo,29.5*B,C0+V((0,-1,-.6)),(0,0,r2(-300)),.001); key(logo,30.5*B,C0+V((0,-1,.1)),(0,0,r2(-20)),1.12); key(logo,31.2*B,C0+V((0,-1,0)),(0,0,r2(4)),1); key(logo,33.5*B,C0+V((0,-1,0)),(0,r2(3),r2(18)),1); key(logo,36*B,C0+V((0,25,1)),(r2(20),r2(-20),r2(660)),1)
rm=glow('ring',(1,.62,.14),3.2)
for i in range(5):
    bpy.ops.mesh.primitive_torus_add(major_segments=128,minor_segments=8,major_radius=1.55,minor_radius=.013); o=bpy.context.object; o.data.materials.append(rm); f=int(30*B+i*3); key(o,f,C0+V((0,-1,-1.3)),(0,0,0),.05); key(o,f+10,C0+V((0,-1,-1.15+i*.17)),(0,0,0),1.05); key(o,32.6*B,C0+V((0,-1,-1.15+i*.2)),(r2(4*i),0,0),1); key(o,33.8*B,C0+V((0,-1,-1.3)),(0,0,0),.001)
# ---------- light
def area(n,loc,tgt,size,e,col,p=None): l=bpy.data.lights.new(n,'AREA'); l.size=size; l.energy=e; l.color=col; o=add(bpy.data.objects.new(n,l),p); o.location=loc; o.rotation_euler=(V(tgt)-V(loc)).to_track_quat('-Z','Y').to_euler(); return o
area('k',(-4,-5,5),(0,0,0),3,420,(1,.95,1)); area('r1',(3.4,2.4,1.5),(0,0,0),2,520,(.55,.4,1)); area('r2',(-3.2,2.6,-1),(0,0,0),2,380,(1,.6,.25))
area('k2',C0+V((-6,-9,7)),C0,5,70,(1,.93,.96)); area('b1',C0+V((7,5,3)),C0,5,520,(.45,.3,1)); area('b2',C0+V((-7,5,-4)),C0,5,420,(.5,.35,1))
area('sk',C0+V((-2,-8,3)),C0+V((0,-1,0)),4,0,(1,.9,.8)); l=bpy.data.lights['sk']
for f,e in ((24*B-2,0),(24*B+2,900),(30*B,900),(31*B,650)): l.energy=e; l.keyframe_insert('energy',frame=f)
l=bpy.data.lights.new('core','POINT'); l.color=(1,.58,.16); l.shadow_soft_size=.25; core=add(bpy.data.objects.new('core',l)); core.location=C0
for f,e in ((15*B,900),(19*B,2500),(21.5*B,9000),(22*B,15000),(22.4*B,8000),(23*B,17000),(23.4*B,9000),(24*B-1,30000),(24*B+6,0)): l.energy=e; l.keyframe_insert('energy',frame=f)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; N=w.node_tree.nodes; L=w.node_tree.links; N.clear(); g=N.new('ShaderNodeTexCoord'); sep=N.new('ShaderNodeSeparateXYZ'); cr=N.new('ShaderNodeValToRGB'); mp=N.new('ShaderNodeMapRange'); mp.inputs[1].default_value=-1; bg=N.new('ShaderNodeBackground'); o=N.new('ShaderNodeOutputWorld'); L.new(g.outputs['Generated'],sep.inputs[0]); L.new(sep.outputs[2],mp.inputs[0]); L.new(mp.outputs[0],cr.inputs[0]); L.new(cr.outputs[0],bg.inputs[0]); L.new(bg.outputs[0],o.inputs[0])
E0=cr.color_ramp.elements; E0[0].color=(.02,.01,.09,1); E0[1].color=(.05,.02,.2,1)
for p,c in ((.44,(.03,.015,.12,1)),(.5,(1,.62,.3,1)),(.545,(.05,.02,.2,1)),(.72,(.1,.05,.4,1)),(.78,(1.3,1.2,1.4,1)),(.86,(.08,.04,.3,1))): q=E0.new(p); q.color=c
# ---------- camera
cam=bpy.data.cameras.new('cam'); cam.lens=38; cam.sensor_fit='VERTICAL'; cam.sensor_height=36; cam.clip_end=300; co=add(bpy.data.objects.new('cam',cam)); sc.camera=co; tg=empty('tg'); c=co.constraints.new('TRACK_TO'); c.target=tg; c.track_axis='TRACK_NEGATIVE_Z'; c.up_axis='UP_Y'
KC=[(0,(0,-5.4,.1),(0,0,0),0),(3*B,(0,-5.0,.1),(0,0,0),0),(4.5*B,(.7,-4.5,-1.4),(0,-.3,.15),0),(6.5*B,(1.5,-3.7,-1.5),(0,-.6,.3),0),(8*B,(.15,-3.55,-.95),(-.15,-.7,.55),0),(9.5*B,(-1.05,-3.3,.55),(.1,-.7,.45),0),(11*B,(-.25,-3.1,.9),(.3,-.9,.42),0),(13*B,(.35,-3.6,.45),(.32,-1.6,.38),0),(15*B,(.05,-3.75,.25),(.0,-2.2,.2),0),(16*B,(0,-2.5,.2),(0,0,.2),0)]
for f,a,b,_ in KC: ip('BEZIER' if f!=16*B else 'CONSTANT'); key(co,f,a); key(tg,f,b)
KD=[(16*B+1,(0,-3.2,-.6),(0,3,.4)),(18*B,(3.0,-7.5,-2.4),(0,0,0)),(20*B,(1.6,-10.5,-1.0),(0,0,0)),(22*B,(-.9,-10.2,.5),(0,0,0)),(24*B-1,(-1.2,-8.6,.5),(0,0,0)),(24*B+4,(-.2,-10.8,.1),(0,-1,0)),(26.5*B,(.2,-10.2,-.1),(0,-1,0)),(28.5*B,(1.6,-7.6,1.9),(0,-1,0)),(30.5*B,(-.5,-6.6,-.9),(0,-1,0)),(33.5*B,(.2,-6.3,.35),(0,-1,0)),(36*B,(0,-5.4,.1),(0,0,0))]
for f,a,b in KD: ip('CONSTANT' if 0 else 'BEZIER'); key(co,f,C0+V(a)); key(tg,f,C0+V(b))
foc=empty('focus'); cam.dof.use_dof=True; cam.dof.focus_object=foc; cam.dof.aperture_fstop=1.1
for f,p,a in ((0,(0,0,0),4),(4*B,(0,-.3,0),2),(6.5*B,(0,-.7,.4),.55),(8*B,(-.1,-.75,.6),.4),(9.5*B,(.1,-.7,.5),.4),(11*B,(.3,-1,.42),.45),(13*B,(.32,-2,.38),.6),(16*B,(0,-1.5,.2),2)): key(foc,f,p); cam.dof.aperture_fstop=a; cam.dof.keyframe_insert('aperture_fstop',frame=f)
ip('CONSTANT'); key(foc,16*B,(0,-1.5,.2)); ip('BEZIER'); key(foc,16*B+1,C0+V((0,-1,0))); key(foc,36*B,C0+V((0,-1,0))); cam.dof.aperture_fstop=1.6; cam.dof.keyframe_insert('aperture_fstop',frame=17*B); cam.dof.aperture_fstop=3; cam.dof.keyframe_insert('aperture_fstop',frame=22*B)
# ---------- output
sc.frame_start=0; sc.frame_end=431; sc.render.fps=30; sc.render.resolution_x=1080; sc.render.resolution_y=1920; sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'; sc.render.image_settings.color_mode='RGBA'; sc.render.image_settings.color_depth='8'
sc.render.use_motion_blur=True; sc.render.motion_blur_shutter=.45
sc.render.engine='CYCLES'; cy=sc.cycles; cy.samples=28; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.06; cy.use_denoising=True; cy.max_bounces=4; cy.diffuse_bounces=2; cy.glossy_bounces=2; cy.transmission_bounces=2; cy.transparent_max_bounces=6; cy.caustics_reflective=False; cy.caustics_refractive=False; cy.sample_clamp_indirect=6; sc.render.use_persistent_data=True
if __name__=='__main__':
    if sys.argv[1]=='still':
        sc.render.engine='CYCLES'; sc.cycles.samples=int(sys.argv[4]) if len(sys.argv)>4 else 10; sc.cycles.use_denoising=True; sc.cycles.max_bounces=3; sc.render.resolution_percentage=int(sys.argv[5]) if len(sys.argv)>5 else 25; os.makedirs(sys.argv[3],exist_ok=True); sc.render.use_motion_blur=False
        import time
        for f in [int(x) for x in sys.argv[2].split(',')]: t=time.time(); sc.frame_set(f); sc.render.filepath=f'{sys.argv[3]}/{f:04d}.png'; bpy.ops.render.render(write_still=True); print('F',f,round(time.time()-t,1),flush=True)
    else: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(sys.argv[1]),compress=True); print('saved',os.path.getsize(sys.argv[1])//1000,'kB')
