# Sources: Speech

Where `remake/src/Speech.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 2 | F_1246C | // the information screen (mode 2). F_1246C builds a list of lines from the droid's state, health, power, morale, |
| 3 | F_12608 | // the last thing that happened to it and the aliens in its zone; F_12608 types each line out a character a tick |
| 6 | $12424, $12447 | // The original keeps the list in a small block of memory ($12424-$12447: the current line, the typing counter, |
| 9 | F_D704 | // (F_D704), in the drawing step of the tick: the map and information screens replace the station view there. |
| 11 | F_130EE, F_127F2 | // Each tick the line is prepared as the original does (F_130EE, F_127F2: src/text.js) and left in 'typed' (the |
| 17 | $12455 | const BY_STATE = [3, 0, 6, 8, 255, 255, 0, 255, 8, 5, 6, 7, 8, 255, 255, 255, 255, 128] // $12455 |
| 18 | $12467 | const BY_LEVEL = [5, 3, 2, 255] // $12467: health, power or morale >> 6 |
| 19 | $1244A | const BY_CAUSE = [255, 7, 4, 4, 4, 7, 5] // $1244A |
| 20 | $12451 | const BY_ALIENS = [255, 1, 2, 3] // $12451 |
| 22 | $12424 | // Offsets in the block from $12424 |
| 32 | $4C242 | *   (the voice's random pitch, '$4C242'), 'texts' (messages.json text), 'words' (zone names) |
| 41 | F_12F68, F_13038 | // What F_12F68 / F_13038 draw this tick: { glyphs, count } (count + 1 characters), or null for nothing |
| 46 | L_BAC0, $BB00 | * L_BAC0 for a droid whose state has no report ($BB00): the list emptied (current -1, offset 0, list -1), to |
| 47 | F_1246C | * be built afresh (F_1246C) on the next tick. |
| 67 | F_1246C | * F_1246C: the list for the selected 'droid' ({ id, model, state, stats, cause, zone, e }, or the officer as |
| 68 | F_851A | * id 0), 'aliens' the zone counts (2 per alien). 'reason' 2 is F_851A's call for a droid that has just shut |
| 141 | $26250 | // The texts of the droid's group ($26250 by the class byte, 9 while out of control): the officer's (slot 0) |
| 149 | F_130EE | // What the special characters of F_130EE read: the droid's entity (its zone, destination, slot and model) |
| 167 | F_12608, $B5ED | * F_12608, once a tick on the map (mode 1) or information (mode 2) screen. 'viewing' is View Droid ($B5ED, |
| 188 | F_130EE, F_127F2 | // F_130EE with the cursor on, then F_127F2: the line being typed, kept for the drawing even if it ends now |
| 199 | F_125A4 | // The line is done: the list is built again (fresh values), keeping the place in it (F_125A4) |
| 207 | F_12F68, F_13032 | // F_12F68 (map) or F_13032 (information screen) draws count + 1 characters; the voice sounds while typing |
