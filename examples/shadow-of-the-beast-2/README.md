# Shadow of the Beast II

A remake of Shadow of the Beast II (Psygnosis, 1990; developed by Reflections) on Tenkai: Aarbron, the beast-man,
crosses Karamoon to save his sister from the Beast Lord Maletoth and his mage Zelek, in a side-scrolling world of
parallax landscapes, caves and castles, fighting, talking to its people and carrying what they give him.

It is single player and runs entirely in the browser: no server. It is a reimplementation, not a port: the game's
rules are read from the original's own 68000 code and data, taken apart with the repository's Amiga kit
(`tools/amiga`), and written again as Tenkai objects in the standard shape of a game (`docs/shape.md`).

The plan and where it stands are in [TODO/ACTIVE.md](TODO/ACTIVE.md).

## Build and run

```
npm run build      # dist/main.js
npm start          # http://127.0.0.1:8051/
npm test           # the specs
npm run export     # data/ from the original's files (needs original/ and the Amiga kit)
```

Left and right run (held the other way, he turns first), up jumps (and climbs), down ducks (and climbs down), space
or X swings the mace or uses what is in hand, F1 to F4 (or 1 to 4) choose a slot of the panel. A asks the nearest
person something (type the question, then Return), O offers what is in hand, S shows the money and the score, Esc
takes a message away, F10 gives up.

In the address: `?title` skips the intro, `?play` goes straight into play, `?nosound` plays silently.

## The original

The original's two disk images are not in the repository. Put them in `original/` (git-ignored) as `disk1.adf` and
`disk2.adf`. Everything taken from them goes to `build/` (git-ignored); the remake's converted assets are in `data/`.

The `.bin` files in `data/` are pieces of the original's own program and memory, so they are git-ignored: a clone does
not have them, and the game does not run until `npm run export` has made them from your own disk images.

## Taking the original apart

The game runs in the Amiga kit's emulator through the profile `tools/beast.py`, which places the first stage the
bootblock loads and answers the game's own loader from the disk images:

```
../../tools/amiga/.venv/bin/python -I ../../tools/amiga/tools/emu/play.py --game=tools/beast.py 1500 --every=150 --shots=build/shots
```

(the kit's setup is in `tools/amiga/README.md`). What has been found is written up in `notes/`.

## Layout

- `index.html`: the page; it loads `dist/main.js`.
- `src/`: the remake on Tenkai.
  - `main.ts` the entry, `Beast.ts` the engine, `ClientAssembly.ts` the parts built and wired, `Flow.ts` the
    game from the intro to the end; the modes `IntroMode.ts`, `TitleMode.ts`, `PlayMode.ts`, `PictureMode.ts`.
  - `Ram.ts` the original's memory, which the creatures, the object, the talk and the triggers work in.
  - `Place.ts` a place (its `Foreground.ts` tiles, `Ground.ts` heights and ladders, `Landscape.ts`, `Copper.ts`
    colours by row) and its ways out; `PlaceTriggers.ts` each place's triggers.
  - `Hero.ts` Aarbron, his `Mace.ts`, his `Arms.ts` (thrown weapons, potions, items used).
  - `Creatures.ts` and `Creature.ts` the creatures' slots and spawning; `creatures/` the kinds of creature written
    again as classes, by place, over `creatures/Kind.ts`; `<Place>Routines.ts` and `Routines.ts` the routines of the
    places whose creatures still run as the original's scripts; `SpriteObject.ts` the object drawn as sprites and
    `ObjectRoutines.ts` its routines.
  - `Talk.ts` the text window and talking, `TalkRoutines.ts` the people's routines, `TextStrip.ts` the window drawn.
  - `Panel.ts` the flask and the slots; `Sounds.ts` and `Soundtrack.ts` the sound; `Pictures.ts`, `Colours.ts`;
    `types.ts` the data files' shapes.
- `data/`: the converted assets (tracked, so a clone runs without the disks): the places (`tools/places.py`,
  `tools/export.py`), the hero, mace, panel and font (`tools/export.py`), the creatures (`tools/creatures.ts`),
  the object and missiles (`tools/objects.ts`), the full pictures and the title's pieces (`tools/pictures.ts`), the
  play program (`tools/program.ts`), the intro (`tools/intro.ts`), the sound (`tools/sound.py`).
- `spec/`: the Vitest specs.
- `assets/`: the cover art.
- `original/`, `build/`: git-ignored: the disk images, and what is extracted, captured or traced from them
  (`build/helpers/` holds the trace and recording helpers).
- `tools/`: the exporters above, the game profile for the Amiga kit (`beast.py`), the files cut out and unpacked
  (`files.py`, `runonce.py`), and `memory.ts` (an emulator state's memory).
- `notes/`: findings about the original: the disks and files (`disk.md`), the screen (`screen.md`), the program
  and the hero (`program.md`), the background and panel (`background.md`), the places (`places.md`), the flow
  (`flow.md`), the creatures (`creatures.md`), the object and the arms (`objects.md`), talking (`talk.md`), the
  intro (`intro.md`), the sound (`sound.md`).
- `TODO/`: `ACTIVE.md`, where it stands and what is open.
