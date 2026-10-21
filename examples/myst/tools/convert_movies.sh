#!/bin/sh
# Convert Myst's QuickTime movies to H.264 MP4, which browsers can play. Odd sizes are padded by a pixel,
# as H.264 needs even dimensions.
#   tools/convert_movies.sh "<path to Myst Masterpiece Edition>" STACKDIR...
set -e
root="$1"; shift
here="$(cd "$(dirname "$0")/.." && pwd)"
for stack in "$@"; do
  out="$here/build/mov/$(echo "$stack" | tr 'A-Z' 'a-z')"
  mkdir -p "$out"
  for f in "$root/QTW/$stack"/*.MOV; do
    name=$(basename "$f" .MOV | tr 'A-Z' 'a-z')
    [ -s "$out/$name.mp4" ] && continue
    ffmpeg -loglevel error -y -i "$f" -vf "pad=ceil(iw/2)*2:ceil(ih/2)*2" -c:v libx264 -pix_fmt yuv420p -crf 18 -c:a aac -b:a 128k -movflags +faststart "$out/$name.mp4" || { echo "failed: $f"; rm -f "$out/$name.mp4"; }
  done
done
