# Sources: ticker

Where `src/ticker.js` comes from in the original: the routines and addresses behind each of its rules (the
code names none; this file, `tools/names.txt` and `listings/` do).

| Line | Addresses | As written |
|---|---|---|
| 8 | F_1E484 | // The ticker's window on the screen (F_1E484): 128 by 7 pixels at (32, 145) |
| 30 | F_1E2F6 | /** Post a message (F_1E2F6): up to 16 wait their turn; one the same as the last accepted is dropped. */ |
| 37 | F_1E63C, F_1E664 | /** Show only this text until resumed (pause: "GAME PAUSED"), keeping the tape to restore (F_1E63C, F_1E664). */ |
