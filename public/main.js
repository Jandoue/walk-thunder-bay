import * as T from 'three';
import { TILE, groundPainter, paintMap } from './ground.js';
import { wallMaterial, roofMaterial, groundMaterial, skyMaterial, waterMaterial, farMaterial, midMaterial, CLOCK, SUN, HAZE } from './materials.js';
import { prepare, draw } from './edits.js';
import { fetchPiece, node as hN, bare as gC, inside, footAt } from './chunk.js';
import { plots } from './plot.js';
import { inspector } from './inspect.js';
import { queue } from './pending.js';
import { buses } from './buses.js';
import { network, traffic } from './traffic.js';
import { forecourts } from './trucks.js';
import { cars } from './cars.js';
import { paths, crowd } from './people.js';
import { people } from './crowd.js';
import { bicycle } from './bike.js';
import { fall } from './fall.js';
import { grid as posted, bump, shove } from './solid.js';
import { plan as ramps, draw as drawRamps } from './ramps.js';
import { nightfall } from './night.js';
import { ride, pedal, roll, launch, FRONT, REAR, GRAVITY } from './riding.js';
import { town } from './town.js';
import { search, unpack } from './places.js';
import { wallGeo, roofGeo, roofCol } from './shapes.js';
import { plan, lift, sunk, streetGeo } from './streets.js';
import { SHAPES, PLAYER, REACH as LAWN, CELL as GCELL, leafMaterial, grassMaterial, grassCell } from './trees.js';
import { claim, skyline, hides, drawLandmarks, landmarkPlaces } from './landmarks.js';
import { merge as addCivic, draw as drawCivic, shared as civicShapes } from './civic.js';
const $ = s => document.querySelector(s), go = $('#go');
const get = async f => { const r = await fetch('data/' + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r; }, bin = async (f, A) => new A(await (await get(f)).arrayBuffer());
const load = Promise.all([get('world.json').then(r => r.json()), bin('mid.bin', Uint16Array), bin('far.bin', Uint16Array), bin('tall.bin', Float32Array), new T.TextureLoader().loadAsync('data/air.jpg'), new T.ImageLoader().loadAsync('data/map.png')]);
let gl; try { gl = new T.WebGLRenderer({ canvas: $('#c'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { go.textContent = 'This browser has 3D graphics (WebGL) turned off'; throw e; }
let W, midH, farH, tallB, airT, mapI;
try { [W, midH, farH, tallB, airT, mapI] = await load; } catch (e) { go.textContent = 'Could not load the city. Reload to try again.'; throw e; }
const C = W.C, TN = C / 2 + 3, NT = C / TILE, MW = W.nx * C / 40, MH = W.nz * C / 40; // chunk nodes are 2 m apart with one spare node on every side
gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.autoClear = false; gl.info.autoReset = false;
gl.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const cam = new T.PerspectiveCamera(68, 1, .1, 5000), near = new T.Scene(), back = new T.Scene(); cam.rotation.order = 'YXZ';
near.fog = new T.FogExp2(HAZE, .00013); back.fog = new T.FogExp2(HAZE, .00006);
const sky = new T.Mesh(new T.SphereGeometry(60000, 32, 24), skyMaterial()); back.add(sky);
near.environmentIntensity = back.environmentIntensity = .4; // night.js makes the reflections
const sun = new T.DirectionalLight('#fff0d8', 3.1), hemi = new T.HemisphereLight('#dfe5e6', '#8d866a', 1.35); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .08;
Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 10, far: 700 }); near.add(sun, sun.target, hemi);
const backSun = new T.DirectionalLight('#fff0d8', 3.1), backHemi = hemi.clone(); back.add(backSun, backHemi);
const rnd = s => { const v = Math.sin(s * 91.3458) * 47453.5453; return v - Math.floor(v); };

// ---------- chunks ----------
const chunks = new Map(), have = new Set(W.have.map(([i, j]) => i * 100 + j)), ck = (x, z) => Math.floor((x - W.x0) / C) * 100 + Math.floor((z - W.z0) / C), at = (x, z) => { const c = chunks.get(ck(x, z)); return c && c.solid ? c : null; };
const around = (x, z) => { const i = Math.floor((x - W.x0) / C), j = Math.floor((z - W.z0) / C), l = []; for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const c = chunks.get(a * 100 + b); if (c && c.solid) l.push(c); } return l; };
const midAt = (x, z) => { const u = Math.max(0, Math.min(MW - 1.001, (x - W.x0) / 40 - .5)), v = Math.max(0, Math.min(MH - 1.001, (z - W.z0) / 40 - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, h = (i, j) => midH[j * MW + i] / 100 + 170; return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
const gS = (c, x, z) => gC(c, x, z) + lift(c, x, z), ground = (x, z) => { const c = at(x, z); return c ? gS(c, x, z) : midAt(x, z); }; // gC: bare ground, gS: with the built street on it
const grid = step => { // uv + index with a skirt hiding cracks between detail levels
  const n = TILE / 2 / step + 1, uv = [], ix = []; for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) uv.push(Math.min(n - 1, Math.max(0, i)) / (n - 1), 1 - Math.min(n - 1, Math.max(0, j)) / (n - 1));
  const m = n + 2; for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { const a = j * m + i; ix.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
  return { step, n, uv: new Float32Array(uv), ix: new Uint16Array(ix) };
};
const LOD = [grid(1), grid(5)];
function tileGeo(c, ti, tj, l, dip) {
  const { step, n, uv, ix } = LOD[l], i0 = ti * TILE / 2, j0 = tj * TILE / 2, m = n + 2, p = new Float32Array(m * m * 3), q = new Float32Array(m * m * 3); let k = 0;
  for (let b = -1; b <= n; b++) for (let a = -1; a <= n; a++, k += 3) {
    const A = Math.min(n - 1, Math.max(0, a)), B = Math.min(n - 1, Math.max(0, b)), i = i0 + A * step, j = j0 + B * step;
    p[k] = i * 2 + c.x0; p[k + 1] = hN(c, i, j) - (A !== a || B !== b ? 2 : 0); p[k + 2] = j * 2 + c.z0; if (dip && sunk(c, p[k], p[k + 2])) p[k + 1] -= .45; const nx = hN(c, i - 1, j) - hN(c, i + 1, j), nz = hN(c, i, j - 1) - hN(c, i, j + 1), L = Math.hypot(nx, 4, nz); q[k] = nx / L; q[k + 1] = 4 / L; q[k + 2] = nz / L;
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(q, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(new T.BufferAttribute(ix, 1)); g.computeBoundingSphere(); return g;
}
const tex = (t, px) => { const x = new T.CanvasTexture(t.c.paint(t.i, t.j, px)); x.colorSpace = T.SRGBColorSpace; x.anisotropy = 8; return x; };
const maskD = new Uint8Array(W.nx * W.nz), mask = new T.DataTexture(maskD, W.nx, W.nz, T.RedFormat); mask.unpackAlignment = 1; mask.needsUpdate = true;
const water = waterMaterial(), sea = new T.PlaneGeometry(C, C).rotateX(-Math.PI / 2);
// buildings: shared by loaded chunks and by the distant skyline
const MAT = { wall: wallMaterial(), roof: roofMaterial(), wallFar: wallMaterial(true), roofFar: roofMaterial(true) };
{ // distant ground: 40 m grid, real colours
  airT.colorSpace = T.SRGBColorSpace; airT.anisotropy = 8; const m = midMaterial(airT, mask, W), S = 80;
  const X = i => i <= 0 ? W.x0 : i >= MW - 1 ? W.x1 : W.x0 + (i + .5) * 40, Z = j => j <= 0 ? W.z0 : j >= MH - 1 ? W.z1 : W.z0 + (j + .5) * 40, y = (i, j) => midH[Math.min(MH - 1, Math.max(0, j)) * MW + Math.min(MW - 1, Math.max(0, i))] / 100 + 170;
  for (let b = 0; b < MH; b += S) for (let a = 0; a < MW; a += S) { const w = Math.min(S, MW - 1 - a), h = Math.min(S, MH - 1 - b); if (w < 1 || h < 1) continue; const p = [], n = [], uv = [], ix = []; for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const u = a + i, v = b + j, x = X(u), z = Z(v), dx = y(u - 1, v) - y(u + 1, v), dz = y(u, v - 1) - y(u, v + 1), L = Math.hypot(dx, 80, dz), k = j * (w + 1) + i; p.push(x, y(u, v) - .8, z); n.push(dx / L, 80 / L, dz / L); uv.push((x - W.x0) / (W.x1 - W.x0), 1 - (z - W.z0) / (W.z1 - W.z0)); if (i < w && j < h) ix.push(k, k + w + 1, k + 1, k + 1, k + w + 1, k + w + 2); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); back.add(new T.Mesh(g, m)); }
}
const tall = new Map(), tallG = [[], []]; for (const [i, j, a, n, b, m] of W.tall) { const seq = (o, c) => Array.from({ length: c / 10 }, (_, k) => o + k * 10); const gone = hides(tallB, seq(a, n)); tallG[0].push([i * 100 + j, wallGeo(tallB, seq(a, n).filter(k => !gone.has(tallB[k + 9] >> 5)))]); tallG[1].push([i * 100 + j, roofGeo(tallB, seq(W.tallWalls + b, m).filter(k => !gone.has(tallB[k + 9] >> 3)))]); tall.set(i * 100 + j, { parts: [], more: null, set visible(v) { if (this.more) this.more.visible = v; for (const q of this.parts) { q.at.array.fill(0, q.from, q.to); if (v) q.at.array.set(q.was, q.from); q.at.addUpdateRange(q.from, q.to - q.from); q.at.needsUpdate = true; } } }); }
for (const [l, m] of [[tallG[0], MAT.wallFar], [tallG[1], MAT.roofFar]]) { // all of them in one mesh per material; a map piece that is loaded folds its own away
  const L = l.filter(([, g]) => g.attributes.position?.count), g = new T.BufferGeometry(), ix = L[0][1].index ? [] : null; let v = 0; for (const k of Object.keys(L[0][1].attributes)) { const a = L[0][1].attributes[k], o = new a.array.constructor(L.reduce((s, [, q]) => s + q.attributes[k].array.length, 0)); g.setAttribute(k, new T.BufferAttribute(o, a.itemSize, a.normalized)); let n = 0; for (const [id, q] of L) { const w = q.attributes[k].array; o.set(w, n); if (k === 'position') tall.get(id).parts.push({ at: g.attributes.position, from: n, to: n + w.length, was: w }); n += w.length; } }
  for (const [, q] of L) { if (ix) for (const i of q.index.array) ix.push(i + v); v += q.attributes.position.count; } if (ix) g.setIndex(ix); g.attributes.position.onUpload(() => g.attributes.position.clearUpdateRanges()); const o = new T.Mesh(g, m); o.frustumCulled = false; back.add(o); }
for (const [k, l] of skyline(W)) { let g = tall.get(k); if (!g) { g = new T.Group(); back.add(g); tall.set(k, g); g.add(...l); } else { g.more = new T.Group(); back.add(g.more); g.more.add(...l); } } // grain elevators seen from across the harbour
const lake = new T.Mesh(new T.RingGeometry(1, 90000, 96, 50).rotateX(-Math.PI / 2), water); lake.position.y = W.lake; lake.frustumCulled = false; back.add(lake);
{ // regional terrain
  const F = W.far, n = F.n, p = new Float32Array(n * n * 3), ix = [];
  const B = 64, parts = new Map(), wet = k => farH[k] / 10 + 170 < 184.6; for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { const h = farH[k] / 10 + 170; p.set([F.x + (i + .5) * F.d, (h < 184.6 ? 176 : h) - 1.5, F.z + (j + .5) * F.d], k * 3); if (i < n - 1 && j < n - 1) { ix.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); if (wet(k) && wet(k + 1) && wet(k + n) && wet(k + n + 1)) continue; const q = (i / B | 0) + ',' + (j / B | 0); (parts.get(q) || parts.set(q, []).get(q)).push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = farMaterial(W); // in squares, so that only what is in view is drawn; what lies under the lake is left out
  for (const l of parts.values()) { const q = new T.BufferGeometry(), box = new T.Box3(), v = new T.Vector3(); q.setAttribute('position', g.attributes.position); q.setAttribute('normal', g.attributes.normal); q.setIndex(l); for (const k of l) box.expandByPoint(v.fromArray(p, k * 3)); q.boundingBox = box; q.boundingSphere = box.getBoundingSphere(new T.Sphere()); back.add(new T.Mesh(q, m)); }
}
// ---------- trees ----------
const merge = gs => { const o = new T.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) o.setAttribute(k, new T.Float32BufferAttribute(gs.flatMap(g => { g = g.index ? g.toNonIndexed() : g; return [...g.attributes[k].array]; }), n)); return o; };
const tint = (g, c, f) => { const p = g.attributes.position, a = []; for (let i = 0; i < p.count; i++) { const k = f ? f(p.getY(i), i) : 1; a.push(c.r * k, c.g * k, c.b * k); } g.setAttribute('color', new T.Float32BufferAttribute(a, 3)); return g; };
const bark = new T.Color('#a39482'), white = new T.Color('#ffffff');
const trunk = (h, r) => { const g = new T.CylinderGeometry(r * .6, r, h, 6).translate(0, h / 2, 0), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .5, .985); return tint(g, bark); };
// unit trees: height 1, crown radius 1 (x/z), scaled per tree from the LiDAR measurement
const cone = (r, h, y) => { const g = new T.ConeGeometry(r, h, 9).translate(0, y + h / 2, 0), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .5, .985); return tint(g, white, yy => .5 + .55 * yy); };
const spruce = merge([trunk(.2, .09), cone(1, .36, .1), cone(.84, .32, .27), cone(.66, .29, .43), cone(.47, .25, .59), cone(.28, .25, .75)]);
const blob = (() => { const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = .8 + .3 * rnd(Math.round(p.getX(i) * 50) + Math.round(p.getY(i) * 50) * 3.1 + Math.round(p.getZ(i) * 50) * 7.7); p.setXYZ(i, p.getX(i) * k, .63 + p.getY(i) * .36 * k, p.getZ(i) * k); } g.computeVertexNormals(); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .5, .985); return merge([trunk(.45, .07), tint(g, white, y => .2 + .42 * y)]); })();
const leafM = SHAPES.map((_, v) => leafMaterial(CLOCK, SUN, true, v)), heroM = SHAPES.map((_, v) => leafMaterial(CLOCK, SUN, false, v)), solidM = new T.MeshLambertMaterial({ vertexColors: true });
const low = tint((() => { const g = new T.IcosahedronGeometry(1, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * .95, .6 + p.getY(i) * .4, p.getZ(i) * .95); g.computeVertexNormals(); return g; })(), white, y => .2 + .42 * y), lowC = tint(new T.ConeGeometry(1, .92, 5).translate(0, .54, 0), white, y => .5 + .55 * y);
const m4 = new T.Matrix4(), quat = new T.Quaternion(), up = new T.Vector3(0, 1, 0), tcol = new T.Color(), v3 = new T.Vector3(), s3 = new T.Vector3();
function plant(t, l, con) { // one tile's leafy trees or conifers: one mesh per shape up close, one mesh for all of them further away, sharing the same placements
  const c = t.c, n = l.length, M = new T.InstancedBufferAttribute(new Float32Array(n * 16), 16), K = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3), form = i => c.species?.[i / 6]?.[4] ?? (con ? 2 : (i / 6 * 7 >> 1) % 2); l.sort((a, b) => form(a) - form(b));
  l.forEach((i, k) => { const x = c.x0 + c.trees[i + 1] / 10, z = c.z0 + c.trees[i + 2] / 10, h = c.trees[i + 3] / 100, r = c.trees[i + 4] / 100; m4.compose(v3.set(x, gS(c, x, z) - .1, z), quat.setFromAxisAngle(up, rnd(i) * 6.28), s3.set(r, h + .3, r)).toArray(M.array, k * 16); const sp = c.species?.[i / 6]; sp ? tcol.setHSL(sp[1] + rnd(i + 3) * .025, sp[2], sp[3] * (.9 + rnd(i + 5) * .25)) : con ? tcol.setHSL(.29 + rnd(i + 3) * .07, .30, .15 + rnd(i + 5) * .06) : tcol.setHSL(.215 + rnd(i + 3) * .075, .42, .27 + rnd(i + 5) * .10); tcol.toArray(K.array, k * 3); });
  const put = (g, m, q, M, K, n) => { const o = new T.InstancedMesh(g, m, 1); o.count = n; o.instanceMatrix = M; o.instanceColor = K; o.boundingSphere = t.ball; o.castShadow = q < 2; o.receiveShadow = !q; o.visible = false; c.group.add(o); t.trees[q].push(o); };
  for (let a = 0; a < n;) { const v = form(l[a]); let b = a; while (b < n && form(l[b]) === v) b++; const P = M.array.slice(a * 16, b * 16), Q = K.array.slice(a * 3, b * 3); (t.inst ||= []).push({ v, M: P, K: Q, n: b - a }); put(SHAPES[v][1], leafM[v], 0, new T.InstancedBufferAttribute(P, 16), new T.InstancedBufferAttribute(Q, 3), b - a); a = b; }
  put(con ? spruce : blob, solidM, 1, M, K, n); put(con ? lowC : low, solidM, 2, M, K, n); t.nTrees += n;
}
// ---------- signs, signals, lamps, decks, fences ----------
function textMesh(items, { cw, ch, cols, bg, fg, font }, into) {
  if (!items.length) return; // items: [text, corner positions (4 x 3)]
  const names = [...new Set(items.map(i => i[0]))], rows = Math.ceil(names.length / cols), cv = document.createElement('canvas'); cv.width = cw * cols; cv.height = ch * rows; const g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  names.forEach((n, i) => { const x = i % cols * cw, y = (i / cols | 0) * ch; g.fillStyle = typeof bg === 'function' ? bg(n) : bg; g.fillRect(x, y, cw, ch); g.fillStyle = fg; g.font = font; g.fillText(n, x + cw / 2, y + ch * .53, cw * .92); });
  const p = [], uv = [], ix = [], n2 = []; for (const [n, c, nx, nz] of items) { const i = names.indexOf(n), x = i % cols / cols, y = 1 - (i / cols | 0) / rows, v = p.length / 3, e = .002; p.push(...c); uv.push(x + e, y - 1 / rows + e, x + 1 / cols - e, y - 1 / rows + e, x + 1 / cols - e, y - e, x + e, y - e); for (let k = 0; k < 4; k++) n2.push(nx, 0, nz); ix.push(v, v + 1, v + 2, v, v + 2, v + 3); }
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(n2, 3)); o.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); o.setIndex(ix); into.add(new T.Mesh(o, new T.MeshLambertMaterial({ map: t })));
}
const face = (x, y, z, nx, nz, w, h) => { const tx = nz * w / 2, tz = -nx * w / 2; return [x - tx, y - h / 2, z - tz, x + tx, y - h / 2, z + tz, x + tx, y + h / 2, z + tz, x - tx, y + h / 2, z - tz]; };
const cube = new T.BoxGeometry(1, 1, 1), plain = new T.MeshLambertMaterial(), deckM = ['#8f8676', '#77797b'].map(color => new T.MeshLambertMaterial({ color, side: T.DoubleSide }));
function furniture(c) {
  const d = c.d, G = (x, z) => gS(c, x, z), poles = [], blades = [], box = (x, y, z, sx, sy, sz, r, k) => poles.push([x, y, z, sx, sy, sz, r || 0, k]);
  textMesh(d.signs.map(([n, x, y, z, nx, nz, w]) => [n, face(x, y, z, nx, nz, w, Math.min(.75, w * .19)), nx, nz]), { cw: 512, ch: 96, cols: 4, fg: '#fbf7ee', font: '600 50px Georgia,serif', bg: n => ['#2c3e46', '#6b2f2a', '#2f4a38', '#3a3347', '#7a5526', '#26282b'][n.length % 6] }, c.group);
  for (const [x, z, n1, a1, n2, a2] of d.corners) { const y = G(x, z); box(x, y + 1.45, z, .06, 2.9, .06, 0, '#8d9193'); [[n1, a1, 2.72], [n2, a2, 2.96]].forEach(([n, a, h]) => { const w = Math.max(.75, n.length * .068); for (const s of [1, -1]) { const nx = -Math.sin(a) * s, nz = Math.cos(a) * s; blades.push([n, face(x + nx * .035, y + h, z + nz * .035, nx, nz, w, .2), nx, nz]); } }); }
  textMesh(blades, { cw: 512, ch: 72, cols: 4, bg: '#1d6b45', fg: '#fff', font: '600 46px system-ui,sans-serif' }, c.group);
for (const [x, z] of d.lamps) { const y = G(x, z); box(x, y + 2.1, z, .12, 4.2, .12, 0, '#2c3032'); box(x, y + 4.35, z, .34, .46, .34, 0, '#ece4c9'); }
for (const l of d.lines) for (let i = 0; i + 3 < l.p.length; i += 2) { const [a, b, c, d] = l.p.slice(i, i + 4), L = Math.hypot(c - a, d - b), n = Math.ceil(L / 6), h = l.k === 'hedge' ? 1.3 : 1.15; for (let k = 0; k < n; k++) { const t = (k + .5) / n, x = a + (c - a) * t, z = b + (d - b) * t; box(x, G(x, z) + h / 2, z, L / n, h, l.k === 'hedge' ? .8 : l.k === 'wall' ? .3 : .05, -Math.atan2(d - b, c - a), l.k === 'hedge' ? '#4c6435' : l.k === 'wall' ? '#98948a' : '#8b8272'); } }
for (const road of [0, 1]) { const p = [], quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (const d of c.d.decks.filter(d => (d.road || 0) === road)) {
    if (d.a) { const v = []; for (let i = 0; i < d.a.length; i += 2) v.push(new T.Vector2(d.a[i], d.a[i + 1])); for (const t of T.ShapeUtils.triangulateShape(v, [])) for (const k of t) p.push(v[k].x, d.y, v[k].y); v.forEach((a, i) => { const b = v[(i + 1) % v.length]; quad([a.x, d.y, a.y], [b.x, d.y, b.y], [b.x, d.y - 1.2, b.y], [a.x, d.y - 1.2, a.y]); }); continue; }
    const edge = d.p.map(([x, z], i) => { const a = d.p[Math.max(0, i - 1)], b = d.p[Math.min(d.p.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L * d.w / 2, (b[0] - a[0]) / L * d.w / 2]; });
    for (let i = 0; i + 1 < d.p.length; i++) { const [a, b, h] = d.p[i], [c, e, k] = d.p[i + 1], [nx, nz] = edge[i], [mx, mz] = edge[i + 1], A = [a + nx, h, b + nz], B = [c + mx, k, e + mz], C = [c - mx, k, e - mz], D = [a - nx, h, b - nz], dn = (q, v) => [q[0], q[1] + v, q[2]]; quad(A, B, C, D); quad(dn(A, -.35), dn(B, -.35), B, A); quad(dn(D, -.35), dn(C, -.35), C, D); if (d.r) for (const [u, v] of [[A, B], [D, C]]) { quad(dn(u, 1), dn(v, 1), dn(v, 1.08), dn(u, 1.08)); quad(dn(u, .5), dn(v, .5), dn(v, .54), dn(u, .54)); } }
  }
  if (!p.length) continue; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const m = new T.Mesh(g, deckM[road]); m.castShadow = m.receiveShadow = true; c.group.add(m);
}
  if (poles.length) { const o = new T.InstancedMesh(cube, plain, poles.length); poles.forEach(([x, y, z, a, b, e, r, k], i) => { o.setMatrixAt(i, m4.compose(v3.set(x, y, z), quat.setFromAxisAngle(up, r), s3.set(a, b, e))); o.setColorAt(i, tcol.set(k)); }); o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); c.group.add(o); }
}
const wetAt = (x, z) => { const c = at(x, z); if (!c) return false; for (const a of c.ponds) if (x >= a.b[0] && x <= a.b[2] && z >= a.b[1] && z <= a.b[3]) { let n = false; for (const r of a.p) if (inPoly(r, x, z)) n = !n; if (n && !c.d.roads.some(r => r.w > 1 && distTo(r.p, x, z) < r.w / 2 + .6)) return true; } return false; };
const distTo = (p, x, z) => { let m = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const a = p[i], b = p[i + 1], c = p[i + 2], d = p[i + 3], L2 = (c - a) ** 2 + (d - b) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / L2)); m = Math.min(m, Math.hypot(x - a - (c - a) * t, z - b - (d - b) * t)); } return m; };
const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
function surface(x, z, y) { // highest thing you can stand on that is not above your step
  let g = ground(x, z); const see = h => { if (h > g && h <= y + .7) g = h; };
  for (const d of decksNear(x, z)) {
    if (d.a) { if (inPoly(d.a, x, z)) see(d.y); continue; }
    for (let i = 0; i + 1 < d.p.length; i++) { const [a, b, s] = d.p[i], [c, e, k] = d.p[i + 1], L = Math.hypot(c - a, e - b) || 1, u = ((x - a) * (c - a) + (z - b) * (e - b)) / L, v = Math.abs((x - a) * (e - b) - (z - b) * (c - a)) / L; const lap = d.road === 2 ? .03 : .7; if (v <= d.w / 2 && u > -lap && u < L + lap) see(s + (k - s) * Math.max(0, Math.min(1, u / L))); }
  }
  return g;
}
const decksNear = (x, z) => around(x, z).flatMap(c => c.d.decks);
// ---------- collision ----------
const CELL = 16, key = (i, j) => (i + 4096) * 8192 + j + 4096, cell = (x, z) => key(Math.floor(x / CELL), Math.floor(z / CELL));
function solidify(c) { const hash = c.hash = new Map(), fh = c.fh = new Map(), put = (m, k, v) => { m.has(k) || m.set(k, []); m.get(k).push(v); };
  c.d.foot.forEach((f, n) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < f.length; i += 2) { const a = f[i], b = f[i + 1], e = f[(i + 2) % f.length], d = f[(i + 3) % f.length], s = [a, b, e, d]; x0 = Math.min(x0, a); x1 = Math.max(x1, a); z0 = Math.min(z0, b); z1 = Math.max(z1, b); for (let u = Math.floor((Math.min(a, e) - 1) / CELL); u <= (Math.max(a, e) + 1) / CELL; u++) for (let v = Math.floor((Math.min(b, d) - 1) / CELL); v <= (Math.max(b, d) + 1) / CELL; v++) put(hash, key(u, v), s); } for (let u = Math.floor(x0 / CELL); u <= x1 / CELL; u++) for (let v = Math.floor(z0 / CELL); v <= z1 / CELL; v++) put(fh, key(u, v), f); });
  const v = c.civic || {}, T = c.trees, posts = [], rails = []; for (let i = 0; i < T.length; i += 6) if (T[i + 3]) posts.push([c.x0 + T[i + 1] / 10, c.z0 + T[i + 2] / 10, Math.max(.07, Math.min(.5, T[i + 4] / 100 * .075)), T[i + 3] / 100]); // tree trunks
  for (const [l, r, h] of [[(v.signs || []).filter(s => s[2]), .05, 2.8], [v.stops, .05, 2.6], [v.poles, .14, 9], [v.hydrants, .17, .8], [c.d.corners, .05, 2.9], [c.d.lamps, .09, 4.5]]) for (const q of l || []) posts.push([q[0], q[1], r, h]);
  for (const l of c.d.lines) for (let i = 0; i + 3 < l.p.length; i += 2) rails.push([...l.p.slice(i, i + 4), l.k === 'hedge' ? .4 : l.k === 'wall' ? .15 : .04, l.k === 'hedge' ? 1.3 : 1.15]); c.posts = posted(posts, rails);
  c.ponds = c.d.areas.filter(a => a.k === 'water' || a.k === 'pool').map(a => { const b = [1e9, 1e9, -1e9, -1e9], r = a.p[0]; for (let i = 0; i < r.length; i += 2) { b[0] = Math.min(b[0], r[i]); b[1] = Math.min(b[1], r[i + 1]); b[2] = Math.max(b[2], r[i]); b[3] = Math.max(b[3], r[i + 1]); } return { b, p: a.p }; }); c.solid = true; }
