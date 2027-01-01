"""Flies across the whole city: streaming, unloading, frame rate."""
import sys,os,json;sys.path.insert(0,os.path.dirname(__file__))
from cdp import B,URL
b=B(9349,1280,720)
try:
    b.open(URL)
    r=json.loads(b.js('''(async()=>{document.querySelector("#start").style.display="none";const P=walk.P,path=[[0,0],[-2500,3200],[-4200,6200],[-6000,9000],[-9000,7000],[-5000,0],[3500,-5500]];await walk.teleport(0,0);walk.toggleFly();P.y+=60;let n=0,worst=0,mx=0,tri=0,t0=performance.now(),last=t0,slow=0,g0=walk.gl.info.memory.geometries;
      for(let i=1;i<path.length;i++){const [a,c]=path[i-1],[d,e]=path[i],L=Math.hypot(d-a,e-c);for(let s=0;s<L;){await new Promise(requestAnimationFrame);const t=performance.now(),dt=t-last;last=t;n++;if(dt>50)slow++;worst=Math.max(worst,dt);s+=Math.min(dt,100)*.75;P.x=a+(d-a)*s/L;P.z=c+(e-c)*s/L;P.y=walk.ground(P.x,P.z)+70;P.yaw=Math.atan2(-(d-a),-(e-c));mx=Math.max(mx,walk.chunks.size);tri=Math.max(tri,walk.gl.info.render.triangles)}}
      return JSON.stringify({seconds:Math.round((last-t0)/1000),fps:Math.round(n/(last-t0)*1000),framesOver50ms:slow,of:n,worstMs:Math.round(worst),maxChunks:mx,chunksNow:walk.chunks.size,maxTriangles:tri,geometries:[g0,walk.gl.info.memory.geometries],textures:walk.gl.info.memory.textures,heapMB:Math.round(performance.memory.usedJSHeapSize/1e6)})})()'''))
    print('PASS' if r['fps']>=30 and r['maxChunks']<60 and not b.log else 'FAIL','flight across the city',r,b.log[:3])
finally: b.close()
