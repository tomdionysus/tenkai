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

- The original boots and plays in the Amiga kit's emulator (`tools/beast.py`), which draws its screen as the
  hardware does; every file is cut out and unpacked, the self-unpacking ones too (`notes/disk.md`).
- Taken apart and exported: the eleven places of the world, their tiles, maps, ground, landscapes, colours by row,
  invisible walls and ways out (`notes/places.md`); the game's flow from boot to the ending (`notes/flow.md`); the
  hero's moves, his mace and his dying (`notes/program.md`); the panel and the text strip (`notes/background.md`);
  all the music and effects, rendered from the original's own players (`notes/sound.md`).
- The remake plays: the hero runs, turns, jumps, ducks, falls, climbs ladders and ropes, swings his mace and dies
  frame for frame as traces of the original show; he goes from place to place by their ways out, each place in its
  own tiles, ground, colours and landscape; the panel and the messages; the music by place. Screens of the remake
  and the original at the same camera match.
- Being taken apart: the creatures, people and objects (`tools/creatures.py`, `notes/creatures.md`).
- Not yet: the creatures in play, hurting and being hurt; items, the inventory, the weapons and talking to people;
  the intro, the title, the pictures between places, the game over and the ending.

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
