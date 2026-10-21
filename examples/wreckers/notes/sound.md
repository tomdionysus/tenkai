# Sound

Status: the sound driver, every effect and every tune are decoded; the effect player is modelled in
`tools/sounds.py` and the model agrees with the driver run in the emulator, tick for tick, for all 47
synthesised effects. Effects are extracted (`build/sound/effects/`, `build/sound/sounds.json`) and the tunes
rendered from captured Paula writes (`build/sound/music/`). Sources: the listing of the driver
(`listings/sound/`, made with rd.py from the disk), the game's listing, the emulator. Which statements are
confirmed in the emulator and which come from the code alone is said in each section ("Confirmed" / "Code").

## A symbol table in the main program

The main program carries the assembler's symbol table, left in by the build: 477 records of 14 bytes at
$37EEC-$39902 (the copper list at $37EEC overwrites its first records at run time), each an 8-byte name (cut to
8 characters), a type word ($A200 a code/data label, $A100 an equate, $E000 an absolute) and a long value.
Extracted to `build/sound-symbols.txt`. The sound names: `alarm` $92E, `curtune` $1C62, `cursound` $1C64,
`place_ef` $1C68 (place_effect), `ld_snd` $245C0, `sound` = $1423C (an equate: the title driver's sample table
area, a leftover). Many others name routines and tables the other notes call F_xxxx (for example `fix_hero`
$C46 = F_0C46 the camera, `collisio` $23FE, `seqproc` $1D72, `end_sequ`, `hiscore` $23A34, the game mode
routines `gmenback`, `loc_back`, `select_b`, `men10_ba`, `hi_back`, `nmen_bac`, `radar_ba`, `fact_bac`,
`lissback`). Not merged into tools/names.txt (not mine to edit); worth doing.

## Where the sound lives

- **In-game driver and data**: disk sectors 624-753 (66,560 bytes, not packed), loaded to `$4C12A` by `ld_snd`
  (F_245C0, file table `$244D8` entry 3) at start-up, after entry 4 (the packed interior tiles, also staged at
  $4C12A) has been unpacked. Code $4C12A-$4CF16, then tables and samples to $5C1E4.
- **Title driver and title music**: title file 3 (sectors 754-863) at `$140B2`, the same driver in a slightly
  older build (no sampled effects, 7 music instruments). The title calls `$140B2` (d0 = 0) to start the tune,
  `$14106` to fade it, `$140CE` to stop.
- The main program has no sound data of its own. Its only sound code is `place_effect` (F_1C68) and the calls
  into the driver's jump table.

## The driver

The format is an executable replayer: a jump table, code, then the tables and sample bank, all addressed
pc-relative from its base (a3 = $4C12A). The layout (jump table of `movem.l / bsr / movem.l / rts` entries, a
"End Of All Vars!" marker after the variables, a note table of period ratios scaled by 1024, a per-instrument
period multiplier = 3579545 / sample rate, a pulse-width-modulated 64-byte square wave as the synth voice, DMA
settle loops of `dbra` $80) is that of David Whittaker's own replayer, the one the music collectors call the
"David Whittaker" format; the manual credits him for the effects and Warren Cann for the music, so Cann's tunes
were written for Whittaker's driver. (Identified from the code; not checked against a player's detector.) No
known module format (no Protracker/Soundtracker header): to play the music elsewhere, render it (done) or port
the driver (its data layout is below).

Jump table (base $4C12A, 14 bytes an entry):

