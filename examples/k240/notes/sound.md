# Sound

The game drives Paula itself for its effects and speech (audio.device is only opened, to own the channels).

## The driver

- F_c22eb6(d0 = sound number from 1): plays a sound on the first free channel (the channel records at $C39F82,
  8a, 92, 9a: a count of plays left, a first-interrupt flag, the period, the volume; the sound playing on each at
  $C39F88, 90, 98, A0). Effects play only while the effects are on ($C36E04); sound 24, the speech, always.
- F_c230fa starts a channel: the location and length from the sound's entry, the period 8 and volume 0 for the first
  buffer, the channel's interrupt on. The audio interrupt (the code at $C22F3C, four copies) sets the entry's period
  and volume at the first interrupt, then counts the plays down at each later one and stops the channel at 0.
- F_c22d62(d0): stops the channel playing sound d0 (negative: all four).
- F_c22ea2: one of the sounds 8-11 at random (an explosion?).
- F_c22c84(d0 = speech line from 0): when the speech is on ($C36E05), the line's file (the table at $C3A126 points
  into the speech file table at $C3A17E) loaded into the speech buffer ($C08F1E) and played as sound 24.
  F_c22c76: the speech line when the speech is on, else the effect d1.

## The table ($C39FA6, 16 bytes a sound, numbered from 1)

A long address of the samples (in the chip data), a word length in words, a word period, a word volume, a byte, a
byte count (the plays are the count less one). 23 effects (1-23), the speech's entry (24: period 269, 13185 Hz).
The alert (speech line 1) asks for one play more: it is heard twice.

`tools/export/sounds.py` writes them: remake/data/sounds/effect-<n>.flac and <speech>.flac, and sounds.json.

## Speech lines (by number)

0 attentio, 1 alert, 2 freport, 3 screport, 4 creport, 5 greport, 6 collisio, 7 inbound, 8 hosflt, 9 astdesc,
10 resource, 11 magstorm, 12 radwarn, 13 and 14 equipmal, 15 secrep, 16 meteor, 17 farrive, 18 welcome,
19 mlaunch, 20 fdeploy. (enemyves.mgl is on the disk but not in the table.)

## Unknown

- What each effect is (named as the callers are read).
- Music during play: none found yet (the intro's music is the intro program's).
