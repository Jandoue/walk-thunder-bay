"""Waits at a stop where a real bus is due and people are waiting: who gets on and off, and does it look right?   python3 tools/test/boarding.py [port] [folder for pictures] [?at= time] [seconds] [how many riders to send off here]"""
import sys,json,time
sys.path.insert(0,'tools/test')
from cdp import B,URL
b=B(int(sys.argv[1]) if len(sys.argv)>1 else 9381,1100,620);D=sys.argv[2] if len(sys.argv)>2 else 'dbg';AT=sys.argv[3] if len(sys.argv)>3 else '';N=int(sys.argv[4]) if len(sys.argv)>4 else 45
try:
    b.open(URL.split('#')[0]+('?at='+AT if AT else ''));b.js('window.__noAdapt=1;walk.P.fly||walk.toggleFly()');
    for _ in range(30):
        time.sleep(1)
        if b.js('walk.town.filled>=walk.town.N&&walk.bus.list.some(b=>b.on?.size)'):break
    time.sleep(3.5)
    print('riders on board',b.js("walk.folk.aboard().length"),'| buses, people in each:',b.js("walk.bus.list.filter(b=>b.on).map(b=>b.on.size).join(' ')"))
    r=json.loads(b.js("""JSON.stringify((()=>{const W=[...walk.town.walks.values()].filter(w=>w.to==='stop'&&w.b.stop),now=walk.town.time,L=[];for(const b of walk.bus.list){if(!b.trip||b.s===null||!b.r)continue;const q=b.trip.path;q.stops.forEach((s,i)=>{const d=s-b.s;if(d<60||d>700||i===q.stops.length-1)return;const p=walk.bus.point(q,s),n=W.filter(w=>Math.hypot(w.b.stop[0]-p[0],w.b.stop[1]-p[1])<12&&now-w.t0>Math.hypot(w.a.x-p[0],w.a.z-p[1])*1.28/1.1-20).length;if(n)L.push({id:b.id,d:Math.round(d),n,p})})}return L.sort((a,b)=>b.n*100-b.d-(a.n*100-a.d)).slice(0,5)})())"""));print('stops with people ahead of a bus:',[(q['id'],q['d'],q['n']) for q in r])
    if r: q=r[0];x,z,hx,hz=q['p'];i=q['id']
    else:
        i,x,z,hx,hz=json.loads(b.js("JSON.stringify((()=>{const b=walk.bus.list.filter(b=>b.trip&&b.on?.size).sort((a,b)=>b.on.size-a.on.size)[0];return [b.id,b.x,b.z,b.hx,b.hz]})())"))
    # from the sidewalk side, looking at the doors
    b.js("window.__b=()=>walk.bus.list.find(b=>b.id===%s);window.__cam=(x,z,y,tx,tz,ty)=>{walk.P.x=x;walk.P.z=z;walk.P.y=walk.ground(x,z)+y;walk.P.yaw=Math.atan2(x-tx,z-tz);walk.P.pitch=Math.atan2(ty-y,Math.hypot(tx-x,tz-z))}"%json.dumps(i))
    b.js(f"walk.teleport({x-hx*3-hz*11},{z-hz*3+hx*11})");b.js("walk.P.fly||walk.toggleFly()");last=None;k=0;t0=time.time();M=int(sys.argv[5]) if len(sys.argv)>5 else 0
    if M: print('made to get off here:',b.js(f"(()=>{{let n=0;for(const id of __b().on.keys()){{const q=walk.town.rides.get(id);if(!q?.on||n>={M})continue;q.B=[{x},{z}];q.out=walk.town.time+200;n++}}return n}})()"))
    b.js(f"""window.__log=[];window.__t=setInterval(()=>{{const b=__b();if(!b)return;const near=Math.hypot(b.x-({x}),b.z-({z}))<30&&b.o;if(near){{const p=b.o.position,y=b.o.rotation.y,c=Math.cos(y),s=Math.sin(y),L=(u,w)=>[p.x+c*u+s*w,p.z-s*u+c*w],a=L(5.6,-8.2),t=L(0,-2.4);__cam(a[0],a[1],1.55,t[0],t[1],1.35)}}else __cam({x-hx*5-hz*9},{z-hz*5+hx*9},2.2,{x},{z},1);__log.push([+(performance.now()/1e3).toFixed(1),Math.round(b.u*3.6),+(b.open||0).toFixed(1),b.on?.size,[...(b.on?.values()||[])].filter(q=>q.way&&!q.out).length,[...(b.on?.values()||[])].filter(q=>q.out).length,walk.folk.list.filter(p=>p.waits&&Math.hypot(p.x-({x}),p.Z-({z}))<20).length,+Math.hypot(b.x-({x}),b.z-({z})).toFixed(0)])}},50)""")
    while time.time()-t0<N:
        s=json.loads(b.js("JSON.stringify(__log[__log.length-1]||[])"))
        if s and s[2]>.5 and k<7: b.shot(f'{D}/board{k}.jpg');k+=1;time.sleep(1.3)
        elif time.time()-t0>6 and last is None: b.shot(f'{D}/wait.jpg');last=1
        else: time.sleep(.4)
    b.shot(f'{D}/end.jpg');l=json.loads(b.js('JSON.stringify(__log)'));print('bus',i,'| time, km/h, doors, on board, walking in, walking out, waiting, metres to the stop');prev=None
    for q in l:
        key=(q[2]>.5,q[3],q[4],q[5],q[6])
        if key!=prev and q[7]<80: print(q)
        prev=key
    print(b.js("JSON.stringify(walk.bus.about(__b()).rows.slice(0,7))"));print('fps',b.js('new Promise(r=>{let n=0,t=performance.now();(function f(){n++;const d=performance.now()-t;d>2000?r(Math.round(n/d*1000)):requestAnimationFrame(f)})()})'),'errors',b.log[:4])
finally:b.close()
