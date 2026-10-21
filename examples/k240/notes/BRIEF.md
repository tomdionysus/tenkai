# K240: first look (2026-10-19)

Three AmigaDOS disks (OFS, DOS bootblocks), the PDX crack of the multi-language release ("M3").

## How it starts

- Disk 1 `s/startup-sequence`: `loader`, then `k240_1:intro`, then `k240_2:playk240`. Disk 2's runs `loader` and
  `BLH`. Disk 3 has a hard disk install (`Installer`, `Install-k240`, its startup `k240` assigning `k240_1:` to
  `k240_3:` to one folder). `idfile` on disks 1 and 2: "Hard disk ID file".
- An OS game: it loads files through AmigaDOS, so it runs in the kit's A500 emulator with a real Kickstart
  (`../../tools/amiga/native/a500`, `docs/09-a500-kickstart.md`), not the bare machine of the trackloaded games.

## Files

| Disk | Files |
|---|---|
| 1 | `loader` (7244, hunk executable, also on disk 2), `intro` (10932, hunk executable), `data1.bin` (217326), `data2.bin` (224060), `data3.bin` (377074): the intro's data, no packer the kit knows |
| 2 | `playk240` (469768, hunk executable: code 109020, data 94400, chip data 237880; unpacked), `BLH` (4184), `english.mgl`, `french.mgl`, `german.mgl` (the game's texts: a table of 16-bit offsets first), `lang.mgl`, `tetra.mgl`, `hologram.mgl`, `scenario/planet1-6.mgl` and `alienp1-6.mgl`, `aliens/a1-a5data1-4` |
| 3 | `shop1-6.mgl`, `outro1-3.mgl`, `wireplan.mgl`, `scitek.mgl`, `satpic.mgl`, `speech/*.MGL` (23 voice lines: ALERT, INBOUND, METEOR...), `checksum`, the installer |

`.mgl` files: no signature the kit knows; the first byte differs (1, 3, 5), likely the game's own packer or a
compression method number. To be found in `playk240`'s loading code.

## Open questions

- The `.mgl` format (packer, then each kind of data inside: pictures, scenarios, speech).
- `BLH` on disk 2 and the `data*.bin` files on disk 1.
- Memory: the program alone is about 441 KB with 238 KB of it chip; whether it needs more than 512 KB of chip, or
  expansion memory, in the emulator.
