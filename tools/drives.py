"""One driveway per house, placed by rule on the City's property lots. Run after civic.py: tools/fetch_parcels.sh, then tools/py.sh tools/drives.py [x0 z0 x1 z1]
Reads raw/parcels/ and the footprints and streets of public/data/c/, writes "drives" into public/data/city/<i>_<j>.json: [house x, z, start x, z, end x, z, width, 1 = over a sidewalk]
The rules: it starts at the edge of a street (or back lane), stays on its own lot, goes through no building, touches no other driveway, keeps away from the corner, and leads to the garage,
else beside the house, else up to its front. Where the driveways really are is not in any open data: this is the best guess the lots allow."""
import sys,json,gzip,struct,math,glob,collections,time
import numpy as np
from PIL import Image,ImageDraw
from shapely.geometry import Polygon,LineString,Point,box
from shapely.ops import transform
from shapely import STRtree
from pyproj import Transformer
from area import *
t0=time.time();area=[float(v) for v in sys.argv[1:5]] if len(sys.argv)>4 else None
T=Transformer.from_crs('EPSG:4326',CRS,always_xy=True)
foot={};roads={}
for i in range(NX):
    for j in range(NZ):
        r=gzip.open(f'public/data/c/{i}_{j}.bin.gz').read();n=struct.unpack('<I',r[:4])[0];h=json.loads(r[4:4+n])
        for f in h['foot']:
            if len(f)>=6:foot[tuple(f[:6])]=f
        for r in h['roads']:
            if len(r['p'])>3 and not r.get('b') and (r['m'] or r['k']=='service'):roads[(r['k'],*r['p'])]=r
F=[p if p.is_valid else p.buffer(0) for p in (Polygon(list(zip(f[::2],f[1::2]))) for f in foot.values())];F=[p for p in F if p.area>6 and p.geom_type=='Polygon'];FT=STRtree(F)
R=[(LineString(list(zip(r['p'][::2],r['p'][1::2]))),r) for r in roads.values()];RT=STRtree([g for g,_ in R])
lots=[]
for fn in sorted(glob.glob('raw/parcels/*.json')):
    for q in json.load(open(fn))['features']:
        g=q['geometry'];k=q['properties']['CTB_TYPE']
        if not g or k:continue # streets, lanes, parks and city strips are not private: a driveway may cross them
        for P in (g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]):
            a=np.array(P[0]);x,z=T.transform(a[:,0],a[:,1]);p=Polygon(np.c_[x,-np.asarray(z)])
            if not p.is_valid:p=p.buffer(0)
            if p.area>60:lots.append(p)
LT=STRtree(lots)
# ---------- turning circles: where a street ends and the lots around it leave a round space ----------
ends=collections.Counter();bulbs=[]
for g,r in R:
    for e in range(0,len(r['p']),2):ends[round(r['p'][e]),round(r['p'][e+1])]+=1
for g,r in R[:]:
    if not r['m'] or r['w']>11:continue
    for e,f in((g.coords[0],g.coords[1]),(g.coords[-1],g.coords[-2])):
        if ends[round(e[0]),round(e[1])]!=1:continue
        L=math.dist(e,f) or 1;dx,dz=(e[0]-f[0])/L,(e[1]-f[1])/L;best=(0,0,0)
        for u in range(-6,15,2):
            for v in range(-6,7,2):
                x,z=e[0]+dx*u-dz*v,e[1]+dz*u+dx*v;q=Point(x,z);d=min([30.]+[lots[k].distance(q) for k in LT.query(q.buffer(30))]+[F[k].distance(q)-6 for k in FT.query(q.buffer(36))])
                if d-.05*abs(u)-.05*abs(v)>best[0]:best=(d-.05*abs(u)-.05*abs(v),x,z)
        d,x,z=best;rad=min(11.5,d-4.6)
        if d>24 or rad<max(6.5,r['w']/2+2):continue # open land, or no wider than the street
        if any(g2 is not g and r2['m'] and g2.distance(Point(x,z))<rad+r2['w']/2+2 for k in RT.query(Point(x,z).buffer(30)) for g2,r2 in [R[k]]):continue
        bulbs.append((g,r,round(x,1),round(z,1),round(rad,1),e))
