"""Plan of the buildings around a point, to match a photo with footprints. Usage: tools/py.sh tools/site.py <x> <z> [radius m]  -> dbg/site.png"""
import sys,json,gzip,struct,math
from PIL import Image,ImageDraw
from area import *
cx,cz=map(float,sys.argv[1:3]);R=float(sys.argv[3]) if len(sys.argv)>3 else 75;W=1000;S=W/2/R
im=Image.new('RGB',(W,W),'#dde4cc');d=ImageDraw.Draw(im);q=lambda x,z:((x-cx)*S+W/2,(z-cz)*S+W/2);H=[]
for i in range(int((cx-R-X0)//C),int((cx+R-X0)//C)+1):
    for j in range(int((cz-R-Z0)//C),int((cz+R-Z0)//C)+1):
        r=gzip.open(f'public/data/c/{i}_{j}.bin.gz').read();n=struct.unpack('<I',r[:4])[0];H.append(json.loads(r[4:4+n]))
pt=lambda p:[q(p[i],p[i+1]) for i in range(0,len(p),2)]
for h in H:
    for r in h['roads']:
        if len(r['p'])>3:d.line(pt(r['p']),fill='#fff' if r.get('m') else '#eee',width=max(1,int(r['w']*S)))
for h in H:
    for f in h['foot']:
        p=[(f[i],f[i+1]) for i in range(0,len(f),2)];x=sum(a for a,b in p)/len(p);z=sum(b for a,b in p)/len(p)
        if max(abs(x-cx),abs(z-cz))>R:continue
        A=abs(sum(p[i][0]*p[i-1][1]-p[i-1][0]*p[i][1] for i in range(len(p)))/2);d.polygon(pt(f),fill='#765')
        d.text(q(x,z),f'{x:.0f},{z:.0f}\n{A:.0f} m2',fill='#fff',anchor='mm')
        if A>250:
            print(f'{x:.1f},{z:.1f}',round(A),'m2')
            for k in range(len(p)):
                a,b=p[k],p[(k+1)%len(p)];L=math.dist(a,b);d.text(q((a[0]+b[0])/2,(a[1]+b[1])/2),str(k),fill='#c00');print('  edge',k,a,b,f'{L:.1f} m')
    for s in h['signs']:
        if max(abs(s[1]-cx),abs(s[3]-cz))<R:print('sign',s)
im.save('dbg/site.png')
# LiDAR heights of the building under the point: front to back (rows) along its length (columns), metres above the lowest ground beside it
import numpy as np;from shapely.geometry import Polygon,Point
hit=[Polygon(list(zip(f[::2],f[1::2]))) for h in H for f in h['foot']];hit=[p for p in hit if p.contains(Point(cx,cz))]
if hit:
    P=max(hit,key=lambda p:p.area);M={k:np.memmap(f'raw/dem/{k}.u16','<u2','r',shape=(Z1-Z0,X1-X0)) for k in('dtm','dsm')};at=lambda k,x,z:M[k][int(z-Z0),int(x-X0)]/100+100
    r=np.array(P.minimum_rotated_rectangle.exterior.coords)[:4];a,b=r[1]-r[0],r[2]-r[1];o=r[0]
    if np.hypot(*a)<np.hypot(*b):o,a,b=r[1],b,-a
    A,B=np.hypot(*a),np.hypot(*b);g=min(at('dtm',*c) for c in P.exterior.coords);print(f'rectangle {A:.1f} x {B:.1f} m from {o.round(1)} along {(a/A).round(3)} across {(b/B).round(3)}, lowest ground {g:.2f}')
    for v in np.arange(-.5,B+1,1):
        print(f'{v:5.1f} m:',' '.join(f"{at('dsm',*q)-g:4.1f}" if P.buffer(1).contains(Point(q)) else '   .' for u in np.arange(1,A,max(1,A/24)) for q in [o+a/A*u+b/B*v]))