| Entry | Address | Routine | What |
|---|---|---|---|
| 0 | $4C12A | F_4C3BE | init tune d0: stop everything, set the 4 music channels from the tune table |
| 1 | $4C138 | F_4C502 | play: one tick (called from the level 3 vertical blank handler at $1B32, 50 Hz, when $1D71 is set) |
| 2 | $4C146 | F_4C454 | stop all: music and effects off, DMACON = $000F off, ADKCON = $00FF, volumes 0 |
| 3 | $4C154 | F_4C4C0 | resume: audio DMA back on if a tune is loaded |
| 4 | $4C162 | F_4CC36 | start effect d0 on channel d1 |
| 5 | $4C170 | F_4C4A2 | cut every effect at the next tick (each channel's duration counter = 1) |
| 6 | $4C17E | F_4C4EA | fade the tune out: master volume -1 every 3 ticks (64 steps, 3.8 s), then stop |

Variables (offset from $4C12A): +$62 ($4C18C) a tune is playing; +$64 ($4C18E) master volume, 64; +$66
($4C190) tempo; +$68 ($4C192) NTSC flag (skip every 6th tick; 0 here); +$6A-$6D ($4C194-$4C197) channel taken
by an effect (the music keeps sequencing that channel but writes no registers to it); +$6E ($4C198) speed (ticks
per duration unit); +$70 tempo accumulator; +$71/+$72 fade speed and counter; +$74 a tune is loaded; +$75/+$76
music bank and effect samples set up; +$77 transpose for all channels; +$7A ($4C1A4) 4 effect channel records of
40 bytes; +$11A ($4C244) 4 music channel records of 48 bytes; +$1DA ($4C304) pointer to 64 bytes of silence;
+$1E2 ($4C30C) the music instrument table (12 bytes: pointer, loop offset or -1, length in words, period
multiplier); +$1EE ($4C318) the sampled-effect table (8 x 18 bytes); +$27E/+$27F ($4C3A8/$4C3A9) channel and
number of the effect being started; +$280 ($4C3AA) pointer to the wave table.

## Effects

### place_effect (F_1C68): d0 = effect id, d1 = channel 0-3

```
if curtune ($1C62) >= 0:            ; a tune was started
    if a tune is playing ($4C18C):  return        ; no effects over music
    curtune = $FF                   ; the tune has ended: back to effects
if d1 == 3 and cursound[3] has bit 7 (a sample) and channel 3's effect is still running ($4C236): return
cursound[d1] = d0                   ; $1C64-$1C67, one byte per channel
if d0 == $16: d0 = 9 and $4C1F6 = $12   ; (the write is lost: starting the effect overwrites it)
jsr $4C162                          ; the driver starts it
```

So: bit 7 of the id means a **sample** (ids $80-$87) rather than a synthesised effect (ids 0-$2E); a sample on
channel 3 cannot be interrupted by anything on channel 3 until it ends; there are no other priorities: a new
effect on a channel replaces the one there at once. The game keeps sounds apart by channel: 0 and 1 for shots,
hits and clicks (0 left, 1 right: the officer's shot picks the speaker by his facing), 2 for the background
(hum, lifts, alarms), 3 for the samples and the alarm. `cursound` = $2F2F2F2F means "nothing" (written with
every stop); id $2F is not a record (see below) and is used to silence a channel.

Confirmed: traced in the emulator (trap on F_1C68) while firing, with an alien, on the elevator, at death.

### Starting an effect (F_4CC36)

- ADKCON = $00FF (no modulation), the channel marked as the effect's (+$6A + ch = $FF).
- **Synthesised (d0 = 0-$2E)**: AUDxVOL = 0, AUDxLEN = 1, AUDxPER = 124, DMA off for the channel, a short
  wait; the 24-byte record (`$4CF16 + 24 x d0`) is copied into the channel's effect record ($4C1A4 + 40 ch),
  AUDxLEN = the record's length; counters set; the envelope pointer from the envelope table. The sound starts
  on the next tick (AUDxLC, PER, VOL written, DMA on).
- **Sampled (d0 = $80-$87)**: the sample table is built on first use (F_4CBE6) from the bank at $4E50A (each
  sample: length.l, rate.w, then signed 8-bit bytes); AUDxLEN = length / 2, AUDxLC = the bytes, AUDxPER =
  3579545 / rate (357 for 10,000 Hz, 447 for 8,000 Hz; on a PAL machine that plays at 9,935 Hz and 7,935 Hz),
  AUDxVOL = 64, DMA on at once. It is stopped (DMA off) when a counter of (low word of length) x 50 / rate ticks
  runs out (cuts the last tick or so), unless the table's loop byte is set (never). A per-tick period slide is
  supported (+$10 of the table entry; 0 for all eight).

### Each tick (F_4CE1A, from the play routine, 50 Hz)

For each channel with an effect running:

1. Duration: if the record's duration is not 0, count it down; at 0, DMA off and the channel is given back to
   the music. A duration of N gives N - 1 ticks of sound. 0 = endless.
2. Sampled: only the period slide (stopped below 124). Done.
3. Alternation: every `alt_every` ticks rotate `alt_pattern` right one bit; the bit shifted out picks `alt2`
   (1) or `alt1` (0) to add to the period. ($AA alternates +alt1, +alt2, ...; $55 starts with alt2.)
4. period += `step`.
5. Reset: if `reset_every` is not 0, every that many ticks period = `reset_period`.
6. Envelope: every `env_speed` ticks the next envelope byte: 0-64 is the volume (AUDxVOL); $80 restarts the
   envelope from its first byte; another byte with bit 7 ($FF) holds the last volume.
7. AUDxPER = max(period, 124).
8. AUDxLC = wave table ($4D64E) + `wave1` or `wave2` (picked by rotating `wave_pattern` each tick, as the
   alternation), AUDxLEN stays the record's length (in words). DMA on.

The waves the records use ($4D64E + offset, signed bytes): +$000 a rounded square, +$080 a stepped ramp,
+$180 sawtooth, +$200 noise, +$280 a square of period 4 bytes (a high whine), +$300 2,000 bytes of noise (most
explosions and shots), +$AD0 1,002 bytes of a lower noise. The record's length decides how much of the table
plays as one cycle (64 words for the tones, 501 or 1,000 words for noise), so the period sets the pitch of the
noise or tone.

Confirmed: `tools/sounds.py check` runs every record through the driver alone in the emulator and compares
per-tick AUDxPER, AUDxVOL, AUDxLC and DMA with the model: all 47 agree for their whole length (or 300 ticks for
the endless ones).

### Record layout ($4CF16, 47 records of 24 bytes)

| Offset | Size | Field | |
|---|---|---|---|
| +0 | w signed | step | added to the period every tick |
| +2 | w | reset_period | period set every `reset_every` ticks |
| +4 | w signed | alt1 | added every `alt_every` ticks when the pattern bit is 0 |
| +6 | w signed | alt2 | ... when the bit is 1 |
| +8 | w | period | the starting period |
| +A | w | wave1 | offset into the wave table when the wave pattern bit is 0 |
| +C | w | wave2 | ... when 1 |
| +E | b | reset_every | ticks, 0 = never |
| +F | b | alt_every | ticks, 0 = never |
| +10 | b | alt_pattern | bits, rotated right |
| +11 | b | wave_pattern | bits, rotated right each tick |
| +12 | b | duration | ticks + 1, 0 = endless |
| +13 | b | env_speed | ticks per envelope step |
| +14 | b | envelope | number (table $4D37E, 19 envelopes) |
| +15 | b | sample | 0 (the driver also uses this field of the channel record for sampled effects) |
| +16 | w | length | AUDxLEN, words |

Envelopes ($4D37E, word offsets from $4C12A; volume bytes, $80 loop, $FF hold):

| # | Bytes |
|---|---|
| 0 | 40 38 30 28 30 2e 2c 24 26 24 22 1e 1c 1a 18 14 12 10 0e 0a 0c 08 06 04 08 06 04 02 06 04 02 01 ff |
| 1 | 04 08 0c 10 16 18 1c 1a 1e 23 28 2d 32 38 40 38 30 28 ff |
| 2 | 28 20 18 10 08 06 04 02 01 ff |
| 3 | 08 10 18 1e 23 28 2d 32 38 40 38 32 2d 28 23 1e 18 10 08 04 03 02 01 ff |
| 4 | 08 10 18 1e 23 28 23 1e 18 14 10 0c 08 04 03 02 01 ff |
| 5 | 02 04 06 08 0a 0c ff |
| 6 | 04 08 0c 10 14 20 ff |
| 7 | (alien noise level, $4D41A) 80 |
| 8 | 20 18 10 08 06 04 02 01 ff |
| 9 | 08 10 18 20 30 40 ff |
| 10 | 1c 1a 18 14 12 10 0e 0a 0c 08 06 04 08 06 04 02 06 04 02 01 ff (the tail of 0) |
| 11 | 18 14 10 0c 08 06 04 02 01 ff |
| 12 | 30 18 08 01 30 18 08 00 80 |
| 13 | 20 18 14 18 10 1c 80 |
| 14 | 08 0a 0b 09 0b 09 80 |
| 15 | 40 38 30 28 24 22 1e 1c 1a 18 14 12 10 0e 0c 08 06 04 02 01 ff |
| 16 | 0a 0c 0e 0e 0c 80 |
| 17 | 18 10 0c 08 06 04 02 01 ff |
| 18 | 0a 0a ff |

### The effect table

Periods are Paula periods (PAL: frequency of one wave-table byte = 3,546,895 / period); "ticks" are 50 Hz
vertical blanks (the driver's tick, not the game's logic tick). Rows in **bold** were triggered by the game in the
emulator (see "Confirmed in the game"); the rest are from the code (call sites and their routines; the
"what" of a few is a reading of the routine, marked "?").

| Id | Ch | Played by | What | Start period, step / tick, alternation, reset | Volume (env, speed) | Length | Wave |
|---|---|---|---|---|---|---|---|
| 01 | 0 | F_25FE (cryo pod), end_sequ+$B0 ($1770E) | officer goes to sleep in a cryo pod; the end sequence | 124, +3 | env 6 / 4 | 169 ticks | $300 noise, 1000 w |
| 02 | 0 and 1 | F_60B0 doorStart, F_6204 doorsAutoClose | a door opens / closes (started on both channels at once) | 180, -2, +-10 each tick | env 15 / 2 | 24 | $300, 1000 w |
| 03 | 2 | F_1FA8 (seqproc, outside) | spacesuit breathing in, every 64 frames | 600, -1 | env 3 / 2 | 49 | $300, 1000 w |
| 04 | 2 | F_1FA8 | breathing out, 32 frames later | 800, +1 | env 3 / 2 | 49 | $300, 1000 w |
| 05 | 0 | F_1809C projectileHit | a shot kills a plasmodian (id > 13) | 124, +100, +-1, reset to 124 every 5 | env 15 / 2 | 19 | $AD0, 501 w |
| 06 | 0 | F_18868 sprayHull | the suit's spray catches an alien in the hull | 124, +1, +-100 | env 8 / 8 | 29 | $AD0, 501 w |
| 07 | 1 | F_1826A damage | damage to an identity above 10 | 200, +35, +-270, reset to 5000 every 255 | env 0 / 12 | 129 | $AD0, 501 w |
| 08 | 1 | F_1E240 (news) | a new message on the ticker | 610, +4, +-1, reset to 610 every 2 | env 12 / 1 | 7 | $280, 64 w |
| **09** | 2 | via $16; F_7E4A stateRiding; F_31D8 | the station hum (endless); the elevator (reset $0808); a Battlepod bay | 1800, +30, +-8, reset to 1800 every 5 | env 16 / 11 | endless, loop 110 ticks | $000, 64 w |
| 0A | 2 | F_1C9FA factoryScreen | droid factory screen hum (endless) | 900, +55, +-80, reset every 14 | env 13 / 7 | endless, loop 42 | $080, 64 w |
| 0D | 0, 1 | F_25FE, F_294E, F_26EE | blip when he starts standing in a cryo pod, a lift stop, a re-entry hatch | 898, -15, +-4, reset every 2 | env 15 / 1 | 14 | $280, 64 w |
| 0E | 0-3, 1 | end_sequ (F_177D6, all four channels), F_7EF8 | explosions of the end sequence; ? F_7EF8 (step $16 of some script) | 324, +10 | env 15 / 10 | 149 | $AD0, 501 w |
| 0F | 2 or 3 | F_0932 (main loop) while `alarm` ($92E) is set | self-destruct siren, endless: 900 and 1310 alternating every 5 ticks | 900, +-410 every 5 | env 18 (10) | endless, loop 10 | $280, 64 w |
| 10 | 1 | F_18562 (misc_dam) | ? sparks of a damaged machine | 230, +4, reset to 124 every 2 | env 17 / 3 | 11 | $300 |
| **11** | 0 or 1 | F_17B78 fireWeapon | the officer fires (channel by facing) | 800, +70, +-190 | env 2 / 3 | 14 | $300 |
| 12 | 0 | F_17B78 | a droid of class 1-3 fires | 324, +130 | env 15 / 2 | 19 | $300 |
| 13 | 0, 1 | F_1809C, F_8272 alienFalling, F_1ADF6 | alien spit hits a droid; a spore lands on the hull; the Battlepod kills an alien | 400, +40, +-100 | env 3 / 1 | 11 | $300 |
| 14 | 0 | F_17B78 | a droid of class 4-8 fires | 700, +150, +-40, reset to 850 every 6 | env 15 / 3 | 39 | $300 |
| 15 | 0, 1 | F_181FA shotDamage, F_32F2 evSporeLanded | a jelly (id 11-13) is hit; an alien drops to the floor | 900, +240, +-100 | env 8 / 2 | 10 | $300 |
| **16** | 2 | F_0932 and every return to play, F_FE84 | = effect 9, the station hum | | | | |
| 17 | - | (not played) | | 200, +20, +-30, reset every 2 | env 15 / 8 | 11 | $300 |
| **18** | 0 | F_17B78 | an alien (or jelly) spits | 400, +80, +-20, reset to 450 every 6 | env 15 / 2 | 14 | $300 |
| **19** | 1 | F_1809C | a shot hits the officer | 700, +150, +-15 | env 8 / 3 | 14 | $300 |
| 1A | 3 | F_15B4 (text entry) | key click | 186, +-4 | env 0 / 1 | 1 | $300 |
| 1B | 1 | F_12990 (newstime) | a digit of the clock changes | 1200 | env 8 / 2 | 9 | $300 |
| 1E | 0, 2 | F_DD22 (radar), F_1D8C0 bulbScreen | radar blip; the bulb stabiliser screen opens | 390, -10, +-1, reset every 2 | env 12 / 1 | 4 | $280, 64 w |
| 1F | 1 | F_2F0E (event 12) | a plasmozomb's tread | 200, +-10 | env 12 / 1 | 5 | $AD0 |
| 20 | 1 | F_2234 (seqproc, outside) | ? the jetpack, outside | 160, +2, +-1, reset every 2 | env 4 / 3 | 49 | $300 |
| 21 | 1 | F_B148 | ? a HUD panel drawn (played once, not repeated while it is the sound on 1) | 200 | env 6 / 1 | endless, constant | $300 |
| 23 | 2 | F_FE84 countAliens | **alien noise**: endless, volume = alien noise level | 1500, +10, +-10, reset every 35 | env 7 (the level) | endless, loop 70 | $AD0, 501 w |
| 29 | 1 | F_B6E4 hotspotHit | a click on a hotspot | 990, -220, +-1 every 2, reset every 9 | env 8 / 1 | 6 | $280 |
| 2B | 1 | F_2EEA (a script end event) | ? jelly attack | 1600, +100, +-100, reset every 6 | env 15 / 2 | 19 | $AD0 |
| 2C | 2 | F_7E4A stateRiding | shuttle car hum (endless) | 380, +-40 | env 5 / 2 | endless, loop 2 | $300 |
| 2D | 0 | F_1D9A0 (bulb screen) | the heat bar warning, every 8 frames | 134, +10, +-10, reset every 2 | env 15 / 3 | 14 | $AD0 |
| **2E** | 0, 1 | F_17F3C projectileWall, F_1809C | a shot bursts on a wall or on a droid | 124, +200, +-15 | env 0 / 1 | 19 | $AD0 |
| 2F | 2, 3 | F_0932, F_31D8, stop | silence (see below) | | | | |
| 80 | 3 | F_2B2A collideCharacters, F_2FF6 evOfficerDown | sample 0: the officer grabbed by a plasmozomb / falls dead | 357 (9,935 Hz) | 64 | 15,370 bytes, 1.55 s (stopped at 76 ticks) | |
| 81 | 3 | F_1FA8 (outside, air gone) | sample 1: choking, every 32 ticks | 357 | 64 | 9,256, 0.93 s | |
| 82 | 3 | F_1FA8 | sample 2: choking, 16 ticks after | 357 | 64 | 6,702, 0.67 s | |
| 83 | 3 | F_1826A damage, F_80F2, F_8B76 | sample 3: a droid destroyed | 357 | 64 | 10,108, 1.02 s | |
| 84-87 | 3 | F_12608 droidSpeech | samples 4-7: droid chatter: one at random for each "$" in a droid's message, its period set to 447 - 16 + 0/16/32/48 at random (via $4C242) | 447 (7,935 Hz) | 64 | 4,484 / 4,548 / 3,994 / 2,028 | |

Unused records: 00, 0B, 0C, 17, 1C, 1D, 22, 24-28, 2A (no call site found; 00 and 01, 03 and 04, 0B and 0C,
2A and 2B are pairs differing in one field).

Id $2F is past the end of the table: the "record" is the start of the envelope table. Its sample field reads
$86, so the tick takes the sampled path, which never turns DMA back on; its duration reads 18. So $2F silences
the channel (volume 0, DMA off from the start) and gives it back after 17 ticks. The game uses it to stop the
siren (F_0932 when the alarm ends) and in F_31D8. Confirmed in the emulator: no DMA on for the channel.

### Retuning a running effect

The game changes channel 2's running effect through `$4C1F6`, the high byte of its reset period (channel 2's
effect record +2): the elevator plays effect 9 and then writes 8 (reset period $0808 = 2,056, a lower hum,
F_7E4A); the Battlepod writes $0E or $0D every pod tick (F_1AC2C: $0D while firing at $1AC4A, $0E not at $1AC40;
reset period $0D08 = 3,336 or $0E08 = 3,592, the hum about an octave lower; notes/battlepod.md section 7).
F_1C68's own write for $16 ($12, a higher hum) happens before the effect starts and is lost.

`tools/hum_retunes.py` renders effect 9 retuned (default $0D and $0E; others as arguments, e.g. 08 for the
elevator) through the driver alone: a caller starts it on channel 2 and writes the byte in the same frame, as
the game does; channel 2's registers agree with the model (model_effect with that reset period) for all 114
ticks, and the loop is the same 110 ticks from tick 4. The WAVs are build/sound/effects/09-0d.wav, 09-0e.wav,
added to build/sound/sounds.json as ids '9/0d', '9/0e'; run it after `sounds.py effects` (which rewrites
sounds.json) and before `node tools/remake_assets.mjs`.

## The background: an effect, not music

During play there is no music. Channel 2 carries the background, always an effect:

- **The station hum**: id $16 (played as effect 9: a low buzzing square wave, period 1,800-1,920 sweeping in 5
  ticks, volume 10-14 in a 55-tick cycle). F_0932, run every frame by the main loop, starts $16 on channel 2
  whenever play mode is on and channel 2's sound is anything but 9, $2C or $16. Every return to play (closing
  a screen, F_B9AC, F_1EF4C ...) also starts it.
- **The lifts**: riding the elevator (F_7E4A, car 0) starts effect 9 retuned to $0808 (lower); a shuttle starts
  $2C. Both endless until something else takes channel 2 (the arrival, F_1C1C8, restarts $16).
- **The siren**: while `alarm` ($92E, a long) is set, F_0932 keeps $0F on channel 3 in play (on channel 2 in
  modes 1 and 2) and stops it with $2F when the alarm is cleared.
- **Alien noise** ($23): F_FE84 (countAliens) sets `$4D41A` = min(4 x aliens in the officer's zone, 48) and
  starts $23 on channel 2 if there are aliens in his zone (and channel 2 is not playing $0F, 9 or $2C), else
  $16. $4D41A is the only volume of envelope 7, which $23 uses, so the noise is louder the more aliens.
  **But** F_0932 does not list $23 among the sounds it leaves alone, so in play mode it starts $16 over it in the
  same frame or the next: the alien noise is heard for at most a tick, and the hum restarts (from volume 0) each
  time F_FE84 runs (every logic tick) while aliens are in the zone, which makes the hum stutter. Confirmed in
  the emulator (below): 4 frames of $23's wave in 505 with aliens about, and the hum restarted every 5 frames.
  A flaw of the original; the remake should probably play $23 (mixed with or instead of the hum) at the
  level's volume.

## Music

### Tunes and when they play

`curtune` ($1C62) holds the tune last started (0-2) or $FF (no tune: effects). A screen that wants a tune
starts it only if `curtune` differs; going back to play sets `curtune` = $FF and `cursound` = $2F2F2F2F, stops
the driver (entry 2) and restarts the hum. While a tune plays, place_effect refuses all effects (the tunes use
all four channels); when the tune has ended, the next effect call returns to effects mode.

| Tune | Where | Started by | Speed | Length |
|---|---|---|---|---|
| 0 | the terminal / console screen (mode 7), the game control menu (mode 6), commander selection (mode 8), the high-score screen (mode 11) | $1E850, $1F786, $1F31C, $23A4A | 20 | loops: channel 1 is a 40-note figure of 2,560 ticks (51.2 s), channel 0 one held note (A, 40 ticks), channels 2 and 3 320-tick figures; the whole repeats every 2,560 ticks |
| 1 | promotion (mode 10, F_1EBCE) | $1EBE8 | 9 | a 4.1 s fanfare, ends itself (command $84 at 207 ticks); leaving the screen fades (entry 6) |
| 2 | the officer's death (F_7AA6, state $0F) and suffocation outside (F_1FA8 when the suit's air $10191 is gone) | $7AD4, $205E | 12 | 7.9 s, ends itself (channel 3, 396 ticks); F_7AA6 then returns to effects |
| title | the title program, on the title pictures | title $884 | 10, tempo 14 | loops every 3,680 ticks: 77.8 s (the tempo skips 14 ticks in 256: 47.3 ticks a second) |