const building = (x, z) => { const k = cell(x, z); for (const c of around(x, z)) for (const f of c.fh.get(k) || []) if (inPoly(f, x, z)) return f; };
const R = .38, LIM = [W.x0 + 15, W.z0 + 15, W.x1 - 15, W.z1 - 15];
let boxes = [], lights = null; // cars, buses, people and traffic lights close to you, looked up once per frame
function nearby() { boxes = []; const add = (x, z, yaw, w, l, y, h, v, soft) => { if (Math.abs(x - P.x) < 16 && Math.abs(z - P.z) < 16) boxes.push({ x, z, yaw, w, l, y, h, vx: -Math.sin(yaw) * v, vz: -Math.cos(yaw) * v, soft }); };
  for (const l of [fleet.list, fleet.stand]) for (const v of l) if (v.y1 !== undefined) add(v.x + Math.sin(v.yaw) * v.len / 2, v.z + Math.cos(v.yaw) * v.len / 2, v.yaw, .9, v.len / 2, v.y1, 1.45, v.parked ? 0 : v.v || 0);
  for (const b of bus.list) if (b.o) add(b.o.position.x, b.o.position.z, b.o.rotation.y, 1.28, 6, b.o.position.y, 3.1, b.v?.v || 0); for (const p of walkers.seen) add(p.x, p.Z, 0, .2, .2, p.y ?? P.y, 1.7 * p.tall, 0, true);
  if (lights?.of !== fleet.signals) { lights = posted(fleet.signals.map(h => [h.x, h.z, .13, 6])); lights.of = fleet.signals; } }
function contact(q, r, y) { const gs = [lights]; for (const c of around(q.x, q.z)) if (c.posts) gs.push(c.posts); const a = bump(q, r, y - ground(q.x, q.z), lights ? gs : gs.slice(1)); return shove(q, r, y, boxes) || a; } // everything but buildings
function push(p) { let hit = null; const k = cell(p.x, p.z), near = around(p.x, p.z).map(c => c.hash.get(k)).filter(Boolean); for (let n = 0; n < 3; n++) for (const l of near) for (const [a, b, c, d] of l) { const L2 = (c - a) ** 2 + (d - b) ** 2; if (!L2) continue; const t = Math.max(0, Math.min(1, ((p.x - a) * (c - a) + (p.z - b) * (d - b)) / L2)), dx = p.x - a - (c - a) * t, dz = p.z - b - (d - b) * t, L = Math.hypot(dx, dz); if (L < R && L > 1e-6) { p.x += dx / L * (R - L); p.z += dz / L * (R - L); hit = { nx: dx / L, nz: dz / L, vx: 0, vz: 0 }; } } return contact(p, R, P.y) || hit; }
const dry = (x, z, y) => { const s = surface(x, z, y); return s > W.lake - .45 && (s > ground(x, z) + .01 || !wetAt(x, z)); };
const open = (u, v) => u > LIM[0] && v > LIM[1] && u < LIM[2] && v < LIM[3];
function settle(x, z) { // nearest outdoor dry spot
  for (let r = 0; r < 9000; r += 1 + r * .03) for (let a = 0; a < 6.28; a += r ? Math.max(.06, 1.5 / r) : 7) { const u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (open(u, v) && building(u, v) === undefined && dry(u, v, 1e4)) return [u, v]; } return [x, z]; }
// ---------- streaming ----------
function* build(c) { // one chunk in small steps, so walking never stutters
  const d = c.d, tiles = c.tiles; c.paint = groundPainter(d, c.x0, c.z0, C); yield;
  for (let j = 0; j < NT; j++) for (let i = 0; i < NT; i++) {
    const t = { c, i, j, x: c.x0 + (i + .5) * TILE, z: c.z0 + (j + .5) * TILE, px: 128, lod: 1, trees: [[], [], []], nTrees: 0, show: -1 }; tiles.push(t); let lo = 1e9, hi = -1e9; for (let b = 0; b <= 10; b++) for (let a = 0; a <= 10; a++) { const h = hN(c, i * 100 + a * 10, j * 100 + b * 10); lo = Math.min(lo, h); hi = Math.max(hi, h); } t.ball = new T.Sphere(new T.Vector3(t.x, (lo + hi) / 2 + 12, t.z), 165 + (hi - lo) / 2);
    t.wet = true; for (let b = 0; b <= 25 && t.wet; b++) for (let a = 0; a <= 25; a++) if (hN(c, i * 100 + a * 4, j * 100 + b * 4) > W.lake) { t.wet = false; break; }
    if (!t.wet) { t.geo = [null, tileGeo(c, i, j, 1)]; t.mesh = new T.Mesh(t.geo[1], groundMaterial(tex(t, 128))); t.mesh.receiveShadow = true; c.group.add(t.mesh); } yield;
  }
  if (d.wet) { const m = new T.Mesh(sea, water); m.position.set(c.x0 + C / 2, W.lake, c.z0 + C / 2); c.group.add(m); }
  const tileOf = (x, z) => Math.max(0, Math.min(NT - 1, Math.floor((z - c.z0) / TILE))) * NT + Math.max(0, Math.min(NT - 1, Math.floor((x - c.x0) / TILE))), bt = d.foot.map(f => tileOf(f[0], f[1])), wb = tiles.map(() => []), rb = tiles.map(() => []), tb = tiles.map(() => [[], []]);
  const mine = (id, k, i) => c.skip.has(id) && c.edits.forEach(e => { if (e.ids?.includes(id)) (e[k] ||= []).push(i); }); for (const e of c.edits) { e.walls = []; e.roofs = []; }
  for (let i = 0; i < c.walls.length; i += 10) { const id = c.walls[i + 9] >> 5; if (c.skip.has(id)) mine(id, 'walls', i); else wb[bt[id]].push(i); } for (let i = 0; i < c.roofs.length; i += 10) { const id = c.roofs[i + 9] >> 3; if (c.skip.has(id)) mine(id, 'roofs', i); else rb[bt[id]].push(i); } for (let i = 0; i < c.trees.length; i += 6) if (c.trees[i + 3]) tb[c.trees[i]][c.trees[i + 5]].push(i);
  const put = (g, m) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; c.group.add(o); }; yield;
  for (let k = 0; k < tiles.length; k++) { if (wb[k].length) { put(wallGeo(c.walls, wb[k]), MAT.wall); yield; } if (rb[k].length) { put(roofGeo(c.roofs, rb[k]), MAT.roof); yield; } for (const con of [0, 1]) if (tb[k][con].length) { plant(tiles[k], tb[k][con], con); yield; } tiles[k].ew = eaveWalls(c.walls, wb[k]); }
  if (c.edits.length) { try { draw(c, (x, z) => gC(c, x, z), o => { o.castShadow = o.receiveShadow = true; c.group.add(o); }); } catch (e) { console.error('edit', e); } yield; }
  drawLandmarks(c, o => c.group.add(o)); drawRamps(c, o => c.group.add(o)); yield;
  drawCivic(c, (x, z) => gS(c, x, z), (o, s) => { o.castShadow = s; o.receiveShadow = true; c.group.add(o); }); yield;
  furniture(c); c.all = [c.walls, c.roofs]; c.walls = c.roofs = null; yield;
  for (const t of tiles) detail(t); near.add(c.group); c.group.updateMatrixWorld(true); c.group.updateMatrixWorld = () => { }; /* nothing in it moves */ c.ready = true; maskD[c.j * W.nx + c.i] = 255; mask.needsUpdate = true; const q = tall.get(c.k); if (q) q.visible = false;
}
const EDITS = await fetch('buildings.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).catch(e => (console.warn('buildings.json', e.message), [])); // buildings modelled from photos
const ROADS = fetch('data/city/roads.json').then(r => r.json()), TOWN = Promise.all([fetch('data/city/town.json').then(r => r.json()), fetch('data/city/town.bin').then(r => r.arrayBuffer())]), PARKS = ROADS.then(o => { const m = new Map(), put = (x, z, a) => { for (const b of [-8, 8]) for (const e of [-8, 8]) { const k = Math.floor((x + b - W.x0) / C) * 100 + Math.floor((z + e - W.z0) / C), l = m.get(k); l ? l[l.length - 1] === a || l.includes(a) || l.push(a) : m.set(k, [a]); } };
  const all = (p, a) => { for (let i = 0; i < p.length; i += 2) put(p[i], p[i + 1], a); }; for (const y of o.yards) all(y, { k: 'parking', hand: 1, p: [y] }); for (const [x, z, u, v, w] of o.cuts) { const L = Math.hypot(u - x, v - z) || 1, dx = (u - x) / L, dz = (v - z) / L, q = (s, h) => [x + dx * s - dz * h, z + dz * s + dx * h], p = [...q(w - .1, 4), ...q(w - .1, -4), ...q(w + 3, -3), ...q(L, -3), ...q(L, 3), ...q(w + 3, 3)]; all(p, { k: 'drive', fill: '#5f6163', hand: 1, top: 1, p: [p] }); }
  for (const l of o.lots) if (l[3]) for (const [x, z, h] of l[1]) { const c = Math.sin(h), e = -Math.cos(h), p = [[2.55, 1.35], [2.55, -1.35], [-2.55, -1.35], [-2.55, 1.35]].flatMap(([a, b]) => [x + c * a - e * b, z + e * a + c * b]); put(x, z, { k: 'parking_space', hand: 1, p: [p] }); } return m; });
function pave(c, l) { // the parking lots and their driveways that are not on the map: asphalt, lines, no trees
  if (!l) return; const rings = []; for (const a of l) { c.d.areas.push({ ...a }); if (a.k !== 'parking_space') { const q = []; for (let i = 0; i < a.p[0].length; i += 2) q.push([a.p[0][i], a.p[0][i + 1]]); rings.push(q); } } const t = c.trees = c.trees.slice(); for (let i = 0; i < t.length; i += 6) { const x = c.x0 + t[i + 1] / 10, z = c.z0 + t[i + 2] / 10; if (rings.some(q => inside(q, x, z))) t[i + 3] = 0; } }
async function fetchChunk(k, i, j) {
  const c = { k, i, j, x0: W.x0 + i * C, z0: W.z0 + j * C, tiles: [], group: new T.Group() }; chunks.set(k, c); pending++;
  try { const [b, o] = await Promise.all([fetchPiece(i, j), get(`city/${i}_${j}.json`).then(r => r.json()).catch(e => (console.warn('city data', e.message), null))]), { d, ...rest } = b; Object.assign(c, rest); if (c.gone) return; c.d = d; if (o) addCivic(c, { ...o, shops: LOCAL.shops?.[i + '_' + j] }); pave(c, (await PARKS).get(k)); if (c.gone) return; claim(c, C); plots(c, EDITS); plan(c); prepare(c, EDITS, C); ramps(c, C); solidify(c); c.job = build(c); c.fails = 0; }
  catch (e) { chunks.delete(k); retry.set(k, performance.now() + 4000); console.warn('chunk', i, j, e.message); } finally { pending--; }
}
function drop(c) { c.gone = true; chunks.delete(c.k); near.remove(c.group); maskD[c.j * W.nx + c.i] = 0; mask.needsUpdate = true; const q = tall.get(c.k); if (q) q.visible = true; const shared = new Set([...civicShapes, ...SHAPES.flat(), blob, spruce, low, lowC, cube, sea]); c.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose(); const m = o.material; if (m && m.map && !m.userData.keep) { m.map.dispose(); m.dispose(); } }); for (const t of c.tiles) if (t.geo) t.geo.forEach(g => g && g.dispose()); }
let pending = 0; const retry = new Map(), rectD = (c, x, z) => Math.max(0, Math.abs(x - c.x0 - C / 2) - C / 2, Math.abs(z - c.z0 - C / 2) - C / 2);
function stream(x, z) {
  const ci = Math.floor((x - W.x0) / C), cj = Math.floor((z - W.z0) / C), want = [];
  for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) { const k = i * 100 + j; if (i < 0 || j < 0 || !have.has(k) || chunks.has(k) || (retry.get(k) || 0) > performance.now()) continue; const d = rectD({ x0: W.x0 + i * C, z0: W.z0 + j * C }, x, z); if (d < Q.far) want.push([d, k, i, j]); }
  want.sort((a, b) => a[0] - b[0]); for (const [, k, i, j] of want) { if (pending >= 4) break; fetchChunk(k, i, j); }
  for (const c of [...chunks.values()]) if (c.solid && rectD(c, x, z) > Q.far + 400) drop(c);
  return want.length;
}
function work(ms, x, z) { const end = performance.now() + ms; while (performance.now() < end) { let b = null, bd = 1e9; for (const c of chunks.values()) if (c.job) { const d = rectD(c, x, z); if (d < bd) { bd = d; b = c; } } if (!b) return false; while (performance.now() < end) if (b.job.next().done) { b.job = null; break; } } return true; }
const idle = () => !pending && ![...chunks.values()].some(c => c.job);
// ---------- player ----------
const P = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, pitch: 0, fly: false, air: false, busy: false, bike: true }, EYE = 1.68, keys = new Set(), stick = { x: 0, y: 0 };
const near2 = (x, z, r) => { const l = []; for (let i = Math.floor((x - r - W.x0) / C); i <= (x + r - W.x0) / C; i++) for (let j = Math.floor((z - r - W.z0) / C); j <= (z + r - W.z0) / C; j++) if (have.has(i * 100 + j) && i >= 0 && j >= 0) l.push(i * 100 + j); return l; };
let trip = 0, B = ride(0), tapped = false, parked = null; const bike = bicycle(near), cams = { y: null, d: 3.7, fast: 0 };
async function teleport(x, z, tx, tz) {
  if (room) outside();
  if (down2) up2(); const me = ++trip, was = P.fly; x = Math.max(LIM[0], Math.min(LIM[2], x)); z = Math.max(LIM[1], Math.min(LIM[3], z)); P.busy = true; P.fly = false; const slow = setTimeout(() => { $('#wait').style.display = 'block'; }, 250);
  const need = async (x, z, what) => { const t = performance.now(); P.x = x; P.z = z; P.y = ground(x, z); for (;;) { stream(x, z); const l = near2(x, z, 180); if (l.every(k => chunks.get(k)?.[what])) return; if (me !== trip || performance.now() - t > 30000) return; work(30, x, z); await new Promise(r => setTimeout(r)); } };
  await need(x, z, 'solid'); for (let n = 0; n < 4 && me === trip; n++) { const [a, b] = settle(x, z), known = at(a, b); x = a; z = b; await need(x, z, known ? 'ready' : 'solid'); if (known) break; }
  clearTimeout(slow); if (me !== trip) return; $('#wait').style.display = 'none'; P.x = x; P.z = z; P.y = surface(x, z, 1e4); P.vy = 0; P.air = false; P.pitch = 0; P.busy = false; if (tx !== undefined && Math.hypot(tx - x, tz - z) > 1) P.yaw = Math.atan2(-(tx - x), -(tz - z)); if (was) label(); tick(3);
}
function getOff() { if (P.busy || room || P.fly || down2) return; P.bike = !P.bike; if (!P.bike) { parked = { x: P.x, z: P.z, b: B }; B.lean = B.pitch = B.spin = B.v = 0; P.x += Math.cos(B.dir) * -.7; P.z += Math.sin(B.dir) * .7; } else if (parked && Math.hypot(parked.x - P.x, parked.z - P.z) < 12) { P.x = parked.x; P.z = parked.z; P.y = surface(P.x, P.z, P.y); } if (P.bike) { B = ride(P.yaw); parked = null; cams.y = null; } help(); }
const help = () => document.body.classList.toggle('onfoot', !P.bike);
function toggleFly() { if (P.busy || room) return; if (down2) up2(); P.fly = !P.fly; P.vy = 0; if (P.fly) P.y += 12; else if (!at(P.x, P.z) || building(P.x, P.z) !== undefined || !dry(P.x, P.z, P.y)) teleport(P.x, P.z); label(); }
const label = () => { $('#fly').textContent = P.fly ? 'Land' : 'Fly'; if (edit.on === P.fly) return; drag = null; edit.set(P.fly); if (P.fly) document.exitPointerLock?.(); else lock(); }; // flying: the mouse is free to point at things
function move(dt) {
  let f = (keys.has('KeyW') || keys.has('ArrowUp')) - (keys.has('KeyS') || keys.has('ArrowDown')) - stick.y, s = (keys.has('KeyD') || keys.has('ArrowRight')) - (keys.has('KeyA') || keys.has('ArrowLeft')) + stick.x; const L = Math.hypot(f, s); if (L > 1) { f /= L; s /= L; }
  if (room) { if (!busy) roomMove(dt, f, s); return; }
  if (P.bike && !P.fly) { cycle(dt, f, s); return; }
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight'), v = P.fly ? (run ? 170 : 50) : run ? 7 : 2.4, sn = Math.sin(P.yaw), cs = Math.cos(P.yaw), dx = (-sn * f + cs * s) * v * dt, dz = (-cs * f - sn * s) * v * dt;
  if (P.fly) { P.x += dx; P.z += dz; P.y += ((keys.has('Space') ? 1 : 0) - (keys.has('KeyC') || keys.has('ControlLeft') ? 1 : 0) + f * Math.sin(P.pitch)) * v * dt; P.y = Math.max(surface(P.x, P.z, P.y) + .5, Math.min(P.y, 1500)); }
  else {
    const n = Math.ceil(Math.hypot(dx, dz) / .2) || 1; for (let i = 0; i < n; i++) { const q = { x: P.x + dx / n, z: P.z + dz / n }; push(q); if (!at(q.x, q.z) || building(q.x, q.z) !== undefined) continue; if (dry(q.x, q.z, P.y)) { P.x = q.x; P.z = q.z; } else if (dry(q.x, P.z, P.y) && building(q.x, P.z) === undefined) P.x = q.x; else if (dry(P.x, q.z, P.y) && building(P.x, q.z) === undefined) P.z = q.z; }
    const g = surface(P.x, P.z, P.y); if (!P.air && keys.has('Space')) { P.vy = 4.6; P.air = true; } P.vy -= 12 * dt; P.y += P.vy * dt; if (P.y <= g || (!P.air && P.y - g < .6)) { P.y = P.y < g - .02 && !P.air ? P.y + (g - P.y) * Math.min(1, dt * 14) : g; P.vy = 0; P.air = false; } else P.air = true;
  }
  P.x = Math.max(LIM[0], Math.min(LIM[2], P.x)); P.z = Math.max(LIM[1], Math.min(LIM[3], P.z));
}
// ---------- the bicycle: riding.js decides, this moves it through the city ----------
const HARD = 7; let down2 = null; // you came off: { man: fall.js, and where the bicycle slides to }
function comeOff(by) { const h = [-Math.sin(B.dir), -Math.cos(B.dir)], c = B.crash, v = B.v; bike.draw(B, P.x, P.y, P.z); const right = [-h[1], h[0]], side = Math.sign(c.over || B.lean || 1); // thrown on with your speed, still turning the way you were
  const man = fall(bike.points(B), [h[0] * v * .85, 1.6, h[1] * v * .85], [right[0] * (c.tumble * .8 - v * .25), c.whirl * .7, right[1] * (c.tumble * .8 - v * .25)], surface, (x, z) => building(x, z) !== undefined || !at(x, z) || !dry(x, z, P.y + .5), contact); if (by) man.kick(by.vx * .8, by.vz * .8); down2 = { man, x: P.x, z: P.z, y: P.y, vx: h[0] * v * .7, vz: h[1] * v * .7, lay: 0, side, turn: c.whirl * .6 + side * 1.5, b: B }; B.charge = 0; B.held = false; bike.dust.puff(P.x, P.y, P.z, h[0] * v, h[1] * v, 12); }
