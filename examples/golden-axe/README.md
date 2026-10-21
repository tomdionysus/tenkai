# Golden Axe

Golden Axe (Sega, 1989, arcade) rounds 1 and 2, rebuilt on Tenkai in the browser: the arcade's title, select, map,
game over, ending and sound test screens, the Wilderness and Turtle Village as Ax Battler, Gilius Thunderhead or
Tyris Flare, the enemies' waves and AI, and the Bad Brothers' boss fight, on Tenkai's fixed 60 Hz step like the
arcade board's. It is built from fan rips of the arcade's sprites and music and the Genesis version's sound
effects, not from the arcade program, so its numbers (speeds, reaches, damage, the enemy order) are chosen after
the arcade, not the arcade's own.

## The assets

Sega's sprites, music and sound effects are copyrighted; they are fan rips for private, local use and are not to
be published, packaged or deployed. `assets/` holds the rips: the backgrounds, the title, the font, `frames/` (the
character sheets cut a frame a file), `music/` and `sfx/`, with `SOURCES.txt` naming where every file came from, and
the cover art. `data/` holds the sprite sheet packed from the frames by `tools/build_atlases.py`, `font.png` and
`logo.png`.

Sources: sprites from The Spriters Resource (https://www.spriters-resource.com/arcade/goldenaxe/), the title
screen from the Arcade Database's MAME capture (https://adb.arcadeitalia.net/?mame=goldnaxe), music from KHInsider
(https://downloads.khinsider.com/game-soundtracks/album/golden-axe-system-16b-arcade), effects from The Sounds
Resource (https://sounds.spriters-resource.com/sega_genesis/goldenaxe/).

## Build and run

From this folder:

```
npm run build        # the page into dist/
npm start            # serves the page at http://127.0.0.1:8047/
npm test             # the specs
```

Open http://127.0.0.1:8047. Add `?round=2` to start at Turtle Village.

Every frame of the ripped character sheets is a PNG of its own in `assets/frames/<sheet>/NNN.png` (the screen pieces in
`assets/frames/ui/`). `tools/animations.json` lists each character's animations as frame numbers of its folder: `N`,
`[N, 'mirror']` for a frame drawn facing the other way, `[N, dx, dy]` to move it from where its feet put it.
`tools/build_atlases.py` packs every frame they use, and the screen pieces, into one picture, `data/sprites.png`;
`data/atlases.json` gives each frame's rectangle and its offset from the character's feet (or, standing and moving,
from under the shoulders), and each animation as a list of frame indexes. The characters' sheets are Tenkai `Sheet`s of packed
frames (`src/CharacterSheets.ts`). To change an animation, edit its
numbers and run the builder (a second; it needs Pillow and numpy):

```
cd examples/golden-axe
python3 -m venv .venv && .venv/bin/pip install pillow numpy
.venv/bin/python tools/build_atlases.py
```

It writes `data/sprites.png` and `data/atlases.json`, whose `version` the page fetches the sheet by.

Checks, from the repository root: `node_modules/.bin/tsc -p examples/golden-axe` (the types),
`npx tsx tools/smoke.ts` (every game loaded in headless Chrome) and
`npx tsx tools/frames/frames.ts check examples/golden-axe/frames/play.json` (a scripted play compared frame for
frame with `frames/play.baseline.json`, against the page served on 127.0.0.1:8047), the last two with `CHROME` set.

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

- Sound effects come from the Genesis version; no arcade rip exists. They are 37 numbered files; `src/Sound.ts`
  says which plays for which event, and the sound test plays them by number.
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

- `src/main.ts`: the entry point; `src/GoldenAxe.ts`: the GameEngine subclass, its key bindings and assets;
  `src/GameAssembly.ts`: the one composition root.
- `src/Flow.ts` and the screens, each a Tenkai mode: `TitleScreen`, `SelectScreen`, `PlayMode`, `MapScreen`,
  `GameOverScreen`, `EndingScreen`, `SoundTest`.
- A round: `src/StageFactory.ts` makes `Stage` (the order of a step) from `Floor`, Tenkai's `Camera`, `Waves`,
  `Arena` (the battlefield as its fighters see it), `Spawner` and `StageHud`.
- The characters: `Fighter`, `Player`, `Enemy`, `Thief`, `Pot`, `Alex`, `Villager`; `Sprite` is a character on
  screen, a Tenkai Entity whose sheet is anchored at the feet, made by `CharacterSheets`.
- `src/Fonts.ts` (four Tenkai BitmapFonts on one sheet), `src/Sound.ts` (effects and music on Tenkai's
  SoundManager, on the engine's audio context); the UI sheet's pieces and the HUD's pot are Tenkai PictureAtlases
  and the camera a Tenkai Camera.
- `data/stages.json`, `data/enemies.json`, `data/heroes.json`: the round layouts, the enemy types and variants, the
  three heroes' numbers and attacks; `src/types.ts`: their interfaces and the game's other shapes.
- `spec/`: the Vitest specs (Arena, Enemy, Fighter, Floor, Player, Spawner, Waves).
- `tools/build_atlases.py`: the atlas builder; `frames/play.json`: a scripted play for the headless check.
- `TODO/`: `ACTIVE.md` (what is open) and `COMPLETED.md` (what is done).

Tenkai provides the rest: the fixed 60 Hz step that game logic and animation run on; the keyboard with Golden
Axe's bindings and double-tap for running; the start screen that unlocks the audio; the screens as modes; the
stage's picture and the far parallax strip (both `BackgroundScene`s, the strip repeated across over the sky) with
the fighters depth-sorted by where they stand; the hit-stop as the world scene's `timeScale` set to 0 for a few
steps on each blow; the magic's earthquake (a `Shake`), the fonts (`BitmapFont`), the UI art (`PictureAtlas`), the
camera (`Camera`), the page's globals (`Page`).

## Layout

The folder follows the examples' standard layout (`docs/examples.md`):

- `package.json`: the scripts: `npm run build`, `npm start`, `npm test` where there are specs, and the data tools
- `index.html`: the page; it loads `dist/main.js`
- `src/`: the client on Tenkai, in TypeScript; `src/main.ts` is its entry
- `data/`: the converted assets the game loads, made by the tools from the original: tracked
- `assets/`: what the remake's authors made or gathered (the cover art, hand-cut pieces, rips): tracked
- `tools/`: the extraction, data and check tools
- `spec/`: the Vitest specs, run by `npm test` from this folder (`vitest.config.ts`)
- `frames/`: recorded frames the checks compare
- `TODO/`: `ACTIVE.md` (what is open) and `COMPLETED.md` (what is done)
- `dist/`: the built page (git-ignored)

## Credits

Golden Axe is © 1989 Sega. The sprites, music and effects are fan rips for private, local use and are not
distributed with Tenkai.
