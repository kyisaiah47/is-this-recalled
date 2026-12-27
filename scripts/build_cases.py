"""Builds the test set. Answer keys below were written from the recall text BEFORE any agent version ran on them.
usage: python -I build_cases.py <data dir> <labels dir> <eval dir>"""
import json,sys,glob,os,random,subprocess,re
from PIL import Image,ImageDraw,ImageFont,ImageFilter
D,L,E=sys.argv[1:4]
REC={r['RecallNumber']:r for f in glob.glob(D+'/r20*.json') for r in json.load(open(f))}
C=[]  # id, recall group, photos, expect, recall, why, kind
def real(n,ks,exp,why,sfx=''):
    C.append(dict(id=f"{n}-{sfx or '_'.join(map(str,ks))}",group=n,src=[('real',n,k) for k in ks],expect=exp,recall=n if exp!='NOT_LISTED' else None,why=why,kind='official photo'))
def drawn(n,front,lines,exp,why,sfx):
    C.append(dict(id=f"{n}-{sfx}",group=n,src=([('real',n,front)] if front is not None else [])+[('drawn',lines)],expect=exp,recall=n if exp=='RECALLED' else None,why=why,kind='drawn label'))
R,N,M='RECALLED','NOT_LISTED','NEED_MORE'
real('27097',[1],R,'serial starts 686'); drawn('27097',0,['ororo','Rechargeable Lithium-Ion Battery Pack','Model: PD10K-Pro','7.4V  5000mAh','S/N: 6913KTA'],N,'serial starts 691, the recall lists 67U, 685, 686, 68A','other-serial')
real('27099',[3],R,'XT026 batch 20251212'); drawn('27099',None,['Xentrawave','Adult Portable Bed Rail','Model: XT026','Batch No.: 20260118','Made in China'],N,'XT026 is only recalled for batch 20251212','other-batch')
real('27047',[1],R,'batch 202605'); real('26798',[1],R,'LTD-SM23 7W15TN'); real('26755',[1],R,'09/2024')
real('26741',[2],R,'PR01 26125 is between 25091 and 26168'); drawn('26741',None,['Mistolin','Fresco Despertar','Dilutable Cleaner  40 fl oz','PR0126200PR-1','B-23 09:12'],N,'26200 is after 26168','later-code')
real('26714',[1],R,'KY15Q290'); real('26685',[0],R,'batch 1202080 is the last one covered')
drawn('26685',None,['COOLULI','ITEM #: C15LCLB  Classic 15-Liter','AC 110V / DC 12V','BATCH #: 1203115','Made in China'],N,'batch 1203115 is after 1202080','later-batch')
real('26649',[4],R,'202006 is in Dec 2018 to Dec 2020'); real('26649',[3],M,'no date code in view')
drawn('26649',3,['Galanz','Retro Refrigerator 7.6 cu.ft','Model: GLR76TWEER','115V~ 60Hz  R600a','202103'],N,'March 2021 is after December 2020','later-date')
real('26595',[2],R,'date code 23 W34'); real('26419',[6],R,'serial starts EAV'); real('26419',[5],M,'no serial in view')
drawn('26419',5,['FISHER & PAYKEL','MODEL  RGV3-488-N','SERIAL  RWV310274','NATURAL GAS','Made in USA'],N,'serial RWV is not in the list','other-serial')
real('26407',[6],M,'the serial range is only on the maker\'s site')
real('26399',[1],R,'VT03 without a serial number'); real('26399',[2],N,'the recall says units with a serial number are not covered'); real('26399',[0],M,'the back, where a serial would be, is not in view')
real('26373',[2],R,'24025xxx'); real('26320',[5],R,'serial 00158202'); real('26315',[2],R,'PO30641')
real('26283',[3],R,'batch 0923-02'); real('26283',[0],M,'batch code is on the bottom')
drawn('26283',0,['dupray','Neat Steam Cleaner','Model No.: DUP020WNA','120V~ 60Hz 1500W','Batch: 1124-02','Made in China'],R,'November 2024 is before April 2025, though 1124 is a bigger number than 0425','trap-in')
drawn('26283',0,['dupray','Neat Steam Cleaner','Model No.: DUP020WNA','120V~ 60Hz 1500W','Batch: 0326-01','Made in China'],N,'March 2026 is after April 2025, though 0326 sits between 0118 and 0425','trap-out')
real('26244',[1,2],R,'MK04, serial BN, June 2025'); real('26244',[0],M,'no label in view')
drawn('26244',1,['Air Purifier','Model: MK04','AC 120V 60Hz 34W','Date Code: 0925','S/N: BP2509170442','Made in China'],N,'September 2025, serial BP','later-date')
real('26250',[1],R,'date code 2110'); real('26250',[3],R,'date code 2111')
real('26202',[4],R,'07/2025'); real('26202',[1],M,'no tracking label in view')
drawn('26202',1,['ACADEMY, LTD.','MAGELLAN OUTDOORS','ODYSSEY ROCKER CHAIR','SKU 177296','10/2025','MADE IN CHINA'],N,'October 2025 is after August 2025','later-date')
real('26183',[0,1],R,'dials show June 2024'); real('26064',[1],R,'4th character of the serial is A')
drawn('26064',None,['Milwaukee','M18 FUEL TOP HANDLE CHAINSAW','CAT. NO. 2826-20    18 V','SER. M39BL251104417','Brookfield, WI 53005 USA'],N,'4th character of the serial is B','other-serial')
real('26062',[5],R,'A-M02822-10-Q-2'); real('26046',[1,2],R,'0823 is August 2023'); real('26046',[0],M,'no date code in view')
drawn('26046',0,['BIOIONIC','1" Long Barrel Curling Iron','Model: LXT-CL-1.0','120V 60Hz 65W','Plug code: 0124'],N,'January 2024 is after December 2023, though 0124 is a smaller number than 0722','trap-out')
real('25444',[1],R,'10 23'); real('25432',[1],R,'032023'); real('26665',[1],R,'batch 202509'); real('26528',[1],R,'KY-055 March 2025')
real('26596',[1],R,'batch 202506001'); real('26112',[0,3],R,'BP25001'); real('27018',[0,1],R,'MY002 2026/1/10'); real('27141',[4],R,'2026 week 37')
drawn('27141',None,['DEWALT','DWA11060','10 in. 60T Circular Saw Blade','2026-41-77','Made in Italy'],N,'week 41 of 2026 is after September 16','later-date')
real('26375',[0,1],R,'MFD 2025.8.25'); real('25342',[1],R,'serial starts 2203')
drawn('25342',0,['AstroAI','Mini Fridge','Model: LY0204A','AC 120V 60Hz / DC 12V','S/N: 220700412','Made in China'],N,'serial starts 2207, the recall stops at 2203','other-serial')
real('25408',[0,2],R,'JX230502604'); drawn('25408',0,['pura','Pura 4 Smart Fragrance Diffuser','Model No: 810-00014','MFD: Nov 2024','S/N: JX240050311'],N,'after JX240049959','later-serial')
drawn('25367',None,['DEWALT ELITE SERIES','DWA8280HRT  4-1/2" x 40 GRIT','High Density Flap Disc T27','Contains 10 PCS','2024 41-GV','Made in Turkiye'],R,'week 41 is between 36 and 48','in-range')
real('25304',[2],R,'GK2311109 is in the list'); drawn('25304',None,['iWALK','Model No.: MXB008','Capacity: 5000mAh (3.85V/19.25Wh)','Manufacturer: U2O Global Co.,Ltd.','SN: GK2311112'],N,'GK2311112 is not in the list, its neighbours are','other-serial')
real('25706',[3],R,'made 2024-05-15'); real('25187',[1],R,'serial starts 61'); real('25206',[7],R,'BE10019US'); real('25315',[4],R,'148012-A')
for i,(b,ls) in enumerate({'made-up-heater':['NORTHVANE','Ceramic Space Heater','Model: NV-H210','120V 60Hz 1500W','Date Code: 0625','S/N: NV2506110388'],'made-up-powerbank':['Lumbrey','Magnetic Power Bank 10000mAh','Model: LB-10K','Input: 5V 3A','S/N: 24110620917'],'made-up-kettle':['Kindlepot','Electric Kettle 1.7L','Model: KP-17','120V 60Hz 1500W','Batch: 202503'],'made-up-highchair':['Fernwick Baby','3-in-1 High Chair','Model No: FW-HC03','Date of manufacture: 2024.08','Batch: 240811']}.items()):
    C.append(dict(id=b,group=b,src=[('drawn',ls)],expect=N,recall=None,why='the brand does not exist and is in no recall',kind='drawn label'))
