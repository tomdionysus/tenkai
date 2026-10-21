#!/bin/sh
# The original's first game screen from the kit's A500 emulator (../../tools/amiga/native/a500, built), with DF0 and
# DF1 fitted and the disk changer told every disk: boots through original-commands.sh and saves the screen as a PNG
# and its per-line palettes as JSON.
#
#   sh tools/checks/original-play.sh <out-dir> [extra-frames]
#   MORE=commands.txt sh tools/checks/original-play.sh <out-dir>    (a500 commands played before the shot)
#
# About a minute. Needs ~/Amiga/Kickstart 1.3.rom and the disks in original/.

set -e
OUT=${1:?usage: original-play.sh <out-dir> [extra-frames]}
EXTRA=${2:-0}
HERE=$(cd "$(dirname "$0")/../.." && pwd)
KIT=$HERE/../../tools/amiga/native/a500
ROM="$HOME/Amiga/Kickstart 1.3.rom"
A=$HERE/build/a500
mkdir -p "$OUT" "$A"
for n in 1 2 3; do ln -sf "$HERE/original/K240 (1994)(Gremlin)(M3)[cr PDX](Disk $n of 3).adf" "$A/k240-$n.adf"; done

{
  sh "$HERE/tools/checks/original-commands.sh"
  printf 'run %s\n' "$EXTRA"
  if [ -n "$MORE" ]; then cat "$MORE"; fi
  printf 'shot %s/play.png\npalettes %s/play.json\nquit\n' "$OUT" "$OUT"
} | "$KIT/a500" "$ROM" "$A/k240-1.adf" "$A/k240-2.adf" >/dev/null
echo "saved $OUT/play.png and $OUT/play.json"
