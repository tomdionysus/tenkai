# Sources: Dossier

Where `remake/src/Dossier.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 1 | F_1EDAE | // The officer dossier (mode 9, F_1EDAE; notes/officers.md 2.4), opened by the '?' under a portrait on the commander |
| 2 | $26E76 | // screen: the screen cleared, the officer's portrait, his texts typed out ($26E76 through hinf_txt), his saved |
| 3 | F_FFCC, F_1EAA0, $1EB96 | // stats as bars (F_FFCC), a frame in his colour (F_1EAA0 with $1EB96), and the select and '?' icons. One pass of |
| 9 | $12DCC, $3800 | // The typing counter $12DCC: $78 when the dossier opens, up 1 a pass to $3800 at most. A pass draws counter + 1 |
| 11 | F_12DAC, F_13032, F_130B0 | // in the colour of the text it follows (F_12DAC, F_13032, F_130B0) |
| 14 | $13404 | // The large font's glyph codes (table $13404): digits, letters, space, '.', the block, apostrophe, underscore, '?' |
| 17 | F_FFCC, $39D8, $4018, $4658 | // The bars (F_FFCC: buffer offsets $39D8, $4018, $4658) |
| 20 | F_1EDAE | // After the lines, F_1EDAE clears the ends of the two horizontals (lines 3 and 199) outside the verticals |
| 54 | F_1ED0E | /** F_1ED0E: show officer k (0-2), of rank 0-7, with his saved stats (health, stamina, morale). */ |
| 77 | F_1ED5A | // Text n with its words: the officer's name (word 48) and rank (word 51) as F_1ED5A patches them |
| 87 | F_1EDAE | /** One pass of the main loop: the counter up, then the picture drawn again (F_1EDAE). */ |
| 119 | F_130B0 | // A glyph, ink only (F_130B0 keeps the pixels under its background) |
