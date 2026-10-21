# The three officers (commanders): data, cryo switching, death, promotion, recovery

Work in progress; written as found. Addresses are in the running program (build/game.bin at $7DC). One logic
tick = one pass of the main loop at $896 (F_1D72 movement), about 11-14 a second. `$3807C` is a word
incremented once per main-loop pass (at $89C), so it counts logic ticks in play (it also counts the frozen
passes in modes 6 and 8-11). Builds on notes/weapons.md (stats, damage rule, death script), notes/aliens.md
section 6.3 and 7 (self-destruct, plasmozombs), notes/lifts.md section 5 (pods), notes/ui.md (modes 8-11).

## 1. The officer data block $1F724-$1F76F

All per-officer state lives in one block in the program's data, after the commander-screen hotspots. The
values below are those in the file (= the state at power-on and after NEW, see 1.3).

| Address | Size | Name | Meaning | Start |
|---|---|---|---|---|
| `$1F726` | 3 words | alive | per officer, nonzero = alive. Cleared on death (L_18308, F_1FA8 outside, F_F4DC suffocation, L_86EE off screen) and by the cryo loss (F_1F594). All three zero = game over. | FFFF FFFF FFFF |
| `$1F72C` | 3 bytes | rank | 0-7 (word 51 + rank: PILOT OFFICER, FLYING OFFICER, FLIGHT L'TENANT, SQUADRON LEADER, WING COMMANDER, GROUP CAPTAIN, AIR COMMODORE, AIR MARSHAL) | 00 00 00 |
| `$1F72F` | byte | - | unused pad | 00 |
| `$1F730` | 3 bytes | pods | which officer sleeps in cryo pod 0, 1, 2; $FF = pod empty | 00 01 02 |
| `$1F733` | byte | - | pad | 00 |
| `$1F734` | byte | promotion latch | set when F_1F62C runs (once per lull); cleared when a wave starts (L_D482) | FF |
| `$1F735` | byte | letter pending | set by a promotion; the next data terminal shows the letter (mode 10) | 00 |
| `$1F736` | word | promoted officer | who the pending letter is for | 0000 |
| `$1F738` | word | current officer | 0 Tweddell, 1 Hambleton, 2 Knight | 0000 |
| `$1F73A` | 3 x 4 bytes | saved stats | health, stamina, morale, cause (+3) of each officer while not under control | FF C0 FF 00 / C0 FF C0 00 / FF E0 C0 00 |
| `$1F746` | 3 x 6 bytes | pod tiles | per pod: word map offset into the map picture `$4808A`, 2 bytes closed-pod tiles, 2 bytes open-pod tiles (F_1F06A) | 1896 FD04 9D6B / 1817 FEFF 076E / 1798 FEFF 076E |
| `$1F758` | 3 x 4 bytes | pristine stats | the starting stats; the recovery target (F_1F594) | same as `$1F73A` |
| `$1F764` | 3 x 4 bytes | officer traits | damage taken per hit (H, S, M) and fire cooldown (ticks) | 10 04 04 04 / 0A 02 03 03 / 0C 02 04 05 |

Related, outside the block:

- `$1011C-$1011F`: the live stats of the officer under control (identity 0's 8-byte slot of the stats table
  `$1011C + 8 * id`). Only identity 0 is ever an officer, so the sleeping officers have no character record
  and no identity; their stats exist only in `$1F73A`.
- `$18F6A`: damage row 0 (the officer's), and `$19C16`: the officer's fire cooldown. Both are copied from
  `$1F764 + 4 * officer` when an officer is selected.
- `$8E16`: population entry of identity 0 (the officer). `$8EC6 + 16 * officer` (identities 11-13): each
  officer's plasmozomb entry ($FF status = none).
- `$5C9F8`: "plasmozomb already made for the current dead officer"; cleared when an officer is selected.
- `$26B2` (pod still-counter), `$26B3` (standing in a pod rectangle this tick), `$26B4` (latch: set on waking,
  cleared once the officer moves; while set the pod does not count, so the woken officer can walk out).
- Officer names and ranks in text: F_1ED5A patches the word table so that word 63 reads "<rank> <surname>"
  (used by messages 43 "... IS DEAD" etc.) and the terminal header; called on selection, promotion and load.
- Per-officer look (F_1F0EA): all three use the same sprite frames, recoloured in place. `$1F0D6` gives two
  colour indices per officer (Tweddell 3, 11; Hambleton 9, 10; Knight 4, 8) and `$1F0DC` the pair currently in
  the graphics; F_1F136 swaps old colour -> new colour in every officer frame (the 18 sprite banks listed at
  `$34770`, the 34 x 2 blocks at `$1D352` and the 32 entries at `$B28C`). The long at `$3187E` (inside the
  plasmozomb frame table `$3187C`) is set from `$1F0DE + 4 * officer` ($3274A, $328AA, $32A0A): a per-officer
  image for his plasmozomb: entry 0 of that frame table (32 x 22). `$347D7` = $20 (see 3.2).
- Portraits: `$20268 + $1200 * officer` (used by modes 8, 9, 10).

### 1.1 Is record 0 always the current officer?

Yes. Character record 0 (`$25F30`) and identity 0 are "the officer under control"; switching officers does not
move records, it copies stats in and out of record 0's stats slot (`$1011C`) and repaints the sprite colours.
The sleeping officers are not characters at all: a pod holding someone is a closed-pod tile picture and a
wall rectangle (type 0), and the officer is only the number in `$1F730`. Identities 1-3 are droids (see
weapons.md), not officers.

### 1.2 Per-officer differences (all from `$1F73A`/`$1F758` and `$1F764`)

| Officer | Health | Stamina | Morale | Damage per hit H, S, M | Hits to die from full | Fire every n ticks | Colours |
|---|---|---|---|---|---|---|---|
| 0 Paul Tweddell | 255 | 192 | 255 | 16, 4, 4 | 16 | 4 | 3, 11 |
| 1 Paul Hambleton | 192 | 255 | 192 | 10, 2, 3 | 20 | 3 | 9, 10 |
| 2 Edward Knight | 255 | 224 | 192 | 12, 2, 4 | 22 | 5 | 4, 8 |

(Hits to die: the hit that takes health below 0, with the damage rule of weapons.md. Stamina and morale outlast
health for all three: Tweddell 48 and 63 hits, Hambleton 127 and 64, Knight 112 and 48, so a fresh officer under
fire dies before he shuts down or retreats.)

Rank does not change any of these: nothing reads `$1F72C` except the texts, the promotion score, the high
score table and the droid factory (section 4).

### 1.3 Start of a game

- Power-on: $858 calls F_2545A, which snapshots the whole game state (F_25514) into `$65ED2` before anything
  runs; NEW (game control menu) and the end of the high score screen restore it (F_25474: F_25E7E, F_1F0EA,
  F_2503C, F_1F06A, `$302C` = 0, then jump to $878). So every new game starts from the file values above.
- $878 -> $88A: F_1F2F2 at once, i.e. the commander selection screen (mode 8). At that moment all three
  officers are asleep: pod 0 Tweddell, pod 1 Hambleton, pod 2 Knight (`$1F730` = 00 01 02), and the officer
  record is unused ($FF; build/states/commander.state shows record +1 = $FF, `$1F730` = 00 01 02). F_1F2F2
  saves `$1011C` into Tweddell's slot there; it holds his starting values at power-on, so nothing changes.
- The player picks one (any of the three); he wakes in his own pod (section 2.5). So the game always starts in
  Cryogenics, zone 6, at X 1020, Y 348 / 364 / 380 for Tweddell / Hambleton / Knight. (build/states/ingame.state:
  Tweddell at 1020, 348, 896, zone 6, `$1F730` = FF 01 02.)
- `$1F734` = $FF at the start: no promotion can happen before the first wave has started (otherwise the empty
  station in the first lull would promote at once; confirmed: F_1F62C is called every tick in control.state
  and returns at the latch).

## 2. Switching officers: the cryo pods and the commander screen

There is only one way to change officer while the current one lives: put him to sleep in a cryo pod. The
choice of who wakes is always the player's, on the commander selection screen (mode 8). There is no automatic
choice anywhere.

### 2.1 Which pods are open (F_1F06A)

Called at start-up (after the door init F_6090), on selection (F_1EE46), after a load or restart, and when the
cryo loss kills a sleeper (F_1F594). For pod p = 0, 1, 2 (rectangles of zone 6 at `$4EBA + 10p`: X 1012..1020,
Y 340..348 / 356..364 / 372..380): if `$1F730[p]` is $FF (empty) or the current officer, the rectangle's type
word (`$4EC2 + 10p`) = 28 (cryo pod) and the open-pod tiles are written into the map picture; also bit 6 of
`$1410C + 16p` is set (a per-pod drawing flag). Otherwise type 0 (wall), closed tiles, bit 6 cleared. A dead
officer stays in his pod: it stays closed for the rest of the game.

### 2.2 Going to sleep (F_25FE, type 28; F_7CFE, state $0D)

1. The officer (identity 0 only, any state but 7 and $D) in an open pod's rectangle: `$26B3` set every tick
   (this also makes F_0ADA ignore Space and the mouse button, and F_0DBE refuse keys, unless `$26B4`).
2. If he has a movement command, `$26B4` is cleared and the count restarts. If `$26B4` is set (he was just
   woken here) nothing happens until he has moved once.
3. Standing still: `$26B2` counts 1..16 per tick, sound $D (channel 0) on the first tick. At 16: pod = 0, 1,
   2 from the rectangle's Y2 (348, 364, else), `$1F730[pod]` = current officer, state = $8D, +3 = 24, sound 1
   (channel 0), counter reset.
4. State $0D (F_7CFE, run by F_77C0 for the officer in states >= 3): each tick animation 2 (facing -X) with
   command $80 (stand), +3 -= 1; when it reaches 0, F_1F2F2. So the commander screen comes 16 + 23 = 39 ticks
   after he stopped in the pod.

### 2.3 F_1F2F2: leaving the current officer

Callers: $88A (game start), $B54 (Space / mouse button in play while the current officer is dead, F_0ADA),
$E02 (F_0DBE: any of the keys F1-F10, M, B, Q, V, while the officer's state & $1F is $0F, i.e.
dead), $7D14 (end of the cryo sleep, F_7CFE).

1. `$B5EA` = 1, `$1D68`, `$1D6A` cleared; the death music is stopped (`$1C62` -> 0, tune 0 through $4C12A).
2. F_1F3C8: if not outside (`$5C9F6`), `$302C` = 0; if the current officer is dead, has no plasmozomb yet
   (`$8EC6 + 16 * officer` +1 = $FF) and `$5C9F8` is clear: if record 0 is in use, F_2F36 makes the
   plasmozomb from the corpse now (aliens.md 7); if record 0 is not in use (he died off screen), the
   officer's population entry (`$8E17`, 15 bytes) is copied into the plasmozomb's entry with status 4 and
   `$5C9F8` set. So leaving a corpse always turns it into a plasmozomb at once.
3. The live stats `$1011C` (4 bytes) are saved to `$1F73A + 4 * officer` (a dead officer's are 0 health).
4. If all three alive words are 0: L_23A34 (section 3.3).
5. Otherwise fade out, mode 8 (F_1F438 draws the screen twice), fade in; L_1F394: the hotspot list `$1F684` (6
   records). The game is frozen in mode 8 (main loop short path).

### 2.4 The commander screen (mode 8, F_1F438) and the dossier (mode 9)

- Three portraits (`$20268 + $1200 * officer`), names, and for each officer a '?' button and a select button
  (hotspots `$1F686`, 12 bytes each: officer 0 '?' x 68-84 and select x 36-52; officer 1: 172-188, 140-156;
  officer 2: 276-292, 244-260; all y 176-192). F_1F438 copies each alive word's low byte into the group mask
  of both of that officer's buttons, so a dead officer's buttons do nothing, and sets the name text word at
  `$26DDA + 6 * officer` to $5E + officer (the surname, texts 94-96) or $61 + officer ("DECEASED", texts
  97-99).
- The current (sleeping-in or just-dead) officer can be picked again: nothing excludes him. Picking the
  officer who just went to sleep wakes him again in the same pod.
- '?' (F_1ED0E): `$1F738` = that officer, mode 9 (F_1EDAE: portrait, the bars from his saved stats
  `$1F73A + 4 * officer` via F_FFCC, rank, biography); only that officer's pair of buttons stays enabled. '?'
  again (in mode 9) goes back to mode 8; select in mode 9 takes `$1F738` as already set.

### 2.5 F_1EE46: waking the chosen officer

1. `$1F738` = officer (the button's parameter; ignored in mode 9). `$26B4` set, `$5C9F8` cleared.
2. F_1ED5A (name and rank texts). `$1011C` = `$1F73A + 4 * officer` (health, stamina, morale, cause).
   `$18F6A` = `$1F764 + 4 * officer` (damage row 0) and `$19C16` = its 4th byte (fire cooldown).
3. F_1F0EA (recolour the officer sprite), F_1F06A (pods).
4. Clears: outside `$5C9F6`, `$1D68`, `$1D6A`, `$1B27E`, `$1019E` (the suffocation warning flag).
5. Record 0: population status `$8E17` = $87; state +1 = 7, +3 = 32, command $80, animation 2 (facing -X).
6. Finds the pod p holding him (`$1F730[p]` = officer; an unbounded search), sets it to $FF (empty), and posts
   message 46 "ACTIVATING CRYO CHAMBER <p>" with p patched as word $25 + p ("ZERO", "ONE", "TWO").
7. Position X 1020, Y 348 + 16p, Z 896; word +$24 = 4 (the zone search puts 6 back on the next tick;
   section 6). View origin `$4ED8` = ($248, $2C8) = (584, 712).
8. Falls into F_1EF4C: fade in, mode $FE (play), two silent ticks of the game (F_1F038), palettes, music
   restarted (`$4C146`), `$10197` = 3, sound $16 (channel 2) and, because `$26B4` is set, sound 0 (channel 0).
9. State 7 (F_7D20 -> L_7D58 for identity 0): each tick animation 2, command $80, +3 -= 1; at 0 state 0: he
   is under control after 32 ticks. He stands in the open pod with `$26B4` set, so the pod does not take him
   again until he has moved.

Nothing is copied for the officer who went to sleep except his stats (2.3 step 3) and his pod number (2.2
step 3).

## 3. Death and what follows

### 3.1 The ways the officer under control dies

| Where | Code | What it does |
|---|---|---|
| Health exhausted by a hit (on screen) | L_18308 in F_1826A | state $4E, alive word 0, message 43; the collapse script (weapons.md) |
| Air failed (`$1018D` = 1), while `$1B27E` and the outside flag `$5C9F6` are clear | F_F4DC (each tick) | first time: message 44 "WARNING. YOU HAVE TWO MINUTES BEFORE SUFFOCATION", `$1019E` set, deadline `$101A0` = self-destruct minutes `$1019C` - 3. When the minutes reach the deadline (2-3 minutes later; note the minutes only run while the self-destruct is active, F_EF9E): state $0E, alive word 0, health 0, message 43. State $0E (F_7A8C): state $4E, animation 8, the same collapse. Air coming back clears `$1019E`; F_1EE46 clears it too, so a new officer gets a fresh warning |
| Outside, the suit's air (`$10191`) runs out | F_1FA8 | state $0F at once, alive word 0, `$1011C` = 0, message 43, then a countdown of 96 in `$2370` (not followed: outside belongs to another topic) |
| Killed off screen (his population entry in an infested zone while his record is not in use, e.g. in a battlepod) | L_86EE (F_851A) | entry state $0F, `$302C` = 20, message 43, alive word 0 |

Message 43 reads "<RANK> <SURNAME> IS DEAD. REPEAT. <RANK> <SURNAME> IS DEAD" (word 63, F_1ED5A).

### 3.2 After death: nothing happens by itself

- The collapse: state $4E, command $88/animation 8 (script $18: frames 8, 14, 15, 16, two ticks each), then
  F_2FF6 (script end event 8): sound $80 (channel 3), state $4F, command $90, `$302C` = 16. State $0F's
  handler (F_7AA6) plays the death tune (2) once, then restarts the normal music when it ends.
- Lying (command $10, script $19: frame 17 held 8 ticks, looping): every loop end F_2F22 decrements
  `$302C`; when it reaches 0 (16 loops = 128 ticks after F_2FF6) F_2F36 makes the plasmozomb: a copy of
  record 0 in a free record 11-18, identity 11 + officer, state 4, whose first script is the corpse rising.
  The corpse itself is hidden, not removed: F_2F36 sets `$347D7` = 1, the height of sprite bank 17 in the
  officer's bank list `$34770` (6 bytes each: width, height, pointer; bank 17 is the lying frame 17, normally
  32 x 32), so record 0 (still state $4F, frame 17, same place) is drawn one line high, i.e. invisible.
  F_1F0EA restores the height to 32 when an officer is selected. F_2F22 keeps calling F_2F36 every 8 ticks,
  which now returns at once (`$5C9F8` set). Since the plasmozomb is an alien, it counts for the systems and the self-destruct:
  with no other alien about, its appearance also started the self-destruct countdown (message 26) and made it
  vulnerable at once (message 56) in the test (section 6).
- The game goes on (aliens, systems, the self-destruct clock) with the dead officer on screen, for as long as
  the player does nothing. **No officer is woken automatically.** The commander screen opens only when the
  player presses Space or a mouse button in play (F_0ADA: mode -> 0, then F_1F2F2 because the current alive word
  is 0), or one of the keys guarded by F_0DBE (F1-F10, M, B, Q, V; not G, P or Space), whose state test ($0F) sends it to F_1F2F2.
- On the commander screen the dead officer is shown as "DECEASED" and cannot be picked; the player picks one of
  the living sleepers, who wakes in his pod exactly as in 2.5 (X 1020, Y 348 + 16 * pod, Z 896, message 46,
  32 ticks standing). If the corpse's plasmozomb has not risen yet it rises at that moment (F_1F3C8), so a new
  officer always wakes into a station with his predecessor's plasmozomb.
- `$302C` is reset to 0 by F_1F3C8 and by a restart; `$5C9F8` is cleared when the new officer is selected.

### 3.3 All three dead: game over

F_1F2F2 (after saving the stats) adds the three alive words; if the sum is 0 it jumps to L_23A34: music stopped,
mode 11, sound $16, fade, screen cleared, the high score table (F_23F7A ...): if the score qualifies the name
entry (6 characters) with the three ranks stored as digits; then it loops until a key, the fire button or a
mouse button, and starts a new game from the power-on snapshot (F_25474). There is **no end sequence and no
reason text** for this case: the reasons at `$2386A` belong only to the end sequence `$1765E`.

So the last death also needs the player's Space or key press to reach the high scores. A sleeping officer who
dies in an infested cryo chamber (section 5) also counts: if the current officer then dies too, the game is
over at the next F_1F2F2.

### 3.4 The other endings (not officer deaths)

The end sequence `$1765E` (fade, an 8-bit picture, three lines typed one character per pass from the list at
`$2386A`, 48 passes a line, a pause; then L_23A34) is used for:

- the self-destruct reaching zero minutes (F_F2B2, `$1019C` negative: `$2386A` = `$2387A`: "AUTO STERILISATION
  PROCEEDING", "BEACON 04532N DESTRUCT ENABLED", "STERILIZATION COMPLETE");
- a bulb exploding (L_FC02, F_FAF2 area: `$2386A` = `$2386E`: "BULB <n> HAS EXPLODED.", "NEOPLASMIC CHAIN
  REACTION PROCEEDING", "TRANSMISSION TERMINATED"; n = $A8 - d5 patched at `$2388B`).

Both end the game whatever the officers' state. The self-destruct clock is real time (50 Hz frames, see
aliens.md 6.3), not ticks.

## 4. Promotion (F_1F62C) and the promotion letter (mode 10)

- Trigger (F_D3B0, every tick between waves, `$D71C` < 0): when no spore is in flight (F_D54E returns d5 = 0),
  all 241 alien identities 15-255 are gone (`$8F07` step 16 all $FF) and the three plasmozomb identities 11-13
  are gone (`$8EC7`, `$8ED7`, `$8EE7` all $FF): F_1F62C, then the self-destruct is aborted if it was running
  (aliens.md 6.3). In practice: kill every alien of a wave (and every plasmozomb) before the next wave starts.
- F_1F62C: does nothing while the latch `$1F734` is set; otherwise sets it (so once per lull; L_D482 clears
  it when the next wave starts; it is $FF at the start of a game, so the first lull before wave 1 gives
  nothing). `$1F736` = current officer. rank = `$1F72C[officer]` + 1; if that reaches 8 the rank stays 7 and
  nothing else happens (no message, no letter). Otherwise the rank is stored, the rank word is patched into
  the letter text (`$27971` = $B3 + rank, word 51 + rank), message 0 "MESSAGE FROM SYSTEM COMMAND RECIEVED.
  PLEASE CONSULT MONITOR", `$1F735` = $FF (letter pending), F_1ED5A (the "<rank> <surname>" texts).
- Only the officer under control is promoted; sleeping officers keep their rank. A dead officer's rank is
  kept too (shown in the high score entry).
- The letter: the next time the player uses a data terminal (rectangle types 17/18 -> F_1E822) while
  `$1F735` is set and the current officer is `$1F736` (if he has switched officer since, the terminal just opens
  normally and the letter waits until the promoted officer uses one): L_1EBB8: tune 1, fade, mode 10 (F_1EC7E:
  portrait `$20268 + $1200 * officer`, the letter "MESSAGE FROM SYSTEM COMMAND ... PROMOTED TO THE RANK OF
  <rank>", the rank badge: 2 blocks of 8 x 16 from `$1FD68 + $80 * rank` at buffer offset $5520), fade in;
  `$1F735` cleared; then score: F_D6D0 with BCD 0625 called rank + 1 times, so promotion to rank r pays
  625 x (r + 1) points (1250 for FLYING OFFICER ... 5000 for AIR MARSHAL; 22,500 in all from 0 to 7). The
  letter is left with a click, Space or Q (F_0ADA -> F_1EF4C).
- What rank changes: only the droid factory. F_1CA2E (the OK button, commission) and F_12896 (the factory
  screen) refuse droid types 4, 5 and 6 unless rank >= type - 2: the basic combat droid (4) needs FLIGHT
  L'TENANT (2), the class 5 heavy (5) SQUADRON LEADER (3), the "most efficient killing machine" (6) WING
  COMMANDER (4); the screen shows text $69 "ACCESS DENIED" blinking (with $2A, every 4 frames) and the OK
  click does nothing. Types 1-3, 7, 8 need no rank. Rank does not touch the fire cooldown `$19C16`, the
  damage row `$18F6A` or the stats.
- The ranks also appear in the high score entry: the three ranks as digits (F_2417C area, `$24218`).

## 5. Recovery: F_1F594 (sleeping officers) and the cryo chamber's condition

F_1F594 runs from F_EF48 each tick of play (modes < 8 and 12), and acts only on ticks where the low 6 bits of
`$3807C` are 0: once every 64 ticks.

- Cryogenics clean (infestation of zone 6, `$5D060` = `$5D05A + 6`, <= 16): for each officer still alive,
  each of the saved health, stamina and morale (`$1F73A + 4 * officer`, bytes 0-2) that is below its
  pristine value (`$1F758`) goes up by 1. So a sleeping officer recovers 1 point of each stat per 64 ticks, at
  most back to his starting values (from 0 to 255 would take 16,320 ticks). The current officer's saved copy
  is also raised, but that copy is stale and is overwritten when he leaves (2.3), so in effect: **only
  sleeping officers recover**; the officer under control never does (weapons.md "Recovery" stands: the
  medic droid and the recharge unit only treat droids).
- Cryogenics infested (`$5D060` > 16): for each alive officer other than the current one, saved health -= 4
  (per 64 ticks); if it would go below 0: health 0, his alive word cleared, message 45 "CRYOGENICS REPORTING
  LOSS OF HUMAN LIFEFORM", and afterwards F_1F06A (his pod stays closed, he stays in `$1F730`). So a full
  Tweddell or Knight (255) dies after 64 such steps (4,096 ticks of infestation), Hambleton (192) after 48
  (3,072 ticks). Stamina and morale are not touched. No plasmozomb is made from an officer who dies in a pod.
- The cryogenics data terminal (F_1E952, routine 4 of F_1E8DA) reports the pods: text 69 "CRYOGENIC MODULES
  ARE VACANT" if all three are $FF, else text 70 "CRYOGENIC MODULES / HOLDING <n> LIFEFORMS" (n = pods not $FF,
  dead sleepers included; word $A5 + n patched at `$27B3C`; the S at `$27B46` becomes a space when n = 1). The
  byte after it, `$27B48`, is its terminator only while the chamber is clean (`$5D060` <= 16: $FF); when
  infested it is 0, so the text runs on into text 71 "CONDITION DETERIORATING".

## 6. Confirmed in the emulator

Scripts in build/officers/ (local): common.py (logger: one line per tick when anything changes, trapping
F_1D72, plus events: messages, sounds, F_1F2F2, F_1F3C8, F_1EE46, F_2F36, F_2FF6, F_1F62C, F_1F06A, L_23A34,
`$1765E`; select(k) calls F_1EE46 with a0 = officer k's select hotspot record, since a simulated mouse click
on the commander screen did not register), cryo.py, death.py, deceased.py, gameover.py, peek.py. Logs
build/officers/*.log, pictures build/shots/officers-*.png.

- **Start state** (peek.py on build/states/*.state): commander.state (mode 8 at game start): `$1F730` = 00 01
  02, record 0 unused, all alive, ranks 0, `$1F734` = $FF, saved stats = pristine. ingame.state: Tweddell at
  (1020, 348, 896) zone 6, `$1F730` = FF 01 02.
- **Cryo sleep and wake** (cryo.py: Tweddell put at (1018, 346), pod 0, joystick still, from control.state):
  `$26B3` set and `$26B2` counting 1..15 on ticks 2-16, sound $D on tick 1, sound 1 on tick 16; tick 17 state
  $0D, +3 23 (24 - 1), animation 2, command $80, `$1F730` = 00 01 02; +3 down to 0 on tick 39, F_1F2F2,
  F_1F3C8, mode 8 (screen build/shots/officers-cryo-select.png). Selecting Hambleton: F_1F06A, message 46
  (pod 1: "ACTIVATING CRYO CHAMBER ONE"), record 0 at (1020, 364, 896), zone word 4 then 6 on the next tick,
  state 7, +3 31 .. 0 over 32 ticks (the first two are F_1F038's silent ticks), sound $16 ch 2 and 0 ch 0,
  state 0 at the 32nd tick; stats C0 FF C0, damage row 0 = 0A 02 03 03, cooldown 3, colours `$1F0DC` = 09 0A,
  `$3187E` = $328AA; `$1F730` = 00 FF 02, Tweddell's saved stats unchanged (he was at full). With the
  joystick pushed he walked out (-X 4 a tick) and `$26B4` cleared on his first step. Screenshot
  build/shots/officers-cryo-awake-1.png: Hambleton (green) in pod 1.
- **Death and the corpse** (death.py: Tweddell 4/200/200, an alien shot injected): hit on tick 3, message 43,
  state $4E, frames 8, 14, 15, 16 (ticks 5-10), F_2FF6 on tick 10 (sound $80 ch 3), state $4F, `$302C` = 16
  from tick 11, decremented on ticks 19, 27, ... 131 (every 8 ticks), and on tick 138 F_2F36: record 11 =
  identity 11, state 4, at the corpse (1020, 356, 896); `$8EC7` = $84; `$5C9F8` = $FF. In the same tick
  messages 26 (sterilisation sequence initiated), 58 (60 minutes) and 56 (plasmozombs vulnerable): the
  plasmozomb is the only alien. The corpse is drawn on tick 30 (build/shots/officers-death-30.png) and gone by
  tick 160 and 220 (officers-death-160.png, -220.png) although record 0 stays state $4F frame 17 at the same
  place (3.2). F_2F36 kept being called every 8 ticks and returned. Nothing else happened up to tick 220: no
  automatic switch.
- **Space while dead**: F_1F2F2, F_1F3C8, mode 8 (after the fade, about 64 frames later). Selecting Knight:
  message 46 (pod 2, "TWO"), record 0 at (1020, 380, 896), stats FF E0 C0, damage row 0C 02 04 05, cooldown
  5, `$1F730` = FF 01 FF (pod 0 had been empty since Tweddell woke from it), Tweddell's saved stats 00 C8 C8
  00, `$5C9F8` cleared, the plasmozomb (record 11) still hunting. build/shots/officers-death-knight.png:
  Knight (blue) in pod 2.
- **Commander screen with a dead officer** (deceased.py from Knight in pod 2, wake latch cleared, standing
  still): mode 8 again after 39 ticks; hotspot group masks: Tweddell's two buttons 00, Hambleton's and
  Knight's FF (Knight, who has just gone to sleep, can be picked again); name words `$26DDA`: $61
  (DECEASED), $5F, $60. build/shots/officers-commander-deceased.png shows DECEASED under Tweddell's
  portrait (the buttons are still drawn).
- **Recovery** (death.py, Knight in control, Hambleton's saved stats set to 100/100/100): +1 to each at the
  next tick with `$3807C` & 63 = 0 (counter $1C0) and every 64 ticks after (101, 102, 103 at ticks 324,
  388, 452), all three stats together; Tweddell (dead) and Knight (in control, at his starting values)
  unchanged. Writing `$5D060` from the script did not make the chamber "infested": the zone counts are
  rebuilt every tick (F_FE84), so the health went on rising 9, 10, 11 ... (ticks 516-708); the infested
  branch was then tested by forcing the count at the moment F_1F594 reads it (cryoloss.py, below).
- **Cryo loss** (cryoloss.py from Knight in control, Tweddell dead, Hambleton asleep with health 9, the zone 6
  count forced to $20 at $1F5B2): the infested branch on ticks 16, 80, 144, 208 (every 64): Hambleton's saved
  health 9 -> 5 -> 1 -> dead on tick 144: health 0, alive word 0, message 45, F_1F06A; his stamina and morale
  (FF, C0) untouched; `$1F730` still FF 01 FF (he stays in pod 1). Knight (current) was not touched.
- **Game over** (same run): Knight hit with health 4 on tick 259 (message 43, collapse, F_2FF6 on tick 266);
  Space on tick 276 (before the corpse countdown ended): F_1F2F2, F_1F3C8, then L_23A34 directly (no end
  sequence `$1765E`), mode 11: the high score table over the station view, with columns NAME, RANKS, NUMBER
  (build/shots/officers-gameover.png).

### Not confirmed in the emulator (code only)

- The promotion (F_1F62C needs every alien and plasmozomb gone in a lull after a wave), the letter (mode 10),
  its 625 x (rank + 1) points, and the factory's rank check.
- The keys F1-F10, M, B, Q, V opening the commander screen while dead (only Space was tried).
- The dossier (mode 9) and selecting from it.
- Suffocation (F_F4DC), death outside (F_1FA8) and off screen (L_86EE, F_89DA, F_89F0).
- The end sequence `$1765E` for the self-destruct and a bulb explosion (aliens.md and ui.md cover the
  triggers).

## 7. Summary for the remake

- Three officers, data per officer: alive, rank 0-7, saved stats (H, S, M), starting stats, traits (damage per
  hit, fire cooldown), colours, portrait; plus the pod table (3 entries: officer or empty).
- New game: all three asleep in pods 0, 1, 2 (Tweddell, Hambleton, Knight); show the commander screen; the
  chosen one wakes in his pod at (1020, 348 + 16 * pod, 896), zone 6, facing -X, frozen 32 ticks, then
  under control.
- Stand still 16 ticks in an open pod (empty, or your own): asleep (the pod records you), 24 ticks later the
  commander screen; any living officer (including you) can be chosen and wakes in his pod. Stats travel with
  the officer; sleepers recover +1 H/S/M per 64 ticks up to their starting values while Cryogenics holds 8 or
  fewer aliens (count <= 16), and lose 4 health per 64 ticks while it holds more (dying in the pod, message 45).
- Death: collapse 7 ticks, corpse 128 ticks, then it becomes his plasmozomb (the corpse vanishes). Nothing
  automatic: the player presses Space (or a guarded key) to get the commander screen with the dead officer
  shown DECEASED; leaving a corpse early raises its plasmozomb at once. All three dead: straight to the high
  score table.
- Promotion: once per lull, if the station is clear of aliens and plasmozombs: the current officer's rank + 1
  (max 7), message 0, a letter at the next terminal paying 625 x (new rank + 1); rank only unlocks droid types
  4, 5, 6 in the factory (ranks 2, 3, 4).
