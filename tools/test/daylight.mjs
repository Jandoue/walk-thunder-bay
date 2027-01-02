// Checks the sun and moon without a browser. node tools/test/daylight.mjs
import { sun, moon, edges, light, dir } from '../../public/daylight.js';
const t = ms => new Date(ms).toLocaleTimeString('en-CA', { timeZone: 'America/Toronto', hour: '2-digit', minute: '2-digit' });
for (const d of ['2026-03-20', '2026-06-21', '2026-10-07', '2026-12-21', '2027-01-02']) { const n = Date.parse(d + 'T18:00:00Z'), e = edges(n); let top = -90; for (let m = -360; m < 360; m += 2) top = Math.max(top, sun(n + m * 6e4).alt); console.log(d, 'sunrise', t(e.rise), 'sunset', t(e.set), 'highest', top.toFixed(1) + '°'); }
for (const [n, s] of [['full moon', '2026-12-24T01:28:00Z'], ['new moon', '2027-01-07T20:24:00Z'], ['full moon', '2027-01-22T12:17:00Z']]) console.log(n, s, 'shines', Math.round(moon(Date.parse(s)).lit * 100) + '%');
let worst = 0, p = light(-25); for (let a = -25; a < 60; a += .1) { const l = light(a); worst = Math.max(worst, Math.abs(l.sun - p.sun), Math.abs(l.fill - p.fill)); p = l; } console.log('biggest jump in brightness per 0.1°:', worst.toFixed(3), ' noon points', dir(sun(Date.parse('2026-06-21T18:00:00Z'))).map(v => v.toFixed(2)).join(' '), '(east, up, south)');
