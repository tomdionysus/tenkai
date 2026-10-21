# Sources: Aliens

Where `remake/src/Aliens.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 6 | $8E16 | // $8E16) with a state, zone and position; the few near the view also have a character record (up to 8, the |
| 25 | $1018C, $1018F | // The system zones (generator, air, gravity, droid factory: levels $1018C-$1018F) and their message bases |
| 45 | $18F92 | // Plasmozombs take no harm until a lull finds no aliens and no spores left ($18F92) |
| 50 | F_75D8 | // Each record slot's last animation: a new character there starts facing as it did (F_75D8) |
| 55 | $D71C, $D725 | // The wave clock ($D71C-$D725): between waves at the start, the first in 512 ticks |
| 62 | $5D05A | // Alien counts per zone, 2 an alien ($5D05A); the four system levels; the self-destruct |
| 76 | $0896, F_D3B0, F_7582 | * droids' and the officer's as the original's main loop does ($0896): waves (F_D3B0), streaming (F_7582, |
| 77 | F_74EE, F_83DE, F_7FF4, F_77C0, F_1D72 | * F_74EE), off screen (F_83DE), on-screen AI (F_7FF4, the end of F_77C0), movement (F_1D72), shots and |
| 78 | F_17D3E, F_EF48, F_FE84, F_F258 | * cooldowns (F_17D3E), then the station (F_EF48: counts F_FE84, levels F_F258). |
| 112 | F_EF48, F_FE84, F_F258 | // F_EF48's part: the zone counts (F_FE84), then every 8 ticks the system levels (F_F258) |
| 122 | F_D3B0, F_D4CC, F_D54E, F_D594 | // ---- Waves and spores (F_D3B0, F_D4CC, F_D54E, F_D594) |
| 155 | F_1F62C | // F_1F62C: the officer is promoted once a lull, and a running self-destruct is called off |
| 205 | F_D594, F_87BE | // Zone 0 until its first off-screen update works out the real one (F_D594, F_87BE) |
| 219 | F_8468 | // The stored map position (F_8468) |
| 231 | F_74EE, F_7582, F_7768 | // ---- Streaming between entities and records (F_74EE, F_7582, F_7768) |
| 233 | F_7582 | // F_7582: records whose characters are beyond the view +-$60 go back to their entities |
| 240 | $160 | // Kept while within x - $60 .. x + $160 and y - $60 .. y + $F0 of the view's origin, both ends included |
| 245 | F_74EE | // F_74EE: entities within the view +-$40 take a free record. It tests the entity's stored map position (+A, |
| 246 | F_8468 | // +C), which only an off-screen update or a release refreshes (F_8468): a spore just landed keeps the old one |
| 253 | $140 | // Taken within x - $40 .. x + $140 and y - $40 .. y + $D0, the upper ends excluded |
| 261 | F_75D8, F_24F4 | // F_75D8: a record for an entity: refused if its place is inside a rectangle that stops it (F_24F4); it |
| 266 | F_2B2A | // (F_2B2A, records 0-10); a plasmozomb's own contacts are its bump and grab (bump(), below) |
| 308 | F_7FF4, F_78A0, $804A | // ---- On screen (F_7FF4, F_78A0 and the state table $804A) |
| 311 | F_1D72 | // when it ends (F_1D72 starts a new script at once only for a command with bit 7 set). restart() is the $80 form. |
| 343 | F_80F2 | // F_80F2: drawn to a working cleaner in its zone, 4 units a tick in X and Y (no script, no walls); on reaching |
| 367 | F_8272 | // F_8272: the spore comes down 4 a tick to its height on the hull, then holds on |
| 384 | F_8234 | // F_8234: it wobbles on the hull, eating through, for 255 counts at one every other tick, then sprouts |
| 397 | F_82D8 | // F_82D8: wandering, in the big form while the officer is within 56 in X and Y, changing direction now and |
| 401 | F_82D8 | // An officer lies dead in this zone: the aliens shrink and gather round the body (F_82D8) |
| 425 | F_8066, F_7F56 | // F_8066: hunting, walking at the officer (F_7F56, within 4); there, the command is left as it is, so a grab |
| 427 | F_82D8 | // or no zone), at the first droid on screen (records 1-10) instead, and with none, wandering (F_82D8) |
| 440 | F_7F56 | // F_7F56: the command that steps towards (x, y), keeping to one axis until within 'near' of it |
| 462 | F_18A1C | // F_18A1C: in the big form and cooled down, look along the facing and to both sides for the officer; turn to |
| 474 | $18DF2 | // The three looks of each facing (table $18DF2): ahead, then the sides |
| 500 | F_2B2A | // A plasmozomb's step against the officer and the droids (F_2B2A), unless it is holding someone |
| 502 | F_2490 | // The zone follows each step (F_2490, zones 0-33 only) |
| 504 | F_28BE | // A wall turns an alien to the previous direction and holds its AI for 8 ticks (F_28BE) |
| 510 | L_28E4 | // the other axis first when walking at something (L_28E4) |
| 524 | F_32F2 | // F_32F2: through the hull and down to the deck, a small crawler |
| 538 | F_30E4 | // F_30E4: collisions on again |
| 541 | F_30F8 | // F_30F8: the splat is over |
| 547 | F_2B2A | // F_2B2A for a plasmozomb: the first of the officer and the droids (records 0-10) within 4 in X and Y and 32 in |
| 559 | L_2D04 | // L_2D04: turn away (no AI for 10 ticks) |
| 574 | F_302E | // Event 10 at the end of the grab (F_302E): the officer, if he can still be held, is turned, stopped and hurt |
| 584 | F_1809C | /** A shot hit an alien's record: it dies at once, for 25 points (F_1809C). */ |
| 594 | F_181FA, F_1826A, L_183B2 | // out it bursts into eight aliens, for 950 points (F_181FA, F_1826A, L_183B2). |
| 621 | F_2F36 | * A dead officer rises as a plasmozomb (F_2F36): entity 11 + his number, hunting, in a record of its own (or |
| 653 | F_8722, $8C58 | // ---- Off screen (F_8722 and the state table $8C58), six entities a tick |
| 661 | F_8D20 | // F_8D20: 32 a step down to the hull |
| 672 | F_8D52 | // F_8D52: 15 steps eating through, then down onto the deck |
| 693 | F_876A | // F_876A: too many aliens in a room, and they swarm to the system of their part of the station |
| 706 | F_A0F2 | // F_A0F2: round the room's four patrol points |
| 713 | F_8C7E | // F_8C7E: hunting the officer through the zones, or wandering when he is on the other deck |
| 731 | F_9FA2 | // F_9FA2: towards zone e.e through the zone graph, a door point at a time. Returns true on arrival. |
| 754 | L_9EEE | // L_9EEE: the neighbour of zone 'from', in the deck's list of zone sequences, nearest along it to 'to'. On the |
| 792 | F_8BB8 | // F_8BB8: 16 a step towards (x, y), the X axis first when the target is ahead in X. Returns true while still |
| 811 | F_FE84, F_F258, F_EF9E | // ---- The station (F_FE84, F_F258, F_EF9E) |
