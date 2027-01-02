/* The home screen: a hidden subject comes back once, hiding takes two taps, and a dated course opens on its day.
   Every card here is made up. Run: node tests/home.test.js (needs the playwright package).
   SHOTS=<folder> also takes pictures. */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;
const ok = (c, label) => { console.log((c ? 'PASS ' : 'FAIL ') + label); if (!c) process.exitCode = 1; };
const num = (p, n, o) => Array.from({ length: n }, (_, i) => Object.assign({ id: p + i, fam: 'Sums', top: 'Sums', q: i + ' + 1', show: '' + (i + 1), a: '' + (i + 1), kind: 'num', ex: '', pre: '', unit: '' }, o));
const files = {
  'maths.json': { cards: num('m', 60), first: Array.from({ length: 30 }, (_, i) => 'm' + i), harder: Array.from({ length: 30 }, (_, i) => 'm' + i) }, 'eng.json': { cards: [], words: Array.from({ length: 20 }, (_, i) => ({ id: 'e' + i, w: 'word' + 'abcdefghijklmnopqrst'[i], m: 'meaning ' + i })) },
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
  let now = 0; const later = async ms => { now += ms; await p.clock.setFixedTime(new Date(now)); };
  const open = async (day, hr = '10:50') => { now = Math.max(now, Date.parse(day + 'T' + hr + ':00Z')); await p.clock.setFixedTime(new Date(now)); await p.goto(url); p.setDefaultTimeout(6000); await p.waitForFunction(() => window.__study); };
  const text = () => p.evaluate(() => document.getElementById('app').innerText);
  const act = (a, x = '') => p.click(`[data-act="${a}"]${x}`);
  const subjects = () => p.evaluate(() => window.__study.S().users[0].subjects.slice().sort().join());
  const tiles = () => p.$$eval('.tile b', b => b.map(x => x.textContent).join());
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  /* answer the set on screen, getting the first `wrong` cards wrong */
  const set = async (mode, wrong = 0, ms = 8000) => { await later(1000); await act('start', `.btn[data-mode="${mode}"]`); let n = 0;
    while (await p.evaluate(() => window.__study.ses().phase === 'intro')) await act('next');
    for (;;) { const c = await p.evaluate(() => { const s = window.__study.ses(); return s.i < s.queue.length ? s.queue[s.i].c : null; }); if (!c) return n;
      const bad = n++ < wrong; await later(ms);
      if (c.kind === 'num') { for (const ch of bad ? '999' : c.a) await p.click(`[data-key="${ch}"]`); await p.click('[data-key="enter"]'); }
      else if (c.kind === 'text') { await p.fill('#ans', bad ? 'zzz' : c.a); await p.press('#ans', 'Enter'); }
      else await p.evaluate(({ a, bad }) => { const s = window.__study.ses(); document.querySelectorAll('[data-opt]')[s.opts.findIndex(o => (o === a) !== bad)].click(); }, { a: c.a, bad });
      await act('next'); } };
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

  ok((await text()).includes('Learn 5 new cards'), 'Monday: one set of five to learn'); await shot('music');

  // ---- a day's work, from the plan
  await open('2027-01-05'); await act('user');
  ok(/Start with Maths/.test(await text()) && (await text()).includes('Review 40') && (await text()).includes('Learn 3 new words'), 'home: says where to start and how much');
  ok(await p.$eval('.tile.next b', b => b.textContent) === 'Maths', 'home: the first subject is marked'); await shot('home');
  await act('subject', '[data-id="maths"]'); ok((await text()).includes('Start Review') && !(await text()).includes('Check-in'), 'maths: says what to do, without Check-in'); await shot('maths');
  ok(await set('check', 2) === 20 && (await text()).includes('Next: review 20 more') && (await text()).includes('come back in the next few days'), 'maths: a set of 20, then 20 more, and the two missed wait for another day');
  ok((await text()).includes('This took 3 minutes') && (await text()).includes('Your time today'), 'the time the session took'); await shot('summary');
  await set('check'); ok((await text()).includes('Maths is done for today') && (await text()).includes('Next: English'), 'maths: done, and the next subject offered');
  await act('subject', '[data-id="english"]'); ok((await text()).includes('Learn 3 new words') && !(await p.$('[data-mode="check"]')), 'English: new words go to Learn');
  ok(await set('learn') === 6, 'three words, each asked both ways'); ok((await text()).includes('done for today') && (await text()).includes('Learn 3 more new words'), 'well inside the time: a few more are offered'); await shot('more');
  await set('learn'); ok(!(await text()).includes('more new words'), 'but only once a day');
  await open('2027-01-05'); await act('user'); ok((await text()).includes('Next: Music theory') && (await text()).includes('Done for today') && /practised for \d+ minutes/.test(await text()), 'home: what is done stays done after a restart, with the time');
  await act('subject', '[data-id="music"]'); await set('learn'); await open('2027-01-05'); ok((await text()).includes('Done for today ✓'), 'the whole day is done'); await act('user'); await shot('done');

  // ---- reviews first, inside the time
  await open('2027-01-06'); await act('user'); await act('subject', '[data-id="english"]'); ok((await text()).includes('Review 12, then learn 3 new words'), 'next day: reviews first, then new words'); await shot('english');
  await p.evaluate(() => { const S = window.__study, st = S.S().prog.p.english.cards; S.cardsFor('p', 'english').forEach((c, i) => { st[c.id] = { s: 'R', ivl: 3, ease: 2.5, due: i < 4 ? '2027-01-01' : '2027-01-06', reps: 2, laps: 0, ms: 1, t: 1 }; }); S.S().settings.mins = { 'p/english': 5 }; S.S().prog.p.english.time = {}; S.render(); });
  const tight = await p.evaluate(() => window.__study.plan('p', 'english'));
  ok(tight.review === 23 && !tight.learn, 'a full day: reviews up to the time, and no new words'); await act('subjects'); await act('subject', '[data-id="english"]');
  await p.click('.btn[data-act="start"]'); ok(await p.evaluate(() => window.__study.ses().queue.filter(q => ['e0', 'e1'].includes(q.c.wid)).length === 2), 'the longest overdue are in the first set');
  await later(20000); await act('quit'); ok(!(await text()).includes('You did'), 'stopping before any answer says nothing');
  await set('review', 0, 14000);
  ok(/The other \d+ cards can wait until tomorrow/.test(await (await act('subject', '.ghost'), text())), 'over the time: the rest wait, and today is done'); await shot('wait');
  ok(await p.evaluate(() => { const t = window.__study.timing('p', 'english'); return t.now.r > 240 && t.now.r < 400 && t.sec > 12; }), 'the pace comes from real answers');

  // ---- what is not counted
  const last = () => p.evaluate(() => { const t = window.__study.S().prog.p.maths.time, k = Object.keys(t).sort().pop(); return t[k]; });
  await act('subjects'); await act('subject', '[data-id="maths"]'); await act('speedpick'); await later(1000); await act('speed', '[data-id="tables"]');
  const one = async () => { await p.click('[data-key="1"]'); await p.click('[data-key="enter"]'); };
  await later(10000); await one(); await later(3600000); await one(); ok((await last())[0] === 100, 'an hour left idle counts as 90 seconds');
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await later(60000); await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await later(5000); await one(); ok((await last())[0] === 105 && (await last())[2] === 3, 'time with the app closed is not counted'); await act('speedpick');
  ok(await p.evaluate(() => { const m = window.__study.mergeProg, a = { e: { time: { 5: [10, 'r', 1], 6: [9, 'l', 2] } } }, b = { e: { time: { 5: [30, 'r', 4] } } }, x = m(a, b), y = m(b, a); return JSON.stringify(x) === JSON.stringify(y) && x.e.time[5][0] === 30 && x.e.time[6][0] === 9 && !('time' in m({ e: {} }, {}).e); }), 'times merge the same in either order');

  // ---- new and missed maths cards, and the harder list
  files['maths.json'].cards.push(...num('n', 8, { teach: true })); files['maths.json'].first = ['n5', 'm45'].concat(files['maths.json'].first);
  await open('2027-01-07'); await p.evaluate(() => { const c = window.__study.S().prog.p.maths.cards; c.m3 = { s: 'L', ivl: 0, ease: 2.5, due: '2027-01-07', reps: 0, laps: 0, ms: 1, t: 1 }; window.__study.render(); });
  ok(await p.evaluate(() => !window.__study.S().prog.p.maths.cards.m45 === true && window.__study.plan('p', 'maths').check <= 20), 'moving a card to the front does not bring back 40 a day');
  await act('user'); await act('subject', '[data-id="maths"]'); ok(/learn 3 cards you missed, then learn 8 new cards, then review 12/i.test(await text()), 'cards missed before today come first, then the new ones'); await shot('mixed');
  await p.click('.btn[data-act="start"]'); if (await p.evaluate(() => window.__study.ses().mode === 'review')) { await act('quit'); await p.click('.mode[data-mode="learn"]'); }
  ok(await p.evaluate(() => { const q = window.__study.ses().queue.map(x => x.c.id); return q.length === 3 && q.includes('m3') && !q.includes('n5'); }), 'the first set is the missed cards alone'); await act('quit');
  ok(await p.evaluate(() => Object.keys(window.__study.S().prog.p.maths.cards).length === 45), 'maths progress: 5 from before and 40 more');
  await act('help'); ok((await text()).includes('What the words mean'), 'Help opens from a subject'); await shot('help'); await act('helpback'); ok(/learn 8 new/i.test(await text()), 'and goes back to it');
  await act('subjects'); await act('who'); await act('parent'); await p.fill('#pin2', '2468'); await act('unlock'); ok((await text()).includes('Time spent, last 7 days') && (await text()).includes('Latest sessions'), 'Parent: time by day and by session'); await shot('progress');
  await act('ptab', '[data-id="settings"]'); await p.selectOption('[data-day="most"][data-k="p/maths"]', '10'); await p.selectOption('[data-day="mins"][data-k="p/maths"]', '-1'); await shot('settings');
  await open('2027-01-07'); ok(await p.evaluate(() => (q => q.learn + q.check === 10)(window.__study.plan('p', 'maths'))), 'a parent can change the numbers');

  // ---- a slow day stops at the day's time, not at the end of the set
  await open('2027-01-08'); await p.evaluate(() => { const S = window.__study, m = S.S().prog.p.maths; S.S().settings.mins = { 'p/maths': 15 }; S.S().settings.most = { 'p/maths': 20 }; m.time = {}; m.cards = {}; m.log = []; S.render(); });
  files['maths.json'].cards = files['maths.json'].cards.filter(c => !c.teach); await p.evaluate(() => localStorage.setItem('studyapp.v1', JSON.stringify(window.__study.S()))); await open('2027-01-08');
  await act('user'); await act('subject', '[data-id="maths"]');
  ok(await set('check', 1, 60000) === 15 && (await text()).includes('The rest can wait') && (await text()).includes('/ 15'), 'slow answers: the set ends when the 15 minutes are up'); await shot('cut');
  ok((await text()).includes('is done for today'), 'and the day is done');
  ok(await p.evaluate(() => { const m = window.__study.S().prog.p.maths; return Object.keys(m.cards).length === 15 && window.__study.timing('p', 'maths').now.c <= 960; }), 'every answer is kept');
  ok(await set('check', 0, 60000) === 20, 'more, when she asks for it, runs to the end of its set');

  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  await browser.close(); server.close();
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });
