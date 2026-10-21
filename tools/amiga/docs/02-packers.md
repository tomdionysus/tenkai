# Packers: identifying and undoing them

Almost everything on a game disk of 1991 is packed. The approach that worked on Wreckers: find the unpacking
routine in the game's own code, translate it into Python line by line, and check the result independently. The
unpackers are in `tools/packers.py`; the notes are in `local/wreckers/TODO/COMPLETED/03d-wreckers.md` ("The disk") and
`local/wreckers/notes/frontend.md` (section 1.2, step 13).

## 1. Recognise packed data

- High entropy (near 8 bits a byte) and no runs of zeros (`adf.py --map`, `disk/packscan.py --entropy`).
- A magic word at the start: PowerPacker `PP20`, Crunch-Mania `CrM!`, Imploder `IMP!`, Rob Northen `RNC`
  (`packscan.py` knows these). Many packers have none.
- The loader calls an unpacker right after a file is read: a routine that reads a bit stream (`lsr.l #1,d0`,
  `addx`, `roxl`) and copies bytes backwards (`move.b -(a1),-(a2)` or with offsets), usually from the end.

## 2. Find the unpacker and read its trailer

Follow the code after the loader's call. Backward-working LZ packers of the time keep a trailer at the end of the
packed blob and read everything backwards from there:

- **ByteKiller 1.3** (and patched versions such as Tetragon's): the last three longwords are the first bit-word,
  a checksum and the unpacked length. The bit stream is read backwards a longword at a time; each refill shifts
  in a sentinel bit, so a longword is used up when shifting leaves zero. The checksum is the XOR of every
  longword read, and must come to 0. Wreckers' title program unpacks its pictures this way (title `$54A`).
- **The main program's LZ** (Wreckers file 2): self-unpacking, an unpacker at $4F480 with its data before it;
  the trailer is the unpacked length then the first bit-word, the stream is read like ByteKiller's, but there
  is no checksum, and each round is a literal run (3 bits, escaping to 4, 10 or 18) then a match (2 bits choose a
  length class, then offsets of 8, 12, 14 or 16 bits). `packers.decrunch_lz2`.

Translate the routine exactly, register by register (`a0` input pointer, `a2` output pointer, `d0` bit buffer,
`d5` checksum): `packers.decrunch` mirrors its 68000 original, which makes it easy to check against the listing
and to adapt to a patched variant.

## 3. Find where a blob ends

A loader often reads whole sectors, so the blob's true length is unknown and the trailer is somewhere inside the
last sector. `packers.find_end(data)` tries every even end position until the unpacked length is plausible and the
checksum comes out 0. For a format without a checksum, the length must come from the code (Wreckers' main program
is unpacked from $4F480 with its end at $6EB74, read from the call).

## 4. Check the result

- **The checksum covers the input, not the output.** A wrong translation can pass the checksum and still produce
  wrong bytes. Compare with an independent result: the same file unpacked by the game itself in the emulator
  (let the original unpacker run once and read memory), or by a second implementation.
- Disassemble the result: a program should decode cleanly from its entry point; a picture should look right when
  drawn (`gfx/planar.py`).

## 5. Unpack faster in the emulator

The game's own unpacker can be slow in a Python-driven emulator (Wreckers' flashes a colour register for every
byte, which costs a register write per byte). Replace it with the Python version once it is verified:

```python
def unpack(m):
    end, dest = m.reg('a0'), m.reg('a1')
    m.write(dest, decrunch_lz2(m.read(0, end), end))
m.replace(0x4f480, unpack)            # local/wreckers/tools/wreckers.py
```

## Tools

| Tool | Use |
|---|---|
| `tools/packers.py` | `decrunch` (ByteKiller 1.3, with checksum), `find_end`, `decrunch_lz2` |
| `tools/disk/packscan.py` | signatures and dense stretches |
| `tools/disk/filetable.py` | tries ByteKiller on each file of a file table |
| `amiga.Amiga.replace` | swap the game's unpacker for the Python one |
