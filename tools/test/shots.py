"""Screenshots across the city. Usage: shots.py <part> <parts>"""
import sys,os,time,json;sys.path.insert(0,os.path.dirname(__file__))
from cdp import B,URL
S=[('westfort',"go('Frederica Street.*Brown|Brown Street.*Frederica')"),('fw',"go('Victoria Avenue East & |Victoria Avenue.*May')"),('intercity',"go('Intercity Shopping|Intercity')"),('lu',"go('Lakehead University')"),
 ('airport',"at(-8400,7600,.6,45)"),('kam',"go('James Street.*Frederica|James Street South & ');"),('current',"go('Boulevard Lake|Boulevard')"),('airfw',"at(-4200,6200,2.6,160)"),
 ('airpa',"at(1000,1200,.9,220)"),('elev',"at(1500,4200,1.2,110)"),('high',"at(-3000,2500,-1.9,900)"),('hill',"go('Hillcrest Park')")]
part,parts=map(int,sys.argv[1:3]);b=B(9360+part)
try:
    b.open(URL)
    b.js("""window.__noAdapt=1;document.querySelector("#start").style.display="none";window.go=async r=>{const p=walk.W.places.find(p=>new RegExp(r).test(p[0]));if(!p)throw Error('no '+r);await walk.teleport(...p.slice(2))};
window.at=async(x,z,yaw,up)=>{await walk.teleport(x,z);walk.toggleFly();walk.P.x=x;walk.P.z=z;walk.P.y+=up;walk.P.yaw=yaw;walk.P.pitch=up>300?-.45:-.22};0""")
    for n,j in S[part::parts]:
        t=time.time()
        try: b.js(f'({j.rstrip(";")}).then(()=>0)')
        except Exception as e: print(n,e);continue
        t1=time.time()-t
        while not b.js('walk.idle()&&walk.stream(walk.P.x,walk.P.z)==0') and time.time()-t<12: time.sleep(.3)
        b.js('walk.tick(40)');time.sleep(.8);b.shot(f'dbg/v_{n}.jpg');print(n,'there in %.1fs, all in %.1fs'%(t1,time.time()-t),b.js('[walk.chunks.size,walk.gl.info.render.triangles,walk.gl.info.render.calls].join(" ")'),flush=True)
    print(b.log[:5])
finally: b.close()
