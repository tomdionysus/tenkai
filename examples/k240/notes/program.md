# The program (playk240)

What is known of the original's program, for whoever reads the listing next. Addresses are the emulator's (the A500
with the trapdoor, Kickstart 1.3, booted by `tools/checks/original-commands.sh`). Never copy an address into
``: provenance stays here.

## The disks

Three AmigaDOS disks (OFS), the multi-language release. Disk 1 `s/startup-sequence` runs `loader`, `k240_1:intro`,
then `k240_2:playk240`; disk 3 holds a hard disk installer. An OS game: it loads its files through AmigaDOS, so it
runs in the kit's A500 emulator with a Kickstart.

| Disk | Files |
|---|---|
| 1 | `loader` (hunk executable, also on disk 2), `intro` (hunk executable), `data1-3.bin` (the intro's data) |
| 2 | `playk240` (hunk executable: code, data, chip data), `BLH`, `english.mgl`, `french.mgl`, `german.mgl` (the game's texts), `lang.mgl`, `tetra.mgl`, `hologram.mgl`, `scenario/planet1-6.mgl` and `alienp1-6.mgl`, `aliens/a1-a5data1-4` |
| 3 | `shop1-6.mgl`, `outro1-3.mgl`, `wireplan.mgl`, `scitek.mgl`, `satpic.mgl`, `speech/*.MGL` (23 voice lines), the installer |

## Loading

- `playk240` on disk 2: three hunks, loaded at code $C089A8 ($1A9DC bytes), data $C23390 ($170C8), chip $14C20
  ($3A138). `tools/image.py` relocates it to those bases: `build/image/slow.bin` (code and data from $C089A8) and
  `build/image/chip.bin` (from $14C20).
- The listing: `listings/game/*.asm` (rd.py, split in eight, coverage from a run into the game). The code hunk holds
  variables too (for instance $C08EFE, the texts' address).
- The game uses audio.device (it waits on it at start: the kit's emulator raises the audio interrupts for it).

## Files

- File tables: a long unpacked length, a long packed length, the name. Tables at $C234EC (wireplan, scitek, tetra,
  hologram, satpic, lang, shop1-6), near $C23656 (the scenario's planet/alienp), near $C23826 (outro, the
  languages), $C3A17E (speech). Save names `df0:k240.1-4` and `k240_2:k240.1-4` at $C23DBA.
- F_c096d4 loads a file: read into the end of the buffer (a5 + unpacked + $40 - packed), then F_c097fe(a0 = packed,
  a1 = destination) unpacks in place. F_c097fe is a code byte dispatch through a 256-entry branch table at $C0980A
  (literal runs, delta runs, back references); code 0 returns. `tools/mgl.py` runs this routine in the kit's 68000
  machine on every .mgl: all 48 named by the tables unpack to the length the tables give.

## What the files are (unpacked, `build/mgl/`)

- IFF ILBM 320 x 200: tetra (5 planes), scitek (5), satpic (5), outro1-3 (5), hologram (4), lang (4).
- english/french/german: 605 texts; a word table of offsets (the first is the table's length), each text ends at
  a 0, $FF a line break. Texts are numbered from 1: F_c0fec8(d0 = number) answers a0 = the text (the table's
  address is held at $C08EFE). For example 557 is GAME PAUSED.
- wireplan: 23040 bytes (320 x 144 x 4 planes?). shop1-6: 20736 bytes (5 of them), shop6 13824.
- scenario/planet1-6, alienp1-6, speech/*.MGL: formats to be read.

## Names (functions)

| address | name |
| --- | --- |
| F_c096d4 | load a packed file |
| F_c097fe | unpack |
| F_c0fec8 | text by number (d0, from 1) into a0 |
