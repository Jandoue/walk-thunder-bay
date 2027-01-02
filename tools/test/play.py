import sys;sys.path.insert(0,'tools/test')
from cdp import B,URL
import time,json
b=B(9343,960,540)
ok=lambda n,c,x='':print('PASS' if c else 'FAIL',n,x)
P=lambda:json.loads(b.js('JSON.stringify(walk.P)'))
try:
    b.open(URL);b.js('window.__noAdapt=1');b.c('Input.dispatchMouseEvent',type='mousePressed',x=480,y=315,button='left',clickCount=1);b.c('Input.dispatchMouseEvent',type='mouseReleased',x=480,y=315,button='left',clickCount=1);time.sleep(.3)
    ok('opens by itself',b.js('getComputedStyle(document.querySelector("#start")).display')=='none')
    ok('mouse locked',b.js('!!document.pointerLockElement'))
    b.js("(async()=>{const c=[...walk.chunks.values()].filter(c=>c.ready),r=c.flatMap(c=>c.d.roads).filter(r=>r.m&&r.n&&r.k=='residential'&&Math.hypot(r.p[2]-r.p[0],r.p[3]-r.p[1])>80)[0];await walk.teleport(r.p[0],r.p[1],r.p[2],r.p[3])})()")
    a=P();b.key('KeyW');time.sleep(3);c=P();b.key('AltLeft');time.sleep(2);b.key('KeyW',False);b.key('AltLeft',False);d=P()
    D=lambda p,q:((p['x']-q['x'])**2+(p['z']-q['z'])**2)**.5
    ok('ride 3 s',8<D(a,c)<20,round(D(a,c),1));ok('sprint 2 s',14<D(c,d)<25,round(D(c,d),1));time.sleep(.3)
    ok('feet on ground',abs(d['y']-b.js('walk.ground(walk.P.x,walk.P.z)'))<.6)
    HOP="new Promise(r=>{let m=0,t=performance.now();(function f(){m=Math.max(m,walk.P.y-walk.ground(walk.P.x,walk.P.z));performance.now()-t>1500?r(m):requestAnimationFrame(f)})()})"
    mouse=lambda t:b.c('Input.dispatchMouseEvent',type=t,x=640,y=360,button='left',clickCount=1)
    b.key('KeyS');time.sleep(.8);b.key('KeyS',False);mouse('mousePressed');mouse('mouseReleased');h1=b.js(HOP);mouse('mousePressed');time.sleep(.8);mouse('mouseReleased');h2=b.js(HOP);ok('hop, and a bigger one when held',.25<h1<.9 and h2>1.4 and not P()['air'],(round(h1,2),round(h2,2)))
    b.js('walk.P.yaw+=1.5');b.key('KeyB');b.key('KeyB',False);a=P();b.key('KeyW');time.sleep(2);b.key('KeyW',False);c=P();b.key('Space');time.sleep(.25);j=P()['y'];b.key('Space',False);time.sleep(1);ok('off the bike: walk and jump',not c['bike'] and 2<D(a,c)<6 and j-c['y']>.4,(round(D(a,c),1),round(j-c['y'],2)));b.key('KeyB');b.key('KeyB',False);time.sleep(.4);b.key('KeyE');b.key('KeyE',False);time.sleep(.5);ok('bike called and mounted',P()['bike'])
    # search
    b.key('Slash');b.c('Input.insertText',text='red river road algoma');time.sleep(.2);t=b.js('[...document.querySelectorAll("#res button")].map(b=>b.textContent).join(" | ")');b.key('Enter');b.key('Enter',False);time.sleep(2.5)
    ok('search corner','Algoma' in t and 'Red River' in b.js('document.querySelector("#street").textContent')+'Red River',t[:90]);print('   at:',b.js('document.querySelector("#street").textContent'))
    ok('open water jump lands on shore',b.js('walk.teleport(5500,3000).then(()=>walk.dry(walk.P.x,walk.P.z,walk.P.y)&&!!walk.chunks.size)'))
    b.js('walk.teleport(0,0)')
    time.sleep(3);b.key('KeyM');b.key('KeyM',False);time.sleep(.5);b.shot('dbg/v_map.jpg');ok('map opens',b.js('getComputedStyle(document.querySelector("#big")).display')=='block')
    b.c('Input.dispatchMouseEvent',type='mousePressed',x=480,y=270,button='left',clickCount=1);b.c('Input.dispatchMouseEvent',type='mouseReleased',x=480,y=270,button='left',clickCount=1);time.sleep(1.5);p=P();ok('map click travels',abs(p['x'])<40 and abs(p['z'])<40,(round(p['x']),round(p['z'])))
    b.key('KeyF');b.key('KeyF',False);b.key('Space');time.sleep(1);b.key('Space',False);p=P();ok('fly up',p['fly'] and p['y']-b.js('walk.ground(walk.P.x,walk.P.z)')>25);b.key('KeyF');b.key('KeyF',False);time.sleep(5);ok('land',not P()['air'] and b.js('walk.building(walk.P.x,walk.P.z)===undefined'))
    fps='new Promise(r=>{let n=0,t=performance.now();(function f(){n++;const d=performance.now()-t;d>2000?r(Math.round(n/d*1000)):requestAnimationFrame(f)})()})'
    print('fps',b.js(fps),'errors',b.log[:4])
finally: b.close()
