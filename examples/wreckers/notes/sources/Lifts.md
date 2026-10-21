# Sources: Lifts

Where `remake/src/Lifts.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 1 | F_1BFB4, L_297C, F_796E, F_7E4A | // The lifts, as the original runs them (F_1BFB4 the cars, L_297C the stops, F_796E boarding, F_7E4A riding, |
| 2 | F_1C1C8 | // F_1C1C8 arrival; notes/lifts.md). Five cars: car 0 the elevator between the decks, cars 1 to 4 shuttles |
| 11 | $A4A4 | * @param {object} droidQueue The droids' elevator queue: 'queueEmpty()' (neither a head nor a second, $A4A4 and |
| 12 | $A4A5 | *   $A4A5 both free) and 'onDroidOff(id, car, rider, mapZ)' (car 0 puts a droid off) |
| 25 | $5CA00 | // The officer in the elevator's doorway this tick ($5CA00: cleared as his movement starts, so the droids' |
| 26 | $5CA01 | // AI sees the tick before's), and having called the elevator ($5CA01: until he boards it) |
| 29 | $A4A4, $A4A5 | // Whether the droids' elevator queue has neither a head nor a second ($A4A4 and $A4A5 both free), and what |
| 55 | $5CA01 | // claimed ($5CA01, passenger $F) |
| 117 | F_1C1C8 | // A droid (F_1C1C8): put off by the game; the car is then at rest and empty |
