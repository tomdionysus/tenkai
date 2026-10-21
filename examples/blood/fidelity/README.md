# Fidelity: the remake against the original

The original Blood (shareware v1.11, `original/`) runs headless under js-dos's DOSBox in Node (`emulators` from
npm), and its memory is read while it plays: the remake's server replays the same inputs and the two are compared.

## The pieces

| File | What it does |
|---|---|
| `emu.ts` | Starts the original: the shareware's files, a BLOOD.CFG with its keys bound, keys in, screenshots out |
| `mem.ts` | Reads the original's RAM inside the emulator's WebAssembly heap: the player's sprite, Blood's sector, wall and sprite arrays (found from the map) |
| `emulators.d.ts` | What the checks use of the emulator beyond its package's types: the global it sets, and its WebAssembly heap |
| `types.ts` | The checks' own outputs: a trace of the original, a replay, a probe's and a rand() log's frames |
| `trace.ts` | Lets attract mode play a demo (its own, or one given in place of BLOOD000.DEM) and samples the player and its velocity, the demo's tick count, the random state (`STEP=1`: every frame, at its start; `DUDES=1`: each dude's place, velocity and AI state too) (and with `DUDES=1` every monster and every sprite made) |
| `lockstep.ts` | Steps the original a frame at a time (a wait patched in where its frame begins), for readers that must see every frame |
| `randlog.ts` | Patches the original's rand() in memory to log each caller and the tick it was in (`../tools/randcalls.py --json` names the callers' source files) |
| `findvel.ts` | Finds Blood's velocity arrays in the original's memory (the words that follow the player's step), for the trace |
| `replay.ts` | Plays a demo's inputs through the server's game and compares with a trace, tick by tick (`--steps`: each tick's move) |
| `random.ts` | Compares the remake's random draws with the original's (both Watcom's `rand()`), tick by tick |
| `dudes.ts` | For each monster: when it stirs, where it ends, its tile, in the original and the remake |
| `views.ts` | The original's screen at chosen ticks beside the remake's view from the server's state at those ticks |
| `montecarlo.ts` | Writes demos of random input, has the original play each, traces, replays and scores (`--score dir` re-scores stored runs) |
| `soak.ts` | Every map run by the server with a random player, for anything that throws, and how long a tick takes |
| `../tools/disasm.ts` | Disassembles BLOOD.EXE at an address (`--fn`: the whole function), naming fixups' targets (`../tools/x86.ts` decodes) |
| `../tools/aistates.ts` | Lists Blood's AI states (28-byte AISTATEs: sequence, callback, ticks, enter, move, think, next) from the exe |
| `../tools/randcalls.py` | Where BLOOD.EXE calls `rand()`, placed by source file through its LE fixups to the asserts' file names |

## Running

```
npx tsx fidelity/trace.ts /tmp/t.json 45                     # the attract demo (E1M1), 45 seconds of it
npx tsx fidelity/replay.ts /tmp/t.json 400                   # the first 400 ticks compared
npx tsx fidelity/random.ts fidelity/trace-blood000-rng.json 175
DUDES=1 npx tsx fidelity/trace.ts /tmp/t.json 25 && npx tsx fidelity/dudes.ts /tmp/t.json 700
npx tsx fidelity/montecarlo.ts 4 360 /tmp/mc                # 4 runs of 360 random ticks
npx tsx fidelity/soak.ts 1800                                 # every map, 1800 ticks each, two skills
```

`views.ts` needs the folder served whole, with the fly-through and the state files it writes (`python3 -m
http.server 8471` in `examples/blood`).

## The stored traces

`trace-blood000.json` is the player through BLOOD000, stepped a frame at a time, with its `seed`: the random state
before the level's set-up, which a stepped trace's first sample is taken too late to hold (`replay.ts --seed N`
gives one to any trace); `trace-blood000-rng.json` has the random state too, `trace-blood000-dudes.json` the
monsters. Traces of the longer demos are tens of megabytes and are kept out of git. `../TODO/ACTIVE.md` says how
far each demo matches.
