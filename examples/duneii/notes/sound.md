# Sound and music (Amiga Dune II)

Findings from reading the program (`build/exe/hunks.bin`, listings in `listings/game/001088-007164.asm`) and parsing
the disk files. Nothing lives in the program's data hunks or off the filesystem: every sample is in an `MXTX` file.

## Where the sounds are

| File | Disk | What |
|---|---|---|
| `DUNEGAME.ENG` / `.GER` / `.FRE` | 1 | All in-game sound effects, the in-game speech and the in-game "music" track. Loaded at game start by language (name `DUNEGAME` at $200c, extension added by $72e2). Instruments 9-15 differ between languages (speech); the rest are byte-identical sizes. |
| `INTRO1A.ENG/GER/FRE` | 5 / 2 | Intro narration (2 tracks, 5 instruments). |
| `INTRO1B.MX` | 2 | Intro music (11 tracks, 9 instruments). |
| `FINALE.MX` | 5 | Finale music (2 tracks, 4 instruments). |

## MXTX format (big-endian)

Checked: the parser below lands exactly on the end of all four files tried (DUNEGAME.ENG, INTRO1A.ENG,
INTRO1B.MX, FINALE.MX). Loader: `F_6756` ($6756).

    "MXTX"
    u16 tempo                     (100-123; stored at $451c2)
    u16 flags                     (bit 0 -> $451c0, bit 1 -> $451d1 bit 3; bit 15 = skip 256 bytes; all files: 2)
    u16 trackCount
    trackCount x { u32 eventCount; eventCount x 6-byte event }
    u16 instrumentCount
    instrumentCount x {
      u16 program                 (the number c0 events and the sound table use; not always contiguous)
      s16 tune                    (fine tune in 1/24 semitones, see pitch below; -> instr+$12)
      u16 ?                       (always $8000; -> instr+$10)
      u16 chunks                  (1 or 3; see below)
      u32 attackLength            (bytes)
      u32 loopLength              (bytes, 0 = one-shot)
      u16 n1, u16 n2              (entry counts of two 4-byte tables, probably envelopes; not decoded)
      n1 x u32, n2 x u32
      chunks x sample data: chunk k is (attackLength + loopLength) << k bytes (each one twice the last: the
        same sound at double resolution, used for lower notes)
    }

Samples are 8-bit signed PCM, attack part then loop part. Instrument records are copied to the table at
$449a8 (22 bytes each, indexed by program).

Events: `u8 a, u8 b, u16 delta, u16 data` (delta in ticks since the previous event, track-relative).
- `a < $80`: a note; `a` = MIDI note, `b` = $80 | velocity bits | channel (low nibble), `data` = duration.
- `$bn`/`$b0 ch`: controller; `data` = controller << 8 | value (7 = volume, $07 7f). The driver handles
  controllers 5, 6, 7, 10, $25, $40, $41, $51, $64, $65, $78, $79, $7b, $7e, $7f (table at $4d00).
- `$c0 ch`: program change, `data` = program.
- `$e0 ch`: pitch bend, `data` $4000 = centre.
- `$a0 ch`: marker; with byte 4 = 0 it is the loop start (`F_5db8`). `$80 ch`: seen at the start of music tracks.
- `$ff`: end of track; the player jumps back to the start / loop marker.

## The driver

A MIDI-style software synth running from a VBlank interrupt server (`AddIntServer(5)` at $5328, data from $45204),
allocating Paula channels through `audio.device` (opened at $53aa, string at $539c) and writing the channel
registers itself (`F_4c4a` silences channel n with `move.l #$10000, $dff0a6 + 16n`). Four voice records of $34
bytes at $44f28 (one per Paula channel), sixteen MIDI channel records of $16 bytes from $44af2 (pointers at
$45124), plus an extra sound-effect channel record at $45138 (channel $10). Clock constant: $361f0f (PAL
3546895) or $369e9a (NTSC 3579546) at $52ce.

Entry points (C calling convention, arguments on the stack):

| Address | Role |
|---|---|
| $51d4 | init driver for N tracks (DUNEGAME: 21; intro: 5) |
| $6756 | load an MXTX file (name or handle, mode: 0 = all, 1 = tracks only, 2 = samples only) |
| $5f2e | select track n (returns 0 if n >= trackCount) |
| $5e30 | play the selected track from event position n |
| $5ee8 | stop all voices; $5342 shut the driver down |
| $5f66 | play one note now: (note, program, duration, velocity, flag). Sends command 1 to the driver's task (Signal at $5fb4) and waits; handler at $61e6 |
| $61b0 | command 6: probably "is this note handle still playing" (called by `F_204a`, which the phrase player polls) |

Pitch (`$491e`-`$49d8`, exp2 table at $4fcc, routine `$4f84`):

    x      = note*256 + tune*256/24 (+ pitch bend) - $2d00        semitones*256 from MIDI note 45
    log2P  = 9.99 - x/(12*256)                                    ($9fd77 in 16.16)
    period = 2^log2P   ~= 1017.1 * 2^(-(note - 45 + tune/24) / 12)

While period > ~508 and another chunk exists, the next (double-length) chunk is used and the period halved;
periods below ~125 do not play. Rate = clock / period. So for note 60 an instrument plays at
3546895 / (1017.1 * 2^(-(15 + tune/24)/12)) Hz: tune 112 -> 10860 Hz, 140 -> 11618 Hz, -20 -> 7906 Hz.
Cross-check: the sound table's duration field / play time is a constant ~9870 for every entry whatever the
note and tune, so the formula is consistent.

## In-game sound effects

