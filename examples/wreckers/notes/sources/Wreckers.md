# Sources: Wreckers

Where `remake/src/Wreckers.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 43 | F_2440 | // The original's projection: screen x = 2(Y - X + 1024), screen y = 3072 - X - Y - Z (F_2440) |
| 50 | F_EFEE | // The HUD's droid slots, 16 by 16 each (F_EFEE) |
| 190 | $26B3 | // $26B3: in an open cryo pod's rectangle this tick (keysAllowed) |
| 203 | F_6342, $6DAA | // The HUD without the score box (modes 1-8 and 12, F_6342: its corner from $6DAA, the view's part clear) |
| 225 | F_1F0EA | // and 8, F_1F0EA); the exported frames are Tweddell's |
| 232 | F_2B2A | // Characters stop each other within 4 in X and Y and 32 in Z, edges included (F_2B2A) |
| 246 | F_1F06A | // A pod's own occluder applies only while the pod is closed (F_1F06A) |
| 279 | $1C450, F_A5C6 | // to its right ($1C450, F_A5C6). Each piece is hidden by the occluders of the car's own zone (34 + car), |
| 344 | $1027C | // their bars share their shown lengths with the officer dossier's (mode 9), as the original's $1027C |
| 435 | F_5FFA | // The stars (F_5FFA): 128 points behind everything, moving at a quarter of the scroll, seen only where the map |
| 455 | $19C16 | // The commander's rate of fire, in ticks: Tweddell 4, Hambleton 3, Knight 5 ($19C16) |
| 460 | F_1F2F2, $88A | // A new game starts on the commander screen, all three asleep (F_1F2F2 from $88A), to tune 0 |
| 515 | F_25474 | // A new game (F_25474: the power-on state restored, then the commander screen) |
| 521 | L_23A34 | // Game over (L_23A34): the high score table, with the score and all three officers' ranks |
| 582 | F_283C | // The officer pushes into a hatch or a Battlepod bay door (F_283C): centred on it in X at once, open or not; if it is open he goes in |
| 600 | F_31D8, F_3134 | // The door scripts' end events while going through a hatch: 2 (F_31D8) out, 3 (F_3134) waiting to come in, |
| 601 | F_318E | // 4 (F_318E) in |
| 606 | F_31D8 | // A Battlepod bay (stops 0-3): once its door is closed, the pod (F_31D8's bay branch) |
| 646 | F_1D72, F_1FA8 | // The first step of drifting out comes in the same tick (F_1D72 runs F_1FA8 for him once outside mode is set) |
| 658 | F_31D8 | // Into the Battlepod from bay 'stop' (F_31D8): the officer is put away (out of the world, in no zone: $29), |
| 659 | $7000 | // the scroll goes far off ($7000) so nothing is streamed in, and the pod screen replaces the station view |
| 669 | F_1AAFE | // Docked (F_1AAFE): the officer back where he stood, walking out through the bay door, which opens |
| 670 | F_3134 | // (animation 8, command $82; event 3 then waits for the open door and walks him out, F_3134) |
| 687 | F_17D3E, F_60EE, F_4EE0 | // After the shots (F_17D3E's spray and jet, then F_60EE's doors, then the camera F_4EE0) |
| 692 | F_4EE0 | // F_4EE0 with the pod running: its background and stars instead of the camera (not while a screen is up) |
| 705 | F_B5EE, $1D68, $1D6A | // original takes clicks only with the pointer on (F_B5EE, refused while $1D68 or $1D6A is set). The keys have |
| 722 | F_1F770 | // F_1F770: the menu, afresh if it shows already |
| 730 | F_B966 | // F_B966: the scanner, or the next battlepod if it shows already |
| 748 | F_0ADA | // The menu's and the scanner's own keys while they show: S, L, Y, N and Space (F_0ADA leaves either). The keys of |
| 750 | F_0EEC | // rules; while paused (F_0EEC's loop) no key but P is read |
| 757 | F_0DBE | // F_0DBE (F_keysAllowed), the guard of F1-F10, Q, B and M (V runs it only for the dead officer's branch). Refused |
| 758 | $1D6A, $26B3 | // while he goes through a hatch or bay door ($1D6A); standing in an open cryo pod ($26B3) the answer is the wake |
| 759 | $26B4 | // latch ($26B4: woken there and not moved yet) and nothing else is asked; refused while he drifts out of an |
| 760 | $1D68, $1D69 | // airlock or is lowered into one ($1D68, $1D69), and on the commander screen and the letter (modes 8-10). With |
| 762 | F_1F2F2 | // brings the commander screen (F_1F2F2) and refuses. A lift ride and the Battlepod are not refused |
| 776 | F_0D8E, $F3E | // The main loop's keys (F_0D8E, the table $F3E) in the modes where the game reads them here: play and every |
| 777 | F_0EEC | // screen but the commander screen and the letter, whose keys update reads itself. P is read before (F_0EEC) |
| 779 | F_0E10 | // F1-F10 (F_0E10): the slot's map, or at the factory desk its command port |
| 781 | F_0E58, F_B9AC | // Q, and Escape (the remake's): back to play from any screen (F_0E58 -> F_B9AC) |
| 783 | F_0E7C | // G (F_0E7C): the menu, afresh if it shows; refused only in modes 8-11 (here: a key before it in the same |
| 786 | F_0E48, F_B966 | // B (F_0E48 -> F_B966): the scanner, or the next battlepod if it shows |
| 788 | F_0E38, F_1E396 | // M (F_0E38 -> F_1E396): the archive from any screen; again, back to play |
| 796 | F_0F16, F_0DBE | // V (F_0F16): F_0DBE for its dead officer's branch only (its answer is ignored), then View Droid on the map |
| 810 | F_BA28 | // F_BA28 from a key: at the factory desk (mode 4) command port n; otherwise slot n's map (or its information |
| 822 | F_B9AC | // F_B9AC from a key: whatever screen shows goes, the menu and the scanner with their own leaving |
| 945 | F_1F06A | // otherwise closed (a wall, closed tiles) (F_1F06A) |
| 962 | F_1EE46 | // Wake officer k in his pod (F_1EE46): his stats, damage and rate of fire, his colours; he stands facing -X |
| 989 | F_1EF4C | // F_1EF4C: the music stops; the hum on channel 2 and the wake sound on channel 0 |
| 996 | F_25FE | // The officer standing in an open pod (F_25FE): still for 16 ticks, he falls asleep there; 24 ticks later the |
| 1016 | F_1F2F2 | // Leave the officer under control (F_1F2F2): a corpse not yet risen rises now; his stats are saved; with all |
| 1028 | F_1F2F2 | // All three dead: straight to the high score table (F_1F2F2) |
| 1064 | F_0EEC | // Pause (P, F_0EEC: never refused, in every mode the main loop runs, so not the high score table): everything |
| 1075 | F_0DBE | // The promotion letter: the game frozen, the letter's own frames (50 a second). Q leaves it although F_0DBE |
| 1076 | F_0E58 | // refuses it in mode 10 (F_0E58's own branch); the other keys are refused |
| 1117 | F_0ADA, F_0D8E | // The main loop's keys: F_0ADA calls F_0D8E in every pass, the frozen menu's too |
| 1119 | L_0A80 | // The game control menu: the game frozen (the main loop's short path L_0A80) |
| 1121 | F_0ADA | // Dead: nothing happens by itself; Space, the fire keys or a click bring the commander screen (F_0ADA) |
| 1133 | $26B3, F_25FE, F_1D72 | // $26B3: standing in an open cryo pod, this tick (F_25FE sets it; cleared at the start of F_1D72) |
| 1159 | F_FE84 | // Channel 2: the hum, or the noise of the aliens in the officer's zone (F_FE84: min(4 x count, 48)) |
| 1160 | F_0932 | // (no hum outside: F_0932 does not restart it there) |
| 1219 | L_642E | // View Droid: the view on the selected droid (L_642E), moving between its ticks as the outside camera does, |
| 1242 | F_D3B0, F_4EE0 | // The scanner draws after the spores have moved (F_D3B0 before F_4EE0) |
| 1246 | F_EFEE, F_EF48 | // The droid slots (F_EFEE, from the station's systems F_EF48; in the frozen menu too) |
| 1254 | F_4FF8 | // The original's view origin, which decides which characters come on screen (F_4FF8, after movement): |
| 1258 | $7000 | // In the Battlepod the scroll is far off ($7000, $7000): nothing near the view |
| 1266 | F_74EE | // Characters come on screen only in play (F_74EE): not while a full screen (map, console, factory, terminal, |
| 1297 | $180C4 | // Shots pass characters in state 5 and $4F (F_projectileHit, $180C4): the dead officer only once he lies |
| 1303 | $B5EE | // F_pointerFrame ($B5EE, each frame): the officer collapsing or lying dead closes the map, scanner, factory, |
| 1318 | F_1BFB4, F_77C0 | // The lifts and the officer's command for this tick: the cars (F_1BFB4, at the start of F_77C0), boarding, |
| 1319 | F_0ADA | // riding and arriving, and his command from the keys (read by F_0ADA before everything else). Boarding walks |
| 1322 | F_1BFB4 | // F_1BFB4, every tick: the droids' elevator queue first, then the cars |
| 1340 | F_1C1C8 | // F_1C1C8 sets his zone to 0, recomputed after his next step: that step is not tested against the walls |
| 1378 | F_1D72 | // The officer's movement script for this tick (his part of F_1D72), its events, and the lift doors' tiles |
| 1381 | $5CA00 | // $5CA00 is cleared as his movement starts and set again if he is in the elevator's doorway |
| 1395 | F_1F7A | // Door tiles: open where the officer waits, closed again once he has gone (F_1F7A) |
| 1405 | F_A658 | // seen inside (F_A658 moves it out of the way for the draw). |
| 1409 | F_A658 | // Falling spores are seen only outside, within 40 of the officer (F_A658) |
| 1418 | F_1F0EA | // A plasmozomb's first frame is its officer's own (F_1F0EA points frame 34 at it) |
| 1441 | F_1E822, F_27D0 | // A data terminal (F_1E822): opened by the eighth push on a console; the joystick is cleared (F_27D0) and the |
| 1483 | F_1C9FA | // The factory desk (F_1C9FA): mode 4 at port 1, sound $A |
| 1492 | F_BA28 | // Choose a HUD slot (F_BA28): 1-10 a droid, 0 the officer; the map opens (or the information screen shows it). |
| 1556 | F_1ED5A | // The word table as F_1ED5A rewrites it for the officer under control: 48 his name, 51 his rank, 63 both |
| 1565 | L_642E | // View Droid's camera (L_642E): on a droid off screen, (map x - 120) & ~7 and map y - 96; on one with a record, |
| 1594 | F_A4B0 | // The drawing step of a tick when a screen replaces the station view (F_A4B0 calls the mode's routine): the |
| 1607 | F_2B2A | // (F_2B2A's test), for a plasmozomb's bump |
| 1634 | F_302E | // A plasmozomb's grab ends (F_302E): if the officer can still be held (alive, not waking, asleep, in a lift, a |
| 1656 | $2386E, $2387A | // The game is lost: the end texts ($2386E: a bulb exploded, entries 0-2; $2387A: the self-destruct, 3-5) |
| 1712 | F_1ED0E | // In the dossier only its pair of buttons answers: select wakes the officer shown, '?' goes back (F_1ED0E) |
| 1790 | F_18906, F_188C6 | // (F_18906, F_188C6) |
| 1821 | $26368 | // Text n of the screens' table ($26368), its words expanded |
