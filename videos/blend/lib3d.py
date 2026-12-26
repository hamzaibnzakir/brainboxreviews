"""Shared parts of the 3D scenes. A scene does: from lib3d import * ... finish(FRAMES)  then: python scene.py out.blend | python scene.py still 1,2 outdir samples pct"""
import bpy,sys,math,json,random,os,re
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

def star2(ro,ri): return [(math.sin(k*math.pi/5)*(ro if k%2==0 else ri),math.cos(k*math.pi/5)*(ro if k%2==0 else ri)) for k in range(10)]
def rrect(w,h,r,n=8): return outline(w,h,r,n)
def mix(a,b,t): return a+(b-a)*t
def ease(t): t=max(0,min(1,t)); return t*t*(3-2*t)
def out(t): t=max(0,min(1,t)); return 1-(1-t)**4
def back(t,k=2.2): t=max(0,min(1,t))-1; return 1+(k+1)*t**3+k*t*t
NF=96
def bake(o,fn,a=-1,b=None):
    """o follows fn(frame) -> dict(loc,rot,s,hide); one key a frame, so a loop closes exactly"""
    ip('LINEAR'); last=None
    for f in range(a,(NF if b is None else b)+1):
        d=fn(f); key(o,f,d.get('loc'),d.get('rot'),d.get('s'))
        if 'hide' in d and d['hide']!=last:
            for c in ([o]+(list(o.children_recursive) if d.get('deep') else [])): c.hide_render=d['hide']; c.keyframe_insert('hide_render',frame=f)
            last=d['hide']
    ip('BEZIER')
def prim(kind,name,m,loc=(0,0,0),scale=(1,1,1),rot=(0,0,0),bev=0,parent=None,**k):
    import bmesh; bm=bmesh.new()
    if kind=='box': bmesh.ops.create_cube(bm,size=1)
    elif kind=='cyl': bmesh.ops.create_cone(bm,cap_ends=True,segments=k.get('seg',64),radius1=k.get('r1',.5),radius2=k.get('r2',.5),depth=1)
    elif kind=='ball': bmesh.ops.create_uvsphere(bm,u_segments=48,v_segments=24,radius=.5)
    bmesh.ops.scale(bm,verts=bm.verts,vec=scale); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m); o=add(bpy.data.objects.new(name,me),parent); o.location=loc; o.rotation_euler=rot
    for p in me.polygons: p.use_smooth=True
    if kind=='ball': return o
    b=o.modifiers.new('b','BEVEL'); b.width=bev or .001; b.segments=4 if bev else 1; b.limit_method='ANGLE'; b.angle_limit=.7; b.harden_normals=True; return o
def torus(name,R0,r,m,loc=(0,0,0),rot=(0,0,0),parent=None,n=96):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=5; s=c.splines.new('POLY'); s.points.add(n-1); s.use_cyclic_u=True
    for i in range(n): a=2*math.pi*i/n; s.points[i].co=(R0*math.cos(a),R0*math.sin(a),0,1)
    c.materials.append(m); o=add(bpy.data.objects.new(name,c),parent); o.location=loc; o.rotation_euler=rot; return o
def area(n,loc,tgt,size,e,col=(1,1,1),refl=False): l=bpy.data.lights.new(n,'AREA'); l.size=size; l.energy=e; l.color=col; o=add(bpy.data.objects.new(n,l)); o.location=loc; o.rotation_euler=(V(tgt)-V(loc)).to_track_quat('-Z','Y').to_euler(); o.visible_glossy=refl; return l
def studio(cam,lo,hi,strip,k=1.,at=.66):
    """soft light from all sides with one bright band for the shine; the camera sees the flat colour cam"""
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; N=w.node_tree.nodes; L=w.node_tree.links; N.clear(); g=N.new('ShaderNodeTexCoord'); sep=N.new('ShaderNodeSeparateXYZ'); cr=N.new('ShaderNodeValToRGB'); bg=N.new('ShaderNodeBackground'); b2=N.new('ShaderNodeBackground'); mx=N.new('ShaderNodeMixShader'); lp=N.new('ShaderNodeLightPath'); o=N.new('ShaderNodeOutputWorld')
    L.new(g.outputs['Generated'],sep.inputs[0]); mr=N.new('ShaderNodeMapRange'); mr.inputs[1].default_value=-1; mr.inputs[2].default_value=1; L.new(sep.outputs[2],mr.inputs[0]); L.new(mr.outputs[0],cr.inputs[0]); L.new(cr.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=k; b2.inputs[0].default_value=(*cam,1); L.new(lp.outputs['Is Camera Ray'],mx.inputs[0]); L.new(bg.outputs[0],mx.inputs[1]); L.new(b2.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],o.inputs[0])
    E=cr.color_ramp.elements; E[0].color=(*lo,1); E[1].color=(*hi,1)
    for p,c in ((at-.13,lo),(at-.03,strip),(at+.05,strip),(at+.14,hi)): q=E.new(p); q.color=(*c,1)
def floor(col,rough=.35,coat=.4,z=0): return prim('box','floor',pbr('floor',col,0,rough,0,coat),(0,0,z-.5),(200,200,1))
def backdrop(col,z=0,y=7,r=6,rough=.5,coat=.25):
    P=[(-40,0)]+[(y-r+r*math.sin(a*math.pi/40),r-r*math.cos(a*math.pi/40)) for a in range(21)]+[(y,60)]; me=bpy.data.meshes.new('bd'); me.from_pydata([(x,p,q+z) for p,q in P for x in (-90,90)],[],[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(P)-1)]); me.materials.append(pbr('bd',col,0,rough,0,coat)); [setattr(p,'use_smooth',True) for p in me.polygons]; return add(bpy.data.objects.new('bd',me))
def camera(lens=40,fstop=None):
    c=bpy.data.cameras.new('cam'); c.lens=lens; c.sensor_fit='VERTICAL'; c.sensor_height=36; o=add(bpy.data.objects.new('cam',c)); sc.camera=o; t=empty('tg'); k=o.constraints.new('TRACK_TO'); k.target=t; k.track_axis='TRACK_NEGATIVE_Z'; k.up_axis='UP_Y'
    if fstop: c.dof.use_dof=True; c.dof.focus_object=t; c.dof.aperture_fstop=fstop
    return o,t
LOGO=re.search(r"def bub\(\):.*?(?=\nlogo=)",open(H+'/dive.py').read(),re.S).group(0); exec(LOGO)
def logo3(vio,face,parent=None):
    g=empty('logo',parent); b=slab('bubble',bub()[::-1],.42,vio,vio,.07,parent=g); b.location.y=-.21; s=slab('lstar',star2(.56,.25),.16,face,face,.02,parent=g); s.location=(0,-.33,.06); return g
def mask(n):
    """python scene.py mask OUTDIR [pct]: only the shape of the things, white with alpha, so words can stand behind them"""
    for o in list(bpy.data.objects):
        if o.name in ('floor','bd') or o.type=='LIGHT' or o.name.startswith(('fb','d')) and o.name[1:].lstrip('b').isdigit(): bpy.data.objects.remove(o)
    m,N,L=mat('mask'); e=N.new('ShaderNodeEmission'); q=N.new('ShaderNodeOutputMaterial'); L.new(e.outputs[0],q.inputs[0]); sc.view_layers[0].material_override=m; r=sc.render; r.engine='CYCLES'; c=sc.cycles; c.samples=10; c.use_denoising=False; c.max_bounces=0; c.use_adaptive_sampling=False; r.film_transparent=True; r.use_motion_blur=True; r.motion_blur_shutter=.45; r.fps=30; r.resolution_x=1080; r.resolution_y=1920; r.resolution_percentage=int(sys.argv[3]) if len(sys.argv)>3 else 50; r.image_settings.color_mode='RGBA'; r.use_persistent_data=True; os.makedirs(sys.argv[2],exist_ok=True)
    import time; t=time.time()
    for f in range(n): sc.frame_set(f); r.filepath=f'{sys.argv[2]}/m_{f:04d}.png'; bpy.ops.render.render(write_still=True)
    print('MASK',n,round(time.time()-t),'s',flush=True)
def finish(n,transparent=False):
    if len(sys.argv)>2 and sys.argv[1]=='mask': return mask(n)
    sc.frame_start=0; sc.frame_end=n-1; sc.render.fps=30; sc.render.resolution_x=1080; sc.render.resolution_y=1920; sc.render.film_transparent=transparent; sc.view_settings.view_transform='Standard'; sc.render.image_settings.color_mode='RGBA'; sc.render.image_settings.color_depth='8'
    sc.render.use_motion_blur=True; sc.render.motion_blur_shutter=.45
    sc.render.engine='CYCLES'; cy=sc.cycles; cy.samples=28; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.06; cy.use_denoising=True; cy.max_bounces=4; cy.diffuse_bounces=2; cy.glossy_bounces=2; cy.transmission_bounces=2; cy.transparent_max_bounces=6; cy.caustics_reflective=False; cy.caustics_refractive=False; cy.sample_clamp_indirect=6; sc.render.use_persistent_data=True
    if 1:
        if sys.argv[1]=='still':
            sc.render.engine='CYCLES'; sc.cycles.samples=int(sys.argv[4]) if len(sys.argv)>4 else 10; sc.cycles.use_denoising=True; sc.cycles.max_bounces=3; sc.render.resolution_percentage=int(sys.argv[5]) if len(sys.argv)>5 else 25; os.makedirs(sys.argv[3],exist_ok=True); sc.render.use_motion_blur=False
            import time
            for f in [int(x) for x in sys.argv[2].split(',')]: t=time.time(); sc.frame_set(f); sc.render.filepath=f'{sys.argv[3]}/{f:04d}.png'; bpy.ops.render.render(write_still=True); print('F',f,round(time.time()-t,1),flush=True)
        else: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(sys.argv[1]),compress=True); print('saved',os.path.getsize(sys.argv[1])//1000,'kB')
