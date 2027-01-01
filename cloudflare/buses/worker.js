// Passes Thunder Bay Transit's live bus positions on to the public site, which may not read the feed itself (http only, no CORS).
// It answers one question, takes no input, holds no secrets, and asks the City's feed at most about every 10 seconds per Cloudflare location.
import { decode } from '../../public/feed.js';
const FEED = 'http://api.nextlift.ca/gtfs-realtime/vehicleupdates.pb', FRESH = 10, HEAD = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
const say = (body, status, age) => new Response(body, { status, headers: { ...HEAD, 'cache-control': age ? 'public, max-age=' + age : 'no-store' } });
export default {
  async fetch(req, env, ctx) {
    if (req.method !== 'GET') return say('{"error":"only GET"}', 405);
    const url = new URL(req.url); if (url.pathname !== '/') return say('{"error":"not found"}', 404);
    const key = new Request(url.origin + '/'), had = await caches.default.match(key); if (had) return had;
    try { const r = await fetch(FEED, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(r.status); const out = say(JSON.stringify(decode(new Uint8Array(await r.arrayBuffer()))), 200, FRESH); ctx.waitUntil(caches.default.put(key, out.clone())); return out; }
    catch (e) { console.error('feed', e.message); return say('{"error":"the bus feed does not answer"}', 502); }
  } };
