"""Every enterable door: prompt, E to go in, walk round, blocked by counters, E to come out at the same door. Pictures in dbg/room_*.jpg"""
import sys,os,json,time;sys.path.insert(0,os.path.dirname(__file__))
from cdp import B,URL
b=B(9372,1280,800);ok=lambda n,c,x='':print('PASS' if c else 'FAIL',n,x,flush=True)
E=json.load(open('public/edits.json'));E=[e for e in E if any(i.get('enter') for f in e.get('faces',{}).values() for i in f['items'])]
S=lambda:json.loads(b.js('JSON.stringify({room:!!walk.room,x:walk.room?walk.room.x:walk.P.x,z:walk.room?walk.room.z:walk.P.z,door:walk.door&&walk.door.label,ui:getComputedStyle(document.querySelector("#use")).display!=="none"})'))
tap=lambda k:(b.key(k),b.key(k,False))
try:
    b.open(URL);b.js('document.querySelector("#start").style.display="none";0')
    for e in E:
        b.js('walk.teleport(%f,%f).then(()=>0)'%tuple(e['at']))
        for n,d in enumerate(json.loads(b.js('JSON.stringify([...walk.chunks.values()].flatMap(c=>c.doors||[]))'))):
            go=lambda k:b.js('(async()=>{await walk.teleport(%f,%f);walk.P.yaw=%f})()'%(d['x']+d['nx']*k,d['z']+d['nz']*k,__import__('math').atan2(d['nx'],d['nz'])))
            go(6);time.sleep(.4);ok('no prompt from 6 m',not S()['ui']);go(1.5);time.sleep(.4);s=S();ok('prompt at the door',s['ui'] and s['door']=='Enter '+d['name'],s['door']);b.shot('dbg/room_0.jpg')
            tap('KeyE');time.sleep(1.6);s=S();ok('E goes in',s['room'],s);b.shot('dbg/room_1.jpg')
            b.key('KeyW');time.sleep(3);b.key('KeyW',False);s=S();ok('counter stops you',7.3<s['z']<8,round(s['z'],2));b.shot('dbg/room_2.jpg')
            r=json.loads(b.js('''(()=>{const r=walk.room,P=walk.P;let bad=0,s=3,seen=new Set();const R=()=>(s=s*16807%2147483647)/2147483647;for(let i=0;i<20000;i++){if(i%40==0)P.yaw=R()*6.283;walk.keys.add('KeyW');walk.step(1/30);seen.add((r.x|0)+','+(r.z|0));if(r.x<.2||r.z<.2||r.x>r.w-.2||r.z>r.d-.2||r.solids.some(b=>r.x>b[0]&&r.x<b[2]&&r.z>b[1]&&r.z<b[3]))bad++}walk.keys.clear();return JSON.stringify({bad,seen:seen.size})})()'''));ok('never through furniture or walls',r['bad']==0 and r['seen']>8,r)
            for i,(x,z,y,p) in enumerate([(1.5,10.3,-.75,-.02),(4,8.2,3.14,0),(6.2,5.3,.9,-.15)]):b.js(f'walk.room.x={x};walk.room.z={z};walk.P.yaw={y};walk.P.pitch={p};0');time.sleep(.4);b.shot(f'dbg/room_{i+3}.jpg')
            b.js('walk.room.x=walk.room.exit[0];walk.room.z=walk.room.exit[1]-1;walk.P.yaw=Math.PI;walk.P.pitch=0;0');time.sleep(.4);ok('prompt to leave',S()['door']=='Go outside');tap('KeyE');time.sleep(1.2);s=S();ok('E comes out at the same door',not s['room'] and abs(s['x']-d['x'])+abs(s['z']-d['z'])<2,s);b.shot('dbg/room_6.jpg')
            g=b.js('walk.gl.info.memory.geometries+","+walk.gl.info.memory.textures')
            for _ in range(4): b.js('walk.enter(walk.door||[...walk.chunks.values()].flatMap(c=>c.doors||[])[%d]).then(()=>new Promise(r=>setTimeout(r,200))).then(()=>walk.leave())'%n)
            h=b.js('walk.gl.info.memory.geometries+","+walk.gl.info.memory.textures');ok('rooms are freed again',int(h.split(',')[1])-int(g.split(',')[1])<4,g+' -> '+h)
            b.js('walk.enter([...walk.chunks.values()].flatMap(c=>c.doors||[])[%d])'%n);b.js('walk.teleport(0,0)');ok('search or map from inside takes you out',not S()['room'])
    print('errors',b.log[:4])
finally: b.close()