There is no separate ending tune: the end sequence (end_sequ, around $1765E-$177D6) stops the music and plays
effects ($01, then $0E on all four channels for the explosions).

The in-game tunes use one instrument only: the driver's synthesised pulse wave (below). The title tune has six
sampled instruments plus the pulse wave:

| Title instrument | Address | Bytes | Stored rate | Loops |
|---|---|---|---|---|
| 0 | $15402 | 2,960 | 10,000 | no |
| 1 | $15F98 | 8,714 | 16,100 | no |
| 2 | $181A8 | 9,758 | 16,100 | no |
| 3 | $1A7CC | 1,282 | 16,700 | no |
| 4 | $1ACD4 | 14,022 | 8,100 | yes (whole) |
| 5 | $1E3A0 | 6,558 | 16,100 | no |
| 6 | $1FD44 | 64 | 8,500 | the pulse wave |

### Data layout (in-game file; the title's is the same at other addresses)

- **Tune table** `$4CA0A` (title `$1494A`), 10 bytes a tune: speed (signed byte: ticks per duration unit),
  tempo (byte, added to an 8-bit accumulator each tick; a carry skips the music that tick), then four words:
  offsets from the base of each channel's track list.
- **Track list**: words, offsets from the base of sequences, 0-terminated; at the end it starts again (all tunes
  loop unless a sequence ends them).
