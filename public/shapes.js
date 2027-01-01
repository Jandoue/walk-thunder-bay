// Meshes of the generated buildings, shared by the city and the model viewer.
import * as T from 'three';
const rnd = s => { const v = Math.sin(s * 91.3458) * 47453.5453; return v - Math.floor(v); };
export const roofCol = ['#3d3b3a', '#4b4540', '#57493d', '#3f4649', '#5a3a31', '#4a4f48', '#6a655d'].map(c => new T.Color(c)), flatCol = ['#77756f', '#5c5b59', '#8b8982', '#4b4a49'].map(c => new T.Color(c));
export function wallGeo(a, l) { // l: offsets of 10-number wall records
  const n = l.length, p = new Float32Array(n * 12), q = new Float32Array(n * 12), w = new Float32Array(n * 16), s = new Float32Array(n * 16), ix = new Uint32Array(n * 6);
  l.forEach((i, r) => { const x1 = a[i], z1 = a[i + 1], x2 = a[i + 2], z2 = a[i + 3], b = a[i + 4], h1 = a[i + 5], h2 = a[i + 6], L = a[i + 7], o = a[i + 8], c = a[i + 9], k = Math.hypot(x2 - x1, z2 - z1) || 1, nx = -(z2 - z1) / k, nz = (x2 - x1) / k, e = Math.min(h1, h2) - b - .3, v = r * 4, id = Math.abs(Math.round(x1 * 7 + z1 * 13)) % 991;
    p.set([x1, b, z1, x2, b, z2, x2, h2, z2, x1, h1, z1], r * 12); w.set([L, o, -.3, e, L, o + k, -.3, e, L, o + k, h2 - b - .3, e, L, o, h1 - b - .3, e], r * 16); for (let j = 0; j < 4; j++) { q.set([nx, 0, nz], r * 12 + j * 3); s.set([c >> 1 & 15, (c >> 5) % 977, c & 1, id], r * 16 + j * 4); } ix.set([v, v + 1, v + 2, v, v + 2, v + 3], r * 6); });
  const g = new T.BufferGeometry(); for (const [k, d, z] of [['position', p, 3], ['normal', q, 3], ['aW', w, 4], ['aS', s, 4]]) g.setAttribute(k, new T.BufferAttribute(d, z)); g.setIndex(new T.BufferAttribute(ix, 1)); return g;
}
export function roofGeo(a, l) { const p = new Float32Array(l.length * 9), c = new Float32Array(l.length * 9); l.forEach((i, r) => { const id = a[i + 9] >> 3, col = a[i + 9] & 7 ? roofCol : flatCol, q = col[Math.floor(rnd(id) * col.length)]; for (let k = 0; k < 9; k++) p[r * 9 + k] = a[i + k]; for (let k = 0; k < 3; k++) c.set([q.r, q.g, q.b], r * 9 + k * 3); }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); g.computeVertexNormals(); return g; }
