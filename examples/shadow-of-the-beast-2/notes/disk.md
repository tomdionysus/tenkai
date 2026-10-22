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
| 0 | 1 | $2C00 | $28200 | $2B0 | the first stage (by the bootblock) |
| 885 | 1 | $2ADA4 | $48DDC | $16C04 | the intro's second part |
| 2518 | 1 | $73B80 | $9A64 | $40000 | (after the intro) |

## In the emulator

The kit's copper starts at address 0 when nothing has set it; on the real machine Kickstart's list is still
running when the game takes over. Run from 0, the copper writes rubbish to the custom chips (it clears bitplane DMA
after the game has set it), so the profile starts it on the game's own empty list at $1238.
