# Dune II (Amiga) file formats

Westwood's PC containers (little-endian headers, Format80/LCW and Format40 compression) with Amiga pixels (bitplanes,
12-bit $0RGB palettes). Readers: `amiga-tools/tools/westwood/formats.py` (Cps, Shapes, Wsa, Icons) and `lcw.py`.

| Files | Format | Notes |
|---|---|---|
| `*.CPS`, `SCREEN[AHO].ENG`, `TITLE.*`, `HERALD.*`, `MISC.*`, `AND.*`, and most `*.WSA` on disk 3 (unit and building pictures) | CPS | 320x200, 5 planes, line-interleaved, 32-colour palette in the header (or none: `MISC.ENG`, the house-choice question, uses the in-game palette). `SCREEN?.ENG` is the play screen per house with its English text baked in; its palette is the in-game one (colours 0 and 31 are both black). |
| `UNITS*.SHP`, `SHAPES.SHP`, `MOUSE.SHP`, `PIECES.SHP`, `ARROWS.SHP`, `MENSHP?.SHP`, `BTTN.*`, `CHOAM.*`, `MENTAT.*` | Amiga shapes | Big-endian u16 count and count+1 offsets; 16-byte header (u16 width, height, height again, 0; u8 flags (4 = masked), 0, planes (5), bytes a row; u16 size, image size (0 without mask)); plane-sequential planes, then a 1-plane mask. Not the PC's SHP. All 13 files check out (sizes match). `SHAPES.SHP` holds the sidebar portraits and buttons; `MENTAT.*` the mentat screen's buttons. Unmasked shapes: colour 0 taken as clear (not yet checked in the program). |
| `INTRO*.WSA`, `WESTWOOD.WSA`, `*FINAL*-.WSA`, `MEANWHIL.WSA`, `STATIC.WSA` | WSA | 8-byte header (frames with bit 15, width, height, delta size), frames + 2 u32 offsets; Format80 then Format40 XOR on the previous frame; byte-interleaved planes. Palettes come separately (`*-.PAL`: 32 words) or from the scene. TODO: which palette the intro and Westwood animations use (set by the program; not found yet). |
| `ICON.ICN` | IFF FORM ICON | SINF (2x2 cells of 8 = 16x16, 5 planes), SSET (8 bytes, then 418 raw tiles, line-interleaved). No RPAL/RTBL as on the PC: every tile uses the full palette. |
| `ICON.MAP` | u16 big-endian | Group offsets, then tile numbers (as the PC's). |
| `DUNE.*`, `MESSAGE.*`, `INTRO.*`, `FINTRO.*` | string tables | u16 big-endian offsets (first offset / 2 = count), NUL-terminated text. `DUNE.ENG` holds the game's general strings (actions, menus, scores). |
| `TEXT?.*`, `PROTECT.*` | compressed strings | Offsets as above, then Westwood's digraph-compressed text: a byte with bit 7 set is two characters, `couples[(b & 0x7f) >> 3]` and `couples[(b & 0x7f) + 16]`; $1b escapes the next byte (+ $7f). The 144-character `couples` table is in the program (`build/exe/hunks.bin`, at $4536c); the exporter reads it from there. |
| `MENTAT?.*` | IFF FORM MENT | The mentat's help topics. NAME: entries of u8 entry size, u32 offset (from the file's start) of the text in DESC, two digit characters, title, NUL. DESC: compressed strings, `PICTURE.WSA*Title: text` or `No file?NO Desc`. INFO: three u32. |
| `NEW6P.*`, `NEW8P.FNT`, `INTRO.FNT`, `FINTRO.FNT` | fonts | Big-endian: u16 size - 2, u8 largest height, u8 largest width, 256 u16 glyph offsets (from byte 4). Each glyph a small planar shape: u8 top, u8 ?, u8 advance, u8 0, u16 row bits, u16 height, u8 planes (5), u8 0, u16 bytes a row, the planes. Two-tone: NEW6P/NEW8P use colours 1 (letter) and 31 (shadow; 30 possible), INTRO 1 and 2. Reader: `amiga-tools/tools/westwood/fonts.py`. |
| `REGION?.INI` | text | Campaign map regions. |
| `SCEN?nnn.INI` | tokenised INI | See below. `SCENO000.INI` is a leftover text file (a test scenario with garbage after it), not used. |
| `*.EMC` | IFF FORM EMC2 | The unit/building/team scripts (ORDR, DATA chunks), as the PC's. |
| `*.MX`, `DUNEGAME.*`, `INTRO1A.*` (MXTX) | music and sound | `MXTX`, u16 tempo (100-123), u16 2, u16 track count, then MIDI-like events (status bytes $b0 control with 7 = volume, $c0 program, $e0 pitch bend $4000 centre, notes) per channel, followed by 8-bit samples (the dense stretch). The language-specific files (`INTRO1A.ENG/GER/FRE`, `DUNEGAME.ENG/...`) carry the speech. Not exported yet: the replayer in the program is the reference. |

## Scenarios (SCEN?nnn.INI)

The PC's INI scenarios tokenised into big-endian words: each record a u16 key (high byte section, low byte key),
the file ending in $ffff. Decoder: `tools/scenario.py`; JSON in `remake/data/scenarios/`.

| Section | Keys | Values |
|---|---|---|
| 0 BASIC | 0-8: LosePicture, WinPicture, BriefPicture, TimeOut, MapScale, CursorPos, TacticalPos, LoseFlags, WinFlags | 0-2 strings (u16 length, NUL-ended, padded to even); the rest one word |
| 1 MAP | 'F' Field, 'B' Bloom | u16 count, then packed positions (y * 64 + x); Field's list may end in zeros (dropped in the JSON) |
| 1 MAP | 'S' Seed | one word (the map generator's seed) |
| 2-5 houses (house + 2) | 'Q' Quota, 'C' Credits, 'B' Brain ('H'/'C' as a character code), 'M' MaxUnit | one word |
| 6 CHOAM | unit type | starport stock count ($ffff = -1) |
| 7 TEAMS | team number | 5 words: house, AI ('N' normal, 'K' kamikaze), movement ('F' foot, 'W' wheeled, 'T' tracked), min, max |
| 8 UNITS | unit ID | 6 words: house, type, hit points (256 full), position, facing, action |
| 9 STRUCTURES | 'G' | 3 words: position, house, type (GEN lines: concrete) |
| 9 STRUCTURES | 'I' | 5 words: structure ID, house, type, hit points, position |
| 10 REINFORCEMENTS | number | 4 words: house, unit type, location (0 N, 1 E, 2 S, 3 W, 4 air, 5 visible, 6 enemy base, 7 home base), time (high byte; low byte 0 or 43 = '+', the PC's repeating reinforcement) |

Houses: 0 Harkonnen, 1 Atreides, 2 Ordos, 3 Fremen, 4 Sardaukar, 5 Mercenary (section 5, house 3, appears in 3
files). Unit, structure and action names in the JSON follow the PC game's order (actions confirmed by `DUNE.ENG`,
whose strings 1-12 are Attack ... Hunt); the program's own tables are the authority.

## Exported data

`tools/export.py` writes `remake/data/`: `palette.json` (the in-game palette `game`, every CPS and .PAL palette),
`tiles.png`/`tiles.index.png`/`tiles.json`, `shapes/` (atlas PNG in colour and as palette numbers, frames JSON),
`pictures/` (every CPS), `animations/` (WSA strips as palette numbers, grey = number * 8), `fonts/` (JSON for
Tenkai's `BitmapFont.fromBits`, one bit layer per colour), `strings/`, `scenarios/`. The `.index.png` files hold
palette numbers as grey (number * 8) with alpha for clear pixels, for house-colour remapping and palette changes.

## The program

`DuneII` is packed (a cracked release: "Cracked by Bruce Lee/Pdx" in the startup-sequence). Hunk 0 is a stub that
calls an Imploder-style explode routine (hunk 10) to unpack hunk 11 into hunks 1-9, frees the packer's hunks and
jumps to hunk 1. `tools/unpack.py` runs that stub in the kit's machine and dumps the program (`build/exe/hunks.bin`,
addresses in `hunks.json`). It is compiled C from the same Westwood code base as the PC version (`FileData[]`,
`File_Exists()`, "Copyright (c) 1992, 1993 Westwood Studios, Inc."), so OpenDUNE's names and structure for the PC
game should map onto it routine for routine. It opens dos.library, graphics.library and intuition.library and
loads files by name from the volumes `DUNEII_1:` to `DUNEII_5:`: running it in the emulator needs DOS calls served
(new for the kit; Wreckers used a trackloader).
