# Sources: ScreenText

Where `remake/src/ScreenText.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 1 | F_130EE | // The original's text preparation for the map and information screens (notes/screens.md section 6): F_130EE |
| 2 | $13244 | // turns a text into glyph codes in the buffer at $13244, expanding the word references and the four special |
| 3 | F_127F2, F_12F84, F_13038 | // characters; F_127F2 wraps it; F_12F84 (small font) and F_13038 (large font) read it, a count of characters at a |
| 11 | $13244 | // The buffer at $13244: 96 longs, filled with $FF before each text |
| 13 | $13404 | // ASCII to glyph ($13404, 96 bytes): '#' a new line, '.' $25, "'" $27, '_' $28, '?' $29, anything else unknown a |
| 31 | F_130EE | * F_130EE: 'text' (messages.json form: '{n}' is word n, the original's byte $80 + n) to glyph codes. The special |
| 34 | $8E16 | *   '*' its zone's word ($8E16 + 16 slot + 2): zones above 34 are the shuttle cars (35-38, word $44) and the |
| 36 | $13465 | *   '+' its destination's word (+$E); when the destination is its zone (+3) while the typing cursor is on ($13465, |
| 40 | $26368 | *   '-' the model's name, text class - 1 of the screens' table ($26368) |
| 90 | F_127F2 | * F_127F2: look 'width' characters on (33 on the map, 24 on the information screen); if the text has not ended |
| 105 | F_12608 | * What the drawing routines leave just behind their read pointer ('-1(a1)' in F_12608): the last character |