function tumble(dt) { const d = down2, m = d.man, p = m.p; m.tick(dt, P.yaw); if (m.hit > 3) bike.dust.puff(P.x, P.y, P.z, 0, 0, 3);
  const k = Math.max(0, 1 - dt * 7 / (Math.hypot(d.vx, d.vz) || 1)), q = { x: d.x + d.vx * dt, z: d.z + d.vz * dt }; if (contact(q, .3, d.y)) { d.vx *= .3; d.vz *= .3; } d.vx *= k; d.vz *= k; if (building(q.x, q.z) === undefined && dry(q.x, q.z, d.y + .5)) { d.x = q.x; d.z = q.z; } else d.vx = d.vz = 0; d.b.dir += d.turn * dt; d.turn *= Math.exp(-dt * 2.2); d.b.flip *= Math.exp(-dt * 7); d.b.wheelie *= Math.exp(-dt * 7); d.b.spin *= Math.exp(-dt * 7); const hx = (p[3][0] + p[4][0]) / 2, hz = (p[3][2] + p[4][2]) / 2, lift = Math.max(0, (m.up - .55) / .45); d.lay += (d.side * 1.42 * (1 - lift) - d.lay) * (1 - Math.exp(-dt * (lift ? 14 : 5)));
  if (lift) { const e = 1 - Math.exp(-dt * 8), w = P.yaw; d.x += (hx + Math.cos(w) * .5 - d.x) * e; d.z += (hz - Math.sin(w) * .5 - d.z) * e; d.b.dir += Math.atan2(Math.sin(w - d.b.dir), Math.cos(w - d.b.dir)) * e; } d.y = surface(d.x, d.z, d.y + .3); P.x = hx; P.z = hz; P.y = surface(hx, hz, P.y + .3); P.air = false; P.vy = 0; d.b.v = 0; if (m.done) { up2(); B = ride(P.yaw); B.x = P.x; B.z = P.z; } }
function up2() { down2 = null; bike.loose.show(null); }
function cycle(dt, f, s) { if (down2) { tapped = false; tumble(dt); return; } if (B.x === undefined || Math.hypot(P.x - B.x, P.z - B.z) > 4) { const d = B.charge; B = ride(P.yaw); B.charge = d; cams.y = null; }
  const up = pedal(B, { go: f, turn: s, fast: keys.has('AltLeft') || keys.has('AltRight'), hop: keys.has('Hop') || tapped, drift: keys.has('Drift'), wheelie: keys.has('ShiftLeft') || keys.has('ShiftRight'), view: P.yaw }, dt, P.air); tapped = false; if (B.crash) { comeOff(); return; } P.yaw += B.turned || 0; if (up) { P.vy = up + Math.max(0, B.v * Math.sin(B.slope)); P.air = true; }
  const hx = -Math.sin(B.dir), hz = -Math.cos(B.dir), go = B.v * dt, n = Math.ceil(Math.abs(go) / .2) || 1, x0 = P.x, z0 = P.z; let hard = 0, by = null; for (let i = 0; i < n; i++) { const q = { x: P.x + hx * go / n, z: P.z + hz * go / n }, h = push(q); if (h && !h.soft) { const s = (h.vx - hx * B.v) * h.nx + (h.vz - hz * B.v) * h.nz; if (s > hard) { hard = s; by = h; } } if (at(q.x, q.z) && building(q.x, q.z) === undefined && dry(q.x, q.z, P.y)) { P.x = q.x; P.z = q.z; } }
  if (hard > HARD) { B.crash = { over: 0, tip: 0, whirl: hard * (Math.random() - .5) * .5, tumble: hard * .45 }; B.v = Math.sign(B.v) * Math.min(Math.abs(B.v), 9); comeOff(by); return; } // too fast into something: over the bars
  const real = (P.x - x0) * hx + (P.z - z0) * hz; if (Math.abs(go) > .004 && Math.abs(real) < Math.abs(go) * .75) { B.v *= Math.max(0, real / go) * .9; if (Math.abs(go) > .05) B.sink -= 1; } // into a wall or a tree
  const g = surface(P.x, P.z, P.y), slope = (surface(P.x + hx * FRONT, P.z + hz * FRONT, g) - surface(P.x + hx * REAR, P.z + hz * REAR, g)) / (FRONT - REAR); const y0 = P.y, was = P.air, fell = P.vy; if (!P.air) { B.slope += (Math.max(-.9, Math.min(.9, slope)) - B.slope) * (1 - Math.exp(-10 * dt)); const w = B.v < 0 ? -1 : 1, rise = Math.max(-.9, Math.min(.9, (g - surface(P.x - hx * .6 * w, P.z - hz * .6 * w, g)) / .6 * w)); B.rise += (rise - B.rise) * (1 - Math.exp(-22 * dt)); const fly = g > ground(P.x, P.z) + .05 && launch(B, d => surface(P.x + hx * d, P.z + hz * d, g + Math.max(0, B.rise * d)) - P.y); if (fly) { P.vy = fly; P.air = true; B.hop = Math.max(B.hop, fly > 3 ? 9 : 0); } } P.vy -= GRAVITY * dt; P.y += P.vy * dt; if (P.y <= g || !P.air && P.y - g < .45) { const y = y0 + B.slope * real; P.y = P.air ? g : y + (g - y) * Math.min(1, dt * 18); P.vy = 0; P.air = false; } else P.air = true;
  roll(B, real, dt, Math.max(-.9, Math.min(.9, slope)), P.air, P.vy); if (was && !P.air && fell < -4) bike.dust.puff(P.x, P.y, P.z, hx * B.v, hz * B.v, 8); if (B.skid && !P.air) { const a = B.dir + B.slide; bike.dust.puff(P.x + Math.sin(a) * .43, P.y, P.z + Math.cos(a) * .43, hx * B.v, hz * B.v); } P.x = Math.max(LIM[0], Math.min(LIM[2], P.x)); P.z = Math.max(LIM[1], Math.min(LIM[3], P.z)); B.x = P.x; B.z = P.z; }
function behind(dt) { // the camera rides along behind you, above the ground and never inside a building
  const k = a => 1 - Math.exp(-dt * a); bike.dust.tick(dt, gl.domElement.height, sky24.dark); cams.fast += (Math.max(0, Math.abs(B.v) - 6) / 6.5 - cams.fast) * k(2); cams.y = cams.y === null || Math.abs(P.y - cams.y) > 4 ? P.y : cams.y + (P.y - cams.y) * k(P.air ? 6 : 11); const cp = Math.cos(P.pitch), dx = Math.sin(P.yaw) * cp, dz = Math.cos(P.yaw) * cp, dy = -Math.sin(P.pitch), want = 3.7 + cams.fast * .7 + (P.air ? Math.min(1, B.air) * .9 : 0) + (down2 && down2.man.up < .5 ? 2.8 : 0); let d = .6; const y = cams.y + 1.5; for (; d < want; d += .25) if (building(P.x + dx * (d + .3), P.z + dz * (d + .3)) !== undefined) break; d = Math.min(d, want); cams.d = d < cams.d ? d : cams.d + (d - cams.d) * k(4);
  const x = P.x + dx * cams.d, z = P.z + dz * cams.d; cam.position.set(x, Math.max(y + dy * cams.d + .25, surface(x, z, y) + .35), z); }
// ---------- detail follows you ----------
const heroes = SHAPES.map((s, v) => { const o = new T.InstancedMesh(s[0], heroM[v], 90); o.instanceColor = new T.InstancedBufferAttribute(new Float32Array(270), 3); o.count = 0; o.receiveShadow = true; o.frustumCulled = false; near.add(o); return o; }), lawn = new Map(); let heroAt = [1e9, 0, 0];
function closeUp() { // fully modelled trees and grass blades right around the walker
  if (fr % 90 === 0 || Math.hypot(P.x - heroAt[0], P.z - heroAt[1]) > 3) { heroAt = [P.x, P.z]; const l = []; for (const c of chunks.values()) if (c.ready) for (const t of c.tiles) if (t.inst && dist(t) < TILE / 2 + 48) for (const q of t.inst) for (let k = 0; k < q.n; k++) { const d = Math.hypot(q.M[k * 16 + 12] - P.x, q.M[k * 16 + 14] - P.z); if (d < 48) l.push([d, q, k]); } l.sort((a, b) => a[0] - b[0]); const rad = l.length > 90 ? l[90][0] : 48; for (const o of heroes) o.count = 0;
    for (const [d, q, k] of l) { if (d >= rad) break; const o = heroes[q.v]; o.instanceMatrix.array.set(q.M.subarray(k * 16, k * 16 + 16), o.count * 16); o.instanceColor.array.set(q.K.subarray(k * 3, k * 3 + 3), o.count++ * 3); } for (const o of heroes) { o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; } PLAYER.value.set(P.x, P.z, rad); }
  const up = P.y - ground(P.x, P.z) > 25, i0 = Math.floor(P.x / GCELL), j0 = Math.floor(P.z / GCELL), n = Math.ceil(LAWN / GCELL), gone = (k, o) => { near.remove(o); o.dispose(); lawn.delete(k); }; for (const [k, o] of lawn) if (up || Math.abs(o.i - i0) > n + 1 || Math.abs(o.j - j0) > n + 1 || o.c.gone) gone(k, o); if (up) return;
  let b = null, bd = 1e9; for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) { if (lawn.has(i + ',' + j)) continue; const d = Math.hypot((i + .5) * GCELL - P.x, (j + .5) * GCELL - P.z); if (d < bd && d < LAWN + 6) { bd = d; b = [i, j]; } } if (!b) return; const [i, j] = b, x = i * GCELL, z = j * GCELL, c = at(x + 1, z + 1); if (!c || !c.ready) return; const t = c.tiles[Math.floor((z + 1 - c.z0) / TILE) * NT + Math.floor((x + 1 - c.x0) / TILE)]; if (!t || t.wet || !t.mesh) return;
  const o = grassCell(x, z, (u, v) => gS(c, u, v), t.grass ||= grassMaterial(t, t.x - TILE / 2, t.z - TILE / 2, TILE)); Object.assign(o, { i, j, c }); near.add(o); lawn.set(i + ',' + j, o); }
