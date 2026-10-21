#!/bin/sh
# The original's first deck from the kit's A500 emulator (local/amiga-tools/native/a500, built): boots with
# original-commands.sh, plays MORE (a file of a500 commands) if given, then saves a shot, the per-line palettes and
# chip and slow memory.
#
#   sh tools/original-play.sh <out-dir> [extra-frames]
#   MORE=commands.txt sh tools/original-play.sh <out-dir>
#
# Writes <out-dir>/play.png (320 x 256), play.json, chip.bin ($0-$7FFFF), slow.bin ($C00000-$C7FFFF). Needs
# ~/Amiga/Kickstart 1.3.rom.
set -e
OUT=${1:?usage: original-play.sh <out-dir> [extra-frames]}
EXTRA=${2:-0}
HERE=$(cd "$(dirname "$0")/.." && pwd)
A500=$HERE/../amiga-tools/native/a500/a500
ROM="$HOME/Amiga/Kickstart 1.3.rom"
ADF="$HERE/original/Paradroid 90 (1990)(Hewson)[cr Angels].adf"
mkdir -p "$OUT"
{
  sh "$HERE/tools/original-commands.sh"
  printf 'run %s\n' "$EXTRA"
  if [ -n "$MORE" ]; then cat "$MORE"; fi
  printf 'shot %s/play.png\npalettes %s/play.json\n' "$OUT" "$OUT"
  printf 'dump 0 80000 %s/chip.bin\ndump c00000 80000 %s/slow.bin\nquit\n' "$OUT" "$OUT"
} | "$A500" "$ROM" "$ADF" >/dev/null
echo "saved $OUT/play.png, play.json, chip.bin, slow.bin"
