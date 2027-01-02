/* Word lists: typed answers, accents, listening cards, several lists in one subject, and maths left alone.
   Every word here is made up for the test. Run: node tests/words.test.js (needs the playwright package).
   PACKS=<folder of packs> SHOTS=<folder> also takes pictures with real packs, which must never be committed. */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), REAL = process.env.PACKS, SHOTS = process.env.SHOTS;
const ok = (c, label) => { console.log((c ? 'PASS ' : 'FAIL ') + label); if (!c) process.exitCode = 1; };
const eng = [['gleeful', 'Very happy and excited.', 'merry'], ['gloomy', 'Dark and sad.', 'dim'], ['speedy', 'Very fast.', 'quick'], ['sleepy', 'Ready for bed.', 'drowsy'], ['hungry', 'Wanting food.', 'starving']];
const px = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
const files = {
  'maths.json': { cards: [1, 2, 3].map(i => ({ id: 'c' + i, fam: 'Sums', top: 'Sums', q: i + ' + 1', show: '' + (i + 1), a: '' + (i + 1), kind: 'num', ex: '', pre: '', unit: '' })) },
  'eng.json': { title: 'Main', subject: 'english', cards: [], words: eng.map((e, i) => ({ id: 'e' + i, w: e[0], m: e[1], cls: 'adjective', syn: [e[2]], pool: i ? undefined : ['Own <b>one.', 'Own two.', 'Own three.', 'Own four.'], ex: 'So ' + e[0] + '.', gap: 'So ____.', form: e[0] })).concat([{ id: 'e9', w: 'later', m: 'Not yet.', from: '2999-01-01' }]) },
  'own.json': { title: 'My words', subject: 'english', cards: [{ id: 'z', kind: 'from-a-newer-app', q: '', a: '', show: '' }], words: [{ id: 'o1', w: 'zigzag', m: 'A line that turns <b> sharply.' }] },
  'fre.json': { title: 'Words', subject: 'french', cards: [], words: [{ id: 'f1', w: 'une école', m: 'a school', alts: ["l'école"], img: 'x.gif', cls: 'feminine noun' }, { id: 'f2', w: "aujourd'hui", m: 'today' }, { id: 'f3', w: 'aimer', m: 'to like or love', malts: ['like', 'love'] }] },
  'snd.json': { title: 'Sounds', subject: 'french', cards: [], pairs: [{ id: 'p1', a: 'rue', b: 'roue' }] },
  'pic.json': { cards: [], media: { 'x.gif': px }, credits: [{ title: 'A school', creator: 'Someone', license: 'by', source: 'https://example.com/' }] },
};
files['order.json'] = { cards: [], first: ['c3', 'c2'] };
files['aud.json'] = { cards: [], audio: { 'une école': 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=' } };
files['packs.json'] = { v: 1, unlinked_people_use: 'p', names: {}, people: { p: { name: 'Tester', subjects: { maths: { packs: ['maths.json', 'order.json'], speed: true }, english: { packs: ['eng.json', 'own.json'] }, french: { packs: ['fre.json', 'snd.json', 'pic.json', 'aud.json'] } } } } };
const types = { html: 'text/html', js: 'text/javascript', png: 'image/png', woff2: 'font/woff2', json: 'application/json', webmanifest: 'application/manifest+json' };
(async () => {
  const server = http.createServer((q, r) => {
    const n = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html';
    let b = null; if (/^[\w-]+\.json$/.test(n)) { b = REAL ? (fs.existsSync(path.join(REAL, n)) ? fs.readFileSync(path.join(REAL, n)) : null) : files[n] && JSON.stringify(files[n]); } else if (fs.existsSync(path.join(ROOT, n))) b = fs.readFileSync(path.join(ROOT, n));
    r.writeHead(b ? 200 : 404, { 'Content-Type': types[n.split('.').pop()] || 'text/plain' }); r.end(b || '');
  }).listen(0);
  const browser = await chromium.launch(), errors = [];
  const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.addInitScript(() => { window.__played = []; HTMLMediaElement.prototype.play = function () { window.__played.push(this.src.slice(0, 15)); return Promise[window.__noPlay ? 'reject' : 'resolve'](new DOMException('x', 'NotSupportedError')); }; window.__said = []; const s = window.speechSynthesis; s.speak = u => { window.__said.push(u.lang + ':' + u.text); }; s.getVoices = () => window.__voices || []; });
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) errors.push(m.text()); });
  await p.goto(`http://localhost:${server.address().port}/`); await p.waitForFunction(() => window.__study);
  const text = () => p.evaluate(() => document.getElementById('app').innerText), act = (a, x = '') => p.click(`[data-act="${a}"]${x}`);
  const open = async s => { await p.evaluate(() => 0); if (await p.$('[data-act="quit"]')) await act('quit'); if (await p.$('.back[data-act="subject"]')) await act('subject', '.back'); if (await p.$('.back[data-act="subjects"]')) await act('subjects'); if (await p.$('[data-act="user"]')) await p.click('[data-act="user"]'); await act('subject', `[data-id="${s}"]`); };
  const cur = () => p.evaluate(() => { const s = window.__study.ses(); return s && { ...s.queue[s.i].c, done: !!s.ans, ok: s.ans && s.ans.ok, note: s.ans && s.ans.note, opts: s.opts, n: s.queue.length }; });
  /* put one card on screen */
  const only = id => p.evaluate(id => { const s = window.__study.ses(), uid = Object.keys(window.__study.S().prog)[0], c = window.__study.cardsFor(uid, s.sid).find(c => c.id === id); s.queue = [{ c, first: true, asks: 0 }]; s.i = 0; s.phase = 'quiz'; s.ans = null; s.buf = ''; s.opts = c.kind === 'choice' ? [c.a].concat(c.pool || []) : null; window.__study.render(); }, id);
  const type = async t => { await p.fill('#ans', t); await p.press('#ans', 'Enter'); return cur(); };
  if (REAL) {
    const shot = n => p.screenshot({ path: path.join(SHOTS, n + '.png') }), at = async f => { const id = await p.evaluate(f => { const s = window.__study.ses(), uid = Object.keys(window.__study.S().prog)[0]; return window.__study.cardsFor(uid, s.sid).find(new Function('c', 'return ' + f)).id; }, f); await only(id); };
    await act('user'); await shot('subjects'); await act('subject', '[data-id="english"]'); await shot('english'); await act('start', '[data-mode="learn"]');
    await at("c.say==='traverse'&&c.way==='word'"); await shot('english-type'); await type('traverse'); await shot('english-right'); await act('quit');
    await open('french'); await shot('french'); await act('start', '[data-mode="learn"]'); await at("c.say==='un gâteau'&&c.way==='word'"); await type('un gateau'); await shot('french-accent'); await type('un gâteau'); await shot('french-right');
    await at("c.way==='hear'"); await shot('french-listen');
    console.log('errors', errors); await browser.close(); return server.close();
  }
  await act('user'); await open('maths'); await act('start', '[data-mode="check"]');
  ok(await p.evaluate(() => window.__study.ses().queue.map(q => q.c.id).join() === 'c3,c2,c1'), 'maths: cards marked first come first, then the rest');
  const a = (await cur()).a; await p.click(`[data-key="${a}"]`); await p.click('[data-key="enter"]'); ok((await cur()).ok, 'maths: keypad still works'); await act('next');

  await open('english'); ok((await text()).includes('My words') && (await text()).includes('of 12 cards'), 'English: two lists, 6 released words, unknown card kinds skipped');
  await act('list', '[data-id="own.json"]'); ok((await text()).includes('of 2 cards'), 'one list can be practised alone'); await act('list', '[data-id=""]');
  await act('start', '[data-mode="learn"]'); ok((await cur()).n === 6 && await p.evaluate(() => { const s = window.__study.ses(); return s.phase === 'intro' && s.intro.length === 3 && s.queue.every((q, i) => !i || q.c.wid !== s.queue[i - 1].c.wid); }), 'new words: three shown once, then each asked both ways');
  await only('e0.word'); ok((await text()).includes('Starts with g · 7 letters') && !(await text()).includes('gleeful'), 'typing: hint shown, word not given away');
  ok(await p.evaluate(() => document.activeElement.id === 'ans'), 'typing: the box is ready');
  let r = await type('  GLEEFUL. '); ok(r.ok, 'capitals, spaces and full stop forgiven'); ok(!!(await cur()).done, 'Enter marks once and does not skip the answer');
  await p.keyboard.press('Enter'); ok((await text()).includes('done'), 'Enter again moves on'); await act('subject', '.back'); await act('start', '[data-mode="learn"]');
  await only('e0.word'); r = await type('gleful'); ok(!r.ok && r.done && /one letter/.test(r.note), 'a misspelling is wrong, and says how close');
  await only('e0.word'); await act('dunno'); ok((await text()).includes('gleeful'), 'I don’t know shows the answer');
  await only('e0.word'); await act('typed'); ok(!(await cur()).done, 'an empty box is not marked');
  await only('e0.pick'); let o = await p.$$eval('.opt', x => x.map(e => e.innerText.replace(/\s+/g, ' ')));
  ok(o.length === 5 && o[0].includes('Very happy') && o.slice(1).every((t, i) => t.includes(['Own <b>one.', 'Own two.', 'Own three.', 'Own four.'][i])), 'a word with its own wrong choices uses those, shown as text');
  await only('o1.pick'); ok(await p.evaluate(() => !document.querySelector('.opt b')), 'text in a word is shown as text');

  await open('french'); await act('start', '[data-mode="learn"]');
  await only('f1.word'); ok(!!(await p.$('.pic')) && !(await text()).includes('Listen'), 'French: picture shown, sound held back until answered');
  r = await type('une ecole'); ok(!r.done && (await text()).includes('Check the accents'), 'missing accent: one more go');
  ok(await p.evaluate(() => document.getElementById('ans').value === 'une ecole'), 'what was typed is kept');
  await p.evaluate(() => document.getElementById('ans').setSelectionRange(4, 5)); await p.click('[data-ins="é"]'); await act('typed');
  ok((await cur()).ok && await p.evaluate(() => window.__played.join() === 'data:audio/wav;' && !window.__said.length), 'accent button corrects it, and the recording plays');
  await p.evaluate(() => { window.__noPlay = true; }); await act('say'); await p.waitForTimeout(50); ok(await p.evaluate(() => window.__said.includes('fr-FR:une école')), 'if the recording will not play, the device reads it');
  await only('f1.word'); await type('une ecole'); r = await type('une ecole'); ok(r.done && !r.ok, 'the same slip twice is wrong');
  await only('f1.word'); ok((await type('l’école')).ok, 'either article is right, with a curly apostrophe');
  await only('f1.word'); r = await type('école'); ok(!r.done, 'missing article: one more go');
  await only('f1.word'); r = await type('un école'); ok(r.done && !r.ok && /little word/.test(r.note), 'wrong gender is wrong, and says why');
  await only('f2.word'); ok((await type("aujourd'hui")).ok, 'apostrophes');
  await only('f1.mean'); ok((await type('School')).ok, 'English meaning without "a"'); await only('f3.mean'); ok((await type('to love')).ok, 'any listed meaning');
  await only('p1.a'); r = await cur(); ok(r.opts.length === 2 && (await text()).includes('Which word do you hear'), 'listening card: two choices');
  await act('say'); ok(await p.evaluate(() => window.__said.slice(-1)[0] === 'fr-FR:rue'), 'Listen says the right word');
  ok(await p.evaluate(() => { const f = (...n) => window.__study.bestVoice(n.map(x => ({ name: x[0], lang: x[1] })), 'fr-FR').name; return f(['Thomas', 'fr-FR'], ['Amélie', 'fr-CA']) === 'Amélie' && f(['Thomas', 'fr-FR'], ['Amélie', 'fr-CA'], ['Audrey (Enhanced)', 'fr-FR']) === 'Audrey (Enhanced)' && f(['Thomas', 'fr-FR']) === 'Thomas'; }), 'a woman’s French voice is chosen when there is one');
  await act('quit'); await p.evaluate(() => { window.__voices = [{ lang: 'en-GB' }]; window.__study.render(); }); ok((await text()).includes('of 6 cards'), 'no French voice: listening cards are left out');
  ok(await p.evaluate(() => { const s = window.__study.S().prog.p; return Object.keys(s.maths.cards).length === 1 && s.english.log.length > 0 && s.french.log.length > 0; }), 'each subject keeps its own results');
  await act('subjects'); await act('who'); await act('parent'); await p.fill('#pin1', '2468'); await act('setpin'); await act('ptab', '[data-id="settings"]'); ok((await text()).includes('Picture credits') && (await text()).includes('CC BY 2.0'), 'picture credits on the Parent page');
  // ---- a course released by date, from ordinary cards
  const num = (id, from) => ({ id, fam: 'Week1::X', top: 'X', q: id, show: '1', a: '1', kind: 'num', ex: '', pre: '', unit: '', from, teach: true });
  files['course.json'] = { title: 'Course', subject: 'music', cards: [num('w1', '2030-01-07'), num('w1b', '2030-01-07'), num('w2', '2030-01-14')] };
  files['packs.json'].people.p.subjects.music = { packs: ['course.json'] };
  const on = async d => { await p.clock.setFixedTime(new Date(d + 'T09:00:00')); await p.reload(); await p.waitForFunction(() => window.__study); await p.click('[data-act="user"]'); return text(); };
  ok(!/music/i.test(await on('2030-01-06')), 'course: no sign of it before its first day');
  ok(/music/i.test(await on('2030-01-07')) && (await text()).includes('Learn 2 new'), 'course: appears on its first day with that week only');
  await act('subject', '[data-id="music"]'); await act('start', '[data-mode="learn"]'); ok(await p.evaluate(() => window.__study.ses().queue.length === 2), 'course: new cards are taught first');
  ok((await on('2030-01-14')).includes('Learn 3 new'), 'course: the next week joins on its day');
  ok(!errors.length, 'no page errors ' + errors.join(' | ')); await browser.close(); server.close();
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });
