// One house as the viewer and the city (while flying) see it: both halves of a semi-detached, its address, and the JSON it starts from.
import { describe, twin, toLine } from './chunk.js';
import { title, front } from './prompt.js';
import { guess, yard } from './plot.js';
export function house(c, id, places, name, look) { // c: the piece of the city the house stands in, id: its footprint
  const other = twin(c, id), s = describe(c, other < 0 ? id : [id, other], places), [x, z] = s.at; s.one = other < 0 ? s : describe(c, id);
  if (!name && !s.address) { let bd = 7; for (const p of places) if (p[1] === 'address' && Math.abs(p[4] - x) < 60 && Math.abs(p[5] - z) < 60) { const d = toLine([...s.ring, s.ring[0]].flat(), p[4], p[5]); if (d < bd) { bd = d; name = p[0]; look = p.slice(2, 4); } } }
  if (name && !s.known) s.address = name; s.look = look || places.find(p => s.address && p[0] === s.address)?.slice(2, 4); return s; }
export const plotOf = (s, pieces) => { s.yard = yard(pieces, s, front(s)); return s; };
export const base = (s, pieces) => { s.guess = guess(pieces, s); return { name: title(s), source: 'Open data, positions adjusted by hand', at: s.at, ...(s.also.length ? { also: s.also } : {}), plot: { from: s.yard.from, to: s.yard.to, area: s.yard.area, items: s.guess } }; };
export const content = e => { const { file, ...b } = e; return b; }; // a building file as it is on disk
