// What you bump into besides buildings: signs, poles, hydrants, tree trunks, fences, cars, buses and people. No drawing here, so it can be checked without a browser (tools/test/solid.mjs).
const CELL = 8, key = (x, z) => Math.floor(x / CELL) * 1e5 + Math.floor(z / CELL);

// posts: [x, z, radius, height]; rails: [x1, z1, x2, z2, half width, height]
export function grid(posts, rails = []) {
  const m = new Map(), put = (k, o) => { let l = m.get(k); if (!l) m.set(k, l = []); if (!l.includes(o)) l.push(o); };
  for (const p of posts) for (const a of [-1, 1]) for (const b of [-1, 1]) put(key(p[0] + a * 1.2, p[1] + b * 1.2), p);
  for (const r of rails) { const n = Math.ceil(Math.hypot(r[2] - r[0], r[3] - r[1]) / 2) || 1; for (let i = 0; i <= n; i++) { const x = r[0] + (r[2] - r[0]) * i / n, z = r[1] + (r[3] - r[1]) * i / n; for (const a of [-1, 1]) for (const b of [-1, 1]) put(key(x + a * 1.2, z + b * 1.2), r); } }
  return m;
}

// Moves p = { x, z } out of whatever it is in. r: how wide p is; up: how high above the ground it is, so you can jump over low things. Returns what was hit or null
export function bump(p, r, up, grids) {
  let hit = null; const k = key(p.x, p.z);
  for (const g of grids) for (const o of g.get(k) || []) {
    const rail = o.length === 6, tall = o[o.length - 1]; if (up > tall) continue;
    let x = o[0], z = o[1]; if (rail) { const dx = o[2] - x, dz = o[3] - z, t = Math.max(0, Math.min(1, ((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz || 1))); x += dx * t; z += dz * t; }
    const w = o[rail ? 4 : 2] + r, dx = p.x - x, dz = p.z - z, L = Math.hypot(dx, dz); if (L >= w || L < 1e-6) continue;
    p.x = x + dx / L * w; p.z = z + dz / L * w; hit = { nx: dx / L, nz: dz / L, vx: 0, vz: 0 };
  }
  return hit;
}

// The same for things that move or may drive away: { x, z, yaw, w, l, y, h, vx, vz }, middle, half width, half length, bottom, height and speed
export function shove(p, r, y, boxes) {
  let hit = null;
  for (const b of boxes) {
    const X = p.x - b.x, Z = p.z - b.z, far = b.l + b.w + r; if (Math.abs(X) > far || Math.abs(Z) > far || y > b.y + b.h || y < b.y - 2.5) continue;
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), u = X * c - Z * s, v = X * s + Z * c, du = b.w + r - Math.abs(u), dv = b.l + r - Math.abs(v); if (du <= 0 || dv <= 0) continue;
    const side = du < dv, a = side ? Math.sign(u) || 1 : 0, e = side ? 0 : Math.sign(v) || 1, d = side ? du : dv, nx = a * c + e * s, nz = -a * s + e * c; p.x += nx * d; p.z += nz * d; hit = { nx, nz, vx: b.vx || 0, vz: b.vz || 0, soft: b.soft };
  }
  return hit;
}
