// Zero-dependency server. Serves ./public, and puts the files in public/buildings together as /buildings.json on every request, so a new file shows up on the next page load.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { collect } from './tools/buildings.js';
import { submit } from './tools/submit.js';
import { decode } from './public/transit.js';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
const PUBLIC = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const PORT = Number(process.env.PORT || 8091), HOST = process.env.HOST || '127.0.0.1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.gz': 'application/gzip' };
const cache = new Map(), FEED = 'http://api.nextlift.ca/gtfs-realtime/vehicleupdates.pb'; let fleet = null; // Thunder Bay Transit, asked at most every 10 s and only while somebody is looking
const live = () => { if (!fleet || Date.now() - fleet.t > 1e4) fleet = { t: Date.now(), body: fetch(FEED, { signal: AbortSignal.timeout(8e3) }).then(async r => { if (!r.ok) throw new Error(r.status); return JSON.stringify(decode(new Uint8Array(await r.arrayBuffer()))); }) }; return fleet.body; };
createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
    if (p === '/buses') { const b = await live().catch(() => null); res.writeHead(b ? 200 : 502, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' }); return res.end(b || '{"error":"the bus feed does not answer"}'); }
    if (p === '/send') return await submit(req, res, PUBLIC);
    if (p === '/buildings.json') { const { list, errors } = await collect(join(PUBLIC, 'buildings')), own = await collect(join(PUBLIC, 'local/buildings')).catch(() => null); if (own) { list.push(...own.list.filter(b => !list.some(o => o.file === b.file))); errors.push(...own.errors); }  for (const e of errors) console.error(e); const b = gzipSync(JSON.stringify(list)), tag = `"${createHash('sha1').update(b).digest('hex').slice(0, 16)}"`; if (req.headers['if-none-match'] === tag) { res.writeHead(304, { etag: tag }); return res.end(); } res.writeHead(200, { 'content-type': TYPES['.json'], 'content-encoding': 'gzip', 'cache-control': 'no-cache', etag: tag }); return res.end(b); }
    const f = normalize(join(PUBLIC, p)); if (!f.startsWith(PUBLIC + sep)) throw 0;
    const s = await stat(f); if (!s.isFile()) throw 0;
    const tag = `"${s.mtimeMs.toString(36)}-${s.size.toString(36)}"`;
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, { etag: tag }); return res.end(); }
    const h = { 'content-type': TYPES[extname(f)] || 'text/plain', 'cache-control': 'no-cache', etag: tag }, zip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    let body;
    if (zip && !/\.(jpg|png|gz)$/.test(f)) { let c = cache.get(f); if (!c || c.tag !== tag) { c = { tag, gz: gzipSync(await readFile(f), { level: 6 }) }; cache.set(f, c); } body = c.gz; h['content-encoding'] = 'gzip'; }
    else body = await readFile(f);
    res.writeHead(200, h); res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(PORT, HOST, () => console.log(`Thunder Bay Simulator: http://${HOST}:${PORT}/`));