- **Sequence**: bytes.
  - 00-7F: a note (index into the note table, plus the transposes and the arpeggio), played for the current
    duration. The sample is (re)started and DMA turned on; the volume envelope restarts.
  - 80: end of sequence, next in the track list. 81 s d: portamento (speed, delay). 82: rest for the
    duration. 83: tie (hold the note for another duration). 84: end of tune (everything stops). 85 n:
    transpose all. 86 s d: vibrato (speed, depth). 87: vibrato off. 88 n: channel transpose. 89 w: another
    track list. 8A n: speed. 8B n: fade out (a volume step every n ticks). 8C n: master volume.
  - 90-9F: arpeggio table n (`$4C9B8` word offsets; bytes added to the note each tick, bit 7 marks the last
    and loops).
  - A0-AF: volume envelope n (`$4D474` word offsets; the byte before the envelope is its speed in ticks;
    volumes 0-64 scaled by the master volume / 64; bit 7 holds).
  - B0-BF: instrument n (`$4C30C + 12n`: pointer, loop offset or -1, length in words, period multiplier).
  - E0-FF: duration = (n - $DF) x speed ticks.
- **Periods**: note table `$4C928`, words = period x 1024 for a multiplier of 1024; the period written is
  table[note] x multiplier >> 10, where an instrument's multiplier = 3,579,545 / its stored rate (so the
  table is in the same units for every sample rate). Example: note $21 on the pulse wave (rate 8,500,
  multiplier 421): table[$21] = 1,218, period 1,218 x 421 >> 10 = 500: a 64-byte wave at 3,546,895 / 500 / 64 = 111 Hz
  (A2).
