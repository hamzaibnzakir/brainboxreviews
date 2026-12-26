"""scripts.txt -> specs.js"""
import re,json
O={}; cur=None
num=lambda v:float(v) if re.fullmatch(r'-?[\d.]+',v) else v
for ln in open('scripts.txt'):
    ln=ln.rstrip('\n')
    if not ln.strip(): continue
    if ln[0]=='#':
        w=ln[1:].split(); n=w[0]; k=dict(x.split('=',1) for x in w[1:]); sc=[]
        for s in k['sc'].split(','):
            p=s.split('@'); q=p[0].split('/'); o={}
            for z in q[1:]: a,b=z.split('~'); o[a]=num(b.replace('_',' '))
            sc.append([q[0],int(p[1]) if len(p)>1 else 0,o])
        m=k['mu'].split(':'); cur=O[n]=dict(sc=sc,len=int(k.get('len',40)),mu=dict(style=m[0],seed=int(m[1])),pun=[int(x) for x in k.get('pun','').split(',') if x],t=[],fine=[]); continue
    h,_,tx=ln.partition(' : '); w=h.split()
    if w[0]=='fine': a,b=map(float,w[1].split('-')); cur['fine'].append([a,b,tx.replace('&','&amp;')]); continue
    if w[0]=='end': cur['end']=float(w[1]); cur['mu']['quiet']=[]; o=dict(x.split('=',1) for x in w[2:]); 
    if w[0]=='end':
        if tx: o['p']=tx
        cur['t'].append([float(w[1]),cur['len'],'end',o]); continue
    a,b=map(float,w[0].split('-')); o={}
    for x in w[2:]:
        if '=' in x: k,v=x.split('=',1); o[k]=[float(q) for q in v.split(',')] if k=='at' else num(v)
        elif x=='plate': o['c']='plate'
        else: o['an']=x
    cur['t'].append([a,b,w[1],tx.split(';') if w[1]=='list' else tx,o])
open('specs.js','w').write('var SPECS = '+json.dumps(O,ensure_ascii=False,indent=0)+';\n'); print(len(O),'videos')
