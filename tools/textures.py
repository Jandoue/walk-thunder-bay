"""Bakes the photo-scanned materials in raw/pbr (ambientCG, CC0) into the texture sets the page loads -> public/tex.   tools/py.sh tools/textures.py
Colour layers hold colour / average * 0.5, so the map still decides the colour and the scan adds the detail. Layers are stacked top to bottom, 1024 px each."""
import os,numpy as np
from PIL import Image
from scipy import ndimage as nd
S=1024;os.makedirs('public/tex',exist_ok=True);R=np.random.default_rng(5)
P=lambda n,k:f'raw/pbr/{n}/{n}_1K-JPG_{k}.jpg'
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
def col(n,flat=.9,sat=1.,gain=1.):
    a=lin(np.asarray(Image.open(P(n,'Color')).convert('RGB').resize((S,S),Image.LANCZOS)).astype('f4')/255);low=np.stack([nd.gaussian_filter(a[...,i],90,mode='wrap') for i in range(3)],-1);m=a.mean((0,1));a=a/(m*(1-flat)+low*flat);g=a.mean(-1,keepdims=True);a=g+(a-g)*sat;return np.clip((1+(a-1)*gain)*.5,0,1)
nrm=lambda n:np.asarray(Image.open(P(n,'NormalGL')).convert('RGB').resize((S,S),Image.LANCZOS)).astype('f4')/255
def noise(s,seed):
    a=nd.gaussian_filter(np.random.default_rng(seed).standard_normal((S,S)),s,mode='wrap');return a/a.std()
def from_h(h,k): # height (pixels) to normal map, green up
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k;L=np.sqrt(dx*dx+dy*dy+1);return np.stack([-dx/L,dy/L,1/L],-1)*.5+.5
y,x=np.mgrid[0:S,0:S]
def siding(): # lap siding, 8 boards of 12.5 cm in 1 m
    p=S/8;f=(y%p)/p;h=f*9+noise((.8),1)*.0;grain=nd.gaussian_filter(np.random.default_rng(2).standard_normal((S,S)),(.8,26),mode='wrap');grain/=grain.std();c=1+grain*.035+noise(40,3)*.03;c*=1-.62*np.clip(1-f/.075,0,1);c*=1-.1*np.clip((f-.93)/.07,0,1);return np.repeat(np.clip(c*.5,0,1)[...,None],3,-1),from_h(h+grain*.12,.35)
def ribs(): # profiled sheet metal, a rib every 20 cm
    f=(x%(S/5))/(S/5);h=np.clip(np.minimum((f-.3)/.07,(.7-f)/.07),0,1)*16;c=1+noise(60,4)*.05+noise(1,5)*.02;c*=1-.25*np.clip(1-np.abs(f-.28)/.03,0,1)-.3*np.clip(1-np.abs(f-.72)/.04,0,1);return np.repeat(np.clip(c*.5,0,1)[...,None],3,-1),from_h(nd.gaussian_filter(h,1.5,mode='wrap'),.35)
