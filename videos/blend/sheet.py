import sys,glob
from PIL import Image,ImageDraw,ImageFilter,ImageChops
D,out=sys.argv[1],sys.argv[2]; c=int(sys.argv[3]) if len(sys.argv)>3 else 10; F=sorted(glob.glob(D+'/*.png')); I=[]
for f in F:
    a=Image.open(f).convert('RGBA'); w,h=a.size; bg=Image.radial_gradient('L').resize((w*2,h*2)).crop((w//2,h//2,w//2+w,h//2+h)); b=Image.composite(Image.new('RGB',(w,h),(6,3,20)),Image.new('RGB',(w,h),(62,30,150)),bg.point(lambda v:min(255,int(v*1.9)))); b.paste(a,(0,0),a)
    g=b.filter(ImageFilter.GaussianBlur(w/28)).point(lambda v:max(0,v-90)); b=ImageChops.screen(b,g); d=ImageDraw.Draw(b); d.text((4,4),f[-8:-4],fill='#0f0'); I.append(b)
w,h=I[0].size; s=Image.new('RGB',(c*(w+4),((len(I)+c-1)//c)*(h+4))); [s.paste(i,(k%c*(w+4),k//c*(h+4))) for k,i in enumerate(I)]; s.save(out,quality=88); print(s.size)
