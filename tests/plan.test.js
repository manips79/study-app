/* A person's own plan from packs.json: how many new cards, half an hour for the whole day, cards missed yesterday first,
   and the days music takes the place of French. Every card here is made up. Run: node tests/plan.test.js (needs the playwright package).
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
  /* the page's clock starts at ?t= and only moves when `set` moves it */
  const open = async day => { await p.goto(url + '?t=' + Date.parse(day + 'T10:50:00Z')); p.setDefaultTimeout(6000); await p.waitForFunction(() => window.__study); };
  const home = () => p.evaluate(() => { let b; while (!document.querySelector('.tile') && (b = document.querySelector('.back'))) b.click(); });
  const text = () => p.evaluate(() => document.getElementById('app').innerText);
  const act = (a, x = '') => p.click(`[data-act="${a}"]${x}`);
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  /* answer the set on screen, getting the first `wrong` cards wrong; ms is the time each answer takes */
  await ctx.addInitScript(() => { const D = Date, now = () => +new URLSearchParams(location.search).get('t') + (window.__add || 0); window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(now()); } static now() { return now(); } }; });
  const set = async (mode, wrong = 0, ms = 8000) => { const r = await p.evaluate(({ mode, wrong, ms }) => { const S = window.__study, $ = x => document.querySelector(x); window.__add = (window.__add || 0) + 1000; $(`.btn[data-act="start"][data-mode="${mode}"]`).click(); let n = 0;
    while (S.ses().phase === 'intro') $('[data-act="next"]').click();
    while (S.ses().i < S.ses().queue.length) { const s = S.ses(), c = s.queue[s.i].c, bad = n++ < wrong; window.__add += ms;
      if (c.kind === 'num') { for (const ch of bad ? '999' : c.a) $(`[data-key="${ch}"]`).click(); $('[data-key="enter"]').click(); }
      else if (c.kind === 'text') { $('#ans').value = bad ? 'zzz' : c.a; $('[data-act="typed"]').click(); }
      else document.querySelectorAll('[data-opt]')[s.opts.findIndex(o => (o === c.a) !== bad)].click();
      $('[data-act="next"]').click(); }
    return n; }, { mode, wrong, ms }); return r; };

  // ---- a person's own plan: 40 new cards, then 15, half an hour for everything, and music days
  const big = { cards: num('m', 130).concat(num('n', 6, { teach: true })), first: ['m9'], harder: Array.from({ length: 120 }, (_, i) => 'm' + i), mistakes: ['n0', 'n1'] }; files['maths.json'] = big;
  files['mus.json'] = { cards: num('a', 25, { from: '2027-01-04', teach: true }) };
  files['fr.json'] = { cards: [], words: Array.from({ length: 20 }, (_, i) => ({ id: 'f' + i, fr: 'mot' + 'abcdefghijklmnopqrst'[i], w: 'mot' + 'abcdefghijklmnopqrst'[i], m: 'sens ' + i })), lang: 'fr' };
  const who = files['packs.json'].people.p; who.subjects.french = { packs: ['fr.json'] };
  who.plan = { steps: [{ from: '2027-01-05', mins: { maths: 13, english: 8, french: 6, music: 10 }, new: { maths: 15, music: 9 }, day: 30, rest: 'maths' }, { from: '2027-01-02', mins: { maths: 35 }, new: { maths: 40 } }], swap: { music: { for: 'french', days: [3, 5, 0] } } };
  const plan = s => p.evaluate(s => window.__study.plan('p', s), s), spent = s => p.evaluate(s => { const t = (window.__study.S().prog.p[s] || {}).time || {}, d = new Date().toDateString(); return Object.keys(t).filter(k => new Date(+k).toDateString() === d).reduce((n, k) => n + t[k][0], 0) / 60; }, s);
  const day = async (ms, wrong) => { const out = {}; for (const s of await p.evaluate(() => window.__study.S().users[0].subjects.slice())) { await home(); await act('subject', `[data-id="${s}"]`); out[s] = []; let n; while ((n = (await plan(s)).next)) out[s].push([n, await set(n, n === 'check' ? wrong : 0, ms)]); } return out; };
  await open('2027-01-03'); await act('user');
  let d = await day(45000, 4); ok(JSON.stringify(d.maths) === '[["learn",2],["learn",4],["check",20],["check",16]]', 'Sunday: 40 new maths cards, two of them from mistakes on paper, which come first ' + JSON.stringify(d.maths)); ok(await spent('maths') > 28 && await spent('maths') < 35.5, 'in about 30 minutes'); ok(d.french.length === 1, 'French is there until the course has begun');
  const kept = await p.evaluate(() => window.__study.S().prog.p.maths.log.length);
  await open('2027-01-04'); await act('user'); ok((await text()).includes('Back on Wednesday') && (await plan('french')).total > 0, 'Monday: no music, and it says when it is back'); await shot('monday');
  const m = await plan('maths'); ok(m.again === 5 && m.next === 'learn' && m.learn + m.check === 40, 'Monday: five of the eight missed first, then 40 new'); d = await day(12000, 0);
  ok(d.maths[0].join() === 'learn,5' && await p.evaluate(k => window.__study.S().prog.p.maths.log.length > k, kept), 'and nothing answered on Sunday is lost');
  await open('2027-01-05'); const tue = await plan('maths'); ok(tue.again === 3 && tue.learn + tue.check === 15, 'Tuesday: the other three, then 15 new, though harder cards are left');
  const sum = async () => { let n = 0; for (const s of ['maths', 'english', 'french', 'music']) n += await spent(s); return n; };
  await act('user'); await shot('tuesday'); await p.evaluate(() => { const c = window.__study.S().prog.p.maths.cards; let i = 0; for (const k in c) if (i++ < 60) { c[k].s = 'R'; c[k].due = '2027-01-04'; } window.__study.render(); });
  ok(await p.evaluate(() => { const q = window.__study.plan('p', 'maths'); return q.review >= 30 && q.total < 75; }), 'Tuesday: reviews come before new cards'); d = await day(20000, 0); ok(await sum() > 24 && await sum() < 33, 'Tuesday: about 30 minutes for everything: ' + (await sum()).toFixed(1)); ok(!d.music.length, 'and no music');
  ok(!(await p.evaluate(() => window.__study.plan('p', 'maths').total)), 'maths does not open again when the rest is done');
  await open('2027-01-06'); await act('user'); ok(/French\s+Back tomorrow/.test(await text()) && (await plan('music')).learn === 9, 'Wednesday: music takes the place of French'); await shot('wednesday');
  await p.evaluate(() => { const c = window.__study.S().prog.p.maths.cards; let i = 0; for (const k in c) if (i++ < 80) { c[k].s = 'R'; c[k].due = '2027-01-05'; } });
  d = await day(20000, 0); ok(!d.french.length && await sum() > 24 && await sum() < 35, 'Wednesday: about 30 minutes, or a little over: ' + (await sum()).toFixed(1)); await home(); ok((await text()).includes('Done for today ✓'), 'the day is done without French');
  await act('subject', '[data-id="french"]'); ok((await text()).includes('French is back tomorrow') && !!(await p.$('.mode[data-mode="learn"]:not([disabled])')), 'French can still be chosen'); await shot('french-off');
  await act('subjects'); await act('who'); await act('parent'); await p.fill('#pin1', '2468'); await act('setpin'); await act('ptab', '[data-id="settings"]');
  await act('swapday', '[data-id="3"]'); await act('swapday', '[data-id="4"]'); await shot('days'); ok((await plan('french')).total > 0 && (await plan('music')).off === 'tomorrow', 'a parent can move a music day'); await open('2027-01-06'); ok((await plan('music')).off === 'tomorrow', 'and it stays moved');


  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  await browser.close(); server.close();
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });
