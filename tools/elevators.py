"""Grain elevators: hand-picked parts, measured on the LiDAR -> public/landmarks.json (drawn by public/landmarks.js).   tools/py.sh tools/elevators.py
Part: (kind, x1,z1, x2,z2, rough width, lowest, highest metres above the yard, options). The rough axis only says where to look; length, width and height are fitted."""
import sys,json,math,numpy as np
from area import *
M={k:np.memmap(f'raw/dem/{k}.u16','<u2','r',shape=(Z1-Z0,X1-X0)) for k in('dtm','dsm')}
CREAM,GREY,WHITE,OLD='#cfc8b6','#aeaba3','#d3d3cd','#98928a'
B=lambda *a,**k:('bins',a,k);T=lambda *a,**k:('tower',a,k);X=lambda *a,**k:('box',a,k)
E=[
dict(name='Viterra A elevator',was='Saskatchewan Wheat Pool 7, 1928',view=[-700,2450],color=CREAM,band='#27408f',parts=[
 B(-668,2405,-432,2405,34,28,42,sign=dict(end='a',text='A',w=5,h=5,y=26)),T(-411,2410,-324,2410,24,45,66,sign=dict(side='r',text='VITERRA',w=34,h=5,y=47)),B(-299,2405,-160,2405,34,28,42),
 X(-430,2408,-412,2408,14,18,42),X(-323,2408,-300,2408,14,18,42),X(-400,2377,-342,2377,45,6,24,color='#9a9c98',tex='metal'),X(-683,2395,-674,2410,14,8,44,color='#6f9bb0',tex='metal')]),
dict(name='Viterra B elevator',was='Stewart Elevator, 1923',view=[-760,2345],color=CREAM,band='#27408f',parts=[
 B(-648,2313,-502,2313,26,26,42,sign=dict(end='a',text='B',w=4.5,h=5,y=25)),B(-486,2313,-420,2313,26,26,42),T(-412,2312,-383,2312,26,45,66),B(-370,2313,-241,2313,26,26,42),X(-430,2331,-402,2331,18,8,26,color='#9a9c98',tex='metal')]),
dict(name='Canada Malting elevator',was='Bawlf Elevator, 1923',view=[-420,2212],color='#d2c9b4',parts=[
 B(-574,2238,-500,2238,16,26,42),B(-487,2234,-418,2234,26,26,42),T(-412,2234,-384,2234,26,45,66),B(-372,2234,-300,2234,26,26,42,sign=dict(side='l',text=['CANADA','MALTING'],w=46,h=12,y=17,fg='#55504a'))]),
dict(name='Manitoba Pool 3 elevator',was='Reliance Terminal, 1924; closed 1996',view=[-620,2205],color=GREY,parts=[
 B(-585,2174,-484,2174,34,26,42),B(-480,2174,-420,2174,34,26,42),T(-416,2174,-380,2174,34,45,64),B(-372,2174,-253,2174,34,26,42),X(-398,2192,-398,2218,36,8,26,color='#8d8a84',tex='metal')]),
dict(name='Thunder Bay Elevator bins',was='1909; only the silos remain',view=[-560,2520],color=OLD,parts=[B(-524,2496,-442,2496,24,26,40,bin=7.2,bare=1)]),
dict(name='UGG M elevator',was='Dominion Government Elevator, 1913; closed',view=[-470,2560],color='#b3c1c6',band='#4a86b8',parts=[
 B(-382,2578,-382,2627,80,26,42,bin=7.6,sign=[dict(side='l',text='M',w=4,h=3.6,y=None,fg='#f4f4f0'),dict(side='l',text='UGG',w=10,h=5,y=21,bg='#3f86c4',fg='#ffffff'),dict(side='r',text='UGG',w=10,h=5,y=21,bg='#3f86c4',fg='#ffffff')]),T(-418,2663,-346,2663,26,42,62),
 *[X(x,2630,x,2652,5,10,42,color='#8ea6b2',y0=18) for x in(-409,-393.5,-378,-362.5)],X(-416,2640,-348,2640,18,1,20,color='#5f88a6',tex='metal',h=14)]),
dict(name='Agricore S elevator',was='Davidson & Smith, 1914; closed',view=[-640,2772],color='#d9dad3',band='#1f8377',parts=[
 B(-585,2741,-501,2741,24,24,42,sign=dict(end='a',text='Agricore United',w=12,h=4,y=26,bg='#1d3566',fg='#ffffff')),B(-497,2741,-452,2741,20,24,44),T(-450,2742,-426,2742,20,45,66,color='#2e9486',tex='metal'),T(-404,2749,-373,2749,32,45,70),B(-369,2749,-155,2749,36,28,46,sign=dict(end='b',text=['Agricore','United'],w=15,h=8,y=25,bg='#1d3566',fg='#ffffff')),X(-427,2772,-375,2772,20,6,26,color='#a4a7a2',tex='metal')]),
dict(name='Parrish & Heimbecker elevator',was='Superior Terminal, 1922; closed 2013',view=[-720,2798],color='#a9a59b',parts=[B(-657,2812,-502,2812,20,26,42,bin=7.4),X(-499,2812,-484,2812,18,26,44),T(-481,2812,-466,2812,22,45,64)]),
dict(name='Richardson Main elevator',was='Eastern Terminal, 1916',view=[1880,-1300],color='#d6ceba',parts=[
 B(2003,-1437,2058,-1364,34,26,46),B(2076,-1339,2178,-1213,32,24,42),T(2183,-1211,2212,-1174,36,45,64,color='#cdb392'),B(2227,-1149,2281,-1082,38,26,46),X(2206,-1227,2232,-1188,40,8,26,color='#9b9a95',tex='metal',off=[9,-7])]),
dict(name='Saskatchewan Pool 4B elevator',was='1918, rebuilt after the 1945 explosion; closed',view=[2110,-1470],color='#bdb0a2',parts=[B(2174,-1441,2208,-1399,34,26,42),T(2220,-1384,2243,-1355,34,45,66,color='#b79a88'),X(2186,-1370,2214,-1332,30,5,26,color='#8d8a84',tex='metal')]),
dict(name='Saskatchewan Pool 4A elevator',was='1918; closed',view=[2390,-1180],color='#b9b2a7',parts=[
 B(2245,-1342,2337,-1224,76,26,44,sign=dict(end='b',text=['SASK','POOL 4'],w=26,h=12,y=20,bg='#23211f',fg='#ded8c8')),T(2288,-1393,2318,-1349,24,45,66),
 *[X(2262+6*i,-1362+8*i,2277+6*i,-1374+8*i,5,8,44,color='#a59c90',y0=14) for i in range(4)]]),
dict(name='Richardson Current River elevator',was='United Grain Growers A, 1927; Viterra C',view=[2290,-1660],color='#d4cdbb',parts=[
 B(2335,-1630,2436,-1503,36,26,44),T(2441,-1493,2470,-1456,36,45,66),B(2478,-1448,2611,-1280,36,26,44),X(2407,-1500,2436,-1462,34,8,30,color='#9b9a95',tex='metal')]),
dict(name='Manitoba Pool 2 elevator',was='CPR / King’s / Horn Elevator; closed 1977',view=[880,-560],color='#b9ad92',parts=[B(929,-520,943,-452,34,24,42),T(943,-438,947,-421,26,42,60)]),
dict(name='Ogilvie elevator and flour mill',was='closed',view=[-2330,6680],color='#c3c0b6',parts=[B(-2216,6672,-2251,6735,34,26,42),T(-2253,6743,-2267,6769,38,30,48),B(-2268,6775,-2288,6806,34,26,42),X(-2232,6776,-2242,6796,38,28,55,color='#b9a58e',win=1)]),
dict(name='Consolidated elevator',was='closed',view=[-4170,8060],color='#b4b2ab',parts=[B(-4130,8106,-4126,8162,30,26,46),B(-4103,8100,-4097,8156,14,26,46),X(-4138,8096,-4102,8092,18,40,56,win=1)]),
dict(name='Kam River elevator',was='closed; name uncertain, possibly Saskatchewan Pool 5',view=[-4460,8150],color='#b0aaa0',parts=[B(-4392,8188,-4385,8242,50,26,46),T(-4408,8170,-4374,8166,26,44,58)]),
dict(name='G3 elevator',was='Mission Terminal',view=[-1130,8850],color='#cfcabd',parts=[
 B(-1098,8880,-1048,8897,30,28,46),X(-1042,8900,-1025,8906,28,36,58),T(-1019,8909,-996,8916,30,54,68),B(-988,8921,-914,8946,30,26,46),B(-1022,8958,-902,8997,26,26,42),X(-1011,8925,-1020,8950,8,26,60,color='#a8a59c',y0=26),
 ('tank',(-855,8966,9.5),{}),('tank',(-836,8973,9.5),{}),('tank',(-817.5,8980,9.5),{}),('belt',(-914,8945,-817,8980),dict(w=3)) ]),
dict(name='Superior elevator',was='Parrish & Heimbecker and Cargill',view=[-1250,8880],color='#cbc8c0',parts=[
 B(-1214,8900,-1066,8953,62,26,46,sign=dict(end='a',text='SUPERIOR',w=18,h=4,y=27,bg='#eceae2',fg='#26292c')),T(-1154,8982,-1090,9005,28,45,70),*[X(-1139+14.3*i,8966+5*i,-1143+14.3*i,8976+5*i,6,16,48,color='#a7a49c',y0=18) for i in range(4)],
 ('belt',(-1062,9022,-874,9095),dict(w=4,legs=1)),('shed',(-1350,8852,-1254,8887,44),dict(color='#d8bd6a'))]),
]
def H(k,x,z):
    i,j=(x-X0).astype(int),(z-Z0).astype(int);return M[k][j,i].astype('f8')/100+100
