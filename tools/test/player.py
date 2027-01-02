"""You on foot and in the air: walk, jump, punch, crash, pick the bike up, fly and land, drive a parked car, ride along, take a bus. python3 tools/test/player.py [foot|air|car|bus] [port] [folder for pictures]"""
import sys,os,json,time;sys.path.insert(0,os.path.dirname(__file__))
from cdp import B,URL
what=sys.argv[1] if len(sys.argv)>1 else 'foot';port=int(sys.argv[2]) if len(sys.argv)>2 else 9351;out=sys.argv[3] if len(sys.argv)>3 else 'dbg'
b=B(port,960,540);ok=lambda n,c,x='':print('PASS' if c else 'FAIL',n,x,flush=True)
def tap(k,t=.05): b.key(k);time.sleep(t);b.key(k,False)
def mouse(t,btn='left',x=480,y=300): b.c('Input.dispatchMouseEvent',type=t,x=x,y=y,button=btn,clickCount=1)
def click(btn='left'): mouse('mousePressed',btn);mouse('mouseReleased',btn)
def pic(n):
    if not b.js('[...walk.cam.position].every(Number.isFinite)'): print('FAIL the camera is nowhere at',n)
    b.shot(f'{out}/{what}_{n}.jpg')
J=lambda e:json.loads(b.js(f'JSON.stringify({e})'))
def wait(e,s):
    t=time.time()
    while time.time()-t<s:
        if b.js(f'!!({e})'): return True
        time.sleep(.1)
    return False
