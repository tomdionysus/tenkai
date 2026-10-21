# Sources: GameMenu

Where `remake/src/GameMenu.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 2 | $26E12 | // original's own state: the text list $26E12 (title, the four row labels and their colours, the message panel, |
| 3 | $C172, $B5EA | // CONFIRM), the icon list $C172 (the buttons' looks, the N and Y buttons), the hotspot group $B5EA ($10 the |
| 4 | $1FD65, $1FACE, $25452 | // buttons, $20 the confirmation), the confirmation flag $1FD65, the chosen routine $1FACE and the error $25452. |
| 6 | L_0A80 | // The game is frozen while the menu shows (the main loop's short path L_0A80): only this screen, the clicks, the |
| 8 | F_1F7AC, F_BCB6, F_1F804 | // original's order: F_1F7AC (the view cleared, the icons F_BCB6, the frame F_1F804, the desk and its monitor |
| 9 | F_1CD12, F_1F7CC, F_12C62 | // F_1CD12), then the overlay F_1F7CC (an error's text into the panel, the texts F_12C62). |
| 34 | $25452 | // The error codes ($25452) and the texts they show ($7C + code) |
| 37 | $1FA9E | // The button parameters (hotspots 19-27; the routine table $1FA9E) |
| 62 | $C172 | // Icon list entries ($C172 + 4 n): 0 quit, 1 '?', 2-9 NEW RS RL S L F HS HL, 10 N, 11 Y |
| 72 | $26368, $26C48 | * @param {object} messages data/messages.json (text: the screens' table $26368, words $26C48) |
| 84 | $1CD98 | // $1CD98: the monitor's counter, up 1 each pass that draws the desk (shared in the original with the data |
| 94 | F_1F770 | * F_1F770 (the lifeforce panel, hotspot 11, or G): tune 0 unless it is the current one (the game's part), mode 6, |
| 105 | F_1FA22, F_1FA1C | // F_1FA22 (and con_no F_1FA1C): no name entry, no confirmation, no directory, the buttons' group, the labels in |
| 121 | F_1F8BA | // F_1F8BA: a button (parameter 0-8): the label of its row highlighted (colour 14: RESTART for NEW, RAM for RS |
| 141 | L_1F986 | // L_1F986: CONFIRM in place of HISCORE (drawn in colour 0), HS and HL off, N and Y on, keys Y and N |
| 152 | F_1F9C2 | // con_yes F_1F9C2: reset, then the chosen routine (the game's callback) |
| 159 | F_1FA1C | // con_no F_1FA1C: reset, nothing done |
| 164 | F_B9AC | // F_B9AC: back to play: silence, the hum on channel 2, mode $FF |
| 172 | F_B6E4 | * A press of a mouse button at (x, y) in the 320 by 200 screen (F_B6E4 on the menu's hotspots: the quit icon |
| 178 | F_4C146 | *   effects, { stop: true } the silence of F_4C146. |
| 196 | $F3E | * A key (the main loop's table $F3E): Q or Space back to play, G the menu afresh, S and L their buttons (save |
| 227 | F_1F7AC | // gmenback F_1F7AC: kill_all (the characters' sprites, nothing here), the view cleared, the icons |
| 233 | F_1F804, $F000 | // F_1F804: planes 2 and 3 of the 16 pixels at (256, 67) set to $F000, then the frame |
| 236 | F_1CD12 | // F_1CD12: the desk (four 32 by 32 pieces, colour 0 transparent), then the monitor's 9 rows from row |
| 243 | F_1F7CC, F_12C62 | // gmendraw F_1F7CC: an error's text into the panel, then the text list (F_12C62) |
