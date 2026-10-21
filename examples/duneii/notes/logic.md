# The battle logic: matching the original, tick for tick

How the remake's battle is being brought to the original's, and what the traces have shown so far.

## Traces

`tools/checks/original-trace.mjs <out.jsonl> [seconds] [every-frames]` boots the original in the kit's a500 to
Atreides mission 1 and records, every few frames, the game timer and every unit (type, house, position, hit points,
action, facing). `tools/checks/DuneRecords.mjs` finds the program in memory: hunks 1-8 by a text of their own
(one offset; the decruncher explodes them into one block), the BSS from a4's small-data base (its own offset: it
sits $1d8 lower than the unpacked image puts it, so listing addresses from $449a8 on are read through it).

The game timer ($45784, g_timerGame) counts 50 a second (a frame each) and starts about 240 frames after Proceed is
clicked. Compare on it, not on frames.

## What matched at the start (2026-10-13)

All 17 units of SCENA001 in type, house, position (to the 1/256 tile), facing and action.

## The first divergence

The three Harkonnen soldiers on Hunt (action 11): the original holds them still for about 200 ticks, then turns them
gradually (facing 64 to 242 over about 50 ticks), then moves them; the third never moves. The remake moves all three
from tick 0 with the facing set at once. UNIT.EMC's Hunt (listings/scripts/UNIT.emc.txt, L267) explains it: with no
enemy target it waits (General_Delay 120), then Unit_FindBestTarget(0), Unit_SetTarget, Unit_SetDestination; the
third finds no target and waits forever. The remake's UnitBrain is a hand-written approximation; the original's
behaviour is the scripts'.

## Monte Carlo (2026-10-13)

`tools/checks/monte-original.mjs` boots the original's mission 1 in the a500 once a run, pokes a new seed into the
random generator ($45508, bytes 1-3) at the battle's start and lets the battle play itself (no orders), sampling
every unit every 10 frames; `monte-remake.mjs` does the same with the remake (the battle's generator seeded the
same way, the computer's players seated); `monte-compare.mjs` sets the two side by side as distributions (mean and
spread over the runs, by buckets of game time and house), flagging measures where Welch's t passes 3. The game timer
is 50 a second in both (checked frame by frame in the a500).

Baseline (build/monte/a1: 12 runs each, 180 s, mission 1, nobody playing):

| | Original | Remake |
|---|---|---|
| first damage | 70.5 s ± 1.3 | 9.6 s |
| the Harkonnen's first loss | 79.9 s ± 0.5 | 18.4 s |
| Harkonnen moved (mean tiles) at 15 / 30 / 60 / 75 s | 0.3 / 1.0 / 2.0 / 2.7 | 2.6 / 1.5 / 0 / 0 |
| from 90 s on | Harkonnen 10 units, 200 hp; Atreides 246 hp | the same |

The outcome is the original's; its timing is a minute early. The original's runs barely differ from seed to seed: the
opening is the scripts' timing (Hunt's waits, then a slow approach), not chance. The remake's units act at once
(UnitBrain's Hunt). Next: UNIT.EMC run for every unit (step 2-3 of the plan below), measured the same way.

## The plan

1. Tick at the original's rate: 50 a second (the server's clock, the client's interpolation), with GameLoop_Unit's
   timers as the listing has them (`F_2a876`, records.md "The game loops"): movement every 2 ticks, rotation by
   `F_2d082` Tools_AdjustToGameSpeed(1, 0, 2, false), blinking 3, turret aim 20, script 5, animation 5, deviation 60.
2. Units as the original's records (the fields of records.md "Unit"), each with its script engine; the unit loop in
   the listing's order: turret aim at targetAttack; Unit_MovementTick (`F_2f000`) and fireDelay; Unit_Rotate
   (`F_2ee5c`, body and turret); blinking; deviation; the off-map tile check; animation; the script (its delay,
   else 5 x speed + 1 instructions, 2 when off screen); nextActionID applied once currentDestination is clear.
3. The script functions translated from the listing (notes/script-functions.md order), grouped in classes by area
   (information, orders, motion, combat, general), each checked against traces.
4. Then structures (GameLoop_Structure `F_28178`) and teams (`F_29ef4`) the same way; the AI houses' teams run
   TEAM.EMC.
5. Each step: a trace of the original, the remake run on the same scenario, the units compared on the game timer
   (position, facing, action, hit points); the first divergence fixed before the next.

## Placing a structure (reference/place)

The original's flow, matched in the remake: Place it turns the panel into the placing panel (the structure's name,
its picture in a white frame, Select location to build in three lines from x 260, Cancel in widget 7); the cursor is
a yellow outline of the footprint where it may go, a white one with both diagonals where not, and the selection
outline is hidden. After placing, the yard is selected again and its hint (MESSAGE 9) shows first, with the placing
panel and the outline still on screen until it is clicked away; then the structure's own hint. Hints are split by
OpenDUNE's GUI_SplitText rule at 170 pixels (the letter that reaches the limit stays when a space follows).

Still different: the original drops the final full stop of the yard's hint (the string has it; the windtrap's keeps
its own), and its blitter leaves two stray pixels left of the first row of a picture (hint at (8, 83), panel at
(256, 51)). The just-built animation (foundation set 1, then the idle list) is not yet checked: the captures' hint
was never clicked away.
