# Shadow of the Beast II on Tenkai: active plan

Shadow of the Beast II (Psygnosis, 1990; developed by Reflections): Aarbron, the beast-man, crosses Karamoon to save
his sister from Zelek and the Beast Lord Maletoth. The remake is the whole game (every place, the creatures and
people, talking, items, the intro, the title, the pictures between places, the game over, the ending, the music and
effects), single player, in the browser alone.

Rules that hold for all of it:

- **A Tenkai game.** The game is scenes, entities, sheets, palettes, screens and modes, in the standard shape
  (`docs/shape.md`): `src/main.ts`, `src/ClientAssembly.ts` the composition root, `src/Beast.ts` the engine, a Mode
  per screen and `Flow` between them. No model of the Amiga's memory, no addresses, no hexadecimal, no bytecode of
  the original's run at play: every rule is a TypeScript class or a readable data file in decimal with named fields.
- **Reimplemented from the original, and the player should not notice.** The rules and numbers come from the
  original's own 68000 code and data (disassembled with `tools/amiga/native/dasm`, run in the Amiga kit's emulator).
  The checks are frame-for-frame traces of the original (`build/helpers/ctrace.py`, from the save states in
  `build/states/`) against the remake's: the camera, the hero, his energy, and every creature's place and picture.
- **Single player, no server.** Node runs only the tools and the checks.
- **The original's disks stay out of the repository** (`original/`, `build/`, `listings/` are git-ignored); `data/`
  (written by the tools from the disks) is tracked so a clone runs without them.
- **Tools are TypeScript or C**, never new Python. The existing Python tools (`export.py`, `places.py`, `sound.py`,
  `background.py`, `files.py`, `runonce.py`, `beast.py`) run only when unavoidable; the kit's emulator only through
  `build/helpers/py.sh`, briefly.
- Docs and comments describe the present only.

## The rewrite: from the original's memory to Tenkai's parts

The game plays in full, but the creatures, the sprite object, the people's talk, the places' triggers, the copper's
colours and the intro run as the original runs them: its scripts and tables loaded into a `Ram` that keeps its memory
layout, interpreted at play, with 332 routines keyed by address reading that memory. The rewrite replaces all of it
with Tenkai's parts, one part at a time, the game playable and checked at every commit. What each thing becomes:

| The original's | Now | Becomes |
|---|---|---|
| its memory (`Ram`, `data/program.bin`, `data/start.bin`, `data/creatures/*.bin`, `data/objects/common.bin`) | read and written by address | gone: the game's state is typed fields on `Game` (score, money, what is done), `Hero`, `World` (the camera, the walls, the tune), the place's entities |
| a creature slot (60 bytes) and its script (bytecode) and routines (by address) | `Creature` over the `Ram`, `Creatures.run` interpreting, `<Place>Routines` | one `Entity` class per creature kind (`Flyer`, `Jumper`, `Swarm`, `Giant`, `Gate`, `Lift`, `Zelek`, ...): its animation as clips on an `IndexedSheet` (frames and the frames each shows), its behaviour a state machine in `update()`, what the routines did as methods; a `Creatures` roster running them in the original's slot order |
| a group table (triggers, colours, 60-byte definitions) | read from the `Ram` by the spawner | `data/creatures/<place>.json`: named groups, camera triggers, playfield 2's colours, the creatures by kind and place in decimal; `Spawner` over it |
| the frames (planes and masks, by address) | `data/creatures/<place>.png` with an atlas by address | the same picture, the atlas by kind and frame name |
| kill flags (bytes at an address) | `killed` by number | `Game.killed`, a set of named creatures; a creature once killed is not spawned again |
| the sprite object (its record, scripts, definitions, the items' table) | `SpriteObject` over the `Ram`, `ObjectRoutines` | `Thing` entities (the items lying about, the thrown weapons, the few creatures drawn as sprites) with their behaviours as classes; `data/things.json` |
| the hero's bytes ($344 to $3CA) | `Hero` fields copied to the `Ram` every frame (`PlayMode.toRam`) | `Hero` fields alone; what reads them is given the hero |
| the places' triggers and walls (camera comparisons by address) | `PlaceTriggers` with hex constants | `data/places/<place>/triggers.json` (camera x, y ranges, what happens: a tune, a wall, the hero's priority) and a `Triggers` class |
| the copper lists (colour words by address) | `Copper` over the `Ram` | `Colours`: the place's palettes by row as `PaletteRegion`s, the hero's, the group's and the object's colours as arrays |
| the messages, the people's words and answers (strings by address) | `Talk` reading the `Ram`, `TalkRoutines` by address | `data/talk/<place>.json` (messages, questions, each person's words and answers) and `Talk`, the answers' effects as named methods |
| the intro's script (words from the first stage) | `IntroMode` interpreting it over a `Ram` | `data/intro/intro.json`: a timeline of named steps (a picture, an animation, a fade, a wait, a sound) played by `IntroMode` with the animations as entities |
| the screen (playfields and sprites by band of rows) | `PlayMode.compose` by BPLCON2 | an `IndexedScene` of layers: the landscape, the foreground as an `IndexedTileMap`, the creatures, the hero, the things and the missiles as entities, drawn in the order the original's priorities give |
| the panel and the text window | drawn into the frame | an `IndexedScreen` over the play scene |

