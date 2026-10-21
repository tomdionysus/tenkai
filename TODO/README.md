# Tenkai 2026 Update Plan

Tenkai was last worked on seriously in mid-2020 (dependency bump in Sep 2022).
This folder holds the plan to bring it up to a 2026 baseline: make it actually
run, move it onto current tooling, modernise the API, then fill in the engine
features a small game needs.

The phases are ordered so each one leaves the project in a working, releasable
state. Do them in order; within a phase, items are roughly in priority order.

| Phase | File | Outcome |
|-------|------|---------|
| 0 | [00-make-it-run.md](00-make-it-run.md) | Done but for small fixes: engine boots in a real browser; tests green |
| 1 | [01-tooling.md](01-tooling.md) | Partly: ESM done; Node engines field, types, Vitest, lint, CI to do |
| 2 | [02-api-modernisation.md](02-api-modernisation.md) | Partly: Web Audio done; promises, dependencies, mixins to do |
| 3 | [03-engine-core.md](03-engine-core.md) | Partly: fixed-step loop, input; camera, HiDPI, pointer events to do |
| 3a | [03a-animation-redesign.md](03a-animation-redesign.md) | Done: shared clips, game-controlled animation, fixed-step time |
| 3b | [03b-depth-sorted-tiles.md](03b-depth-sorted-tiles.md) | Done: tilesets with heights and solidity; characters sorted among scenery |
| 4 | [04-docs-and-release.md](04-docs-and-release.md) | Example games, real docs, 1.0 on npm with provenance |
| 5 | [05-rationalise-the-library.md](05-rationalise-the-library.md) | Noted 2026-10-14, for a later pass: what the remakes bring in keeps resembling what is there (messages, pictures cut from pictures, cameras and trails, hotspots, stepped things, layers, colour variants, modes and screens); the symmetries under them, and the patterns the games repeat |

## The games

Each game has its own `TODO/` folder in its own directory, with `ACTIVE.md` (what it is, the rules that hold, where
it stands, the open work in order, open decisions) and `COMPLETED.md` (the record of what was done and learned).
The games' workflows are their own: their gates, servers, ports and records live with them, and nothing of a
game's plan is kept here. What a game gives the engine arrives in `lib/` with specs and docs, and is recorded in
the game's plans and in `docs/`.

| Game | Directory | In a line |
|---|---|---|
| Blood (DOS, 1997) | `examples/blood/TODO/` | The shareware remade as a Node server and a WebGL client, every mechanism from BLOOD.EXE, checked against the original run headless in js-dos on its own demos |
| Wreckers (Amiga, 1991) | `examples/wreckers/TODO/` | A three-player remake over a Node server, the page a client on Tenkai 0.4.0, the client as objects; fidelity closed |
| Dune II (Amiga, 1993) | `examples/duneii/TODO/` | A client/server remake from the original's code; the server mostly the original's, the client as objects; fidelity, then archive, then 1080p and multiplayer |
| Monkey Island 2 (1991) | `examples/monkey2/TODO/` | Generated JavaScript on exported data, plays to Woodtick, halfway onto Tenkai; records the engine's gaps |
| Golden Axe (arcade, 1989) | `examples/golden-axe/TODO/` | Rounds 1 and 2 as Ax, Gilius or Tyris; on Tenkai and as objects (four passes, 2026-10-14); fidelity by emulator assessed and parked |
| Myst (1993) | `examples/myst/TODO/` | Myst Island and D'ni from the user's own copy; drove the point-and-click core; stock taken, the Tenkai and objects passes still to do |
| Paradroid 90 (Amiga, 1990) | `examples/paradroid-90/TODO/` | Rewritten on Tenkai as behaviour classes: one live ship for up to four players, drawn and heard as the original for every play checked, its data by name; archived as 1.0.0 (2026-10-18), bug fixes since; left for a while, what is unfinished in its ACTIVE |
| K240 (Amiga, 1994) | `examples/k240/TODO/` | Single player archived 2026-10-19: the game on a Node server as its own classes, its random draws replayed day by day against the original's, every window set beside the original's shots, the page played in Node by the gates; next multiplayer (two decisions open) |
| 1945, Arkanoid, Tim the Enchanter | `examples/1945/TODO/`, `examples/arkanoid/TODO/`, `examples/tim-the-enchanter/TODO/` | The three example games; nothing open |

