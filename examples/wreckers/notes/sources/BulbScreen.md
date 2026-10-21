# Sources: BulbScreen

Where `remake/src/BulbScreen.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 5 | $1DF04, $4000 | // sin in the original's table ($1DF04: 360 words of amplitude $4000), scaled by $80 and the high word kept |
| 18 | F_1DA68 | // Each pass of the main loop (a logic tick) the figures turn: X phases by 3 f, Y phases by f (F_1DA68 for |
| 19 | F_1D96C | // each figure, then F_1D96C); measured in the emulator, the phases move once a tick, not once a frame |
| 42 | F_1DB12 | // Knobs at x 144 and 160, y = 110 - 16 f (F_1DB12) |
| 45 | F_1D9A0 | // The heat bar at x 280-281: up to 48 lines rising from line 107, then the rest from line 58 (F_1D9A0: line |