- **Each tick** (F_4C502): the pulse wave's duty cycle moves one word: the 64-byte wave (32 bytes $C0, 32 $3F
  at the start) has the word at offset 32-48 set to $C0C0 going up and $3F3F coming back, so the pulse width
  sweeps between 1/2 and 3/4 and back over 16 ticks; then each channel: duration count; one tick before the
  next event the note is keyed off (DMA off) unless that event is a tie; at 0 the next events are read;
  between, the period is recomputed (arpeggio, portamento, vibrato) and the envelope stepped.

### Extracted

`tools/sounds.py music` runs the driver on its own in the emulator (a vertical blank handler calling its play
entry, as the game does), captures Paula with `amiga-tools/tools/paula.py`, and mixes:

| File | Length | Notes |
|---|---|---|
| build/sound/music/tune0.wav | 54.1 s | one pass (2,560 ticks) and a little; loops |
| build/sound/music/tune1.wav | 4.2 s | ends |
| build/sound/music/tune2.wav | 8.0 s | ends |
| build/sound/music/title.wav | 150.2 s | two passes |

Each comes with its register log (`*.log.json`, re-mixable with `paula.py mix`). Waveform statistics (left
channel RMS per 5 s): tune 0 a steady 2,400-2,500 of 32,767 with peaks 6,656; tune 1 3,278; tune 2 4,106 then
the tail; title 618 for the first 5 s (a quiet opening) then 2,200-2,750 throughout; no silent gaps. The
first notes are where the code says: tune 0 channel 0 starts on period 500 (note $21) at volume 40.

