# Sources: PlayerOfficer

Where `remake/src/PlayerOfficer.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 20 | F_2F36 | * @param {function} parts.raise 'raise(x, y, z)': his corpse rises as a plasmozomb if a record is free (F_2F36) |
| 33 | $1011C, $18F6A, $19C16 | // Health, stamina, morale ($1011C), the damage a hit does him ($18F6A) and his fire cooldown ($19C16) |
| 47 | F_1809C, F_1826A | // Hit by a shot (F_1809C, F_1826A), a droid's or an alien's alike: the officer's stats fall by his damage row, |
| 51 | F_1826A, L_18308 | // Hit again while collapsing ($4E): his health is 0 already, so F_1826A takes him for dead again (L_18308) and |
| 52 | F_1E2F6 | // his collapse starts over (command $8F); the message is not posted twice (F_1E2F6 drops a repeat) |
| 63 | F_1FA8 | // Out of oxygen outside (F_1FA8): dead at once, message 43; he struggles, then floats. No plasmozomb. |
| 83 | F_2FF6, F_2F22, F_2F36 | * (F_2FF6, F_2F22, F_2F36). |
| 89 | F_2FF6 | // F_2FF6: the body falls (sample $80 on channel 3), then the death tune |
| 96 | F_2F36 | // No record for it (all hold plasmozombs): one more lying cycle, and try again (F_2F36) |
| 118 | $180C4 | // Shots pass characters in state 5 and $4F (F_projectileHit, $180C4): the dead officer only once he lies |
