# Sources: Scanner

Where `remake/src/Scanner.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 3 | $E0BE, $E118, $E11E | // own state: the battlepod $E0BE (0-3, kept between openings), the cross lines $E118 (y) and $E11E (x), the target |
| 4 | $DEDE, $DDEE | // x $DEDE and the beep's latch $DDEE (all kept between openings too). |
| 7 | F_DFD8, F_DD22 | // the original's order: F_DFD8 (radar_ba: the view cleared, the chart's 128 by 64 blue field, the spores F_DD22, |
| 8 | $E0C2, F_B1E8, F_12E2E | // the grid and the cross lines from the line list $E0C2), then the overlay F_B1E8 (radtxt F_12E2E: the range labels |
| 9 | F_BCB6 | // 0000-4000 each side in red, "BATTLEPOD n"; the quit icon F_BCB6). |
| 12 | $D776 | // white, with its last four positions behind it (worked back through its direction's step, $D776) in colours 2, 5, |
| 26 | $1890 | // The chart's top left (back buffer +$1890) and the glyphs of the labels: space, the digit, 0 0 0 |
| 51 | F_B966, $1C62 | * F_B966 (the scanner panel, hotspot 10, or B): the sound silenced ($1C62 = $FF, every channel $2F), the next |
| 52 | F_BC1A | * battlepod if the scanner already shows, mode 3, the map's hotspot state (F_BC1A), the hotspot list's size $E |
| 62 | F_B9AC | // F_B9AC: back to play: silence, the hum on channel 2, mode $FF |
| 101 | F_D3B0, F_4EE0 | * One tick while the scanner shows, after the station's own (the spores have moved: F_D3B0 runs before F_4EE0). |
| 111 | F_6528 | // F_6528, then the chart's field: 64 lines of 8 groups, plane 2 only |
| 115 | $E118, $E11E | // The line list: the grid, then the cross lines at $E118 and $E11E |
| 126 | F_DD22 | // rad_plas F_DD22: the battlepod's spores with their trails, the nearest one taken as the target, the cross lines |
| 140 | F_DDF0 | // F_DDF0: the position, then four steps back through the direction table (byte arithmetic) |
| 148 | F_DEA2 | // F_DEA2 at (x / 2, y / 2) from the chart's corner; the old positions only while y is below $80 |
| 168 | F_12E2E | // radtxt F_12E2E: the range labels (small font, "   n000" on the left, " n000" on the right), planes 0 and 1 |
