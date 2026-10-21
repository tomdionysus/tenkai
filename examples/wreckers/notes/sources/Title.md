# Sources: Title

Where `remake/src/Title.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 1 | $440 | // The title sequence: the title program (listings/title.asm, run at $440; notes/frontend.md section 1), which |
| 4 | F_0726, $11EA | //   1. the title picture fades in from black (F_0726, F_fade $11EA: 81 frames); |
| 6 | F_07A0 | //      the tune starting at their start, as F_07A0 starts it as soon as it is loaded); |
| 7 | F_0938 | //   3. the animated title (F_0938) until a key, fire or a click: one pass every 2 frames (the original's loop |
| 10 | F_0D10 | //   4. the credits (F_0D10): fade to black (81), the station picture unpacked (47) and faded in (81), five |
| 13 | $14106 | //   5. the music fades (the driver's $14106) and 201 frames later (L_start's wait) the title is done. |
| 25 | F_1032, $29E0 | // Unpacking the station picture (F_1032, ByteKiller, $29E0 bytes) between the fades: measured 47 frames |
| 27 | $14106, $8BC | // The tune's fade ($14106: master volume -1 every 3 player ticks, 64 steps) and the wait after it ($8BC) |
| 51 | F_0C96, $C26 | // The track: which of its 1,536 lines carry a strip line (F_0C96, from the ranges at $C26), and which. |
| 53 | $4FF | // tools/frontend_data.py), not the original's, and the counter's wrap ($4FF) is later to show it |
| 60 | $ED8 | // A glyph's colour for rows 0-3 and 4-7: the planes table $ED8 (14 and 13 of the station palette) |
| 71 | F_0726 | // F_0726: the picture unpacked into the screen, the palette black, then the fade |
| 79 | F_0938, $674, $7D04 | // F_0938: $674 cleared (a key pressed while loading is forgotten); the pass counter $7D04, the logo's |
| 80 | $990, $994, $C8C | // mask $990 and shading counter $994, the scroller's counter $C8C |
| 87 | F_0D10 | // F_0D10: fade to black from the title palette (the screen keeps the last pass) |
| 92 | F_1032, F_0FFE | // F_1032, F_0FFE: the station picture in both screens, fading in |
| 96 | $DD0, $DCC, $DEB, $DCE | // The pages' state: page ($DD0 / 4), characters shown ($DCC), hold ($DEB), erasing ($DCE), skipping |
| 97 | $DEC, $DEA | // ($DEC), the last page erased ($DEA) |
| 106 | L_0DB2 | // L_0DB2: the text area restored, one frame, swap; then the tune fades and the wait |
| 162 | F_0938 | // ---- the animated title (F_0938) ---- |
| 170 | F_0A74, F_0CEA, $4FF | // F_0A74: the column x 32-159 restored from the picture (F_0CEA), the counter moved on (0 at $4FF; later |
| 191 | F_09A6, $990 | // F_09A6: until bit 0 of the mask $990 is set, image 0 is ORed into the screen's bitplanes through it, the |
| 193 | $996, $994 | // the shading: image $996[($994 >> 2) & 7] copied whole (each held 4 passes: 0 1 2 3 3 2 1 0) |
| 211 | F_0D10 | // ---- the credits (F_0D10) ---- |
| 214 | F_0EF8, F_0DEE | // F_0EF8, F_0DEE, a frame, the swap |
| 232 | F_0EF8 | // F_0EF8: the top 65 lines x 256 pixels from the clean picture |
| 239 | F_0DEE | // F_0DEE: one pass of the page; true if it typed (and waited two frames more) |
