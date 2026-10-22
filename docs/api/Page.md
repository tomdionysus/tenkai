# Page

`lib/Page.ts`

The page's globals as one object a game is given: the window and document (for listeners, local storage and
full screen), the clock, a random number, the page reloaded, its address, a JSON file or an image loaded by
path, and a file saved or picked by the player. A game's parts take a `Page`, never the globals, so each can be
built in a spec with a stand-in that has a fixed clock and random.

```js
import { Page } from 'tenkai'

const page = new Page({ window })
const units = await page.json('data/units.json')
const tiles = await page.image('data/tiles.png')
const original = /[?&]original\b/.test(page.search)
```

| Member | |
|---|---|
| `window`, `document` | the page's |
| `now()` | milliseconds, the page's performance clock |
| `seconds()` | the same in seconds |
| `random(a, b)` | a whole number from a to b, both in |
| `fraction()` | a fraction from 0 up to but not including 1, for a game's parts to be given instead of the global |
| `reload()` | the page reloaded |
| `hostname`, `search` | the page's host name and query string |
| `json(path)` | a JSON file by path, parsed; rejects with the path and status when it cannot be read |
| `bytes(path)` | a file by path as a `Uint8Array` (a picture for `PNG.decode`, a game's own binary data); rejects as `json` does |
| `image(path)` | an image by path, loaded |
| `stored(key, fallback)` | a value kept in the browser's storage under a key (as JSON), or the fallback (default null) when there is none or storage is refused: a setting, a high score, a map being edited |
| `store(key, value)` | keeps a value there, or removes it with `undefined`; whether it was kept |
| `download(name, data, type)` | `data` (written as JSON, or a string as it is) offered to the player as a file to save, named `name`: a saved game |
| `pickJson()` | the browser's file picker for a JSON file: resolves with what it holds, rejects when it is not JSON; a picker closed without a choice never settles |

A game's own page class may extend it with what its page has (a key its settings are kept under, its server's
address).
