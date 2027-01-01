// Puts worker.js and the feed reader together in one file: dist/_worker.js.   node cloudflare/buses/build.js && npx wrangler pages deploy cloudflare/buses/dist --project-name walk-thunder-bay-buses
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const at = f => new URL(f, import.meta.url), feed = readFileSync(at('../../public/feed.js'), 'utf8').replace('export function', 'function'), worker = readFileSync(at('worker.js'), 'utf8').replace(/^import .*\n/m, ''); mkdirSync(at('dist/'), { recursive: true }); writeFileSync(at('dist/_worker.js'), feed + worker);
