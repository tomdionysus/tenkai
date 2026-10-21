# Briefing for helpers building the client's windows

Read `notes/HELPERS.md` first (the rules you must keep: no grep/cat in Bash, use basemind and Read; never publish;
no emoji; do not commit; no 68000 addresses in `remake/`). Then `notes/screens.md` (every window of the original:
layout, texts, buttons, what they do) and this file.

## How the remake is built

- The game runs on the server (`remake/game/`, `remake/server.mjs`); the page (`remake/client/`) is a client: it
  draws the state the server sends (`remake/game/WorldView.js` makes it: read it to know every field) and sends
  orders (`remake/game/Orders.js`: every order the server knows, `{ type, ... }`).
- Each window is a class in `remake/client/windows/`, extending `GameWindow` (`remake/client/GameWindow.js`): a
  modal Tenkai Screen with its own 320 x 200 surface, laid out from its descriptor in `remake/data/screens.json`
  (`windows.<name>`: title, body and bar frames, icon buttons). Read `EngineeringWindow.js`, `FundsWindow.js`,
  `DemolishWindow.js` and `MessageWindow.js` as examples. What a window does:
  - `openWith(options)` (what it is about: `{ building }`, `{ ship }`...) then `this.show()`;
  - `acts()` returns `{ icon: () => ... }` for its bar's buttons (EXIT, 10, closes by default);
  - `content(surface)` draws the body: `this.gui.blocks.draw(surface, '<textBlock>', values)` runs one of the
    original's text blocks (screens.json `textBlocks`, `remake/client/TextBlock.js`) with its values (param1..6,
    rows[i], ...); `this.write(text, x, y, { colour, centre, wrap })` and `this.number(n, x, y, digits)` draw text in
    the window's colours (a colour number 0-15 as the original's; 7 yellow, 11 green, 12 white);
    `this.gui.art.bar(surface, x, y, steps, colour)` the bar gauges; `this.gui.art.button(...)`;
    `this.gui.pictures.draw/place(surface, name, x, y, { map: this.gui.art.upWindow })` pictures (in a window a
    picture's colours 0-15 go up 16: pass that map);
  - `press(x, y)` a left press in the body (not on a button), `right(x, y)` a right press (the lists' other
    direction), `key(code)` a key (KeyboardEvent code);
  - `this.state` the server's view; `this.session.act({ type, ... })` an order; `this.gui.say(textNumber)` the
    message line; `this.gui.pick(promptTextNumber, (slot) => ...)` opens the belt map for the player to click an
    asteroid (closing your window if it should not stay: reopen it in the callback); `this.gui.effect(n)` and
    `this.gui.speech(n)` sounds; `this.text(n)` a text by number (`remake/data/texts.json`, numbered from 1).
  - Full screens (Sci-Tek, the spy map, intelligence) extend `FullScreen` (`remake/client/FullScreen.js`; see
    `SetupScreen.js`, `AlienChoiceScreen.js`, `BeltMap.js`): `content(surface)`, `press(x, y, right)`, `open()`,
    `close()`.
- Register nothing yourself: do not edit `windows/index.js`, `screens/index.js` or `ClientAssembly.js` (several
  helpers work at once). Report the lines to add (`name: (gui) => new XWindow({ gui })`).
- If a window needs something from the server that the view or the orders lack, add it with small, separate edits
  to `WorldView.js` or `Orders.js` (Edit tool, unique strings; others may edit the same files) and keep the
  server's specs passing (`npx jasmine --config=spec/support/jasmine.json` from `local/k240`). Say what you changed.

## Checking your windows against the original

- `node tools/checks/look-window.mjs <out.png> <window> '<options json>' '<script json>' [frames]` draws your
  window over a game's view in Node, from the original's own starting seed (scenario 1): the script is orders run
  first (`"$home"` is the first colony's slot; `{ "type": "run", "frames": n }` runs time). Options:
  `{"building": <type number>}` picks a building of that kind on the watched asteroid. Read the PNG with the Read
  tool and set it beside the original's shot in `build/screens/` (`ui-NN-*.png`, `w_*.png`, `info*.png`; the
  list is at the end of notes/screens.md). The game's buildings need the construction fund set and time: e.g. a
  script `[{"type":"fund","fund":"CONSTRUCTION","amount":300000},{"type":"build","slot":"$home","name":"COMMAND
  CENTRE","row":14,"column":8},{"type":"run","frames":4000}]`.
- Do not use the browser (the lead tries the page in the visible tab).
- To build the page bundle (to check it compiles): `npx esbuild remake/client/main.js --bundle --format=esm
  --outfile=build/check-<you>.js` (not remake/out). Lint: `npx standard <your files>` from `local/k240`.

## When you finish

Answer with: the windows done (file and class), the registration lines, any server change, what differs from the
original still, and anything you could not do.
