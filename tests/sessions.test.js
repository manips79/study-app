/* Sessions: questions, typed answers, page photos, sending, marking, retakes and the violin list, against a stand-in
   for GitHub. Everything is made up for the test. Run: node tests/sessions.test.js
   SHOTS=<folder> also takes pictures. */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS, TYPES = { html: 'text/html', js: 'text/javascript', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const ok = (c, label) => { console.log((c ? 'PASS ' : 'FAIL ') + label); if (!c) process.exitCode = 1; };
const sha = b => crypto.createHash('sha1').update(b).digest('hex');
const gh = { files: {}, puts: [], messages: [], reject: null };
const set = (k, o) => { gh.files[k] = Buffer.from(JSON.stringify(o)); }, get = k => JSON.parse(gh.files[k]);
set('cards/packs.json', { v: 1, unlinked_people_use: 'p1', names: {}, people: { p1: { name: 'Tester', subjects: { maths: { packs: ['m.json'] } } }, p2: { name: 'Other', subjects: { maths: { packs: ['m.json'] } } } } });
set('cards/m.json', { title: 'M', subject: 'maths', cards: [1, 2, 3].map(i => ({ id: 'c' + i, kind: 'num', q: i + ' + 1', a: String(i + 1), show: String(i + 1) })) });
const D = 'sessions/p1/m9/', svg = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120"><path d="M20 100H180L60 20Z" fill="none" stroke="#000" stroke-width="2"/></svg>').toString('base64');
const M9 = { v: 1, id: 'm9', kind: 'maths', code: 'M9', title: 'Made-up mixture', made: new Date().toLocaleDateString('sv'), minutes: 20, sheet: { pages: [{ n: 1, q: ['1', '2a', '2b'] }, { n: 2, q: ['3', '4'] }] }, media: { t: svg },
  questions: [{ n: '1', q: 'Work out 12 × 5.', marks: 1, parts: [{ id: '1', top: 'Area', accept: ['60'], show: '60', how: '12 × 5 = 60', post: 'cm²' }] },
    { n: '2', q: 'A triangle.', img: 't', alt: 'A triangle', parts: [{ id: '2a', top: 'Fractions', q: 'Give it as a fraction.', accept: ['3/4'], show: '3/4', how: 'Simplify.' }, { id: '2b', top: 'Area', q: 'Explain.', mark: false, show: 'Because.', how: 'Say why.' }] },
    { n: '3', q: 'Choose one.', parts: [{ id: '3', choose: 'ABCDE', accept: ['B'], show: 'B', how: 'It is B.' }] },
    { n: '4', q: 'What kind is it?', parts: [{ id: '4', words: true, accept: ['isosceles'], show: 'Isosceles', how: 'Two equal sides.' }] }] };
async function github(route) {
  const rq = route.request(), p = decodeURIComponent(new URL(rq.url()).pathname), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': '*' };
  const send = (status, o) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: Buffer.isBuffer(o) ? o : JSON.stringify(o || {}) });
  if (rq.method() === 'OPTIONS') return send(204, '');
  const rest = p.replace('/repos/someone/study-data', '');
  if (rest === '') return send(200, { private: true, default_branch: 'main' });
  if (rest.startsWith('/git/trees/')) return send(200, { tree: Object.keys(gh.files).map(k => ({ type: 'blob', path: k, sha: sha(gh.files[k]) })) });
  if (rest.startsWith('/git/blobs/')) { const k = Object.keys(gh.files).find(k => sha(gh.files[k]) === rest.slice(11)); return k ? send(200, gh.files[k]) : send(404); }
  const k = rest.slice(10), b = JSON.parse(rq.postData());
  if (gh.reject && gh.reject.test(k)) { gh.reject = null; return send(500); }
  if (k in gh.files ? b.sha !== sha(gh.files[k]) : b.sha) return send(b.sha ? 409 : 422);
  gh.files[k] = Buffer.from(b.content, 'base64'); gh.puts.push(k); gh.messages.push(b.message); return send(200, { content: { sha: sha(gh.files[k]) } });
}
(async () => {
  const server = http.createServer((q, r) => { const f = path.join(ROOT, new URL(q.url, 'http://x').pathname.replace(/^\/a\//, '') || 'index.html'); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0);
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }), errors = [], ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1, permissions: ['microphone'] }), net = { off: false };
  await ctx.route('https://api.github.com/**', r => net.off ? r.abort('internetdisconnected') : github(r));
  await ctx.addInitScript(() => { const now = Date.now.bind(Date); Date.now = () => now() + (+localStorage.skew || 0); });
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await p.goto(`http://localhost:${server.address().port}/a/`); await p.waitForFunction(() => window.__study);
  const act = (a, x = '') => p.click(`[data-act="${a}"]${x}`), text = () => p.evaluate(() => document.getElementById('app').innerText), has = s => p.waitForFunction(s => document.getElementById('app').innerText.includes(s), s, { timeout: 8000 }).then(() => true, () => false);
  const shot = n => SHOTS && p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }), sync = () => p.evaluate(() => window.__study.syncNow()), kept = () => p.evaluate(async () => (await (await caches.open('practice-cards')).keys()).filter(k => /shot-/.test(k.url)).length);
  const home = async () => { await p.reload(); await p.waitForFunction(() => window.__study); await act('user', '[data-id="p1"]'); };
  await act('parent'); await p.fill('#pin1', '2468'); await act('setpin'); await act('ptab', '[data-id="sync"]'); await p.fill('#srepo', 'someone/study-data'); await p.fill('#skey', 'k'); await act('synctest'); await has('✓ All answers synced');
  await act('who'); await act('user', '[data-id="p1"]'); ok(!/session/i.test((await text()).replace(/first session|a session/g, '')), 'no sessions: nothing extra on the home screen');
  set(D + 'session.json', M9); gh.files[D + 'sheet.pdf'] = Buffer.from('%PDF-1.4 made up \xff', 'latin1'); set('sessions/p1/m8/session.json', { v: 1, id: 'm8' }); await sync(); ok(await has('maths session: Made-up mixture'), 'a new session appears, and a faulty one is left out'); await shot('1-home');

  net.off = true; await ctx.setOffline(true); await home(); ok(await has('maths session'), 'still there with no internet');
  await act('sessopen'); ok(await has('Answer sheet M9 (2 pages)') && await has('Print answer sheet'), 'it says what is needed');
  await p.evaluate(() => { navigator.canShare = () => true; navigator.share = async o => { window.shared = [o.files[0].name, o.files[0].type, o.files[0].size]; }; }); await act('sessprint'); ok((await p.evaluate(() => window.shared.join())) === 'Answer sheet M9.pdf,application/pdf,18', 'Print hands the whole sheet to the iPad, with no internet'); await shot('2-start'); await act('sessgo');
  ok(await has('page 1, space 1'), 'each question names its page and space'); await p.type('#s-1', '60 cm2'); await shot('3-question');
  await act('sessnext'); await p.type('#s-2a', '6'); await p.click('[data-sym="/"]'); await p.keyboard.type('8'); ok(await p.inputValue('#s-2a') === '6/8' && !(await p.$('#s-2b')) && !!(await p.$('img.fig')), 'symbols, a diagram, and no box for an explanation'); await shot('4-diagram');
  await act('sessnext'); await act('sesspick', '[data-n="C"]'); await act('sesspick', '[data-n="B"]'); await shot('5-choice');
  await home(); ok(await has('Started. Tap to carry on or end it'), 'a half-done session is kept'); await act('sessopen'); await act('sessgo'); ok(await p.$('[data-n="B"][aria-pressed="true"]') !== null, 'and opens where it was left');
  await act('sessnext'); await act('sessnext'); ok(await has('No answer typed for 4') && await p.$eval('[data-act="sesssend"]', b => b.disabled), 'a gap is pointed out, and photos are needed to send');
  const page = (blur, dark, label = 'M9 · page 1') => p.evaluate(([blur, dark, label]) => { const c = document.createElement('canvas'); c.width = 3000; c.height = 4000; const x = c.getContext('2d'); x.filter = blur ? `blur(${blur}px)` : 'none'; x.fillStyle = '#f4f2ec'; x.fillRect(0, 0, 3000, 4000); x.strokeStyle = '#cfd8e2'; x.lineWidth = 3; for (let i = 200; i < 3900; i += 100) { x.beginPath(); x.moveTo(200, i); x.lineTo(2800, i); x.stroke(); } x.fillStyle = '#111'; x.font = '90px Arial'; x.fillText(label, 1900, 150); x.fillStyle = '#666'; x.font = '110px Georgia'; for (let i = 0; i < 9; i++) x.fillText('12 × 5 = 60 so', 300, 500 + i * 330); if (dark) { x.filter = 'none'; x.fillStyle = 'rgba(0,0,0,.78)'; x.fillRect(0, 0, 3000, 4000); } return c.toDataURL('image/jpeg', .9); }, [blur, dark, label]).then(u => ({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(u.split(',')[1], 'base64') }));
  const take = async (n, f) => { await p.setInputFiles(`[data-photo="${n}"]`, f); await p.waitForSelector('img.shot'); return p.evaluate(() => window.__study.shot()).then(s => s.warn + ' ' + s.score); };
  await shot('6-photos'); const good = await page(0, 0), w1 = await take(1, await page(14, 0)); ok(/blurry/.test(w1), 'a blurred page is pointed out ' + w1); await shot('7-blurry');
  const w2 = await take(1, await page(0, 1)); ok(/dark/.test(w2), 'a dark one too ' + w2); const w3 = await take(1, good); ok(/^ /.test(w3), 'a clear one is not' + w3); await shot('8-clear'); await act('sesskeep'); await has('Photo taken');
  await act('sessskip', '[data-id="2"]'); ok(!(await p.$eval('[data-act="sesssend"]', b => b.disabled)) && await kept() === 1, 'an unused page can be skipped');
  await act('sesssend'); ok(await has('sends by itself') && await has('2 / 4') || /2\s*\/\s*4/.test(await text()), 'marked at once, with no internet'); ok(await has('right value') && await has('Written on your sheet') && !(await p.$('details[open]')) && await has('New sticker'), 'the wrong form, the explanation and the sticker are shown'); await shot('9-done');
  await home(); ok(await kept() === 1 && Object.keys(gh.files).filter(k => /\.jpg|answers/.test(k)).length === 0, 'the photo survives a restart, and nothing has been sent');

  gh.reject = /\.jpg/; net.off = false; await ctx.setOffline(false); while (gh.reject) await sync(); ok(!(D + 'answers.json' in gh.files), 'the answers never go before the photos'); await sync();
  let a = get(D + 'answers.json'); const f1 = a.pages[1].f, img = gh.files[D + f1];
  ok(img && img[0] === 0xff && img.indexOf('Exif') < 0 && img.length < 1e6 && !a.pages[1].w && a.pages[2].skip && await kept() === 0, `back online: the photo and answers arrive (${Math.round(img.length / 1024)} KB)`);
  ok(a.typed[1].r === 'right' && a.typed['2a'].r === 'form' && a.typed[3].r === 'right' && a.typed[4].r === 'blank' && a.secs >= 0, 'with each answer marked'); ok(!gh.messages.some(m => /Tester|mixture/.test(m)), 'save messages hold no names or titles');
  let n = gh.puts.length; await sync(); ok(gh.puts.length === n, 'nothing new: nothing is written');

  set(D + 'marks.json', { v: 1, t: 5, status: 'retake', retake: { 1: { f: f1, why: 'The left side is in shadow.' } }, items: {} }); await sync(); ok(await has('Page 1 needs another photo'), 'Claude can ask for a page again');
  await act('sessopen'); ok(await has('in shadow'), 'and says why'); await shot('10-retake'); await take(1, good); await act('sesskeep'); await p.waitForFunction(() => !/needs another/.test(document.getElementById('app').innerText)); await sync(); await sync();
  a = get(D + 'answers.json'); ok(a.pages[1].f !== f1 && (D + a.pages[1].f) in gh.files, 'the new photo arrives under a new name');
  await p.evaluate(() => { const S = window.__study.S(); S.prog.p1.maths.cards.c1 = { s: 'R', ivl: 30, ease: 2.5, due: '2099-01-01', reps: 2, laps: 0, t: 1 }; });
  await act('subjects', '.btn');
  set(D + 'marks.json', { v: 1, t: 9, status: 'marked', say: 'Skipped a step.', items: { 1: { ans: 'wrong', note: 'Skipped a step.' } }, retake: {}, cards: ['c1', 'zz'] }); await sync();
  ok(await p.evaluate(() => window.__study.S().prog.p1.maths.cards.c1.due < '2098'), 'a card behind a mistake comes back'); await act('sesslist'); await act('sessopen'); await has('Your answers'); ok(/2\s*\/\s*4/.test(await text()) && !/Skipped/.test(await text()), 'the marking of written work is never shown here'); await shot('11-after');
  await act('subjects', '.btn'); ok(await has('My sessions'), 'it stays in My sessions');

  // the violin list
  set('sessions/p1/v9/session.json', { v: 1, id: 'v9', kind: 'violin', title: 'Made-up practice', made: '2027-01-03', minutes: 15, items: [{ id: '1', what: 'A scale', area: 'Scales', how: 'Slow bows', minutes: 5, speed: { note: '♩', from: 60, to: 72, step: 4 } }, { id: '2', what: 'A piece', bars: [1, 32], ask: [{ id: '2a', q: 'Which part?', choose: ['First', 'Last'] }], record: { what: 'All of it', max: 2 } }], ask: [{ id: 'e1', q: 'What next?' }] });
  await sync(); await act('sessopen', '[data-id="v9"]'); await act('sessgo'); await act('viodid', '[data-id="1"]'); await act('viospeed', '[data-n="68"]'); await act('viodid', '[data-id="2"]'); await p.type('#b-2', '17'); await act('vioask', '[data-n="Last"]'); await p.type('#q-e1', 'Slower');
  await act('viorec'); await p.waitForSelector('[data-act="viostop"]'); await p.waitForTimeout(1600); await shot('12-violin'); await act('viostop'); await p.waitForSelector('audio'); ok(await p.$eval('audio', a => new Promise(r => { a.onloadedmetadata = () => r(true); a.onerror = () => r(false); if (a.readyState) r(true); })), 'a recording can be played back'); await act('sessend'); ok(await has('Keep this recording first'), 'a recording is never dropped by ending'); await act('viokeep'); ok(await has('Recorded ✓') && await p.inputValue('#b-2') === '17', 'and kept'); await shot('13-recorded'); await act('sessend'); ok(await has('You ticked 2 of 2') && await has('Session ended'), 'End session for violin'); await shot('14-violin-end');
  await act('sesssend'); await sync(); await sync();
  a = get('sessions/p1/v9/answers.json'); ok(a.did[1].s === 68 && a.did[2].b === '17' && a.ask['2a'].a === 'Last' && a.ask.e1.a === 'Slower' && a.sent && gh.files['sessions/p1/v9/' + a.recs[2].f].length > 2000 && await kept() === 0, 'the violin list sends what was done, the speed, the answers and the recording');
  await act('subjects', '.btn'); await act('who'); await act('parent'); await p.fill('#pin2', '2468'); await act('unlock'); await act('ptab', '[data-id="progress"]'); ok(await has('2 of 4'), 'Parent shows the result');

  // a parent replaces a session: work already sent from it still arrives, then it goes
  const B = 'sessions/p1/m20270102b/', stored = id => p.evaluate(async id => (await (await caches.open('practice-cards')).keys()).filter(k => decodeURIComponent(k.url).includes('p1~' + id)).length, id), listed = () => p.evaluate(() => Object.keys(window.__study.SIDX().p1).sort().join());
  set('sessions/p1/m7/session.json', { ...M9, id: 'm7', title: 'Old one' }); gh.files['sessions/p1/m7/sheet.pdf'] = Buffer.from('%PDF'); await sync(); await home(); await act('sessopen', '[data-id="m7"]'); await act('sessgo'); await p.type('#s-1', '60'); await act('sessend'); await act('sessskip', '[data-id="2"]'); await act('sessskip', '[data-id="1"]');
  net.off = true; await act('sesssend'); await has('sends by itself'); await act('subjects', '.btn'); delete gh.files['sessions/p1/m7/session.json']; delete gh.files['sessions/p1/m7/sheet.pdf']; set(B + 'session.json', { ...M9, id: 'm20270102b', title: 'New one' });
  net.off = false; await sync(); await sync(); ok(get('sessions/p1/m7/answers.json').typed[1].r === 'right', 'a session taken away still sends the work done in it'); await sync(); ok(await listed() === 'm20270102b,m9,v9' && await stored('m7') === 0 && await has('New one') && !(await p.evaluate(() => Object.keys(window.__study.M().sess).length)), 'then it goes, and the new one, with a letter in its id, is there');

  // Start session and End session: the time is right after a restart in the middle, and after a break nobody ended
  const later = s => p.evaluate(s => { localStorage.skew = (+localStorage.skew || 0) + s * 1000; }, s), secs = () => p.evaluate(() => Math.round(window.__study.S().sess.p1.m20270102b.secs)), open = () => act('sessopen', '[data-id="m20270102b"]');
  await home(); await open(); ok(await has('Start session') && !(await p.$('[data-act="sessend"]')), 'it begins with Start session'); await shot('15-start'); await act('sessgo'); await later(480); await p.fill('#s-1', '60'); await act('sessnext'); await later(300); await home();
  await open(); await has('8 minutes so far'); await shot('16-carry-on'); await act('sessgo'); ok(Math.abs(await secs() - 780) < 9, 'closing the app in the middle keeps the time on paper ' + await secs()); await act('sessprev'); ok(await p.inputValue('#s-1') === '60', 'and the answers');
  await later(3 * 3600); await act('sessnext'); ok(Math.abs(await secs() - 780) < 9, 'a session left open for hours adds nothing'); await act('sessstop'); await later(400); await open(); await act('sessgo'); ok(Math.abs(await secs() - 780) < 9, 'nor does a break');
  await shot('17-question'); await act('sessend'); ok(await has('You worked for 13 minutes'), 'End session says how long'); await shot('18-ended'); await later(900); await home(); ok(await has('Ended, but not sent yet'), 'one that was ended but not sent asks to be finished'); await open(); await has('Session ended');
  await act('sessgo'); await later(120); await act('sessend'); await act('sessskip', '[data-id="1"]'); await act('sessskip', '[data-id="2"]'); await act('sesssend'); ok(await has('What you covered') && await has('You worked for 15 minutes'), 'then Carry on adds to it'); await shot('19-covered'); await sync(); await sync();
  const e = get(B + 'answers.json'); ok(Math.abs(e.secs - 900) < 9 && e.t0 < e.end && e.end <= e.sent && e.areas.length === 3 && e.areas[0].a === 'Area' && e.areas[0].right === 1 && e.areas[0].of === 2 && !('last' in e), 'time, areas and results are recorded ' + JSON.stringify(e.areas));

  const C = (o, g) => p.evaluate(([o, g]) => window.__study.checkPart(o, g), [o, g]), T = async (o, good, bad) => { const r = []; for (const g of good) if (await C(o, g) !== 'right') r.push(g); for (const g of bad) if (await C(o, g) === 'right') r.push('!' + g); ok(!r.length, 'marking ' + o.accept[0] + (r.length ? ': ' + r : '')); };
  await T({ accept: ['6000'], post: 'cm²' }, ['6000', '6,000', '6 000', '6000.0', '6000cm²', '6000 cm^2', '6000cm2'], ['600', '60000', '60002']); await T({ accept: ['2 1/2'] }, ['2 1/2', '2  1 / 2'], ['21/2', '2.5', '1/2']); await T({ accept: ['3/4', '0.75'] }, ['3/4', '.75', '0.750'], ['6/8', '4/3']);
  await T({ accept: ['2, 5, 9'], any: true }, ['9,5,2', '2, 5 and 9'], ['2,5', '2,5,5,9']); await T({ accept: ['-3'], pre: 'x =' }, ['−3', '-3', 'x = -3'], ['3']); await T({ accept: ['1.60'], pre: '£' }, ['£1.60', '1.6'], ['160']); await T({ accept: ['3:4'] }, ['3 : 4'], ['4:3', '34']);
  ok(await p.evaluate(() => { const m = window.__study.mergeSess, a = { typed: { 1: { a: 'x', t: 1 } }, t0: 5, secs: 3 }, b = { typed: { 1: { a: 'y', t: 2 } }, sent: 9, t0: 4, secs: 8 }; return JSON.stringify(m(a, b)) === JSON.stringify(m(b, a)) && m(a, b).typed[1].a === 'y' && m(a, b).t0 === 4; }), 'merging is the same in either order');
  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  await browser.close(); server.close();
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });
