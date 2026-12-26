"""python genb.py [NAME ...] on Synteq (~/voice/bbr): reads in/NAME.json, speaks every line with the local voice (Chatterbox-Nano + ref_leo.wav, free, no limit) -> out/NAME/NN.wav, voice24.wav, lines.json. redo.json {"NAME":[line,...]} makes only those again."""
import os; pass
import sys,time,json,re,glob,torch,numpy as np,soundfile as sf,librosa; torch.set_num_threads(2); pass; import warnings; warnings.filterwarnings("ignore"); import tqdm
from chatterbox.tts_turbo import ChatterboxTurboTTS; m=ChatterboxTurboTTS.from_pretrained(device="cpu",nano=True); R=m.sr; m.prepare_conditionals("ref_leo.wav"); ve=m.ve
emb=lambda y: ve.embeds_from_wavs([librosa.resample(y,orig_sr=R,target_sr=16000)],sample_rate=16000,as_spk=True); ref=emb(librosa.load("ref_leo.wav",sr=R)[0]); sim=lambda y:(lambda e:float(np.dot(ref,e)/np.linalg.norm(ref)/np.linalg.norm(e)))(emb(y))
from faster_whisper import WhisperModel; W=WhisperModel('base.en',device='cpu',compute_type='int8',cpu_threads=2); import difflib
norm=lambda t:[w for w in re.sub(r'[^a-z0-9 ]',' ',re.sub(r'\[\w+\]','',t.lower())).split() if w not in('a','and','one','dollars')]
from num2words import num2words
def nw(t):
    t=re.sub(r'\$([\d,.]+\d)',r'\1 dollar',t); t=re.sub(r'(\d),(\d{3})',r'\1\2',t); t=t.replace('%',' percent')
    return re.sub(r'\d+(\.\d+)?',lambda m:' '+num2words(float(m.group()) if '.' in m.group() else int(m.group())).replace('-',' ').replace(' and ',' ')+' ',t)
def heard(y): return nw(' '.join(x.text for x in W.transcribe(librosa.resample(y,orig_sr=R,target_sr=16000),beam_size=2,language='en')[0]))
def okw(t,y): a,b=''.join(norm(t)) or 'x',''.join(norm(heard(y))) or 'x'; return difflib.SequenceMatcher(None,a,b).ratio()
def slow(y,cps):
    k=min(1.14,cps/17.5)
    if k<1.03: return y
    import subprocess; p=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(R),'-ac','1','-i','-','-af',f'atempo={1/k:.4f}','-f','f32le','-'],input=y.astype(np.float32).tobytes(),stdout=subprocess.PIPE); return np.frombuffer(p.stdout,np.float32).copy()
redo=json.load(open("redo.json")) if os.path.exists("redo.json") else {}
def clean(t): t=re.sub(r'["\u201c\u201d]','',t).replace('\u2026',',').replace('?!','?').replace('???','?').replace('--',','); t=re.sub(r',+',',',t); t=re.sub(r"([.!?])'",r"\1",t); return t.strip()
def gen(t,tries):
    best=None; words=re.sub(r'\[\w+\]','',t).strip()
    for k in range(tries):
        y=m.generate(t,temperature=.75+.05*k).squeeze().cpu().numpy(); y,_=librosa.effects.trim(y,top_db=36); d=len(y)/R; cps=len(words)/max(d-.6*t.count('['),.1); s=sim(y) if d>1.1 else .85; h=okw(t,y); ok=((8<cps<22) if len(words)>14 else d<2.6) and h>.8; sc=s+h+(0 if ok else -.3)
        if best is None or sc>best[0]: best=(sc,y,s,cps,h)
        if ok and s>.78: break
    return best
N=sys.argv[1:] or sorted(os.path.basename(f)[:-5] for f in glob.glob("in/*.json")); T0=time.time(); tot=0
for n in N:
    J=json.load(open(f"in/{n}.json")); os.makedirs(f"out/{n}",exist_ok=True); out=[]; pos=0; L=[]; rd=set(redo.get(n,[])); new=0
    for i,l in enumerate(J):
        w=f"out/{n}/{i:02d}.wav"; tx=f"out/{n}/{i:02d}.txt"; t=clean(l["say"])
        if os.path.exists(w) and i not in rd and os.path.exists(tx) and open(tx).read()==t: y=sf.read(w,dtype="float32")[0]
        else:
            sc,y,s,cps,h=gen(t,5 if i in rd else 3); new+=1; y=slow(y,cps) if len(t)>14 else y; r=np.sqrt(np.mean(y[np.abs(y)>.01]**2)) if np.any(np.abs(y)>.01) else 1; y=np.clip(y*(.12/r),-.97,.97).astype(np.float32); sf.write(w,y,R); open(tx,"w").write(t)
            if h<.8 or s<.72: print('  weak',n,i,round(s,2),round(cps,1),round(h,2),t,'|',heard(y),flush=True)
        q=int(.01*R); y=y.copy(); y[:q]*=np.linspace(0,1,q); y[-q:]*=np.linspace(1,0,q); g=np.zeros(int(l["gap"]*R),np.float32)
        L.append(dict(text=l["text"],start=round(pos/R,3),end=round((pos+len(y))/R,3))); out+=[y,g]; pos+=len(y)+len(g)
    A=np.concatenate(out); sf.write(f"out/{n}/voice24.wav",A,R); json.dump(L,open(f"out/{n}/lines.json","w")); tot+=len(A)/R; print("DONE",n,round(len(A)/R,1),"s","new",new,"total",round(tot/60,1),"min after",round((time.time()-T0)/60,1),flush=True)
    if int(open('/proc/self/statm').read().split()[1])*4096>4.0e9: print('restarting to free memory',flush=True); os._exit(3)
print("ALL",flush=True)
