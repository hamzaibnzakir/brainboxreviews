"""Phone screen and floating cards from the live site -> tex/*.png, parts.json"""
from PIL import Image,ImageDraw,ImageFont; import json,sys,os
E=sys.argv[1]; F='../fonts/ins700.ttf'; v=Image.open(E+'/view1.png').convert('RGB'); os.makedirs('tex',exist_ok=True)
def rr(im,r):
    m=Image.new('L',(im.width*2,im.height*2),0); ImageDraw.Draw(m).rounded_rectangle((3,3,m.width-4,m.height-4),r*2,fill=255); im=im.convert('RGBA'); im.putalpha(m.resize(im.size,3)); return im
base=Image.new('RGB',(1176,2548),'white'); base.paste(v.crop((57,165,1233,165+2418)),(0,130)); d=ImageDraw.Draw(base); f=ImageFont.truetype(F,46)
P=dict(summary=((51,366,1126,1521),84),photo0=((51,1759,555,2401),84),photo1=((597,1759,1101,2401),84))
rr(v.crop((108,401,1183,1556)),84).save('tex/summary.png')
for i in (0,1,2): g=Image.open(f'{E}/gal{i}.png').convert('RGBA'); g=g.crop((0,0,504,642)); rr(Image.alpha_composite(Image.new('RGBA',g.size,'white'),g),84).save(f'tex/photo{i}.png')
for n,(b,r) in P.items(): d.rounded_rectangle((b[0],b[1],b[2],b[3]),r,fill='#efeaf7')
d.rectangle((0,0,1176,130),fill='white'); d.text((104,48),'9:41',fill='#111',font=f); d.rounded_rectangle((420,34,756,124),45,fill='#000'); d.rounded_rectangle((976,54,1056,92),11,outline='#111',width=4); d.rounded_rectangle((984,62,1040,84),5,fill='#111')
for i in range(4): d.rounded_rectangle((890+i*17,84-i*9,902+i*17,91),3,fill='#111')
base.save('tex/base.png'); n=0
while os.path.exists(f'{E}/card{n}.png'): c=Image.open(f'{E}/card{n}.png').convert('RGB'); rr(c.crop((3,3,c.width-3,c.height-3)),72).save(f'tex/card{n}.png'); n+=1
json.dump(P,open('parts.json','w')); print(n,'cards')
