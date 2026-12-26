python3 stills.py "$@"; python3 - "$@" <<'P'
import sys
from PIL import Image
I=[Image.open(f'sheets/{n}.jpg') for n in sys.argv[1:]];W=max(i.width for i in I);s=Image.new('RGB',(W,sum(i.height+8 for i in I)));y=0
for i in I: s.paste(i,(0,y)); y+=i.height+8
s.save('sheets/m_'+sys.argv[1]+'.jpg',quality=85)
P
