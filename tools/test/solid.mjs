// node tools/test/solid.mjs : bumping into things, without a browser
import { grid, bump, shove } from '../../public/solid.js';
let bad = 0; const ok = (n, v) => { console.log(v ? 'PASS' : 'FAIL', n); if (!v) bad = 1; };
const g = grid([[10, 10, .05, 2.8]], [[0, 0, 0, 20, .05, 1.2]]);
let p = { x: 10.2, z: 10 }; ok('a sign pushes you off', bump(p, .38, 0, [g]) && Math.abs(Math.hypot(p.x - 10, p.z - 10) - .43) < 1e-6);
p = { x: .1, z: 11 }; ok('a fence pushes you back', bump(p, .38, 0, [g]) && Math.abs(p.x - .43) < 1e-6); p = { x: .1, z: 11 }; ok('a fence can be jumped', !bump(p, .38, 1.4, [g]));
for (let a = 0; a < 7; a += .3) { const car = { x: 5, z: 5, yaw: a, w: .9, l: 2.3, y: 0, h: 1.5 }; for (let i = 0; i < 400; i++) { const q = { x: 5 + Math.sin(i * 7) * 3, z: 5 + Math.cos(i * 3) * 3 }; shove(q, .38, 0, [car]); if (shove({ ...q, x: q.x, z: q.z }, .37, 0, [car])) bad = 2; } } ok('never left inside a car, whichever way it points', bad !== 2);
p = { x: 5, z: 5 }; ok('over a car roof', !shove(p, .38, 1.6, [{ x: 5, z: 5, yaw: 0, w: .9, l: 2.3, y: 0, h: 1.5 }])); process.exit(bad);
