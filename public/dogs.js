// The dogs that come along on a walk: which coat, where they go on the leash, and how they step. No drawing here (collie.js does that), so it also runs in Node.
// Every dog is a rough collie. 70% of the people who go for a walk have one (SHARE). They walk at the left of their person, a little ahead, and stop now and then to sniff.
import { bend } from './gait.js';
export const SHARE = .7, COATS = ['Tricolour', 'Sable', 'Blue merle'], LEASH = 1.75;
const NAMES = 'Bella Cooper Daisy Finn Ginger Heidi Hunter Juno Kaija Lady Laddie Lass Luna Maple Max Misty Molly Murphy Nova Oskar Piper Poppy Ranger Rosie Rusty Sadie Scout Shadow Skye Teddy Toby Willow'.split(' ');
export const owned = h => h(0) >= SHARE ? null : { name: NAMES[Math.floor(h(1) * NAMES.length)], coat: Math.floor(h(2) * 3), shade: h(3), seed: h(4), size: .94 + h(5) * .12 }; // h(n): a fixed number from 0 to 1 that belongs to this person
export const called = d => `${d.name}, ${COATS[d.coat].toLowerCase()} rough collie`;
const hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t)), TAU = Math.PI * 2;
export const leash = (d, p) => ({ ...d, x: p.x, z: p.Z, hx: p.hx, hz: p.hz, vx: 0, vz: 0, v: 0, phase: d.seed, t: d.seed * 90, next: 6 + d.seed * 25, sniff: 0, nose: 0 });
export function heel(d, p, dt, spot) { // one moment of a dog whose person p (people.js) walks along the line p.l
  d.t += dt; const z = p.z[p.zi], road = p.on || z && z.s0 - p.s < 4.5, end = clamp(Math.min(p.s, p.l.len - p.s) / 2, 0, 1), up = !p.downed;
  if (d.sniff > 0) { d.sniff -= dt; if (road || !up) d.sniff = 0; } else if ((d.next -= dt) < 0) { if (!road && end === 1 && up && p.v > .5 && p.v < 2) { d.sniff = 2.5 + (d.t * 7.3 % 1) * 4; d.next = 18 + (d.t * 3.7 % 1) * 45; } else d.next = 3; }
  const ahead = d.sniff > 0 ? .95 : road ? .25 : .6 + .3 * Math.sin(d.t * .31), side = -(d.sniff > 0 ? .95 : .6 + .1 * Math.sin(d.t * .19 + 2)) * end; let s = Math.min(p.s + ahead, p.l.len); if (z && !p.on && !p.ok) s = Math.min(s, Math.max(p.s, z.s0 - .75)); // it waits at the curb too
  const q = spot(p.l, s), mine = (p.lane || 0) * end + (p.aside || 0) + side, u = q[0] - q[3] * mine - d.x, w = q[1] + q[2] * mine - d.z, L = hyp(u, w); if (L > 6) { d.x += u; d.z += w; d.vx = d.vz = 0; return d; }
  let vx = q[2] * p.v + u * 2, vz = q[3] * p.v + w * 2; const V = hyp(vx, vz), top = Math.max(2.2, p.v + 1.3), c = V < .12 ? 0 : Math.min(1, top / V), k = 1 - Math.exp(-dt * 6); d.vx += (vx * c - d.vx) * k; d.vz += (vz * c - d.vz) * k; d.v = hyp(d.vx, d.vz); if (d.v < .06) d.v = d.vx = d.vz = 0; d.x += d.vx * dt; d.z += d.vz * dt;
  if (d.v > .2) { const t = 1 - Math.exp(-dt * 5), a = d.hx + (d.vx / d.v - d.hx) * t, b = d.hz + (d.vz / d.v - d.hz) * t, l = hyp(a, b); if (l > .05) { d.hx = a / l; d.hz = b / l; } else { d.hx = -d.hz; d.hz = d.hx; } }
  d.nose += ((d.sniff > 0 && L < .5 ? 1 : 0) - d.nose) * (1 - Math.exp(-dt * 4)); d.phase = (d.phase + dt * d.v / (pace(d.v) * d.size)) % 1; return d; }
// ---------- how it steps ----------
// For a dog 60 cm high at the shoulder. Two bones per leg: the front leg folds its wrist forward, the hind leg its hock backward
export const FRONT = { y: .53, z: -.2, x: .075, joint: .2, foot: .03 }, HIND = { y: .5, z: .25, x: .08, joint: .19, foot: 0 };
export const pace = u => .74 * Math.sqrt(Math.max(.05, u)); // metres covered by one round of the four legs
export function trot(ph, u, o = {}) { // o.legs: front left, front right, hind left, hind right, each [upper angle, lower angle, paw angle, stretch]. Below about 1.2 m/s one leg after the other, above it two and two across
  const S = pace(u), m = ease(u / .45), fast = ease((u - .9) / .7), duty = .64 - .16 * fast, half = S * duty / 2, at = [.25 + .25 * fast, .75 + .25 * fast, 0, .5]; o.legs = []; o.feet = [];
  o.bob = m * (.004 + .01 * fast) * Math.cos(TAU * 2 * (ph - duty / 2)); for (let i = 0; i < 4; i++) { const B = i < 2 ? FRONT : HIND, t = (ph + at[i]) % 1, rest = i < 2 ? 0 : .05; let f, lift = 0, paw = 0;
    if (t < duty) f = half * (1 - 2 * t / duty); else { const s = (t - duty) / (1 - duty); f = half * (2 * ease(s) - 1); lift = Math.sin(Math.PI * s ** .85) * (.05 + .045 * fast) * m; paw = -1.15 * Math.sin(Math.PI * s ** .7) * m; }
    f = f * m - rest; const a = B.y - B.joint, b = B.joint - B.foot, D = B.y - .03 + o.bob - lift, r = hyp(f, D), [A, k] = bend(i < 2 ? f : -f, D, a, b); o.legs.push(i < 2 ? [A, A - k, paw, Math.max(1, r / (a + b))] : [-A, -A + k, paw, Math.max(1, r / (a + b))]); o.feet.push([f, lift]); } return o; }
