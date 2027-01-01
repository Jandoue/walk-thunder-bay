// Paints the ground (streets, sidewalks, parks, rails...) of one chunk, one 200 m tile at a time, onto canvases.
export const TILE = 200;
const fill = { farmland: '#969c58', wood: '#5b6f3d', scrub: '#74824c', wetland: '#6c7a54', railway: '#8b8470', industrial: '#8f8b7d', brownfield: '#8d8b6c', construction: '#938a78', quarry: '#a0947c', commercial: '#8b8a85', retail: '#8b8a85', park: '#6f8f4b', sand: '#c4b48a', water: '#264a5c', plaza: '#aaa59b', apron: '#808182', parking: '#5f6163', track: '#8c5442', pitch: '#64954a', pitch_hard: '#4f7d6c', playground: '#c3a878', pool: '#4696aa' };
const offset = (p, d) => { const o = []; for (let i = 0; i < p.length; i += 2) { const a = Math.max(0, i - 2), b = Math.min(p.length - 2, i + 2), dx = p[b] - p[a], dz = p[b + 1] - p[a + 1], L = Math.hypot(dx, dz) || 1; o.push(p[i] - dz / L * d, p[i + 1] + dx / L * d); } return o; };
const noise = document.createElement('canvas'); noise.width = noise.height = 256; { const g = noise.getContext('2d'); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 900; i++) { g.fillStyle = R() > .5 ? 'rgba(40,60,15,.05)' : 'rgba(190,180,90,.05)'; const x = R() * 256, y = R() * 256, r = 3 + R() * 16; for (const a of [-256, 0, 256]) for (const b of [-256, 0, 256]) { g.beginPath(); g.arc(x + a, y + b, r, 0, 7); g.fill(); } } }
const trace = (g, p, close) => { g.moveTo(p[0], p[1]); for (let n = 2; n < p.length; n += 2) g.lineTo(p[n], p[n + 1]); if (close) g.closePath(); };
export function groundPainter(c, x0, z0, size) {
  const N = size / TILE, idx = Array.from({ length: N * N }, () => ({ a: [], r: [], t: [], s: [] }));
  const add = (o, k, pad, p) => {
    let a = 1e9, b = 1e9, e = -1e9, f = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); e = Math.max(e, p[i]); b = Math.min(b, p[i + 1]); f = Math.max(f, p[i + 1]); }
    for (let j = Math.max(0, Math.floor((b - pad - z0) / TILE)); j <= Math.min(N - 1, Math.floor((f + pad - z0) / TILE)); j++) for (let i = Math.max(0, Math.floor((a - pad - x0) / TILE)); i <= Math.min(N - 1, Math.floor((e + pad - x0) / TILE)); i++) idx[j * N + i][k].push(o);
  };
  for (const a of c.areas) add(a, 'a', 1, a.p[0]); for (const r of c.roads) if (!r.b) add(r, 'r', r.w / 2 + 6, r.p); for (const p of c.rails) add(p, 't', 4, p); for (const s of c.streams) add(s, 's', 4, s.p);
  return (i, j, px) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = px; const g = cv.getContext('2d', { alpha: false }), k = px / TILE, t = idx[j * N + i], X = x0 + i * TILE, Z = z0 + j * TILE;
    g.fillStyle = '#748d4c'; g.fillRect(0, 0, px, px); g.setTransform(k, 0, 0, k, -X * k, -Z * k); g.lineJoin = 'round';
    const line = (p, wd, col, dash, cap = 'round') => { g.beginPath(); trace(g, p); g.lineWidth = wd; g.strokeStyle = col; g.lineCap = cap; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
    const area = a => { g.beginPath(); for (const r of a.p) trace(g, r, 1); if (a.k === 'parking_space') { g.lineWidth = .1; g.strokeStyle = '#d9d8d0'; g.stroke(); } else { g.fillStyle = a.fill || fill[a.k]; g.fill('evenodd'); if (a.k.startsWith('pitch')) { g.lineWidth = .12; g.strokeStyle = '#e8eadf'; g.stroke(); } } };
    const hand = top => { for (const a of t.a) if (a.hand && !!a.top === top) { if (a.stripes) { g.lineCap = 'butt'; g.lineWidth = .12; g.strokeStyle = a.color || '#d6cfa8'; g.beginPath(); for (const l of a.stripes) trace(g, l); g.stroke(); } else area(a); } }; // paving from edits.json
    for (const a of t.a) if (a.k !== 'water' && !a.hand && !a.mark) area(a);
    g.save(); g.translate(X, Z); g.scale(.25, .25); g.fillStyle = g.createPattern(noise, 'repeat'); g.fillRect(0, 0, TILE * 4, TILE * 4); g.restore();
    for (const s of t.s) { line(s.p, s.w + 1.6, '#6d6a50'); line(s.p, s.w, fill.water); } for (const a of t.a) if (a.k === 'water') area(a);
    for (const r of t.t) { line(r, 3.4, '#7b7468', 0, 'butt'); line(r, 2.5, '#4d4238', [.24, .38], 'butt'); for (const d of [-.72, .72]) line(offset(r, d), .09, '#b9a894'); }
    hand(false);
    const m = t.r.filter(r => r.m), s = t.r.filter(r => !r.m);
    for (const r of m) if (r.s) line(r.p, r.w + (r.c ? 6.4 : 7.4), '#b3afa5'); else if (r.rural) line(r.p, r.w + 2.4, '#8f8877');
    if (px > 1000) for (const r of m) if (r.s) for (const d of [-1, 1]) line(offset(r.p, d * (r.w / 2 + (r.c ? 1.6 : 2.9))), r.c ? 3.2 : 1.6, '#97938a', [.07, 1.45], 'butt'); // joints between sidewalk slabs
    for (const r of m) if (r.s && !r.c) line(r.p, r.w + 4.2, '#718b4a');
    hand(true);
    for (const r of s) if (r.k === 'service') line(r.p, r.w, r.u ? '#8f8877' : '#66686a'); else if (r.k === 'runway' || r.k.startsWith('taxi')) line(r.p, r.w, '#6a6c6e', 0, r.k === 'runway' ? 'butt' : 'round');
    for (const r of s) if (r.k === 'runway') { line(r.p, .9, '#e4e4de', [30, 20], 'butt'); for (const d of [-1, 1]) line(offset(r.p, d * (r.w / 2 - 1)), .9, '#e4e4de'); } else if (r.k.startsWith('taxi')) line(r.p, .3, '#d9ae3c');
    for (const r of s) if (!['service', 'crossing', 'runway', 'taxiway', 'taxilane'].includes(r.k)) line(r.p, r.w, r.k === 'cycleway' ? '#6b6c6c' : r.u || r.k === 'track' || r.k === 'path' ? '#a3977c' : '#b5b1a7'); // under the streets: a path stops at the curb
    for (const r of m) if (!r.rural) line(r.p, r.w + .36, '#c2beb4');
    for (const r of m) line(r.p, r.w, r.u ? '#8f8877' : '#595b5e');
    for (const r of m) if (!r.u && /^(motorway|trunk|primary|secondary|tertiary)$/.test(r.k)) {
      if (r.o) { if (r.ln >= 2) line(r.p, .11, '#dcdcd6', [3, 6], 'butt'); for (const d of [-1, 1]) line(offset(r.p, d * (r.w / 2 - .5)), .11, d < 0 ? '#d9ae3c' : '#dcdcd6', 0, 'butt'); }
      else if (r.ln >= 4) { for (const d of [-.13, .13]) line(offset(r.p, d), .11, '#d9ae3c', 0, 'butt'); for (const d of [-3.5, 3.5]) line(offset(r.p, d), .11, '#dcdcd6', [3, 6], 'butt'); } else line(r.p, .12, '#d9ae3c', [3, 3], 'butt');
    }
    for (const r of s) if (r.k === 'crossing') { line(r.p, 2.6, '#595b5e', 0, 'butt'); line(r.p, 2.4, '#dedfd9', [.5, .6], 'butt'); }
    for (const a of t.a) if (a.mark) area(a);
    return cv;
  };
}
export function paintMap(c, ter, n, x0, z0, size, lake, px) { // close-up map of one chunk
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const g = cv.getContext('2d'), k = px / size, m = size / 2, im = g.createImageData(m, m);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const q = (j + 1) * n + i + 1, wet = ter[q] / 100 + 170 < lake - .1, s = wet ? 0 : Math.max(-22, Math.min(22, (ter[q] - ter[q - n - 1]) * .35)); im.data.set(wet ? [63, 104, 126, 255] : [207 + s, 209 + s, 186 + s, 255], (j * m + i) * 4); }
  const t = document.createElement('canvas'); t.width = t.height = m; t.getContext('2d').putImageData(im, 0, 0); g.drawImage(t, 0, 0, px, px); g.setTransform(k, 0, 0, k, -x0 * k, -z0 * k); g.lineCap = g.lineJoin = 'round';
  for (const a of c.areas) if (['park', 'wood', 'pitch', 'water', 'pool'].includes(a.k)) { g.beginPath(); for (const r of a.p) trace(g, r, 1); g.fillStyle = a.k === 'water' || a.k === 'pool' ? '#3f687e' : '#a9bf86'; g.fill('evenodd'); }
  const line = (p, w, s) => { g.beginPath(); trace(g, p); g.lineWidth = w; g.strokeStyle = s; g.stroke(); };
  for (const s of c.streams) line(s.p, 2, '#3f687e'); for (const r of c.rails) line(r, 1.5, '#6b6259');
  for (const r of c.roads) if (!r.m && ['service', 'runway', 'taxiway', 'taxilane'].includes(r.k)) line(r.p, r.k === 'service' ? 3 : r.w, '#fff'); for (const r of c.roads) if (r.m) line(r.p, r.w + 2, /trunk|primary|secondary|motorway/.test(r.k) ? '#f0bf6b' : '#fff');
  g.fillStyle = '#8b7d6f'; for (const f of c.foot) { g.beginPath(); trace(g, f, 1); g.fill(); }
  const seen = []; g.font = '600 13px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = '#fffd'; g.fillStyle = '#16242b';
  for (const r of c.roads.filter(r => r.m && r.n).sort((a, b) => b.p.length - a.p.length)) { const q = (r.p.length >> 2) * 2, a = Math.max(0, q - 2), x = (r.p[a] + r.p[q]) / 2, z = (r.p[a + 1] + r.p[q + 1]) / 2, w = g.measureText(r.n).width / 2; if (x - w < x0 || x + w > x0 + size || z < z0 + 8 || z > z0 + size - 8 || seen.some(s => Math.hypot(s[0] - x, s[1] - z) < (s[2] === r.n ? 350 : 70))) continue; seen.push([x, z, r.n]); let t = Math.atan2(r.p[q + 1] - r.p[a + 1], r.p[q] - r.p[a]); if (Math.abs(t) > Math.PI / 2) t += Math.PI; g.save(); g.translate(x, z); g.rotate(t); g.strokeText(r.n, 0, 0); g.fillText(r.n, 0, 0); g.restore(); }
  return cv;
}
