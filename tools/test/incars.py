# Pictures of the inside of vehicles: incars.py <folder> <port> <time> <kinds, such as 0,1,2,3,taxi,schoolbus>
import sys;sys.path.insert(0,'tools/test')
from cdp import B,URL
import time,json
b=B(int(sys.argv[2]),1100,620);D=sys.argv[1];AT=sys.argv[3];KIND=sys.argv[4].split(',')
try:
    b.open(URL+'?at='+AT);b.js('window.__noAdapt=1')
    for _ in range(30):
        time.sleep(1)
        if b.js('walk.town.filled>=walk.town.N'):break
    b.js("walk.P.fly||walk.toggleFly()");time.sleep(4)
    b.js("window.V=[-3.4,-1.6,1.75,0,2.4,1];setInterval(()=>{const v=window.C;if(!v||v.y1===undefined)return;const s=Math.sin(v.yaw),c=Math.cos(v.yaw),k=v.kind?1:v.len/4.6,L=(u,w)=>[v.x+c*u+s*w*k,v.z-s*u+c*w*k],a=L(V[0],V[1]),t=L(V[3],V[4]);walk.P.x=a[0];walk.P.z=a[1];walk.P.y=v.y1+V[2];walk.P.yaw=Math.atan2(a[0]-t[0],a[1]-t[1]);walk.P.pitch=Math.atan2(V[5]-V[2],Math.hypot(a[0]-t[0],a[1]-t[1]))},12)")
    for k in KIND:
        sel="v.kind===%s"%json.dumps(k) if not k.isdigit() else "!v.kind&&(h=>h<.4?0:h<.72?1:h<.92?2:3)(v.look)===%s"%k
        for TRY in range(4):
         r=b.js("(async()=>{const L=walk.sim.cars.filter(v=>(%s)&&!v.gone&&!v.pause);let c=L.sort((a,b)=>walk.fleet.aboard(b).length-walk.fleet.aboard(a).length)[%d];if(!c)return 'none of '+L.length;window.C=null;await walk.teleport(c.x+8,c.z+8);walk.P.fly||walk.toggleFly();await new Promise(r=>setTimeout(r,2600));const N=walk.fleet.list.filter(v=>(%s));N.sort((a,b)=>walk.fleet.aboard(b).length-walk.fleet.aboard(a).length);window.C=N[0];return C?C.id+' '+JSON.stringify(walk.fleet.about(C).rows.slice(0,2)):'not near'})()"%(sel,TRY*3,sel))
         if r!='not near':break
        big=k in('box','garbage','tanker','semi','fire','plow','dump','schoolbus')
        b.js("V=%s"%('[-6.5,2.5,2.6,0,5,2]' if k=='schoolbus' else '[-4.6,-3.6,2.5,0,2.2,1.9]' if big else '[-2.9,-1.7,1.75,0,2.3,1]' ));time.sleep(.8);b.shot(f'{D}/c_{k}.jpg');print(k,r)
    print(b.js("(()=>{const l=walk.sim.cars.filter(v=>!v.kind).slice(0,1500).map(v=>walk.fleet.aboard(v).length);return 'people per car '+(l.reduce((a,b)=>a+b,0)/l.length).toFixed(2)+' of '+l.length})()"),'drawn inside',b.js('walk.fleet.riders.join()'),'calls',b.js('walk.gl.info.render.calls'),'errors',b.log[:3])
    print('fps',b.js('new Promise(r=>{let n=0,t=performance.now();(function f(){n++;const d=performance.now()-t;d>2000?r(Math.round(n/d*1000)):requestAnimationFrame(f)})()})'))
finally:b.close()
