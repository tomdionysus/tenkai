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

Arrow keys move Aarbron; space or X is fire.

## The original

The original's two disk images are not in the repository. Put them in `original/` (git-ignored) as `disk1.adf` and
`disk2.adf`. Everything taken from them goes to `build/` (git-ignored); the remake's converted assets will be in
`data/`.

## Taking the original apart

The game runs in the Amiga kit's emulator through the profile `tools/beast.py`, which places the first stage the
bootblock loads and answers the game's own loader from the disk images:

```
../../tools/amiga/.venv/bin/python -I ../../tools/amiga/tools/emu/play.py --game=tools/beast.py 1500 --every=150 --shots=build/shots
```

(the kit's setup is in `tools/amiga/README.md`). What has been found is written up in `notes/`.

## Layout

- `index.html`: the page; it loads `dist/main.js`.
- `src/`: the remake on Tenkai: `main.ts` the entry, `Beast.ts` the engine, `ClientAssembly.ts` the parts built and
  wired, `PlayMode.ts` play, `Foreground.ts` the tiled foreground, `Hero.ts` Aarbron, `Pictures.ts` and `Colours.ts`
  the pictures and palettes, `types.ts` the data files' shapes.
- `data/`: the converted assets, written by `tools/export.py` (tracked, so a clone runs without the disks): each
  place's tiles and map (`places/<place>/`), the hero's frames (`hero.png`).
- `assets/`: the cover art.
- `original/`, `build/`: git-ignored: the disk images, and what is extracted, captured or traced from them.
- `tools/`: the game profile for the Amiga kit (`beast.py`), the files cut out and unpacked (`files.py`), the
  exporter (`export.py`).
- `notes/`: findings about the original: the disks and the loaders (`disk.md`), the screen, the tiles and the map
  (`screen.md`), the program (`program.md`), the first place's background, palette and panel (`background.md`).
- `TODO/`: `ACTIVE.md`, the plan.