missing=[c['group'] for c in C if c['group'].isdigit() and c['group'] not in REC]; assert not missing,missing
# products are split, never cases: no product appears in both halves
g=sorted({c['group'] for c in C}); fixed=['26399','26244','26250']  # looked at closely while exploring the API, so never holdout
rest=[x for x in g if x not in fixed]; random.Random(2612).shuffle(rest); k=round(len(g)*.55)-3; dev=set(fixed+rest[:k])
def load(n,k):
    fs=[f for f in glob.glob(f'{L}/{n}_{k}.*')]
    if not fs:
        u=REC[n]['Images'][k]['URL']; p=f"{L}/{n}_{k}"+os.path.splitext(u)[1].lower(); subprocess.run(['curl','-sfL','-m','40','-A','Mozilla/5.0','-o',p,u],check=True); fs=[p]
    return Image.open(fs[0]).convert('RGB')
F='/System/Library/Fonts/Supplemental/'
def label(ls,seed):
    r=random.Random(seed); W,H=1000,150+92*len(ls)
    im=Image.new('RGB',(W,H),(246,246,242)); d=ImageDraw.Draw(im); d.rounded_rectangle((14,14,W-14,H-14),26,outline=(40,40,40),width=4)
    y=58
    for i,t in enumerate(ls):
        s=66 if i==0 else 44
        while True:
            f=ImageFont.truetype(F+('Arial Bold.ttf' if i==0 else 'Arial.ttf'),s)
            if d.textlength(t,font=f)<W-130: break
            s-=2
        d.text((64,y),t,font=f,fill=(24,24,24)); y+=100 if i==0 else 84
    bg=Image.new('RGB',(1240,H+220),r.choice([(92,98,104),(188,180,168),(58,62,66),(132,126,120)]))
    m=Image.new('L',(W,H),255); a=r.uniform(-5,5); rot=im.rotate(a,expand=True,resample=Image.BICUBIC); mr=m.rotate(a,expand=True)
    bg.paste(rot,(110,100),mr); return bg.filter(ImageFilter.GaussianBlur(.8))
os.makedirs(E+'/photos',exist_ok=True); out=[]
for c in C:
    ps=[]
    for i,s in enumerate(c.pop('src')):
        im=load(s[1],s[2]) if s[0]=='real' else label(s[1],c['id'])
        im.thumbnail((1200,1200)); p=f"{c['id']}.{i}.jpg"; im.save(f'{E}/photos/{p}',quality=88); ps.append(p)
    out.append(dict(id=c['id'],set='dev' if c['group'] in dev else 'holdout',photos=ps,**{k:c[k] for k in('expect','recall','why','kind')}))
json.dump(out,open(E+'/cases.json','w'),indent=1,ensure_ascii=False)
from collections import Counter; print(len(out),Counter((c['set'],c['expect']) for c in out))