for g,r,x,z,rad,e in bulbs:R.append((LineString([(x,z),(x+.2,z)]),{**r,'w':2*rad,'bulb':(x,z,rad)}))
RT=STRtree([g for g,_ in R]);print(len(bulbs),'turning circles',flush=True);print(len(F),'buildings',len(R),'streets',len(lots),'private lots',round(time.time()-t0),'s',flush=True)
# ---------- which house stands on which lot ----------
# Each building belongs to one lot: the one that holds most of it, then the smallest (condo land lies under everybody's own lot, often hundreds of times)
on={}
for n,L in enumerate(lots):
    for k in FT.query(L,predicate='intersects'):
        k=int(k)
        if F[k].area<62:continue
        a=F[k].intersection(L).area/F[k].area
        if a<.3:continue
        v=(-round(a,1),round(L.area),n)
        if k not in on or v<on[k]:on[k]=v
by=collections.defaultdict(list)
for k,v in on.items():by[v[2]].append(k)
items=[]
for n,b in by.items():
    b.sort(key=lambda k:-F[k].area)
    if len(b)<4:b=b[:1]
    else:b=[k for i,k in enumerate(b) if F[k].area>=110 or not any(F[q].distance(F[k])<.4 for q in b[:i])] # a wing or garage is part of its house
    items+=[(lots[n],k) for k in b if F[k].area<=900 and F[k].intersection(lots[n]).area<=300]
