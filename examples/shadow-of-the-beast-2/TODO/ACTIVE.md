# Shadow of the Beast II on Tenkai: active plan

Shadow of the Beast II (Psygnosis, 1990; developed by Reflections): Aarbron, the beast-man, crosses Karamoon to save
his sister from Zelek and the Beast Lord Maletoth. The remake is the whole game (every place, the creatures and
people, talking, items, the intro, the title, the pictures between places, the game over, the ending, the music and
effects), single player, in the browser alone.

Rules that hold for all of it:

- **Reimplemented, not ported.** The rules and numbers come from the original's own 68000 code and data
  (disassembled with `tools/amiga/native/dasm`, run in the Amiga kit's emulator) and are written again in
  TypeScript. The creatures', objects' and people's routines are written again one by one, by address, over a `Ram`
  that keeps the original's memory layout, so the original's data (scripts, tables, messages) runs as it is.
- **Single player, no server.** Node runs only the tools and the checks.
- **Tenkai's primitives, in the standard shape** (`docs/shape.md`): `src/main.ts`, `src/ClientAssembly.ts` the
  composition root, `src/Beast.ts` the engine, a Mode per screen (`IntroMode`, `TitleMode`, `PlayMode`,
  `PictureMode`) and `Flow` between them.
- **The original's disks stay out of the repository** (`original/`, `build/`, `listings/` are git-ignored); `data/`
  (written by the tools from the disks) is tracked so a clone runs without them.
- **Tools are TypeScript or C**, never new Python. The existing Python tools (`export.py`, `places.py`, `sound.py`,
  `background.py`, `files.py`, `runonce.py`, `beast.py`) run only when unavoidable; the kit's emulator only through
  `build/helpers/py.sh`, briefly.
- Docs and comments describe the present only.

## Where it stands

All of the game's parts are in and play:

- **Intro** (`IntroMode`, `notes/intro.md`): the first stage's player written again over disk 1's two parts, the
  script's waits counted as the original's interrupt counts them, the stone held while the second part is read.
- **Title** (`TitleMode`): the name rising, the II, the credits, the three-line menu (game over sequence, music and
  effects, begin quest).
- **Play** (`PlayMode`): every place and its ways out; the hero frame for frame as traces of the original show
  (running, jumping, ducking, falling, ladders, swimming in Karamoon's oasis, the mace, throwing, potions, dying);
  the creatures of every place by their scripts and routines, the spawners as each place patches them; the sprite
  object; the arms and items; the places' triggers (tunes, walls, arches, priorities); the copper's colours by row
  and BPLCON2 by band.
- **Talking** (`Talk`, `notes/talk.md`): A asks, O offers, S shows money and score, typed questions matched against
  the person's words, the creatures' near messages, the people's routines (`TalkRoutines`, TEN PINTS among them).
- **Between places, game over, ending** (`PictureMode`, `Flow`): the cave mouth, the doorkeeper, the boat; death
  fading the tune into the game over's own tune; the ending once Zelek is beaten.
- **Sound**: every tune and effect rendered from the original's players to FLAC (`notes/sound.md`).
- **Checks**: 36 Vitest specs; traces of the original compared frame by frame (`build/helpers/`: `ctrace.py`,
  `rtrace.ts`, `rrun.sh`, `compare.ts`, `replay.ts`): Karamoon, the lake, the plains and their east, the pit and the
  hall match every frame; the crags until the hero dies.

Checking in a browser: `npm start`, then `http://127.0.0.1:8051/` (`?title` skips the intro, `?play` goes straight
into play, `?nosound` is silent). Headless recordings: `npx tsx tools/frames/frames.ts save <script.json> --shots
<dir>` from the repository root (scripts in `build/helpers/*.json`).

## Open, in order

### 1. Checking against the original where it could not be checked

- [ ] The kit's emulator (`build/helpers/ctrace.py`) stops at Karamoon's way into the crags (camera 15184) and
      crashes in Barloom's (`place-p4`): make it move between places, then trace the crags' sitting man and the
      creature above him (group 1, triggers at camera x 14432), and Barloom's.
- [ ] The frames `tools/creatures.ts` now finds through routines that send another slot on: Karamoon's $3B584, the
      goblins' $3B8A4, Barloom's six (two look like junk headers, $3AE8C and $3AE92).
- [ ] The goblins' caves: the hero's energy differs from frame 26 (falling into the bats' hole: touch timing).
- [ ] The hall: the original's camera stops at x 15248, the remake's does not.

### 2. Play that is not yet as the original

- [ ] $3B6 (the hero's feet off the ground) not honoured by `Hero`: Barloom's lift and the plains' wall at $3994 do
      not hold him; the lift's hold turns into a fall.
- [ ] The keep's creatures never spawn (their group's triggers decode at x 0).
- [ ] The plains: the picture in the scenery at camera x $5080 to $5140; the ferry back from the lake (the plains'
      people, file 45, $C02 to $7510, picture 40).
- [ ] The foe at $AF6 that the missiles hit first.
- [ ] The hall's entry by $BBF at $3072.
- [ ] Help pausing the game (until Del).
- [ ] The ending reached in play (the pit's beast sets $458) and seen.

### 3. Display and timing to confirm with the original

- [ ] The text window's first column is hidden by the play's display window (its fetch starts 8 pixels left), so
      lines show without their first character, as a frame of the original in the emulator shows; confirm on a real
      machine or a capture.
- [ ] The pictures between places stay 100 frames, the intro's stone 530 (the disk's reading time, estimated: a
      track side a turn of the disk).
- [ ] The tune's fade at death is the cap the player lowers, here the tune's volume.
- [ ] Between the intro and the title the original loads the play program and asks for disk 2; the remake goes
      straight on.

### 4. Sound

- [ ] The intro's first part is silent (its samples are in the first stage; only the second part is rendered).

### 5. Tidying

- [ ] The routines' `KILLED_nn` names count from $B5C, not from each place's own kill flags (the addresses are right).
- [ ] The existing Python tools rewritten in TypeScript when they are next needed.
