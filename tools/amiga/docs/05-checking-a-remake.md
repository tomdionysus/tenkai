# Checking a remake against the original: traces and pixel comparisons

Wreckers' remake was checked against the original running in the emulator, tick for tick and pixel for pixel: the
12 recorded station traces and the movement traces for seeds 11-14 are identical. Sources: `local/wreckers/TODO/COMPLETED/03d-wreckers.md`
("Checking the remake against the original"), `local/wreckers/LOCAL-ONLY.md` ("Checking against the original"),
`local/wreckers/tools/movetrace.py`, `stationtrace.py`, `movecheck.mjs`, `stationcheck.mjs`, `checks/move.js`,
`checks/station.js`, `screens.py`, `screens_verify.py`, `screens_probe.mjs`, `dossiercheck.mjs`, `noaddresses.mjs`,
`sources.mjs`, `samecode.mjs`.

## 1. Find the logic tick

Games run their logic at a fixed rate that is often not the frame rate (Wreckers: about 14 logic ticks a second,
each a call of `F_1D72`, the routine its symbol table calls `seqproc`; one main loop pass every 3 or 4 frames
depending on the screen). Find the routine called once per logic step (the main loop's body, a routine that
`emu/hotspots.py` shows run a steady number of times, a name like `seqproc`) and work in ticks, not frames: a
remake's tick and the original's tick are the unit of comparison.

## 2. Record the original, tick by tick

Trap the tick routine and record, at each call, the variables the remake must reproduce: the state as each tick
begins, so entry t is the state after t ticks and entry 0 is the starting state the remake loads.

```
python -I tools/emu/tracer.py --game=tools/wreckers.py --from=build/states/control.state --tick=1d72 \
    --fields=x=25f3a:h,y=25f3c:h,z=25f3e:h,anim=25f38:B --input=cc8:d1 --seed=11 \
    --commands=0,1,2,3,4,1,2,3,4 500 > trace.json
```

Wreckers' `stationtrace.py` recorded much more each tick: the random seed, the wave clock, the spores in flight,
every live alien and droid entity, the alien records on screen, the system levels and the bulbs.

## 3. Drive it reproducibly, through the game's own input path

To compare behaviour under input, the input must be the same on both sides and must reach the original the way the
player's does. Replace the routine that turns the joystick into a command with one that returns the next scripted
command (`TickTracer.drive`, `--input=<routine>:<register>`); the game's own input code then stores and flags
it as it does for the joystick. The commands are runs of one command held for 1 to 40 ticks, drawn from a seeded
generator, so a seed names a whole test (`emu/tracer.py commands()`, from `movetrace.py`).

Putting input in at the right point matters: Wreckers reads input (F_0C94 via F_0CC8) before movement in each tick,
and the remake must do the same. The first movement comparison caught a wrong assumption about exactly this.

## 4. Run the same in the remake and compare

The remake loads entry 0, runs the same commands through its own tick and records the same fields. Report the
first tick that differs, with the fields that differ and the ticks before it: everything after the first
difference follows from it, so the first one is the bug to fix.

```
python -I tools/emu/tracediff.py original.json remake.json --keys=x,y,z,anim [--offset=1]
```

(`--offset` aligns traces that record before and after the tick.) Wreckers' checks did this inside the remake's
own language (`checks/move.js`, `checks/station.js`), runnable in a terminal and in a browser page that drew both
sides on the map as they ran, with switches to print more for one entity (`WATCH=<id>`, `DEBUG=<tick>`).

Things such checks turn up, from Wreckers: the box rule (the original tests `x0 < X <= x1`, the remake's world
library `x0 <= X < x1`, so every box is shifted by one; `local/wreckers/tools/export.py`), how input arrives within
a tick (above), the order of work and of random draws inside a tick (each Wreckers note has a section on it, such
as `notes/droidlift.md` section 8), and updates that run once every n ticks in rotation (droids off screen move
every 11 ticks, one droid a tick later than the last; `notes/droids.md` section 8).

## 5. Pixel comparisons for screens

For a screen the remake draws (a map, an information screen, a menu, a dossier), capture from the emulator both
the picture and the state the drawing read:

1. Trap the screen's drawing routine and save the inputs it reads at its start (the counters, the text being
   typed, the selected slot, the random seed).
2. Read the screen as palette numbers rather than RGB (`planar.decode(m.read(screen, 32000), 320, 200, 4,
   'planes')`), so a palette difference and a drawing difference are told apart. Wreckers stored 135 lines of 320
   palette numbers per picture, base64 in JSON (`screens_verify.py`, `menu_scanner_verify.py`).
3. The remake redraws each picture from the saved state and counts differing pixels (`screens_probe.mjs` drove a
   headless browser through the test page).

Pitfall: **the screen shows the pass drawn before**. A game drawing into a back buffer and copying it to the
screen shows, at a given frame, the picture drawn from the previous pass's state. Wreckers' dossier check draws
with "the counter of the picture before" (`dossiercheck.mjs`); `screens.py` keeps a recorder that pairs each
picture with the tick whose drawing was copied to the screen (`F_16B0`).

For static backgrounds, switch the moving parts off in the original (`m.replace(routine, lambda m: None)` for the
routines that draw figures, knobs, text) and capture what is left: the remake draws the moving parts itself
(`bulbscreen.py`, `factoryscreen.py`, `screens.py`). A HUD overlay can be found as the pixels that stay the same
across several screenshots taken at different places (how Wreckers' `hud.png` was made).

## 6. Keep the remake's code clean of addresses, without losing the trail

While a remake is written from a listing, its comments name routines and addresses (F_1D72, $25F3A). Once the
rules are understood the code should say what it does. Three small tools (in `js/`, from Wreckers' tools):

- `js/SourceTrail.mjs <commit> <src> <notes>`: before cleaning, writes every line that names an address, as it was
  at that commit, into `<notes>/<File>.md`, so each rule can still be traced to the listing.
- `js/AddressLint.mjs <src>`: fails while any line names an address.
- `js/CommentOnlyCheck.mjs <src> [commit]`: proves the clean-up changed comments only (each changed file,
  minified with esbuild, equals the committed one, minified), so the trace checks need not be rerun.

## Tools

| Tool | Use |
|---|---|
| `tools/emu/tracer.py` | per-tick traces, seeded commands through the input routine |
| `tools/emu/tracediff.py` | first differing tick between two traces |
| `tools/gfx/planar.py` | screens as palette numbers |
| `js/SourceTrail.mjs`, `js/AddressLint.mjs`, `js/CommentOnlyCheck.mjs` | address hygiene in the remake |
