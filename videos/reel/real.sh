# real.sh NAMES: frames out of finished videos, 10 per video
i=0; L=""; for n in "$@"; do d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $n/$n.mp4); ffmpeg -nostdin -v error -y -i $n/$n.mp4 -vf "fps=14/$d,scale=170:-1,tile=14x1" -frames:v 1 sheets/r_$n.png; L="$L sheets/r_$n.png"; done
python3 - $L <<'P'
import sys
from PIL import Image
I=[Image.open(f) for f in sys.argv[1:]];s=Image.new('RGB',(max(i.width for i in I),sum(i.height+6 for i in I)));y=0
for i in I: s.paste(i,(0,y)); y+=i.height+6
s.save('sheets/real.jpg',quality=85)
P
