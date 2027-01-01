"""City of Thunder Bay open data (gathered in github.com/Jandoue/Thunder-Bay) -> public/data/city/<i>_<j>.json, loaded with each chunk, and places.json.
Run after every tools/build.py: trees are matched to the chunk's LiDAR trees by their position in the file.   tools/py.sh tools/civic.py"""
import sys,os,json,gzip,struct,glob,math,csv,io,zipfile,re,collections,numpy as np
from pyproj import Transformer
from scipy.spatial import cKDTree
from shapely.geometry import LineString,Point,Polygon
from shapely import STRtree
from area import *
R='raw/civic/';OUT='public/data/city/';os.makedirs(OUT,exist_ok=True);T=Transformer.from_crs(4326,CRS,always_xy=True)
def xz(lat,lon): x,y=T.transform(lon,lat);return np.c_[x,-np.asarray(y)]
L=lambda f:json.load(open(R+f));r1=lambda v:round(float(v),1);key=lambda x,z:(int((x-X0)//C),int((z-Z0)//C));ok=lambda x,z:X0+20<x<X1-20 and Z0+20<z<Z1-20
M={k:np.memmap(f'raw/dem/{k}.u16','<u2','r',shape=(Z1-Z0,X1-X0)) for k in('dtm','dsm')};stat=collections.Counter()
def tall(x,z):
    i,j=int(x-X0),int(z-Z0);a,b=(M[k][j-1:j+2,i-1:i+2].astype('i4') for k in('dsm','dtm'));return 0 if (a==0).any() or (b==0).any() else float((a-b).max())/100
H={}
for f in glob.glob('public/data/c/*.bin.gz'):
    r=gzip.open(f).read();n=struct.unpack('<I',r[:4])[0];h=json.loads(r[4:4+n]);t,o,l=h['bin']['trees'];h['T']=np.frombuffer(r,'<u2',l,4+n+o).reshape(-1,6);t,o,l=h['bin']['walls'];h['W']=np.frombuffer(r,'<f4',l,4+n+o).reshape(-1,10);H[h['i'],h['j']]=h
out={k:dict(species={},trees=[],hydrants=[],signs=[],poles=[],stops=[],cross=[],rails=[],shops=[]) for k in H}
line=lambda p:LineString(list(zip(p[::2],p[1::2])))
roads=[(line(r['p']),r) for h in H.values() for r in h['roads'] if r.get('m') and len(r['p'])>3];rt=STRtree([a for a,_ in roads]);foot=[(Polygon(list(zip(f[::2],f[1::2]))),k,n) for k,h in H.items() for n,f in enumerate(h['foot'])];ft=STRtree([a for a,*_ in foot])
def roadside(x,z,gap=.7): # never on the asphalt: step out to the curb; also gives the heading towards the road
    p=Point(x,z);g,r=roads[rt.nearest(p)];c=g.interpolate(g.project(p));d=p.distance(c);w=r['w']/2+gap
    if d<w and not r.get('b'):
        if d<.05: return None
        x,z=c.x+(x-c.x)/d*w,c.y+(z-c.y)/d*w;stat['moved off the road']+=1
    return x,z,math.degrees(math.atan2(c.x-x,-(c.y-z)))%360,d
indoors=lambda x,z:any(foot[i][0].contains(Point(x,z)) for i in ft.query(Point(x,z)))
# ---------- trees ----------
# kinds are drawn by public/trees.js (SPECIES); the first rule that fits wins. Names the City leaves empty are read from the botanical name
CL=[('purple','SCHUBERT|CRIMSON|ROYALTY|PURPLE|ROYAL RED'),('mountainash','MOUNTAIN ?ASH|ROWAN'),('birch','BIRCH'),('willow','WILLOW'),('poplar','POPLAR|ASPEN|COTTONWOOD|SWEDISH'),('silvermaple','SILVER (?:CLOUD )?MAPLE|MAPLE SILVER'),('maple','MAPLE|BOXELDER'),('bluespruce','COLORADO|BLUE SPRUCE|SPRUCE BLUE'),('spruce','SPRUCE'),('pine','PINE'),('cedar','CEDAR|JUNIPER'),('fir','FIR|HEMLOCK'),('tamarack','TAMARACK|LARCH'),('ash','ASH|WALNUT|BUTTERNUT|BUCKEYE|CHESTNUT|HORSECHES|CORK|LOCUST|HONEYLOCUST|CORKTREE|COFFEE'),('linden','LINDEN|BASSWOOD'),('elm','ELM|HACKBERRY|IRONWOOD'),('oak','OAK'),('lilac','LILAC|NANNYBERRY|ALDER|DOGWOOD|NANNY BERRY'),('fruit','CRAB|APPLE|CHERRY|CHOKECHERRY|PEAR|PLUM|SERVICE ?BERR?Y|HAWTHORN|STARLIGHT|STARLITE|GLADIATOR')]
BOT=dict(ACER='maple',BETUL='birch',PICEA='spruce',PINUS='pine',POPUL='poplar',ULMUS='elm',TILIA='linden',QUERC='oak',MALUS='fruit',PRUNU='fruit',SYRIN='lilac',SORBU='mountainash',THUJA='cedar',ABIES='fir',LARIX='tamarack',SALIX='willow',FRAXI='ash')
def kind(t):
    n=re.sub(' +',' ',(t['common'] or '').upper());k=next((k for k,p in CL if re.search(r'\b(?:'+p+r')',n)),None) or BOT.get((t['botanical'] or '').strip().upper()[:5])
    if not k: odd[n]+=1
    return k
odd=collections.Counter();info={k:dict(trees={},hydrants=[],signs=[],stops=[],lights=[]) for k in H};five=lambda v:round(v,6)
# two lists: Dec 2024 with addresses, Sep 2026 with what stands today. state 0: on both, 1: planted since. Trees cut since come off the map.
old={t['unitid']:t for t in L('trees/trees.json')};new=L('now/trees.json')['trees'];tr=[{**t,**(old[t['unitid']] if t['unitid'] in old else {}),'common':t['common'],'botanical':t['botanical'],'lat':t['lat'],'lon':t['lon'],'state':int(t['unitid'] not in old)} for t in new if t['common']!='STUMP'];ids={t['unitid'] for t in new};cut=[t for u,t in old.items() if u not in ids]
def note(t): return [t['common'],t['botanical'],t.get('civic_address'),t.get('street'),t.get('overhead'),t['unitid'],t['objectid'],t['globalid'],five(t['lat']),five(t['lon']),t['state']]
P=xz([t['lat'] for t in tr],[t['lon'] for t in tr]);A=[];ref=[]
for k,h in H.items():
    for n,t in enumerate(h['T']): A.append((X0+k[0]*C+t[1]/10,Z0+k[1]*C+t[2]/10));ref.append((k,n))
A=np.array(A);kd=cKDTree(A);d,i=kd.query(P,k=4,distance_upper_bound=4.5);pairs=sorted((d[a,b],a,int(i[a,b])) for a in range(len(P)) for b in range(4) if np.isfinite(d[a,b]));ua,ub=set(),set()
for q,a,b in pairs:
    if a in ua or b in ub: continue
    ua.add(a);ub.add(b);s=kind(tr[a]);stat['trees matched']+=1;k,n=ref[b];info[k]['trees'][n]=note(tr[a])
    if s: out[k]['species'][n]=s
for t,q,b in zip(cut,*kd.query(xz([t['lat'] for t in cut],[t['lon'] for t in cut]))):
    if q<2.5 and int(b) not in ub: ub.add(int(b));k,n=ref[b];out[k].setdefault('cut',[]).append(n);stat['trees cut since 2024']+=1
near=kd.query(P)[0];seen=set()
for a,t in enumerate(tr):
    x,z=P[a]
    if a in ua or not ok(x,z) or key(x,z) not in out: continue
    h=tall(x,z);young=h<1.3 # too small for the scan, or planted after it
    c=(int(x//2),int(z//2))
    if near[a]<2.5 and not young or h>25 or c in seen or indoors(x,z): stat['trees part of a neighbour']+=1;continue
    q=roadside(x,z,.6)
    if not q or indoors(*q[:2]) or key(*q[:2])!=key(x,z): continue
    x,z=q[:2];seen.add(c);s=kind(t);k=key(x,z)
    if young: h=3.2
    info[k]['trees'][f"a{len(out[k]['trees'])}"]=note(t);out[k]['trees'].append([r1(x),r1(z),r1(h),r1(1 if young else min(3.5,max(.7,h*.28))),s or 'leafy',*([1] if young else [])]);stat['young trees added' if young else 'trees added']+=1
print('no kind for',odd.most_common(40))
# ---------- hydrants ----------
hy=L('fire-hydrants/hydrants.json')
for h,(x,z) in zip(hy,xz([h['lat'] for h in hy],[h['lon'] for h in hy])):
    if not ok(x,z) or key(x,z) not in out or not (q:=roadside(x,z)) or indoors(*q[:2]): stat['hydrants skipped']+=1;continue
    k=key(x,z);out[k]['hydrants'].append([r1(q[0]),r1(q[1]),round(q[2]),len(info[k]['hydrants'])]);info[k]['hydrants'].append([h['loc'],h['id'],h['fdmid'],h['beat'],h['rot'],h['node'],h['gid'],h['created'],h['updated'],h['lat'],h['lon']]);stat['hydrants']+=1
# ---------- street lights: the City's list; L on its own pole, B on a wooden hydro pole, P a short lamp away from the road ----------
lights=[];LP=[]
for t,(x,z) in zip(li:=L('now/lights.json')['lights'],xz([t['lat'] for t in li],[t['lon'] for t in li])):
    if not ok(x,z) or key(x,z) not in out: stat['lights outside the map']+=1;continue
    lights.append(t);LP.append((x,z))
lk=cKDTree(LP);used=set()
def light(x,z,a,i,kind): # i: its place in the list
    used.add(i);used.update(lk.query_ball_point(LP[i],1));t=lights[i];k=key(*LP[i]);out[k]['poles'].append([r1(x),r1(z),round(a),kind,len(info[k]['lights'])]);info[k]['lights'].append([t['unitid'],t['objectid'],t['globalid'],t['lat'],t['lon']]);stat['lights '+kind]+=1
def lit(x,z,far): # the nearest light that has no pole yet
    d,i=lk.query((x,z),k=3);return next((int(j) for q,j in zip(d,i) if q<far and int(j) not in used),None)
# ---------- signs, with the light and hydro poles they hang on ----------
def sign(s):
    c=(s['code'] or '').upper().replace(' ','');n=(s['name'] or '').lower();t=(s['text'] or '').lower();a=n+' '+t
    if c=='MISSING' or c.startswith(('STREET','REFL','PRIVATE')) or 'missing' in n: return None
    if c=='RA-1T' or 'all-way' in n: return 'allway'
    if re.match(r'RA-1(01|101)?$',c): return 'stop'
    if c.startswith('RA-2'): return 'yield'
    if c.startswith(('RB-1A','RB-1','RB-5','WA-7T')) and re.match(r'(RB-1A?|RB-5|WA-7T)$',c):
        m=re.search(r'\b(20|30|40|50|60|70|80|90|100)\b',t) or re.search(r'\b(20|30|40|50|60|70|80|90|100)\b',n); return ('slow' if c=='WA-7T' else 'speed')+m[1] if m else None
    if c.endswith('T') and c not in('ADOPT',): return None      # small tabs
    for k,p in (('odd',r'even or odd'),('night',r'no parking 2 ?am|no parking 3 ?am|calendar'),('stopping',r'no stopping'),('resident',r'resident parking'),('park2h',r'two hour|2 ?h(ou)?r? park'),('disabled',r'disabled|handicap'),('nopark',r'no parking'),('bus',r'school bus loading'),('dne',r'do not enter'),('oneway',r'one-way'),('keepright',r'keep right'),('noleft',r'no left'),('noright',r'no right'),('notruck',r'no heavy'),('button',r'push button'),('safety',r'community safety'),('school',r'school area'),('schoolx',r'school cross'),('play',r'playground'),('ped',r'pedestrian'),('signals',r'signals ahead'),('stopahead',r'stop sign ahead|stop ahead'),('rail',r'r\.r\.'),('noexit',r'no exit'),('chevron',r'checkerboard|chevron'),('object',r'object marker|channelizing'),('curve',r'curve|^turn$'),('bump',r'bump'),('deer',r'deer'),('truckx',r'truck entrance'),('inter',r'intersection'),('lane',r'lane ends'),('watch',r'neighbou?rhood watch'),('tour',r'friendship')):
        if re.search(p,a): return 'odd' if k=='odd' and 'even' not in t else 'even' if k=='odd' else k
    return 'name:'+s['name'] if c=='PARKS' and s['name'] and 'facility' not in n else None
DIR=dict(N=0,NE=45,E=90,SE=135,S=180,SW=225,W=270,NW=315);ss=L('street-signs/signs.json');SP=xz([s['lat'] for s in ss],[s['lon'] for s in ss]);post={}
ORDER=['stop','yield','dne'];sup=lambda s:(lambda u:'L' if re.match('STRL|STREETL|LS|STREET LIGHT',u) else 'W' if u.startswith(('WOOD','WPOLE','HYDRO')) else 'O' if u=='OVER' else 'U')((s['support'] or '').upper())
for s,(x,z) in zip(ss,SP):
    k=sign(s);u=sup(s);f=(s['facing'] or '').strip().upper();f=DIR.get(f,DIR.get(f[:1]))
    if u=='O' or not ok(x,z) or key(x,z) not in out or not(k and f is not None or u in 'LW'): stat['signs skipped']+=1;continue
    g=next((post[a,b] for a in range(int(x)-1,int(x)+2) for b in range(int(z)-1,int(z)+2) if (a,b) in post and math.dist(post[a,b]['at'],(x,z))<1),None)
    if g is None: g=post[int(x),int(z)]=dict(at=(x,z),u=u,s=[])
    if u in 'LW': g['u']=u
    if k and f is not None and [k,f] not in [q[:2] for q in g['s']]: g['s'].append([k,f,s]);stat['signs']+=1
for g in post.values():
    x,z=g['at'];q=roadside(x,z)
    if not q or indoors(*q[:2]): stat['posts skipped']+=1;continue
    o=out[key(*g['at'])];x,z,a,d=q
    hang=g['u'] in 'LW' and d<25;i=lit(*g['at'],5 if g['u']=='L' else 4) if hang else None
    if i is not None: light(x,z,a,i,'L' if g['u']=='L' else 'B')
    elif g['u']=='W' and hang: o['poles'].append([r1(x),r1(z),round(a),'W']);stat['hydro poles']+=1
    elif g['u']=='L': hang=any(math.dist(LP[j],g['at'])<5 for j in lk.query_ball_point(g['at'],5)) # a second sign post on the same light, or no light here any more: then the sign gets its own post
    g['s'].sort(key=lambda s:ORDER.index(s[0]) if s[0] in ORDER else 9)
    if g['s']:
        I=info[key(*g['at'])]['signs'];n=[]
        for _,_,w in g['s'][:5]: n.append(len(I));I.append([w['name'],w['text'],w['category'],w['code'],w['facing'],w['support'],w['material'],w['owner'],w['created'],w['updated'],w['objectid'],w['lat'],w['lon']])
        o['signs'].append([round(x,2),round(z,2),0 if hang else 1,[q[:2] for q in g['s'][:5]],n])
for i,(x,z) in enumerate(LP):
    if i in used: continue
    q=roadside(x,z)
    if not q or indoors(*q[:2]): stat['lights skipped']+=1;continue
    c=rt.nearest(Point(x,z));light(*q[:3],i,'P' if q[3]-roads[c][1]['w']/2>10 else 'L')
# ---------- crosswalks, rails, bus stops ----------
old=[line(r['p']) for h in H.values() for r in h['roads'] if r['k']=='crossing' and len(r['p'])>3];ot=STRtree(old)
for c in L('school-crosswalks/crosswalks.json'):
    p=xz(*zip(*c['points']));g=LineString(p);m=g.interpolate(.5,normalized=True)
    if ok(m.x,m.y) and old[ot.nearest(m)].distance(m)>4: out[key(m.x,m.y)]['cross'].append([r1(v) for q in p for v in q]);stat['crosswalks added']+=1
rl=[line(q) for h in H.values() for q in h['rails'] if len(q)>3];rtr=STRtree(rl)
for r in L('rail/rail.json'):
    g=LineString(xz(*zip(*r['points'])));n=max(2,int(g.length/12));run=[];runs=[]
    for a in range(n+1):
        q=g.interpolate(a/n,normalized=True);far=rl[rtr.nearest(q)].distance(q)>3.5
        if far and ok(q.x,q.y): run.append(q)
        elif run: runs.append(run);run=[]
    for run in runs+[run]:
        if len(run)<4: continue
        s=[r1(v) for q in run for v in(q.x,q.y)];stat['rail km added']+=LineString(run).length/1000
        for k in {key(q.x,q.y) for q in run}&set(out): out[k]['rails'].append(s)
with zipfile.ZipFile(R+'now/gtfs.zip') as zf: st=list(csv.DictReader(io.TextIOWrapper(zf.open('stops.txt'),'utf-8-sig')))
for s,(x,z) in zip(st,xz([float(s['stop_lat']) for s in st],[float(s['stop_lon']) for s in st])):
    if ok(x,z) and key(x,z) in out and (q:=roadside(x,z,1)) and not indoors(*q[:2]) and q[3]<30: k=key(x,z);out[k]['stops'].append([r1(q[0]),r1(q[1]),round(q[2]),len(info[k]['stops'])]);info[k]['stops'].append([s['stop_name'],s['stop_id'],s.get('wheelchair_boarding'),float(s['stop_lat']),float(s['stop_lon'])]);stat['bus stops']+=1
# ---------- restaurants, heritage, trails: names ----------
# Restaurants come from Justthemenu.ca without a licence to republish: they go to public/local/shops.json, which stays out of the repository. No file, no restaurants.
W=json.load(open('public/data/world.json'));norm=lambda s:re.sub('[^a-z0-9]','',s.lower());have=collections.defaultdict(list);places=[]
for p in W['places']: have[norm(p[0])].append(p[4:6])
def place(n,x,z):
    if n and ok(x,z) and not any(math.dist(q,(x,z))<400 for q in have[norm(n)]): places.append([n,'place',r1(x),r1(z),r1(x),r1(z)]);have[norm(n)].append((x,z));stat['places added']+=1
rs=L('restaurants/restaurants.json') if os.path.exists(R+'restaurants/restaurants.json') else [];gone=lambda n:re.search('closed',n,re.I)
for s,(x,z) in zip(rs,xz([s['lat'] for s in rs],[s['lon'] for s in rs])):
    n=s['name'].strip()
    if not ok(x,z) or gone(n): continue
    place(n,x,z);i=ft.nearest(Point(x,z));g,k,b=foot[i];h=H[k]
    if g.distance(Point(x,z))>12: continue
    a=norm(n);on=[q for q in h['signs'] if g.distance(Point(q[1],q[3]))<1];used=[q for q in out[k]['shops'] if q[0]==b]
    if any(norm(q[0])[:7]==a[:7] for q in on) or len(on)+len(used)>3: stat['restaurant signs already there']+=1;continue
    w=h['W'][(h['W'][:,9].astype(int)>>5)==b];p=Point(x,z);rd,_=roads[rt.nearest(p)];best=None
    for e in w:
        l=math.hypot(e[2]-e[0],e[3]-e[1])
        if l<3: continue
        mx,mz=(e[0]+e[2])/2,(e[1]+e[3])/2;nx,nz=-(e[3]-e[1])/l,(e[2]-e[0])/l;c=rd.interpolate(rd.project(Point(mx,mz)));dd=math.hypot(c.x-mx,c.y-mz);f=((c.x-mx)*nx+(c.y-mz)*nz)/max(dd,1);sc=f*min(l,20)-math.hypot(mx-x,mz-z)*.15
        if f>.4 and (best is None or sc>best[0]): best=(sc,e,l,nx,nz)
    if best:
        _,e,l,nx,nz=best;t=min(.88,max(.12,((x-e[0])*(e[2]-e[0])+(z-e[1])*(e[3]-e[1]))/l/l))
        taken=[((q[1]-e[0])*(e[2]-e[0])+(q[3]-e[1])*(e[3]-e[1]))/l/l for q in on]+[q[1] for q in used];wd=min(8,l*.8,max(2.4,len(n)*.42));free=[u/20 for u in range(2,19) if all(abs(u/20-v)*l>wd*.5+3 for v in taken)]
        if taken and not free: continue
        if taken: t=min(free,key=lambda u:abs(u-t))
        out[k]['shops'].append([b,t,[n,round(float(e[0]+(e[2]-e[0])*t+nx*.12),2),round(float(min(e[4]+.3+3.35,min(e[5],e[6])-.45)),2),round(float(e[1]+(e[3]-e[1])*t+nz*.12),2),round(float(nx),2),round(float(nz),2),round(wd,1)]]);stat['restaurant signs added']+=1
mine=places[:]
for s in L('heritage/heritage.json'):
    if not s.get('approx'): place(s['name'],*xz([s['lat']],[s['lon']])[0])
for s in L('trails/trails.json')['trails']:
    q=s['points'][len(s['points'])//2];place(s['name'],*xz([q[0]],[q[1]])[0])
os.makedirs('public/local',exist_ok=True);json.dump(dict(places=mine,shops={f'{k[0]}_{k[1]}':[q[2] for q in o['shops']] for k,o in out.items() if o['shops']}),open('public/local/shops.json','w'),separators=(',',':'),ensure_ascii=False);places=places[len(mine):]
for k,o in out.items(): o['shops']=[];json.dump({a:b for a,b in o.items() if b},open(f'{OUT}{k[0]}_{k[1]}.json','w'),separators=(',',':'))
os.makedirs(OUT+'info',exist_ok=True)
for k,o in info.items(): json.dump({a:b for a,b in o.items() if b},open(f'{OUT}info/{k[0]}_{k[1]}.json','w'),separators=(',',':'),ensure_ascii=False)
json.dump(places,open(OUT+'places.json','w'),separators=(',',':'),ensure_ascii=False);print({k:round(v,1) for k,v in stat.items()});print(collections.Counter(s[0].split(':')[0] for o in out.values() for g in o['signs'] for s in g[3]).most_common())
