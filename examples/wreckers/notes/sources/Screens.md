# Sources: Screens

Where `remake/src/Screens.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 3 | $B5E8, $B5EA | // original's own state: the mode $B5E8, the hotspot group $B5EA (1 normal, 2 picking a room for orders), the |
| 4 | $B5EB, $B5EC, $B5ED, $C130, $C134 | // selected slot $B5EB, the room under the pointer $B5EC, View Droid $B5ED, the icons' looks ($C130 '?', $C134 '>', |
| 5 | $C138, $BEA3, $BEAF | // $C138 'V') and the two icon hotspots that can be switched off ($BEA3 '>', $BEAF 'V'). |
| 10 | F_649C, F_AEC4, F_D5FE | //   mode 1 (F_649C, then the overlay F_AEC4): the plan; the zones holding aliens recoloured (F_D5FE); while |
| 11 | F_B758 | //     picking, the room under the pointer flashing (F_B758); the markers of entities 0-13; the dots of the aliens |
| 12 | F_B0B0, F_12608, F_B1F6, F_BCB6 | //     eating through the hull (F_B0B0); the speech (F_12608, small font); the face (F_B1F6); the icons (F_BCB6); |
| 13 | F_13216 | //     while picking, the room's name (F_13216). With View Droid on, only the speech, face and icons, over the |
| 15 | F_6528, F_B148, F_D704 | //   mode 2 (F_6528, then F_B148): the view cleared; for a vacant slot the noise (F_D704 words) and the icons; |
| 16 | F_12CC4 | //     otherwise the speech (large font), the face, the icons, the labels and values (F_12CC4) and the three bars |
| 17 | F_FF8A | //     (F_FF8A). |
| 19 | F_6342, $6DAA | // The top left corner is the HUD's without the score box (F_6342 from $6DAA). |
| 34 | $BD2C | // Hotspot list sizes ($BD2C, count - 1): the map, picking a room (the 34 rooms on), the information screen |
| 49 | F_D704 | *   'random' the game's generator (F_D704, next() -> 16 bits: the vacant slot's noise draws 2,048 a tick), |
| 51 | $26368, $26C48 | *   'texts' (messages.json text: the screens' table $26368), 'word(n)' (the word table $26C48, with the current |
| 52 | F_1ED5A | *   officer's name 48, rank 51 and title 63 as F_1ED5A rewrites them), |
| 53 | $1C64 | *   'placed(channel)' the effect last placed on a channel ($1C64, null after a silence) |
| 54 | $1027C | * @param {StatBars} statBars The bars' shown lengths, shared with the officer dossier ($1027C) |
| 82 | $C130 | this.help = 1 // $C130: '?' icon 1, or 3 (red) on the information screen |
| 83 | $C134 | this.orders = 2 // $C134: '>' 2, 4 (red) while picking; 'M' 22, 23 for the officer |
| 84 | $C138 | this.viewIcon = 24 // $C138: 'V' 24, 25 (red) while viewing |
| 85 | $BEA3 | this.ordersGroup = 3 // $BEA3: '>' answers in groups 1 and 2, or not at all |
| 86 | $BEAF | this.viewGroup = 3 // $BEAF: 'V' likewise |
| 93 | $1027C | /** $1027C: the bars' shown lengths (health, power, morale), stepping towards value / 2. */ |
| 105 | F_BA28 | * A slot chosen (F_BA28: a HUD slot click, F1-F10, or a map marker): the map opens with it, or on the |
| 127 | F_B6E4 | * A press of a mouse button at (x, y) (F_B6E4 on this screen's hotspots: Q 13, '?' 30, '>' 31, 'V' 32, the |
| 131 | F_1246C, F_BC3E | *   F_1246C for the selected slot, or 'reset': the list emptied, src/speech.js reset), order (a zone: F_BC3E's |
| 133 | F_4C146, $1C62 | *   { id, channel } effects, { stop: true } the silence of F_4C146 ($1C62 = $FF, every channel $2F). |
| 146 | F_0F16 | /** The V key (F_0F16): View Droid, when its icon answers. */ |
| 153 | F_B9AC | /** Q, Space or the officer's death: back to play (F_B9AC). */ |
| 179 | F_BA70 | // F_BA70: the map (mode 1) for the selected slot, the '?' icon normal; the sound silenced and the plan put back |
| 180 | L_BAC0 | // unless View Droid stays on; then the speech starts again (L_BAC0) |
| 190 | L_BAC0, $BB00, F_1246C | // L_BAC0: by the selected entity's state ($BB00), its report built (F_1246C) or emptied |
| 196 | F_BC1A | // F_BC1A: room picking ends: the map's hotspots, group 1, '>' (or 'M' for the officer) normal |
| 203 | F_BB70 | // F_BB70: View Droid off (the plan back) |
| 210 | F_BB8C | // '?' (F_BB8C): the information screen (mode 2), or from it back to the map |
| 220 | F_BBBE | // '>' (F_BBBE): pick a room for the selected droid's orders (the 34 rooms answer, group 2), or stop picking |
| 232 | F_BC3E | // A room (F_BC3E): the order for a droid (the officer takes none), its report again, picking ends |
| 241 | F_BB12 | // 'V' (F_BB12): View Droid on (the station's tile map back, the hum, 'V' red; from the information screen to |
| 261 | F_B9AC | // F_B9AC: back to play: silence, the hum on channel 2, mode $FF, View Droid off, group 1 |
| 272 | F_B7CA | * F_B7CA (every frame in the original, here at each tick and after each action): the 'V' icon's look; for the |
| 313 | F_B7CA | * One pass of the main loop while mode 1 or 2 shows: F_B7CA, then the screen drawn as the original draws it |
| 316 | $3807C | *   'tick' the pass counter ($3807C, as the drawing reads it), |
| 317 | $1582, $1584 | *   'pointer' { x, y } (the pointer's top left on the screen, $1582/$1584), |
| 318 | $8E16 | *   'entities' the entity table's first 14 ($8E16: 0 the officer, 1-10 the droids, 11-13 the plasmozombs), each |
| 320 | $101A4 | *     map picture's pixel), cls ($101A4: 0 the officer, 1-8 the model, bit 7 being built, 9 and up the |
| 321 | $1011C | *     plasmozombs), stats ([health, power, morale], $1011C + 8 n) }, |
| 323 | $5D05A | *   'counts' the 34 zones' alien counts ($5D05A, 2 an alien), |
| 324 | $5C9F6, $1F738 | *   'suit' the officer in his spacesuit ($5C9F6), 'officer' the officer under control (0-2, $1F738), |
| 325 | $25F31, $8E17 | *   'officerState' (optional) his record's state ($25F31 / $8E17): $E or $F (dying) closes the screen. |
| 343 | F_D5FE | // F_D5FE: zones holding aliens, by their count (2 an alien): colour 14 up to 16, 10 up to 32, then 9 |
| 348 | F_B758 | // F_B758: while picking, the first room holding the pointer flashes, colour 15 - (tick & 7) |
| 418 | F_D634, $DC9A | // F_D634: in zone z's rectangle ($DC9A), every pixel with plane 3 set becomes colour 8 \| (~d2 & 7) |
| 430 | F_AEC4 | // F_AEC4: entities 0-13 but those in the factory (7) or none ($FF), 8 by 8 at the map position / 16 less (4, 8); |
| 467 | F_B0B0 | // F_B0B0: the aliens eating through the hull, 2 by 2 in colour 10 at the map position / 16 (the last column of |
| 478 | F_B1F6, F_B22A | // F_B1F6 / F_B22A: the selected slot's face, colour 0 transparent: the officer's portrait for class 0, none for |
| 494 | F_BCB6, $C130 | // F_BCB6 with the list $C130: '?', '>', 'V' and Q, 16 by 16, opaque |
| 509 | F_12F68 | // F_12F68: the small font, 4 pixels apart, each 4 by 6 cell opaque (ink colour 15, the rest 0), from the |
| 551 | F_13038 | // F_13038: the large font, 8 pixels apart, only the ink drawn (in 'colour'); a line break 10 lines down; any |
| 589 | F_130EE | // What F_130EE's special characters read: the selected slot's entity |
| 595 | F_12CC4 | // F_12CC4: the labels (texts 8-14; NAME and RANK for the officer) then the values: the number word, the model, |
| 628 | F_FF8A, $1011C | // F_FF8A: health, power and morale ($1011C + 8 slot) as bars from x 112 (src/StatBars.js) |
