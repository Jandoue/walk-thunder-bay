import * as T from 'three';
async function layers(url, n) { // photo-scanned materials, one under the other in the picture -> one texture with n layers
  const S = 1024; let d; try { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = S; c.height = S * n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); d = new Uint8Array(g.getImageData(0, 0, S, S * n).data.buffer); } catch (e) { console.error('texture', url, e.message); const t = new T.DataArrayTexture(new Uint8Array(n * 4).fill(128), 1, 1, n); t.needsUpdate = true; return t; }
  const t = new T.DataArrayTexture(d, S, S, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const [GC, GN, WC, WN] = await Promise.all([layers('tex/ground_c.jpg', 4), layers('tex/ground_n.jpg', 4), layers('tex/wall_c.jpg', 6), layers('tex/wall_n.jpg', 6)]);
export const WALLS = { c: { value: WC }, n: { value: WN } };
const NOISE = `float h1(float n){n=fract(n*.1031+.137);n*=n+33.33;n*=n+n;return fract(n);} float h2(vec2 p){p=mod(p,1021.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;
export const SUN = new T.Vector3(Math.sin(4.02) * Math.cos(.66), Math.sin(.66), -Math.cos(4.02) * Math.cos(.66)).normalize();
// The light of the moment. night.js keeps it up to date; where nobody does (the model viewer) it is a clear afternoon.
const V = (...a) => ({ value: new T.Vector3(...a) });
export const DAY = { low: V(.46, .60, .70), top: V(.10, .26, .55), glow: V(0, 0, 0), cloud: V(1, 1, 1), moon: V(0, -1, 0), spin: { value: new T.Matrix3() }, dark: { value: 0 }, level: { value: 1 }, direct: { value: 1 }, homes: { value: .3 }, shops: { value: .9 } };
const skyOf = u => Object.assign(u, { sun: { value: SUN }, skyLow: DAY.low, skyTop: DAY.top, skyGlow: DAY.glow });
const SKY = `uniform vec3 sun,skyLow,skyTop,skyGlow; vec3 skyCol(vec3 d){ float h=max(d.y,0.); vec3 c=mix(skyLow,skyTop,pow(h,.55)); float s=max(dot(d,sun),0.), az=max(0.,dot(normalize(d.xz+1e-4),normalize(sun.xz+1e-4))*.5+.5); c+=skyGlow*pow(az,4.)*exp(-h*5.)*.75; return c+mix(vec3(1.,.5,.2),vec3(1.,.8,.55),smoothstep(0.,.3,sun.y))*(pow(s,8.)*.10+pow(s,900.)*6.)*smoothstep(-.02,.02,sun.y); }`;
// Street lights and headlights as a picture from above, 1 m per dot: red = street lights, green = headlights, blue and alpha = how high the ground under them is. Every lit material of three.js reads it.
export const LAMPS = { size: 256, k: { x: 0, y: 0, z: 0, w: 0 }, map: null };
{ const s = LAMPS.size, t = LAMPS.map = new T.DataTexture(new Uint8Array(s * s * 4), s, s); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; t.clone = () => t; // the same picture in every material
  for (const k of ['lambert', 'standard', 'physical']) Object.assign(T.ShaderLib[k].uniforms, { lampT: { value: t }, lampK: { value: LAMPS.k } });
  T.ShaderChunk.lights_pars_begin = 'uniform sampler2D lampT; uniform vec4 lampK;\n' + T.ShaderChunk.lights_pars_begin;
  T.ShaderChunk.lights_fragment_end = `#if defined( RE_IndirectDiffuse )
 if(lampK.w>0.){ vec3 lw=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz; vec2 lu=(lw.xz-lampK.xy)/${s}.; vec2 le=abs(lu-.5); if(max(le.x,le.y)<.5){ vec4 q=texture2D(lampT,lu); float up=max((vec4(normal,0.)*viewMatrix).y,0.), fade=lampK.w*smoothstep(.5,.42,max(le.x,le.y)), h1=lw.y-lampK.z-(q.b-.5)*100., h2=lw.y-lampK.z-(q.a-.5)*100.;
 irradiance+=fade*(vec3(1.,.76,.47)*q.r*2.*smoothstep(8.5,5.,h1)*(.4+.6*up)*4.6+vec3(1.,.92,.78)*q.g*smoothstep(2.6,.7,h2)*(.9+.1*up)*5.); } }
#endif
` + T.ShaderChunk.lights_fragment_end; }
export const HAZE = new T.Color('#b4c9d6');
// Facades are drawn in the shader: siding, brick, windows, doors and storefronts from wall length and height.
const CURVE = 'float cd=distance(transformed.xz,cameraPosition.xz);transformed.y-=cd*cd/14.8e6;';
export function wallMaterial(curve) {
  const m = new T.MeshStandardMaterial({ roughness: .9 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aW; attribute vec4 aS; varying vec4 vW; flat varying vec4 vS;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=aW; vS=aS;' + (curve ? CURVE : ''));
    s.uniforms.wc = WALLS.c; s.uniforms.wn = WALLS.n; s.uniforms.dark = DAY.dark; s.uniforms.homes = DAY.homes; s.uniforms.shops = DAY.shops;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float dark,homes,shops; uniform mediump sampler2DArray wc,wn; vec2 bump; varying vec4 vW; flat varying vec4 vS; float glassy; ${NOISE}
float bx(float v,float a,float b){float f=fwidth(v)*.7+1e-4;return smoothstep(a-f,a+f,v)*(1.-smoothstep(b-f,b+f,v));}
float rect(vec2 p,vec2 a,vec2 b){return bx(p.x,a.x,b.x)*bx(p.y,a.y,b.y);}
vec3 pal(float r,float st){ r*=8.;
 if(st<1.5) return r<1.?vec3(.86,.85,.80):r<2.?vec3(.72,.70,.62):r<3.?vec3(.55,.63,.68):r<4.?vec3(.80,.76,.62):r<5.?vec3(.62,.66,.56):r<6.?vec3(.88,.88,.87):r<7.?vec3(.50,.47,.43):vec3(.60,.36,.29);
 if(st<2.5) return r<3.?vec3(.50,.33,.27):r<5.?vec3(.58,.42,.33):r<7.?vec3(.66,.57,.46):vec3(.42,.31,.27);
 if(st<3.5) return r<3.?vec3(.78,.74,.65):r<5.?vec3(.66,.64,.60):vec3(.82,.80,.76);
 if(st<5.5&&st>4.5) return r<3.?vec3(.62,.67,.70):r<6.?vec3(.74,.74,.71):vec3(.40,.50,.56);
 return vec3(.67,.66,.62);}`).replace('#include <color_fragment>', `
 float st=vS.x, seed=vS.y, front=vS.z, wid=vS.w, L=vW.x, sx=vW.y, y=vW.z, eh=vW.w; glassy=0.;
 vec3 c=pal(h1(seed),st); float fx=fwidth(sx)+fwidth(y); bool reds=st<1.5&&h1(seed)*8.>=7.; float ly=st<1.5?(y<.35?2.:reds?0.:1.):st<2.5?0.:st>4.5&&st<5.5?3.:2.; vec2 wu=vec2(sx,-y)/(ly<.5?1.05:ly>1.5&&ly<2.5?2.4:1.); bump=texture(wn,vec3(wu,ly)).xy*2.-1.; vec3 scan=texture(wc,vec3(wu,ly)).rgb*2.;
 if(st<1.5){ c=mix(vec3(dot(c,vec3(.33))),c,.85); c=mix(c,vec3(.56,.55,.52),1.-step(.35,y)); }
 else if(st<2.5){ float row=floor(y/.08); vec2 b=vec2(fract(sx/.23+.5*mod(row,2.)),fract(y/.08)); float q=clamp(1.-fx*11.,0.,1.); c*=mix(1.,(.88+.24*h2(vec2(floor(sx/.23+.5*mod(row,2.)),row))),q); c=mix(c,vec3(.66,.62,.56),q*.6*max(1.-step(.05,b.x),1.-step(.13,b.y))); }
 else if(st>4.5&&st<5.5) c*=.9+.1*sin(sx*21.)*clamp(1.-fx*6.,0.,1.);
 else if(st>6.5){ float t=fract(sx/7.)*2.-1.; c*=.62+.45*sqrt(max(0.,1.-t*t)); c*=.9+.14*vn(vec2(sx*.8,y*.06)); }
 c*=mix(vec3(1.),sqrt(max(scan,0.)),.75); c*=.93+.12*vn(vec2(sx*.6,y*.4)+seed); c*=1.-.18*smoothstep(.9,.0,y)*vn(vec2(sx*2.3,y*5.)+seed);
 float fh=st<1.5?2.75:3.5, nf=max(1.,floor((eh+.35)/fh)), bw0=st<.5?3.:st>5.5?3.2:3.4, n=max(1.,floor(L/bw0)), bw=L/n, b=floor(sx/bw), u=(fract(sx/bw)-.5)*bw, f=floor(y/fh), v=y-f*fh;
 vec3 gl=mix(vec3(.10,.13,.16),vec3(.20,.25,.29),h2(vec2(b+seed,f))); float r=h2(vec2(b+wid*7.3,f+seed)), win=0., fr=0.;
 if(st<.5&&L>2.4&&f<nf&&y>0.){ float ww=.45+.3*h1(seed+2.); if(r>.3){ win=rect(vec2(u,v),vec2(-ww,.95),vec2(ww,2.15)); fr=rect(vec2(u,v),vec2(-ww-.1,.85),vec2(ww+.1,2.25)); fr=max(fr,0.); win*=1.-bx(u,-.025,.025); }
  if(f<.5&&b==floor(h1(wid)*n)&&h1(wid+3.)>.45){ win=0.; float d=rect(vec2(u,v),vec2(-.47,.3),vec2(.47,2.35)); fr=rect(vec2(u,v),vec2(-.57,.3),vec2(.57,2.45)); c=mix(c,vec3(.9),fr); c=mix(c,pal(h1(seed+9.),1.)*.55,d); fr=0.; } }
 if(st>.5&&st<1.5&&L>2.9&&L<9.&&h1(wid)>.45&&eh>2.1){ float hw=min(L*.5-.35,2.5); float d=rect(vec2(sx-L*.5,y),vec2(-hw,.0),vec2(hw,2.1)); c=mix(c,vec3(.84,.83,.8)*(1.-.22*bx(fract(y/.52),0.,.06)),d); }
 if(st>1.5&&st<4.5&&f<nf&&L>2.6&&!(front>.5&&f<.5)&&y>0.){ if(r>.12){ win=rect(vec2(u,v),vec2(-.62,.95),vec2(.62,2.65)); fr=rect(vec2(u,v),vec2(-.72,.8),vec2(.72,2.8)); win*=1.-bx(v,1.78,1.83);} }
 if(st>5.5&&st<6.5&&f<nf&&y>0.){ win=rect(vec2(u,v),vec2(-bw*.5+.25,.55),vec2(bw*.5-.25,2.75)); win*=1.-bx(u,-.03,.03); c=mix(c,vec3(.78),bx(v,3.05,3.5)); }
 if(front>.5&&y<3.75&&y>0.&&eh>2.8){ float top=min(eh-.2,3.75), band=top-.75; vec3 ac=pal(h1(seed+5.),h1(seed+6.)>.5?1.:2.)*.62; c=mix(c*.8,ac,bx(y,band,top)); float m=bw*.5; win=bx(y,.5,band-.12)*(1.-bx(fract(sx/m)*m,0.,.09)); fr=0.; c=mix(c,vec3(.2),bx(y,.42,band)*(1.-win));
  if(b==floor(h1(wid+1.)*n)){ float d=rect(vec2(u,y),vec2(-.55,.03),vec2(.55,2.3)); win=mix(win,d*(1.-bx(u,.42,.47)),rect(vec2(u,y),vec2(-.65,0.),vec2(.65,2.4))); } }
 if(win>.01&&front<.5){ float hw=st<.5?.45+.3*h1(seed+2.):.62, lo=.95, hi=st<1.5?2.15:2.65, k=h2(vec2(b+wid*3.1,f+seed*1.7)); if(st<5.5){ vec3 cloth=mix(vec3(.80,.77,.70),vec3(.62,.60,.58),h1(k*91.)); float side=k>.35?smoothstep(.0,.02,abs(u)-hw*(.45+.4*k)):0.; vec3 cu=cloth*(.62+.2*sin(u*75.)); float bl=k<.35?step(hi-(hi-lo)*k*2.2,v):0.; gl=mix(gl,cu*.62,side*.8); gl=mix(gl,cloth*(.5+.2*step(.25,fract(v/.05))),bl*.8); } gl*=mix(.38,1.,smoothstep(hi,hi-.2,v)); gl*=mix(.6,1.,smoothstep(hw,hw-.07,-u)); }
 if(fr>.01&&st<4.5){ c*=1.-.42*bx(v,.62,.82)*bx(abs(u),-1.,st<.5?.55+.3*h1(seed+2.):.74); }
 c=mix(c,st<.5?vec3(.9,.9,.87)*(.86+.14*smoothstep(.85,.95,v)):c*.62,clamp(fr-win,0.,1.)); bump*=1.-max(fr,win); c=mix(c,gl,win); glassy=win;
 c*=mix(.72,1.,smoothstep(-.1,.9,y)); diffuseColor.rgb=c*c*1.08;`).replace('#include <emissivemap_fragment>', `if(dark>.01&&win>.01){ float who=h2(vec2(b+wid*5.7,f*3.+seed*2.3)); bool shop=front>.5&&y<3.75; float on=shop?step(h1(seed+4.4),shops)*.8:step(who,homes); totalEmissiveRadiance+=win*on*dark*mix(vec3(1.,.56,.22),vec3(1.,.78,.48),h1(who*91.))*(.22+2.4*gl)*(shop?1.3:.95); }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.92,.12,glassy);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=glassy*.55;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{vec3 U=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),A=normalize(cross(U,normal)); normal=normalize(normal+(A*bump.x+U*bump.y)*.9);}');
  };
  m.customProgramCacheKey = () => 'wall' + !!curve; return m;
}
export function roofMaterial(curve) {
  const m = new T.MeshStandardMaterial({ roughness: .95, side: T.DoubleSide, vertexColors: true });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position; vNw=normal;' + (curve ? CURVE : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform mediump sampler2DArray wc,wn; uniform mediump sampler2DArray gc; vec3 rb; varying vec3 vP,vNw; ${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
 vec3 rn=normalize(vNw); if(rn.y<0.) rn=-rn; rb=vec3(0.); diffuseColor.rgb*=.84+.3*vn(vP.xz*.5);
 if(rn.y<.985){ vec3 e=normalize(cross(vec3(0.,1.,0.),rn)),w=cross(rn,e); vec2 q=vec2(dot(vP,e),-dot(vP,w)); diffuseColor.rgb*=texture(wc,vec3(q,5.)).rgb*2.; vec2 b=texture(wn,vec3(q,5.)).xy*2.-1.; rb=e*b.x+w*b.y; } else diffuseColor.rgb*=texture(gc,vec3(vP.xz/1.6,3.)).rgb*2.;`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(rb,0.)).xyz);'); s.uniforms.wc = WALLS.c; s.uniforms.wn = WALLS.n; s.uniforms.gc = { value: GC };
  };
  m.customProgramCacheKey = () => 'roof' + !!curve; return m;
}
export const CLOCK = { value: 0 };
export function groundMaterial(map) {
  const m = new T.MeshLambertMaterial({ map });
  m.onBeforeCompile = s => {
    skyOf(s.uniforms); s.uniforms.level = DAY.level; s.uniforms.t = CLOCK; s.uniforms.gc = { value: GC }; s.uniforms.gn = { value: GN };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; uniform float t,level; uniform mediump sampler2DArray gc,gn; vec2 gb; float wetp; ${SKY}${NOISE}`).replace('#include <map_fragment>', `#include <map_fragment>
 wetp=smoothstep(.022,.045,diffuseColor.b-2.*diffuseColor.r); vec3 raw=diffuseColor.rgb;
 vec3 g0=diffuseColor.rgb; float gg=g0.g-max(g0.r,g0.b*1.2), hi=max(g0.r,max(g0.g,g0.b)), rc=(hi-min(g0.r,min(g0.g,g0.b)))/max(hi,.01), lum=dot(g0,vec3(.3,.5,.2)); // what the painted map says is here
 float e1=.004+fwidth(gg), wG=smoothstep(.036-e1,.036+e1,gg), hard=(1.-wG)*(1.-smoothstep(.24,.31,rc)), e2=.01+fwidth(lum), pale=smoothstep(.225-e2,.225+e2,lum), wA=hard*(1.-pale), wC=hard*pale, wD=max(0.,1.-wG-wA-wC);
 vec2 P=vP.xz, px=dFdx(P), py=dFdy(P); gb=vec2(0.); vec3 col=vec3(0.); float big=vn(P*.23), mid=vn(P*1.1+9.);
 if(wG>.004){ mat2 r=mat2(.8,.6,-.6,.8); vec3 a=textureGrad(gc,vec3(P/1.3,0.),px/1.3,py/1.3).rgb, b=textureGrad(gc,vec3(r*P/3.1,0.),r*px/3.1,r*py/3.1).rgb; vec3 g=mix(g0,vec3(.115,.168,.05)*(.5+dot(g0,vec3(.98))),.65); g=mix(g,g*vec3(1.22,1.05,.8),smoothstep(.45,.85,vn(P*.35+3.))*.55); col+=wG*g*mix(vec3(1.),mix(a,b,.35+.3*mid)*2.,.6)*(.88+.24*big); gb+=wG*(textureGrad(gn,vec3(P/1.3,0.),px/1.3,py/1.3).xy*2.-1.)*.9; }
 if(wA>.004){ vec3 a=textureGrad(gc,vec3(P/1.7,1.),px/1.7,py/1.7).rgb; vec3 g=mix(g0,vec3(.098,.099,.102),.45); float crack=abs(vn(P*.42)+.5*vn(P*1.7)-.75); g*=1.-.2*(1.-smoothstep(.0,.012+fwidth(P.x)*.3,crack))*smoothstep(.5,.62,vn(P*.06+40.)); g*=.82+.22*big+.16*mid; col+=wA*g*mix(vec3(1.),a*2.,.45); gb+=wA*(textureGrad(gn,vec3(P/1.7,1.),px/1.7,py/1.7).xy*2.-1.)*.8; }
 if(wC>.004){ vec3 a=textureGrad(gc,vec3(P/2.3,2.),px/2.3,py/2.3).rgb, s=textureGrad(gc,vec3(P/.9,1.),px/.9,py/.9).rgb; vec3 g=mix(g0,vec3(.40,.38,.345)*(lum/.44),.6); col+=wC*g*mix(vec3(1.),a*2.,.5)*mix(vec3(1.),s*2.,.2)*(.8+.24*big+.14*mid); gb+=wC*(textureGrad(gn,vec3(P/2.3,2.),px/2.3,py/2.3).xy*2.-1.)*.6; }
 if(wD>.004){ vec3 a=textureGrad(gc,vec3(P/1.1,3.),px/1.1,py/1.1).rgb; col+=wD*g0*mix(vec3(1.),a*2.,rc>.6&&lum>.25?.12:.55)*(.88+.24*big); gb+=wD*(textureGrad(gn,vec3(P/1.1,3.),px/1.1,py/1.1).xy*2.-1.)*.8; }
 diffuseColor.rgb=col;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.15,.11),smoothstep(183.5,182.9,vP.y)*(1.-wetp)); diffuseColor.rgb=mix(diffuseColor.rgb,raw,wetp);`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(gb.x,0.,-gb.y,0.)).xyz*(1.-wetp));').replace('#include <opaque_fragment>', `if(wetp>.01){vec3 v=vP-cameraPosition;float L=length(v);v/=L;float k=.1/(1.+L*.02);vec2 q=vP.xz*.5+t*.25;vec3 n=normalize(vec3((vn(q)-vn(q+vec2(.2,0.)))*k*5.,1.,(vn(q)-vn(q+vec2(0.,.2)))*k*5.));vec3 r=reflect(v,n);r.y=abs(r.y);float f=min(.03+.97*pow(1.-max(dot(-v,n),0.),5.),.78);outgoingLight=mix(outgoingLight,mix(vec3(.02,.06,.07)*level,skyCol(r),f),wetp);}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'ground'; return m;
}
export function midMaterial(map, mask, W) { // the city beyond the loaded chunks, coloured from the 5 m picture
  const m = new T.MeshLambertMaterial({ map });
  m.onBeforeCompile = s => {
    s.uniforms.mask = { value: mask }; s.uniforms.rc = { value: new T.Vector4(W.x0, W.z0, W.x1 - W.x0, W.z1 - W.z0) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;' + CURVE);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform sampler2D mask; uniform vec4 rc;').replace('#include <map_fragment>', 'if(texture2D(mask,(vP.xz-rc.xy)/rc.zw).r>.5||vP.y<182.3)discard;\n#include <map_fragment>');
  };
  return m;
}
export function skyMaterial(plain) { // plain: no stars and no moon, for reflections
  return new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: skyOf({ cloudC: DAY.cloud, moon: DAY.moon, spin: DAY.spin, dark: DAY.dark }), vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 cloudC,moon;uniform mat3 spin;uniform float dark;${SKY}${NOISE} float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+7.;a*=.5;}return s;}
