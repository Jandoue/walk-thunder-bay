"""Collision and bridges across the whole city. Usage: bots.py <part> <parts> [port]  (run parts side by side)"""
import sys,os,json,gzip,struct,glob,time;sys.path.insert(0,os.path.dirname(__file__))
from cdp import B,URL
part,parts=int(sys.argv[1]),int(sys.argv[2]);b=B(int(sys.argv[3]) if len(sys.argv)>3 else 9350+part,640,360)
def head(f): r=gzip.open(f).read(); n=struct.unpack('<I',r[:4])[0]; return json.loads(r[4:4+n])
C=[head(f) for f in sorted(glob.glob('public/data/c/*.gz'))]
towns=sorted([c for c in C if len(c['foot'])>150],key=lambda c:(c['i']*7+c['j']*13)%31)[part::parts][:9]
decks=[d for c in C for d in c['decks'] if d.get('r')][part::parts]
ok=lambda n,c,x='':print('PASS' if c else 'FAIL',n,x,flush=True)
t0=time.time()
try:
    b.open(URL+'#%f,%f,0'%tuple(towns[0]['foot'][0][:2]));tot=dict(walkers=0,inn=0,wet=0,moved=0,stuck=0)
    for c in towns:
        r=json.loads(b.js("""(async(pts)=>{const P=walk.P;let inn=0,wet=0,moved=0,stuck=0,n=0,s=5;const R=()=>(s=s*16807%2147483647)/2147483647;
          for(const [x0,z0] of pts){await walk.teleport(x0+6,z0+6);walk.P.bike=false;walk.keys.add('KeyW');walk.keys.add('ShiftLeft');P.yaw=Math.atan2(-(x0-P.x),-(z0-P.z));const x=P.x,z=P.z;for(let i=0;i<240;i++){walk.step(1/60);if(i%20==0)P.yaw+=(R()-.5)*1.5;if(walk.building(P.x,P.z)!==undefined)inn++;if(!walk.dry(P.x,P.z,P.y))wet++}const d=Math.hypot(P.x-x,P.z-z);moved+=d;n++;if(d<.3)stuck++;walk.keys.clear()}return JSON.stringify({walkers:n,inn,wet,moved,stuck})})(%s)""".replace("%s",json.dumps([f[:2] for f in c['foot'][::max(1,len(c['foot'])//40)]]))))
        for k in r: tot[k]+=r[k]
    ok('never inside a building or water, %d neighbourhoods'%len(towns),tot['inn']==0 and tot['wet']==0,tot)
    bad=0
    for d in decks:
        for p in (d['p'],d['p'][::-1]):
            r=json.loads(b.js("""(async p=>{const P=walk.P;await walk.teleport(p[0][0],p[0][1]);let off=0,i=1,k=0;walk.P.bike=false;walk.keys.add('KeyW');P.x=p[0][0];P.z=p[0][1];P.y=p[0][2]-.05;P.air=false;P.vy=0;P.y=walk.surface(P.x,P.z,P.y);while(i<p.length&&k++<60000){P.yaw=Math.atan2(-(p[i][0]-P.x),-(p[i][1]-P.z));walk.step(1/60);if([p[0],p[p.length-1]].some(q=>walk.building(q[0],q[1])!==undefined)){i=p.length;break}if(P.y<Math.min(p[i][2],p[i-1][2])-1)off++;if(Math.hypot(p[i][0]-P.x,p[i][1]-P.z)<.8)i++}walk.keys.clear();return JSON.stringify({done:i,of:p.length,off,at:p[0],stop:[P.x,P.y,P.z].map(Math.round)})})(%s)""".replace("%s",json.dumps(p))))
            if r['done']!=r['of'] or r['off']>20: bad+=1;print('  bridge',r,flush=True)
    ok('bridges %d, both ways'%len(decks),bad==0,'%d problems'%bad);print('errors',b.log[:3],round(time.time()-t0),'s')
finally: b.close()
