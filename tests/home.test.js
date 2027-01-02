/* The home screen: a hidden subject comes back once, hiding takes two taps, and a dated course opens on its day.
   Every card here is made up. Run: node tests/home.test.js (needs the playwright package).
   SHOTS=<folder> also takes pictures. */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;
const ok = (c, label) => { console.log((c ? 'PASS ' : 'FAIL ') + label); if (!c) process.exitCode = 1; };
const num = (p, n, o) => Array.from({ length: n }, (_, i) => Object.assign({ id: p + i, fam: 'Sums', top: 'Sums', q: i + ' + 1', show: '' + (i + 1), a: '' + (i + 1), kind: 'num', ex: '', pre: '', unit: '' }, o));
const files = {
  'maths.json': { cards: num('m', 60), first: Array.from({ length: 30 }, (_, i) => 'm' + i) }, 'eng.json': { cards: num('e', 12) },
  'mus.json': { cards: num('a', 6, { from: '2027-01-04', teach: true }).concat(num('b', 6, { from: '2027-01-11', teach: true })) },
};
files['packs.json'] = { v: 1, unlinked_people_use: 'p', names: {}, people: { p: { name: 'Tester', subjects: { maths: { packs: ['maths.json'], speed: true }, english: { packs: ['eng.json'] }, music: { packs: ['mus.json'] } } } } };
const types = { html: 'text/html', js: 'text/javascript', png: 'image/png', woff2: 'font/woff2', json: 'application/json', webmanifest: 'application/manifest+json' };
/* as left by 1.6.1 after stray taps: maths hidden, music showing early, five maths answers saved */
const t0 = Date.parse('2027-01-01T17:06:00Z'), saved = {}, log = [];
for (let i = 0; i < 5; i++) { saved['m' + i] = { s: 'R', ivl: 10, ease: 2.5, due: '2027-01-11', reps: 1, laps: 0, ms: 4000, t: t0 + i }; log.push([t0 + i, 'm' + i, 1, 4000, 'c']); }
const old = { v: 1, ids: 2, users: [{ id: 'p', name: 'Tester', subjects: ['english', 'music'] }], custom: {}, feedSeen: { p: ['maths', 'english'] },
  settings: { learnSize: 5, reviewCap: 30, checkSize: 20, seenBefore: true, pin: '2468' }, prog: { p: { maths: { cards: saved, log, speed: {}, days: { '2027-01-01': 5 } } } } };
