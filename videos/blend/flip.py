"""FLIP: a loop of 192 frames. A wall of little tiles turns over in waves: a star, words, stars, words. python flip.py ... 'FREE|PLAN' 'NO|CARD'"""
from lib3d import *
import lib3d; lib3d.NF=N=192; W=2*math.pi; GX,GY=23,41; SZ=.36
F5={'A':'01110100011000111111100011000110001','B':'11110100011000111110100011000111110','C':'01111100001000010000100001000001111','D':'11110100011000110001100011000111110','E':'11111100001000011110100001000011111','F':'11111100001000011110100001000010000','G':'01111100001000010011100011000101111','H':'10001100011000111111100011000110001','I':'11111001000010000100001000010011111','K':'10001100101010011000101001001010001','L':'10000100001000010000100001000011111','M':'10001110111010110001100011000110001','N':'10001110011010110011100011000110001','O':'01110100011000110001100011000101110','P':'11110100011000111110100001000010000','R':'11110100011000111110101001001010001','S':'01111100001000001110000010000111110','T':'11111001000010000100001000010000100','U':'10001100011000110001100011000101110','V':'10001100011000110001010100101000100','W':'10001100011000110001101011101110001','X':'10001010100010000100001000101010001','Y':'10001100010101000100001000010000100',' ':'0'*35,'0':'01110100011001110101110011000101110'}
def words(ls):
    S=set(); y0=(GY+len(ls)*9-2)//2-1
    for r,l in enumerate(ls):
        x0=(GX-(len(l)*6-1))//2
        for i,c in enumerate(l):
            for k,b in enumerate(F5[c]):
                if b=='1': S.add((x0+i*6+k%5,y0-r*9-k//5))
    return S
def shape(ro,ri,cx=11,cy=20):
    P=star2(ro,ri); S=set()
    for x in range(GX):
        for y in range(GY):
            px,py=x-cx,y-cy; ins=False; j=9
            for i in range(10):
                if (P[i][1]>py)!=(P[j][1]>py) and px<(P[j][0]-P[i][0])*(py-P[i][1])/(P[j][1]-P[i][1])+P[i][0]: ins=not ins
                j=i
            if ins: S.add((x,y))
    return S
arg=[a for a in sys.argv if '|' in a] or ['FREE|PLAN','NO|CARD']; ST=[shape(11.6,5.4),words(arg[0].split('|')),shape(6,2.9)|shape(6,2.9,11,33)|shape(6,2.9,11,7),words(arg[-1].split('|'))]
studio((.004,.002,.02),(.05,.025,.17),(.16,.08,.5),(1.9,1.6,1.9),.8)
dk=pbr('dk',(.030,.014,.15),.0,.25,0,1); gold=pbr('gold',(1,.52,.05),.8,.2,.22,1); bk=pbr('bk',(.006,.003,.03),0,.6)
prim('box','wall',bk,(0,.35,0),(30,.1,30)); t=slab('t',outline(SZ-.035,SZ-.035,.06,4),.05,dk,gold,.012); me=t.data
for p in me.polygons: p.material_index=1 if p.normal.y>.5 else 0
t.location.y=-50; ORG=[(11,20),(0,40),(22,0),(11,0)]
for x in range(GX):
    for y in range(GY):
        o=add(bpy.data.objects.new(f'o{x}_{y}',me)); o.modifiers.new('b','BEVEL'); b=o.modifiers[0]; b.width=.012; b.segments=2; b.limit_method='ANGLE'; on=[(x,y) in q for q in ST]; X,Z=(x-11)*SZ,(y-20)*SZ; EV=[]
        for k in range(-1,6):   # state k stands from beat 4k; the change runs over the wall as a wave
            if on[(k-1)%4]!=on[k%4]: ox,oy=ORG[k%4]; EV.append(k*48+math.hypot(x-ox,y-oy)*.40-4)
        def fn(f): a=sum(back((f-s)/11,1.4) for s in EV if f>s); return {'loc':(X,-.34*abs(math.sin(math.pi*a)),Z),'rot':(math.pi*(a+(1 if on[2] else 0)),0,0)}
        bake(o,fn)
cam,tg=camera(38,2.8); bake(cam,lambda f:{'loc':(1.9*math.sin(W*f/N),-14.6+.7*math.cos(2*W*f/N),1.2*math.cos(W*f/N))}); bake(tg,lambda f:{'loc':(0,0,0)})
area('k',(-6,-8,7),(0,0,0),3,900,(1,.93,.85)); area('r',(7,-5,-5),(0,0,0),4,700,(.45,.28,1)); area('m',(0,-9,0),(0,0,0),6,160,(1,.95,1))
mv=bpy.data.lights.new('mv','POINT'); mv.energy=260; mv.color=(1,.75,.4); mv.shadow_soft_size=.4; mo=add(bpy.data.objects.new('mv',mv)); bake(mo,lambda f:{'loc':(3.4*math.sin(W*f/96),-2.2,5.5*math.cos(W*f/N))})
finish(N)
