#!/bin/sh
# The original's play screen from the kit's A500 emulator (tools/amiga/native/a500, built), with DF0/DF1 only
# and the disk changer handing it each disk it asks for: boots to Atreides mission 1 (original-commands.sh) and
# saves the play screen as a PNG and its per-line palettes as JSON, a few seconds into the battle.
#
#   sh examples/duneii/tools/checks/original-play.sh <out-dir> [extra-frames]
#   MORE=commands.txt sh examples/duneii/tools/checks/original-play.sh <out-dir>    (a500 commands played before the
#                                                                                 last shot: clicks, more shots)
#
# Writes <out-dir>/play.png (320 x 256) and <out-dir>/play.json. About two minutes. Needs ~/Amiga/Kickstart 1.3.rom
# and original/DUNE2-1..5.ADF; makes build/a500/DuneII_Save.adf.

set -e
OUT=${1:?usage: original-play.sh <out-dir> [extra-frames]}
EXTRA=${2:-3000}
HERE=$(cd "$(dirname "$0")/../.." && pwd)
KIT=$HERE/../../tools/amiga/native/a500
ROM="$HOME/Amiga/Kickstart 1.3.rom"
O=$HERE/original
SAVE=$HERE/build/a500/DuneII_Save.adf
mkdir -p "$OUT" "$HERE/build/a500"

# The save disk the game asks for: a formatted DuneII_Save volume with one file
if [ ! -f "$SAVE" ]; then
  printf 'format 1 DuneII_Save\naddfile 1 DUMMY DUMMY\nsaveadf 1 %s\nquit\n' "$SAVE" | "$KIT/a500" "$ROM" "$O/DUNE2-1.ADF" - >/dev/null
fi

{
  sh "$HERE/tools/checks/original-commands.sh"
  printf 'run %s\n' "$EXTRA"
  # More commands from a file, if given (the pointer is at 182, 179 here)
  if [ -n "$MORE" ]; then cat "$MORE"; fi
  printf 'shot %s/play.png\npalettes %s/play.json\nquit\n' "$OUT" "$OUT"
} | "$KIT/a500" "$ROM" "$O/DUNE2-1.ADF" "$O/DUNE2-2.ADF" >/dev/null
echo "saved $OUT/play.png and $OUT/play.json"
