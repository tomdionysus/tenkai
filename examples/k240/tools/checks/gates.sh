#!/bin/sh
# Every check, one line each: the specs, the type check, the address lint (no original addresses in ), the exporters
# rerun reproducing data exactly (from the disks alone, after tools/mgl.py and tools/image.py), the page's
# bundle built, the headless monte carlo of every race (one seat, and three corporations in one belt), the page played
# in Node (client-smoke.ts), two pages sharing one belt on one server (client-several.ts), and the server's soak
# check (three clients in one belt for 200 days, one leaving and coming back). Exit 0 when all pass.
# Logs in build/gates/.
#
#   sh tools/checks/gates.sh
cd "$(dirname "$0")/../.." || exit 1
out=build/gates
mkdir -p "$out"
rm -f "$out"/*.txt
PY="../../tools/amiga/.venv/bin/python -I"
fail=0
check () {
  name=$1; shift
  if "$@" > "$out/$name.txt" 2>&1; then echo "$name: pass"; else echo "$name: FAIL (see $out/$name.txt)"; fail=1; fi
}
BIN=../../node_modules/.bin
check specs $BIN/vitest run --maxWorkers=1
check typecheck $BIN/tsc -p .
for folder in server/game server/game/races common server src src/windows src/screens; do
  check "addresses-$(echo $folder | tr / -)" $BIN/tsx ../../tools/amiga/js/AddressLint.ts "$folder"
done
check exporters sh -c "$PY tools/mgl.py && $PY tools/image.py && $PY tools/export/pictures.py && $PY tools/export/sounds.py && $PY tools/export/graphics.py && $PY tools/export/rules.py && $PY tools/export/belt.py && $PY tools/export/military.py && $PY tools/export/screens.py && $PY tools/export/rotations.py && git diff --exit-code --stat data"
check bundle $BIN/esbuild src/main.ts --bundle --format=esm --outfile=build/gates/main.js
check monte-carlo $BIN/tsx tools/checks/run-game.ts 12 400
check monte-carlo-seats env SEATS=3 $BIN/tsx tools/checks/run-game.ts 12 400
check client-smoke $BIN/tsx tools/checks/client-smoke.ts 1234 1 30
check client-several $BIN/tsx tools/checks/client-several.ts 1234 1 20
check soak node --expose-gc --import tsx tools/checks/soak.ts 200
exit $fail
