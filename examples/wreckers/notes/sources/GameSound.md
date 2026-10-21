# Sources: GameSound

Where `remake/src/GameSound.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 5 | F_1C68 | //   off on channel 3 until it ends (F_1C68); |
| 7 | F_0932 | // - channel 2 carries the station's hum ($16), restarted whenever it holds nothing else (F_0932). The hum also |
| 41 | F_1C68 | * Start effect 'id' on a channel (F_1C68); 'rate' plays a sample at another period (recorded period / new). |
| 42 | $4C1F6 | * 'id' is a number, or for an effect rendered retuned a string such as '9/0e' (effect 9 with $4C1F6 = $0E). |
| 55 | $4C1F6 | // Seconds since it was started: a render of the same effect retuned ($4C1F6, tools/hum_retunes.py) takes |
| 64 | $1C62 | /** Start a tune (curtune, $1C62): only if it is not the one already playing; it takes every channel. */ |
| 76 | F_4C146 | /** Everything silenced (F_4C146: the tune stopped and every channel given the silence $2F). */ |
