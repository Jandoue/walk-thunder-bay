// Trees built from a trunk, limbs and twigs of scanned leaves. Authored in metres for a 10 m tree, then scaled to height 1 / crown radius 1 and placed per tree.
import * as T from 'three';
export const PLAYER = { value: new T.Vector3(0, 0, -1) }; // x, z and radius inside which trees are drawn from the detailed shapes
const H = 10, R = 3.8, V = (x, y, z) => new T.Vector3(x, y, z);
function rng(s) { return () => (s = s * 16807 % 2147483647) / 2147483647; }
class Mesh {
  constructor(r = R) { this.p = []; this.n = []; this.u = []; this.c = []; this.r = r; }
  v(p, n, u, v, k) { this.p.push(p.x / this.r, p.y / H, p.z / this.r); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(k, k, k); }
  tube(pts, rad, sides) { let prev = null, len = 0; const up = V(.31, .1, .95); for (let i = 0; i < pts.length; i++) { const d = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), a = up.clone().cross(d).normalize(), b = d.clone().cross(a), ring = []; if (i) len += pts[i].distanceTo(pts[i - 1]); for (let s = 0; s <= sides; s++) { const t = s / sides * 6.2832, n = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)); ring.push([pts[i].clone().addScaledVector(n, rad[i]), n, .52 + s / sides * .45]); } if (prev) { const v0 = .02 + (i % 2 ? 0 : .46), v1 = .48 - (i % 2 ? 0 : .46), k = Math.min(1, .7 + .1 * i); for (let s = 0; s < sides; s++) { const A = prev[s], B = prev[s + 1], C = ring[s + 1], D = ring[s]; for (const [q, v] of [[A, v0], [B, v0], [C, v1], [A, v0], [C, v1], [D, v1]]) this.v(q[0], q[1], q[2], v, k); } } prev = ring; } }
  card(c, x, y, size, cell, nrm, shade) { const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => c.clone().addScaledVector(x, a * size / 2).addScaledVector(y, b * size / 2)), U = [[.005, .505], [.495, .505], [.495, .995], [.005, .995]]; for (const i of [0, 1, 2, 0, 2, 3]) this.v(P[i], nrm(P[i]), U[i][0] + cell * .5, U[i][1], shade(P[i])); }
  geo() { const g = new T.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); return g; }
}
function broadleaf(kind) { // [detailed, plain]: same skeleton, so swapping between them does not show
  const q = rng(41 + kind * 977), near = new Mesh(), far = new Mesh(), mid = V(0, 6.6, 0), ry = 3.25, top = kind ? .55 : .2, tips = [], N = 36;
  for (let i = 0; i < N; i++) { const v = 1 - 2 * (i + .5) / N, a = i * 2.39996 + q() * .5, w = Math.sqrt(1 - v * v) * (1 - top * Math.max(0, v)) * (.66 + .2 * q()); tips.push(V(Math.cos(a) * w * R, mid.y + v * ry * .8, Math.sin(a) * w * R)); } for (let i = 0; i < 7; i++) { const a = i * 2.4; tips.push(V(Math.cos(a) * 1.3, 5.2 + i * .55, Math.sin(a) * 1.3)); }
  const lean = V((q() - .5) * .5, 0, (q() - .5) * .5), spine = t => V(lean.x * Math.sin(t * 3), t * 7.6, lean.z * Math.sin(t * 2.3)), rad = t => .19 * (1 - t) + .03 + .12 * Math.exp(-t * 22);
  const S = [0, .03, .1, .25, .42, .6, .8, 1]; near.tube(S.map(spine), S.map(rad), 9); far.tube([0, .05, .42, 1].map(spine), [0, .05, .42, 1].map(rad), 5);
  tips.forEach((p, i) => { const t = Math.max(.31, Math.min(.86, (p.y - 1.3 - Math.hypot(p.x, p.z) * .55) / 7.6)), a = spine(t), m = a.clone().lerp(p, .5).add(V((q() - .5) * .5, -.15 + q() * .35, (q() - .5) * .5)), r = rad(t) * .5; near.tube([a, m, p], [r, r * .6, .012], 4); if (i % 4 === 0) far.tube([a, m, p], [r * 1.2, r * .7, .02], 3); });
  const shade = p => { const d = Math.min(1, Math.hypot(p.x / R, (p.y - mid.y) / ry, p.z / R)); return (.34 + .66 * d * d) * (.74 + .26 * Math.min(1, Math.max(0, (p.y - 3) / 6))); };
  tips.forEach((c, i) => { const nrm = p => p.clone().sub(mid).multiply(V(1 / R, 1 / ry, 1 / R)).normalize().multiplyScalar(.75).addScaledVector(p.clone().sub(c).normalize(), .55).add(V(0, .2, 0)).normalize();
    for (const [M, n, size, spread] of [[near, 19, 1.3, 1.02], [far, 4, 2.35, .6]]) for (let k = 0; k < n; k++) { const o = V(q() - .5, (q() - .5) * .8, q() - .5).normalize().multiplyScalar(spread * Math.cbrt(q())), p = c.clone().add(o); p.y = Math.max(3.35 + size * .32, p.y); const out = p.clone().sub(mid).normalize(), f = V(q() - .5, q() - .5, q() - .5).multiplyScalar(1.5).add(out).normalize(), y0 = out.clone().multiplyScalar(.6).add(V(q() - .5, .25 + q() * .4, q() - .5)), x = y0.clone().cross(f).normalize(), y = f.clone().cross(x); M.card(p, x, y, size * (.8 + .4 * q()), kind, nrm, shade); } });
  return [near.geo(), far.geo()];
}
function conifer() {
  const q = rng(99), W = 1.9, near = new Mesh(W), far = new Mesh(W); for (const [M, rows, per, s] of [[near, 24, 11, 7], [far, 11, 7, 4]]) { M.tube([V(0, 0, 0), V(0, 4, 0), V(0, 9.7, 0)], [.17, .11, .015], s);
    for (let l = 0; l < rows; l++) { const t = l / rows, y = 1.15 + 8.3 * Math.pow(t, .93), L = W * (1.06 - t) + .1, n = Math.max(4, Math.round(per - t * per * .55)); for (let i = 0; i < n; i++) { const a = (i + q() * .7 + l * .37) / n * 6.2832, c = Math.cos(a), d = Math.sin(a), len = L * (.84 + .28 * q()), w = len * (M === near ? .36 : .52) + .07, drop = (.28 - t * .55) * len, out = V(c, 0, d), side = V(-d, 0, c), A = V(0, y, 0), B = out.clone().multiplyScalar(len * .55).add(V(0, y - drop * .35, 0)), E = out.clone().multiplyScalar(len).add(V(0, y - drop, 0)), nr = V(c, .75, d).normalize(), P = [[A, 0, .1], [B, .55, .62], [E, 1, 1.15]];
      for (let j = 0; j < 2; j++) { const [p0, v0, k0] = P[j], [p1, v1, k1] = P[j + 1], quad = [[p0, -1, v0, k0], [p0, 1, v0, k0], [p1, 1, v1, k1], [p0, -1, v0, k0], [p1, 1, v1, k1], [p1, -1, v1, k1]]; for (const [p, sd, v, k] of quad) M.v(p.clone().addScaledVector(side, sd * w).add(V(0, -Math.abs(sd) * w * .22, 0)), nr, .25 + sd * .235, .01 + v * .475, (.35 + .65 * k) * (.72 + .3 * t)); } } } }
  return [near.geo(), far.geo()];
}
export const SHAPES = [broadleaf(0), broadleaf(1), conifer()];
const img = new T.TextureLoader().load('tex/leaves.png'); img.colorSpace = T.SRGBColorSpace; img.anisotropy = 4;
export function leafMaterial(clock, sun, plain) {
  const m = new T.MeshLambertMaterial({ map: img, alphaTest: .42, side: T.DoubleSide, vertexColors: true });
  m.onBeforeCompile = s => {
    s.uniforms.t = clock; s.uniforms.near0 = PLAYER; s.uniforms.sunW = { value: sun };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float t; uniform vec3 near0;').replace('#include <begin_vertex>', `#include <begin_vertex>
 vec3 root=instanceMatrix[3].xyz; float sway=position.y*position.y*.018; transformed.x+=sway*sin(t*1.1+root.x*.3+position.y*3.); transformed.z+=sway*sin(t*.9+root.z*.3+position.x*3.);${plain ? '\n if(distance(root.xz,near0.xy)<near0.z) transformed*=0.;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 sunW;').replace('#include <map_fragment>', `vec4 lf=texture2D(map,vMapUv); bool wood=vMapUv.x>.5&&vMapUv.y<.5; if(!wood) lf.a*=1.+max(0.,log2(max(fwidth(vMapUv.x),fwidth(vMapUv.y))*1024.))*.28; diffuseColor*=lf;`)
      .replace('#include <color_fragment>', 'if(wood) diffuseColor.rgb*=vec3(.52,.44,.36); else diffuseColor.rgb*=vColor.rgb;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nvec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); if(!wood&&abs(dot(fn,normalize(vViewPosition)))<.14)discard; normal=normalize(vNormal);')
      .replace('#include <opaque_fragment>', 'if(!wood){vec3 sv=normalize((viewMatrix*vec4(sunW,0.)).xyz); outgoingLight+=diffuseColor.rgb*vec3(1.1,1.15,.5)*.5*pow(max(0.,dot(-normalize(vViewPosition),sv)),3.);}\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'leaf' + !!plain; return m;
}
// Mown grass: blades around the walker, standing only where the painted ground is green
const blades = (() => { const q = rng(7), p = [], k = []; for (let i = 0; i < 9; i++) { const a = q() * 6.28, r = Math.sqrt(q()) * .13, x = Math.cos(a) * r, z = Math.sin(a) * r, d = q() * 6.28, w = .0042 + q() * .003, h = .6 + q() * .5, l = .35 * (q() - .3); p.push(x - Math.cos(d) * w, -.1, z - Math.sin(d) * w, x + Math.cos(d) * w, -.1, z + Math.sin(d) * w, x + Math.sin(d) * l * .09, h, z - Math.cos(d) * l * .09); const c = .8 + q() * .4; k.push(.45 * c, .45 * c, .45 * c, .45 * c, .45 * c, .45 * c, 1.25 * c, 1.25 * c, 1.1 * c); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('color', new T.Float32BufferAttribute(k, 3)); return g; })();
export const REACH = 17, CELL = 8;
export function grassMaterial(t, X, Z, E) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  m.onBeforeCompile = s => { s.uniforms.gm = { get value() { return t.mesh.material.map; } }; s.uniforms.gr = { value: new T.Vector3(X, Z, E) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D gm; uniform vec3 gr; varying vec3 vG;').replace('#include <begin_vertex>', `#include <begin_vertex>
 vec2 gp=instanceMatrix[3].xz,gq=(gp-gr.xy)/gr.z; vec3 gc=textureLod(gm,vec2(gq.x,1.-gq.y),0.).rgb; float gk=step(.045,gc.g-max(gc.r,gc.b*1.2))*(1.-smoothstep(${(REACH * .6).toFixed(1)},${REACH.toFixed(1)},distance(gp,cameraPosition.xz))); if(instanceMatrix[3].y<183.7) gk=0.; transformed*=vec3(step(.01,gk),gk,step(.01,gk)); vG=mix(gc,vec3(.115,.168,.05)*(.5+dot(gc,vec3(.98))),.65);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <color_fragment>', 'diffuseColor.rgb=vG*vColor.rgb*1.12;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); };
  m.customProgramCacheKey = () => 'grass'; return m;
}
export function grassCell(x0, z0, height, mat) { const n = Math.round(CELL * CELL * 15), o = new T.InstancedMesh(blades, mat, n), a = o.instanceMatrix.array, q = rng(Math.abs(Math.round(x0 * 31 + z0 * 17)) + 3); for (let i = 0; i < n; i++) { const x = x0 + q() * CELL, z = z0 + q() * CELL, t = q() * 6.28, c = Math.cos(t), s = Math.sin(t), h = .045 + q() * .04, k = .9 + q() * .5; a.set([c * k, 0, -s * k, 0, 0, h, 0, 0, s * k, 0, c * k, 0, x, height(x, z), z, 1], i * 16); } o.receiveShadow = true; o.boundingSphere = new T.Sphere(new T.Vector3(x0 + CELL / 2, a[13], z0 + CELL / 2), CELL); return o; }
