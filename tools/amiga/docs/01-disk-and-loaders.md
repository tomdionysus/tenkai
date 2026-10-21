# Reading the disk and following the loaders

How a game's disk image was taken apart, from the first look to a list of its files. Worked through on Wreckers
(Audiogenic, 1991); the record is in `local/wreckers/TODO/COMPLETED/03d-wreckers.md` ("The disk") and `local/wreckers/notes/frontend.md`
(section 1), the tools in `local/wreckers/tools/wreckers.py` and `files.py`.

## 1. First look: what kind of disk is it

An ADF is the decoded contents of a double-density floppy: 80 cylinders x 2 heads x 11 sectors x 512 bytes =
901,120 bytes, sector n at offset 512n (a track is 5,632 bytes, a cylinder 11,264). The MFM encoding is already
undone, so copy protection that lives in the raw track format is gone; protection that checks a track's length
or reads a hidden sector will fail and must be patched or trapped.

```
python -I tools/adf.py game.adf --map
python -I tools/disk/packscan.py game.adf --entropy
```

- **Bootblock** (sectors 0-1, 1,024 bytes): `DOS` and a flags byte (bit 0 = FFS), a checksum, the root block
  number, then 68000 code from offset 12. A bootable disk always has it, even when it has no file system.
- **File system**: an OFS/FFS disk has its root block at sector 880 (type 2, secondary type 1). `adf.py
  --files` lists the files and `--extract=<dir>` writes them out; executables then go to `disk/hunk.py`.
- **No file system**: most games of the time are trackloaded. They read sectors with their own loader and keep
  their own table of where each file is. Wreckers is one: `adf.py` says "no AmigaDOS files".
- **The map**: entropy and zero-fill per cylinder. Packed data and random filler sit near 8 bits of entropy with
  no zero bytes; code, raw graphics and tables are lower; empty space is all zeros. It shows at a glance where
  the data is and which parts are packed.
- **Signatures**: `packscan.py` finds packer magic words (PP20, CrM!, IMP!, RNC), IFF FORMs, hunk headers and
  names left by crackers. Wreckers' cracked copy showed `TETRAGON` in its intro (a ByteKiller patched by
  Tetragon) and "CRACKED BY THE UNTOUCHABLE" in the bootblock text.

## 2. Follow the boot code

Disassemble the bootblock from offset 12 (`python -I tools/disasm.py game.adf c 3f4`, addresses as offsets in the bootblock): it is short, and it
always ends by loading something and jumping to it. Look for the trackdisk calls (`DoIO` through the exec
library base in a6 with an IORequest whose io_Offset / io_Length / io_Data say what is read) or, in a bootblock
that already took over the machine, direct disk hardware access (DSKPTH/DSKLEN at $DFF020/$DFF024).

Wreckers' bootblock loads $2800 bytes from disk offset $400 to $40000 (the cracker's intro, itself packed), then
$8C00 bytes from offset $3EC00, disables the system and jumps there. That block copies $8158 bytes of itself to
$440 and runs: the title program, with its own sector loader at $7D16 and a ByteKiller unpacker at $54A.

Write down for each stage: where it is on disk, where it is loaded, where it starts, and which registers it
receives. Wreckers' title program gets d0 = the chip memory block the bootblock allocated (below $80000 means a
512 KB machine). These facts become the game profile's `machine()` (see 04-emulator.md).

## 3. Find the sector loader and the file table

A trackloader is recognisable: it programs DSKPTH, DSKLEN (written twice to start DMA), waits on DSKBLK in INTREQ,
then decodes MFM (`and.l #$55555555`, shifts by 1, odd and even longwords). Its callers pass a start sector or
track, a count and a destination in registers. Once found:

- **In the emulator**, trap it and serve the read from the disk image: `m.serve_sector_loader(addr,
  sector='d1', count='d2', dest='a0')`. The real disk hardware is never emulated; the game's own loader is
  replaced at its entry. Wreckers needed two: the title program's ($7D16) and the main program's own copy
  ($24798) once the main program was unpacked (`local/wreckers/tools/wreckers.py`).
- **On disk**, the callers usually index a table with a file number. Wreckers' title program has one at $6F6:
  8-byte entries of start sector (word), sector count (word) and load address (long); the main program has
  another at $244D8.

```
python -I tools/disk/filetable.py game.adf loader.bin <table offset> <entries> out/ --format='>HHI'
```

cuts every file out of the image and tries to unpack each as ByteKiller (`local/wreckers/tools/files.py` did the
same for Wreckers' table). For Wreckers:

| File | Sectors | To | Contents |
|---|---|---|---|
| 0 | 182-231 | $AFB2 | title picture, 320 x 200, 16 colours (ByteKiller) |
| 1 | 593-622 | $AFB2 | second picture (ByteKiller) |
| 2 | 232-486 | $4F480 | the main program, self-unpacking LZ, 233,766 bytes to $7DC, run at $800 |
| 3 | 754-863 | $140B2 | music player and music (not packed) |
| 4, 5 | 142-181, 22-101 | $25482 | preloaded only on machines with more than 512 KB (ByteKiller) |

## 4. Account for every sector

Mark which sectors each file covers and look at what is left (the `--map` output helps). Unaccounted stretches
are either data loaded by a later stage (another file table in the main program), filler written by the
mastering tool, or leftovers. Wreckers' main program table added the interior tiles (sectors 22-101), sectors
102-141, 142-181 and the sound driver (624-753); sectors 864 on are filler.

## Tools

| Tool | Use |
|---|---|
| `tools/adf.py` | bootblock, OFS/FFS file list and extraction, entropy map |
| `tools/disk/packscan.py` | packer signatures and dense (packed) stretches |
| `tools/disasm.py` | linear disassembly of the bootblock or a loader |
| `tools/disk/filetable.py` | cut files out using the game's own table, unpack ByteKiller ones |
| `tools/disk/hunk.py` | AmigaDOS executables: list hunks, relocate into one image |
| `amiga.Amiga.serve_sector_loader` | answer a game's sector loader from the image while it runs |
