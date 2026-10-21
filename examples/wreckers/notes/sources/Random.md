# Sources: Random

Where `src/Random.js` comes from in the original: the routines and addresses behind each of its rules (the
code names none; this file, `tools/names.txt` and `listings/` do).

| Line | Addresses | As written |
|---|---|---|
| 1 | F_D704 | // The original's random number generator (F_D704). |
| 3 | F_D704, $29C7 | /** The original's random numbers (F_D704): x = rol7((x xor $29C7) + 7), 16 bits. */ |
