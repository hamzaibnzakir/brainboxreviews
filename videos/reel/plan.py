"""plan.py: posting order and captions -> c4_new.json (copied into /root/zernio/c4_jobs.json on the VPS) and c4_go order"""
import json,re,datetime,os
O="b12 b14 b02 b07 b01 b08 b05 b16 b03 b47 b13 b25 b20 b11 b10 b23 b46 b04 b18 b34 b15 b26 b21 b28 b51 b32 b33 b22 b59 b19 b48 b36 b09 b27 b57 b24 b49 b52 b06 b29 b40 b44 b17 b39 b35 b43 b31 b37 b30 b65 b58 b38 b62 b50 b41 b53 b45 b61 b54 b64 b66 b56 b60 b63 b42 b67 b55 b68".split()
assert len(O)==68==len(set(O))
cap={}
for b in '123':
    n=None
    for l in open(f'batch{b}.txt'):
        m=re.match(r'=== (\w+)',l); n=m.group(1) if m else n
        if l.startswith('#cap '): cap[n]=l[5:].strip()
L=["We're a brand new startup. We read every comment, fix what you tell us, and build what you ask for.","Our free plan has unlimited reviews, Q&A, replies and every widget. Search BrainBox Reviews in the Shopify App Store.","We're BrainBox Reviews, a new review app for Shopify. The free plan is a real free plan.","Something annoys you about your review app? Tell us. That's how we decide what to build next.","Search BrainBox Reviews in the Shopify App Store. Try it next to the app you have now.","New app, small team, real people in the comments."]
T=["#shopify #ecommerce #shopifytips #onlinestore #smallbusiness","#shopify #shopifystore #ecommercetips #smallbusinessowner #onlinebusiness","#shopifyapps #shopify #ecom #smallbusiness #productreviews"]
t=datetime.datetime(2026,12,29,2); J={}
for i,n in enumerate(O):
    ls=json.load(open(f'{n}/lines.json')); J[n]=dict(at=t.strftime('%Y-%m-%dT%H:%M:%S'),cover=int(max(600,(ls[0]['end']-.05)*1000)),tt=cap[n]+' '+T[i%3],ig=cap[n]+'\n\n'+L[i%6]+'\n\n'+T[(i+1)%3]); t+=datetime.timedelta(hours=12)
json.dump(J,open('c4_new.json','w'),indent=1,ensure_ascii=False); open('c4_order.txt','w').write('\n'.join(O)); print(len(J),J[O[-1]]['at'],J['b12'])
