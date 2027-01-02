"""Plans of drive-thru and pump lanes, to look at. tools/py.sh tools/test/bays.py [thru|gas] -> dbg/bays.png"""
import sys,json,gzip,struct,glob
from PIL import Image,ImageDraw
t=json.load(open('public/data/city/town.json'));K=sys.argv[1] if len(sys.argv)>1 else 'thru';L=[b for b in t['bays'] if b[0]==K]
if K=='gas':L=L[::max(1,len(L)//20)]
L=L[:20];W=340;R=60;im=Image.new('RGB',(W*5,W*((len(L)+4)//5)),'#dde4cc');C=800;X0=-12800;Z0=-9600;cache={}
def head(i,j):
    if (i,j) not in cache:
        try:r=gzip.open(f'public/data/c/{i}_{j}.bin.gz').read();n=struct.unpack('<I',r[:4])[0];cache[i,j]=json.loads(r[4:4+n])
        except FileNotFoundError:cache[i,j]={'roads':[],'foot':[]}
    return cache[i,j]
for k,b in enumerate(L):
    P=b[5];cx=sum(P[::2])/(len(P)//2);cz=sum(P[1::2])/(len(P)//2);S=W/2/R;t1=Image.new('RGB',(W,W),'#dde4cc');d=ImageDraw.Draw(t1);q=lambda x,z:((x-cx)*S+W/2,(z-cz)*S+W/2);seen={(int((x-X0)//C),int((z-Z0)//C)) for x in(cx-R,cx+R) for z in(cz-R,cz+R)}
    for h in [head(*s) for s in seen]:
        for r in h['roads']:
            if r['m'] or r['k']=='service':d.line([q(r['p'][i],r['p'][i+1]) for i in range(0,len(r['p']),2)],fill='#999' if r['m'] else '#bbb',width=int(r['w']*S))
        for f in h['foot']:d.polygon([q(f[i],f[i+1]) for i in range(0,len(f),2)],fill='#a65')
    d.line([q(P[i],P[i+1]) for i in range(0,len(P),2)],fill='#123',width=3);d.ellipse([q(P[0],P[1])[0]-4,q(P[0],P[1])[1]-4,q(P[0],P[1])[0]+4,q(P[0],P[1])[1]+4],fill='#0a0')
    a=0;stops=list(b[6])
    for i in range(2,len(P),2):
        l=((P[i]-P[i-2])**2+(P[i+1]-P[i-1])**2)**.5
        while stops and a+l>=stops[0]:
            f=(stops.pop(0)-a)/(l or 1);x,z=q(P[i-2]+(P[i]-P[i-2])*f,P[i-1]+(P[i+1]-P[i-1])*f);d.ellipse([x-4,z-4,x+4,z+4],fill='#d22')
        a+=l
    d.text((4,4),t['work'][b[1]][0],fill='#000');im.paste(t1,(W*(k%5),W*(k//5)))
im.save('dbg/bays.png')