The check for every stage is the same: the original's traces (`build/helpers/ctrace.py` from a state, walking a
scripted way) against the remake's (`build/helpers/rtrace.ts`, `rrun.sh`, `compare.ts`, which record the remake's
creatures by slot, position and frame), the frames tool's baselines (`tools/frames/frames.ts check`), the type-check
and `npm test`.

### Stages, in order

Each stage is a commit or a few; after each the game plays in full.

- [x] **0. Listings for the writers.** `tools/listings.ts` writes, from the data files as they are, every place's
      creature scripts as readable listings (`build/listings/creatures/<place>.txt`: each group, each creature, its
      script decoded command by command with the frames named by their place in the picture, the routines marked and
      where they send the script), the sprite object's scripts and definitions, the talk's messages and words, and the
      intro's script. These are the source the stages below are written from, beside the notes and the 68000 code.
- [x] **1. Spawning as data.** `tools/creatures.ts` writes `data/creatures/<place>.json` (groups, triggers, colours,
      creatures by kind, frames, spawn definitions and the sprite object's definitions by name, the names from
      `tools/creature-names.ts`) in decimal; `Creatures` spawns from it. A kind not yet a class still runs as the
      original's script, from the addresses kept under `legacy`.
- [ ] **2. The creatures as classes, place by place.** A kind is a class over `src/creatures/Kind.ts`: its life, its
      death and its touch as generators (one yield a frame, the counters A and B kept as the scripts keep them),
      seeing the world through `src/creatures/World.ts` (the hero, the walls, the sprite object, the flags of
      `src/Variables.ts`, the map and the ground by column and row, the colours), which `src/RamWorld.ts` serves from
      the original's memory until stage 9. Done: the lake (`Flyer`, `Boatman`), the plains, their east and the pit
      (fourteen kinds, `src/creatures/plains/`), Karamoon (27 kinds, `src/creatures/karamoon/`; only its group 4,
      the lurkers and the spores, is reached by a trace, the rest is from the listing and the routines), the crags
      and the hall (39 kinds, `src/creatures/crags/`; the climbers and the hall's people reached by a trace); the
      brief for a place's writer is `build/helpers/KINDS-BRIEF.md`. Left, in order: the goblins' caves (23
      scripts, 55 routines), Barloom's (34, 85), the keep (1). Each place checked against the
      original's traces (`build/rt/orig-*.json`) in Node (`replay.ts`) and in the browser (`rrun.sh`); a trace from
      a state whose slots are mid-script can no longer be replayed by classes, so such traces are joined to the
      walk from `go600` that reaches them (`orig-kl-man.json`). Where a kind sends the sprite object's script on, it
      writes the address into `world.thing.script` until stage 3 gives the object's scripts names
      (`Ogre.THING_FALLEN`, `Priest`); where one gives a creature a talk or offer list (the crags' freed prisoner),
      it writes the list's address into `c.talk` / `c.offers` until stage 4 names them.
- [ ] **3. The sprite object and the arms**: the things lying about, the items, the thrown weapons, the missiles, as
      entities with their behaviours; the items' table as data.
- [ ] **4. Talking**: the messages and the people's words and answers as data; `Talk` without the `Ram`.
- [ ] **5. The places' triggers, the walls, the tune cues, the hero's priority** as data and a `Triggers` class;
      `Hero` without the `Ram` bridge.
- [ ] **6. The colours**: `Copper` becomes `Colours` over the place's palette data.
- [ ] **7. The intro** as a timeline with entities; the title and the pictures between places checked the same way.
- [ ] **8. The screen as a scene tree**: layers and entities in an `IndexedScene`, the panel and the text window as
      an `IndexedScreen`; `PlayMode` thin.
- [ ] **9. The memory gone**: `Ram`, `program.bin`, `start.bin`, the `.bin` regions, every address and hex constant
      out of `src/`; `data/` only pictures, sound and decimal JSON; the notes keep the original's addresses as the
      reference they are; `README.md` and `docs/examples.md` updated.

## Open from before the rewrite, to take up as each stage reaches them

### Checking against the original where it could not be checked

- [ ] The kit's emulator (`build/helpers/ctrace.py`) stops at Karamoon's way into the crags (camera 15184, the
      exit's own trigger: the place change hangs on something the kit does not run) and crashes in Barloom's
      (`place-p4`, a state forced from the crags with the camera left where the crags had it): make the place change
      work in the kit, reach Barloom's by play, and trace it before its creatures are written as classes
      (`build/helpers/EMU-BRIEF.md`); then the crags' sitting man and the creature above him (Karamoon's group 1,
      triggers at camera x 14432) into the crags.
- [ ] The frames `tools/creatures.ts` finds through routines that send another slot on: Karamoon's $3B584, the
      goblins' $3B8A4, Barloom's six (two look like junk headers, $3AE8C and $3AE92).
- [ ] The goblins' caves: the hero's energy differs from frame 26 (falling into the bats' hole: touch timing).
- [ ] The hall: the original's camera stops at x 15248, the remake's does not.

### Play that is not yet as the original

- [ ] The hero's feet off the ground ($3B6) not honoured by `Hero`: Barloom's lift and the plains' wall at $3994 do
      not hold him; the lift's hold turns into a fall.
- [ ] The keep's creatures never spawn (their group's triggers decode at x 0).
- [ ] The plains: the picture in the scenery at camera x $5080 to $5140; the ferry back from the lake (the plains'
      people, file 45, $C02 to $7510, picture 40).
- [ ] The foe at $AF6 that the missiles hit first.
- [ ] The plains: as the creature of the east falls, the thing lying by it runs $C926, whose routine $C92C levels
      the ground's heights at $5127C and kills the thing; the routine is not in `ObjectRoutines`.
- [ ] The plains: the wall at $3994 ($BDAA) is called by no script the listing reaches; no kind carries it.
- [ ] The plains: the swarm leader's death sends every slot 0 to 9 dying, whatever is in it (the scenery of group
      4 too when the swarm came second); `SwarmLeader` sends only swarmers.
- [ ] The hall's entry by $BBF at $3072.
- [ ] Help pausing the game (until Del).
- [ ] The ending reached in play (the pit's beast sets $458) and seen.

### Display and timing to confirm with the original

- [ ] The text window's first column is hidden by the play's display window (its fetch starts 8 pixels left), so
      lines show without their first character, as a frame of the original in the emulator shows; confirm on a real
      machine or a capture.
- [ ] The pictures between places stay 100 frames, the intro's stone 530 (the disk's reading time, estimated: a
      track side a turn of the disk).
- [ ] The tune's fade at death is the cap the player lowers, here the tune's volume.
- [ ] Between the intro and the title the original loads the play program and asks for disk 2; the remake goes
      straight on.

### Sound

- [ ] The intro's first part is silent (its samples are in the first stage; only the second part is rendered).

### Tidying

- [ ] The existing Python tools rewritten in TypeScript when they are next needed.

## Checking in a browser

`npm start`, then `http://127.0.0.1:8051/` (`?title` skips the intro, `?play` goes straight into play, `?nosound`
is silent). Headless recordings: `npx tsx tools/frames/frames.ts save <script.json> --shots <dir>` from the
repository root (scripts in `build/helpers/*.json`).
