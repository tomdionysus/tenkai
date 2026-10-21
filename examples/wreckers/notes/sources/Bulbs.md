# Sources: Bulbs

Where `src/Bulbs.js` comes from in the original: the routines and addresses behind each of its rules (the
code names none; this file, `tools/names.txt` and `listings/` do).

| Line | Addresses | As written |
|---|---|---|
| 5 | $FC26 | // The bulb rooms (zones), whose alien count speeds the drift ($FC26) |
| 7 | $FC1E, $FC2E | // The drift timers' starting values ($FC1E), and the 16 tunings a bulb can drift to ($FC2E) |
| 22 | $1D870 | // Phases and frequencies of the player's figure and the bulb's ($1D870 + 16n) |
| 29 | F_FAF2 | /** One logic tick (F_FAF2). */ |
| 60 | F_1D8FA, F_1D902 | * Set one of the player's frequencies at the console from the pointer's height (F_1D8FA, F_1D902): 1 at the |