// roof overhangs with fascia and soffit on houses close by
function eaveWalls(a, l) { const o = []; for (const i of l) { const st = a[i + 9] >> 1 & 15, L = Math.hypot(a[i + 2] - a[i], a[i + 3] - a[i + 1]); if (st <= 1 && L > 1.6 && Math.min(a[i + 5], a[i + 6]) - a[i + 4] > 2) o.push(...a.subarray(i, i + 10)); } return o.length ? o : null; }
const trimM = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }); trimM.userData.keep = true;
function eaves(a) { const P = [[], []], C = [[], []], N = [[], []], q = (k, l, n, c) => { for (const i of [0, 1, 2, 0, 2, 3]) { P[k].push(...l[i]); N[k].push(...n); C[k].push(c.r, c.g, c.b); } }, white = new T.Color('#dedcd4'), under = new T.Color('#b9b6ac');
  for (let i = 0; i < a.length; i += 10) { const [x1, z1, x2, z2, , h1, h2] = a.slice(i, i + 7), L = Math.hypot(x2 - x1, z2 - z1), dx = (x2 - x1) / L, dz = (z2 - z1) / L, nx = -dz, nz = dx, s = (h2 - h1) / L, flat = Math.abs(s) < .03, w = flat ? .5 : .32, e = flat ? w : .02, d = flat ? .2 : 0, col = roofCol[Math.floor(rnd(a[i + 9] >> 5) * roofCol.length)], p = (t, o, y) => [x1 + dx * t + nx * o, h1 + s * t + y, z1 + dz * t + nz * o], k = Math.hypot(1, s);
    const nl = flat ? .37 : 0, nn = Math.hypot(1, nl, s), up = [(nx * nl - dx * s) / nn, 1 / nn, (nz * nl - dz * s) / nn]; q(0, [p(-e, -.12, .09), p(L + e, -.12, .09), p(L + e, w, .06 - d), p(-e, w, .06 - d)], up, col); q(1, [p(-e, w, .06 - d), p(L + e, w, .06 - d), p(L + e, w, -.13 - d), p(-e, w, -.13 - d)], [nx, 0, nz], white); q(1, [p(-e, w, -.13 - d), p(L + e, w, -.13 - d), p(L + e, 0, -.13 - d), p(-e, 0, -.13 - d)], [0, -1, 0], under); if (flat) for (const t of [-e, L + e]) q(1, [p(t, 0, .06), p(t, w, .06 - d), p(t, w, -.13 - d), p(t, 0, -.13 - d)], [dx * Math.sign(t), 0, dz * Math.sign(t)], white); }
  return [MAT.roof, trimM].map((m, k) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P[k], 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N[k], 3)); g.setAttribute('color', new T.Float32BufferAttribute(C[k], 3)); const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; }); }
const dist = t => Math.max(Math.abs(P.x - t.x), Math.abs(P.z - t.z)), wantPx = t => { const d = Math.max(0, dist(t) - TILE / 2), up = P.y - ground(P.x, P.z); return d < 35 && up < 60 ? 2048 : d < 270 ? 1024 : d < 750 ? 256 : 128; };
let streetsLeft = 0;
function detail(t) { const d = dist(t), s = d < (t.nTrees > 330 ? 210 : 290) * Q.tree ? 0 : d < 800 * Q.tree ? 1 : 2; if (s !== t.show) { t.show = s; t.trees.forEach((l, q) => l.forEach(m => m.visible = q === s && !(s === 2 && t.c.lowOn))); } if (t.wet) return; let l = d < 230 ? 2 : d < 420 ? 0 : 1; if (l === 2 && t.lod !== 2 && streetsLeft-- <= 0) l = 0; if (l === t.lod || l === 0 && t.lod === 2 && d < 260) return;
  if (l !== 1 && !t.geo[l]) t.geo[l] = tileGeo(t.c, t.i, t.j, 0, l === 2); t.mesh.geometry = t.geo[l]; if (l === 2) { const g = streetGeo(t.c, t.i, t.j, (x, z) => gC(t.c, x, z)); if (g) { t.street = new T.Mesh(g, t.mesh.material); t.street.receiveShadow = true; t.c.group.add(t.street); } } else if (t.street) { t.c.group.remove(t.street); t.street.geometry.dispose(); t.street = null; }
  if (l === 2 && !t.eaves && t.ew) { t.eaves = eaves(t.ew); for (const o of t.eaves) t.c.group.add(o); } else if (l !== 2 && t.eaves) { for (const o of t.eaves) { t.c.group.remove(o); o.geometry.dispose(); } t.eaves = null; }
  for (const k of [0, 2]) if (k !== l && t.geo[k]) { t.geo[k].dispose(); t.geo[k] = null; } t.lod = l; }
function lows(c) { // when all of a map piece is far away, its trees are drawn in one go instead of tile by tile
  const all = c.tiles.every(t => t.show === 2 || !t.nTrees); if (all === !!c.lowOn) return; c.lowOn = all; if (all && !c.lows) { c.lows = [low, lowC].map(g => { const l = c.tiles.flatMap(t => t.trees[2].filter(m => m.geometry === g)); if (!l.length) return null; const n = l.reduce((s, m) => s + m.count, 0), M = new Float32Array(n * 16), K = new Float32Array(n * 3); let i = 0; for (const m of l) { M.set(m.instanceMatrix.array, i * 16); K.set(m.instanceColor.array, i * 3); i += m.count; } const o = new T.InstancedMesh(g, solidM, 1); o.count = n; o.instanceMatrix = new T.InstancedBufferAttribute(M, 16); o.instanceColor = new T.InstancedBufferAttribute(K, 3); const b = c.tiles.map(t => t.ball), y = b.reduce((s, q) => s + q.center.y, 0) / b.length; o.boundingSphere = new T.Sphere(new T.Vector3(c.x0 + C / 2, y, c.z0 + C / 2), Math.max(...b.map(q => Math.hypot(q.center.x - c.x0 - C / 2, q.center.y - y, q.center.z - c.z0 - C / 2) + q.radius))); c.group.add(o); return o; }).filter(Boolean); }
  for (const o of c.lows || []) o.visible = all; for (const t of c.tiles) for (const m of t.trees[2]) m.visible = !all && t.show === 2; }
// ---------- quality: starts at what this machine managed last time, steps down when it is slow and tries one step up when it runs smoothly ----------
const LEVELS = [{ ratio: 1.5, px: 4.2e6, tree: 1, shadow: 2048, every: 2, cars: 1, reach: 650, folk: 90, far: 1500 }, { ratio: 1.25, px: 2.9e6, tree: .9, shadow: 2048, every: 2, cars: 1, reach: 600, folk: 80, far: 1500 }, { ratio: 1, px: 2.1e6, tree: .7, shadow: 1024, every: 3, cars: 1, reach: 500, folk: 60, far: 1300 }, { ratio: 1, px: 1.5e6, tree: .6, shadow: 1024, every: 4, cars: 1, reach: 420, folk: 45, far: 1100 }, { ratio: 1, px: 1e6, tree: .5, shadow: 1024, every: 6, cars: 1, reach: 350, folk: 30, far: 950 }, { ratio: 1, px: 6.5e5, tree: .4, shadow: 0, every: 1e9, cars: .8, reach: 300, folk: 20, far: 800 }];
let level = 0, Q = LEVELS[0], slowFor = 0, fineFor = 0, ceiling = 0;
function quality(n, keep = true) { level = Math.max(0, Math.min(LEVELS.length - 1, n)); Q = LEVELS[level]; gl.setPixelRatio(Math.min(devicePixelRatio, Q.ratio, Math.sqrt(Q.px / (innerWidth * innerHeight)))); const on = Q.shadow > 0; if (gl.shadowMap.enabled !== on) gl.shadowMap.enabled = sun.castShadow = on; if (on && sun.shadow.mapSize.x !== Q.shadow) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } gl.shadowMap.needsUpdate = true; if (sim) { sim.reach = Q.reach; folk.max = Q.folk; } if (keep) try { localStorage.quality = level; } catch { } }
function govern(ms, calm) { // ms: how long the last frame took
  if (document.hidden || window.__noAdapt || ms > 500) return; if (!calm) return; slowFor = ms > 27 ? slowFor + ms : Math.max(0, slowFor - ms); fineFor = ms < 20 ? fineFor + ms : Math.max(0, fineFor - ms * 8);
  if (slowFor > 1500 && level < LEVELS.length - 1) { ceiling = level + 1; slowFor = fineFor = 0; quality(level + 1); } else if (fineFor > 2e4 && level > ceiling) { slowFor = fineFor = 0; quality(level - 1); } }
const frustum = new T.Frustum(), pv = new T.Matrix4(), ballOf = new T.Sphere();
function cull() { // map pieces behind you are skipped whole, except close by, where their shadows can reach into view
  cam.updateMatrixWorld(); frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const c of chunks.values()) if (c.ready) { ballOf.center.set(c.x0 + C / 2, c.tiles[0].ball.center.y, c.z0 + C / 2); ballOf.radius = C * .72 + 120; c.group.visible = rectD(c, P.x, P.z) < 160 || frustum.intersectsSphere(ballOf); } }
function tick(n) {
  streetsLeft = n;
  const todo = []; for (const c of chunks.values()) if (c.ready) { lows(c); for (const t of c.tiles) { detail(t); if (t.wet) continue; const p = wantPx(t); if (p === t.px) continue; if (p < t.px && dist(t) < { 2048: 200, 1024: 480, 256: 980 }[t.px]) continue; todo.push([dist(t), t, p]); } }
  todo.sort((a, b) => a[0] - b[0]); for (const [, t, p] of todo.slice(0, n)) { const o = t.mesh.material.map; t.px = p; t.mesh.material.map = tex(t, p); o.dispose(); }
}
// ---------- traffic ----------
const net = network(await ROADS), me = { x: 0, z: 0 }, ADDR = []; function drive(h) { // the driveway of a home: { a: [x, z] at the street, b: at the house, who: the cars in it }
  if (h.units > 1) return null; const c = at(h.x, h.z); if (!c?.ready) return null; if (h.seen === c) return h.gate; h.seen = c; h.gate = null; let b = null, bd = 9; for (const q of c.drives || []) { const d = Math.hypot(q.x - h.x, q.z - h.z); if (d < bd) { bd = d; b = q; } } if (!b) return null; const m = (u, v) => [(b.p[u][0] + b.p[v][0]) / 2, (b.p[u][1] + b.p[v][1]) / 2]; return h.gate = b.gate ||= { a: m(0, 1), b: m(2, 3), who: [] }; }
const clock = (m => m ? (t => () => t + performance.now() / 1e3)(Date.parse(`${m[1]}:00-0${[...'45'].find(h => new Date(`${m[1]}:00-0${h}:00`).toLocaleTimeString('en-CA', { timeZone: 'America/Toronto', hourCycle: 'h23' }).startsWith(m[1].slice(11))) || 5}:00`) / 1e3) : () => Date.now() / 1e3)(location.search.match(/at=(\d{4}-\d\d-\d\dT\d\d:\d\d)/)); // ?at=2026-10-07T08:00 shows the city at that time
const sky24 = nightfall({ gl, near, back, sun, hemi, backSun, backHemi, chunks, ground, clockBox: $('#clock') });
const sim = traffic(net, { drive, now: clock }); const folks = town(...await TOWN, { net, now: clock, share: () => Q.cars, address: i => ADDR[i], drive });
const pumps = forecourts({ scene: near, lanes: folks.lanes, work: folks.work, ready: (x, z) => !!at(x, z)?.ready, ground }); const fleet = cars({ scene: near, sim, town: folks, sight: () => Math.min(420, Q.reach * .65), height: (x, z, y) => y === null ? ground(x, z) : surface(x, z, y), ready: (x, z) => !!at(x, z)?.ready });
function wayIn(p, x, z) { // the wall of that building nearest to where somebody comes from
  const c = at(p.x, p.z); if (!c?.solid) return null; p.doors ||= {}; if (p.doors.c !== c) p.doors = { c, i: footAt(c, p.x, p.z) }; const f = c.d.foot[p.doors.i]; if (!f) return null; let b = null, bd = 1e9; for (let i = 0; i < f.length; i += 2) { const j = (i + 2) % f.length, w = Math.hypot(f[j] - f[i], f[j + 1] - f[i + 1]); if (w < 1.8) continue; const u = (f[i] + f[j]) / 2, v = (f[i + 1] + f[j + 1]) / 2, d = Math.hypot(u - x, v - z); if (d < bd) { bd = d; b = [u + (x - u) / d * .35, v + (z - v) / d * .35]; } } return b; }
