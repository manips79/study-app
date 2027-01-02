/* Magpie: photograph, circle, guess, send, practise, a parent's choice and own sentences, against a
   stand-in for GitHub. Every word is made up for the test. Run: node tests/magpie.test.js
   SHOTS=<folder> also takes pictures. */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS, TYPES = { html: 'text/html', js: 'text/javascript', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const ok = (c, label) => { console.log((c ? 'PASS ' : 'FAIL ') + label); if (!c) process.exitCode = 1; };
const sha = b => crypto.createHash('sha1').update(b).digest('hex');
const eng = [['gleeful', 'Very happy.'], ['gloomy', 'Dark and sad.'], ['speedy', 'Very fast.'], ['sleepy', 'Ready for bed.'], ['hungry', 'Wanting food.']];
const gh = { files: {}, puts: [], messages: [], reject: null };
const set = (k, o) => { gh.files[k] = Buffer.from(JSON.stringify(o)); };
set('cards/packs.json', { v: 1, unlinked_people_use: 'p1', names: {}, people: { p1: { name: 'Tester', subjects: { english: { packs: ['eng.json'] } } }, p2: { name: 'Other', subjects: { english: { packs: ['eng.json'] } } } } });
set('cards/eng.json', { title: 'Main', subject: 'english', cards: [], words: eng.map((e, i) => ({ id: 'e' + i, w: e[0], m: e[1], cls: 'adjective' })) });
const empty = { id: 'magpie-p1', subject: 'magpie', person: 'p1', words: [], ask: [], done: {}, also: {} };
set('magpie/p1/words.json', empty);
const W = 'magpie/p1/words.json', C = 'magpie/p1/collected.json', got = () => JSON.parse(gh.files[C]);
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
  const browser = await chromium.launch(), errors = [], ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1 }), net = { off: false };
  await ctx.route('https://api.github.com/**', r => net.off ? r.abort('internetdisconnected') : github(r));
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await p.goto(`http://localhost:${server.address().port}/a/`); await p.waitForFunction(() => window.__study);
  const act = (a, x = '') => p.click(`[data-act="${a}"]${x}`), text = () => p.evaluate(() => document.getElementById('app').innerText), has = s => p.waitForFunction(s => document.getElementById('app').innerText.includes(s), s, { timeout: 8000 }).then(() => true, () => false);
  const shot = n => SHOTS && p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }), sync = () => p.evaluate(() => window.__study.syncNow()), crops = () => p.evaluate(async () => (await (await caches.open('practice-cards')).keys()).filter(k => /crop-/.test(k.url)).length);
  await act('parent'); await p.fill('#pin1', '2468'); await act('setpin'); await act('ptab', '[data-id="sync"]'); await p.fill('#srepo', 'someone/study-data'); await p.fill('#skey', 'k'); await act('synctest'); await has('✓ All answers synced');
  ok(!gh.puts.some(k => k.startsWith('magpie')), 'nothing collected: nothing is written');
  await act('who'); ok(await p.evaluate(() => { const s = window.__study.S().users; return s[0].subjects.includes('magpie') && !s[1].subjects.includes('magpie'); }), 'Magpie appears only for the person who has it');
  await act('user', '[data-id="p1"]'); await act('subject', '[data-id="magpie"]'); await shot('1-empty');

  // a made-up page, drawn here, photographed at a large size
  const jpg = Buffer.from((await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 4000; const x = c.getContext('2d'); x.fillStyle = '#f6f1e4'; x.fillRect(0, 0, 3000, 4000); x.fillStyle = '#222'; x.font = '92px Georgia'; const L = ['The harbour was quiet that evening.', 'A single lantern glimmered on the quay,', 'and the old boatman was feeling zorbly', 'after a long day of hauling nets.', 'Nobody had seen the ship come in.']; for (let i = 0; i < 20; i++) x.fillText(L[i % 5], 300, 400 + i * 170); return c.toDataURL('image/jpeg', .9); })).split(',')[1], 'base64');
  net.off = true; await ctx.setOffline(true);
  await act('magadd'); await shot('2-add');
  await p.setInputFiles('input[capture]', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: jpg }); await p.waitForSelector('#page');
  const circle = async (x, y, w, h) => { const b = await (await p.$('#page')).boundingBox(), at = a => [b.x + b.width * (x + w / 2 + Math.cos(a) * w / 2), b.y + b.height * (y + h / 2 + Math.sin(a) * h / 2)]; await p.mouse.move(...at(0)); await p.mouse.down(); for (let i = 1; i <= 20; i++) await p.mouse.move(...at(i * Math.PI / 10)); await p.mouse.up(); };
  await p.mouse.click(400, 500); ok(await has('Draw all the way round') && (await text()).includes('0 of 5'), 'a tap is not a circle');
  await circle(.5, .17, .2, .03); await circle(.1, .3, .3, .03); ok(await has('2 of 5'), 'two circles drawn'); await act('magundo'); ok(await has('1 of 5'), 'undo takes one back'); await circle(.1, .3, .3, .03); await shot('3-circle');
  await act('magnext'); await p.fill('#g0', 'tired'); await p.fill('#ms', 'A Made-up Book'); await shot('4-guess');
  await act('magsave'); ok(await has('Saved. Your cards will be ready') && await has('2 of 5'), 'saved with no internet');
  await p.reload(); await p.waitForFunction(() => window.__study); ok(await crops() === 2, 'the crops survive a restart');
  await act('user', '[data-id="p1"]'); await act('subject', '[data-id="magpie"]');
  await act('magadd'); await p.fill('#mw', 'Gloomy'); await act('magtype'); ok(await has('already have') && await p.evaluate(() => Object.keys(window.__study.S().mag.p1.items).length === 2), 'a word she already has is not added again');
  await act('magadd'); ok(await p.inputValue('#ms') === 'A Made-up Book', 'the book is remembered'); await p.fill('#mw', 'flimp'); await p.fill('#mc', 'They saw the flimp of the ship.'); await p.fill('#mg', 'side'); await act('magtype');

  gh.reject = /photos/; net.off = false; await ctx.setOffline(false); while (gh.reject) await sync(); // the first photo fails once
  ok(!(C in gh.files), 'the list is not sent before its photos'); await sync();
  const ph = Object.keys(gh.files).filter(k => /^magpie\/p1\/photos\/m\w+\.jpg$/.test(k)), ids = Object.keys(got().items).sort(), first = ids.find(i => got().items[i].g === 'tired');
  ok(ph.length === 2 && ids.length === 3 && got().items[first].src === 'A Made-up Book', 'back online: two photos and three items arrive'); ok(await crops() === 0, 'sent crops are deleted from the device');
  const img = gh.files[`magpie/p1/photos/${first}.jpg`], dim = await p.evaluate(async b => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + b; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, img.toString('base64'));
  ok(img[0] === 0xff && img[1] === 0xd8 && img.indexOf('Exif') < 0 && dim[1] < dim[0] * .5, `a crop is a strip of the page with no photo details (${dim}, ${Math.round(img.length / 1024)} KB)`); if (SHOTS) fs.writeFileSync(path.join(SHOTS, 'crop.jpg'), img);
  ok(!gh.messages.some(m => /zorbly|flimp|Tester|Book/.test(m)), 'save messages hold no words or names');
  let n = gh.puts.length; await sync(); ok(gh.puts.length === n, 'nothing new: nothing is written');

  // Claude's run
  const sense = (m, ex) => ({ m, cls: 'noun', ex, gap: ex.replace('flimp', '____'), form: 'flimp' });
  const made = { ...empty, words: [{ id: 'w1', w: 'zorbly', m: 'Tired in a contented way.', g: 'tired', cls: 'adjective', ex: 'The old boatman was feeling zorbly.', ex2: 'We were zorbly after the walk.', gap: 'The old boatman was feeling ____.', form: 'zorbly', src: 'A Made-up Book' }], ask: [{ id: 'w2', w: 'flimp', g: 'side', cx: 'They saw the flimp of the ship.', why: 'It can also be used for people.', best: 0, senses: [sense('The side of a ship.', 'They saw the flimp of the ship.'), sense('A lazy person.', 'He is a flimp.')] }], done: Object.fromEntries(ids.map(i => [i, {}])), also: { e0: 'She was gleeful all day.' } };
  made.done[ids.find(i => i !== first && got().items[i].kind === 'photo')] = { n: 'One circle was too blurry to read. Add it again.' };
  set(W, made); await sync(); ok(await has('too blurry') && await has('more than one meaning') && await p.evaluate(() => window.__study.cardsFor('p1', 'magpie').length === 2), 'cards arrive; the unclear word waits'); await shot('5-ready');
  await act('start', '[data-mode="learn"]'); ok(await has('You guessed: tired') && await has('feeling zorbly') && await has('after the walk'), 'Learn shows her guess and the sentence she found'); await shot('6-learn');
  await act('next'); ok(await p.evaluate(() => window.__study.ses().opts.length === 4), 'four choices even with one word of her own');
  await p.evaluate(() => { const s = window.__study.ses(); document.querySelectorAll('[data-opt]')[s.opts.indexOf(s.queue[0].c.a)].click(); }); await act('next'); await act('subject', '.ghost');
  await act('start', '[data-mode="learn"]'); await act('next'); ok(await has('feeling ____'), 'the gap comes from her book'); await shot('7-gap'); await p.fill('#ans', 'Zorbly'); await p.press('#ans', 'Enter'); ok(await has('Correct'), 'typing the word is marked'); await act('next'); await act('subject', '.ghost');

  // own sentence and the book
  await act('maguse'); await p.fill('textarea.mine', 'I feel zorbly after swimming.'); await shot('8-use'); await act('magused'); ok(await has('Saved in your magpie book') && !(await p.$('[data-act="maguse"]')), 'her sentence is saved, and not asked for again this week');
  await act('magbook'); ok(await has('I feel zorbly after swimming.'), 'the magpie book shows it'); await shot('9-book'); await act('subject', '.back');

  // the parent chooses
  await act('subjects'); await act('subject', '[data-id="english"]'); await act('start', '[data-mode="learn"]'); await p.evaluate(() => { const S = window.__study, s = S.ses(); s.phase = 'quiz'; s.queue = [{ c: S.cardsFor('p1', 'english').find(c => c.id === 'e0.word'), first: true, asks: 0 }]; s.i = 0; s.opts = null; S.render(); }); await p.fill('#ans', 'gleeful'); await p.press('#ans', 'Enter'); ok(await has('You found it in: She was gleeful'), 'an English card shows the sentence she found'); await act('next'); await act('subject', '.back'); await act('subjects'); await act('who');
  await act('parent'); await p.fill('#pin2', '2468'); await act('unlock'); ok((await text()).includes('Magpie (1)'), 'the Parent page counts words to choose'); await act('ptab', '[data-id="magpie"]'); await shot('10-parent');
  await act('magpick1', '[data-n="1"]'); ok(await p.evaluate(() => window.__study.cardsFor('p1', 'magpie').some(c => c.id === 'w2.pick' && c.a === 'A lazy person.')), 'the chosen meaning becomes a card');
  await act('magedit', '[data-id="w1"]'); await p.fill('#medit', 'Happily tired.'); await act('magkeep'); ok(await p.evaluate(() => window.__study.cardsFor('p1', 'magpie').find(c => c.id === 'w1.pick').a === 'Happily tired.'), 'a meaning can be edited');
  await act('magdrop', '[data-id="w2"]'); await act('magdrop', '[data-id="w2"]'); ok(await p.evaluate(() => window.__study.cardsFor('p1', 'magpie').length === 2), 'a word can be removed');
  await p.evaluate(() => window.__study.syncNow()); await sync(); ok(got().rule.w2.drop && got().rule.w1.m === 'Happily tired.' && got().mine.w1.s.includes('swimming'), 'choices and sentences are sent');

  // another device's work, a damaged file, and a restart
  const o = got(); o.items.mz = { kind: 'typed', w: 'plonk', at: '2027-01-01', t: 5 }; set(C, o); await sync(); ok(await p.evaluate(() => !!window.__study.S().mag.p1.items.mz), 'words from another device are merged in');
  gh.files[W] = Buffer.from('{"words":[ha'); await sync(); await p.reload(); await p.waitForFunction(() => window.__study); ok(await p.evaluate(() => window.__study.cardsFor('p1', 'magpie').length === 2 && window.__study.cardsFor('p1', 'english').length === 10 && !window.__study.M().err), 'a damaged word file changes nothing');
  ok(await p.evaluate(() => { const m = window.__study.mergeMag, a = { items: { x: { t: 1, g: 'a' } } }, b = { items: { x: { t: 2, g: 'b' }, y: { t: 1 } }, rule: { q: { t: 1 } } }; return JSON.stringify(m(a, b).items.x) === JSON.stringify(m(b, a).items.x) && m(a, b).items.x.g === 'b' && !!m(a, b).rule.q; }), 'merging is the same in either order');
  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  await browser.close(); server.close();
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });
