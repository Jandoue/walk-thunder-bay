"""City of Thunder Bay address points (tools/fetch_addresses.sh) -> public/data/city/addresses.json, each set on its building and facing its own street.
OpenStreetMap's addresses here are mostly ends of number ranges lying along the road, so those near a City point leave world.json.
Run after every tools/build.py:   tools/py.sh tools/addresses.py"""
import json,gzip,struct,glob,re,collections,numpy as np
from pyproj import Transformer
from shapely.geometry import LineString,Point,Polygon
from shapely import STRtree
from area import *
T=Transformer.from_crs(4326,CRS,always_xy=True);stat=collections.Counter();r1=lambda v:round(float(v),1)
FULL=dict(ST='Street',AVE='Avenue',RD='Road',CRES='Crescent',DR='Drive',PL='Place',CT='Court',BLVD='Boulevard',BAY='Bay',WAY='Way',LANE='Lane',SQ='Square',ROW='Row',CIRC='Circle',PKWY='Parkway',N='North',S='South',E='East',W='West')
norm=lambda s:re.sub('[^a-z0-9]','',s.lower().replace('saint ','st '))
foot,roads,names=[],[],{}
for f in glob.glob('public/data/c/*.bin.gz'):
    r=gzip.open(f).read();n=struct.unpack('<I',r[:4])[0];h=json.loads(r[4:4+n])
    for p in h['foot']:
        g=Polygon(list(zip(p[::2],p[1::2])))
        if g.is_valid and g.area>12: foot.append(g)
    for q in h['roads']:
        if q.get('m') and len(q['p'])>3: roads.append((LineString(list(zip(q['p'][::2],q['p'][1::2]))),norm(q.get('n') or '')));names.setdefault(norm(q.get('n') or ''),q.get('n'))
ft=STRtree(foot);rt=STRtree([g for g,_ in roads]);by=collections.defaultdict(list)
for g,n in roads: by[n].append(g)
def title(s):
    s=re.sub(r' *\((P\.A\.|F\.W\.)\)( .*)?$',lambda m:(m[2] or '')+(' (Port Arthur)' if m[1]=='P.A.' else ' (Fort William)'),s,flags=re.I);return re.sub(r"\bMc([a-z])",lambda m:'Mc'+m[1].upper(),' '.join(w.lower() if re.match(r'\d',w) else w if w[0]=='(' or w.endswith(')') else w.capitalize() for w in s.split()))
out=collections.defaultdict(list);pts=[];seen=set()
for f in sorted(glob.glob('raw/civic/addresses/*.json')):
    for e in json.load(open(f))['features']:
        p=e['properties'];no,street=(p['ADDRESS'] or '').strip(),(p['STREET'] or '').strip()
        if p['CITY']!='THUNDER BAY' or not no or no=='0' or not street: stat['left out']+=1;continue # Fort William First Nation is its own jurisdiction
        x,y=T.transform(*e['geometry']['coordinates']);z=-y
        if not(X0+5<x<X1-5 and Z0+5<z<Z1-5): stat['outside the map']+=1;continue
        raw=' '.join([street,FULL.get(p['ROWTYPE'],''),FULL.get(p['SPLITLOC'],'')]).strip();raw=re.sub(' +',' ',raw);name=names.get(norm(raw)) or title(raw);k=(no,name)
        if k in seen: stat['double']+=1;continue
        seen.add(k);q=Point(x,z);c=[(foot[i].distance(q)+(18 if foot[i].area<45 else 0),i) for i in ft.query(q.buffer(30))];c=[v for v in c if v[0]<30]
        if c: g=foot[min(c)[1]];q=g.representative_point() if not g.contains(q) else q;stat['on a building']+=1
        else: stat['no building near']+=1
        own=[g for g in by.get(norm(name),[]) if g.distance(q)<250]
        if own: g=min(own,key=lambda g:g.distance(q));stat['on its own street']+=1
        else: g=roads[rt.nearest(q)][0]
        s=g.interpolate(g.project(q));out[name].append([no,r1(q.x),r1(q.y),r1(s.x),r1(s.y)]);pts.append(q)
json.dump(out,open('public/data/city/addresses.json','w'),separators=(',',':'),ensure_ascii=False)
W=json.load(open('public/data/world.json'));t=STRtree(pts);n=len(W['places']);W['places']=[p for p in W['places'] if p[1]!='address' or t.geometries[t.nearest(Point(p[4],p[5]))].distance(Point(p[4],p[5]))>150]
json.dump(W,open('public/data/world.json','w'),separators=(',',':'),ensure_ascii=False);stat['OpenStreetMap addresses replaced']=n-len(W['places']);stat['OpenStreetMap addresses kept']=sum(p[1]=='address' for p in W['places'])
print(len(pts),'addresses on',len(out),'streets',dict(stat));print(out['Brescia Court']);print([s for s in out if norm(s) not in names][:60])