STREET="(async()=>{const c=[...walk.chunks.values()].filter(c=>c.ready),r=c.flatMap(c=>c.d.roads).filter(r=>r.m&&r.n&&r.k=='residential'&&Math.hypot(r.p[2]-r.p[0],r.p[3]-r.p[1])>80)[0];await walk.teleport(r.p[0],r.p[1],r.p[2],r.p[3])})()"
FPS='new Promise(r=>{let n=0,t=performance.now();(function f(){n++;const d=performance.now()-t;d>1500?r(Math.round(n/d*1000)):requestAnimationFrame(f)})()})'
try:
    b.open(URL+'?at=2026-10-07T12:05');b.js('window.__noAdapt=1');click();time.sleep(.3)
    if what=='foot':
        b.js(STREET);time.sleep(1);tap('KeyB');time.sleep(1.2);ok('off the bike',not b.js('walk.P.bike') and b.js('!!walk.parked'));b.js('walk.P.pitch=-1.1');time.sleep(.3);pic('down');b.js('walk.P.pitch=-.5');b.key('KeyW');b.key('ShiftLeft');time.sleep(1);pic('run');v=b.js('walk.me.W.speed');b.key('KeyW',False);b.key('ShiftLeft',False);ok('run',6<v<7.5,round(v,1))
        y=b.js('walk.P.y');b.key('Space');time.sleep(.35);h=b.js('walk.P.y')-y;b.key('Space',False);ok('jump',.6<h<1.3,round(h,2));time.sleep(.8);b.js('walk.P.pitch=-.05');click();time.sleep(.1);pic('punch');time.sleep(.5);click('right');time.sleep(.2);pic('kick')
        tap('KeyV');time.sleep(1);pic('behind');tap('KeyV');tap('KeyB');time.sleep(.3);ok('bike called',b.js('walk.door?.label')=='Get on the bike',b.js('walk.door?.label'));tap('KeyE');time.sleep(.8);ok('on the bike again',b.js('walk.P.bike'))
        b.key('KeyW');b.key('AltLeft');time.sleep(2.2);b.key('KeyW',False);b.key('AltLeft',False)
        b.js("(()=>{walk.crash(9)})()");time.sleep(.5);pic('crash1');time.sleep(.6);pic('crash2');ok('fell',b.js('!!walk.fallen&&!!walk.parked.r'))
        ok('on your feet, without the bike',wait('!walk.fallen&&!walk.P.bike',9));time.sleep(1);d=J('[walk.parked.x-walk.P.x,walk.parked.z-walk.P.z,walk.parked.r.still,walk.parked.r.at[1]-walk.ground(walk.parked.x,walk.parked.z)]');print('  bike lies',[round(float(x),2) for x in d]);b.js('walk.P.yaw=Math.atan2(-(walk.parked.x-walk.P.x),-(walk.parked.z-walk.P.z));walk.P.pitch=-.35');time.sleep(.3);pic('lies')
        b.js('(()=>{const P=walk.P,q=walk.parked,d=Math.hypot(q.x-P.x,q.z-P.z);P.x=q.x-(q.x-P.x)/d*1.3;P.z=q.z-(q.z-P.z)/d*1.3})()');time.sleep(.3);ok('E picks it up',b.js('walk.door?.label')=='Pick up the bike',b.js('walk.door?.label'));tap('KeyE');time.sleep(.2);pic('lift');time.sleep(.7);ok('riding',b.js('walk.P.bike'));pic('riding')
        tap('KeyB');time.sleep(.3);hit=b.js("(()=>{const p=walk.walkers.seen.filter(p=>walk.town.age[p.id]>=18&&!p.on)[0];if(!p)return null;walk.P.x=p.x-p.hx*1.2;walk.P.z=p.Z-p.hz*1.2;walk.P.y=walk.surface(walk.P.x,walk.P.z,walk.P.y+5);walk.P.yaw=Math.atan2(-p.hx,-p.hz);window.__q=p;return p.id})()")
        if hit is not None: time.sleep(.1);click();time.sleep(.5);pic('hit');ok('somebody goes down',b.js('!!__q.downed'));ok('and gets up',wait('!__q.downed',9))
        else: print('  nobody near to hit')
    if what=='air':
        b.js(STREET);tap('KeyB');time.sleep(1.2);b.js('window.__t=[];(function f(){const c=walk.cam.position;__t.push([performance.now(),c.x,c.y,c.z]);window.__t&&requestAnimationFrame(f)})()');tap('KeyF')
        for i in range(4): time.sleep(.3);pic(f'up{i}')
        b.js('walk.P.pitch=.12');b.key('KeyW');time.sleep(1);b.js('walk.P.pitch=-.05');pic('go');b.key('ShiftLeft');time.sleep(2.2);b.js('walk.P.yaw+=.3');time.sleep(.12);pic('boost');v=b.js('walk.me.F.speed');ok('boost',v>150,round(v));print('  fps',b.js(FPS));b.key('ShiftLeft',False);b.key('KeyW',False);time.sleep(2.5);pic('hover');ok('hovers when you let go',b.js('walk.me.F.speed')<6)
        ok('not inside a building',b.js('!(walk.roof(walk.P.x,walk.P.z)>walk.P.y)'))
        b.key('KeyE');time.sleep(.3);ok('E frees the mouse',not b.js('!!document.pointerLockElement'));b.key('KeyE',False);time.sleep(.3);ok('and takes it back',b.js('!!document.pointerLockElement'))
        tap('KeyF');t=time.time();time.sleep(.8);pic('down');ok('lands',wait('!walk.P.fly',12),round(time.time()-t,1));time.sleep(.15);pic('land');time.sleep(1);pic('stand');J4=J('__t');j=max(((c[1]-a[1])**2+(c[2]-a[2])**2+(c[3]-a[3])**2)**.5/max(1,c[0]-a[0]) for a,c in zip(J4,J4[1:]));print('  fastest the camera moved',round(j*1000),'m/s')
    if what=='car':
        b.js('walk.teleport(0,0)');wait('walk.town.filled>=walk.town.N',25);ok('a parked car',wait("walk.fleet.stand.some(v=>!v.curb&&v.kind!=='semi'&&v.y1!==undefined)",15))
        b.js("(()=>{const P=walk.P,v=walk.fleet.stand.filter(v=>!v.curb&&v.kind!=='semi'&&v.y1!==undefined).sort((a,b)=>Math.hypot(a.x-P.x,a.z-P.z)-Math.hypot(b.x-P.x,b.z-P.z))[0];P.bike=false;const c=Math.cos(v.yaw),s=Math.sin(v.yaw);P.x=v.x-c*1.5+s*2;P.z=v.z+s*1.5+c*2;P.y=walk.surface(P.x,P.z,v.y1+.5);P.yaw=v.yaw-1.2;})()");time.sleep(.4);print('  prompt:',b.js('walk.door?.label'));pic('before');tap('KeyE');time.sleep(.6);ok('in the car',b.js("walk.ride.on?.k")=='drive');pic('seat')
        b.js("(async()=>{const c=[...walk.chunks.values()].filter(c=>c.ready),r=c.flatMap(c=>c.d.roads).filter(r=>r.m&&r.n&&Math.hypot(r.p[2]-r.p[0],r.p[3]-r.p[1])>110)[0],v=walk.ride.on.v,a=Math.atan2(-(r.p[2]-r.p[0]),-(r.p[3]-r.p[1]));v.yaw=a;v.ax=r.p[0]-Math.sin(a)*8;v.az=r.p[1]-Math.cos(a)*8;v.y1=undefined;v.y0=undefined;})()");time.sleep(.4);a=J('[walk.ride.on.v.x,walk.ride.on.v.z]');b.key('KeyW');time.sleep(3);pic('drive');c=J('[walk.ride.on.v.x,walk.ride.on.v.z,walk.ride.on.v.v]');ok('drives',((a[0]-c[0])**2+(a[1]-c[1])**2)**.5>10,c[2]);tap('KeyV');b.key('KeyA');time.sleep(.8);b.key('KeyA',False);pic('outside');b.key('KeyW',False);b.key('KeyS');time.sleep(2.0);b.key('KeyS',False);b.key('Space');time.sleep(1.2);b.key('Space',False);print('  fps',b.js(FPS));tap('KeyV');tap('KeyE');time.sleep(.6);ok('out again',b.js('!walk.ride.on'));pic('out');ok('the car stays there',b.js('walk.fleet.left.length')==1)
        ok('a car that waits',wait("walk.fleet.list.some(v=>v.near&&v.v<.3&&v.y1!==undefined&&v.kind!=='semi'&&v.len<7&&walk.fleet.aboard(v).length<4)",25));r=None;e=time.time()+15
        while not r and time.time()<e: r=b.js("(()=>{const v=walk.fleet.list.find(v=>v.near&&v.v<.3&&v.y1!==undefined&&v.kind!=='semi'&&v.len<7&&walk.fleet.aboard(v).length<4);if(!v)return;const c=Math.cos(v.yaw),s=Math.sin(v.yaw),P=walk.P;P.x=v.x+c*1.4+s*2;P.z=v.z-s*1.4+c*2;P.y=walk.surface(P.x,P.z,v.y1+.5);const d=walk.ride.find();d?.act();return d?.label})()");time.sleep(.1)
        time.sleep(1);print('  ',r);ok('ride along',b.js("walk.ride.on?.k")=='ride',r);pic('along');time.sleep(5);pic('along2');print('  speed',b.js('walk.ride.on?.v.v'));tap('KeyE');ok('stops for you and lets you out',wait('!walk.ride.on||(walk.ride.on.v.v<.5)',15))
    if what=='bus':
        ok('buses',wait('walk.bus.list.some(b=>b.r&&b.s!==null&&b.u>3)',20),b.js('walk.bus.list.length'));r=b.js("(async()=>{const n=b=>{const q=b.trip?.path,s=q?.stops.find(s=>s>b.s+15);return s===undefined||Math.abs(b.gap)>150||!(b.u>3)?1e9:s-b.s},b=walk.bus.list.filter(b=>b.r&&b.x!==undefined&&b.s!==null).sort((a,b)=>n(a)-n(b))[0];window.__b=b;walk.P.bike=false;await walk.teleport(b.x+4,b.z+4)})()");wait('__b.o',10);k="(()=>{const b=walk.bus.list.find(x=>x.id===__b.id);window.__b=b;const q=b.trip.path,i=q.stops.findIndex(s=>s>b.s+15),p=walk.bus.point(q,q.stops[i]),P=walk.P;const [x,z]=walk.settle(p[0]-p[3]*4.5,p[1]+p[2]*4.5);P.x=x;P.z=z;P.y=walk.surface(x,z,P.y+3);P.yaw=Math.atan2(-(b.x-x),-(b.z-z))})()";b.js(k)
        ok('it stops for you',wait("__b=walk.bus.list.find(x=>x.id===__b.id),__b.door&&__b.open>.95",50),b.js('[__b.s,__b.open,__b.gap].join()'));b.js("(()=>{const d=__b.door,P=walk.P;P.x=d.x+.3*d.rx;P.z=d.z+.3*d.rz})()");time.sleep(.3);print('  prompt',b.js('walk.door?.label'));tap('KeyE');time.sleep(1.5);print('  asked',b.js('__b.s'));pic('in');ok('on it',b.js("walk.ride.on?.k")=='bus');wait('!walk.ride.on?.q.way',20);time.sleep(1);pic('seat');b.js('walk.P.yaw+=1.3');time.sleep(.3);pic('window');print('  prompt',b.js('walk.door?.label'));tap('KeyE');ok('lets you off at the next stop',wait('!walk.ride.on',75),b.js('__b=walk.bus.list.find(x=>x.id===__b.id),[__b.s,__b.gap,__b.ask,__b.dwell,__b.open,walk.ride.on?.leaving].join()'));time.sleep(.5);pic('off')
    print('errors',b.log[:4])
finally: b.close()
