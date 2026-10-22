# Shadow of the Beast II on Tenkai: active plan

Shadow of the Beast II (Psygnosis, 1990; developed by Reflections) is a side-scrolling action adventure: Aarbron, the
beast-man, searches Karamoon for his sister, taken by the Beast Lord Maletoth's mage Zelek. Parallax landscapes,
caves and a castle; fighting with fists and weapons; people who answer what they are asked; things carried and
used. The remake is single player and runs in the browser alone.

Rules that hold for all of it:

- **Reimplemented, not ported.** The game's rules and numbers are read from the original's own 68000 code and data
  (disassembled, and run in the Amiga kit's emulator), and written again as Tenkai objects: classes for what the game
  is made of (the beast, the people and creatures, the places, the things carried), not a translation of routines.
- **Single player, no server.** Everything runs in the page; there is no Node part of the game. Node runs only the
  tools and the checks.
- **Tenkai's primitives, in the standard shape** (`docs/shape.md`, `docs/examples.md`): `src/main.ts` three lines,
  `src/ClientAssembly.ts` the composition root, a GameEngine subclass, scenes for the parallax layers and the
  playfield, entities on sheets for the characters, Input with named actions, SoundManager for the sound, Screens for
  the panels, StartScreen with the cover. A mechanism another game would need with different data goes into `lib/`
  (extended, never changed under the other games); what makes it this game stays here.
- **The original's data stays out of the repository.** `original/`, `build/`, `listings/` and `reference/` are
  git-ignored. `data/` (the converted graphics, maps, texts and sounds, written by the tools from the disks) is
  tracked, as every remake's converted assets are, so a clone runs without the disks.
- One class per file, named after it; collaborators given, never reached for; no address of the original in `src/`
  (the link from a rule to the original's routine is kept in `notes/`).
- TypeScript throughout, strict, checked by `npm run typecheck` at the repository root.

## Where it stands

- The disks are in `original/` and boot in the kit's emulator through `tools/beast.py`: the first stage, the
  game's own loader answered from the images, the Reflections credit and the intro's first scenes. `notes/disk.md`
  records the boot, the loader and the loads seen so far.
- The game runs on to its title and into play (disk 2 asked for and read; `notes/disk.md`). The kit runs on Linux
  and now draws dual playfield and the hardware sprites, as this game needs.
- The foreground's tiles and the map are read (`notes/screen.md`): 32 x 32 tiles, three planes, a map of one byte a
  tile stored by columns 32 tiles high. A stretch of the first place has been drawn from them.
- The files: the game's file table read, every file cut out and unpacked (`tools/files.py`).
- The hero's picture: two sprites, his 64 frames in file 55 (`notes/program.md`).
- The first place's background (`notes/background.md`, `tools/background.py`): playfield 2 is one picture (file
  22) under a copper gradient, scrolling at a quarter of the foreground's speed; no sprite layers; the palette by
  rows; the panel's flask, item icons, arrow and font.
- The remake runs: the first place's foreground from its tiles and map, Aarbron running left and right over it at
  the original's speed, composed into one picture of the Amiga's colour numbers shown through a palette
  (`src/`); he keeps to the ground, falls, and is stopped by walls as the original's code does
  (`notes/program.md`); behind, the distant landscape at a quarter of the speed, the sky's colours and the
  foreground's two colour sets by row as the copper sets them, and the foreground in front of him on the rows
  where the original puts it; the panel (the flask emptying with his energy, the four item slots and the arrow)
  and the text strip's messages fading in and out, each line of the glyphs in its own colour, as the copper sets
  them (`notes/background.md`). Not yet: his other actions, the creatures, the other places.

## Open, in order

### 1. The disks and the files

- [ ] Every load the game makes, through the intro, the title and the game, on both disks (when and how it asks for
      disk 2).
- [ ] The file table, if there is one, and the packer(s): files cut out and unpacked with the kit
      (`disk/filetable.py`, `packers.py`, or a new unpacker in the kit if the format is new).
- [ ] Every sector accounted for (`adf.py --map`).

### 2. The program

- [ ] The main program as an image, disassembled by recursive descent with coverage from play (`rd.py`,
      `emu/cover.py`) into `listings/`.
- [ ] The main loop, the logic tick, the input routine; save states at the title, at the start of play and in each
      part of the world.
- [ ] The game state: Aarbron (position, energy, facing, actions), the scroll, the world's places and their
      connections, the creatures and people, the things carried, the conversation system, the triggers.

### 3. Graphics

- [ ] Palettes and copper splits per place; the parallax layers and their speeds.
- [ ] The playfield's tiles and maps per place.
- [ ] Sprites and bobs: Aarbron's animations, the creatures, the people, projectiles, effects.
- [ ] The font, the panel, the inventory, the conversation display; the intro's pictures.

### 4. Sound

- [ ] The driver, the music and the effects (`sound/replayer.py`, `paula.py`).

### 5. The exporters

- [ ] TypeScript tools in `tools/` that write `data/` from the disks: pictures and sheets (PNG), maps and tables
      (JSON), sounds (FLAC), with interfaces in `src/types.ts` shared by the exporters and the loader.

### 6. The remake

- [ ] The page, `src/main.ts`, `src/ClientAssembly.ts`, the engine subclass, `tsconfig.json`, `package.json`
      (`npm run build`, `npm start` serving the page with esbuild, `npm test`), the start screen with the cover.
- [ ] The intro.
- [ ] A place drawn: its parallax layers and playfield, scrolled.
- [ ] Aarbron: walking, running, jumping, ducking, punching, climbing, falling, hurt, dying.
- [ ] The creatures and their attacks; the people and the conversation; things given, carried and used; the
      places joined; the end.
- [ ] Sound.

### 7. Checks

- [ ] Vitest specs for the rules.
- [ ] Traces of the original (`emu/tracer.py`) compared tick by tick with the remake's for the movement and the
      creatures.
- [ ] The repository's smoke test and frame baselines for the remake.

## Open decisions

- How close to the original: tick for tick where traces can check it, or the original's rules and numbers without
  tick-level checks.
