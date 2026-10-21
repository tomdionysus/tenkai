# Sources: PromotionLetter

Where `remake/src/PromotionLetter.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 4 | $27AC, F_1E882, F_1E89C | // $27AC). Its screen is drawn into the view every tick from the station's state (F_1E882, F_1E89C): the frame, |
| 7 | $1EA58 | // the table $1EA58 and nine routines, some of which patch the text) and, during the self-destruct, the time |
| 10 | L_1EBB8 | // When a promotion is waiting for the officer under control, the push shows the letter instead (L_1EBB8): the |
| 12 | F_1EF4C | // it waits for fire, the left button, Space or Q, and fades back to play (F_1EF4C). The game is suspended |
| 17 | F_D6D0 | // The score for a promotion: F_D6D0 with 0625 (BCD), rank + 1 times |
| 21 | F_23952, F_1EC7E, F_2392C | //   F_23952 fade out: 1 + 16 x 4; the drawing (F_1EC7E twice and the copy) 12; F_2392C fade up: 1 + 16 x 3 |
| 22 | F_1EF4C, F_2392C | //   leaving (F_1EF4C): F_2392C to black 1 + 16 x 3; the play screen redrawn 28; two silent ticks 3 apart, 3 |
| 64 | F_D6D0 | *   score(points)  add to the score (F_D6D0, which adds only while an officer is alive) |
| 65 | F_1E68E | *   ticker()       reset the status line (F_1E68E: message 0 still scrolling is cut off) |
| 66 | F_1F038 | *   silentTick()   one tick of the game without input (F_1F038), twice on the way back |
| 68 | $26B4 | *                  channel 0 if $26B4 is set, view recentred |
| 95 | L_1EBB8 | * L_1EBB8, for officer k now at 'rank' (1-7): the fanfare (tune 1) and the fade out begin. The game clears |
| 96 | $1F735 | * the pending letter ($1F735) and stops its ticks until 'done'. |
| 109 | F_1EC7E | // F_1EC7E: the whole screen cleared (no HUD), the portrait, the texts with the name and rank patched in |
| 110 | F_12A7A | // (F_12A7A: the name token into text 102, the rank token into text 103), the seal, the badge |
| 138 | $1696, L_1EBB8 | * buttons ($1696, cleared at the end of L_1EBB8) count only then; a key pressed during the fades is kept |
| 203 | F_2392C | // F_2392C's steps land in the colour registers late in the frame, after the copper has switched to the |
