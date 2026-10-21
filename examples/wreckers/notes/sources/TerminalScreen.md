# Sources: TerminalScreen

Where `remake/src/TerminalScreen.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 4 | $27AC, F_1E882, F_1E89C | // $27AC). Its screen is drawn into the view every tick from the station's state (F_1E882, F_1E89C): the frame, |
| 7 | $1EA58 | // the table $1EA58 and nine routines, some of which patch the text) and, during the self-destruct, the time |
| 10 | L_1EBB8 | // When a promotion is waiting for the officer under control, the push shows the letter instead (L_1EBB8): the |
| 12 | F_1EF4C | // it waits for fire, the left button, Space or Q, and fades back to play (F_1EF4C). The game is suspended |
| 29 | F_1E822, $1F735 | * What an opening shows (F_1E822): the letter when one is pending ($1F735) for the officer under control |
| 30 | $1F738, $1F736 | * ($1F738 = $1F736), else the terminal. A letter for another officer waits until he is back in control. |
| 36 | F_1E8AA | // ---- The status texts (F_1E8AA) |
| 39 | F_1E8AA, $1EA58 | * The status text for the officer's zone (F_1E8AA: the table $1EA58, a parameter and a routine for each zone 0-33, |
| 42 | $25F54 | * @param {number} zone the officer's current zone ($25F54) |
| 43 | $8E18 | * @param {number} openZone the zone the terminal was opened in ($8E18: what '*' prints, and routine 0's zone) |
| 59 | F_1E8FE, $8E18, $5D05A | // F_1E8FE: corridors and stores rooms: the infestation of zone $8E18 ($5D05A + zone) |
| 63 | F_1E916, $1D868 | // F_1E916: the bulb rooms, parameter the bulb ($1D868 + 2 bulb: +0 unstable, +1 heat, 8 cold) |
| 69 | F_1E932 | // F_1E932: the battlepods, generator above $18 |
| 73 | F_1E942 | // F_1E942: atmosphere control |
| 77 | F_1E952, $27B3C | // F_1E952: cryogenics. n = pods not $FF (a dead sleeper's too); its number word into $27B3C, the S of |
| 78 | $27B46, $27B48 | // LIFEFORMS ($27B46) a '$' (drawn as a space) for one, and the end byte $27B48 a 0 while the chamber is |
| 79 | $5D060 | // infested ($5D060 above $10), drawn as a space, so the text runs on into text 71 |
| 91 | F_1E9A4, $27BB7, $27BB9 | // F_1E9A4: gravity. Failing, "0.<d>0 G" with d = (gravity - $18) / 8 ($27BB7 '0', $27BB9 the digit) |
| 102 | F_1E9D8 | // F_1E9D8: the factory. Malfunctioning with 8 or more aliens in it (signed compare), closed with the |
| 104 | $27BE2, $27BE9 | // digit at $27BE2 (10 would be ':', drawn as a space) and the S of DROIDS ($27BE9) a space for one |
| 115 | F_1EA2A | // F_1EA2A: the generator, compared signed (bgt): levels from $80 read as negative, so a full generator |
| 120 | F_1EA3A | // F_1EA3A: the recharge unit |
| 142 | $1CD98 | // $1CD98: the monitor's counter, up 1 every tick the screen is drawn (never reset) |
| 154 | F_1E822, $8E18 | * Open (the rest of F_1E822 after the letter test): the location line is the officer's zone now ($8E18). |
| 165 | F_4EE0, F_1E882, F_A4B0, F_1E89C | * One logic tick in mode 7 (F_4EE0 -> F_1E882, F_A4B0 -> F_1E89C). 'state': |
| 169 | $5D05A | *   counts     aliens per zone, 2 each ($5D05A; the remake's aliens.counts) |
| 170 | $1018C, $1018F | *   levels     [generator, atmosphere, gravity, factory] ($1018C-$1018F; aliens.levels), 0-208 |
| 188 | F_1ED5A | // The value of each layout entry: the header's tokens as F_1ED5A patches them, the countdown's time "MM.SS" |
| 189 | $27BBF | // ($27BBF, patched every draw) |
| 205 | F_6528, F_BCB6 | // F_6528: the view cleared; F_BCB6: the quit icon (16 x 16, opaque) |
| 209 | F_1DB9C | // F_1DB9C: the frame's lines, in list order (the last, colour 0, trims the word-wide horizontals at x 271) |
| 215 | F_1CD12 | // F_1CD12: the desk (masked), then the monitor's 9 rows from row (counter & 31), worked out over the desk |
| 220 | F_12AC0, $26E3E | // F_12AC0: the layout $26E3E, 7 entries, or 9 with DESTRUCT and the time during the self-destruct |
| 224 | F_1E8AA | // F_1E8AA: the status, all at once |
