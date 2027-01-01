"""Photo of the live page from a chosen spot, to hold next to a real one. Usage: python3 tools/look.py <x> <z> <compass heading> [out=dbg/look.jpg] [vertical fov=65] [metres up=0]"""
import sys,os,time;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))+'/test')
from cdp import B,URL
a=sys.argv[1:];x,z,h=map(float,a[:3]);out=a[3] if len(a)>3 else 'dbg/look.jpg';fov=float(a[4]) if len(a)>4 else 65;up=float(a[5]) if len(a)>5 else 0;b=B(9371,1420,912)
try:
    b.open(URL);b.js('document.head.insertAdjacentHTML("beforeend","<style>body>*:not(canvas){display:none!important}</style>");0')
    b.js(f'''(async()=>{{await walk.teleport({x},{z});if({up}){{walk.toggleFly();walk.P.y+={up};walk.P.pitch=-.35}}walk.P.x={x};walk.P.z={z};walk.P.yaw={-h*3.14159265/180};walk.cam.fov={fov};walk.cam.updateProjectionMatrix()}})()''');t=time.time()
    while not b.js('walk.idle()&&walk.stream(walk.P.x,walk.P.z)==0') and time.time()-t<15: time.sleep(.3)
    b.js('walk.tick(40)');time.sleep(.8);b.shot(out);print(out,'page errors:',b.log[:4])
finally: b.close()
