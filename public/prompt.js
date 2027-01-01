// The text a contributor gives to their own AI together with a photo. It holds everything the AI needs: the measured walls, the format and the rules.
import { TEX } from './check.js';
const wall = (e, i) => `${i + 1}. from ${JSON.stringify(e.from)} to ${JSON.stringify(e.to)}, ${e.length} m long, faces ${e.faces}${e.top ? `, wall top ${e.top[0] === e.top[1] ? e.top[0] : e.top.join(' to ')} m` : ''}${e.street ? `, towards ${e.street}` : ''}`;
export const pretty = b => JSON.stringify(b, null, 1).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (m, a) => '[' + a.replace(/\s*\n\s*/g, ' ') + ']').replace(/\{\s+([^{}]*?)\s+\}/g, (m, a) => '{ ' + a.replace(/\s*\n\s*/g, ' ') + ' }');
export const title = s => s.known || s.address || 'House near ' + (s.edges.filter(e => e.street).sort((a, b) => a.gap - b.gap)[0]?.street || 'Thunder Bay');
export function front(s) { // the side with the front door: towards the street of the address, small jogs included
  const E = s.edges, n = E.length, big = E.filter(e => e.length > 2.5), best = (big.length ? big : E).slice().sort((a, b) => score(a) - score(b))[0]; function score(e) { if (!s.look) return e.gap - e.length * .6; const x = s.look[0] - s.at[0], z = s.look[1] - s.at[1]; return -(e.n[0] * x + e.n[1] * z) / Math.hypot(x, z) * 20 - e.length * .1; }
  const same = e => e.n[0] * best.n[0] + e.n[1] * best.n[1] > .9, k = E.indexOf(best), grow = d => { let end = k; for (let g = 1; g < n - 1; g++) { const e = E[(k + d * g + n * 2) % n]; if (same(e)) end = k + d * g; else if (e.length > 1.3) break; } return E[(end + n * 2) % n]; }, a = grow(-1).from, b = grow(1).to; return { from: a, to: b, n: best.n, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }
export function starter(s) { const f = front(s), y = s.yard; return { name: title(s), source: `Contributor photo, ${new Date().toLocaleString('en', { month: 'long', year: 'numeric' })}`, at: s.at, ...(s.also.length ? { also: s.also } : {}), walls: { color: '#8a4a3a', tex: 'brick', foot: { h: .4, color: '#9a978f', tex: 'concrete' } }, roof: { color: '#4d5054', tex: 'shingle' }, faces: { front: { from: f.from, to: f.to, items: [{ k: 'door', s: [1, 2], y: [.3, 2.4], color: '#2f6b46', frame: '#ffffff' }, { k: 'window', s: [2.6, 4.2], y: [1, 2.3], panes: 2, frame: '#ffffff' }] } }, ...(y ? { plot: { from: y.from, to: y.to, area: y.area, items: [...(s.guess || []), { k: 'fence', p: [[y.lo, -6], [y.area[0], -6], [y.area[0], y.area[2]]], h: 1.8, style: 'boards' }] } } : {}) }; }
export const makePrompt = (s, now) => `I am attaching a photo of a real building in Thunder Bay, Ontario. Turn it into a small JSON model for an open source 3D map of the city. Answer with one JSON object in a code block and nothing else. If I attached no photo, ask me for it.

THE BUILDING${s.address || s.known ? ': ' + (s.known || s.address) : ''}${s.also.length ? '\nThis is one house with two attached homes. Model both halves.' : ''}
Measured from the air, in metres. Highest point ${s.peak} m above the lowest ground beside it. World position is [x, z], x to the east, z to the south.
Walls, each from its LEFT end to its RIGHT end as seen from outside. Going on to the right, wall 1 is followed by wall 2 and so on, and the last one by wall 1:
${s.edges.map(wall).join('\n')}
${s.yard ? `
THE PLOT
Positions on the plot are [right, out] in metres, for somebody in the street looking at the front: "right" from the front-left corner of the house, "out" from the front wall towards the street. Left of the house "right" is negative; behind the front wall "out" is negative.
${s.yard.text.join('\n')}
The city already draws streets, curbs, sidewalks and lawn.
` : ''}
START FROM THIS (keep "name", "source"${s.also.length ? ', "at" and "also"' : ' and "at"'} exactly; ${s.yard ? 'also "from", "to" and "area" of the plot; ' : ''}everything else is only an example)
${pretty(starter(s))}
${now ? `\nTHE MODEL SO FAR (improve this one)\n${JSON.stringify(now)}\n` : ''}
FORMAT
- "walls": main "color" as it looks in daylight and "tex". "foot" is a different material along the bottom up to height "h"; leave it out if there is none.
- "roof": "color" and "tex" only. That keeps the measured roof, which is nearly always right. Only if it is clearly wrong add "shape" (gable, hip, shed, flat), "eave" and "rise" in metres, "over" (overhang) and "trim" (eave colour).
- "faces": one entry for every side the photo shows. Copy "from" and "to" from the walls above. To treat walls next to each other as one facade, take "from" of the left one and "to" of the right one.
- "items" on a face: "k" is the kind, "s" is [left, right] in metres from the left end of the face, "y" is [bottom, top] in metres above the ground. "s" must stay between 0 and the length of the face. "out" is how far it stands off the wall. "repeat": {"n": 4, "step": 2.5} makes a row.
  window: "panes" side by side, "frame"; "color" only for blinds or frosted glass
  door: "color", "frame"; also garage doors
  sign: "text", "sub" (smaller second line), "bg", "fg"
  gable: a roofed front or porch. Top of "y" is its eave, "rise" the height of its roof, "out" its depth, "back" how far its roof runs into the main roof, "over" front overhang, "roof" and "trim" colours
  chimney: "out" and "back" are its depth before and behind the wall; its top may be above the roof
  panel (a different material on part of a wall), mansard (sloped, with "outTop"), canopy, pier, lamp: blocks with "color" and "tex"
${s.yard ? `- "plot" "items": everything on the plot that the photo shows. Your list replaces all trees, driveways, hydrants and poles the city has here. The list above is the city's best guess from open data: hydrants and poles are surveyed, so keep them unless the photo shows them somewhere else; correct the driveways and trees to the photo; the fence is only an example. "p" is a list of [right, out] points.
  driveway, path, patio, garden, lawn: areas, "p" is their outline, with "color". Run a driveway or path all the way to the curb; the sidewalk is drawn over it. garden gets small plants; "flowers" is their colour
  deck: like patio, raised "h" above the ground
  fence: "p" is a line, "h", "color", "style": boards, picket, rail or chainlink. Stop the line at a gate or opening
  hedge: "p" is a line, "h", width "w"
  tree: "at", "h" total height, "r" radius of the crown, "type": leafy, conifer, birch or purple
  bush: "at", "h", "r", "color"
  hydrant: "at". pole: "at", "type": wood or light, "turn"
` : ''}- "tex" is one of: ${TEX.join(', ')}. Colours are like "#8b8987".

HOW TO WORK
- Trust the measured lengths and heights, not the photo. Use the photo for what is on the walls and where along the wall it sits. Allow for perspective: the near end of a wall looks longer.
- First work out which walls the photo shows, from the building's shape and the street.
- Later items are drawn like earlier ones, so give things that sit on a panel or gable a larger "out" than that panel or gable.
- Model only what you can see. Other sides simply get the wall colour.
- Do not invent lettering: leave out a sign you cannot read. Leave out people, cars and number plates.${s.yard ? ' Place things on the plot by comparing them with the house: its front is measured. A car is about 4.5 m long and 1.8 m wide, a sidewalk 1.6 m, a board fence 1.8 m high. Leave the back yard out if you cannot see it.' : ''}
- Aim for the right look with few items, usually 5 to 30.
`;
export function read(t) { // JSON out of whatever the AI answered
  const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) return { error: 'There is no JSON in this text. Copy the whole answer, from the first { to the last }.' }; const s = t.slice(a, b + 1);
  for (const v of [s, s.replace(/[“”]/g, '"').replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1')]) try { return { value: JSON.parse(v) }; } catch {} return { error: 'This JSON is not complete or has a typing error. Copy the whole answer again, from the first { to the last }.' }; }
