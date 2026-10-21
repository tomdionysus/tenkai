# Sources: StationRules

Where `src/StationRules.js` comes from in the original: the routines and addresses behind each of its rules (the
code names none; this file, `tools/names.txt` and `listings/` do).

| Line | Addresses | As written |
|---|---|---|
| 1 | $2562 | // What the station's typed rectangles do, from the original's handlers (table $2562; TODO/COMPLETED/03d-wreckers.md). |
| 5 | $27AC | // Consoles count pushes in one shared counter, as the original does ($27AC): a push that does not count |
| 17 | $27AC | // The consoles' shared push counter ($27AC): the eighth push opens the terminal |
| 43 | F_2818, F_283C | // 2: the Battlepod bay doors (F_2818): with power above $80 the officer goes in as through a hatch (F_283C, |
| 77 | F_274E, F_283C | // 19: the airlock hatches (F_274E -> F_283C): pushing opens the hatch, and once it is open the next push takes |
| 82 | F_25FE | // 28: an open cryogenic pod (F_25FE; the game sets the pods' types as officers sleep and wake): the officer |
| 91 | F_25E2, F_2A78, F_2A92 | // or riding (F_25E2); a droid boards car 0 there from the head of the queue (F_2A78, F_2A92, src/droids.js |
