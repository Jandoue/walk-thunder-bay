import json,subprocess,time,base64,requests,websocket,sys,os,tempfile
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..'))
def _bind():
    try: return next(l.split('=',1)[1].strip() for l in open(os.path.join(ROOT,'.env')) if l.startswith('BIND='))
    except Exception: return '127.0.0.1'
URL=os.environ.get('WALK_URL') or f'http://{_bind()}:8091/'
class B:
    def __init__(s,port=9333,w=1280,h=720,gpu=True):
        s.port=port;d=os.path.join(ROOT,f'dbg/prof{port}')
        f=['--use-angle=gl-egl','--ignore-gpu-blocklist','--enable-gpu'] if gpu else ['--use-angle=swiftshader','--enable-unsafe-swiftshader']
        s.p=subprocess.Popen(['/snap/bin/chromium','--headless=new',f'--remote-debugging-port={port}','--remote-allow-origins=*',f'--user-data-dir={d}',f'--window-size={w},{h}','--hide-scrollbars','--no-first-run',*f,'about:blank'],stdout=subprocess.DEVNULL,stderr=open(d+'.log','w'),start_new_session=True)
        for _ in range(60):
            try: t=[x for x in requests.get(f'http://127.0.0.1:{port}/json').json() if x['type']=='page'][0];break
            except Exception: time.sleep(.3)
        s.ws=websocket.create_connection(t['webSocketDebuggerUrl'],timeout=90);s.i=0;s.log=[]
        s.c('Runtime.enable');s.c('Page.enable');s.c('Network.enable');s.c('Network.setCacheDisabled',cacheDisabled=True);s.c('Emulation.setDeviceMetricsOverride',width=w,height=h,deviceScaleFactor=1,mobile=False)
    def c(s,m,**p):
        s.i+=1;s.ws.send(json.dumps(dict(id=s.i,method=m,params=p)));me=s.i
        while True:
            r=json.loads(s.ws.recv())
            if r.get('id')==me:
                if 'error' in r: raise Exception(r['error'])
                return r['result']
            if r.get('method')=='Runtime.exceptionThrown': d=r['params']['exceptionDetails'];s.log.append(d.get('exception',{}).get('description',d['text']))
            if r.get('method')=='Runtime.consoleAPICalled' and r['params']['type'] in('error','warning'): s.log.append(' '.join(str(a.get('value',a.get('description')))for a in r['params']['args'])[:1500])
    def js(s,e):
        r=s.c('Runtime.evaluate',expression=e,returnByValue=True,awaitPromise=True)
        if 'exceptionDetails' in r: raise Exception(r['exceptionDetails'].get('exception',{}).get('description'))
        return r['result'].get('value')
    def shot(s,f): open(f,'wb').write(base64.b64decode(s.c('Page.captureScreenshot',format='jpeg',quality=88)['data']))
    def key(s,k,down=True): s.c('Input.dispatchKeyEvent',type='keyDown' if down else 'keyUp',code=k,key=k)
    def open(s,u):
        t=time.time();s.c('Page.navigate',url=u)
        while time.time()-t<80:
            time.sleep(.5)
            try:
                if s.js('!!window.walk&&getComputedStyle(document.querySelector("#start")).display=="none"'): break
            except Exception: pass
            if any('Error' in l and 'main.js' in l for l in s.log) and not s.js('!!window.walk'): raise SystemExit('page broke: '+s.log[0])
        return round(time.time()-t,1)
    def close(s):
        try: s.c('Browser.close')
        except Exception: pass
        try: s.p.wait(8)
        except Exception: os.killpg(s.p.pid,15)
