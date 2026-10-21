#!/bin/sh
# Prints the a500 commands that take the original from boot to its first game screen (the asteroid view with the
# discovery of the first asteroid shown): the disk changer told every volume, the PDX cracktro clicked away, the
# Gremlin intro let play, disk 2 put in DF0 when asked (the game asks for it there, not by volume name), English,
# END on the setup screen (Presenting Tetracorp), the last-minute intelligence clicked away. The pointer then is at
# (275, 187). Used by original-play.sh and the checks.
#
#   sh tools/checks/original-commands.sh | ../../tools/amiga/native/a500/a500 ~/Amiga/Kickstart\ 1.3.rom build/a500/k240-1.adf build/a500/k240-2.adf
#
# The pointer moves a pixel a count, in steps of four counts a frame; the timings were found by shooting. The disks
# are linked under plain names in build/a500 (the emulator's commands split on spaces): original-play.sh links them.

HERE=$(cd "$(dirname "$0")/../.." && pwd)
A=$HERE/build/a500

steps () { i=0; while [ $i -lt "$1" ]; do printf 'mouse %s %s\nrun 1\n' "$2" "$3"; i=$((i + 1)); done; }

for n in 1 2 3; do printf 'volume k240_%d %s/k240-%d.adf\n' $n "$A" $n; done
# The cracktro (a click), the intro, then disk 2 in DF0 and the click its prompt asks for
printf 'run 700\nclick\nrun 5600\ninsert 0 %s/k240-2.adf\nrun 3900\nclick\nrun 2700\n' "$A"
# English (the flag at 100, 44)
steps 11 4 4; steps 14 4 0
printf 'run 5\nclick 5\nrun 2700\n'
# END on the setup screen (275, 187)
steps 35 5 4; steps 1 0 3
printf 'run 5\nclick 5\nrun 1800\n'
# The last-minute intelligence
printf 'click 5\nrun 2700\n'
