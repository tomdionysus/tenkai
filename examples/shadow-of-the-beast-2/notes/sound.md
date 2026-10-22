# Sound

The music and the effects, how the original plays them and when. Everything in `data/sound/` is rendered by
`tools/sound.py` from the game's own players and samples run in the kit's emulator (the kit's `paula.Capture` and
`paula.mix`: 44,100 Hz, 16 bits, Paula's channels 0 and 3 on the left, 1 and 2 on the right). Addresses are those
the game runs the code at; file numbers are the game's file table's (`notes/disk.md`).

## What there is

| Sound | Player | Data | Where it is in memory |
|---|---|---|---|
| In-game music, four tunes, and the effects (disk 2 places) | file 13 at $EB7E | module file 14 at $F920 ("in gmae two bkp"); effect samples files 15 ($26488), 16 ($27BC2), 17 ($28AB2) | loaded by $1CE0 (title, first place, the return from disk 1) |
| The place on disk 1: its music, four tunes, and the effects | file 6 at $F38A, the same player built for there | module file 7 at $1013A ("ingame"); effect samples files 8 ($2AF4A), 9 ($2C7B6, = file 16), 10 ($2D6A6, = file 17) | loaded by $71FE (the move to that place, transition 2) |
| The game over tune | file 48 at $F0C6 | module file 49 at $F57C ("gameover"), samples file 50 at $70400 (both unpack themselves when run, `tools/runonce.py`) | loaded by $4F0A after the hero has died |
| The intro's sounds | the first stage's sample player ($1D60-$1DE6, $1340, $1596) | samples in the first stage ($9C06, $B376, $CAE6) and in the intro's second part (loaded to $16C04 at frame 885: $50A16, $58F6A, $5CA02) | the intro's script ($AF4) |

The music is switched off altogether by the title's music option ($BE0, toggled at $2272): with it off no player
or module is loaded and no tune starts; the effects need the player, so with the music off there are no effects
either ($1CE0 loads files 13 to 17 only when $BE0 is set).

## The module player (files 13 and 6)

A cut-down Soundtracker player. The module is the 15-instrument Soundtracker format (no "M.K."): a 20-byte name,
15 instruments of 30 bytes (22-byte name, length in words, volume, repeat start in bytes, repeat length in
words), the song length ($1D6), the order of 128 pattern numbers ($1D8), then patterns of 64 rows x 4 channels x
4 bytes from $258, then the samples in order. A note is the period (12 bits), the instrument (high and low
nibbles), the command and its parameter. Only four commands are played: 1 (slide the period down by the
parameter each tick, not below 113), 2 (up, not past 856), C (volume) and F (speed, the low nibble; 0 ignored).
No arpeggio, no position jump or pattern break.

Entry points (file 13; file 6's are the same code $80C on):

| Address | What |
|---|---|
| $EB7E | init: stop ($F3C2 = 1), volume 40 ($F3C0), fade off ($F3BE), sample pointers from the module ($F37C), the first long of each sample cleared, the four volumes 0 |
| $ED04 | play, from the vertical blank ($9894 calls the routine whose address is in $BC2 while $BBE is set): effects first ($F3C8), then the music |
| $F3C6 | the tune asked for (1 to 4): taken at the next play, which stops the channels and starts it |
| $F3BE | fade: set, the music volume goes down 1 every 5 frames from 40; at 0 the music stops ($F3C2 = 1) |
| $F3C2 | stopped |
| $F3C3 | NTSC ($BBF): speeds made one longer (10 two longer) and slides skip a tick; 0 on a PAL machine |
| $F66E, $F67C, $F68A, $F698 | the effect requests for channels 0 to 3 (below) |

The game keeps the addresses in a table at $BC2 (play, the four request bytes, fade, stopped), written at each
start of the music ($1F02, $2658, $7CE8 for file 13; $735A for file 6) and used by the code that is not tied to
one build: the vertical blank, the effects ($BC6 to $BD2), the death ($BD6, $BDA).

Each tune is a stretch of the one song: the position it starts at, the position that ends it, and the one it goes
back to (set at $ED6E, $ED9E, $EDD4, $EE0A; file 6's at $F57C on). The volume of each channel is the note's but
never more than the music's (40), so the music is quieter than the effects (up to 64).

| Module | Tune | Name | Positions | Back to | Speed | Length | Loop |
|---|---|---|---|---|---|---|---|
| 14 | 1 | title | 0-3 | 1 | 10, then 5 (F commands) | 38.06 s | 12.82 s to the end |
| 14 | 2 | tune2 | 4-14 | 5 | 5 | 70.51 s | 6.41 s to the end |
| 14 | 3 | tune3 | 15-25 | 17 | none set: the speed it starts with (5 whenever another tune has been playing in play; rendered at 5) | 70.51 s | 12.82 s to the end |
| 14 | 4 | karamoon | 26-40 | 28 | 5 | 102.46 s | 19.13 s to the end |
| 7 | 1 | disk1-tune1 | 0-2 | 0 | 5, 10 | 38.16 s | all of it |
| 7 | 2 | disk1-tune2 | 4-11 | 4 | 5 | 51.28 s | all of it |
| 7 | 3 | disk1-tune3 | 13-18 | 13 | 10, 5 | 57.69 s | all of it |
| 7 | 4 | disk1-tune4 | 20-31 | 20 | 10, 5 | 89.74 s | all of it |

The exact loop points, in sample frames, are in `sounds.json`. Positions 3, 12 and 19 of module 7 belong to no
tune.

Module 14's instruments: string1, bass, prac1 to prac5, bell, flute (9 of 15). Module 7's: g1 perc3, g1 perc4, g1
drop, g1 lore, g1 dudera, g1 wooah, g1 lead2, g1 midi.

## The game over player (file 48)

The same player cut further: one song played once from position 0 to the song's length, speed 6 (an F command
changes it by writing into the compare at $F17D), then it clears $F57A and plays nothing more (the samples it left
going go on sounding until the title's init). Instruments 1, 3 and 4 are not the module's but three samples of
file 50 at $70400 (lengths $44EC, $33BA and $7ED2 words, at $70400, $748EC, $77CA6), set at $F388-$F3B6.

The game over ($4E64, when the hero's dying frames have run, $4D5C): the music is faded ($BD6), and when the
title's other option ($BDF, toggled at $2258) is on, with the music on, the game waits for the fade to end, loads
files 48 and 49, then files 50 and 51 (51 the picture), plays the tune ($F0C6 with $BC2 = $F16A), waits until it
has ended ($F57A) and goes back to the title ($1E86). With $BDF off it goes back to the title when the fade ends.

## The effects

Fifteen effects, the same in both builds of the player but for number 14's sample. Each is a record of 32 bytes
(file 13: $F6D0 + 32 n; file 6: $FEEA + 32 n):

| Offset | What |
|---|---|
| 0 | the sample's length (words) |
| 2 | the sample's address (some are 20-byte waves in the player: $F8D0 a falling saw, $F8F8 and $F90C squares) |
| 6 | the period it starts at |
| 8, $A | the two periods it swings between (up by +$C to +8, then down by +$C to +$A, and again) |
| $C | the period's step |
| $E | frames between steps (+1) |
| $10 | the volume it starts at |
| $12 | the volume it rises to |
| $14 | the volume it ends at |
| $16, $17 | frames between the rise's steps, between the fall's steps |
| $18, $1A | the rise's step, the fall's step |
| $1C | frames held at the top |
| $1E | when set, the fall never comes: the effect sounds until something clears it |

A request is $80 + the effect's number written into a channel's request byte. The play routine ($F3C8, then $F438
per channel) takes it at the next frame: DMA off for the channel, the record's sample, period and volume set and
the channel started ($F546, $F58A); then each frame the volume rises, holds, falls ($F564) and the period swings
($F4C8, $F4E8). When the volume reaches its end the channel is given the music's loop for its instrument and a
length of one word ($F638): if the instrument does not loop, the channel's DMA goes off; else the player starts
that channel's last note again at its next row ($F3C5, $F13C).

Effect 9's record has its flag set, and a request for 9 sets it again ($F46E): effect 9 is a hum that sounds until
the place's code clears the flag ($F80E: $B270 in file 27, $805C in the first stage when leaving that place; file
6's $10028: $E314 in file 0).

### Music and effects sharing the channels

While an effect sounds on a channel (the byte two on from the request, $F670, $F67E, $F68C, $F69A, is set), the
music writes nothing to that channel: its rows go on being read, unheard ($F13C with d6 set; the volumes at
$ECBA are not written either). When the effect ends the channel is the music's again from its next note. A new
request on a channel cuts what is playing there. The game asks for effects on channel 1 (right) almost always:
effect 14 from the code is on channel 2 (right), and one script in the place on disk 1 plays 13 on channel 0
(left). So in play the music's channel 1 is the one cut by the effects.

### What asks for each effect

The code that asks for one writes the request through the table at $BC6 (channel 0) to $BD2 (channel 3). The
creatures and people are run by scripts (word commands, offsets from $5E82; a second interpreter for the place
on disk 1 from $6B42): command $036E (the first) or $0144 (the second), then a byte of channel and a byte of
request, asks for an effect ($61F0, $6C86).

| Effect | Name | Asked for by |
|---|---|---|
| 1 | effect-01 | nothing found |
| 2 | pickup | $964E: the hero picks up one of the things lying about (the six records at $A1E) |
| 3 | item | $6DD8: an item goes into a slot of the panel |
| 4 | effect-04 | $43BE2 (file 62): the hero given 40 energy ($6E56 with d0 -40) with a knock back; heard only when his energy is already at 80 or more, since otherwise $6E56's effect 8 replaces the request in the same frame. Scripts in file 0's place ($D2D4, $D2E0, $D2EC, $D2F8, $D304) |
| 5 | throw-heavy | $43916 (file 62): the hero throws his heavier weapon (sprite $42C38) |
| 6 | throw | $437DE and $43A3A (file 62): the hero throws his weapon (sprite $420C8 on); scripts: file 21 ($C2EC, $C312, $C460, $C474, $D51C, $D57E, $D884, $D9A0, $E234, $E2E4), file 0 ($BDF0, $C162, $C234, $C7B6, $C962, $D764, $D7BA, $D8D6), file 30 ($B516), file 45 ($C278) |
| 7 | effect-07 | script in file 0 ($C2D6) |
| 8 | hurt | $6E9C: the hero's energy changes ($6E56: a hit, or energy given) |
| 9 | hum | scripts in file 27 ($B23A) and file 0 (second interpreter, $E2C0); sounds until cleared (above) |
| 10 | effect-10 | scripts in file 0 ($C2A8, $C35E, $C398) |
| 11 | hit | $43E08 and $43F6C (file 62): the hero's weapon hits a creature that is not killed by it ($43DE0: its strength $A down by 1, by 3 for the heavier weapon) |
| 12 | effect-12 | $9CA8: six things scattered on the ground at once (from the table at $965E); scripts: file 21 ($BCD0, $BD2E, $BD6E, $D55C, $D5B2, $D5D8, $D5FC, $D60E, $D69C, $D6DE, $D720, $D738, $D77A), file 27 ($BD66, $BDA0, $BDE0), file 30 ($B698, $CD96), file 45 ($B764, $C43E) |
| 13 | effect-13 | script in file 0 (second interpreter, $E256, channel 0) |
| 14 | effect-14 | $44178 (file 62) on channel 2: in places of type 2 ($2C9), the hero's feet at lines 2 to 13 of their tile, once until he leaves them ($41B), with an energy change after ($44188); scripts in file 30 ($CD12, $CD52, $CD8A, $D596, $D5A4) |
| 15 | effect-15 | scripts: file 21 ($DDF2, $E388), file 0 ($BE66, $D1D4), file 27 ($B7AA, $CE20), file 45 ($C302, $C678) |

(The scripts' addresses are where the request's command is in memory: files 21 and 45 at $AC00, 27 at $AA00, 30
at $A300, 0 at $A800. Which creature each script belongs to is for the notes on the creatures.)

Effect 14's sample is file 15 (2,973 words at period 678) with file 13, file 8 (3,126 words at period 565) with
file 6: `effect-14` and `effect-14-disk1`.

## When each tune plays

The game keeps the tune it last asked for in $BC0 and asks only for a different one.

| Tune | Asked for at | When |
|---|---|---|
| title (14/1) | $1F36 | the title screen (after files 11 and 12, the picture) |
| title (14/1) | $84BE | after a fade ($84A4), as the place of file 54 (a full-screen picture) is set up |
| karamoon (14/4) | $268C | the start of play: the land of Karamoon (the first place) |
| karamoon | $7594, $7D1C, $89C8 | the moves back into the first place's ground (transitions 6 and 3, and the return from disk 1, $7B30) |
| karamoon | $7EAE | in the first place with tune 3 playing, the camera at x $4B6A or $4D52 |
| karamoon | $7F98, $8342 | the camera at x $3670; at x $34E2 with y up to $40E0 |
| karamoon | $D618 (file 21) | a script in the first place, after tune 3 |
| tune2 (14/2) | $73C8 | transition 7 (files 40 to 43) |
| tune2 | $87F4 | transition 10 (files 36 to 39) |
| tune2 | $836A, $847C | the camera at x $32BA, y $3FA0 to $4050; the move at $8380 (files 25 and 22) |
| tune2 | $B686 (file 30) | a script in file 30's place |
| tune3 (14/3) | $D498 (file 21), $B594 (file 27), $B312, $BBFE (file 30) | creatures' scripts (code run from the scripts): the music of an encounter, each time unless it is already playing |
| disk1-tune1 (7/1) | $738E | the place on disk 1, from its start (transition 2) |
| disk1-tune1 | $7EE6 | that place, the camera at x $454A with y up to $4150 |
| disk1-tune2 | $BC64, $C546, $D44A (file 0) | that place's code: at x $4518 or on keys $BF / $CF; y beyond $41C1; x below $3DBC with y up to $40E8 |
| disk1-tune3 | $CC24 (file 0) | that place's code: x $3FDC to $3FFE with $B1C at $422A |
| disk1-tune4 | $D820, $E17C, $E7BC (file 0) | that place's code and scripts |
| (none) | $7F10, $7F56 | meant for the disk 1 place's tunes 4 and 2, but written to $FBDE, a byte of an address in the player's code, where the 68000 ignores it (the top byte of an address): no effect |
| gameover | $4FEA | the game over, above |
| intro | | the intro (below) |

Place numbers here are the transitions' (d0 given to $7D58); notes/places.md names the places.

## The intro

The intro's sounds are samples played by its script: command $AF4 (a sample's descriptor, offset from $16C04:
address, period, length; the channel; repeats; the volume x 4), command $B6E (a volume slide for a channel, added
each frame by $1596, 0 to 256, the volume a quarter of it). The audio interrupt ($1340) counts the repeats down
and stops the channel at 0. A wind (the intro's $50A16, 34,132 bytes at period 428) sounds on channel 3 from frame
946 and is faded out by 1,987; the first stage's three samples ($9C06, $B376, $CAE6) and the intro's $58F6A and
$5CA02 come and go on channels 1 and 2 over the scenes. `intro.flac` is the game's own sound from the frame its
second part has loaded (frame 886 after the boot) to the next load (2,518), where the intro ends: 32.85 s.

## The files

`data/sound/sounds.json` gives each tune's length and loop (in sample frames: play to the end, then from the loop's
start again; the loop is from the first time the song reaches its back-to position to the second), and each
effect's number, channels and what asks for it. The tunes start at their first row. Effect 9 loops (a stretch
chosen where its sound is most alike at both ends, over whole cycles of its pitch); the others play once.

## The check

`tools/sound.py --check` runs the game in play in the first place (`go600`, tune 4 playing), captures Paula for
1,500 frames and the rows the player starts, and compares them with tune 4 rendered alone, row by row:

- the game's register writes (the audio registers and DMACON's audio bits) in each frame that starts a row and the
  four after it are the same as the rendering's in all 1,500 frames compared (300 rows, from position 29 row 27);
- mixed, from the moment the game has started all four channels again (3.73 s in: a note sounding when the capture
  began is unknown to its mix), 8 of 2,312,758 sample values differ, over 26.2 s.

The FLAC files are made with `flac --best` from the rendered PCM (it packs these a little better than ffmpeg's
level 12); the tool decodes each again and checks it is that PCM bit for bit, `flac -t` passes on all of them, and
each decodes in Chromium (`decodeAudioData`) to the same sound as the WAV written with `--wav`. A tune that loops
ends at its loop's end. The music is 42.6 MB, the effects 0.4 MB: Paula's sound mixed at 44,100 Hz keeps the steps
of its sample rates, which FLAC packs poorly.
