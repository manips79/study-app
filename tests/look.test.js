/* The squish look: only inside a profile, stickers kept and merged, quotes, Reduce Motion, and the way back to plain.
   Every card here is made up. Run: node tests/look.test.js (needs the playwright package). SHOTS=<folder> also takes pictures. */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;
const ok = (c, label) => { console.log((c ? 'PASS ' : 'FAIL ') + label); if (!c) process.exitCode = 1; };
const num = (p, n, o) => Array.from({ length: n }, (_, i) => Object.assign({ id: p + i, fam: 'Sums', top: 'Sums', q: i + ' + 1', show: '' + (i + 1), a: '' + (i + 1), kind: 'num', ex: '', pre: '', unit: '' }, o));
const files = { 'maths.json': { cards: num('m', 30) }, 'mus.json': { cards: num('a', 5, { teach: true }) }, 'quotes.json': { v: 1, quotes: [{ t: 'First made-up quote', by: 'Somebody', from: 'a song' }, { t: 'Second made-up quote', by: 'Somebody', from: 'a speech' }] } };
files['maths.json'].cards[0].q = '<span class="sq">√<span class="rad">1</span></span>';
files['packs.json'] = { v: 1, unlinked_people_use: 'p', names: {}, people: { p: { name: 'Tester', subjects: { maths: { packs: ['maths.json'], speed: true }, music: { packs: ['mus.json'] } } }, q: { name: 'Other', subjects: { maths: { packs: ['maths.json'] } } } } };
const types = { html: 'text/html', js: 'text/javascript', png: 'image/png', woff2: 'font/woff2', json: 'application/json', webmanifest: 'application/manifest+json' };
(async () => {
  const server = http.createServer((q, r) => {
    const n = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html';
    const b = files[n] ? JSON.stringify(files[n]) : fs.existsSync(path.join(ROOT, n)) ? fs.readFileSync(path.join(ROOT, n)) : null;
    r.writeHead(b ? 200 : 404, { 'Content-Type': types[n.split('.').pop()] || 'text/plain' }); r.end(b || '');
  }).listen(0);
  const browser = await chromium.launch(), errors = [], url = `http://localhost:${server.address().port}/`;
  const device = async o => { const ctx = await browser.newContext(Object.assign({ viewport: { width: 1180, height: 820 }, hasTouch: true, timezoneId: 'Europe/London', serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }, o)); const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(6000); return p; };
  let p = await device();
  const open = async () => { await p.goto(url); await p.waitForFunction(() => window.__study); await p.waitForTimeout(100); };
  const act = (a, x = '') => p.click(`[data-act="${a}"]${x}`), text = () => p.evaluate(() => document.getElementById('app').innerText);
  const look = () => p.evaluate(() => document.documentElement.dataset.look || ''), bits = () => p.$$eval('.confetti i', a => a.length);
  const got = (u = 'p') => p.evaluate(u => { const a = window.__study.S().prog[u] || {}; return Object.keys(a).flatMap(s => Object.values(a[s].stk || {})); }, u);
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const set = async (sel, wrong = 0) => { await p.click(sel); let n = 0; while (await p.evaluate(() => window.__study.ses().phase === 'intro')) await act('next');
    for (;;) { const c = await p.evaluate(() => { const s = window.__study.ses(); return s.i < s.queue.length ? s.queue[s.i].c : null; }); if (!c) return n;
      for (const ch of n++ < wrong ? '999' : c.a) await p.click(`[data-key="${ch}"]`); await p.click('[data-key="enter"]'); await act('next'); } };

  await open(); ok(await look() === '' && !(await p.$('.pq')), 'the first screen stays plain');
  await act('user', '[data-id="p"]'); ok(await look() === 'squish' && (await p.$$('.tile .pq')).length === 2, 'a profile opens in its own look');
  await act('squish'); ok((await p.$eval('#palsay', e => e.textContent)).length > 0, 'the buddy answers a tap');
  await act('subject', '[data-id="maths"]'); await p.click('.btn[data-act="start"]');
  ok(!(await bits()), 'nothing falls during questions');
  const root = await p.evaluate(() => { const d = document.createElement('span'); d.className = 'sq'; document.body.appendChild(d); const v = getComputedStyle(d).display; d.remove(); return v; }); ok(root === 'inline', 'square roots still sit in the line');
  const moving = () => p.evaluate(() => document.getElementById('app').classList.contains('in')); ok(await moving(), 'a new question pops in');
  await p.click('[data-key="1"]'); ok(!(await moving()), 'but nothing moves again on a key press');
  await act('quit'); ok(!(await got()).length, 'stopping early gives no sticker, and says nothing of it');
  await p.evaluate(() => { window.__study.S().settings.checkSize = 10; });
  await set('.btn[data-act="start"]', 1); let s = await got();
  ok(s.length === 1 && s[0] === 'quokka..1' && (await text()).includes('New sticker: Quokka'), 'a session ends with a sticker, wrong answers or not'); ok(await bits() > 0, 'and confetti');
  await p.mouse.click(5, 400); ok(!(await bits()), 'which any tap clears');
  await open(); ok((await got()).length === 1, 'the sticker is still there after a restart');
  await act('user', '[data-id="p"]'); await act('subject', '[data-id="maths"]');
  while (await p.evaluate(() => window.__study.plan('p', 'maths').total)) await set('.btn[data-act="start"]');
  s = await got(); ok(s.filter(x => x.endsWith('.2')).length === 1 && (await text()).includes('First made-up quote'), 'finishing a subject: a gold edge and a quote'); await shot('t-subject');
  ok(new Set(s).size === s.length, 'no sticker comes twice while there are new ones');
  await act('subject', '.ghost'); await act('speedpick'); for (let i = 0; i < 2; i++) { await act('speed', '[data-id="tables"]'); for (let k = 0; k < 10; k++) { await p.click('[data-key="1"]'); await p.click('[data-key="enter"]'); } ok((await bits()) > 0, 'a speed round ends with confetti'); await act('speedpick'); }
  ok((await got()).length === s.length + 1, 'and one sticker a day, however slow');
  await act('subject'); await act('subjects'); await act('subject', '[data-id="music"]'); await set('.btn[data-act="start"]');
  s = await got(); ok(s.filter(x => x.endsWith('.3')).length === 1 && (await text()).includes('Everything is done') && (await text()).includes('Second made-up quote'), 'finishing the day: a rainbow edge and the next quote'); await shot('t-day');
  await act('subject', '.ghost'); await act('subjects');
  ok(await p.evaluate(() => document.querySelector('[data-act="stickers"]').getBoundingClientRect().bottom < document.querySelector('.tile').getBoundingClientRect().top + 1), 'the way to her stickers is above the subjects');
  await act('stickers'); ok((await p.$$('.book .stk[role=img]')).length === s.length, 'the page shows them all'); await shot('t-book');
  ok(/19 cards learned/.test(await text()) && /5 cards learned/.test(await text()) && /1\s*day of practice/.test(await text()), 'and what she has learned');
  ok(!/missed|days in a row/i.test(await text()), 'with nothing about days missed');
  await act('buddy', '[data-id="axolotl"]'); await act('subjects'); ok(await p.$('.pal use[href="#q-axolotl"]'), 'the buddy can be changed');
  ok(!(await got('q')).length, 'another person has their own');

  const m = await p.evaluate(() => { const f = window.__study.mergeProg, a = { e: { stk: { 1: 'quokka..1', 2: 'boba.hat.1' } } }, b = { e: { stk: { 2: 'cloud.bow.2', 3: 'jelly..3' } } }, x = f(a, b), y = f(b, a), z = f({ e: { cards: {} } }, a);
    return [JSON.stringify(x) === JSON.stringify(y), Object.keys(x.e.stk).length, Object.keys(z.e.stk).length, 'stk' in f({ e: {} }, {}).e]; });
  ok(m[0] && m[1] === 3 && m[2] === 2 && !m[3], 'stickers from two devices join, and older saved progress loses nothing');

  // ---- a parent goes back to plain
  await act('who'); await act('parent'); ok(await look() === '', 'Parent stays plain'); await p.fill('#pin1', '2468'); await act('setpin'); ok((await p.$$('.book .stk[role=img]')).length === s.length, 'a parent sees the stickers under Progress'); await shot('t-parent'); await act('ptab', '[data-id="settings"]'); await shot('t-settings');
  await act('look', '[data-u="p"][data-id="plain"]'); await open(); await act('user', '[data-id="p"]'); ok(await look() === '' && !(await p.$('.pq')), 'one tap in Settings gives the plain look, and it lasts');
  await act('who'); await act('user', '[data-id="q"]'); ok(await look() === 'squish', 'for that person only');
  ok((await got()).length === s.length, 'with the stickers kept');

  // ---- Reduce Motion, and no quotes on the device
  delete files['quotes.json']; p = await device({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await open(); await act('user', '[data-id="p"]'); await shot('t-dark'); await act('subject', '[data-id="music"]'); await set('.btn[data-act="start"]');
  ok(!(await bits()) && await p.evaluate(() => document.getAnimations().length === 0), 'Reduce Motion: nothing moves');
  ok((await text()).includes('New sticker') && !(await p.$('.quote')), 'the sticker still comes, with a line of the app’s own'); await shot('t-dark-done');
  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  await browser.close(); server.close();
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });
