# Sources: Hud

Where `src/Hud.js` comes from in the original: the routines and addresses behind each of its rules (the
code names none; this file, `tools/names.txt` and `listings/` do).

| Line | Addresses | As written |
|---|---|---|
| 27 | F_F2B2 | // the bottom a line at a time as the count goes on (F_F2B2). |
| 79 | F_F930 | // The pulse (F_F930): a beat whose height A is health / 32 + 1 (0 when dead), traced from (269, 158): 9 - A |
| 110 | F_E050 | // The long range scanner (F_E050): 7 pictures at (176, 160), a step every 4 frames, 0 to 6 and back to 0 |
