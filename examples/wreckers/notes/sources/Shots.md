# Sources: Shots

Where `remake/src/Shots.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 1 | F_17B78, F_17D3E, F_17F3C | // Shots, as the original handles them (F_17B78 firing, F_17D3E update, F_17F3C walls; notes/weapons.md): up to |
| 38 | F_1809C | * a shot hits one within 4 in X and Y and less than its sprite's height in Z (F_1809C). Alien spit (class 3) |
| 56 | F_1809C, F_17F3C | // Characters first, at the candidate position (F_1809C), then walls (F_17F3C); only then the move |
