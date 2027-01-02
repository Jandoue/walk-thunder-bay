"""Checks every driveway in raw/drives.json against the rules, apart from the code that placed them. tools/py.sh tools/test/drives_check.py"""
import sys,json,gzip,struct,glob,math,collections
sys.path.insert(0,'tools')
import numpy as np
from shapely.geometry import Polygon,LineString,Point
from shapely import STRtree
from area import *
D={tuple(r[:6]):r for l in json.load(open('raw/drives.json')).values() for r in l};D=list(D.values());foot={};roads={}
for i in range(NX):
    for j in range(NZ):
        r=gzip.open(f'public/data/c/{i}_{j}.bin.gz').read();n=struct.unpack('<I',r[:4])[0];h=json.loads(r[4:4+n])
        for f in h['foot']:
            if len(f)>=6:foot[tuple(f[:6])]=f
        for r in h['roads']:
            if len(r['p'])>3 and not r.get('b') and (r['m'] or r['k']=='service'):roads[(r['k'],*r['p'])]=(LineString(list(zip(r['p'][::2],r['p'][1::2]))).buffer(r['w']/2))
F=[Polygon(list(zip(f[::2],f[1::2]))).buffer(0) for f in foot.values()];P=[LineString([(r[2],r[3]),(r[4],r[5])]).buffer(r[6]/2,cap_style=2) for r in D]
R=list(roads.values())+[Point(x,z).buffer(r) for x,z,r in json.load(open('raw/bulbs.json'))]
over=sum(1 for a,b in STRtree(P).query(P,predicate='intersects').T if a<b and P[a].intersection(P[b]).area>.3)
FT=STRtree(F);q=FT.query(P,predicate='intersects').T;wall=len({a for a,b in q if P[a].intersection(F[b]).area>1.5});homes=collections.Counter(tuple(r[:2]) for r in D);twice=sum(v>1 for v in homes.values())
S=[Point(r[2],r[3]) for r in D];i,d=STRtree(R).query_nearest(S,return_distance=True,all_matches=False);road=int((d>.6).sum())
houses=sum(62<=f.area<=300 for f in F);ln=[math.dist(r[2:4],r[4:6]) for r in D]
print(len(D),'driveways;',over,'pairs overlap;',wall,'go through a building;',twice,'houses with two;',road,'do not start at a street;','length median',round(float(np.median(ln)),1),'longest',round(max(ln),1),'shortest',round(min(ln),1))
