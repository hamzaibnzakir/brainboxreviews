"""captions.txt -> c4_mo.json: motion films at 08:00, 17:00 and 20:00, from 26 December 20:00. voice=1 in a line: a computer voice speaks, so the AI label stays on"""
import json,datetime
L=["We're a brand new startup. We read every comment, fix what you tell us, and build what you ask for.","Our free plan has unlimited reviews, Q&A, replies and every widget. Search BrainBox Reviews in the Shopify App Store.","We're BrainBox Reviews, a new review app for Shopify. The free plan is a real free plan.","Something annoys you about your review app? Tell us. That's how we decide what to build next.","Search BrainBox Reviews in the Shopify App Store. Try it next to the app you have now.","New app, small team, real people in the comments."]
T=["#shopify #ecommerce #motiondesign #onlinestore #smallbusiness","#shopify #shopifystore #ecommercetips #3danimation #smallbusinessowner","#shopifyapps #shopify #motiongraphics #ecom #productreviews"]
SL=[8,17,20]; d0=datetime.datetime(2026,12,26); J={}; t=d0
def slot(i): i+=2; return d0+datetime.timedelta(days=i//3,hours=SL[i%3])
for i,l in enumerate(x for x in open('captions.txt') if x.strip()):
    n,c,*r=[x.strip() for x in l.split('|')]; o=dict(q.split('=') for q in ' '.join(r).split()); t=slot(i); J[n]=dict(ai=o.get('voice')=='1',at=t.strftime('%Y-%m-%dT%H:%M:%S'),cover=int(o.get('cover',1500)),tt=c+' '+T[i%3],ig=c+'\n\n'+L[i%6]+'\n\n'+T[(i+1)%3])
json.dump(J,open('c4_mo.json','w'),indent=1,ensure_ascii=False); print(len(J),'films, last at',t)
