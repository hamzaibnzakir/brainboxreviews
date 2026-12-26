"""factory.py VOICE_OUT_DIR: renders every story whose voice is ready, one after another, until all are done. A line the voice got wrong ("weak" in all.log) waits for redo."""
import filecmp,os,sys,time,json,re,shutil,subprocess,glob
V=sys.argv[1]; H=os.path.dirname(os.path.abspath(__file__)); os.chdir(H)
N=sorted(os.path.basename(f)[:-5] for f in glob.glob('voice/b*.json')); batch={n:next(b for b in ('batch1.txt','batch2.txt','batch3.txt') if '=== '+n+' ' in open(b).read()) for n in N}
while True:
    log=open(V+'/../all.log').read(); ready=set(re.findall(r'^DONE (\w+)',log,re.M)); did=0
    fine=set(json.load(open('fine.json'))) if os.path.exists('fine.json') else set(); hold=set(re.findall(r'^  weak (\w+)',log,re.M))-fine
    for n in N:
        w=f'{V}/{n}/voice24.wav'
        if n not in ready or n in hold or not os.path.exists(w): continue
        if os.path.exists(f'{n}/{n}.mp4') and os.path.exists(n+'/voice24.wav') and filecmp.cmp(w,n+'/voice24.wav',shallow=False) and filecmp.cmp(f'{V}/{n}/lines.json',n+'/lines.json',shallow=False): continue
        shutil.copy(w,n+'/voice24.wav'); shutil.copy(f'{V}/{n}/lines.json',n+'/lines.json'); subprocess.run([sys.executable,'mk.py',batch[n]],stdout=subprocess.DEVNULL)
        os.path.exists(f'{n}/{n}.mp4') and os.remove(f'{n}/{n}.mp4'); t=time.time(); r=subprocess.run([sys.executable,'render.py',n],capture_output=True,text=True); ok=os.path.exists(f'{n}/{n}.mp4') and r.returncode==0
        l=subprocess.run(f'ffmpeg -nostdin -hide_banner -i {n}/{n}.mp4 -af ebur128=peak=true -f null - 2>&1 | tail -14 | grep -E "I:|Peak:" | tr -s " " | tr "\n" " "',shell=True,capture_output=True,text=True).stdout if ok else r.stderr[-300:]
        for f in glob.glob(f'{n}/f/*.jpg'): os.remove(f)
        print(n,'OK' if ok else 'FAIL',round(time.time()-t),'s',l,[x for x in r.stdout.splitlines() if 'PAGE' in x or 'LOG' in x or 'voice' in x][:3],flush=True); did=1; break
    if not did:
        if len([n for n in N if os.path.exists(f'{n}/{n}.mp4')])+len([n for n in hold if not os.path.exists(f'{n}/{n}.mp4')])>=len(N) and 'ALL' in log: break
        time.sleep(15)
print('EVERYTHING RENDERED')
