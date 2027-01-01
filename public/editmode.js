// Edit mode in the city: point at a house to see its JSON, click it to open it in the studio, which lies over the city.
import * as T from 'three';
import { footAt, inside, outline } from './chunk.js';
import { house, plotOf, base, content } from './house.js';
import { pretty } from './prompt.js';
export function editMode({ cam, scene, canvas, places, edits, chunkAt, around, building, ground }) {
  const $ = s => document.querySelector(s), box = $('#json'), known = new WeakMap(), ray = new T.Raycaster(), mouse = new T.Vector2(), mark = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#ff9a1f', transparent: true, opacity: .3, side: T.DoubleSide, depthWrite: false })); mark.visible = false; mark.frustumCulled = false; scene.add(mark);
  let on = false, seen = false, now = null;
  const full = c => c.all ? { ...c, walls: c.all[0], roofs: c.all[1] } : c;
  function about(x, z) { // the house on this spot
    const c = chunkAt(x, z); if (!c?.d) return null; const id = footAt(c, x, z); if (id < 0) return null; let m = known.get(c); if (!m) known.set(c, m = new Map()); if (m.has(id)) return m.get(id);
    const near = around(x, z).map(full), s = house(full(c), id, places), old = edits.find(e => inside(s.ring, ...e.at)), low = Math.min(...s.ring.map(p => ground(...p))), h = { at: s.at, ring: s.ring, low, top: low + Math.max(s.peak, 2.5), old, s, near }; for (const i of s.ids) m.set(i, h); return h; }
  const text = h => { if (!h.text) { const b = h.old ? content(h.old) : base(plotOf(h.s, h.near), h.near); h.name = b.name; h.text = pretty(b); h.s = h.near = null; } return h.text; };
  function find() { // along the line of sight: the first house it enters below the roof, unless the ground comes first
    ray.setFromCamera(mouse, cam); const o = cam.position, d = ray.ray.direction; for (let t = .5; t < 160; t += .35) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < ground(x, z) - .3) return null; if (building(x, z)) { const h = about(x, z); if (h && y < h.top) return h; } } return null; }
  function show(h) { if (h === now) return; now = h; mark.visible = !!h; canvas.style.cursor = on ? h ? 'pointer' : 'grab' : ''; box.hidden = !h; if (!h) return;
    const P = [], I = []; h.ring.forEach((a, k) => { const b = h.ring[(k + 1) % h.ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / L * .12, z = (b[0] - a[0]) / L * .12, n = P.length / 3; P.push(a[0] + x, h.low - .3, a[1] + z, b[0] + x, h.low - .3, b[1] + z, b[0] + x, h.top, b[1] + z, a[0] + x, h.top, a[1] + z); I.push(n, n + 1, n + 2, n, n + 2, n + 3); });
    mark.geometry.dispose(); mark.geometry = new T.BufferGeometry(); mark.geometry.setAttribute('position', new T.Float32BufferAttribute(P, 3)); mark.geometry.setIndex(I); const t = text(h); box.querySelector('b').textContent = h.name; box.querySelector('small').textContent = h.old ? 'Modelled. Click to edit it in the studio.' : 'Not modelled yet, this is the city’s guess. Click to model it in the studio.'; box.querySelector('pre').textContent = t; box.querySelector('pre').scrollTop = 0; }
  // the studio is its own page in a frame: it keeps what you were doing when it is closed, and the city stands still while it is open
  const over = $('#studio'); let frame = null, open = false;
  function enter(at) { const url = 'studio.html#' + at; if (!frame) { frame = Object.assign(document.createElement('iframe'), { src: url, title: 'Studio', allow: 'clipboard-write' }); over.prepend(frame); } else frame.contentWindow.location.replace(new URL(url, location.href)); show(null); seen = false; over.hidden = false; open = true; frame.focus(); }
  function leave() { if (!open) return; open = false; over.hidden = true; frame.blur(); canvas.focus(); }
  $('#back').onclick = leave; addEventListener('message', e => { if (e.source === frame?.contentWindow && e.origin === location.origin && e.data === 'close studio') leave(); });
  const aim = e => { mouse.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); seen = true; };
  canvas.addEventListener('pointerleave', () => { seen = false; if (on) show(null); }); canvas.addEventListener('wheel', e => { if (on && now) box.querySelector('pre').scrollTop += e.deltaY; }, { passive: true });
  return { get on() { return on; }, get house() { return now; }, aim, set(v) { on = v; seen = false; document.body.classList.toggle('editing', v); show(null); canvas.style.cursor = v ? 'grab' : ''; }, tick() { if (on && seen) show(find()); },
    open() { const h = find(); show(h); if (h) enter(h.at); return !!h; }, get studio() { return open; }, enter, leave }; }
