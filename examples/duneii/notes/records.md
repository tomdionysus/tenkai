# The game's records in memory (units, structures, teams, houses, tiles)

Proven from the program (`build/exe/hunks.bin`, listings in `listings/game`); OpenDUNE's structures (`Object`,
`Unit`, `Structure`, `Team`, `House`, `Tile`) are the guide and fit field for field, with Amiga differences noted.
"Proven" marks a field whose meaning is shown by code (routine given); the rest follow OpenDUNE's order and size and
fill the bytes between proven fields, to be confirmed by the emulator traces.

Bit fields: the compiler (SAS/C) packs them low bit first in 16-bit words. A 32-bit flag set is two words: bits 0-15
in the first (its low byte, holding bits 0-7, is the word's second byte), bits 16-31 in the second.

## Pools and globals

| What | Where | Size |
|---|---|---|
| Unit pool | pointer at $3ec20 (buffer 9 + $6180, after the map) | 102 units of $8a (138) bytes = $36fc; cleared by `F_22100` |
| Unit found-list | $3c630 (pointers), count $3ec24 (word) | rebuilt by `L_2213e`; units added on allocate, removed on free |
| Unit find record | default at $3c7c8: { houseID, type, last index } (words) | `F_221ce` Unit_Find(find, house, type), `F_22202` Unit_FindNext(find) (house -1 / type -1 = any; units off the map skipped unless $3f92a) |
| Structure pool | pointer at $3ec30 | 82 of $5e (94) bytes = $1e1c |
| Structure found-list | $3c818, count $3ec34; find record $3c9b0 | `F_228d6` Structure_Find(find, house, type), `F_2290a` Structure_FindNext |
| Team pool | pointer at $3ec28 | 16 of $54 (84) bytes = $540 |
| Team found-list | $3c7d0, count $3ec2c; find record $3c810 { houseID, -, last } | `F_225f4` Team_Find(find, house), `F_22620` Team_FindNext |
| House pool | pointer at $3ec38 | 6 of $42 (66) bytes = $18c |
| House found-list | $3c9b8, count $3ec3c; find record $3c9d0 | `F_22cf0` House_Find, `F_22d12` House_FindNext; `F_22cca` House_Get_ByIndex(i) (null unless used) |
| Unit info | $3ee00, 27 x $5c (92); pointers by type at $3f7b4 | |
| Structure info | $3e082, 19 x $62 (98); pointers by type at $3e9dc | |
| House info | $3f866, 6 x $1e (30) | +$8 degradingAmount (structure loop) |

| Global | Meaning | Proof |
|---|---|---|
| $45784 (l) | g_timerGame: the game's tick counter | every loop's timers compare with it |
| $43db4 (l) | the current unit (scripts' g_scriptCurrentUnit) | `F_2a876` sets it per unit |
| $43db8 (l) | the current unit's info | `F_2a876`: `$3f7b4[type]` |
| $3cde0 (l) | the current structure | `F_28178` |
| $3cde4 (l) | the current structure's info | `F_28178`: `$3e9dc[type]` |
| $40d9c (l) | the current team | team script functions |
| $3f9b8 (l) | the current object (unit or structure) | both loops |
| $3f9b4 (l) | the current object's house | both loops, team loop |
| $3feea (w) | the player's house number | many |
| $3feec (l) | the player's house record | `F_22010`, structure loop |
| $3f920 (w) | the campaign number (g_campaignID) | structure loop: AI build speed cap 20 x campaign + 95; degrading from campaign 2 |
| $3f92a (w) | g_validateStrictIfZero (finds include units off the map when set) | `F_22202` |
| $3f9ae (w) | script speed: a unit on screen runs 5 x this + 1 instructions a script tick | `F_2a876` |
| $3f96c / $3f982 / $3f998 | the UNIT / BUILD / TEAM script infos | loaders at $d354 (UNIT, $3f96c, functions $43cb4), $d676 (TEAM, $3f998, functions $40da0), $d68c (BUILD, $3f982, functions $40cd8). Note: notes/scripts.md has BUILD and TEAM's infos swapped |

## The game loops (per call from the main loop; times in game ticks)

- `F_2a876` GameLoop_Unit (called from $75f2). Timers: $43dbc movement (every 2; the PC: 3), $43dc0 rotation
  (Tools_AdjustToGameSpeed(1, 0, 2, false) = `F_2d082`; the PC: (4, 2, 8, true)), $43dc4 blinking (3), $43dc8 turret
  aim (20), $43dcc script (5), $43dd0 animation (5), $43dd4 deviation (60). For each unit (Unit_Find any): skip if off
  the map; set current unit, info, house; turret aim at targetAttack; movement (`F_2f000` Unit_MovementTick, then
  fireDelay); rotation (`F_2ee5c` Unit_Rotate, level 0 and turret); blinking ($70, flag bit 11, `F_104de`
  Unit_UpdateMap(2, u)); deviation (`F_2e91c`); off-map-tile check (`F_2d0ac`); animation (timer $72, spriteOffset $6f:
  smoking, ornithopter wings, harvester); script (delay $10, else run up to 5 x $3f9ae + 1 instructions, or 2 when off
  screen and the type lacks the no-slowdown flag; variables[3] = player house each time); then nextActionID ($51) is
  applied once currentDestination is clear (`F_2a784` Unit_SetAction).
- `F_28178` GameLoop_Structure (from $75e6). Timers: $40d40 structure update (Tools_AdjustToGameSpeed(15, 7, 30,
  false)), $40d3c degrading (10800, 5400, 21600; campaign > 1), $40d44 script (5), $40d48 palace countdown (60). Per
  structure: palace countdown; degrading (house info degradingAmount, +1 when not on concrete); upgrading (flag bit
  17, upgradeTimeLeft -5 a time at buildCredits / 40 credits); repairing (flag bit 13); building (state 1: countDown
  less the build speed, cost paid in buildCostRemainder steps; done: state 2 and, for the player, a message); the
  starport; AI rebuild ($2e list) and repairs for AI houses; the script: up to 3 instructions a script tick.
- `F_29ef4` GameLoop_Team (from $75bc). Timer $40ddc: every 5 + (random & 7). Each team of a house whose AI is
  active (house flag bit 3): delay $1c, else one script instruction.

## Object header (units and structures, $00-$47)

| Offset | Size | Field | Proof / notes |
|---|---|---|---|
| $00 | w | index | allocators |
| $02 | b | type | allocators, loops |
| $03 | b | linkedID ($ff none) | allocators |
| $04 | w | flags 0-15: 0 used, 1 allocated, 2 isNotOnMap, 3 isSmoking, 4 fireTwiceFlipFlop, 5 animationFlip, 6 bulletIsBig, 7 isWobbling, 8 inTransport, 9 byScenario, 10 degrades, 11 isHighlighted, 12 isDirty, 13 repairing, 14 onHold | used/allocated = 3 on allocate; 2 skipped by finds; 3 smoking animation; 9 Unit_GetInfo case 15; 10 degrading ($400); 11 blinking; 12 viewport redraw; 13, 14 structure loop ($9fff clears both) |
| $06 | w | flags 16-31: 16 isUnit, 17 upgrading | Unit_Allocate sets $06 = 1; structure loop tests $07 bit 1 |
| $08 | b | houseID | allocators, loops |
| $09 | b | seenByHouses (a bit per house) | Unit_GetInfo case 19 |
| $0a | l | position, tile32 as a long: **y in the high word ($0a), x in the low ($0c)**; tile = (y >> 8) * 64 + (x >> 8) | many (packing `(pos & $ff000000) >> 18` + `(pos & $ff00) >> 8`); the PC stores x first |
| $0e | w | hitpoints | Unit_GetInfo case 0, structure repair |
| $10 | w | script delay (ticks of the script timer) | loops; Script_General_Delay stores peek(0) / 5 here |
| $12 | $36 | script engine (notes/scripts.md): +0 ptr, +4 info, +8 return value, +$a frame pointer, +$b stack pointer, +$c variables[5] (variables[3] at $24 = player house), +$16 stack[15], +$34 subroutine flag | loops, Unit_Free / Structure_Free reset it with their info |

## Unit ($8a bytes)

| Offset | Size | Field | Proof / notes |
|---|---|---|---|
| $48 | w | (unused or alignment) | not seen used |
| $4a | l | currentDestination (tile32) | loop (nextAction waits for it clear); GetInfo 11 |
| $4e | w | originEncoded | GetInfo 6 (refinery found if 0 or a harvester) |
| $50 | b | actionID | loop (harvester animation when 5) |
| $51 | b | nextActionID ($ff none) | loop |
| $52 | b | fireDelay | loop (decremented on movement ticks); GetInfo 12 |
| $53 | b | (pad) | |
| $54 | w | distanceToDestination | OpenDUNE order |
| $56 | w | targetAttack (encoded index) | loop (turret aim); GetInfo 5 |
| $58 | w | targetMove (encoded index) | GetInfo 1 |
| $5a | b | amount (spice load; a sandworm starts at 3) | Unit_Allocate |
| $5b | b | deviated | OpenDUNE order |
| $5c | l | targetLast (tile32) | OpenDUNE order |
| $60 | l | targetPreLast (tile32) | OpenDUNE order |
| $64 | 3 | orientation[0]: speed, target ($65), current ($66) | GetInfo 4, 10 |
| $67 | 3 | orientation[1] (turret): speed, target ($68), current ($69) | GetInfo 16, 17 |
| $6a | b | speedPerTick | OpenDUNE order |
| $6b | b | speedRemainder | OpenDUNE order |
| $6c | b | speed | loop (with animation) |
| $6d | b | movingSpeed | GetInfo 9 |
| $6e | b | wobbleIndex | OpenDUNE order |
| $6f | b | spriteOffset (signed; animation frame) | loop |
| $70 | b | blinkCounter | loop |
| $71 | b | team (team index + 1; 0 none) | `F_22522` Unit_GetTeam, `F_28108` Unit_AddToTeam, `F_2813a` Unit_RemoveFromTeam |
| $72 | w | timer (animation) | loop |
| $74 | 4 | unknown (Amiga only?) | |
| $78 | l | a per-unit handle (allocated by `F_167a4` on allocate, freed by `F_16972`) | Amiga only (likely a sprite/drawing record) |
| $7c | 14 | route[14] ($ff = end; route[0] = $ff on allocate) | Unit_Allocate; ends at $8a |

Allocation (`F_22312` Unit_Allocate(index, type, house)): index 0 (or less) takes the first free slot in the type's
range (unit info indexStart..indexEnd, +$34/+$36), else that slot; refused when the house has unitCount >= unitCountMax,
unless the type's movement is winged (4) or slither (5), or $3f92a is set; clears $8a bytes; flags used +
allocated + isUnit; linkedID and route[0] $ff; the handle at $78; adds to the found-list; house unitCount + 1.
`F_22472` Unit_Free: resets the script, frees the handle, clears flags, removes from the list, house unitCount - 1.
`F_224f6` Unit_Get_ByIndex(i) (0-101).

## Structure ($5e bytes)

| Offset | Size | Field | Proof / notes |
|---|---|---|---|
| $48 | w | creatorHouseID | `F_1ea80` Structure_Create |
| $4a | w | rotationSpriteDiff (turrets: the icon map's turret base sprite) | Structure_Create (types 15, 16) |
| $4c | w | unknown | |
| $4e | w | objectType (what it builds; -1 none) | Structure_Create, structure loop |
| $50 | b | upgradeLevel | structure loop, Structure_Create |
| $51 | b | upgradeTimeLeft (100 when an upgrade is possible) | structure loop |
| $52 | w | countDown (build progress; the palace's countdown) | structure loop |
| $54 | w | buildCostRemainder | structure loop |
| $56 | w | state (-2 detect, -1 just built, 0 idle, 1 busy, 2 ready) | Structure_Create (-1, then `F_1fc7e` Structure_SetState(-2)); loop (1 = busy) |
| $58 | w | hitpointsMax | Structure_Create |
| $5a | l | a per-structure handle (`F_20f10`; freed by `F_168dc`) | Amiga only |

Allocation (`F_2298e` Structure_Allocate(index, type)): concrete 1x1 always slot 81, concrete 2x2 slot 80, wall
slot 79, others the first free of 0-78 (or the index given). `F_22a86` Structure_Free. `F_22b1c`
Structure_Get_ByIndex (0-81). `F_1ea80` Structure_Create(index, type, house, position).

## Team ($54 bytes)

| Offset | Size | Field | Proof / notes |
|---|---|---|---|
| $00 | w | index | `F_2269e` Team_Allocate |
| $02 | w | flags (bit 0 used) | Team_Allocate, finds |
| $04 | w | members | Unit_AddToTeam / RemoveFromTeam (maxMembers - members returned) |
| $06 | w | minMembers | `F_22726` Team_Create |
| $08 | w | maxMembers | Team_Create |
| $0a | w | movementType | Team_Create |
| $0c | w | action | Team_Create |
| $0e | w | actionStart | Team_Create |
| $10 | w | houseID | Team_Create, Team_FindNext |
| $12 | l | position (tile32) | OpenDUNE order |
| $16 | w | targetTile | OpenDUNE order |
| $18 | w | target | OpenDUNE order |
| $1a | w | unknown | |
| $1c | w | script delay | team loop |
| $1e | $36 | script engine (TEAM info $3f998), loaded at the team's action | Team_Create |

## House ($42 bytes)

| Offset | Size | Field | Proof / notes |
|---|---|---|---|
| $00 | w | index | `L_22c0e` House_Allocate |
| $02 | w | harvestersIncoming | OpenDUNE order |
| $04 | w | flags: 0 used, 1 human, 3 isAIActive | Allocate (1); structure loop ((flags & $a) == 8: AI active and not human); team loop |
| $06 | w | unitCount | Unit_Allocate / Unit_Free |
| $08 | w | unitCountMax (10 at start) | Unit_Allocate, pool reset |
| $0a | w | unitCountEnemy (player house: enemy units seen) | `F_22010` |
| $0c | w | unitCountAllied | `F_22010` |
| $0e | l | structuresBuilt (a bit per type) | OpenDUNE order |
| $12 | w | credits | structure loop (building, repairs, upgrades) |
| $14-$2b | | creditsStorage, powerProduction, powerUsage, windtrapCount, creditsQuota, palacePosition, timers (unit attack, sandworm, structure attack), starportTimeLeft | OpenDUNE order, to confirm |
| $2c | w | starportLinkedID ($ffff none) | House_Allocate |
| $2e | 20 | ai_structureRebuild[5]: { type, position } words | structure loop (AI rebuild) |

## Map tile (6 bytes; 64 x 64 at the pointer $3fe94)

| Offset | Bits | Field | Proof |
|---|---|---|---|
| $00 | long bits 23-31 | groundTileID (9) | viewport ($a494), map generator |
| $00 | long bits 16-22 | overlayTileID (7) | viewport (veiled sprite test) |
| $02 | w | unused (the rest of the long) | |
| $04 | bits 0-2 | houseID | viewport ($a4a4) |
| $04 | bit 3 | isUnveiled | viewport draws units only on unveiled tiles ($a576) |
| $04 | bits 4-7 | hasUnit, hasStructure, hasAnimation, hasExplosion | OpenDUNE order (bit 4 seen with units) |
| $05 | b | index (unit or structure index) | OpenDUNE |

## Indexes ("encoded" targets)

`F_27dc2` Tools_Index_Encode(index, type): type 1 unit, 2 structure (tile: 0). `F_27d0c` Tools_Index_IsValid,
`F_27d8a` Tools_Index_Decode, `F_27eea` Tools_Index_GetTile (tile32), `F_27e2c` Tools_Index_GetPackedTile,
`F_27f94` Tools_Index_GetUnit, `F_27fc0` Tools_Index_GetStructure, `F_27fec` Tools_Index_GetObject. The encoding
(OpenDUNE: $4000 | index unit, $8000 | index structure, else a packed tile) shows in GetInfo: `(targetAttack & $c000)
>> 14 == 1` is a unit.