## Extracted effects

`tools/sounds.py effects` writes `build/sound/effects/<id>.wav` and `build/sound/sounds.json`:

- Synthesised effects 00-2E: rendered through the driver in the emulator (channel 0 alone), 16-bit mono 44,100
  Hz, the envelope included (volume 64 = full scale 8,192: a remake plays them at volume 1 and scales the
  whole). Endless ones (09, 0A, 0F, 16, 1C, 21, 22, 23, 2C) are rendered to one full cycle after the start,
  with `loop_start` and `loop_length` in samples (the state of the generator repeats exactly from that tick;
  the seam is at a tick, not at a zero crossing). 23 is rendered at the loudest level (48).
- Sampled effects 80-87: the bytes as they are, as 8-bit WAVs at the rate they play on a PAL Amiga (3,546,895 /
  period: 9,935.3 Hz for 80-83, 7,934.9 Hz for 84-87), volume 64, no loop. The driver stops them a little
  before their end (`stopped_after_ticks`).
- sounds.json per effect: id, file, kind, rate, volume (0-64), loop_start/loop_length, channel, used_by, what,
  the record fields and envelope (synthesised), period, stored rate and length (samples).

## Confirmed in the game

`tools/sounds.py ingame` (output in build/sound/ingame.txt) runs the game itself and logs each F_1C68 call
(id, channel, accepted or refused) and Paula's registers, and compares each accepted synthesised effect's
frames with the model:

