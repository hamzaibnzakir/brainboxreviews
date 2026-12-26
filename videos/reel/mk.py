"""mk.py batch.txt [voice dir]: turns every "=== NAME | options" story into NAME.html (and v/NAME.txt with what the voice says).
Line:  spoken text with *yellow* !red! words, word{how it is said}, [sigh] [chuckle] [laugh] [gasp] for the voice, ~0.4 = pause   || photo=x or bg=paper;  what: values;  ...
"""
import re,sys,json,os
mark=[l for l in open('../../landing/index.html') if 'id="mark"' in l][0].strip(); H=os.path.dirname(os.path.abspath(__file__))
def parse(f):
    S=[]; cur=None
    for raw in open(f):
        r=raw.rstrip('\n')
        if not r.strip() or r.startswith('//'): continue
        if r.startswith('=== '):
            a=r[4:].split('|'); o={}
            for kv in (a[1].split(',') if len(a)>1 else []):
                if '=' in kv: k,v=kv.strip().split('=',1); o[k]=int(v) if v.isdigit() else v
            cur=dict(n=a[0].strip(),o=o,l=[],foot='A free plan that\'s <b>actually free</b>.<br>And we read every comment.',cap=''); S.append(cur); o.setdefault('seed',len(S)+3); o.setdefault('pal',len(S)%6); continue
        if r.startswith('#cap '): cur['cap']=r[5:]; continue
        if r.startswith('#foot '): cur['foot']=r[6:]; continue
        sp,_,vis=r.partition('||'); m=re.search(r'~([\d.]+)\s*$',sp.strip()); g=float(m.group(1)) if m else .3; sp=re.sub(r'~[\d.]+\s*$','',sp.strip()).strip()
        W=[]; say=[]
        for w in sp.split():
            if re.fullmatch(r'\[\w+\]',w): say.append(w); continue
            m=re.match(r'^(.*?)\{(.*?)\}(.*)$',w); shown,said=(m.group(1)+m.group(3),m.group(2).replace('_',' ')+m.group(3)) if m else (w,w)
            c=''
            if re.match(r'^\*.*\*\W*$',shown): c='y'
            elif re.match(r'^!.*!\W*$',shown): c='r'
            clean=lambda x: re.sub(r'^[*!](.*)[*!](\W*)$',r'\1\2',x); W.append([clean(shown),c]); say.append(re.sub(r'^\*|\*(?=\W*$)','',clean(said)) )
        L=dict(w=W,x=[],say=' '.join(say),gap=g)
        for part in [x.strip() for x in vis.split(';') if x.strip()]:
            if re.match(r'^(photo|bg|in|hit|sfx)=',part): k,v=part.split('=',1); L[k]=int(v) if k=='hit' else v
            elif part in ('slam','mid','drop','mute','end'): L[part]=1
            else: k,_,v=part.partition(':'); L['x'].append([k.strip(),v.strip()])
        cur['l'].append(L)
    return S
if __name__=='__main__':
    S=parse(sys.argv[1]); V=sys.argv[2] if len(sys.argv)>2 else H+'/voice'; os.makedirs(V,exist_ok=True); bad=0
    F=open(H+'/auto.js').read(); known=set(re.findall(r'^    (\w+): function',F,re.M)); ph={f[:-4] for f in os.listdir(H+'/../tall')}
    for s in S:
        open(f"{V}/{s['n']}.json",'w').write(json.dumps([dict(say=l['say'],gap=l['gap'],text=' '.join(w[0] for w in l['w'])) for l in s['l']]))
        for l in s['l']:
            for x in l['x']:
                if x[0] not in known: print(s['n'],'unknown',x[0]); bad+=1
                if x[0] in('ph','shop'):
                    for q in x[1].split('/'):
                        if q.split('|')[0] not in ph: print(s['n'],'no photo',q); bad+=1
            if l.get('photo') and l['photo'] not in ph: print(s['n'],'no photo',l['photo']); bad+=1
        lj=f"{H}/{s['n']}/lines.json"
        if os.path.exists(lj):
            LN=json.load(open(lj)); sp=dict(o=s['o'],foot=s['foot'],l=[{k:v for k,v in l.items() if k not in('say','gap')} for l in s['l']])
            open(f"{H}/{s['n']}.html",'w').write(f'''<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="reel.css"><svg width="0" height="0" style="position:absolute"><defs id="defs">{mark}</defs></svg><div id="st"></div>
<script>window.VO=.1;window.LINES={json.dumps(LN)};window.SPEC={json.dumps(sp)};</script><script src="reel.js"></script><script src="kit.js"></script><script>document.fonts.load("800 100px Bri").then(function(){{return document.fonts.load("700 40px Ins")}}).then(function(){{var s=document.createElement("script");s.src="auto.js";s.onload=function(){{brand();window.__shot=function(){{}}}};document.body.appendChild(s)}});</script>''')
    ch=sum(len(l['say']) for s in S for l in s['l']); print(len(S),'stories',ch,'characters, about',round(ch/14.5/60,1),'min of voice','PROBLEMS' if bad else 'ok',bad)
