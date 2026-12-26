"""V/NAME/lines.json -> voices.js (length of every spoken line)"""
import json,os,glob
O={}
for f in sorted(glob.glob('V/w*/lines.json')): O[f.split('/')[1]]=[dict(d=round(l['end']-l['start'],3)) for l in json.load(open(f))]
open('voices.js','w').write('var VOICES = '+json.dumps(O)+';\n'); print({k:round(sum(x['d'] for x in v),1) for k,v in O.items()})
