# Amiga tools

A kit for reverse engineering Amiga games from ADF disk images: reading the disk, unpacking data, disassembling the
code, running the game's own code in a small emulated Amiga to watch what it does, extracting graphics, fonts,
palettes and sound, and checking a remake against the original tick by tick. Built while taking apart Wreckers
(Audiogenic, 1991; `examples/wreckers/`) and kept general: game-specific knowledge (file tables, addresses, names,
exporters) belongs in each game's own folder, which uses the kit. Nothing here holds game data.

The games are copyrighted: their disk images and what is taken from them are git-ignored in their folders. Musashi (vendored in `vendor/Musashi`) has its own licence.

## Setup

```
python3 -m venv .venv && .venv/bin/pip install capstone==5.0.6
native/build.sh            # builds native/libmachine.dylib (.so off macOS): Musashi plus the machine's memory, traps, coverage
.venv/bin/python -I tests/selftest.py      # every tool on synthetic inputs and the example game
```

Run tools with `.venv/bin/python -I tools/<folder>/<tool>.py` (no arguments prints a tool's usage). The TypeScript
tools run through tsx (and use esbuild for `CommentOnlyCheck`). In your own scripts:

```python
import sys; sys.path.insert(0, '<kit>/tools')
import kitpath                       # puts tools/ and its folders on sys.path
from amiga import Amiga
from planar import decode, to_rgb
```

## Guides

| Guide | What it covers |
|---|---|
| [docs/01-disk-and-loaders.md](docs/01-disk-and-loaders.md) | first look at a disk, following the bootblock, trackloaders, file tables, serving loads in the emulator |
| [docs/02-packers.md](docs/02-packers.md) | recognising packed data, translating the game's unpacker, finding blob ends, checking results |
| [docs/03-code.md](docs/03-code.md) | linear and recursive-descent disassembly, entry points, coverage, symbol tables, strings, names, searchable listings |
| [docs/04-emulator.md](docs/04-emulator.md) | the machine, game profiles, traps and replacements, save states, scripted input, finding variables, profiling |
| [docs/05-checking-a-remake.md](docs/05-checking-a-remake.md) | per-tick traces with seeded input through the game's input routine, first-difference reports, pixel checks, address hygiene |
| [docs/06-graphics.md](docs/06-graphics.md) | bitplane layouts, palettes and splits, copper lists, sprite frame tables, hardware sprites, fonts, tiles, screen captures |
| [docs/07-sound.md](docs/07-sound.md) | finding the driver, running it alone, capturing Paula, the DMA model, samples, loops, checking against the game |
| [docs/08-pitfalls.md](docs/08-pitfalls.md) | what went wrong or nearly did |

## Tools

`<image>` below is a file and `--base=<hex>` the address its first byte is at (0 for a chip memory dump from
`emu/snapshot.py`). Numbers in hex unless said otherwise. Emulator tools take `--game=<profile.py>` (see
`tools/emu/game.py` and `examples/tiny_game.py`) and `--from=<state>` to start from a save state.

### Disk and packers

| Tool | Usage | What it does |
|---|---|---|
| `tools/adf.py` | `adf.py <disk.adf> [--boot] [--files] [--map] [--extract=<dir>]` | Bootblock (DOS or not, FFS, text), OFS/FFS file list and extraction, entropy and fill per cylinder. |
| `tools/disk/packscan.py` | `packscan.py <file> [--entropy] [--block=512]` | Packer and format signatures (PP20, CrM!, IMP!, RNC, FORM, hunk header, crack names) with offsets and sectors; dense stretches. |
| `tools/disk/filetable.py` | `filetable.py <disk> <table file> <offset> <entries> <out dir> [--format=>HHI] [--fields=start,count,addr] [--unit=512]` | Cuts a trackloaded game's files out using its own file table; unpacks ByteKiller ones. |
| `tools/disk/hunk.py` | `hunk.py <exe> [--load=<base> --out=<image>] [--names=<file>]` | AmigaDOS executables: lists hunks, relocates them into one image for rd.py, writes HUNK_SYMBOL names. |
| `tools/packers.py` | library | `decrunch` (ByteKiller 1.3 and patched versions, with checksum), `find_end` (where a blob of unknown length ends), `decrunch_lz2` (the LZ format of Wreckers' main program). |

### Program

| Tool | Usage | What it does |
|---|---|---|
| `tools/disasm.py` | `disasm.py <file> <offset> <length> [address]` | Linear 68000 disassembly of a stretch; quick looks only (goes wrong across data). |
| `tools/rd.py` | `rd.py <image> <address> [entries...] [--code=coverage.txt] [--names=names.txt] [--split=<dir>]` | Recursive-descent disassembly: follows branches and calls, finds `lea` routine tables, labels routines (`F_`) and branch targets (`L_`), lists callers, prints the rest as data. `--split` writes ~150 KB parts named by address range, for code indexers. |
| `tools/program/symtab.py` | `symtab.py <file> [--base=] [--name=8 --type=2 --value=4] [--order=name,type,value] [--min=8] [--out=names.txt]` | Finds an assembler symbol table left in a program and writes it as rd.py names. |
| `tools/program/strings.py` | `strings.py <file> [--base=] [--min=4] [--term=00,ff] [--extra=#] [--tables]` | Printable runs ending in the game's terminator, and pointer tables that reach them. |

### Graphics

| Tool | Usage | What it does |
|---|---|---|
| `tools/gfx/planar.py` | `planar.py <file> <out.png> <w> <h> <planes> <planes\|lines\|words\|bytes> [--offset=] [--row-bytes=] [--plane-stride=] [--palette=<file>:<offset> \| --colours=000,fff,...] [--transparent=0] [--count=n]` | Bitplanes in any of the four layouts to colour numbers and PNG; library: `decode`, `decode_sprite` (hardware sprites, attached pairs), `decode_mask`, `to_rgb`, `rgb12`. |
| `tools/gfx/palette.py` | `palette.py <file> <offset> [count] [--png=swatch.png]` | 12-bit palettes: print as $RGB and CSS, swatch; library: `read`, `css`, `splits` (palette changes down a screen). |
| `tools/gfx/copper.py` | `copper.py <file> <list address> [--base=] [--max=1000]` | Decodes a copper list (MOVE with register names, WAIT, SKIP, end), bitplane pointers, colours by line. |
| `tools/gfx/frametables.py` | `frametables.py scan <image> [--base=] [--entry=6 --w=0:B --h=1:B --p=2:L] [--widths=16,32,48,64] [--hmax=80] [--lo= --hi=]`; `frametables.py dump <image> <table> <out.png> [--layout=words] [--planes=4] [--palette=\|--colours=]` | Finds sprite frame tables (width, height, pointer entries) in memory and draws a table's frames. |
| `tools/gfx/font.py` | `font.py <file> <offset> <count> <w> <h> <out.png> [--row-bytes=] [--stride=] [--map=<offset>:<first char>:<count>]` | One-bit fonts to a sheet plus JSON (size, character map). |
| `tools/gfx/ilbm.py` | `ilbm.py <file.iff> <out.png> [--transparent]` | IFF ILBM pictures (ByteRun1) to PNG. |
| `tools/gfx/crop.py` | `crop.py <in.png> <out.png> <x> <y> <w> <h> [--zoom=n]` | Crops and enlarges screenshots. |
| `tools/pic.py` | `pic.py <planar file> <out.png> --palette=<file>:<offset> [--offset=] [--width=320] [--height=200] [--planes=4]` | Word-interleaved pictures to PNG; library: `png` (write), `png_indexed` (a palette picture, one byte a pixel), `read_png` (any 8-bit non-interlaced PNG), `interleaved_to_rgb`. |

### Emulator

| Tool | Usage | What it does |
|---|---|---|
| `tools/amiga.py` | library | The machine (below). |
| `tools/emu/game.py` | library | Loads a game profile (`machine(log)`, optional `resume(state, log)`). |
| `tools/emu/inputscript.py` | library | Frame-by-frame input scripts (`10:right,40:fire,42:nofire,60:shot,61:save=x`, `key=<hex>`, `mouse`), `joydat()`. |
| `tools/emu/play.py` | `play.py --game= [--from=] [--script=] <frames> [--every=100] [--shots=] [--states=] [--quiet]` | Runs the game with scripted input, screenshots and save states. |
| `tools/emu/snapshot.py` | `snapshot.py --game= [--from=] [--script=] [--frames=0] [--out=build/snapshot]` | Writes chip memory (`mem.bin`), registers and custom registers (`state.json`) and a screenshot. |
| `tools/emu/finder.py` | `finder.py --game= [--from=] [--hold=right] [--frames=40] [--every=2] [--lo=0 --hi=80000] [--moves=4] [--step=64]` | Cheat finder: words and bytes that move steadily while an input is held. |
| `tools/emu/watch.py` | `watch.py --game= [--from=] [--script=] <lo> <hi> <frames> [--writes]` | Every instruction that read or wrote a range, with counts and disassembly. |
| `tools/emu/cover.py` | `cover.py --game= [--from=] [--script=] <frames> [--out=build/coverage.txt]` | Accumulates executed addresses for `rd.py --code`. |
| `tools/emu/hotspots.py` | `hotspots.py --game= [--from=] [--script=] <frames> --listing=<rd.py listing or split folder> [--top=40]` | Instructions executed per routine. |
| `tools/emu/tracer.py` | `tracer.py --game= [--from=] --tick=<addr> --fields="x=25f3a:h,..." <ticks> [--input=<routine>:<reg> --seed=n --commands=0,1,2,3,4 --hold=1-40] > trace.json` | Per-tick trace of chosen variables at each call of the logic tick, optionally driven by seeded commands through the game's input routine. |
| `tools/emu/tracediff.py` | `tracediff.py <a.json> <b.json> [--keys=] [--offset=0] [--context=2]` | First tick where two traces differ (exit 1), or how long they agree. |

### Sound

| Tool | Usage | What it does |
|---|---|---|
| `tools/paula.py` | `paula.py pcm <raw> <out.wav> (--rate=N \| --period=N [--clock=pal\|ntsc]) [--offset= --length=]`; `paula.py mix <log.json> <out.wav> [--rate=44100] [--mono] [--channels=0123]` | `Capture(m)` logs AUD0-3 and DMACON writes (to the scanline) and the sample memory each frame; `mix()` plays the log through a model of Paula's DMA to a 16-bit WAV. Also 8-bit PCM to WAV, period to rate, statistics. |
| `tools/sound/replayer.py` | `replayer.py <file> <base> --play=<addr> --call=<addr> [--d0=n ...] [--frames=3000] <out.wav> [--skip= --length=] [--until-zero=<addr>] [--log=]` | Runs a sound driver block alone (a VBL handler calling its play entry, one call of init or start-effect) and renders what it plays. |

### Remake hygiene (TypeScript, one class per file)

| Tool | Usage | What it does |
|---|---|---|
| `js/AddressLint.ts` | `npx tsx js/AddressLint.ts <src folder> [regex]` | Fails while any source line names an original routine or address (F_1D72, L_2D04, $18F6A). |
| `js/SourceTrail.ts` | `npx tsx js/SourceTrail.ts <commit> <src folder> <notes folder> [regex]` | Writes every address-naming line at a commit into per-file Markdown tables, keeping the trail to the listing. |
| `js/CommentOnlyCheck.ts` | `npx tsx js/CommentOnlyCheck.ts <src folder> [commit]` | Proves edits changed comments only (minified files equal). |

### Examples and tests

| File | What it is |
|---|---|
| `examples/tiny_game.py` | A minimal game profile with a hand-assembled toy program (VBL handler, logic tick, input routine, one-plane display), for trying the emulator tools. |
| `tests/selftest.py` | Runs every tool on synthetic inputs (`tests/synth.py`: ByteKiller and LZ2 writers, OFS/FFS disk builder, hunk executable, ILBM, filtered PNG, planar encoder, a tiny sound driver) and the toy game. `--tmp=<dir>`, `--only=<check>`, `--skip-js`. |

## The machine

`amiga.Amiga(disk)` is a 68000 (Musashi) with 512 KB of chip memory, run a scanline at a time (454 cycles,
313 lines a frame), with:

- **Custom chips** as registers: DMACON, INTENA and INTREQ with real interrupt levels; VPOSR and VHPOSR from
  the beam; JOY1DAT and the fire buttons from `m.joy`, `m.fire`, `m.mouse_button`; the keyboard byte from
  `m.key_code`.
- **CIAs** decoded as the hardware does (CIA-A when address bit 12 is low, CIA-B when bit 13 is low; register
  from bits 8 to 11); `m.drive_ready` makes the drive answer ready and at track 0, for a game that runs the motor and
  steps the head itself around a read the profile answers).
- **Copper**, run in step with the CPU: MOVEs reach the real registers when they happen (palette splits,
  bitplane pointers, interrupt requests), WAITs compare the beam's low 8 bits under their mask in sequence (so
  the usual `WAIT $FFDF` idiom works), SKIP, COPJMP1 and COPJMP2.
- **Display**: bitplanes fetched from the BPLxPT registers and advanced with the modulos, fetch width from
  DDFSTRT and DDFSTOP, first pixel at DDFSTRT*2+17, the display window, lores and hires, BPLCON1 scrolling,
  dual playfield (the odd and even planes as two playfields, in the order BPLCON2 gives).
- **Sprites**: the eight sprites' DMA (position and control words, data lines, reused down the screen, followed
  as the copper moves their pointers), attached pairs, and their priorities against the playfields (BPLCON2).
  `m.screenshot(path)` saves the last frame; `m.line_palettes` holds each line's palette.
- **Blitter**, area mode with shifts, masks, minterms, descending mode and fill.
- **Traps**: `m.trap(addr, fn)` calls `fn(m)` before the instruction at `addr` (return True to return from the
  routine); `m.replace(addr, fn)` swaps a routine for a Python one; `m.serve_sector_loader(addr)` answers a
  game's own sector loader from the disk image (start sector, count and destination in registers).
- **Watchpoints** (`watch(lo, hi)`, `accesses()`), **save states** (`save_state`, `load_state`), **coverage**
  (`coverage()`, every instruction address run) and **profiling** (`counts()`, executions per instruction), the
  last three kept in C so they cost almost nothing.

Not emulated: sprites written by the CPU straight to their data registers, blitter line mode, sound output (Paula's registers are kept for reading; `paula.py`
renders them), the disk hardware itself, memory beyond 512 KB of chip.

Reference: the Amiga Hardware Reference Manual (an HTML copy is on discmaster.textfiles.com, from the Amiga
Developer CD v2.1).

## What came from Wreckers, and what stayed there

The Wreckers tools (`examples/wreckers/tools/`, `examples/wreckers/build/ui/`) were sorted into three groups. The
Wreckers tools themselves are unchanged and keep working with the kit (they import `amiga`, `packers`, `pic`,
`paula` from `tools/`).

| Kind | Wreckers tool | In the kit |
|---|---|---|
| generic | `play.py` (scripted input, joydat) | `emu/inputscript.py`, `emu/play.py` |
| generic | `cover.py`, `profile.py`, `snapshot.py`, `finder.py`, `crop.py` | `emu/cover.py`, `emu/hotspots.py`, `emu/snapshot.py`, `emu/finder.py`, `gfx/crop.py` (+ `pic.read_png`) |
| generic | `noaddresses.mjs`, `sources.mjs`, `samecode.mjs` | `js/AddressLint.ts`, `js/SourceTrail.ts`, `js/CommentOnlyCheck.ts` |
| partly | `wreckers.py` (how the game boots) | the game profile interface, `emu/game.py`; `examples/tiny_game.py` |
| partly | `files.py` (the file table at $6F6) | `disk/filetable.py` |
| partly | `movetrace.py`, `stationtrace.py`, `movecheck.mjs`, `stationcheck.mjs` | `emu/tracer.py` (reproduces movetrace exactly), `emu/tracediff.py` |
| partly | `sounds.py` (standalone driver, capture) | `sound/replayer.py` (renders Wreckers' tune 1 byte-identical) |
| partly | `sprites.py`, `findsprites.py`, `export.py` tiles, `screens.py` indices, `build/ui/hudgfx.py`, `pointer.py` | `gfx/planar.py`, `gfx/frametables.py` |
| partly | `build/ui/fonts.py` | `gfx/font.py` |
| partly | `build/ui/strings.py`, the symbol table extraction (`notes/sound.md`) | `program/strings.py`, `program/symtab.py` |
| partly | `hud_palette.py`, `build/ui/shot.py` (palette, copper reading) | `gfx/palette.py`, `gfx/copper.py` |
| Wreckers-only | `export.py`, `frontend_*.py`, `screens*.py`, `menu_scanner_*`, `terminals_*.py`, `battlepod*.py`, `bulbscreen.py`, `factoryscreen.py`, `commander.py`, `dossier*.py`, `droidlift*.py`, `dumpmap.py`, `overlay.py`, `occluders.py`, `slot_base.py`, `hum_retunes.py`, `remake_assets.mjs`, `checks/*`, `build/ui/drive.py`, `messages.py`, `bin.py` | stay in `examples/wreckers`: they read Wreckers' own formats and addresses or drive its remake |

New, not from Wreckers (needed for games on AmigaDOS disks): `adf.py --extract`, `disk/hunk.py`, `gfx/ilbm.py`,
`disk/packscan.py`.

## Lessons

See [docs/08-pitfalls.md](docs/08-pitfalls.md). The short version: Unicorn's 68000 is not usable (Musashi is
exact); save states store registers, not Musashi's context; a packer's checksum covers its input, not its output;
recursive descent needs coverage for interrupt handlers and computed jumps; the screen shows the state of the pass
before; inject scripted input through the game's own input routine.

## Remake classes (js/)

TypeScript classes a remake uses at run time on the original's art, moved out of Tenkai (a game engine) on
2026-10-12. Each is a module with one default-exported class; specs in `spec/` (Vitest: `npm test` from the Tenkai repository root runs them with the rest, or
`node_modules/.bin/vitest run --project amiga`).

| Class | |
|---|---|
| `js/PixelRegions.ts` | regions of a captured picture's pixels: `flood(start, through, { diagonal })` (what a flood fill reaches), `islands(solid, { diagonal })` (joined pixels), `hollows(solid, r)` (holes inside solid parts), `edge(i)`; on pixel indexes and the caller's tests, for RGBA data or any mask. Wreckers cuts its HUD panel and clears its screens' outsides with it |
| `js/FontCleaner.ts` | an old font drawn in broken strokes mended: `rows(rows, width)` and `glyphs(list, width)` for rows of bits, `image(image, cell)` for a sheet; a gap is filled where a vertical stroke runs through it. Wreckers cleans its large font with it |
