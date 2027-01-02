"""Plan of lots, houses and driveways around a point, to look at. tools/py.sh tools/test/drives.py <x> <z> [radius] -> dbg/drives.png; reads raw/drives.json"""
import sys,json,gzip,struct,glob,math
sys.path.insert(0,'tools')
from PIL import Image,ImageDraw
from pyproj import Transformer
from area import *
cx,cz=map(float,sys.argv[1:3]);R=float(sys.argv[3]) if len(sys.argv)>3 else 110;W=1200;S=W/2/R;im=Image.new('RGB',(W,W),'#dde4cc');d=ImageDraw.Draw(im);q=lambda x,z:((x-cx)*S+W/2,(z-cz)*S+W/2)
T=Transformer.from_crs('EPSG:4326',CRS,always_xy=True);ij=[(i,j) for i in range(int((cx-R-X0)//C),int((cx+R-X0)//C)+1) for j in range(int((cz-R-Z0)//C),int((cz+R-Z0)//C)+1)];H=[]
for i,j in ij:
    r=gzip.open(f'public/data/c/{i}_{j}.bin.gz').read();n=struct.unpack('<I',r[:4])[0];H.append(json.loads(r[4:4+n]))
for h in H:
    for r in h['roads']:
        if r['m'] or r['k']=='service':d.line([q(r['p'][i],r['p'][i+1]) for i in range(0,len(r['p']),2)],fill='#999' if r['m'] else '#bba',width=int(r['w']*S))
for x,z,r in json.load(open('raw/bulbs.json')):d.ellipse([q(x-r,z-r),q(x+r,z+r)],fill='#999')
for v in json.load(open('raw/drives.json')).items():
    if tuple(map(int,v[0].split('_'))) in ij:
        for x,z,a,b,c,e,w,s in v[1]:d.line([q(a,b),q(c,e)],fill='#333',width=int(w*S));d.line([q(c,e),q(x,z)],fill='#d22')
for h in H:
    for f in h['foot']:d.polygon([q(f[i],f[i+1]) for i in range(0,len(f),2)],fill='#a65')
for fn in glob.glob('raw/parcels/*.json'):
    for g in json.load(open(fn))['features']:
        if not g['geometry']:continue
        for P in (g['geometry']['coordinates'] if g['geometry']['type']=='MultiPolygon' else [g['geometry']['coordinates']]):
            x,z=T.transform(P[0][0][0],P[0][0][1])
            if abs(x-cx)<R+200 and abs(-z-cz)<R+200:d.line([q(a,-b) for a,b in (T.transform(*p[:2]) for p in P[0])],fill='#27f',width=1)
im.save('dbg/drives.png')