The remakes live in `examples/`, tracked by this repository except for the originals' own files: each game's
`original/` (disk images, the game as shipped), `build/` (what is extracted or built from them), `reference/`
(third-party sources kept for the formats) and `listings/` (disassemblies), and the disk images of the games not
yet started (`d-generation`, `laser-squad`, `megatraveller-2`, `shadow-of-the-beast-2`), are git-ignored and must
never be committed or published. The remakes' own converted assets (the pictures, sounds and data their tools
make from the originals: `remake/data/`, Golden Axe's `assets/`, Blood's `data/`) are tracked, so a clone runs
without the originals. Until 2026-10-21 the games were nested git repositories of their own under
`local/`; their histories, with the archive tags `1.0.0` and `original` the rows above mention, are kept as git
bundles outside the repository in `../tenkai-subrepo-history/`. The reverse-engineering kit the Amiga games' tools refer to as `../amiga-tools` (from their days under `local/`) is
`tools/amiga` in this repository (`../../tools/amiga` from a game); the tools' paths were not changed.

## Guiding decisions

- **Client side only (2026-10-12).** Tenkai is a client-side framework. A game's server is the game's own code;
  Tenkai may be imported there as a library, but owns no server machinery.
- **Mechanisms in, decisions out.** A game's generic mechanism moves into `lib/` with a spec and a doc page; the
  game keeps its data and its decisions. A wrapper around a Tenkai primitive is the game's, not Tenkai's.
- **Target platform:** evergreen browsers only. No IE-era fallbacks
  (`attachEvent`, `DOMMouseScroll`, `mousewheel`). Node 24 LTS for tooling.
- **Module format:** ESM only. Browserify is gone from the story; consumers use
  Vite or any modern bundler, or a plain `<script type="module">`.
- **Language:** stay in JavaScript, but make the existing JSDoc load-bearing by
  type-checking it with `tsc --checkJs` and shipping generated `.d.ts` files.
  This keeps the code style and docs while giving users types. (Open question:
  a straight TypeScript port is also cheap at ~1,700 lines. Decide before
  Phase 2, since Phase 2 touches every file anyway.)
- **Zero runtime dependencies.** Everything currently pulled in (`async`,
  `moment`, `uuid`, `sprintf-js`) is either unused or replaced by the platform.
- **Small and readable over complete.** Phaser, Kaplay and PixiJS exist. The
  reason for Tenkai to exist is being an engine you can read in an afternoon.
  Resist scope creep (no physics engine, no ECS, no WebGL renderer in 1.0).
- **Breaking changes are fine.** Nothing meaningful depends on 0.1.2 on npm.
  Phase 2 is a deliberate clean break; ship it as 1.0.

## State (2026-10-15)

- The engine is 0.4.0 (tags v0.1.0 to v0.4.0 on the remote), with what the Wreckers and Golden Axe passes
  added since (FrameClock, Ticker, Page files and fraction, Screen `shown` and `through`, the camera glide,
  `Palette.map`, BitmapFont origin and pitch, the repeating strip, PictureAtlas, Camera, `Util.along`) on `main`
  ahead of the remote and untagged; 510 specs pass (Jasmine, `npx jasmine`; never `npm test`, which uploads
  coverage).
- Three example games in `examples/` (1945, Arkanoid, Tim the Enchanter) and the games above, all with the
  `StartScreen`; `node tools/smoke.mjs <dir>` loads every one headless and reports page errors.
- `lib/` is 62 classes; `docs/api/` has a page for each exported one and `docs/README.md` the index.
- Still true from 2026-10-09: npm has 0.1.2; the Travis and Coveralls files are dead (no CI); the runtime
  dependencies `async`, `moment`, `sprintf-js` and `uuid` were removed on 2026-10-12: Tenkai has none.

## Picking up

- The engine: cut a version for what `main` has over 0.4.0 when the next game pass lands; phase 5 (the
  rationalising pass) when the user calls it, bringing the merged forms back to the games.
- The games: each `TODO/ACTIVE.md` says where it stands and what is next. Myst has the Tenkai and objects passes to do; Golden Axe's
  emulator route is parked on a ROM set; Wreckers' next is its server classes as objects; Dune II's is its
  fidelity list; Monkey Island 2 is as it was on 2026-10-10.
- The habits that hold: every gate run and its whole output read before saying done; the game tried in the
  user's visible tab on a private port, never the user's live servers; a commit per step; nothing published or
  pushed unasked.
