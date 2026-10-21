# Tenkai's plan

This folder is the engine's plan: what is done, what is open, and the decisions that hold. Each remake's plan is
its own, in its `TODO/` (`ACTIVE.md`: what it is, the rules that hold, where it stands, the open work in order,
open decisions; `COMPLETED.md`: what was done and learned). Nothing of a game's plan is kept here. What a game
gives the engine arrives in `lib/` with a spec and a doc page, and is recorded in `docs/`.

## The engine

| Phase | File | State |
|-------|------|-------|
| 0 | [00-make-it-run.md](00-make-it-run.md) | Done but for small fixes: the engine boots in a real browser; tests green |
| 1 | [01-tooling.md](01-tooling.md) | Partly: ESM done; Node engines field, types, Vitest, lint, CI to do |
| 2 | [02-api-modernisation.md](02-api-modernisation.md) | Partly: Web Audio done; promises, dependencies, mixins to do |
| 3 | [03-engine-core.md](03-engine-core.md) | Partly: fixed-step loop, input; camera, HiDPI, pointer events to do |
| 3a | [03a-animation-redesign.md](03a-animation-redesign.md) | Done: shared clips, game-controlled animation, fixed-step time |
| 3b | [03b-depth-sorted-tiles.md](03b-depth-sorted-tiles.md) | Done: tilesets with heights and solidity; characters sorted among scenery |
| 4 | [04-docs-and-release.md](04-docs-and-release.md) | Example games, real docs, 1.0 on npm with provenance |
| 5 | [05-rationalise-the-library.md](05-rationalise-the-library.md) | For a later pass: the symmetries under what the remakes bring in (messages, pictures cut from pictures, cameras and trails, hotspots, stepped things, layers, colour variants, modes and screens), and the patterns the games repeat |

The phases are ordered so each leaves the project working and releasable. Do them in order; within a phase, items
are in priority order.

## The games

| Game | Directory | In a line |
|---|---|---|
| Blood (DOS, 1997) | `examples/blood/TODO/` | The shareware remade as a Node server and a WebGL client, every mechanism from BLOOD.EXE, checked against the original run headless in js-dos on its own demos |
| Wreckers (Amiga, 1991) | `examples/wreckers/TODO/` | A three-player remake over a Node server, the page a client, the client as objects; fidelity closed |
| Dune II (Amiga, 1993) | `examples/duneii/TODO/` | A client/server remake from the original's code; the server mostly the original's, the client as objects; fidelity, then archive, then 1080p and multiplayer |
| Monkey Island 2 (1991) | `examples/monkey2/TODO/` | Generated JavaScript on exported data, plays to Woodtick, halfway onto Tenkai; records the engine's gaps |
| Golden Axe (arcade, 1989) | `examples/golden-axe/TODO/` | Rounds 1 and 2 as Ax, Gilius or Tyris; on Tenkai and as objects; fidelity by emulator assessed and parked |
| Myst (1993) | `examples/myst/TODO/` | Myst Island and D'ni; drove the point-and-click core; the Tenkai and objects passes still to do |
| Paradroid 90 (Amiga, 1990) | `examples/paradroid-90/TODO/` | On Tenkai as behaviour classes: one live ship for up to four players, drawn and heard as the original for every play checked, its data by name; archived as 1.0.0; what is unfinished in its ACTIVE |
| K240 (Amiga, 1994) | `examples/k240/TODO/` | Single player archived: the game on a Node server as its own classes, its random draws replayed day by day against the original's, every window set beside the original's shots, the page played in Node by the gates; next multiplayer (two decisions open) |
| 1945, Arkanoid, Tim the Enchanter | `examples/1945/TODO/`, `examples/arkanoid/TODO/`, `examples/tim-the-enchanter/TODO/` | The three example games; nothing open |

The remakes live in `examples/` in the standard layout (`docs/examples.md`), tracked by this repository except for
the originals' own files: each game's `original/` (disk images, the game as shipped), `build/` (what is extracted
or built from them), `reference/` (third-party sources kept for the formats) and `listings/` (disassemblies), and
the disk images of the games not yet started (`d-generation`, `laser-squad`, `megatraveller-2`,
`shadow-of-the-beast-2`), are git-ignored and must never be committed or published. The remakes' converted assets
(`data/`, `assets/`) are tracked, so a clone runs without the originals. The games' earlier histories as
repositories of their own, with the archive tags `1.0.0` and `original`, are git bundles outside the repository in
`../tenkai-subrepo-history/`. The Amiga reverse-engineering kit is `tools/amiga`; the Amiga games' tools refer to
it as `../amiga-tools` (`../../tools/amiga` from a game).

## Guiding decisions

- **The engine is the client's side, and a kit for the server's.** A game's rules run in the page, or on a Node
  server built from `tenkai/server` (`GameState`, `GameServer`, `TickClock`, `WebSocketServer` and the rest); the
  page is then a `GameClient`. The rules themselves are the game's own.
- **Mechanisms in, decisions out.** A game's generic mechanism moves into `lib/` with a spec and a doc page; the
  game keeps its data and its decisions. A wrapper around a Tenkai primitive is the game's, not Tenkai's.
- **Every game follows the standard shape** (`docs/shape.md`) and the standard layout (`docs/examples.md`).
- **Target platform:** evergreen browsers only; Node 24 LTS for tooling and servers.
- **Module format:** ESM only; any modern bundler, or a plain `<script type="module">`.
- **Language:** JavaScript, with JSDoc on every class; types from the JSDoc (`tsc --checkJs`, generated `.d.ts`)
  are open in phase 1.
- **Zero runtime dependencies.**
- **Small and readable over complete.** No physics engine, no ECS, no scope beyond what a remake asks for.
- **Breaking changes are fine before 1.0.**

## State

- The engine is 0.4.0 plus what the remakes have added since on `main` (untagged); 603 specs pass (`npx jasmine`;
  never `npm test`, which uploads coverage).
- `lib/` is one class a file, `docs/api/` a page for each exported one and `docs/README.md` the index;
  `lib/server/` and `docs/api/server.md` are the server kit.
- Eleven games in `examples/` in the standard layout, every one with a start screen; `node tools/smoke.mjs` loads
  them all headless and reports page errors.
- npm has 0.1.2; the Travis and Coveralls files are dead (no CI).

## Picking up

- The engine: cut a version for what `main` has over 0.4.0 when the next game pass lands; phase 5 when called for,
  bringing the merged forms back to the games.
- The games: each `TODO/ACTIVE.md` says where it stands and what is next.
- The habits that hold: every gate run and its whole output read before saying done; the game tried in a visible
  tab on a private port, never a live server; a commit per step; nothing published or pushed unasked.
