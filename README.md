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

GitHub Pages serves the `main` branch, so a merge there is a release. Devices pick it up the next time the app is opened with a connection.

## The private store

```
cards/packs.json        who has which card packs
cards/<pack>.json       the packs it names
results/<person>.json   progress, written by the app and merged between devices
devices/<device>.json   written once, when a key is tested
```

A pack holds ready-made `cards`, or `words` that the app turns into cards: one entry per word, asked in two ways. The fields are listed above `expand()` in `index.html`. A subject can name several packs, and each shows as its own list.

The key is a fine-grained GitHub token for that one repository with Contents set to Read and write. The app refuses a store that is public.
