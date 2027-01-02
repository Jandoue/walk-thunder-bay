"""Follows real buses for a while: how fast they go, where they stop and why.   python3 tools/test/buses.py [port] [which bus] [seconds]"""
import sys,json,time
sys.path.insert(0,'tools/test')
from cdp import B,URL
b=B(int(sys.argv[1]) if len(sys.argv)>1 else 9371,900,500);k=int(sys.argv[2]) if len(sys.argv)>2 else 0;N=int(sys.argv[3]) if len(sys.argv)>3 else 45
try:
    b.open(URL);b.js('window.__noAdapt=1');time.sleep(6)
    L=json.loads(b.js("JSON.stringify(walk.bus.list.filter(b=>b.trip&&b.s>200).map(b=>b.id))"));print('buses',len(L));i=L[k%len(L)]
    b.js("window.__b=()=>walk.bus.list.find(b=>b.id===%s)"%json.dumps(i));b.js("(async()=>{const b=__b();await walk.teleport(b.x+15,b.z+15,b.x,b.z);walk.P.fly||walk.toggleFly()})()");time.sleep(3)
    b.js("""window.__log=[];window.__t=setInterval(()=>{const b=__b();if(!b)return;walk.P.x=b.x+12;walk.P.z=b.z+12;walk.P.y=walk.ground(b.x,b.z)+22;const q=b.trip.path,n=q.stops.find(s=>s>b.s-2),v=b.v&&b.v.at?b.v:null;__log.push({t:performance.now(),s:b.s,u:b.u,gap:b.gap,next:n-b.s,lane:!!v,door:!!b.door,held:!!b.held,x:b.x,z:b.z})},250)""");time.sleep(N)
    l=json.loads(b.js("clearInterval(__t);JSON.stringify(__log)"));d=(l[-1]['t']-l[0]['t'])/1e3;slow=[q for q in l if q['u']<3];why=lambda q:'at or near a stop' if q['next']<35 or q['door'] else 'lane, light or traffic' if q['lane'] else 'NO REASON'
    c={}
    for q in slow:c[why(q)]=c.get(why(q),0)+1
    J=max((((a['x']-e['x'])**2+(a['z']-e['z'])**2)**.5 for a,e in zip(l,l[1:])),default=0)
    print('bus',i,'%d s, %d m, top %.0f km/h, behind %d..%d m, now %d | in a lane %d%% | slow %d%%'%(d,l[-1]['s']-l[0]['s'],max(q['u'] for q in l)*3.6,min(q['gap'] for q in l),max(q['gap'] for q in l),l[-1]['gap'],100*sum(q['lane'] for q in l)/len(l),100*len(slow)/len(l)),c,'| longest step %.1f m'%J)
    print(' '.join('%d%s'%(q['u']*3.6,'D' if q['door'] else '') for q in l[::6]))
    print(b.js("""JSON.stringify((()=>{const w=walk.walkers.seen.filter(p=>p.waits).length,b=__b(),i=walk.bus.about(b);return [i.id,i.rows.filter(r=>/now|stop|time/i.test(r[0])),'waiting near: '+w]})())"""),b.errors if hasattr(b,'errors') else '')
finally:b.close()