const folk = crowd(paths(net), sim, { town: folks, now: clock, reach: 300, door: wayIn, buses: () => bus.doors }), walkers = people({ scene: near, folk, town: folks, height: (x, z, y) => y === null ? ground(x, z) : surface(x, z, y), ready: (x, z) => !!at(x, z)?.ready }); sim.riders = folk; sim.slots = folks.slot; folks.connect(sim, folk);
{ let n = matchMedia('(pointer: coarse)').matches ? 2 : 0; try { const e = gl.getContext().getExtension('WEBGL_debug_renderer_info'), name = e ? gl.getContext().getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; if (/swiftshader|llvmpipe|basic render/i.test(name)) n = 5; else if (/intel|mali|adreno|radeon\(tm\) graphics/i.test(name) && !/arc/i.test(name)) n = Math.max(n, 2); if (localStorage.quality !== undefined) n = +localStorage.quality || 0; } catch { } if (!window.__noAdapt) quality(n, false); }
const bus = buses({ sim, scene: near, table: 'data/city/buses.json', feeds: (await fetch('project.json').then(r => r.json()).catch(() => ({}))).buses, height: (x, z, y) => surface(x, z, y) });
// ---------- maps and street name ----------
const mini = $('#mini canvas').getContext('2d'), bigC = $('#big canvas'), big = bigC.getContext('2d'), view = { x: 0, z: 0, s: .05 }; let bigOn = false, bigDirty = false;
const arrow = (g, x, y, s) => { g.save(); g.translate(x, y); g.rotate(-P.yaw); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .7, s * .8); g.lineTo(0, s * .4); g.lineTo(-s * .7, s * .8); g.closePath(); g.fillStyle = '#d23c1e'; g.strokeStyle = '#fff'; g.lineWidth = s * .2; g.stroke(); g.fill(); g.restore(); };
const ppm = mapI.width / (W.x1 - W.x0), close = new Map(), blit = (g, x, z, s, w, h) => { const a = x - w / 2 / s, b = z - h / 2 / s; g.drawImage(mapI, (a - W.x0) * ppm, (b - W.z0) * ppm, w / s * ppm, h / s * ppm, 0, 0, w, h); };
function drawMini() {
  const r = P.fly ? 450 : 170, s = 200 / r; mini.fillStyle = '#3f687e'; mini.fillRect(0, 0, 400, 400); blit(mini, P.x, P.z, s, 400, 400); let made = 0;
  for (const k of near2(P.x, P.z, r)) { const c = chunks.get(k); if (!c || !c.solid) continue; if (!close.has(k)) { if (made++) continue; close.set(k, paintMap(c.d, c.ter, TN, c.x0, c.z0, C, W.lake, 1000)); } mini.drawImage(close.get(k), 200 + (c.x0 - P.x) * s, 200 + (c.z0 - P.z) * s, C * s, C * s); }
  for (const k of close.keys()) if (!chunks.has(k) || close.size > 9 && rectD(chunks.get(k), P.x, P.z) > 600) close.delete(k); bus.dots(mini, x => 200 + (x - P.x) * s, z => 200 + (z - P.z) * s, 400, 400, 17); arrow(mini, 200, 200, 15);
}
function drawBig() {
  const w = bigC.width, h = bigC.height, s = view.s, X = x => (x - view.x) * s + w / 2, Z = z => (z - view.z) * s + h / 2, q = devicePixelRatio > 1 ? 1.6 : 1; big.fillStyle = '#3f687e'; big.fillRect(0, 0, w, h); big.imageSmoothingQuality = 'high'; blit(big, view.x, view.z, s, w, h);
  big.textAlign = 'center'; big.textBaseline = 'middle'; big.lineJoin = 'round'; big.strokeStyle = '#fffd'; big.fillStyle = '#16242b'; const used = []; let n = 0;
  const label = (t, x, z, a, px, wt) => { if (x < 0 || z < 0 || x > w || z > h) return; big.font = `${wt} ${px * q}px system-ui`; const m = big.measureText(t).width / 2 + 4, e = Math.abs(Math.cos(a)) * m + 8, f = Math.abs(Math.sin(a)) * m + 8 * q; if (used.some(u => Math.abs(u[0] - x) < u[2] + e && Math.abs(u[1] - z) < u[3] + f)) return; used.push([x, z, e, f]); n++; big.save(); big.translate(x, z); big.rotate(a); big.lineWidth = 4 * q; big.strokeText(t, 0, 0); big.fillText(t, 0, 0); big.restore(); };
  for (const [t, x, z] of W.labels) label(t, X(x), Z(z), 0, 16, 700);
  for (const [t, x, z, a, m] of W.streets) { if (n > 160) break; if (!m && s < .22 || s < .05) continue; let r = a; if (Math.abs(r) > Math.PI / 2) r += Math.PI; label(t, X(x), Z(z), r, 12, 500); }
  bus.dots(big, X, Z, w, h, 11 * q); arrow(big, X(P.x), Z(P.z), 13 * q); bigDirty = false;
}
const drawMaps = () => { if (bigOn) { if (bigDirty || bus.size && fr % 30 === 0) drawBig(); } else drawMini(); };
const nearest = () => { let b = 'Thunder Bay', d = 1800; for (const [n, x, z, k] of W.labels) { const e = Math.hypot(P.x - x, P.z - z); if (k !== 'city' && e < d) { d = e; b = n; } } return b; };
function street() { let a = [1e9], b = [1e9]; for (const c of around(P.x, P.z)) for (const r of c.d.roads) { if (!r.m || !r.n) continue; const D = distTo(r.p, P.x, P.z); if (D < a[0]) { if (a[1] !== r.n) b = a; a = [D, r.n]; } else if (r.n !== a[1] && D < b[0]) b = [D, r.n]; }
  const el = $('#street'), dir = ['North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast', 'East', 'Northeast'][Math.round(((P.yaw % 6.2832 + 6.2832) % 6.2832) / .7854) % 8]; el.textContent = a[0] < 60 ? a[1] : nearest(); const s = document.createElement('small'); s.textContent = (a[0] < 60 && b[0] < 110 ? 'near ' + b[1] + ', ' : '') + 'facing ' + dir.toLowerCase(); el.append(s); }
