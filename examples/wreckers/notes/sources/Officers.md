# Sources: Officers

Where `remake/src/Officers.js` came from in the original, as its comments said at commit 98e0c29 (line numbers
are that commit's). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.

| Line | Addresses | As written |
|---|---|---|
| 19 | $1F73A | // The saved stats of each officer while not under control ($1F73A) |
| 23 | $1F730 | // Who sleeps in each pod ($1F730): 255 for an empty pod |
| 26 | $26B2, $26B4 | // The pod's still-counter and the latch that lets a woken officer walk out ($26B2, $26B4) |
| 37 | F_1ED5A | /** "<rank> <surname>": word 63 of the original, which it rewrites for the officer under control (F_1ED5A). */ |
| 43 | F_1F06A | /** Whether pod p is open: empty, or holding the officer under control (F_1F06A). */ |
| 48 | F_25FE | /** The pod of a pod rectangle, from its far Y edge (348, 364, else) as F_25FE does. */ |
| 55 | F_1F594 | * Every 64 ticks (F_1F594): with Cryogenics clean (8 aliens or fewer) the sleepers recover a point of each stat |
| 79 | F_1F62C | * Promote the officer under control (F_1F62C): a rank up to 7 (AIR MARSHAL), and a letter waiting at the next |
