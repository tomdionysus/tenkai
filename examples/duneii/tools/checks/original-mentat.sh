#!/bin/sh
# The original's screens from the house choice to the battle in the kit's A500 emulator (as original-commands.sh
# plays them), shot every few frames: the house choice (choice-*.png), the chosen house's introduction by its Mentat
# (intro-*.png) and the mission's briefing (brief-*.png), with each shot's per-line palettes (*.json).
#
#   sh examples/duneii/tools/checks/original-mentat.sh <out-dir> [every]    (default a shot every 25 frames)
#
# About three minutes. Needs ~/Amiga/Kickstart 1.3.rom and original/DUNE2-1..5.ADF, and build/a500/DuneII_Save.adf
# (original-play.sh makes it).

set -e
OUT=${1:?usage: original-mentat.sh <out-dir> [every]}
EVERY=${2:-25}
HERE=$(cd "$(dirname "$0")/../.." && pwd)
KIT=$HERE/../../tools/amiga/native/a500
ROM="$HOME/Amiga/Kickstart 1.3.rom"
O=$HERE/original
mkdir -p "$OUT"

steps () { i=0; while [ $i -lt "$1" ]; do printf 'mouse %s %s\nrun 1\n' "$2" "$3"; i=$((i + 1)); done; }
# Shots named <name>-NNNN.png every $EVERY frames for $2 frames
shots () { f=0; while [ $f -lt "$2" ]; do printf 'run %s\nshot %s/%s-%04d.png\npalettes %s/%s-%04d.json\n' "$EVERY" "$OUT" "$1" $f "$OUT" "$1" $f; f=$((f + EVERY)); done; }

{
  for n in 1 2 3 4 5; do printf 'volume DuneII_%d %s/DUNE2-%d.ADF\n' $n "$O" $n; done
  printf 'volume DuneII_Save %s\n' "$HERE/build/a500/DuneII_Save.adf"
  printf 'run 600\nclick\nrun 150\ntype 2\\n\nrun 250\ntype 1\\n\nrun 12000\n'
  steps 35 4 4; steps 53 8 8; steps 4 0 8
  printf 'run 10\nclick 5\n'
  shots choice 400
  steps 35 -8 -8; steps 5 -8 0
  printf 'run 5\nclick 5\n'
  shots intro 3800
  steps 47 8 8; steps 14 8 0
  printf 'run 5\nclick 5\n'
  shots brief 3300
  printf 'quit\n'
} | "$KIT/a500" "$ROM" "$O/DUNE2-1.ADF" "$O/DUNE2-2.ADF" >/dev/null
echo "saved to $OUT"
