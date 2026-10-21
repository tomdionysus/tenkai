# Golden Axe

Golden Axe (Sega, 1989, arcade) rounds 1 and 2, rebuilt on Tenkai in the browser: the arcade's title, select, map,
game over, ending and sound test screens, the Wilderness and Turtle Village as Ax Battler, Gilius Thunderhead or
Tyris Flare, the enemies' waves and AI, and the Bad Brothers' boss fight, on Tenkai's fixed 60 Hz step like the
arcade board's. It is built from fan rips of the arcade's sprites and music and the Genesis version's sound
effects, not from the arcade program, so its numbers (speeds, reaches, damage, the enemy order) are chosen after
the arcade, not the arcade's own.

## The assets are copyrighted

Sega's sprites, music and sound effects are not to be committed, published, packaged or deployed. In this folder:

- `build/` holds the sprite atlases cut from the rips, `font.png` and `logo.png`. It is git-ignored (so are
  `.venv/`, `__pycache__/` and `dist/`), as `original/`, `reference/` and `listings/` would be if they were
  ever made. Ignored folders hold copyrighted material and must never be committed or published.
- `assets/` holds the rips themselves: the sheets, `music/` and `sfx/`, each folder with a `SOURCES.txt` naming
  where every file came from. It is copyrighted too and must never be committed or published either. As of
  2026-10-21 it is not on the ignore list; it has to be before this folder is committed.