function showBig(v) { bigOn = v; $('#big').style.display = v ? 'block' : 'none'; if (!v) return; document.exitPointerLock?.(); const r = bigC.getBoundingClientRect(), q = Math.min(2, devicePixelRatio); bigC.width = r.width * q; bigC.height = r.height * q; view.x = P.x; view.z = P.z; view.s = .16 * q; clampView(); bigDirty = true; drawMaps(); }
function clampView() { const m = Math.min(bigC.width / (W.x1 - W.x0), bigC.height / (W.z1 - W.z0)); view.s = Math.max(m * .95, Math.min(1.5, view.s)); const a = bigC.width / 2 / view.s, b = bigC.height / 2 / view.s, f = (v, lo, hi, e) => hi - lo < 2 * e ? (lo + hi) / 2 : Math.max(lo + e, Math.min(hi - e, v)); view.x = f(view.x, W.x0, W.x1, a); view.z = f(view.z, W.z0, W.z1, b); }
function zoom(f, px, pz) { const a = (px - bigC.width / 2), b = (pz - bigC.height / 2), x = view.x + a / view.s, z = view.z + b / view.s; view.s *= f; clampView(); view.x = x - a / view.s; view.z = z - b / view.s; clampView(); bigDirty = true; }
const onMap = e => { const r = bigC.getBoundingClientRect(), q = bigC.width / r.width; return [(e.clientX - r.left) * q, (e.clientY - r.top) * q]; }; let pan = null;
bigC.onwheel = e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015), ...onMap(e)); }; bigC.onpointerdown = e => { const [x, z] = onMap(e); pan = { x, z, vx: view.x, vz: view.z, moved: false }; bigC.setPointerCapture(e.pointerId); };
bigC.onpointermove = e => { if (!pan) return; const [x, z] = onMap(e); if (Math.hypot(x - pan.x, z - pan.z) > 6) pan.moved = true; if (pan.moved) { view.x = pan.vx - (x - pan.x) / view.s; view.z = pan.vz - (z - pan.z) / view.s; clampView(); bigDirty = true; } };
bigC.onpointerup = e => { const p = pan; pan = null; if (p && !p.moved) { const [x, z] = onMap(e); showBig(false); teleport(view.x + (x - bigC.width / 2) / view.s, view.z + (z - bigC.height / 2) / view.s); } };
$('#zin').onclick = () => zoom(1.6, bigC.width / 2, bigC.height / 2); $('#zout').onclick = () => zoom(1 / 1.6, bigC.width / 2, bigC.height / 2); $('#shut').onclick = () => showBig(false); $('#mini').onclick = () => showBig(!bigOn);
// ---------- search ----------
const LOCAL = await fetch('local/shops.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({})); W.places.push(...LOCAL.places || []); $('#menu').hidden = !LOCAL.shops; // names this copy may show but the project may not publish
try { W.places.push(...await get('city/places.json').then(r => r.json())); } catch (e) { console.warn('city places', e.message); }
W.places.push(...landmarkPlaces());
get('city/addresses.json').then(r => r.json()).then(o => { for (const [st, l] of Object.entries(o)) for (const a of l) ADDR.push(a[0] + ' ' + st); for (const p of unpack(o)) W.places.push(p); if (q.value) find(); }).catch(e => console.warn('addresses', e.message)); // arrives while you walk
const q = $('#q'), res = $('#res'), lookup = search(W.places); let hits = [], sel = 0;
const find = () => { hits = lookup(q.value, 9).hits; sel = 0; show(q.value.trim()); };
const show = typed => { res.replaceChildren(...hits.map((h, i) => { const b = document.createElement('button'); b.textContent = h[0]; b.className = i === sel ? 'on' : ''; b.onclick = () => pick(h); return b; })); if (typed && !hits.length) res.textContent = 'No match in Thunder Bay'; };
const pick = h => { teleport(h[2], h[3], h[4], h[5]); q.value = ''; hits = []; show(); q.blur(); lock(); };
q.oninput = find; q.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && hits[sel]) pick(hits[sel]); else if (e.key === 'Escape') { q.value = ''; find(); q.blur(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, Math.min(hits.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))); show(1); } };
// ---------- input ----------
const cv = $('#c'), touch = matchMedia('(pointer:coarse)').matches; if (touch) document.body.classList.add('touch');
const edit = inspector({ bus, fleet, walkers, town: folks, touch, cam, scene: near, canvas: cv, places: W.places, edits: EDITS, chunkAt: at, around, building, ground });
const lock = () => { if (!touch && !edit.on) { try { cv.requestPointerLock()?.catch?.(() => {}); } catch {} } };
const look = (dx, dy, k) => { P.yaw -= dx * k; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - dy * k)); };
let drag = null, down = null;
cv.onpointerdown = e => { q.blur(); if (edit.on) { drag = e; down = [e.clientX, e.clientY]; edit.aim(e); return; } if (touch) { drag = e; return; } if (!document.pointerLockElement) { drag = e; lock(); } else if (e.button === 0) { if (P.bike && !P.fly && !room) { tapped = !down2; keys.add('Hop'); } else use(); } }; // riding: hold to crouch, let go to hop
addEventListener('pointerup', e => { if (e.button === 0 && e.pointerType === 'mouse') keys.delete('Hop'); }); document.addEventListener('pointerlockchange', () => { keys.delete('Hop'); keys.delete('Drift'); });
cv.addEventListener('mousedown', e => { if (e.button === 2 && document.pointerLockElement && P.bike && !P.fly && !room) keys.add('Drift'); }); addEventListener('mouseup', e => { if (e.button === 2) keys.delete('Drift'); }); addEventListener('contextmenu', e => { if (document.pointerLockElement || e.target === cv) e.preventDefault(); }); // right button: skid to a stop
addEventListener('pointermove', e => { if (edit.on && e.target === cv) edit.aim(e); if (document.pointerLockElement === cv) look(e.movementX, e.movementY, .0022 * cam.fov / 68); else if (drag && e.pointerId === drag.pointerId) { look(e.clientX - drag.clientX, e.clientY - drag.clientY, .005); drag = e; } });
addEventListener('pointerup', e => { if (drag?.pointerId !== e.pointerId) return; drag = null; if (edit.on && e.target === cv && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { edit.aim(e); if (edit.open(keys.has('KeyE'))) keys.clear(); } });
addEventListener('keydown', e => { if (edit.studio) { if (e.code === 'Escape') { e.stopImmediatePropagation(); edit.leave(); } return; } if (e.altKey || /^Alt/.test(e.code)) e.preventDefault(); if (e.ctrlKey && e.code !== 'ControlLeft' && e.code !== 'AltRight' || e.metaKey) return; if (e.code === 'Slash') { e.preventDefault(); keys.clear(); document.exitPointerLock?.(); q.focus(); return; } if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; if (e.code === 'KeyB') getOff(); if (e.code === 'KeyF') toggleFly(); if (e.code === 'KeyE' && !bigOn && use()) return; if (e.code === 'KeyM') showBig(!bigOn); if (e.code === 'Escape' && bigOn) showBig(false); keys.add(e.code); });
addEventListener('keyup', e => { if (/^Alt/.test(e.code)) e.preventDefault(); keys.delete(e.code); }); addEventListener('blur', () => keys.clear());
{ const s = $('#stick'), k = s.firstElementChild; let id = null; const mv = e => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left - 60) / 45, y = (e.clientY - r.top - 60) / 45; const L = Math.max(1, Math.hypot(x, y)); stick.x = x / L; stick.y = y / L; k.style.transform = `translate(${stick.x * 40}px,${stick.y * 40}px)`; }; s.onpointerdown = e => { id = e.pointerId; s.setPointerCapture(id); mv(e); }; s.onpointermove = e => { if (e.pointerId === id) mv(e); }; s.onpointerup = s.onpointercancel = () => { id = null; stick.x = stick.y = 0; k.style.transform = ''; }; $('#fly').onclick = toggleFly; const hop = $('#hop'); hop.onpointerdown = e => { hop.setPointerCapture(e.pointerId); tapped = true; keys.add('Hop'); }; hop.onpointerup = hop.onpointercancel = () => keys.delete('Hop'); }
const size = () => { quality(level, false); gl.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', () => { size(); if (bigOn) showBig(true); }); size();
// ---------- doors and rooms ----------
let room = null, door = null, busy = false; const useB = $('#use'), fade = $('#fade'), wait = ms => new Promise(r => setTimeout(r, ms)), REACH = 2.4;
function findDoor() { // the enterable door you stand at and look towards
  if (room) { const [x, z] = room.exit, d = Math.hypot(room.x - x, room.z - z); return d < REACH && -Math.cos(P.yaw) * (z - room.z) - Math.sin(P.yaw) * (x - room.x) > .3 * d ? { label: 'Go outside' } : null; }
  if (P.fly || P.busy) return null; let b = null, bd = REACH; for (const c of around(P.x, P.z)) for (const q of c.doors || []) { const dx = q.x - P.x, dz = q.z - P.z, d = Math.hypot(dx, dz); if (d < bd && Math.abs(P.y - q.y) < 1.5 && -Math.sin(P.yaw) * dx - Math.cos(P.yaw) * dz > .4 * d) { b = q; bd = d; } } return b; }
function prompt() { const d = busy || bigOn ? null : findDoor(); if (d === door) return; if (!d || !door || d.label !== door.label) { useB.style.display = d ? 'block' : 'none'; if (d) { const b = document.createElement('b'); b.textContent = touch ? '' : 'E '; useB.replaceChildren(b, d.label); } } door = d; }
function street2(q) { // what you would see looking out of the door
  const t = new T.WebGLRenderTarget(1400, 600, { type: T.HalfFloatType }), v = new T.PerspectiveCamera(56, 1400 / 600, 20, 130000); v.rotation.order = 'YXZ'; v.position.set(q.x + q.nx * .8, q.y + EYE, q.z + q.nz * .8); v.rotation.y = Math.atan2(-q.nx, -q.nz); sky.position.copy(v.position); gl.setRenderTarget(t); gl.clear(); gl.render(back, v); gl.clearDepth(); v.near = .12; v.far = 5200; v.updateProjectionMatrix(); gl.render(near, v); gl.setRenderTarget(null); return t; }
async function enter(q) {
  if (busy || room) return; busy = true; keys.clear(); fade.style.opacity = 1;
  try { const [{ makeRoom }] = await Promise.all([import('./rooms.js'), wait(260)]), view = street2(q), r = makeRoom(q.room, near.environment, view.texture); r.view2 = view; r.door = q; [r.x, r.z] = r.spawn; room = r; P.yaw = r.spawn[2]; P.pitch = 0; P.vy = 0; $('#street').textContent = q.name; $('#mini').style.display = 'none'; }
  catch (e) { console.error('room', e); } finally { fade.style.opacity = 0; busy = false; } }
function outside() { const r = room, q = r.door; room = null; P.x = q.x + q.nx * 1.1; P.z = q.z + q.nz * 1.1; P.y = surface(P.x, P.z, q.y + 1); P.yaw = Math.atan2(-q.nx, -q.nz); P.pitch = 0; P.air = false; P.vy = 0; $('#mini').style.display = ''; r.dispose(); r.view2.dispose(); street(); }
async function leave() { if (busy || !room) return; busy = true; keys.clear(); fade.style.opacity = 1; await wait(260); if (room) outside(); fade.style.opacity = 0; busy = false; }
const use = () => { if (!door) return false; room ? leave() : enter(door); return true; }; useB.onclick = use;
function roomMove(dt, f, s) { const v = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4 : 2) * dt, sn = Math.sin(P.yaw), cs = Math.cos(P.yaw), dx = (-sn * f + cs * s) * v, dz = (-cs * f - sn * s) * v, r = .28, hit = (x, z) => x < r || z < r || x > room.w - r || z > room.d - r || room.solids.some(b => x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r); if (!hit(room.x + dx, room.z)) room.x += dx; if (!hit(room.x, room.z + dz)) room.z += dz; }
// ---------- loop ----------
let last = performance.now(), fr = 0; gl.shadowMap.autoUpdate = false; back.updateMatrixWorld(true); for (const o of back.children) if (o !== sky && o !== lake) o.updateMatrixWorld = () => { };
function frame(now) {
  if (edit.studio) { last = now; requestAnimationFrame(frame); return; } // the studio covers the city
  const ms = now - last, dt = Math.min(.05, ms / 1000); last = now; if (!bigOn && !P.busy) { if (!P.fly && !room) nearby(); move(dt); } fr++;
  const calm = idle(); govern(ms, calm);
  if (fr % 5 === 0) prompt();
  if (room) { cam.position.set(room.x, 1.65, room.z); cam.rotation.set(P.pitch, P.yaw, 0); cam.fov += ((keys.has('KeyZ') ? 14 : 68) - cam.fov) * Math.min(1, dt * 12); cam.near = .05; cam.far = 60; cam.updateProjectionMatrix(); gl.shadowMap.needsUpdate = true; gl.info.reset(); gl.clear(); gl.render(room.scene, cam); if (bigOn && fr % 3 === 0) drawMaps(); requestAnimationFrame(frame); return; }
  if (fr % 10 === 0 && !P.busy) stream(P.x, P.z); if (!P.busy) work(5, P.x, P.z);
  const riding = P.bike && !P.fly; if (riding) { behind(dt); if (down2) { bike.draw(down2.b, down2.x, down2.y + .05 * Math.abs(down2.lay), down2.z, false, down2.lay); bike.loose.show(down2.man.p); } else bike.draw(B, P.x, P.y, P.z); } else { cam.position.set(P.x, P.y + EYE, P.z); if (parked && !P.fly) bike.draw(parked.b, parked.x, surface(parked.x, parked.z, P.y + 1), parked.z, false); else bike.hide(); } cam.rotation.set(P.pitch, P.yaw, 0); cam.fov += ((keys.has('KeyZ') ? 14 : riding ? 66 + cams.fast * 8 : 68) - cam.fov) * Math.min(1, dt * (keys.has('KeyZ') || !riding ? 12 : 5)); CLOCK.value = now / 1000 % 3600;
  { const q = Math.max(.001, ms / 1e3), u = (P.x - me.x) / q, w = (P.z - me.z) / q, ok = Math.hypot(u, w) < 9; me.vx = riding ? -Math.sin(B.dir) * B.v : ok ? u : 0; me.vz = riding ? -Math.cos(B.dir) * B.v : ok ? w : 0; } me.x = P.x; me.z = P.z; me.bike = riding; sim.walkers.length = 0; if (!P.fly && !P.busy) sim.walkers.push(me); const sec = ms < 1000 ? ms / 1000 : 1; if (!folks.filled) folks.sort(P.x, P.z); folks.tick(chunks.size && idle() ? 7 : 3); folk.tick(Math.min(sec, .25), P.x, P.z); walkers.tick(Math.min(sec, .25), P.x, P.z, P.yaw, P.pitch); fleet.tick(now, ms < 1000 ? ms / 1000 : 1, P.x, P.z, P.yaw, P.pitch); pumps.tick(performance.now(), P.x, P.z); // cars brake for whoever is on the street
  fleet.dark = bus.dark = bike.dark = sky24.dark; sky24.tick(now, clock() * 1e3, P, sky24.dark > .05 ? [...fleet.beams(), ...bus.beams(), ...(riding ? [[P.x - Math.sin(B.dir) * .6, P.z - Math.cos(B.dir) * .6, -Math.sin(B.dir), -Math.cos(B.dir), P.y, 20, .16, .8]] : [])] : []);
  bus.tick(now, ms < 1000 ? ms / 1000 : 1, P.x, P.z);
  const sx = Math.round(P.x / 4) * 4, sz = Math.round(P.z / 4) * 4, sy = ground(sx, sz); if (fr % Q.every === 0 || sx !== sun.target.position.x || sz !== sun.target.position.z) gl.shadowMap.needsUpdate = true; sun.target.position.set(sx, sy, sz); sun.position.copy(sky24.LIGHT).multiplyScalar(350).add(sun.target.position);
  if (!P.busy) closeUp(); if (fr % 4 === 0) tick(1); if (fr % 3 === 0) drawMaps(); if (fr % 15 === 0 && !P.busy) { street(); history.replaceState(null, '', `#${P.x.toFixed(1)},${P.z.toFixed(1)},${P.yaw.toFixed(2)}`); }
  if (fr % 4 === 0) { cam.updateMatrixWorld(); edit.tick(keys.has('KeyE')); }
  sky.position.copy(cam.position); lake.position.x = cam.position.x; lake.position.z = cam.position.z; gl.info.reset(); gl.clear(); cam.near = 20; cam.far = 130000; cam.updateProjectionMatrix(); gl.render(back, cam); gl.clearDepth(); cam.near = .12; cam.far = 5200; cam.updateProjectionMatrix(); cull(); gl.render(near, cam);
  requestAnimationFrame(frame);
}
window.walk = { sky24, get fallen() { return down2; }, get bike() { return B; }, getOff, quality, get level() { return level; }, edit, bus, sim, fleet, folk, town: folks, walkers, step: move, P, W, teleport, surface, ground, building, keys, toggleFly, gl, tick, cam, near, back, chunks, stream, work, idle, dry, settle, enter, leave, use, get room() { return room; }, get door() { return door; } };
const due = await queue({ enter: to => { keys.clear(); drag = null; edit.enter(to); }, free: () => document.exitPointerLock?.() }); addEventListener('keydown', e => { if (!e.ctrlKey && !e.metaKey && !e.repeat && e.code === 'KeyR' && !edit.studio && e.target.tagName !== 'INPUT' && !room && !busy) due.toggle(); });
const spot = location.hash.slice(1).split(',').map(Number), pagoda = W.places.find(p => /pagoda/i.test(p[0]));
if (spot.length === 3 && spot.every(Number.isFinite)) { await teleport(spot[0], spot[1]); P.yaw = spot[2]; } else if (pagoda) await teleport(pagoda[2], pagoda[3], pagoda[4], pagoda[5]); else await teleport(0, 0);
tick(8); requestAnimationFrame(t => { last = t; frame(t); $('#start').style.display = 'none'; });
