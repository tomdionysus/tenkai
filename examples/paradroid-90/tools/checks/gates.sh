#!/bin/sh
# Every check, run side by side, one line each: the specs, every play against the original (plays.mjs, through the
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
run specs npx jasmine --config=spec/support/jasmine.json
run plays node tools/checks/plays.mjs
for play in tools/checks/plays/*.json; do
  p=$(basename "$play" .json)
  case "$p" in crew-*) continue ;; esac
  run "versus-$p" node tools/checks/versus.mjs "$p"
  run "looks-$p" node tools/checks/looks.mjs "$p" 0
  run "sounds-$p" node tools/checks/sounds.mjs "$p"
done
run crew node tools/checks/crew.mjs crew-two
wait
fail=0
for f in "$out"/*.txt; do
  last=$(tail -n 1 "$f")
  line=$(grep -E 'same|differ|never|Error|specs, |checkpoints|no match' "$f" | tail -n 1)
  echo "$(basename "$f" .txt): $line ($last)"
  [ "$last" = "exit 0" ] || fail=1
done
exit $fail
