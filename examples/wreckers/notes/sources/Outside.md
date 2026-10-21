# Sources: Outside

Where `remake/src/Outside.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 4 | F_1FA8 | // still eating through the hull. Everything here replaces his movement script while he is out (F_1FA8). |
| 6 | F_2234 | // Joystick index (F_2234): 0 none, 1 up, 2 down, 3 left, 4 up-left, 5 down-left, 6 right, 7 up-right, 8 down-right |
| 7 | $23D2 | // Target velocity per index ($23D2), world units a tick: 8 is 16 screen pixels |
| 9 | $22B0 | // The facing it turns towards ($22B0): 0 up, 1 up-right, 2 right, 3 down-right, 4 down, 5 down-left, 6 left, 7 |
| 12 | $23F6, $2320 | // Suit frames by facing ($23F6; +$80 mirrored) and the bobbing heights ($2320) |
| 15 | $186B4 | // 2 a tick straight ahead on screen, by facing ($186B4) |
| 17 | $18EDA, $18F1A | // The spray nozzle ($18EDA) and the jet ($18F1A) from the officer, by facing |
| 20 | $187CC | // The spray's catch rectangle from the officer, by facing ($187CC: X1, X2, Y1, Y2). Facing 2 is empty in the |
| 23 | $2372 | // The struggle of a death outside: 96 ticks of frames ($2372, approximated: $13 twice, then $18/$19 in turns, |
| 40 | F_31D8 | /** Out through airlock 'stop' (F_31D8): the suit full, zone by deck, drifting out 28 ticks. */ |
| 63 | F_2234 | /** The joystick index (F_2234) from the screen directions held. */ |
| 79 | F_0CD8, $1D68 | // F_0CD8 with $1D68: up out of the hatch, Z + 2 and Y + 1 a tick, facing 1, until Z & 127 = 56 |
| 109 | $2330 | // Turning one 45-degree step a tick, the short way round ($2330) |
| 146 | F_22E6 | // Bobbing while not thrusting (F_22E6): the suit frames' height cycles over 16 ticks |
| 155 | F_F1C8 | // Every 16 ticks (F_F1C8): power -3 while a direction is held, oxygen -2; messages at the exact values; |
| 196 | F_186E0, F_18562 | * The spray and the jet, each tick after movement (F_186E0, F_18562): spray particles while fire is held and |
| 282 | F_4F2A | * The camera outside (F_4F2A): vertically it follows (screen y - 96, 0..1920); across, a new target only when |
