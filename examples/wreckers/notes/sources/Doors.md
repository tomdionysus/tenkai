# Sources: Doors

Where `remake/src/Doors.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 2 | $6262 | // section 2, the table at $6262. A door is a column of three map tiles showing one of eight pictures; it opens |
| 4 | F_6204 | // after 32 ticks (F_6204). |
| 32 | $2760 | /** The door stop of a zone (the list at $2760), or -1. */ |
| 45 | F_60B0 | /** Start opening a door (F_60B0), unless it is moving already. */ |
| 65 | F_60EE | // Each tick after movement (F_60EE): open doors close after 32 ticks; moving doors take their next picture |
| 86 | F_614A | // The door's picture into the map: a column of tiles, rows 128 apart (F_614A) |
