// Reads and checks the building files.   node tools/buildings.js          check every file, also against the measured buildings
//                                        node tools/buildings.js --pack   also write public/buildings.json, for hosts that only serve files
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { check, fit } from '../public/check.js';
export async function collect(dir) { // a broken file is left out and reported; the others still load
  const list = [], errors = []; for (const f of (await readdir(dir)).filter(f => f.endsWith('.json')).sort()) { try { const b = JSON.parse(await readFile(join(dir, f), 'utf8')), e = check(b); if (!/^[a-z0-9-]+\.json$/.test(f)) e.push('the file name may only have small letters, digits and dashes'); if (e.length) errors.push(...e.map(t => `${f}: ${t}`)); else list.push({ ...b, file: f }); } catch (e) { errors.push(`${f}: ${e.message}`); } } return { list, errors };
}
const piece = async (b, pub) => { const { cell, parse } = await import('../public/chunk.js'), r = gunzipSync(await readFile(join(pub, 'data/c', cell(...b.at).join('_') + '.bin.gz'))); return parse(r.buffer.slice(r.byteOffset, r.byteOffset + r.length), ...cell(...b.at)); };
export async function same(b, list, pub) { // the file that already models this building
  const { footAt } = await import('../public/chunk.js'), c = await piece(b, pub).catch(() => null), on = e => [e.at, ...(e.also || [])].map(q => footAt(c, ...q)).filter(i => i >= 0), ids = c ? on(b) : []; return list.find(e => c && on(e).some(i => ids.includes(i))); }
export async function measure(list, pub) { // right place, right size, and only one file per building
  const { cell, describe, footAt } = await import('../public/chunk.js'), pieces = new Map(), seen = new Map(), out = [];
  for (const b of list) { const k = cell(...b.at).join('_'); if (!pieces.has(k)) pieces.set(k, await piece(b, pub).catch(() => null)); const c = pieces.get(k); if (!c) { out.push(`${b.file}: ${b.at} is outside the map`); continue; } const id = footAt(c, ...b.at); if (id < 0) { if (!b.footprint) out.push(`${b.file}: there is no building at ${b.at}`); continue; } const ids = [id, ...(b.also || []).map(q => footAt(c, ...q)).filter(i => i >= 0 && i !== id)]; for (const i of ids) { const key = k + ':' + i; if (seen.has(key)) out.push(`${b.file}: this building is already in ${seen.get(key)}; change that file instead`); seen.set(key, b.file); } out.push(...fit(b, describe(c, ids)).map(t => `${b.file}: ${t}`)); }
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const pub = fileURLToPath(new URL('../public/', import.meta.url)), { list, errors } = await collect(join(pub, 'buildings')); errors.push(...await measure(list, pub)); for (const e of errors) console.error(e); console.log(`${list.length} building file(s) read, ${errors.length} problem(s)`); if (process.argv.includes('--pack') && !errors.length) await writeFile(join(pub, 'buildings.json'), JSON.stringify(list)); process.exit(errors.length ? 1 : 0); }
