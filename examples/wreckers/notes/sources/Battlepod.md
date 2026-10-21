# Sources: Battlepod

Where `remake/src/Battlepod.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 3 | F_A4B0, F_1A9C4 | // replaces the station view while it runs (F_A4B0 calls F_1A9C4); the station goes on underneath. |
| 5 | F_4EE0 | // Per tick: background() in the camera's place (F_4EE0: the starfield, which draws random numbers), then tick() |
| 6 | F_1A9C4, F_1A9E4, F_1AB58, F_1ADF6 | // in the drawing step (F_1A9C4: input and movement F_1A9E4, the tether F_1AB58, spores and catching F_1ADF6, |
| 7 | F_1B08C, F_1AC2C | // the nozzle F_1B08C, the beam F_1AC2C). What a tick draws is kept and shown until the next. |
| 17 | $1B29E | const BEAM = [14, 14, 13, 13, 13, 12, 12, 11] // $1B29E's colours, by dot |
| 18 | F_1AC2C, $4C1F6 | // The hum (effect 9) as F_1AC2C retunes it: $4C1F6 = $0D while firing, $0E not (sounds.json, tools/hum_retunes.py) |
| 51 | F_31D8 | /** Into the pod from bay 'bay' (0-3): F_31D8's bay branch. */ |
| 55 | F_31D8, F_1AC2C | // The hum (effect 9, F_31D8), retuned every tick by the beam (F_1AC2C) |
| 61 | F_1AC2C, $4C1F6 | // F_1AC2C's write to $4C1F6, the high byte of channel 2's reset period: effect 9 comes back every 5 ticks of |
| 62 | $0D08, $0E08, $0708 | // the driver to period $0D08 (3,336) while firing, $0E08 (3,592) not, instead of the station's $0708 (1,800): |
| 80 | F_4EE0, F_1A856, F_1A8DA | // ---- F_4EE0 (via F_1A856, F_1A8DA): the stars, before the pod's own update |
| 102 | F_1A9C4 | // ---- F_1A9C4: one pod update. 'stick' is the joystick's bits (1 up, 2 down, 4 left, 8 right), 'button' fire, |
| 107 | F_1A9E4 | // F_1A9E4: input, movement, turning, docking |
| 140 | F_1AB58 | // F_1AB58: the trail of the pod's last positions, the tether's links, and the wobble while not holding up |
| 153 | F_1ADF6 | // F_1ADF6: the catch box from last tick's nozzle and facing; spores of this bay's side in the box are held |
| 194 | F_1ADF6 | // the window's bottom to above its top); draw() clips it to the window as F_1ADF6 does |
| 199 | F_1B08C | // F_1B08C: the nozzle by the new facing, then the pod body and the nozzle |
| 205 | F_1AC2C | // F_1AC2C: while firing, rings of dots shrinking toward the pod |
| 238 | F_1AAFE | /** Back to the station (F_1AAFE). */ |
| 258 | F_1ADF6 | // Spores, cut exactly at the window's four edges (F_1ADF6: rows above row 7 skipped, rows past 134 not |