`F_214e` ($214e) is the game's Voice_Play(id) (OpenDUNE name). It is reached through the jump stubs $2170c and
$2d05e, from Script_General_VoicePlay ($214f0, script function $26 of UNIT.EMC) and Script_Structure_VoicePlay
($291e6), and from code. It does nothing unless sound is on ($40cce). The ids are the Amiga's own (0-21), not
OpenDUNE's soundIDs: there is no mapping, the id indexes the table directly.

- Table at $3b200: 22 entries of 4 longs: note, program, duration (driver ticks), velocity ($7f). Entry 0 empty.
- `$3b360` (word, low byte toggled 0/1 by each play) is passed as the 5th argument: alternates two sound-effect
  voices so consecutive effects do not cut each other off (to confirm).
- Speech phrases: id 1 -> sequence row 0, id 14 -> row 2, id 15 -> row 3 (`F_211e`). Rows at $3b364, 3 words each,
  played last-to-first, the next part when the previous voice ends (polled in `$2060`): row 0 = 1,1,1;
  row 1 = 0,4,3 (unused); row 2 = 14,13,12 -> plays 12, 13, 14; row 3 = 15,13,12 -> plays 12, 13, 15.

| Id | Note | Prog | Rate (Hz, PAL) | Length | Used by (what is known) |
|---|---|---|---|---|---|
| 1 | 50 | 16 | 6520 | 598 | action Attack acknowledgement (action info +$a); played 3 times |
| 2 | 53 | 17 | 7248 | 3034 | |
| 3 | 51 | 17 | 6457 | 3034 | $1dd3a |
| 4 | 44 | 17 | 4310 | 3034 | |
| 5 | 59 | 2 | 4010 | 3888 | $1dbf6 |
| 6 | 60 | 7 | 7906 | 4572 | UNIT.EMC VoicePlay(6) (5 places) |
| 7 | 60 | 3 | 7906 | 15500 | $1f7f0 (structure code) |
| 8 | 60 | 1 | 3953 | 2996 | |
| 9 | 60 | 4 | 7906 | 3240 | |
| 10 | 60 | 5 | 7906 | 7264 | |
| 11 | 60 | 11 (speech) | 10860 | 15026 | feedback 0 ($4666) when sound is on; text otherwise (PC feedback 0 is "Construction complete") |
| 12 | 60 | 12 (speech) | 10860 | 4456 | phrase part |
| 13 | 60 | 13 (speech) | 10860 | 4450 | phrase part |
| 14 | 60 | 14 (speech) | 10860 | 7036 | phrase 12-13-14, from Unit_Create ($268b2) |
| 15 | 60 | 15 (speech) | 10860 | 8766 | phrase 12-13-15, from $2dc7e |
| 16 | 60 | 6 | 4679 | 3882 | |
| 17 | 60 | 8 | 6584 | 7950 | |
| 18 | 60 | 9 (speech) | 11618 | 7986 | $2df40/$2df4e |
| 19 | 60 | 10 (speech) | 11618 | 9996 | every other action's acknowledgement (action info +$a = $13) |
| 20 | 60 | 0 | 10860 | 868 | |
| 21 | 60 | 20 | 6412 | 10844 | |

Other callers pass ids from data: explosions (`F_1d7e6`, $a of the record, $1db7e/$1db8c), Script_Unit_Fire
(the unit's bullet sound), `F_1d1ee`, `F_26e8a`. Which effect is which (explosion, gun, scream...) still needs
listening or those tables decoded.

The 21 tracks in DUNEGAME are mostly one-note sequences of the same effects (not used by `F_214e`). Track 19 is
the in-game "music": started at game start when music is on ($6e2e: select track $13, play) - two channels
playing program 19 (the only looped instrument: 5890 + 11564 bytes) with a loop marker, so an ambient loop
rather than a tune (to confirm by ear). PC-style in-game music does not exist in this version.

## Extraction plan

A Node tool, reusable for any Westwood Amiga MXTX file, in `local/amiga-tools/tools/westwood/mxtx.mjs` (Westwood
readers already live in `tools/westwood/`; Node per the kit's direction), with a thin Dune II exporter in
`local/duneii/tools/` (or a step in `export.py`'s Node successor):

1. `MxtxFile` (class): parse the header, tracks (events) and instruments as above. Prototype tested: exact
   file-end match on 4 files.
2. `WavWriter` (class): 8-bit (or 16-bit) mono PCM WAV. Write each instrument's chunk 0 at its note-60 rate
   (`clock / period(60, tune)`), with `smpl` loop points when loopLength > 0. Output
   `remake/data/sound/<file>/prog<NN>.wav`.
3. Dune II side: read the table at $3b200 and the phrase rows at $3b364 from `hunks.bin` and write
   `remake/data/sound/effects.json`: per id {program, note, playbackRate = 2^((note-60)/12), duration, phrase}.
   The client plays the WAV with Web Audio `playbackRate` (all effects are note 60 except ids 1-5).
4. Music (intro, finale, in-game track 19): either a small JS MX sequencer in the client (notes ->
   playbackRate, controller 7 volume, pitch bend, loop markers, 4 voices) or an offline Node renderer that mixes
   the tracks to WAV/OGG. The renderer is the simpler first step; tempo/tick rate still to be pinned down
   (VBlank driven: 256000 / VBlankFrequency at $529c, tempo word from the header).
5. Verification: the kit's a500 emulator has no Paula audio yet (custom.c handles no AUDx registers); adding
   AUDxLC/LEN/PER/VOL/DAT logging to native/a500 custom.c gives a capture for comparing periods and volumes.

## Open questions

- The two 4-byte tables per instrument (envelopes?), the $8000 word, the duration unit (~9870 per second of
  sample; the tick conversion not traced).
- Exact voice allocation for effects (`F_47f0`) and what the 0/1 toggle does.
- Names for the non-speech effects and the meaning of each speech part: listen to the WAVs.
