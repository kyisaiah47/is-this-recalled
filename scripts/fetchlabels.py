import json,sys,glob,re,os,subprocess
from concurrent.futures import ThreadPoolExecutor
d,out=sys.argv[1:3]
os.makedirs(out,exist_ok=True);L=[];m=t=0
for f in sorted(glob.glob(d+'/r20*.json'),reverse=True):
    for r in json.load(open(f)):
        t+=1;m+=any((p.get('Model') or '').strip() for p in r['Products'])
        if r['RecallDate']<'2022':continue
        if not re.search(r'serial n|date code|lot (number|code)|batch|manufactur\w* date|date of manuf|prior to|on or before',r['Description'],re.I):continue
        for k,i in enumerate(r['Images']):
            if re.search(r'label|serial|date code|lot |batch|underside|rating|sticker|stamped|plate',i.get('Caption') or '',re.I):
                L.append((r['RecallNumber'],k,i['URL'],i['Caption']))
print('records',t,'with Model filled',m,'photos',len(L))
def g(x):
    p=f"{out}/{x[0]}_{x[1]}"+os.path.splitext(x[2].split('?')[0])[1].lower()
    if not os.path.exists(p):subprocess.run(['curl','-sfL','-m','30','-A','Mozilla/5.0','-o',p,x[2]])
    return p
with ThreadPoolExecutor(8) as e:P=list(e.map(g,L))
json.dump([dict(n=a[0],k=a[1],url=a[2],cap=a[3],file=os.path.basename(p)) for a,p in zip(L,P) if os.path.exists(p)],open(out+'/index.json','w'),indent=0)
print(sum(os.path.exists(p) for p in P))
