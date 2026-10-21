# The program (unpacked DuneII)

`build/exe/hunks.bin` from $1088 (see `tools/unpack.py`). Compiled Westwood C, the same code base as the PC
version (OpenDUNE names fit), version string "V1.0". Small-data model: a4 = $449a8. Strings sit in the code hunk
next to the routines that use them. Names: `program-names.txt` (rd.py format).

## Memory

- Buffers: `F_bufferAddress(n)` ($34d88) returns `**($45638 + 4n)`. Buffer 9 holds the map: the map's 4096
  tiles of 6 bytes at buffer 9 + $180 (pointer at $3fe94), then (+$6180) the unit pool (102 units of 138 bytes,
  cleared by F_unitPoolInit, $22100), then more pools loaded after it. Buffer 8 is a scratch buffer the map
  generator clears ($6300 bytes).
- A map tile (6 bytes): long with the ground sprite in bits 23-31 (9 bits) and the overlay sprite in bits 16-22
  (7 bits); bytes 4 and 5 cleared by the generator (house, flags, as the PC's Tile).

## Random generator ($33bc4, called through $dc96)

Seed: a long at $45508; bytes 1-3 are the register (byte 0 unused). Each call:

    x = bit 1 of b3;  d = b3 >> 2
    b1 = b1 << 1 | x  (x = old bit 7 of b1);  b2 = b2 << 1 | x  (x = old bit 7 of b2)
    x = !x;  d = d - b3 - x;  x = bit 0 of d
    b3 = b3 >> 1 | x << 7
    return b3 ^ b2

The map generator seeds it with the scenario's Seed (`move.l d7, $45508`). Remake: `remake/src/Random.js`.

## Landscape generator ($c6bc)

One argument, the seed (long). Remake: `remake/src/MapGenerator.js`, which documents the steps. In short:
272 heights (rnd & 15, at most 10) in a grid area at buffer 9 (+0, before the map); (rnd & 15) + 1 bumps of 21
cells around random cells (`$3d00c`, clamped to 0-272: index 272 is one past the 272, read uncleared in the
original but zero in practice); (rnd & 3) + 1 pits; grid heights on every fourth tile; averaging pairs from the
table at `$3d022` (two halves alternating cell by cell; reads at y = 64 fall past the map, into the cleared unit
pool, so read as 0; writes past 4095 are skipped); a 3x3 average; thresholds (high = rnd & 15 clamped to 8-12,
low = min((rnd & 3) - 1 unsigned, high - 3)) into sand 0 / dunes 2 / rock 4 / mountain 6; edge pieces from the
4 neighbours (rock joins mountain, spice joins thick spice) offset by 0 (sand: always 0), $13 (dunes), 1 (rock),
$23 (mountain), $33 (spice), $43 (thick spice); tiles from ICON.MAP group 9; plain sand ($8f) becomes $8f-$91 at
random. Then the overlay field gets the veiled sprite ($3fe9c) and the ground sprites are copied to $418d0.

**No random spice** (the PC version's later generator adds spice fields itself): in this version the scenario's
MAP Field list places spice.

Checked: `tools/checks/mapcheck.py` runs the original routine in the kit's machine for every scenario's seed and
compares the 4096 ground tiles with MapGenerator: 66 of 66 identical. Assumption to confirm with a full-game trace:
the unit pool is clear when the map is generated (it is reset before a scenario loads), so reads past the map are
zeros.

## Tables (exported by `tools/export_tables.py` to `remake/data/*.json`)

| Table | Address | Entries | Notes |
|---|---|---|---|
| Structure info | $3e082 | 19 x 98 | Concrete 0, Concrete4 1, Palace 2, Light Factory 3, Heavy Factory 4, Hi-Tech 5, IX 6, WOR 7, Construction Yard 8, Windtrap 9, Barracks 10, Starport 11, Refinery 12, Repair 13, Wall 14, Turret 15, Rocket Turret 16, Spice Silo 17, Outpost 18 |
| Unit info | $3ee00 | 27 x 92 | Carryall 0, Ornithopter 1, Infantry 2, Troopers 3, Soldier 4, Trooper 5, Saboteur 6, Launcher 7, Deviator 8, Tank 9, Siege Tank 10, Devastator 11, Sonic Tank 12, Trike 13, Raider Trike 14, Quad 15, Harvester 16, MCV 17, Death Hand 18, Rocket 19, ARocket 20, GRocket 21, MiniRocket 22, Bullet 23, Sonic Blast 24, Sandworm 25, Frigate 26 |
| House info | $3f866 | 6 x 30 | Harkonnen 0, Atreides 1, Ordos 2, Fremen 3, Sardaukar 4, Mercenary 5 (scenario files use these numbers: SCENA001's Construction Yard is house 1) |
| Action info | $4089a | 14 x 12 | Attack 0 ... Destruct 13 |
| Landscape info | $3fef0 | 15 x 28 | see below |
| Movement names | $40094 | 6 pointers | Foot, Tracked, Harvester, Wheeled, Winged, Slither |

Units and structures share the object info (26 words; see the `fields` note in units.json). The bit fields
(objectFlags, unitFlags) are exported raw: SAS/C's bit order still to be confirmed against code that tests them.
Structures carry three pointers to animation scripts (not decoded).

Landscape info: stringId, word1, then 6 movement speed bytes (one per movement type), then 9 words. Named as the
PC's (letUnitWobble, isValidForStructure, isSand, isValidForStructure2, canBecomeSpice, craterType, radarColour,
spriteId, word13) but tentatively: the spice rows have 25 and 100 where sand has $ffff in "canBecomeSpice", which
looks more like a spice amount. Raw (speeds; then stringId, word1, words 5-13):

| Type | Speeds | Words |
|---|---|---|
| 0 | 112 112 112 160 255 192 | 00a8 006b 0000 0000 0001 0000 ffff 0001 0019 0025 0015 |
| 1 | 160 112 112 64 255 0 | 00a9 006d 0001 0000 0000 0000 0000 0001 0019 0027 0017 |
| 2 | 112 160 160 160 255 192 | 00aa 006c 0000 0000 0001 0000 ffff 0001 001b 0029 0016 |
| 3 | 112 160 160 160 255 192 | 00aa 006c 0000 0000 0001 0000 ffff 0001 001a 002b 0016 |
| 4 | 112 160 160 112 255 0 | 00a9 006d 0001 0001 0000 0001 0000 0002 0008 002d 0017 |
| 5 | 160 160 160 160 255 0 | 00a9 006d 0001 0001 0000 0001 0000 0002 0008 002f 0017 |
| 6 | 64 0 0 0 255 0 | 00ab 006e 0001 0000 0000 0000 0000 0000 001d 0031 0018 |
| 7 | 64 0 0 0 255 0 | 00ab 006e 0001 0000 0000 0000 0000 0000 001d 0033 0018 |
| 8 | 112 160 160 160 255 192 | 00ac 006a 0000 0000 0001 0000 0019 0001 0019 0025 0019 |
| 9 | 112 160 160 160 255 192 | 00ad 006a 0001 0000 0001 0000 0064 0001 0019 0025 0019 |
| 10 | 255 255 255 255 255 0 | 00e8 0041 0000 0001 0000 0000 0000 0002 001d 0033 0002 |
| 11 | 0 0 0 0 255 0 | 0104 004e 0000 0000 0000 0000 0000 0000 ffff 001f 000f |
| 12 | 0 0 0 0 255 0 | 00ae ffff 0000 0000 0000 0000 0000 0000 ffff 001f 0000 |
| 13 | 160 160 160 160 255 0 | 00a9 006d 0001 0001 0000 0001 0000 0002 0008 002f 0017 |
| 14 | 112 112 112 160 255 192 | 002d 006b 0000 0000 0001 0000 ffff 0001 0012 0039 0015 |

## Not found yet

- The game tick rate and main loop; the scenario loader (the tokenised INI reader); house colour remapping.
