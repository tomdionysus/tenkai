# Decks (confirmed)

One ship layout, at $29800 (the image sets `$12D0` to it), with six decks (0-5); the header's other ten decks are two
rows high and unused. A ship is this layout in one of six palettes.

## The ship record (`F_a1ae`)

base = ship + $1C. Six longs at base + $C (offsets from base) are copied to `$216(a5)` on (start points and other
tables, still to read). The header is at base + the long at base + 8:

| Field | |
|---|---|
| word | the band of the dictionary's last code (`$e0(a5)`) |
| word | orientation mask: bit k set means codes in band k pair vertically (`$e2(a5)`) |
| 8 words | band limits, the last code of each band (`$e4(a5)`) |
| 18 words | stream offsets from the header: decks 0-15, then the pair dictionary at 16 (`$f4(a5)`, longs) |
| 16 words | deck heights in rows (`$13c(a5)`) |

## A deck's stream (`F_aa3e`, `F_a9fe`, `F_ab28`, `F_ac46`)

Bits, most significant first, read from words.

- The dictionary: (limit of the last band - $400 + 1) pairs of two 12-bit codes.
- The deck: until height x 40 cells are filled: `1 1` and a 12-bit code; `1 0` and a 10-bit code; `0` and an 8-bit
  count of empty cells (a count of 0 ends the deck early).
- Expansion, cell by cell: a code from $400 is pair (code - $400): the first replaces it (and is expanded), the
  second goes into the next empty cell to the right, or below when the code's band pairs vertically, and is
  expanded.
- The map is 40 x 192: rows of tile 1 above, then the deck without its first row, at the bottom.

`tools/export/DeckReader.mjs` decodes it; deck 3 (the starting deck) equals the map in play memory cell for cell.
