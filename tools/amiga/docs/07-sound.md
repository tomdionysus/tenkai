# Sound: rendering a game's driver through a model of Paula

Every Wreckers effect and tune was rendered by running its own sound driver in the emulator and mixing the
captured Paula register writes; the game's own register stream for a tune equalled the standalone rendering on all
four channels (1,588 of 1,588 frame-channel pairs). Sources: `local/wreckers/notes/sound.md`,
`local/wreckers/tools/sounds.py`, `hum_retunes.py`, the kit's `tools/paula.py`.

## 1. Find the driver

- The vertical blank (level 3) handler calls the music's play routine 50 times a second. Wreckers' title
  program's handler calls `$140C0` while a flag is set; the main program's handler calls the driver's play
  entry at $4C138.
- The driver is usually one block loaded from disk: code with a jump table at its start, then its variables, then
  tables, sequences and samples, all addressed relative to the base. Wreckers' in-game driver is sectors 624-753
  (66,560 bytes, not packed) loaded at $4C12A, with a jump table of 14-byte entries (`movem.l / bsr / movem.l /
  rts`): init tune, play, stop, resume, start effect, cut effects, fade. The title has an older build of the same
  driver at $140B2.
- Disassemble it with rd.py using the jump table entries (and any command-handler table) as entry points.
- Identify the replayer if you can: structure, marker strings ("End Of All Vars!"), note tables and period
  formulas often match a known composer's driver (Wreckers': David Whittaker's own replayer). If it is a known
  module format (Protracker `M.K.` at offset 1080), a module player will do; most game drivers are not.

## 2. Run it alone

Rather than decode the format first, run the driver on its own: load just the driver block at its base, install a
vertical blank handler that saves the registers, calls the play entry, acknowledges the interrupt and returns,
then call the entry the game calls (init tune n, start effect n on channel c) with the registers the game passes.

```
python -I tools/sound/replayer.py game.adf 4c12a --skip=4e000 --length=10400 \
    --play=4c138 --call=4c12a --d0=1 --until-zero=4c18c --frames=600 tune1.wav --log=tune1.log.json
```

(Wreckers' tune 1: the driver cut from sector 624, init entry with d0 = 1, stopping when the "playing" byte at
$4C18C goes to 0. The result is byte-identical to `local/wreckers/tools/sounds.py music`.) In Python,
`Standalone(blob, base, play).call(entry, d0=..., d1=...)` then `.capture(frames, until=...)`.

## 3. Capture and mix

`paula.Capture(m)` logs every write to AUD0-3 (LCH, LCL, LEN, PER, VOL) and DMACON with its time to the scanline,
and after each frame copies the memory each channel points at, so a wave the replayer rewrites while it plays
(Wreckers' pulse-width-modulated synth voice) is heard as it was. `paula.mix()` plays the log through a model of
Paula's DMA:

- a channel latches its pointer and length when its DMA is switched on, and again each time it reaches the end
  of the block (so a pointer written while it plays takes effect at the next loop, as on the hardware);
- period and volume take effect at once; periods below 124 are clamped (the DMA cannot go faster);
- a sample plays at clock / period bytes a second (PAL clock 3,546,895 Hz); volume 0-64;
- channels 0 and 3 are left, 1 and 2 right.

Save the log (`cap.save`, `--log`) and remix later with `paula.py mix log.json out.wav [--mono] [--channels=02]`.

## 4. Sampled effects

Samples are 8-bit signed PCM. Played at a period p they run at 3,546,895 / p Hz: write them out at that rate,
unchanged (`paula.py pcm sample.raw out.wav --period=357`). Drivers often store a rate and compute the period
(Wreckers: period = 3,579,545 / rate, an NTSC constant, with the PAL clock doing the playing).

## 5. Effects that never end, and loops

Some effects run until stopped (Wreckers' station hum). Render one full cycle: model the effect generator's state
and stop when the whole state repeats (period, counters, envelope position, pattern bits), recording the loop
start and length in samples, so a remake can loop exactly (Wreckers' `sounds.py` modelled the effect player and
checked the model against the driver tick for tick for all 47 synthesised effects).

## 6. Check against the game

Run the game itself, trap its "play an effect" call (Wreckers' `place_effect`, F_1C68: id in d0, channel in d1)
and log which calls are accepted, and capture Paula during play: compare each effect's register frames with the
standalone rendering. This catches what the game does around the driver: Wreckers refuses every effect while a
tune plays, lets a sample on channel 3 finish, restarts the hum every frame on channel 2, and retunes a running
effect by poking the driver's channel record (`hum_retunes.py`).

## With the C emulator (native/a500), in Node

`audio <path>` logs every write to DMACON and AUD0-3 (frame, line, register, value, the writing instruction);
`audio` alone stops it. The PCs in the log find the driver at once (Paradroid 90's: $3B4A-$3E22). Then run the driver
inside the game itself rather than alone: make the game's own request routines return at once (poke `rts` over
them), stop what plays by sending each channel's routines to the driver's `rts`, write a request into a channel's
record as the request routine would, run some frames under the log, and mix:

```
node tools/sound/paula-mix.mjs log.txt chip.bin out.wav [from-frame] [to-frame] [channels]
```

`AudioLog`, `PaulaMixer` (stereo or mono, chosen channels), `PaulaChannel` and `WavFile` (16-bit) are the classes
behind it. Paradroid 90's `tools/export/sounds.mjs` renders all its effects and tunes this way.

## Tools

| Tool | Use |
|---|---|
| `tools/sound/replayer.py` | run a driver block alone (init/effect call, VBL play), capture, mix to WAV |
| `tools/sound/paula-mix.mjs` | Node: mix a native/a500 audio log to WAV (`AudioLog`, `PaulaMixer`, `WavFile`) |
| `tools/paula.py` | `Capture`, `mix`, `write_wav`, `write_pcm8_wav`, `period_to_rate`, `stats`; `pcm` and `mix` commands |
