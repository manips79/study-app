/* Syncing and offline use, end to end in Chromium, against a stand-in for GitHub.
   Every card here is made up. Run: node tests/sync.test.js (needs the playwright package). */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), TYPES = { html: 'text/html', js: 'text/javascript', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const ok = (c, label) => { console.log((c ? 'PASS ' : 'FAIL ') + label); if (!c) process.exitCode = 1; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = t => crypto.createHash('sha1').update(t).digest('hex');
const card = (i, q) => ({ id: 'c' + i, fam: 'Test::Sums', top: 'Test', lvl: 'easy', q: q || `${i} + 1 = ?`, show: String(i + 1), ex: '', kind: 'num', a: String(i + 1), pre: '', unit: '' });
const pack = (n, q) => JSON.stringify({ id: 'demo', cards: Array.from({ length: n }, (_, i) => card(i, q && q + i)) });
const FEED = JSON.stringify({ v: 1, unlinked_people_use: 'learner-1', names: {}, people: { 'learner-1': { name: 'Learner 1', subjects: { maths: { packs: ['demo.json'], speed: true } } } } });

const gh = { files: {}, private: true, perm: 'write', key: 'good-key', puts: [], blobs: 0, beforePut: null };
gh.files['cards/packs.json'] = FEED; gh.files['cards/demo.json'] = pack(30);
async function github(route) {
  const rq = route.request(), u = new URL(rq.url()), p = decodeURIComponent(u.pathname), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': '*' };
  const send = (status, o) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: typeof o === 'string' ? o : JSON.stringify(o || {}) });
  if (rq.method() === 'OPTIONS') return send(204, '');
  if (rq.headers().authorization !== 'Bearer ' + gh.key) return send(401);
  const base = '/repos/someone/study-data';
  if (!p.startsWith(base)) return send(404);
  const rest = p.slice(base.length);
  if (rest === '') return send(200, { private: gh.private, default_branch: 'main' });
  if (rest.startsWith('/git/trees/main')) return send(200, { tree: Object.keys(gh.files).map(k => ({ type: 'blob', path: k, sha: sha(gh.files[k]) })) });
  if (rest.startsWith('/git/blobs/')) { gh.blobs++; const k = Object.keys(gh.files).find(k => sha(gh.files[k]) === rest.slice(11)); return k ? send(200, gh.files[k]) : send(404); }
  if (rest.startsWith('/contents/') && rq.method() === 'PUT') {
    if (gh.perm !== 'write') return send(403);
    const k = rest.slice(10), b = JSON.parse(rq.postData());
    if (gh.beforePut) { const f = gh.beforePut; gh.beforePut = null; await f(k); }
    if (k in gh.files ? b.sha !== sha(gh.files[k]) : b.sha) return send(b.sha ? 409 : 422);
    gh.files[k] = Buffer.from(b.content, 'base64').toString('utf8'); gh.puts.push(k); return send(200, { content: { sha: sha(gh.files[k]) } });
  }
  return send(404);
}
const res = () => JSON.parse(gh.files['results/learner-1.json']).subjects.maths;

