# Sources: ViewPicture

Where `remake/src/ViewPicture.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 2 | $26E12 | // original's own state: the text list $26E12 (title, the four row labels and their colours, the message panel, |
| 3 | $C172, $B5EA | // CONFIRM), the icon list $C172 (the buttons' looks, the N and Y buttons), the hotspot group $B5EA ($10 the |
| 4 | $1FD65, $1FACE, $25452 | // buttons, $20 the confirmation), the confirmation flag $1FD65, the chosen routine $1FACE and the error $25452. |
| 6 | L_0A80 | // The game is frozen while the menu shows (the main loop's short path L_0A80): only this screen, the clicks, the |
| 8 | F_1F7AC, F_BCB6, F_1F804 | // original's order: F_1F7AC (the view cleared, the icons F_BCB6, the frame F_1F804, the desk and its monitor |
| 9 | F_1CD12, F_1F7CC, F_12C62 | // F_1CD12), then the overlay F_1F7CC (an error's text into the panel, the texts F_12C62). |
| 68 | F_6528 | // F_6528: the view cleared |
| 73 | F_BCB6, $C1A4 | // F_BCB6: icon n of the table $C1A4, 16 by 16, opaque |
| 83 | F_B22A, F_1CD12 | // An image (BackBuffer.indexed()) drawn where it is not transparent (F_B22A, F_1CD12's monitor rows: colour 0 is |
| 94 | F_DF78, F_DEF4 | // x_line F_DF78 / y_line F_DEF4 (the line lists): horizontal lines write whole 16-pixel groups in all four |
| 104 | F_12F68 | // F_12F68: the small font, 4 pixels apart, each 4 by 6 cell opaque (ink colour 15, the rest 0), from the byte |
| 146 | F_13038 | // F_13038: the large font, 8 pixels apart, only the ink drawn (in 'colour'); a line break 10 lines down; any |
