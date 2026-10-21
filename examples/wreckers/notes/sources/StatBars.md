# Sources: StatBars

Where `remake/src/StatBars.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 1 | F_10000 | // Three stat bars (health, power or stamina, morale) as the original draws them (F_10000): each bar's shown length |
| 2 | $1027C | // ($1027C) steps towards value / 2 every time it is drawn, by 4 while more than 8 away, by 1 when 1 away, else by |
| 4 | F_FF8A, F_FFCC, $1027C | // bars (the information screen, F_FF8A; the officer dossier, F_FFCC), as the original shares $1027C. |
