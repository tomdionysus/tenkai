# Sources: StationTick

Where `remake/src/StationTick.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 1 | $0896 | // One logic tick of the whole game, in the original's order (the main loop at $0896), kept apart from the |
| 4 | F_D3B0, F_7582, F_74EE | //   waves (F_D3B0); characters released and taken by the view (F_7582, F_74EE: droids before aliens, by id); |
| 5 | F_83DE, F_1BFB4 | //   off-screen aliens, six of them, then one droid (F_83DE); the lifts and the officer's command (F_1BFB4 at |
| 6 | F_77C0, F_0ADA, F_7FF4 | //   the start of F_77C0, input F_0ADA), the on-screen AI of droids, then aliens (F_77C0, F_7FF4); every movement |
| 7 | F_1D72, F_17D3E, F_EF48 | //   script, the officer's first (F_1D72); shots and cooldowns (F_17D3E); then the station (F_EF48: the factory, |
| 46 | F_A4B0 | // In modes 1-7 and 12 the mode's own routine is drawn instead of the station (F_A4B0): the map's speech |
| 55 | $B5EE | // Then the pointer's frame (F_pointerFrame, $B5EE): out of play, in modes 0-5 and 7 (the pointer, the map |
| 57 | $B608, $B632, $B9AC | // $B608-$B632) goes back to play (F_backToPlay, $B9AC: mode $FF), so from the next tick characters come on |
| 58 | F_74EE | // screen again (F_74EE). 'g.backToPlay()' is the game's part. |
| 62 | F_A4B0 | // The original's drawing (F_A4B0, after the camera and before the station) draws random numbers for some |
| 63 | F_136C2 | // characters (around F_136C2), so the remake makes the same draws: the officer waking or falling asleep in a |
| 65 | F_A81E | // dead officer inside (state $0F), get a random mask, 512. Only characters actually drawn count (F_A81E: map x |