def shingle(): # laminated asphalt shingles, 7 courses of 14.3 cm in 1 m
    n=7;p=S/n;row=(y//p).astype(int)%n;f=(y%p)/p;c=np.ones((S,S));h=np.zeros((S,S))
    for r in range(n):
        e=np.sort(R.choice(np.arange(0,S,24),11,replace=False));k=np.searchsorted(e,x[0],side='right')%len(e);tone=R.uniform(.72,1.25,len(e))[k];up=R.integers(0,2,len(e))[k];m=row==r;edge=np.min([np.abs(x[0]-v) for v in e],0)<3
        c[m]=(np.broadcast_to(tone,(S,S))*np.where(np.broadcast_to(edge,(S,S)),.55,1))[m];h[m]=np.broadcast_to(up*5.,(S,S))[m]
    c=c*(1+noise(.9,6)*.16)*(1-.55*np.clip((f-.9)/.1,0,1));h=h+f*7+noise(1,7)*.5;return np.repeat(np.clip(c*.5,0,1)[...,None],3,-1)*np.array([1.02,1,.97]),from_h(nd.gaussian_filter(h,.8,mode='wrap'),.3)
def save(name,l):
    for k,i in(('c',0),('n',1)): Image.fromarray((np.clip(np.concatenate([q[i] for q in l]),0,1)*255+.5).astype('u1')).save(f'public/tex/{name}_{k}.jpg',quality=86,subsampling=0);print(name,k,os.path.getsize(f'public/tex/{name}_{k}.jpg')//1024,'KB')
save('ground',[(col('Grass004',.95,.8),nrm('Grass004')),(col('Asphalt012',.9,.25,.9),nrm('Asphalt012')),(col('Concrete034',.6,.6,1.5),nrm('Concrete034')),(col('Gravel022',.9,.6),nrm('Gravel022'))])
save('wall',[(col('Bricks059',.9,.9),nrm('Bricks059')),siding(),(col('Plaster003',.8,.5),nrm('Plaster003')),ribs(),(col('Bricks076A',.8,.7),nrm('Bricks076A')),shingle()])
# ---- leaves: twigs carrying scanned leaves, a spruce bough, bark
def cut(n,least):
    a=Image.open(P(n,'Color')).convert('RGB');o=Image.open(P(n,'Opacity')).convert('L');m=np.asarray(o)>128;l,k=nd.label(m);out=[]
    for i,s in enumerate(nd.find_objects(l)):
        if (l[s]==i+1).sum()<least: continue
        q=a.copy();q.putalpha(Image.fromarray(np.where(l==i+1,np.asarray(o),0).astype('u1')));out.append(q.crop((s[1].start,s[0].start,s[1].stop,s[0].stop)))
    return out
def level(im,mean=205): # leaf colour comes from the tree, so keep only light, shade and a little hue
    a=np.asarray(im).astype('f4');w=a[...,3]>200;m=a[w][:,:3].mean(0);g=a[...,:3]/m;l=g.mean(-1,keepdims=True);a[...,:3]=np.clip((l+(g-l)*.5)*mean,0,255);return Image.fromarray(a.astype('u1'),'RGBA')
def shade(im,k): a=np.asarray(im).astype('f4');a[...,:3]=np.clip(a[...,:3]*k,0,255);return Image.fromarray(a.astype('u1'),'RGBA')
def twig(leaves,size,count,seed):
    r=np.random.default_rng(seed);W=1024;im=Image.new('RGBA',(W,W),(0,0,0,0));from PIL import ImageDraw;d=ImageDraw.Draw(im);spots=[]
    for b in range(9):
        a=np.radians(-90+(b-4)*27+r.uniform(-8,8));L=r.uniform(300,420)*(1 if abs(b-4)<3 else .8);px,py=W/2,W*.62
        for s in range(12):
            nx,ny=px+np.cos(a)*L/12,py+np.sin(a)*L/12;d.line((px,py,nx,ny),fill=(96,78,60,255),width=int(9-s*.6));a+=r.uniform(-.14,.14);px,py=nx,ny
            if s>1: spots+=[(px,py,a+t*r.uniform(.5,1.2),s) for t in(-1,1)]
    r.shuffle(spots);spots=spots[:count];n=len(spots)
    for i,(px,py,a,s) in enumerate(spots):
        q=leaves[r.integers(len(leaves))];k=size*r.uniform(.7,1.15)/max(q.size);q=q.resize((max(8,int(q.width*k)),max(8,int(q.height*k*r.uniform(.72,1)))),Image.LANCZOS);h=q.height;pad=Image.new('RGBA',(h*2,h*2));pad.paste(q,(h-q.width//2,0));pad=shade(pad,.56+.5*i/n+r.uniform(-.08,.08)).rotate(-90-np.degrees(a),Image.BICUBIC);im.alpha_composite(pad.crop((0,0,h*2,h*2)),(int(max(0,min(W-2*h,px-h))),int(max(0,min(W-2*h,py-h)))))
    return im.resize((512,512),Image.LANCZOS)
maple=[level(q) for q in cut('LeafSet010',9000)];elm=[level(q) for q in cut('LeafSet014',9000)];bough=[level(q,190) for q in cut('LeafSet019',20000)];print('leaves',len(maple),len(elm),len(bough))
atlas=Image.new('RGBA',(1024,1024),(0,0,0,0));atlas.paste(twig(maple,185,150,1),(0,0));atlas.paste(twig(elm,165,165,2),(512,0))
b=max(bough,key=lambda q:q.width*q.height);b=b.rotate(-90,expand=True,resample=Image.BICUBIC);cell=Image.new('RGBA',(512,512));one=b.resize((int(b.width*470/b.height*1.1),470),Image.LANCZOS)
for a,k,px in((38,.62,150),(-38,.62,-150),(20,.8,70),(-20,.8,-70),(0,1,0)):
    q=one.resize((int(one.width*k),int(one.height*k)),Image.LANCZOS);p=Image.new('RGBA',(1024,1024));p.paste(q,(512-q.width//2,512-q.height));p=shade(p.rotate(-a,Image.BICUBIC),.8 if a else 1);cell.alpha_composite(p.crop((256,20,768,532)))
atlas.paste(cell,(0,512));bark=(col('Bark012',.8,.5)*255*1.1).clip(0,255).astype('u1');atlas.paste(Image.fromarray(bark).resize((512,512),Image.LANCZOS).convert('RGBA'),(512,512))
a=np.asarray(atlas).astype('f4').copy();al=a[...,3:]/255 # bleed leaf colour into the clear parts so edges never turn dark
num=np.stack([nd.gaussian_filter(a[...,i]*al[...,0],12) for i in range(3)],-1);den=nd.gaussian_filter(al[...,0],12)[...,None];fillc=np.where(den>1e-3,num/np.maximum(den,1e-3),150);a[...,:3]=a[...,:3]*al+fillc*(1-al);im=Image.fromarray(a.clip(0,255).astype('u1'),'RGBA');im.save('public/tex/leaves.png',optimize=True);print('leaves',os.path.getsize('public/tex/leaves.png')//1024,'KB')
v=Image.new('RGB',(2048,1024),(120,150,190));v.paste(im,(0,0),im);w=Image.open('public/tex/wall_c.jpg');[v.paste(w.crop((0,i*S,S,i*S+S)).resize((341,341)),(1024+(n%3)*341,(n//3)*341)) for n,i in enumerate((1,3,5,0,2,4))];v.save('dbg/tex.jpg')