def grid(a,b,w,pad=14):
    a,b=np.array(a,float),np.array(b,float);L=np.hypot(*(b-a));u=(b-a)/L;v=np.array([-u[1],u[0]]);s,t=np.meshgrid(np.arange(-pad,L+pad,.5),np.arange(-w/2-4,w/2+4,.5));x=a[0]+u[0]*s+v[0]*t;z=a[1]+u[1]*s+v[1]*t;return a,u,v,L,s,t,x,z
def top(x,z):return H('dsm',x,z)
out=[]
for e in E:
    p0=[p for p in e['parts'] if p[0] in('bins','tower')];xs=[];
    for _,a,k in p0:
        g=grid(a[:2],a[2:4],a[4]+30,25);h=H('dtm',g[6],g[7]);xs+=list(h[(h>183)&(h<215)].ravel()[::7])
    yard=float(np.percentile(xs,40)) if xs else 184.6;o=dict(name=e['name'],was=e['was'],view=e['view'],color=e['color'],band=e.get('band'),yard=round(yard,2),parts=[])
    for kind,a,k in e['parts']:
        k=dict(k)
        if kind=='tank': x,z,r=a;s=top(np.array([x-3,x,x+3]),np.array([z]*3));o['parts'].append(dict(k='tank',at=[x,z],r=r,y=round(float(np.median(s)),1)));continue
        if kind=='belt': s=np.linspace(0.03,.97,40);h=top(a[0]+(a[2]-a[0])*s,a[1]+(a[3]-a[1])*s);o['parts'].append(dict(k='belt',a=a[:2],b=a[2:4],ya=round(float(np.percentile(h[:14],75)),1),yb=round(float(np.percentile(h[-14:],75)),1),**k));continue
        if kind=='shed': o['parts'].append(dict(k='shed',a=a[:2],b=a[2:4],w=a[4],y=round(float(np.percentile(top(*grid(a[:2],a[2:4],a[4],0)[6:]),97)),1),**k));continue
        off=k.pop('off',[0,0]);A,u,v,L,s,t,x,z=grid((a[0]+off[0],a[1]+off[1]),(a[2]+off[0],a[3]+off[1]),a[4],14 if kind!='box' else 3);h=top(x,z)-yard;m=(h>a[5])&(h<a[6]);sm=m&(s>=0)&(s<=L);row=sm.sum(1)*.5/L;T0=t[row>.5,0]
        if not len(T0): T0=np.array([-a[4]/2+2,a[4]/2-2]);print('  ?? width',e['name'],kind,a[:4])
        t0,t1=T0.min(),T0.max()+.5;col=(m&(t>=t0)&(t<=t1)).sum(0)*.5/(t1-t0);S=s[0][col>.5]
        if kind=='box' or not len(S): s0,s1=0,L
        else: # the run of full columns around the middle
            i=np.argmin(abs(s[0]-L/2));good=col>.35;l=i
            while l>0 and good[max(0,l-5):l].any(): l-=1
            r=i
            while r<len(good)-1 and good[r+1:r+6].any(): r+=1
            s0,s1=float(s[0][l]),float(s[0][r])+.5
        q=h[m&(s>=s0)&(s<=s1)&(t>=t0)&(t<=t1)];y=k.pop('h',None) or (float(np.median(q)) if len(q) else a[6]*.7);y0=k.pop('y0',None);P=lambda s,t:[round(float(A[0]+u[0]*s+v[0]*t),2),round(float(A[1]+u[1]*s+v[1]*t),2)];c=(t0+t1)/2
        o['parts'].append(dict(k=kind,a=P(s0,c),b=P(s1,c),w=round(float(t1-t0),1),h=round(y,1),**({'y0':y0} if y0 else {}),**k));print(f"{e['name'][:26]:26} {kind:5} L {s1-s0:6.1f} W {t1-t0:5.1f} H {y:5.1f} cells {len(q)}")
    out.append(o);print('   yard',round(yard,1))
json.dump(out,open('public/landmarks.json','w'),separators=(',',':'),ensure_ascii=False)
