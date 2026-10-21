# Sources: Slots

Where `remake/src/Slots.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 1 | F_EFEE | // The HUD's ten droid slots (F_EFEE, once a tick; notes/ui.md "The bottom HUD panels"). Each slot shows its |
| 7 | $101A2 | //   out of control (the first '$101A2' / 32 - 1 slots while the factory fails): colour 4 |
| 38 | $101CC | // face is drawn through its mask onto that; $101CC: last picture 0, counter 1 |
| 44 | F_EFEE, $101A4 | * One pass of F_EFEE. 'slot(n)' gives { cls, state, stats } for droid n: cls the class byte ($101A4: model 1-8, |
| 46 | $101A2 | * 'selected' the chosen slot, 'rogue' the factory's '$101A2', 'tick' the tick counter. |
