// What makes a car see-through: a body with a hollow for the cabin, a frame with glass, seats, and the people in them. cars.js and trucks.js say which shape. The front bumper is at z = 0, looking along -z.
import * as T from 'three';
import { bodies } from './crowd.js';
import { looks } from './people.js';
const DARK = '#1b1e20', SEAT = '#3a3f44', FLOOR = '#26292b';
export const clear = () => new T.MeshStandardMaterial({ color: '#33464e', roughness: .06, metalness: .2, transparent: true, opacity: .3, depthWrite: false, side: T.DoubleSide, forceSinglePass: true });
export function kit({ box, tint, slab }) {
  const topAt = (p, z) => { for (let i = 0; i + 1 < p.length; i++) { const [a, h] = p[i], [b, k] = p[i + 1]; if (a <= z && b >= z && b - a > .2) return h + (k - h) * (z - a) / (b - a); } return 1; };
  const quad = (a, b, c, d) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.computeVertexNormals(); return tint(g, '#fff'); };
  const strut = (a, b, t, c, w = t) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), g = new T.BoxGeometry(w, t, A.distanceTo(B)), m = new T.Matrix4().lookAt(A, B, new T.Vector3(0, 1, .001)).setPosition(A.add(B).multiplyScalar(.5)); return tint(g.applyMatrix4(m), c); };
  const door = (side, w, z0, z1, floor, c) => { const s = new T.Shape([[z0, floor], [z0, topAt(side, z0)], [z1, topAt(side, z1)], [z1, floor]].map(q => new T.Vector2(...q))), t = .07; return [-1, 1].map(k => tint(new T.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(k > 0 ? w / 2 + .002 : -w / 2 - .002 + t, 0, 0), c)); };
  const kit = { // the lower body with a hollow from z0 to z1
    tub(side, w, z0, z1, floor, c) { const a = side.filter(q => q[0] <= z0 || q[0] >= z1), i = a.findIndex(q => q[0] >= z1), p = [...a.slice(0, i), [z0, topAt(side, z0)], [z0 + .05, floor], [z1 - .05, floor], [z1, topAt(side, z1)], ...a.slice(i)]; return { paint: [slab(p, w, c), ...door(side, w, z0 - .06, z1 + .06, floor - .02, c)], dark: [box(w - .16, .03, z1 - z0 - .1, 0, floor + .065, (z0 + z1) / 2, FLOOR)] }; },
    // q: the bottom and top of the windshield, then the top and bottom of the rear window, as [z, y]; posts: where the door posts are
    house(q, w, belt, c, posts = [], t = .05) { const X = y => w / 2 * (1 - (y - belt) * .28) - .02, P = (k, [z, y]) => [k * X(y), y, z], [a, b, d, e] = q, lin = (u, v, z) => [z, u[1] + (v[1] - u[1]) * (z - u[0]) / (v[0] - u[0] || 1)], paint = [], dark = [], glass = [quad(P(-1, a), P(1, a), P(1, b), P(-1, b)), quad(P(1, e), P(-1, e), P(-1, d), P(1, d))];
      for (const k of [-1, 1]) { glass.push(quad(P(k, a), P(k, b), P(k, d), P(k, e))); paint.push(strut(P(k, a), P(k, b), t, c), strut(P(k, d), P(k, e), t * 1.5, c), strut(P(k, b), P(k, d), t, c)); for (const z of posts) dark.push(strut(P(k, lin(a, e, z)), P(k, z < b[0] ? lin(a, b, z) : lin(b, d, z)), .03, DARK, .07)); } return { paint, dark, glass }; },
    seat: (x, h, z, c = SEAT) => [box(.46, .12, .48, x, h - .15, z, c), box(.46, .56, .1, x, h + .12, z + .3, c), box(.24, .15, .08, x, h + .5, z + .33, c)], bench: (h, z, w, c = SEAT) => [box(w, .12, .48, 0, h - .15, z, c), box(w, .54, .1, 0, h + .12, z + .3, c)],
    dash: (w, y, z, h, zd, x = -.37) => [box(w, .16, .34, 0, y - .1, z + .2, DARK), tint(new T.TorusGeometry(.18, .016, 5, 16).rotateX(-.45).translate(x, h + .36, zd - .52), '#0c0d0e')],
    cabin(w, q, h, rows, x = .37) { return [...kit.dash(w - .3, q[0][1], q[0][0], h, rows[0], -x), ...kit.seat(-x, h, rows[0]), ...kit.seat(x, h, rows[0]), ...rows.slice(1).flatMap(z => kit.bench(h, z, w - .46))]; } };
  return kit; }
// seats: [x, how high the hips are, z], the driver first
export const places = (h, rows, x = .37) => rows.flatMap((z, i) => i ? [[x, h, z], [-x, h, z], [0, h, z]] : [[-x, h, z], [x, h, z]]);
const arms = { left: [1.3, .75, 0], right: [1.3, .7, 0], hip: .5, lean: -.16, hips: 0, chest: 0, sway: 0 }, SIT = { ...arms, leftArm: [.45, .95], rightArm: [.5, 1] }, DRIVE = { ...arms, leftArm: [.98, .5], rightArm: [.95, .55] };
export function inside(scene) { const B = bodies(scene, 340, 14), M = new T.Matrix4(), W = new T.Matrix4(), R = new T.Matrix4(), V = new T.Vector3(), S = new T.Vector3(1, 1, 1), Q = new T.Quaternion(), E = new T.Euler(0, 0, 0, 'YXZ'), I = new T.Quaternion(), known = new Map();
  const who = (id, age) => { let p = known.get(id); if (!p) { if (known.size > 2000) known.clear(); known.set(id, p = { id, ...looks(id, age) }); } return p; };
  return { begin: dark => B.begin(dark * .55), end: () => B.end(), car(v, d, seats, people, dip = 0, lean = 0, k = 1) { M.compose(V.set(v.x, v.y1, v.z), Q.setFromEuler(E.set(v.pitch, v.yaw, 0)), S.set(1, 1, 1)); if (dip || lean) { const at = 2.3 * k; M.multiply(R.makeTranslation(0, .4, at)).multiply(R.makeRotationZ(lean)).multiply(R.makeRotationX(dip)).multiply(R.makeTranslation(0, -.4, -at)); } /* the car dips and leans, and they with it */
      for (let i = 0; i < people.length && i < seats.length; i++) { const [x, h, z] = seats[i], p = who(people[i].id, people[i].age ?? 35), t = Math.min(1, p.tall) * .94; W.compose(V.set(x, h - .5 * t, z * k), I, S.set(t, t, t)); B.add(W.premultiply(M), d, p, i ? SIT : DRIVE); } S.set(1, 1, 1); }, get count() { return B.count; } }; }
