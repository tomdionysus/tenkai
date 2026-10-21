# Sources: Droids

Where `remake/src/Droids.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 22 | F_7C9A, $7CDE | // A floating droid bobs (F_7C9A, '$7CDE') |
| 27 | $18DF2 | // The line tests of each facing, in order: ahead, the sides, behind (models 4-6 only) ($18DF2) |
| 30 | $A1D0 | // is then 34 + its place in the queue, a point of the table at $A1D0: the head's in the shaft, the others 16 |
| 34 | F_1C1C8 | // The arrival command's step for a droid put off off screen (F_1C1C8), by direction 1-4 (+X, +Y, -X, -Y) |
| 40 | $18F6A | * @param {object} damage The damage rows per class ($18F6A, from aliens.json) |
| 70 | F_75D8 | // Records 1-10, by slot, and each slot's last animation (F_75D8) |
| 72 | $A4A4 | // The elevator queue ($A4A4): the head, then 11 tail places; $FF free |
| 75 | $101A2 | // Out of control: the count that grows while the droid factory has failed ($101A2), and the recharge pad |
| 80 | F_80F2 | /** The cleaner (model 7) in a zone that is at work (states 0, 1, 6), for the aliens it pulls in (F_80F2). */ |
| 93 | F_BC3E | /** Give droid 'id' the order to go to 'zone' (F_BC3E). */ |
| 117 | F_840E, F_83DE | * aliens' and the officer's): streaming, off screen (F_840E, after the aliens' six in F_83DE), on-screen |
| 118 | F_77C0, F_18A96, F_1D72, F_17D3E | * AI (F_77C0: combat F_18A96, then the state routine), movement (F_1D72), cooldowns (F_17D3E), and the |
| 119 | F_EF48, F_F5A6, F_F748 | * station's rules (F_EF48: out of control F_F5A6 every 4 ticks, gravity F_F748). |
| 167 | F_74EE, F_7582 | // ---- Streaming, as for the aliens (F_74EE, F_7582) |
| 170 | F_8468 | // update or a release (F_8468), as the original streams by it |
| 176 | F_7582, F_74EE | // F_7582 and F_74EE, as for the aliens: records released beyond the view +-$60, taken within +-$40 |
| 196 | F_75D8 | // F_75D8, as for the aliens: the first free record of 1-10; refused inside a rectangle that stops it; it |
| 201 | F_2B2A | // Characters stop each other within 4 in X and Y and 32 in Z, edges included (F_2B2A) |
| 245 | F_18A96 | // F_18A96: a fighting model (1-6) in states 0, 1 or 6 looks along its lines for the nearest character; an |
| 265 | F_18BD4 | // Every character on screen but 'd' that the line tests see (F_18BD4 and the others): the officer, the droids |
| 266 | $19C1A | // and the aliens of the first five alien slots (records 11-15; the last three are never seen, $19C1A = 15), |
| 337 | F_7B6A | // A random walk: a new direction with probability 1/16 a tick (F_7B6A) |
| 342 | F_F748, F_7C9A, F_8938 | // ---- Gravity (F_F748, F_7C9A, F_8938) |
| 368 | F_F5A6, F_F668 | // ---- Out of control (F_F5A6, every 4 ticks; F_F668) |
| 499 | F_80F2 | /** An alien reached the cleaner: it costs 6 health, 4 power and 6 morale (F_80F2). */ |
| 511 | F_9E16 | // F_9E16: towards the destination through the zones' door points, within 4 |
| 512 | F_9E16 | // F_9E16: on to the next zone's door point, within 4; or, for the other deck, into the elevator queue and on |
| 549 | $A4A5 | // Join at the tail (the first free byte from $A4A5; the original does not check for a full queue): the |
| 564 | $A4A5, $A4AE, $A4A4, $A4AD | // The second becomes the head, everyone moving up a byte ($A4A5-$A4AE copied onto $A4A4-$A4AD) |
| 569 | F_1BFB4 | // F_1BFB4's first half, every tick before the cars: the head is kept only while riding or queued; the tail |
| 590 | $5CA00 | // What stops a queued droid acting: car 0 moving, the officer in the elevator's doorway ($5CA00), having |
| 591 | $5CA01 | // called it ($5CA01) or boarding any lift (state $10) |
| 598 | F_7D70 | // State 6 on screen (F_7D70): only the head, or the second with no head, acts. With car 0 at rest at this |
| 624 | F_2A78, F_2A92 | // Types 30 and 31, the shaft floor (F_2A78 upper, F_2A92 lower), for a droid stepping in: a rider passes; the |
| 658 | F_7E4A | // State 5 on screen (F_7E4A): placed on the car each tick by the rider record for its direction, standing |
| 672 | F_1C1C8 | * Car 0 has put droid 'id' off at its end (F_1C1C8): off screen, 16 units -X of the shaft (by the arrival |
| 712 | F_A086 | // F_A086: round the four patrol points of its zone, within 4 |
| 743 | F_28BE | // Ids up to 11 (F_28BE): turn back while stunned, else try the other axis first |
| 747 | $18F4A | // Shooting scripts fire at their end (event 1): models 1-3 every 5 ticks, 4-6 every 3 ($18F4A) |
| 758 | F_2B2A, L_2C7A | // A droid's step stopped by the officer or another droid (F_2B2A, L_2C7A): it is held 10 ticks ($A in +5). |
| 760 | L_2D04 | // (L_2D04) it is given the command to its side, ((animation - 3) & 3) + 1, unless that is its command |
| 763 | F_7C22 | // it instead (F_7C22), which operate() does. |
| 784 | F_30F8 | // A destroyed droid's spin is over (F_30F8): the slot is free again |
| 796 | F_1809C, F_181FA, F_1826A | // ---- Hits (F_1809C, F_181FA, F_1826A) |
| 810 | F_181FA, F_1826A | // Any shot takes the model's damage (F_181FA, F_1826A); the officer's also turns the droid to face him, and its |
| 822 | F_1826A | // F_1826A: the model's damage row taken from health, power and morale, stopping at the first to run out. Off |
| 823 | F_851A | // screen (F_851A, 'offScreen'), a droid being watched on the map or information screen says its last words |
| 824 | F_1246C | // instead of the message (F_1246C with d0 = 2), and a retreat on the lower deck posts nothing. |
| 854 | F_840E, F_851A | // ---- Off screen (F_840E: one update every 11 ticks; F_851A: fights with the aliens of its zone) |
| 866 | F_8B44 | // F_8B44: on its updates only, the car's position (no rider offset) |
| 906 | F_895E | // Off screen (F_895E): 16 units an update to the patient, then +8 an update to each value up to 192 |
| 928 | F_8C7E | // Hunting the officer (F_8C7E): across the zones to his, then at him; on the other deck, patrolling |
| 951 | F_9FA2 | // F_9FA2 for a droid: towards its destination a door point at a time, 16 units an update; for the other deck |
| 987 | F_8A5E | // State 6 off screen (F_8A5E): as on screen, but the head boards from where it stands, the queue moving up at |
| 1023 | F_8490 | // Off screen (F_8490): a doctor in its zone links to a droid there, not on screen, with any value below 128 |
| 1033 | F_851A | // F_851A: with aliens in its zone (c = 2 an alien, at most 8), a fighting model kills one with probability 1/2 |