Sources: sprites from The Spriters Resource (https://www.spriters-resource.com/arcade/goldenaxe/), the title
screen from the Arcade Database's MAME capture (https://adb.arcadeitalia.net/?mame=goldnaxe), music from KHInsider
(https://downloads.khinsider.com/game-soundtracks/album/golden-axe-system-16b-arcade), effects from The Sounds
Resource (https://sounds.spriters-resource.com/sega_genesis/goldenaxe/).

## Build and run

From this folder:

```
npm start                                         # builds and serves the page at http://127.0.0.1:8047/ (from this folder)
```

Open http://localhost:8047. Add `?round=2` to start at Turtle Village.

The sprite atlases in `build/` are generated from the ripped sheets in `assets/` by `tools/build_atlases.py`, which
cuts each sheet's irregularly placed frames (some on a magenta background with text labels) into one regular grid
per character, one row an animation, one column a frame, every frame anchored on its feet or, for standing and
walking, under the shoulders; the walk rows' loop-closing frames are left out. It needs Pillow, numpy and scipy:

```
cd examples/golden-axe
python3 -m venv .venv && .venv/bin/pip install pillow numpy scipy
.venv/bin/python tools/build_atlases.py
```

It writes `data/<character>.png` and `data/atlases.json`, whose `version` the page fetches the sheets by.

Checks: `npm test` from this folder runs the specs.
inside the folder; `node tools/smoke.mjs` (every game loaded in headless Chrome); `frames/play.json` played headless
by `tools/frames/live.mjs` against a static server of the folder (`python3 -m http.server 8057`).

## Controls

| Key | Action |
|-----|--------|
| Arrows | Move (double-tap left or right to run) |
| Z or A | Attack (three-hit combo; while running, a shoulder charge; in the air, a downward thrust) |
| X or S | Jump (hold jump and press attack for a backward slash) |
| C or D | Magic (uses every pot; more pots, more damage) |
| Enter or Space | Start / skip |
| M | Mute |
| T (title screen) | Sound test |

## What is in it

- The arcade title screen (logo and all) alternating with a controls page, player select with the arcade
  countdown, round banners, the map screen, game over and an ending.
- Round 1, Wilderness: Alex's dying words, waves of Heninger and Longmoan, blue thieves with magic pots, and the
  Bad Brothers boss fight with their escorts.
- Round 2, Turtle Village: the drop from the cliff onto the turtle's shell, panicking villagers, a thief, and
  Strobayas with a Skeleton at the end.
- The three heroes: walking in depth, running, the three-hit combo, the run attack, jump and jump attack, back
  attack, magic, knockdowns, lives and continues of the round.
- Enemy AI that flanks, takes turns attacking, chains combos when they land, charges and leaps in.
- The arcade soundtrack per screen and round, with the boss theme for boss fights.

## Where it differs from the arcade

- Sound effects come from the Genesis version; no arcade rip exists. They are 37 unnamed files, mapped to game
  events from their spectrograms, not by ear. Check them in the sound test and change the numbers in `src/Sound.js`.
- All three heroes play with the same moves and their own sheets; their speeds, blows and magic differ as the
  arcade's do, by numbers in `data/heroes.json` rather than the arcade's own.
- Magic has no graphics in the ripped sheets, so every hero's is shown as an earthquake and flash.
- Bizarrian mounts (Chicken Leg, dragons) are left out; Storchinaya and Lemanaya are played by Strobaya.
- Enemy palette variants (dark green, purple, red) differ in strength only: the sheets have one palette.
- No bonus stage between rounds, no grabs and throws, and no second player.
- Enemy placement follows the StrategyWiki walkthrough, which describes the home versions; the arcade differs a
  little.

## How it is built

One class a file, each given what it uses:

- `src/main.js`: the entry point; `src/GoldenAxe.js`: the GameEngine subclass, its key bindings and assets;
  `src/GameAssembly.js`: the one composition root.
- `src/Flow.js` and the screens, each a Tenkai mode: `TitleScreen`, `SelectScreen`, `PlayMode`, `MapScreen`,
  `GameOverScreen`, `EndingScreen`, `SoundTest`.
- A round: `src/StageFactory.js` makes `Stage` (the order of a step) from `Floor`, Tenkai's `Camera`, `Waves`,
  `Arena` (the battlefield as its fighters see it), `Spawner` and `StageHud`.
- The characters: `Fighter`, `Player`, `Enemy`, `Thief`, `Pot`, `Alex`, `Villager`; `Sprite` is a character on
  screen, a Tenkai Entity whose sheet is anchored at the feet, made by `CharacterSheets`.
- `src/Fonts.js` (four Tenkai BitmapFonts on one sheet), `src/Sound.js` (effects and music on Tenkai's
  SoundManager); the UI sheet's pieces are a Tenkai PictureAtlas and the camera a Tenkai Camera.
- `data/stages.json`, `data/enemies.json`, `data/heroes.json`: the round layouts, the enemy types and variants, the
  three heroes' numbers and attacks.
- `spec/`: the Jasmine specs (Arena, Enemy, Fighter, Floor, Player, Spawner, Waves).
- `tools/build_atlases.py`: the atlas builder; `frames/play.json`: a scripted play for the headless check.
- `TODO/`: the plan (`ACTIVE.md`) and the record of what was done and found (`COMPLETED.md`).

Tenkai provides the rest: the fixed 60 Hz step that game logic and animation run on; the keyboard with Golden
Axe's bindings and double-tap for running; depth sorting of the fighters by where they stand; the hit-stop as the
world scene's `timeScale` set to 0 for a few steps on each blow; the far parallax strip (a `BackgroundScene`
repeated across over the sky), the magic's earthquake (a `Shake`), the fonts (`BitmapFont`), the UI art
(`PictureAtlas`), the camera (`Camera`), the page's globals (`Page`).

## Layout

The folder follows the examples' standard layout (`docs/examples.md`):

- `package.json`: the scripts: `npm run build`, `npm start`, `npm test` where there are specs, and the data tools
- `index.html`: the page; it loads `dist/main.js`
- `src/`: the client on Tenkai; `src/main.js` is its entry
- `data/`: the converted assets the game loads, made by the tools from the original: tracked
- `assets/`: what the remake's authors made or gathered (the cover art, hand-cut pieces, rips): tracked
- `tools/`: the extraction, data and check tools
- `spec/`: the jasmine specs, run by `npm test` from this folder
- `frames/`: recorded frames the checks compare
- `TODO/`: `ACTIVE.md` (where it stands, what is open) and `COMPLETED.md` (what was done and learned)
- `dist/`: the built page (git-ignored)

## Credits

Golden Axe is © 1989 Sega. The sprites, music and effects are fan rips for private, local use and are not
distributed with Tenkai.
