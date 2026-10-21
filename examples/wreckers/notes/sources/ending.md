# Sources: ending

Where `remake/src/ending.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 1 | L_1765E | // How a game ends (notes/frontend.md sections 4 and 5): the end sequence (L_1765E) for the self-destruct and |
| 2 | L_23A34 | // for a bulb that explodes, and the high score table (L_23A34, mode 11) that every ending comes to. Timed in |
| 18 | F_24500, F_2453A, F_2503C | // the end picture and frames (F_24500, before the fade), the interior tiles again (F_2453A and F_2503C, after |
| 19 | F_2503C, F_23F7A | // the end sequence's last fade), the table's set-up (F_2503C, the screens cleared, F_23F7A) |
| 27 | L_FC02, F_F2B2 | * @param {string} options.text 'bulb' (L_FC02) or 'destruct' (the countdown, F_F2B2) |
| 28 | $2388B | * @param {number} options.bulb the bulb that exploded, 0-3 (its word patched in at $2388B) |
| 42 | $13404, F_127F2 | // The three lines as glyph numbers ($13404), each wrapped at 30 characters (F_127F2), the bulb's word in |
| 49 | F_24500, F_23952 | // F_24500 (the game's screen still shown), then F_23952 (both palettes, 16 steps of 4 frames) from it |
| 74 | $3807C | // The picture into the back buffer, step 0 over it ($3807C 0: the step moves on to 1 at once), the |
| 75 | F_2392C, $17B50 | // palette black; two frames, then F_2392C: 16 steps of 3 frames to $17B50 |
| 93 | $23868 | // The music stopped, effect 1 on channel 0; the text from its first line ($23868 0) |
| 107 | $FFFF, F_23952 | // A busy wait (dbra $FFFF, about 5 frames), then F_23952 to black |
| 124 | $17718, $3807C, F_17B10, F_12DD0 | // One pass of the loop at $17718: the counter $3807C, the picture redrawn (F_17B10), the text (F_12DD0); |
| 125 | F_177D6 | // when the text is over the loop ends, else the animation step (F_177D6) |
| 137 | F_12DD0, $12DCE | // F_12DD0: $12DCE counts 1..47 then 0 and the next line: each line 48 passes; typed one character a pass, |
| 150 | F_13038 | // F_13038: c + 1 glyphs from the top left in colour 13; at the end of the text the cursor blinks (bit 2 |
| 151 | $3807C | // of $3807C), before it it is steady |
| 178 | F_177D6, $17792, $17986, $3807C | // F_177D6: step $17792 of the 37 at $17986; it moves on after passes where $3807C is even (a frame step |
| 191 | $884 | // All 16 colours of both palettes one colour ($884 with the explosion on all four channels), or 0: the |
| 192 | $17B50 | // palette $17B50 back |
| 203 | $17B50 | // After a flash (colours 0 and 1 not those of $17B50) the palette comes back |
| 205 | $1F0 | // Drawn (w >> 4) words wide at (x & $1F0) + 16, y; colour 0 transparent |
| 217 | F_13106, $13404 | // A text as the large font's glyph numbers (F_13106 through $13404) |
| 222 | F_127F2 | // F_127F2: from 'width' on, the space at or before every 'width'-th place becomes a new line ($48) |
