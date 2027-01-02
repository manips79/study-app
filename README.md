# study-app

A practice app that opens from an icon on an iPad. It teaches each card once, then asks for every answer and marks it straight away, with cards returning at growing intervals.

This repository is public and holds only the app. Cards, people and results live in a separate private repository, which each device reaches with its own key. Never commit cards, names, results or keys here.

| File | What it is |
|---|---|
| `index.html` | The whole app, including sync |
| `sw.js` | Keeps the app available with no internet. If a file listed in it changes (other than `index.html`), raise the number in `CACHE` |
| `manifest.webmanifest`, `icons/` | The Home Screen icon |
| `fonts/` | Fredoka and Lexend, under the SIL Open Font License |
| `tests/words.test.js` | Typed answers, French and word lists with made-up words: `node tests/words.test.js` |
| `tests/sync.test.js` | Sync and offline test with made-up cards: `node tests/sync.test.js` |
| `tests/home.test.js` | The home screen, each day's plan, hiding subjects and dated courses: `node tests/home.test.js` |
| `tests/look.test.js` | The squish look, stickers and going back to plain: `node tests/look.test.js` |
| `tests/sessions.test.js` | Maths, violin, music theory and golf sessions, photos, recordings and sending, with made-up work: `node tests/sessions.test.js` |
| `tests/magpie.test.js` | Collecting words by photograph, with made-up words: `node tests/magpie.test.js` |

Magpie lets a person photograph a page, circle a word and get a card for it. The photograph stays on the device and is never saved: only a crop round each circle is sent, to the private store. Magpie appears for a person once `magpie/<person>/words.json` exists there.

A profile opens in its own look, set for each person under Parent, Settings: `squish` (soft characters, confetti and stickers) or `plain`. The first screen and Parent are always plain. The characters are original drawings in `drawSheet()`; do not add anyone else's. Quotes come from the private store.

Sessions are longer pieces of work made for one day. In maths the questions are on the screen, the working goes on a printed sheet, and each page is photographed at the end. In violin a practice list is tapped through, and parts can be recorded. Music theory is tapped and typed, with a sheet only for what is written on a stave. Golf is a list to tick off, with a score for each game. Start session and End session time the work, and Parent, Sessions adds up time, areas covered and answers right. Photographs and recordings wait on the device until Send is tapped, then go only to the private store. The app marks typed and tapped answers; it never shows anyone's comments on written work. The files are described above `SIDX` in `index.html`.

GitHub Pages serves the `main` branch, so a merge there is a release. Devices pick it up the next time the app is opened with a connection.

## The private store

```
cards/packs.json        who has which card packs
cards/<pack>.json       the packs it names
results/<person>.json   progress, written by the app and merged between devices
fun/quotes.json         short quotes shown when a subject or a day is finished
devices/<device>.json   written once, when a key is tested
sessions/<person>/<id>/ one session: its questions, sheet, answers, photographs and recordings
magpie/<person>/        a person's own words: what they collected, crops waiting to be read, and the cards made from them
```

A pack holds ready-made `cards`, or `words` that the app turns into cards: one entry per word, asked in two ways. The fields are listed above `expand()` in `index.html`. A subject can name several packs, and each shows as its own list.

The key is a fine-grained GitHub token for that one repository with Contents set to Read and write. The app refuses a store that is public.