- **Firing** (control.state, fire held): the officer fires every 19 frames: $11 on channel 0 and in the same
  frame $2E on channel 0 (the shot bursts on the railing at once), so $11 never gets a tick there; $2E's 18
  ticks match the model each time. Channel 2 holds the hum ($16, effect 9: periods 1,800-1,920, volume 10-14).
- **An alien** (a spore injected beside the officer, as build/aliens-spawn.py): $13 (the spore landing), $15
  (dropping to the floor), $08 (message), then $23 and $16 alternating on channel 2 each logic tick (above),
  $18 (the alien spits, channel 0) and $19 (the spit hits the officer, channel 1). All accepted calls that got
  ticks match the model.
- **The elevator** (the officer put in the upper stop's doorway as build/lifts/test.py does, standing still):
  $0D on channel 0 when he starts waiting (15 ticks match), then at boarding $09 on channel 2 followed by the
  write $4C1F6 = $08: channel 2's periods go from the hum's 1,800-1,920 to 2,056-2,176, and 200 ticks match
  the model with reset period $0808. Mix: build/sound/ingame-elevator.wav.
- **Death** (health 2, an alien shot injected as build/weapons/hit.py): $19 (hit, channel 1), $08 (message),
  $80 (the sample, channel 3) 31 frames later, then tune 2 started by F_7AA6 at frame 2321 (80 frames after).
  The game's own register stream for the tune equals the tune run alone in the driver for 400 frames on all
  four channels (1,588 of 1,588 frame-channel period/volume pairs). Mix: build/sound/ingame-death.wav.
- Totals: 119 accepted synthesised-effect calls compared, none differing; mixes non-silent (alien run RMS 788,
  elevator 1,112, death 2,742 of 32,767).

From the code only (not triggered in the game): the uses of every other id in the table (call sites read), the
siren and its stop with $2F (the driver's behaviour for $2F is confirmed standalone), the Battlepod retune,
tunes 0 and 1 and when they start (rendered standalone; the death tune shows the standalone rendering equals the
game's), the title tune (rendered standalone from the title's file), droid chatter's pitch change.

## Tools

- `tools/sounds.py` (Wreckers): tables, model, extraction, checks (see its docstring).
- `amiga-tools/tools/paula.py` (general): capture Paula register writes from a running machine (per scanline),
  mix them to WAV through a model of Paula's DMA (latching pointer and length at DMA on and at each block end,
  period and volume at once, period floor 124, channels 0/3 left and 1/2 right), 8-bit PCM to WAV, period to
  rate.
- `listings/sound/*.asm`: the driver disassembled (rd.py with the jump table and the 13 command handlers as
  entries).