void main(){vec3 n=normalize(d);vec3 c=skyCol(n);${plain ? '' : `
 if(dark>.3&&n.y>0.){ vec3 p=spin*n*150.,q=floor(p); float r=h2(q.xy+q.z*37.); if(r>.984){ vec3 o=normalize(q+.25+.5*vec3(h1(r*991.),h1(r*773.),h1(r*557.)))*150.; float m=h1(r*3331.); c+=mix(vec3(.75,.85,1.),vec3(1.,.86,.7),h1(r*177.))*smoothstep(.27,.04,distance(p,o))*(.12+1.3*m*m*m*m)*smoothstep(.45,1.,dark)*smoothstep(0.,.2,n.y); } }
 { vec3 u=normalize(cross(vec3(0.,1.,0.),moon)),w=cross(moon,u); vec2 e=vec2(dot(n,u),dot(n,w))/.0105; float r=dot(e,e); if(dot(n,moon)>0.&&moon.y>-.02){ if(r<1.){ vec3 N=u*e.x+w*e.y-moon*sqrt(1.-r); float l=smoothstep(-.05,.35,dot(N,sun)); c=mix(c,c*.5+vec3(1.,.96,.86)*l*(.72+.45*vn(e*2.3+4.))*mix(.5,1.5,dark),smoothstep(1.,.9,r)*max(l,dark*.6)); } c+=vec3(.5,.6,.8)*.05*exp(-sqrt(r)*.22)*dark*(.5-.5*dot(sun,moon)); } }`}if(n.y>.015){vec2 p=n.xz/(n.y+.12)*1.5;float k=fb(p+fb(p*.7)),a=smoothstep(.5,.78,k)*smoothstep(.015,.2,n.y);c=mix(c,mix(vec3(.93,.94,.95),vec3(.62,.68,.74),smoothstep(.6,.95,k))*cloudC,a*.85);}gl_FragColor=vec4(c,1.);#include <tonemapping_fragment>
#include <colorspace_fragment>
}`.replace('vec4(c,1.);#', 'vec4(c,1.);\n#') });
}
export function waterMaterial() {
  return new T.ShaderMaterial({ uniforms: skyOf({ level: DAY.level, t: CLOCK, haze: { value: HAZE } }), vertexShader: 'varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;float d=distance(w.xz,cameraPosition.xz);w.y-=d*d/14.8e6;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec3 p;uniform float t,level;uniform vec3 haze;${SKY}${NOISE}
float wv(vec2 q){return vn(q*.35+t*.25)+.5*vn(q*vec2(1.1,.8)-t*.5)+.22*vn(q*3.1+t*.9);}
void main(){vec3 v=p-cameraPosition;float L=length(v);v/=L;float k=.16/(1.+L*.012);vec2 e=vec2(.25,0.);float a=wv(p.xz);vec3 n=normalize(vec3((a-wv(p.xz+e.xy))*k/.25,1.,(a-wv(p.xz+e.yx))*k/.25));
vec3 r=reflect(v,n);r.y=abs(r.y);float f=.03+.97*pow(1.-max(dot(-v,n),0.),5.);f=min(f,.78);vec3 c=mix(vec3(.018,.062,.085)*level,skyCol(r),f);c=mix(c,haze*haze,1.-exp(-L*.000022));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
}
export function farMaterial(W) {
  return new T.ShaderMaterial({ uniforms: { level: DAY.level, direct: DAY.direct, sun: { value: SUN }, haze: { value: HAZE }, rc: { value: new T.Vector4(W.x0, W.z0, W.x1, W.z1) } }, vertexShader: 'varying vec3 p,n;void main(){p=position;n=normal;vec3 q=position;float d=distance(q.xz,cameraPosition.xz);q.y-=d*d/14.8e6;gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}',
    fragmentShader: `varying vec3 p,n;uniform vec3 sun,haze;uniform vec4 rc;uniform float level,direct;${NOISE}
void main(){if(p.x>rc.x&&p.x<rc.z&&p.z>rc.y&&p.z<rc.w)discard;float L=length(p-cameraPosition);vec3 N=normalize(n);float k=vn(p.xz*.011)*.6+vn(p.xz*.05)*.4;vec3 c=mix(vec3(.035,.065,.028),vec3(.085,.12,.05),k);c=mix(vec3(.2,.17,.14),c,smoothstep(.62,.86,N.y));c*=.55*level+1.5*direct*max(dot(N,sun),0.);c=mix(c,haze*haze*vec3(.82,.95,1.1),1.-exp(-L*.000034));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
}
