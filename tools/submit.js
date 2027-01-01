// The "Send to GitHub" button: checks a model again and opens a pull request with it. Nothing is merged here; a person reviews it on GitHub.
// Needs "repo" in public/project.json and GITHUB_TOKEN in .env: a fine-grained token for that one repository with Contents and Pull requests set to read and write.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { check } from '../public/check.js';
import { fileName } from '../public/filename.js';
import { pretty } from '../public/prompt.js';
import { collect, measure, same } from './buildings.js';
const TOKEN = process.env.GITHUB_TOKEN || '', API = process.env.GITHUB_API || 'https://api.github.com', DIR = 'public/buildings/', LIMIT = 200e3, HOUR = 36e5, sent = [];
class Say extends Error { constructor(code, text) { super(text); this.code = code; } } // a message for the person at the button
const project = async pub => { const p = JSON.parse(await readFile(join(pub, 'project.json'), 'utf8')); return { repo: /^[\w.-]+\/[\w.-]+$/.test(p.repo || '') ? p.repo : '', branch: p.branch || 'main' }; };
const body = async req => { let n = 0; const l = []; for await (const b of req) { if ((n += b.length) > LIMIT) throw new Say(413, 'This model is too large.'); l.push(b); } try { return JSON.parse(Buffer.concat(l).toString('utf8')); } catch { throw new Say(400, 'This is not valid JSON.'); } };
function api(repo) { return async (method, path, data, ok = []) => { const r = await fetch(`${API}/repos/${repo}/${path}`, { method, signal: AbortSignal.timeout(15e3), headers: { authorization: `Bearer ${TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'thunder-bay-walk', 'x-github-api-version': '2022-11-28', ...(data ? { 'content-type': 'application/json' } : {}) }, body: data && JSON.stringify(data) }), v = await r.json().catch(() => null); if (r.ok) return v; if (ok.includes(r.status)) return null; throw new Error(`GitHub ${method} ${path.split('?')[0]}: ${r.status} ${v?.message || ''}`); }; }
async function propose(b, pub) {
  const { repo, branch } = await project(pub); if (!repo || !TOKEN) throw new Say(503, 'GitHub is not connected yet.');
  const { file: _, ...model } = b, bad = check(model); if (bad.length) throw new Say(422, bad[0]);
  const { list } = await collect(join(pub, 'buildings')), old = await same(model, list, pub), file = old?.file || fileName(model.name), wrong = await measure([{ ...model, file }], pub); if (wrong.length) throw new Say(422, wrong[0].replace(file + ': ', ''));
  const text = pretty(model) + '\n', gh = api(repo), head = `building/${file.slice(0, -5)}-${createHash('sha1').update(text).digest('hex').slice(0, 8)}`, owner = repo.split('/')[0], path = `contents/${DIR}${file}`; // the same model always gets the same branch, so pressing twice makes one request
  const now = await gh('GET', `${path}?ref=${encodeURIComponent(branch)}`, null, [404]); if (now && Buffer.from(now.content || '', 'base64').toString('utf8') === text) throw new Say(409, 'The project already has exactly this model.'); if (now && !old) throw new Say(409, 'The project already has another building with this name. Change "name" in the JSON.');
  const base = await gh('GET', `git/ref/heads/${branch}`); await gh('POST', 'git/refs', { ref: 'refs/heads/' + head, sha: base.object.sha }, [422]);
  const [made] = await gh('GET', `pulls?state=all&head=${encodeURIComponent(owner + ':' + head)}`); if (made) return { url: made.html_url, again: true };
  const there = await gh('GET', `${path}?ref=${encodeURIComponent(head)}`, null, [404]), name = model.name.replace(/[`@<>[\]\r\n]/g, '').slice(0, 80); if (!there || Buffer.from(there.content || '', 'base64').toString('utf8') !== text) await gh('PUT', path, { message: `${old ? 'Update' : 'Add'} ${name}`, content: Buffer.from(text).toString('base64'), branch: head, ...(there ? { sha: there.sha } : {}) });
  const pull = await gh('POST', 'pulls', { title: `${old ? 'Update' : 'Add'} ${name}`, head, base: branch, body: `Sent from the studio.\n\n- File: \`${DIR}${file}\`\n- Position: \`${model.at.join(', ')}\`\n- It passed the format and size checks.\n\nTo look at it, open this house in the studio and paste the file.` }); return { url: pull.html_url };
}
export async function submit(req, res, pub) {
  const say = (code, v) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(v)); };
  try {
    if (req.method === 'GET') return say(200, { ready: !!(TOKEN && (await project(pub)).repo) }); if (req.method !== 'POST') throw new Say(405, 'Use POST.');
    let from = ''; try { from = new URL(req.headers.origin).host; } catch {} if (from !== req.headers.host || !/^application\/json/.test(req.headers['content-type'] || '')) throw new Say(403, 'Send it from the studio page.');
    const t = Date.now(), who = req.socket.remoteAddress; while (sent.length && sent[0].t < t - HOUR) sent.shift(); if (sent.length >= 60 || sent.filter(s => s.who === who).length >= 10) throw new Say(429, 'That is a lot of models in one hour. Try again later.');
    const b = await body(req); sent.push({ t, who }); say(200, await propose(b, pub));
  } catch (e) { if (e instanceof Say) return say(e.code, { error: e.message }); console.error('send:', e.message); say(502, { error: 'GitHub did not accept it. Nothing is lost, try again in a minute.' }); }
}