(async () => {
  const server = http.createServer((q, r) => {
    const rel = new URL(q.url, 'http://x').pathname.replace(/^\/study-app\//, '') || 'index.html', f = path.join(ROOT, rel);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
  }).listen(0);
  const URL0 = `http://localhost:${server.address().port}/study-app/`;
  const browser = await chromium.launch(), errors = [];
  async function device() {
    const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
    const net = { off: false }; // setOffline alone does not stop requests the test answers itself
    await ctx.route('https://api.github.com/**', r => net.off ? r.abort('internetdisconnected') : github(r));
    const offline = async v => { net.off = v; await ctx.setOffline(v); };
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(URL0); await page.waitForFunction(() => window.__study);
    return { ctx, page, offline };
  }
  const text = p => p.evaluate(() => document.getElementById('app').innerText);
  const has = (p, s) => p.waitForFunction(s => document.getElementById('app').innerText.includes(s), s, { timeout: 8000 }).then(() => true, () => false);
  const act = (p, a, extra = '') => p.click(`[data-act="${a}"]${extra}`);
  async function syncTab(p) { await act(p, 'parent'); await p.fill((await p.$('#pin1')) ? '#pin1' : '#pin2', '2468'); await p.click('[data-act="setpin"],[data-act="unlock"]'); await act(p, 'ptab', '[data-id="sync"]'); }
  async function tryKey(p, k) { await p.fill('#srepo', 'someone/study-data'); await p.fill('#skey', k); await act(p, 'synctest'); }
  async function answer(p, n, wrongFirst) {
    for (let i = 0; i < n; i++) {
      const a = await p.evaluate(() => { const s = window.__study.ses(); return s.queue[s.i].c.a; });
      for (const ch of (wrongFirst && i === 0 ? '999' : a)) await p.click(`[data-key="${ch}"]`);
      await p.click('[data-key="enter"]'); await act(p, 'next');
    }
  }
  const toMaths = async p => { await act(p, 'user', '[data-id="learner-1"]'); await act(p, 'subject', '[data-id="maths"]'); };

  const A = await device(), a = A.page;
  ok((await text(a)).includes('No cards on this device yet'), 'before sync: says there are no cards yet');
  await syncTab(a);
  await tryKey(a, 'bad-key'); ok(await has(a, 'did not accept the key'), 'wrong key: explained');
  gh.perm = 'read'; await tryKey(a, 'good-key'); ok(await has(a, 'needs to be Read and write'), 'read-only key: explained'); gh.perm = 'write';
  gh.private = false; await tryKey(a, 'good-key'); ok(await has(a, 'That store is public') && !gh.puts.length, 'public store: refused, nothing sent'); gh.private = true;
  await tryKey(a, 'good-key');
  ok(await has(a, '✓ All answers synced') && await has(a, '30 cards on this device'), 'good key: cards download');
  ok(!(await a.evaluate(() => localStorage.getItem('studyapp.v1'))).includes('good-key'), 'the key is not in the backup data');
  await a.evaluate(() => navigator.serviceWorker.ready);
  await a.waitForFunction(async () => (await (await caches.open('practice-shell-1')).keys()).length === 9);

  await act(a, 'who'); await toMaths(a); await act(a, 'start', '[data-mode="check"]'); await answer(a, 20, true);
  await has(a, 'Review done'); await a.waitForFunction(() => window.__study.M().pending === 0);
  ok(res().log.length === 20 && Object.keys(res().cards).length === 20, 'results upload after a session');

  // ---- Airplane Mode: open the app, answer five, reconnect
  await A.offline(true); await a.reload(); await a.waitForFunction(() => window.__study);
  ok(!(await text(a)).includes('No cards') && await a.evaluate(() => window.__study.cardsFor('learner-1', 'maths').length === 30), 'offline: app opens with its cards');
  ok(await a.evaluate(async () => { await document.fonts.load('600 20px Fredoka'); return document.fonts.check('600 20px Fredoka'); }), 'offline: fonts are there');
  await toMaths(a); await act(a, 'start', '[data-mode="learn"]'); await act(a, 'next'); await answer(a, 1);
  await act(a, 'subject', ':not(.back)'); await act(a, 'start', '[data-mode="check"]'); await answer(a, 4);
  await a.reload(); await a.waitForFunction(() => window.__study);
  ok(await a.evaluate(() => window.__study.M().pending === 5), 'offline: five answers kept through a restart');
  await syncTab(a); ok(await has(a, '5 answers'), 'offline: Parent page counts five waiting');
  await A.offline(false);
  ok(await has(a, '✓ All answers synced') && res().log.length === 25, 'back online: the five sync by themselves');

  // ---- a second device, both used at once
  const B = await device(), b = B.page; await syncTab(b); await tryKey(b, 'good-key'); await has(b, '✓ All answers synced');
  ok(await b.evaluate(() => window.__study.S().prog['learner-1'].maths.log.length === 25), 'a new device gets the earlier results');
  ok(await b.evaluate(() => { const k = window.__study.S().prog['learner-1']; return Object.keys(k).reduce((n, x) => n + Object.keys(k[x].stk || {}).length, 0); }) > 0, 'and the stickers');
  await act(b, 'who'); await toMaths(b); await act(b, 'start', '[data-mode="check"]'); await answer(b, 2);
  await A.offline(true); await act(a, 'who'); await toMaths(a); await act(a, 'start', '[data-mode="check"]'); await answer(a, 3);
  await act(b, 'quit'); await b.waitForFunction(() => window.__study.M().pending === 0);
  // and a third write lands exactly between reading and saving
  gh.beforePut = k => { const o = JSON.parse(gh.files[k]); o.subjects.maths.log.push([Date.now() + 5, 'c0', 1, 900, 'r']); gh.files[k] = JSON.stringify(o); };
  await act(a, 'quit'); await A.offline(false); await a.waitForFunction(() => window.__study.M().pending === 0);
  ok(res().log.length === 31, 'two devices and a clash: all answers are kept');
  const before = gh.puts.length; await a.evaluate(() => window.__study.syncNow());
  ok(gh.puts.length === before, 'nothing new: nothing is written');

  // ---- cards change; progress stays
  gh.files['cards/demo.json'] = pack(32, 'New wording '); gh.blobs = 0; await a.evaluate(() => window.__study.syncNow());
  ok(await a.evaluate(() => { const c = window.__study.cardsFor('learner-1', 'maths'); return c.length === 32 && c[0].q.startsWith('New wording') && window.__study.S().prog['learner-1'].maths.log.length === 31; }), 'changed cards arrive, progress stays');
  const good = gh.files['cards/demo.json']; gh.files['cards/demo.json'] = '{"cards": [half a fi'; await a.evaluate(() => window.__study.syncNow());
  ok(await a.evaluate(() => window.__study.cardsFor('learner-1', 'maths').length === 32 && !!window.__study.M().err), 'a damaged card file is refused and the old cards stay'); gh.files['cards/demo.json'] = good;

  // ---- a new label for the same person
  await act(a, 'subjects'); await act(a, 'who');
  gh.files['cards/packs.json'] = FEED.replace('"Learner 1"', '"New label"'); await a.evaluate(() => window.__study.syncNow());
  ok(await has(a, 'New label') && await a.evaluate(() => { const S = window.__study.S(); return S.users.length === 1 && S.users[0].id === 'learner-1' && S.prog['learner-1'].maths.log.length === 31; }), 'a changed label shows after a sync, progress stays');

  // ---- merging gives the same answer in either order
  ok(await a.evaluate(() => { const m = window.__study.mergeProg, x = { maths: { cards: { k: { s: 'R', ivl: 3, t: 5 } }, log: [[1, 'k', 1, 9, 'c']], days: { d: 2 }, speed: { s: { best: { score: 9, ms: 50 }, hist: [['d', 9, 50]] } } } }, y = { maths: { cards: { k: { s: 'L', ivl: 0, t: 9 } }, log: [[2, 'k', 0, 9, 'r']], days: { d: 1 }, speed: { s: { best: { score: 9, ms: 40 }, hist: [['d', 9, 40]] } } } };
    const p = m(x, y), q = m(y, x); return JSON.stringify(p.maths.log) === JSON.stringify(q.maths.log) && p.maths.cards.k.s === 'L' && q.maths.cards.k.s === 'L' && p.maths.speed.s.best.ms === 40 && q.maths.speed.s.hist.length === 2 && p.maths.days.d === 2; }), 'merging is the same in either order');

  gh.key = 'replaced'; await a.evaluate(() => window.__study.syncNow()); await syncTab(a);
  ok(await has(a, 'Not synced') && await has(a, 'did not accept the key'), 'expired key: explained on the Parent page');
  await act(a, 'syncoff'); await act(a, 'syncoff');
  ok(await has(a, 'Turn on sync') && await a.evaluate(() => !localStorage.getItem('studyapp.sync').includes('good-key') && window.__study.S().prog['learner-1'].maths.log.length === 31), 'turning sync off removes the key and keeps the results');
  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  if (process.env.SHOT) { await a.screenshot({ path: process.env.SHOT }); }
  await browser.close(); server.close();
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });
