#!/bin/sh
# Every check, run side by side, one line each: the specs, the type check, every play against the original (plays.mjs, through the
# emulator), and every play against the scripts build (versus: what the player could see and the random draws; looks:
# the screens; sounds: the sound), each to the play's last checkpoint. Exit 0 when all pass. Logs in build/gates/.
#
#   tools/checks/gates.sh
cd "$(dirname "$0")/../.." || exit 1
out=build/gates
mkdir -p "$out"
rm -f "$out"/*.txt
run () {
  log=$1; shift
  ( env "$@" > "$out/$log.txt" 2>&1; echo "exit $?" >> "$out/$log.txt" ) &
}
run specs ../../node_modules/.bin/vitest run
run types ../../node_modules/.bin/tsc -p .
run plays ../../node_modules/.bin/tsx tools/checks/plays.ts
for play in tools/checks/plays/*.json; do
  p=$(basename "$play" .json)
  case "$p" in crew-*) continue ;; esac
  run "versus-$p" ../../node_modules/.bin/tsx tools/checks/versus.ts "$p"
  run "looks-$p" ../../node_modules/.bin/tsx tools/checks/looks.ts "$p" 0
  run "sounds-$p" ../../node_modules/.bin/tsx tools/checks/sounds.ts "$p"
done
run crew ../../node_modules/.bin/tsx tools/checks/crew.ts crew-two
wait
fail=0
for f in "$out"/*.txt; do
  last=$(tail -n 1 "$f")
  line=$(grep -E 'same|differ|never|Error|Tests |error TS|checkpoints|no match' "$f" | tail -n 1)
  echo "$(basename "$f" .txt): $line ($last)"
  [ "$last" = "exit 0" ] || fail=1
done
exit $fail
