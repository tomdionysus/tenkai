#!/bin/sh
# Prints the a500 commands that take the original from boot to the play screen of Atreides mission 1 (the disk
# changer told every volume, the cracker menu answered, the intro let play, Play a Game, Atreides, Yes, Proceed),
# ending with the battle just begun and the pointer at (182, 179). Used by original-play.sh and original-trace.mjs.
#
#   sh local/duneii/tools/checks/original-commands.sh | local/amiga-tools/native/a500/a500 <rom> DUNE2-1.ADF DUNE2-2.ADF
#
# The pointer moves in small steps (the game reads the mouse counters each frame, a pixel per 4 counts); the timings
# were found by shooting. Needs build/a500/DuneII_Save.adf (original-play.sh makes it).

HERE=$(cd "$(dirname "$0")/../.." && pwd)
O=$HERE/original
SAVE=$HERE/build/a500/DuneII_Save.adf

steps () { i=0; while [ $i -lt "$1" ]; do printf 'mouse %s %s\nrun 1\n' "$2" "$3"; i=$((i + 1)); done; }

for n in 1 2 3 4 5; do printf 'volume DuneII_%d %s/DUNE2-%d.ADF\n' $n "$O" $n; done
printf 'volume DuneII_Save %s\n' "$SAVE"
# The cracker intro (a click), its two questions, then the Westwood intro to the menu
printf 'run 600\nclick\nrun 150\ntype 2\\n\nrun 250\ntype 1\\n\nrun 12000\n'
# The pointer from (0, 0) to Play a Game (140, 155)
steps 35 4 4; steps 53 8 8; steps 4 0 8
printf 'run 10\nclick 5\nrun 400\n'
# Atreides's crest (60, 85), the house's introduction, Yes (182, 179)
steps 35 -8 -8; steps 5 -8 0
printf 'run 5\nclick 5\nrun 3800\n'
steps 47 8 8; steps 14 8 0
printf 'run 5\nclick 5\n'
# The mentat's briefing; Proceed is under the pointer
printf 'run 3300\nclick 5\n'