loose=[k for k,f in enumerate(F) if k not in on and 62<=f.area<=300];items+=[(None,k) for k in loose]
if area:items=[q for q in items if area[0]<F[q[1]].centroid.x<area[2] and area[1]<F[q[1]].centroid.y<area[3]]
print(len(items),'houses,',len(loose),'of them on no lot',flush=True)
# ---------- find the place ----------
S=4;made=collections.defaultdict(list);why=collections.Counter();out=collections.defaultdict(list);ANG=[0,-8,8,-16,16,-25,25,-35,35]
def near_made(b):
    s={}
    for u in range(int(b[0]//40),int(b[2]//40)+1):
        for v in range(int(b[1]//40),int(b[3]//40)+1):
            for q in made.get((u,v),()):s[id(q)]=q
    return s.values()
def find(L,k,slack,W):
    H=F[k];c=H.centroid;cand=[]
    if L is None:
        L=H.buffer(14,join_style=2)
        for q in LT.query(L):L=L.difference(lots[q])
        for q in FT.query(L):
            if q!=k:L=L.difference(F[q].buffer(1.2))
        if L.is_empty:return None
    part=H.intersection(L).buffer(0);part=part if part.area>20 else H
    for q in RT.query(H.buffer(95)):
        g,r=R[q];d=g.distance(part)
        if d<95:cand.append((d,g,r))
    if not cand:return None
    cand.sort(key=lambda a:a[0]);main=[a for a in cand if a[2]['m']][:3];back=[a for a in cand if not a[2]['m'] and a[0]<45 and a[1].intersection(L).length<6][:1];cand=main+back
    bb=part.buffer(14).bounds;ext=[bb]
    for d,g,r in cand:
        p=g.interpolate(g.project(c));ext.append((p.x-16,p.y-16,p.x+16,p.y+16))
    x0=min(e[0] for e in ext);z0=min(e[1] for e in ext);x1=max(e[2] for e in ext);z1=max(e[3] for e in ext);w,h=int((x1-x0)*S)+1,int((z1-z0)*S)+1
    if w*h>1.2e6:return None
    im=Image.new('L',(w,h),0);dr=ImageDraw.Draw(im);win=box(x0,z0,x1,z1)
    def draw(g,v):
        for p in getattr(g,'geoms',[g]):
            if p.geom_type=='Polygon' and not p.is_empty:dr.polygon([((a-x0)*S,(b-z0)*S) for a,b in p.exterior.coords],fill=v)
    for q in LT.query(win):
        o=lots[q]
        if o is not L and o.intersection(L).area<.5*min(o.area,L.area):draw(o,2)
    draw(L.buffer(slack,join_style=2),1)
    for q in FT.query(win):
        o=F[q];draw(o,3 if q==k else 6 if 16<o.area<110 and o.intersection(L).area>.6*o.area else 7)
    draw(part,3)
    for q in near_made((x0,z0,x1,z1)):draw(q[0],5)
    G=np.asarray(im);best=None;off=np.linspace(-W/2,W/2,5);pc=np.array(part.exterior.coords if part.geom_type=='Polygon' else H.exterior.coords);flip=1 if math.sin(c.x*12.9+c.y*78.2)>0 else -1
    for rank,(d0,g,r) in enumerate(cand):
        w0=r['w']/2;s0=g.project(c);ss=np.arange(max(0,s0-45),min(g.length,s0+45)+.01,1.)
        if not len(ss):continue
        ring=r.get('bulb')
        if ring:
            th=np.arange(0,2*math.pi,1/w0);P=np.repeat([ring[:2]],len(th),0);N=np.c_[np.cos(th),np.sin(th)];pick=N@np.array([c.x-ring[0],c.y-ring[1]])>0;P=P[pick];N=N[pick]
        else:P=np.array([g.interpolate(s).coords[0] for s in ss]);Q=np.array([g.interpolate(min(g.length,s+.5)).coords[0] for s in ss])-np.array([g.interpolate(max(0,s-.5)).coords[0] for s in ss]);Q/=np.hypot(*Q.T)[:,None]+1e-9
        if not ring:N=np.c_[-Q[:,1],Q[:,0]];sg=np.sign(((c.x-P[:,0])*N[:,0]+(c.y-P[:,1])*N[:,1]));N*=sg[:,None]
        # away from corners: how far each start is from the other streets
        gap=np.full(len(P),99.);pts=[Point(p+n*w0) for p,n in zip(P,N)]
        if not len(P):continue
        for q in RT.query(LineString(P).buffer(w0+14) if len(P)>1 and not ring else Point(P[0]).buffer(w0+14)):
            g2,r2=R[q]
            if r2.get('bulb') and not ring:gap=np.where([g2.distance(p)<r2['w']/2+1 for p in pts],-99,gap);continue # the circle is there, start from that
            if g2 is g or not r2['m'] or r2.get('n')==r.get('n'):continue
            gap=np.minimum(gap,[g2.distance(p)-r2['w']/2 for p in pts])
        reach=min(95,d0+35);qs=np.arange(.2,reach,.5)
        for ang in ANG:
            if ang and best and best[0]>(58 if abs(ang)<20 else 30):break # a straight one is fine
            a=math.radians(ang);D=np.c_[N[:,0]*math.cos(a)-N[:,1]*math.sin(a),N[:,0]*math.sin(a)+N[:,1]*math.cos(a)];A=P+N*w0;X=D[:,0,None,None]*qs[None,:,None]-D[:,1,None,None]*off+A[:,0,None,None];Z=D[:,1,None,None]*qs[None,:,None]+D[:,0,None,None]*off+A[:,1,None,None]
            ix=((X-x0)*S).astype(int);iz=((Z-z0)*S).astype(int);ok=(ix>=0)&(iz>=0)&(ix<w)&(iz<h);M=np.where(ok,G[iz.clip(0,h-1),ix.clip(0,w-1)],2);mx=M.max(2);inn=(M==1).all(2)
            stop=mx>1;first=np.where(stop.any(1),stop.argmax(1),len(qs)-1)
            enter=np.where(inn.any(1),inn.argmax(1),10**6);lost=(mx==0)&(np.arange(len(qs))[None]>enter[:,None]);first=np.minimum(first,np.where(lost.any(1),lost.argmax(1),10**6)) # out of the lot again at the back
            pr=pc@D.T;rel=pr-(A*D).sum(1);fr=rel.min(0);bk=rel.max(0);lat=pc@np.c_[-D[:,1],D[:,0]].T-(A*np.c_[-D[:,1],D[:,0]]).sum(1);lo,hi=lat.min(0),lat.max(0);walk=3.8 if r.get('s') and not r.get('c') else 0
            for m in range(len(P)):
                if enter[m]>=first[m] or gap[m]<-50:continue
                f=qs[first[m]];code=mx[m,first[m]] if first[m]<len(qs) else 0;beside=lo[m]>W/2-.3 or hi[m]<-W/2+.3;use=f-max(walk,0)
                if code==6 and f>max(fr[m]-3,4):end=f-.15;sc=100
                elif beside and f>fr[m]+4.6:end=min(f-.5,fr[m]+7);sc=70
                elif code==3 and use>4.6:end=f-.15;edge=min(abs(lo[m]),abs(hi[m]));sc=46-2*max(0,edge-2.2)
                elif beside and use>4.6 and f>fr[m]-1:end=f-.5;sc=36
                elif code==3 and use>2.4:end=f-.15;sc=14
                elif use>5.4:end=min(f-.5,max(fr[m]+5,6));sc=8
                else:continue
                if end<4:continue # no car fits
                side=abs(min(abs(lo[m]),abs(hi[m]))-W/2) if beside else 0
                sc+=-.45*abs(ang)-.25*end-1.2*min(side,8)-(0 if r['m'] else 22)-(14*rank if r['m'] else 0)-(30 if gap[m]<6 else 12 if gap[m]<9 else 0)+(2 if (lo[m]>0)==(flip>0) else 0)
                if best is None or sc>best[0]:best=(sc,A[m],D[m],end,1 if walk else 0,'garage' if code==6 else 'beside the house' if beside else 'in front of the house',0 if r['m'] else 1)
    return best
def band(mine):
    made.clear()
    return place(mine)
def keep(poly):
    q=(poly,);bb=poly.bounds
    for u in range(int(bb[0]//40),int(bb[2]//40)+1):
        for v in range(int(bb[1]//40),int(bb[3]//40)+1):made[u,v].append(q)
def place(mine):
    why.clear();got=[];order=sorted(mine,key=lambda q:0 if q[0] is not None else 1);log=[]
    for n,(L,k) in enumerate(order):
        H=F[k];c=H.centroid;t1=time.time()
        if L is not None:
            inside=[g for q in RT.query(L) for g,r in [R[q]] if r['k']=='service' and g.intersection(L.buffer(-2)).length>8]
            if inside and F[k].area>200:why['has a mapped driveway']+=1;continue
        b=None
        for slack,W in((-.1,3),(.1,2.6),(.9,2.5),(1.6,2.3)):
            b=find(L,k,slack,W)
            if b and b[0]>-25:break
        if time.time()-t1>3:print('slow:',round(time.time()-t1,1),'s at',round(c.x),round(c.y),'lot',round(L.area) if L is not None else None,flush=True)
        if not b:why['no room']+=1;log.append((round(c.x),round(c.y),round(L.area) if L is not None else 0));continue
        _,A,D,e,s,w,lane=b;B=A+D*e;why[w+(' from the lane' if lane else '')]+=1;nx=np.array([-D[1],D[0]]);hw=W/2+.3;poly=Polygon([A-D*.3+nx*hw,B+D*.2+nx*hw,B+D*.2-nx*hw,A-D*.3-nx*hw]);keep(poly)
        h=c if H.contains(c) else H.representative_point();rec=[round(float(v),1) for v in(h.x,h.y)]+[round(float(v),2) for v in(*A,*B)]+[W,s]
        got.append((rec,poly,L,k))
    return got,dict(why),log
from multiprocessing import get_context
items.sort(key=lambda q:F[q[1]].centroid.x);n=500;parts=[items[i:i+n] for i in range(0,len(items),n)] # batches from west to east
done=[]
with get_context('fork').Pool(3) as pool:
    for i,q in enumerate(pool.imap(band,parts,chunksize=1)):
        done.append(q)
        if i%10==0:print(i+1,'of',len(parts),'batches',round(time.time()-t0),'s',flush=True)
count=collections.Counter();log=[];got=[]
for g,w,l in done:got+=g;count.update(w);log+=l
# where two batches met, two may have taken the same ground: the later one looks again, now that all others are there
P=[g[1] for g in got];clash={max(a,b) for a,b in STRtree(P).query(P,predicate='intersects').T if a!=b and P[a].intersection(P[b]).area>.1};made.clear()
for n,g in enumerate(got):
    if n not in clash:keep(g[1])
again,w,l=place([(got[n][2],got[n][3]) for n in clash]);got=[g for n,g in enumerate(got) if n not in clash]+again;log+=l;count['no room']+=len(l);print(len(clash),'placed again where batches met,',len(l),'of them found no room')
why=count;out=collections.defaultdict(list)
for rec,poly,_,_ in got:
    bb=poly.bounds;x,z=rec[:2]
    for i in range(int((min(bb[0],x)-2-X0)//C),int((max(bb[2],x)+2-X0)//C)+1):
        for j in range(int((min(bb[1],z)-2-Z0)//C),int((max(bb[3],z)+2-Z0)//C)+1):out[f'{i}_{j}'].append(rec)
print(dict(why));print('no room: on no lot',sum(a==0 for *_,a in log),'| lot under 1500 m2',sum(0<a<1500 for *_,a in log),'| bigger',sum(a>=1500 for *_,a in log),[q for q in log if 0<q[2]<1500][::max(1,len(log)//25)][:25])
json.dump(out,open('raw/drives.json','w'),separators=(',',':'));json.dump([b[2:5] for b in bulbs],open('raw/bulbs.json','w'))
if not area:
    import os
    for i in range(NX):
        for j in range(NZ):
            p=f'public/data/city/{i}_{j}.json';o=json.load(open(p)) if os.path.exists(p) else {};l=out.get(f'{i}_{j}');o.pop('drives',None);o.pop('bulbs',None);b=[[x,z,rad,round(e[0],1),round(e[1],1)] for _,_,x,z,rad,e in bulbs if X0+i*C-rad-7<x<X0+(i+1)*C+rad+7 and Z0+j*C-rad-7<z<Z0+(j+1)*C+rad+7]
            if l:o['drives']=l
            if b:o['bulbs']=b
            if o:json.dump(o,open(p,'w'),ensure_ascii=False,separators=(',',':'))
print(round(time.time()-t0),'s')