(async () => {
  const server = http.createServer((q, r) => {
    const n = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html';
    const b = files[n] ? JSON.stringify(files[n]) : fs.existsSync(path.join(ROOT, n)) ? fs.readFileSync(path.join(ROOT, n)) : null;
    r.writeHead(b ? 200 : 404, { 'Content-Type': types[n.split('.').pop()] || 'text/plain' }); r.end(b || '');
  }).listen(0);
  const browser = await chromium.launch(), errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, timezoneId: 'Europe/London', serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
  const url = `http://localhost:${server.address().port}/`;
  const open = async day => { await p.clock.setFixedTime(new Date(day + 'T10:50:00Z')); await p.goto(url); p.setDefaultTimeout(6000); await p.waitForFunction(() => window.__study); };
  const text = () => p.evaluate(() => document.getElementById('app').innerText);
  const act = (a, x = '') => p.click(`[data-act="${a}"]${x}`);
  const subjects = () => p.evaluate(() => window.__study.S().users[0].subjects.slice().sort().join());
  const tiles = () => p.$$eval('.tile b', b => b.map(x => x.textContent).join());
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  /* answer the set on screen, getting the first `wrong` cards wrong */
  const set = async (mode, wrong = 0) => { await act('start', `.btn[data-mode="${mode}"]`); let n = 0;
    while (await p.evaluate(() => window.__study.ses().phase === 'intro')) await act('next');
    for (;;) { const a = await p.evaluate(() => { const s = window.__study.ses(); return s.i < s.queue.length ? s.queue[s.i].c.a : ''; }); if (!a) return n;
      for (const ch of n++ < wrong ? '999' : a) await p.click(`[data-key="${ch}"]`); await p.click('[data-key="enter"]'); await act('next'); } };
  await ctx.addInitScript(o => { if (!localStorage.getItem('studyapp.v1')) localStorage.setItem('studyapp.v1', o); }, JSON.stringify(old));

  await open('2027-01-02'); await act('user');
  ok(await tiles() === 'Maths,English vocabulary,Music theory', 'the hidden subject is back, and subjects keep one order');
  ok(await p.evaluate(() => { const m = window.__study.S().prog.p.maths; return Object.keys(m.cards).length === 5 && m.log.length === 5; }), 'its earlier answers are still there');
  ok((await text()).includes('Starts Monday 4 January') && !(await text()).includes('No cards yet'), 'a course that has not begun says when it starts');
  await shot('subjects');

  const people = async () => { if (await p.$('.back')) await act('who'); await act('parent'); await p.fill('#pin2', '2468'); await act('unlock'); await act('ptab', '[data-id="people"]'); };
  await people(); await act('togsub', '[data-id="maths"]');
  ok((await subjects()).includes('maths') && (await text()).includes('Tap again to hide'), 'one tap does not hide a subject');
  await shot('people');
  await act('togsub', '[data-id="english"]'); ok(await subjects() === 'english,maths,music', 'a tap on another subject starts again');
  await act('togsub', '[data-id="english"]'); ok(await subjects() === 'maths,music', 'a second tap hides it');
  await open('2027-01-02'); ok(await subjects() === 'maths,music', 'a subject hidden on purpose stays hidden');
  await people(); await act('togsub', '[data-id="english"]'); ok((await subjects()).includes('english'), 'Show brings it back');

  await open('2027-01-04'); await act('user'); await act('subject', '[data-id="music"]');
  ok(!(await p.$('[data-mode="learn"][disabled]')) && (await text()).includes('of 6 cards'), 'the course opens on its day with the first week only');

  ok((await text()).includes('Learn 5 new'), 'Monday: one set of five to learn'); await shot('music');

  // ---- a day's work, from the plan
  await open('2027-01-05'); await act('user');
  ok(/Start with Maths/.test(await text()) && (await text()).includes('Review 40, then learn the ones you miss') && (await text()).includes('Learn 10 new'), 'home: says where to start and how much');
  ok(await p.$eval('.tile.next b', b => b.textContent) === 'Maths', 'home: the first subject is marked'); await shot('home');
  await act('subject', '[data-id="maths"]'); ok((await text()).includes('Start Review') && !(await text()).includes('Check-in'), 'maths: says what to do, without Check-in'); await shot('maths');
  ok(await set('check', 2) === 20 && (await text()).includes('Next: Review 20 more'), 'maths: a set of 20, then 20 more'); await shot('summary');
  await set('check'); ok((await text()).includes('Next: Learn 2'), 'maths: then the two missed');
  await set('learn'); ok((await text()).includes('Maths is done for today') && (await text()).includes('Next: English'), 'maths: done, and the next subject offered');
  await act('subject', '[data-id="english"]'); ok((await text()).includes('Learn 10 new') && !(await p.$('[data-mode="check"]')), 'English: new words go to Learn');
  await set('learn'); await set('learn');
  await open('2027-01-05'); await act('user'); ok((await text()).includes('Next: Music theory') && (await text()).includes('Done for today'), 'home: what is done stays done after a restart');
  await act('subject', '[data-id="music"]'); await set('learn'); await open('2027-01-05'); ok((await text()).includes('Done for today ✓'), 'the whole day is done'); await act('user'); await shot('done');
  await open('2027-01-06'); await act('user'); await act('subject', '[data-id="english"]'); ok((await text()).includes('Learn 2 new, review 10'), 'next day: learn x new, review y'); await shot('english');
  ok(await p.evaluate(() => Object.keys(window.__study.S().prog.p.maths.cards).length === 45), 'maths progress: 5 from before and 40 more');
  await act('help'); ok((await text()).includes('What the words mean'), 'Help opens from a subject'); await shot('help'); await act('helpback'); ok((await text()).includes('Learn 2 new'), 'and goes back to it');
  await open('2027-01-06'); await act('parent'); await p.fill('#pin2', '2468'); await act('unlock'); await act('ptab', '[data-id="settings"]'); await p.selectOption('[data-daily="p/maths"]', '10'); await shot('settings');
  await open('2027-01-06'); await act('user'); ok(/Review \d+, then/.test(await text()) && (await p.evaluate(() => window.__study.plan('p', 'maths').check)) === 10, 'a parent can change the daily number');

  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  await browser.close(); server.close();
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });
