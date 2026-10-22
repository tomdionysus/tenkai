# The disks and the loader

Two trackloaded disks (no AmigaDOS file system), 901,120 bytes each, kept in `original/disk1.adf` and
`original/disk2.adf`. Disk 1 has a DOS bootblock; disk 2 has none.

## Boot

The bootblock reads $28200 bytes from disk 1 at offset $2C00 (sector 22 on) through trackdisk.device to $40000,
copies them to $2B0, takes over the machine (interrupts and DMA off, the stack at $256) and jumps to $2B0. That
first stage installs its own interrupt handlers (levels 1 to 6 at $123C, $1280, $12F6, $1332, $13CC, $1404),
clears $6C780 to $80000 and runs the intro from $598.

## The loaders

Two, both working in tracks of $1600 bytes (11 sectors), both answered from the disk image in the drive by the game
profile (`tools/beast.py`):

- **$2E4**, the first stage's: d0 the byte offset on the disk, d1 the length, a0 where to.
- **$19C8**, used from the disk 2 prompt on: a1 points at a descriptor (the offset, its top byte $FF for data that
  is run once loaded; the length), a0 where to. It runs the drive itself (motor, steps to the track, waits for the
  drive to be ready), then reads raw MFM tracks with the disk DMA ($1B40) and decodes them ($1BAE), track by track
  from $1B28 (d3 the track, d4 the offset in it, a0 to a5 the bytes to fill). The profile answers $1B28 and has the
  kit's drive answer ready and at track 0. Next to it is an unpacker ($1958): a packed file read backwards, with four
  escape bytes (a run of one byte, three of a byte, two zeros, two $FF).

## Disk 2

At frame 4,000 the game asks for disk 2 ("PLEASE INSERT BEAST DISK 2. PRESS FIRE WHEN READY."). With disk 2 in the
drive and fire pressed, it reads 4 bytes at offset $10 of track 0 (the disk's identity) and goes on loading from
disk 2 to the title screen.

| Frame | Disk | Offset | Length | To | What |
|---|---|---|---|---|---|
| 0 | 1 | $2C00 | $28200 | $2B0 | the goblins' caves: their people and creatures (code, texts), at $A800 |
| 885 | 1 | $2ADA4 | $48DDC | $16C04 | the intro's second part |
| 2518 | 1 | $73B80 | $9A64 | $40000 | (after the intro) |

## In the emulator

The kit's copper starts at address 0 when nothing has set it; on the real machine Kickstart's list is still
running when the game takes over. Run from 0, the copper writes rubbish to the custom chips (it clears bitplane DMA
after the game has set it), so the profile starts it on the game's own empty list at $1238.

## The files

The game's file table (on disk 1 at offset $74F48, copied to $161E) lists 63 files: offset (its top byte $FF for code
run once loaded) and length. Files 0 to 10 are on disk 1, 11 to 62 on disk 2. `tools/files.py` cuts them out and
unpacks them: most are ByteKiller 1.3 as the game's $1826 reads it (the first long the packed length, bit 0 asking for
a run-length pass after; the last long the file's own first long), a few only run-length packed ($1958). The first
place's map, unpacked, is the same byte for byte as the game's in memory. The five files run once loaded (21, 45, 49,
50, 62) unpack themselves with their own code, the same 290-byte tail in each (`tools/runonce.py`; `files.py` uses it).
Where each file goes in memory and when it is loaded: `notes/flow.md`, `notes/places.md`.

| File | Disk | Offset | Packed | Unpacked | What |
|---|---|---|---|---|---|
| 0 | 1 | $07D5E4 | $04074 | not packed | the goblins' caves: their people and creatures (code, texts), at $A800 |
| 1 | 1 | $081658 | $0280C | $06400 | picture shown going into or out of the goblins' caves (a cave mouth; 256 x 160 x 5, palette $44EFE) |
| 2 | 1 | $083E64 | $0C3C8 | $12C00 | the goblins' caves: tiles (200) |
| 3 | 1 | $09022C | $00524 | $00F00 | the goblins' caves: map, 120 columns at $4E700 (map columns 120-239) |
| 4 | 1 | $090750 | $0151C | $01F80 | the goblins' caves: landscape (playfield 2, a wall of boulders) |
| 5 | 1 | $091C6C | $0A73C | $13DB8 | the goblins' caves: creature graphics, at $2E248 |
| 6 | 1 | $09C3A8 | $007F0 | $00DB0 | the goblins' caves: music player, at $F38A (with music on) |
| 7 | 1 | $09CB98 | $10410 | $1AE10 | the goblins' caves: music, at $1013A |
| 8 | 1 | $0ACFA8 | $01828 | $0186C | the goblins' caves: sounds, at $2AF4A (run-length packed) |
| 9 | 1 | $0AE7D0 | $00E10 | $00EF0 | the goblins' caves: sounds, at $2C7B6 (as file 16) |
| 10 | 1 | $0AF5E0 | $00B48 | $00BA2 | the goblins' caves: sounds, at $2D6A6 (as file 17) |
| 11 | 2 | $000000 | $04C18 | $09C40 | the title picture (320 x 200 x 5, palette $44FD2), at $641DC |
| 12 | 2 | $004C18 | $0271C | $090C4 | the title's moving pieces (blitted by $1F8C on), at $70400 |
| 13 | 2 | $007334 | $007FC | $00DA2 | the music player, at $EB7E |
| 14 | 2 | $007B30 | $0E9D8 | $16B68 | the music, at $F920 |
| 15 | 2 | $016508 | $01408 | $0173A | sounds, at $26488 |
| 16 | 2 | $017910 | $00E10 | $00EF0 | sounds, at $27BC2 (run-length packed) |
| 17 | 2 | $018720 | $00B48 | $00BA2 | sounds, at $28AB2 (run-length packed) |
| 18 | 2 | $019268 | $0CAA8 | $12C00 | Karamoon: tiles (200) |
| 19 | 2 | $025D10 | $00E84 | $02800 | Karamoon: map (320 columns), at $4D800; the crags', Barloom's and the hall's too |
| 20 | 2 | $026B94 | $0DDC8 | $17042 | Karamoon: creature graphics, at $2AFBE |
| 21 | 2 | $03495C | $01A8A | $03C28 (unpacks itself) | Karamoon: people and creatures (code, texts), at $AC00 |
| 22 | 2 | $0363E8 | $003A0 | $01F80 | Karamoon's landscape (playfield 2), also the crags', the plains' and Barloom's |
| 23 | 2 | $036788 | $01178 | $0196A | graphics shared by Karamoon, the crags and Barloom's, at $29654 (Barloom's: $291D2) |
| 24 | 2 | $037900 | $04F08 | $09000 | the crags: tiles 0-95 |
| 25 | 2 | $03C808 | $054A0 | $09C00 | the crags: tiles 96-199 (the outside's; reloaded leaving the hall and the tower) |
| 26 | 2 | $041CA8 | $0B26C | $14D20 | the crags: creature graphics, at $2D2E0 |
| 27 | 2 | $04CF14 | $03A34 | not packed | the crags: people and creatures (code, texts), at $AA00 |
| 28 | 2 | $050948 | $07DC8 | $0F5B4 | Barloom's: creature graphics, at $32A4C |
| 29 | 2 | $058710 | $041C8 | $07F10 | Barloom's: creature graphics, at $2AB3C |
| 30 | 2 | $05C8D8 | $045EC | not packed | Barloom's: people and creatures (code, texts), at $A300 |
| 31 | 2 | $060EC4 | $0353C | $09A80 | the tower: tiles 96-198 |
| 32 | 2 | $064400 | $00588 | $01F80 | the hall's and the tower's landscape (a hall with three windows) |
| 33 | 2 | $064988 | $01CE4 | $03000 | the hall: tiles 96-127 |
| 34 | 2 | $06666C | $001E0 | $00600 | the hall: tiles 136-139 |
| 35 | 2 | $06684C | $00B5C | $01F80 | the hall: tiles 176-196 |
| 36 | 2 | $0673A8 | $02EEC | $06400 | picture shown going into or out of the keep (a doorkeeper; 256 x 160 x 5, palette $44F18) |
| 37 | 2 | $06A294 | $02C44 | $07680 | the keep: tiles 0-78 |
| 38 | 2 | $06CED8 | $00B70 | $04800 | the keep: tiles 152-199 |
| 39 | 2 | $06DA48 | $0011C | $00640 | the keep: map, 50 columns at $4E0C0 (map columns 70-119) |
| 40 | 2 | $06DB64 | $04288 | $06400 | picture shown crossing to the lake and on the ferry (a boat; 256 x 160 x 5, palette $44F56) |
| 41 | 2 | $071DEC | $04228 | $0AC80 | the lake: tiles 85-199 |
| 42 | 2 | $076014 | $001D0 | $00C80 | the lake: map, 100 columns at $4E840 (map columns 130-229) |
| 43 | 2 | $0761E4 | $00628 | $01F80 | the lake: landscape (playfield 2, a domed silhouette) |
| 44 | 2 | $07680C | $0B00C | $13914 | the plains: creature graphics, at $2E6EC |
| 45 | 2 | $081818 | $01A1A | $030D4 (unpacks itself) | the plains (and the lake): people and creatures (code, texts), at $AC00; sets $458 for the ending |
| 46 | 2 | $083234 | $00478 | $01F40 | the plains: map, 250 columns (map columns 0-249) |
| 47 | 2 | $0836AC | $05914 | $09A80 | the plains: tiles 48-150 (read to $38000 or $6A5DC, unpacked to $55DDC) |
| 48 | 2 | $088FC0 | $00308 | $004B6 | the game-over tune's player, at $F0C6 |
| 49 | 2 | $0892C8 | $2C616 | $32A84 (unpacks itself) | the game-over tune, at $F57C (to $42000) |
| 50 | 2 | $0B58E0 | $0DBA6 | $0F778 (unpacks itself) | the game-over tune's rest, at $70400 |
| 51 | 2 | $0C3488 | $06E04 | $09C40 | the game-over picture (320 x 200 x 5, palette $44F94), at $641DC (run-length packed) |
| 52 | 2 | $0CA28C | $04C98 | $0B280 | the east of the plains: tiles 80-198 |
| 53 | 2 | $0CEF24 | $00060 | $00194 | the play's starting variables, at $2A8 (camera, map pointer, place, energy) |
| 54 | 2 | $0CEF84 | $04520 | $09C40 | the ending picture (320 x 200 x 5, palette $45010), at $515DC |
| 55 | 2 | $0D34A4 | $03A90 | $0684C | the hero's frames and the panel's sprites, at $46FB4 |
| 56 | 2 | $0D6F34 | $00250 | $00390 | the flask of energy, at $70000 |
| 57 | 2 | $0D7184 | $00438 | $00BA0 | pictures of the things lying in the world, at $45F34 ($91BE, $9C36) |
| 58 | 2 | $0D75BC | $00124 | $0019D | the font, at $50000 |
| 59 | 2 | $0D76E0 | $00664 | $0124C | the mace, read to $515DC and unpacked to $42000 |
| 60 | 2 | $0D7D44 | $00268 | $00640 | the item icons, at $50398 |
| 61 | 2 | $0D7FAC | $003FC | $00790 | at $457A4 (not identified) |
| 62 | 2 | $0D83A8 | $0130A | $01EBC (unpacks itself) | the play's tables (colour sets, sky gradients, copper lists, palettes) and the code of the objects drawn as sprites, at $4324C |
