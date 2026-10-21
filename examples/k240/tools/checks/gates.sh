#!/bin/sh
# Every check, one line each: the specs, the lint, the address lint (no original addresses in remake/), the exporters
# rerun reproducing remake/data exactly (from the disks alone, after tools/mgl.py and tools/image.py), the page's
# bundle built, the headless monte carlo of every race (one seat, and three corporations in one belt), the page played
# in Node (client-smoke.mjs), two pages sharing one belt on one server (client-several.mjs), and the server's soak
# check (three clients in one belt for 200 days, one leaving and coming back). Exit 0 when all pass.
# Logs in build/gates/.
#
#   sh tools/checks/gates.sh
cd "$(dirname "$0")/../.." || exit 1
out=build/gates
mkdir -p "$out"
rm -f "$out"/*.txt
PY="../amiga-tools/.venv/bin/python -I"
fail=0
check () {
  name=$1; shift
  if "$@" > "$out/$name.txt" 2>&1; then echo "$name: pass"; else echo "$name: FAIL (see $out/$name.txt)"; fail=1; fi
}
check specs npx jasmine --config=spec/support/jasmine.json
check lint npx standard remake/game/ remake/src/ remake/server/ remake/client/ tools/checks/
check lint-specs npx standard --env jasmine spec/
for folder in remake/game remake/game/races remake/src remake/server remake/client remake/client/windows remake/client/screens; do
  check "addresses-$(echo $folder | tr / -)" node ../amiga-tools/js/AddressLint.mjs "$folder"
done
check exporters sh -c "$PY tools/mgl.py && $PY tools/image.py && $PY tools/export/pictures.py && $PY tools/export/sounds.py && $PY tools/export/graphics.py && $PY tools/export/rules.py && $PY tools/export/belt.py && $PY tools/export/military.py && $PY tools/export/screens.py && $PY tools/export/rotations.py && git diff --exit-code --stat remake/data"
check bundle npx esbuild remake/client/main.js --bundle --format=esm --outfile=build/gates/main.js
check monte-carlo node tools/checks/run-game.mjs 12 400
check monte-carlo-seats env SEATS=3 node tools/checks/run-game.mjs 12 400
check client-smoke node tools/checks/client-smoke.mjs 1234 1 30
check client-several node tools/checks/client-several.mjs 1234 1 20
check soak node --expose-gc tools/checks/soak.mjs 200
exit $fail
