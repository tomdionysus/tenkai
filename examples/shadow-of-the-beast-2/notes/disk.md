# The disks and the loader

Two trackloaded disks (no AmigaDOS file system), 901,120 bytes each, kept in `original/disk1.adf` and
`original/disk2.adf`. Disk 1 has a DOS bootblock; disk 2 has none.

## Boot

The bootblock reads $28200 bytes from disk 1 at offset $2C00 (sector 22 on) through trackdisk.device to $40000,
copies them to $2B0, takes over the machine (interrupts and DMA off, the stack at $256) and jumps to $2B0. That
first stage installs its own interrupt handlers (levels 1 to 6 at $123C, $1280, $12F6, $1332, $13CC, $1404),
clears $6C780 to $80000 and runs the intro from $598.

## The loader

The game's loader is at $2E4: d0 the byte offset on the disk, d1 the length, a0 where to. It works in tracks of
$1600 bytes (11 sectors). The game profile (`tools/beast.py`) answers it from the disk image.

| Frame | Disk | Offset | Length | To | What |
|---|---|---|---|---|---|
| 0 | 1 | $2C00 | $28200 | $2B0 | the first stage (by the bootblock) |
| 885 | 1 | $2ADA4 | $48DDC | $16C04 | the intro's second part |

## In the emulator

The kit's copper starts at address 0 when nothing has set it; on the real machine Kickstart's list is still
running when the game takes over. Run from 0, the copper writes rubbish to the custom chips (it clears bitplane DMA
after the game has set it), so the profile starts it on the game's own empty list at $1238.
