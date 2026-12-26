"""Cuts the real app screen into the phone picture and the parts that lift off it -> tex/*.png + parts.json"""
from PIL import Image,ImageDraw,ImageFont; import json
S=4; rv=Image.open('../ui/rv.png').convert('RGB'); st=Image.open('../ui/store.png').convert('RGB'); F='../fonts/ins700.ttf'
def rr(im,r):
    m=Image.new('L',(im.width*2,im.height*2),0); ImageDraw.Draw(m).rounded_rectangle((0,0,m.width-1,m.height-1),r*2,fill=255); im=im.convert('RGBA'); im.putalpha(m.resize(im.size,3)); return im
base=rv.crop((0,0,1080,2340)).copy(); d=ImageDraw.Draw(base)
P={}   # name: box on the screen, corner radius
P['card']=((50,264,1030,1625),30); P['button']=((97,1455,983,1569),20)
for i,x in enumerate((50,385,720)): P[f'photo{i}']=((x,1776,x+310,2086),16)
for i,(a,b) in enumerate(((50,168),(188,325),(345,488),(508,645),(665,805),(825,958))): P[f'chip{i}']=((a,2166,b,2276),55)
P['title']=((40,130,745,215),0)
for n,(b,r) in P.items():
    c=rv.crop(b)
    if n=='card': ImageDraw.Draw(c).rectangle((40,1180,940,1312),fill=(250,250,250))
    c=rr(c,r) if r else c.convert('RGBA')
    if n=='title': c.putalpha(c.convert('L').point(lambda v:0 if v>250 else min(255,(255-v)*3)))
    c.save(f'tex/{n}.png')
for n,(b,r) in P.items(): d.rectangle((b[0]-26,b[1]-16,b[2]+26,b[3]+(70 if n=='card' else 16)),fill='white')
d.rectangle((0,1600,1080,1690),fill='white'); d.text((50,1692),'Customer photos & videos',fill='#1a1a1a',font=ImageFont.truetype(F,39)) if 0 else base.paste(rv.crop((40,1690,560,1750)),(40,1690))
d.rectangle((0,0,1080,118),fill='white'); f=ImageFont.truetype(F,42); d.text((92,40),'9:41',fill='#111',font=f); d.rounded_rectangle((390,30,690,112),41,fill='#000'); d.rounded_rectangle((900,48,972,82),10,outline='#111',width=4); d.rounded_rectangle((907,55,958,75),5,fill='#111'); d.rounded_rectangle((975,59,980,71),2,fill='#111')
for i in range(4): d.rounded_rectangle((820+i*16,76-i*8,831+i*16,82),3,fill='#111')
base.save('tex/base.png')
rc=st.crop((50,3300+954,1030,3300+1770)); dd=ImageDraw.Draw(rc); dd.rectangle((165,695,400,745),fill=(250,250,250)); dd.text((172,697),'Sample review',fill='#1a1a1a',font=ImageFont.truetype(F,33)); rr(rc,28).save('tex/review.png')
json.dump({k:dict(box=v[0],r=v[1]) for k,v in P.items()},open('parts.json','w'),indent=0); print('ok',base.size,rc.size)
