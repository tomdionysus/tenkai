#!/bin/sh
# The original's screens and windows, each opened in turn from the first game screen and shot, so the remake's can be
# compared with them (notes/screens.md says what each is). Boots through original-commands.sh, then plays the menus
# with the mouse (steps of four counts a frame, as the game reads them) and the keyboard, and saves
# <out-dir>/ui-NN-<name>.png (and the palettes of a few as .json). About two minutes.
#
#   sh tools/checks/original-ui.sh [out-dir]          (default build/screens)
#   sh tools/checks/original-ui.sh --print            (only print the a500 commands after the boot, for a session:
#                                                     the pointer must be at (275, 187) on the first game screen)
#
# Only what the first game screen allows is opened: the windows that need buildings, ships or events (the
# satellites, the missile silo, the yard, the landing pad, the teleporter, the market, the information and security
# reports, the authorisation code) are not reached by this play; notes/screens.md has them from a longer session.

HERE=$(cd "$(dirname "$0")/../.." && pwd)
PRINT=
OUT=$HERE/build/screens
case "$1" in --print) PRINT=1 ;; "") ;; *) OUT=$1 ;; esac

X=275
Y=187

# The pointer to (x, y), four counts a frame on each axis
to () {
  while [ "$X" -ne "$1" ] || [ "$Y" -ne "$2" ]; do
    dx=$(($1 - X)); dy=$(($2 - Y))
    [ $dx -gt 4 ] && dx=4; [ $dx -lt -4 ] && dx=-4
    [ $dy -gt 4 ] && dy=4; [ $dy -lt -4 ] && dy=-4
    printf 'mouse %s %s\nrun 1\n' $dx $dy
    X=$((X + dx)); Y=$((Y + dy))
  done
}
# A left click at (x, y), then frames
click () { to "$1" "$2"; printf 'run 2\nclick 5\nrun %s\n' "${3:-20}"; }
# A right click (the pop-up menu) at (x, y): held long enough for the main loop to see it
menu () { to "$1" "$2"; printf 'run 2\nbutton right 1\nrun 30\nbutton right 0\nrun %s\n' "${3:-15}"; }
# A key (raw code) held three frames
key () { printf 'keydown %s\nrun 3\nkeyup %s\nrun %s\n' "$1" "$1" "${2:-20}"; }
shot () { printf 'run 1\nshot %s/ui-%s.png\n' "$OUT" "$1"; }
palettes () { printf 'palettes %s/ui-%s.json\n' "$OUT" "$1"; }

ui () {
  shot 00-main; palettes 00-main
  # The main menu (right button anywhere on the asteroid view), its sub-menus and the windows they open
  menu 160 100; shot 01-menu-main
  click 152 111; shot 02-menu-reports
  click 153 111 30; shot 03-colony-analysis
  click 200 180 30
  menu 160 100; click 152 111; click 119 128 30; shot 04-geological-survey
  click 248 68 30
  menu 160 100; click 152 111; click 119 145 30; shot 05-blueprints
  click 234 180 30
  menu 160 100; click 186 111; shot 06-menu-military
  click 119 108 12; shot 07-fleets-refused
  printf 'run 60\n'
  menu 160 100; click 186 111; click 119 124 12; shot 08-missile-control-refused
  printf 'run 60\n'
  menu 160 100; click 118 128; shot 09-menu-view
  click 153 111 40; shot 10-view-rotated
  menu 160 100; click 118 128; click 119 111 40
  menu 160 100; click 118 128; click 119 145 30; shot 11-menu-view-overlay
  click 153 145 30; click 186 145 60; shot 11-overlay
  menu 160 100; click 118 128; click 119 145 30; click 153 145 30; click 186 145 60
  menu 160 100; click 118 128; click 119 128 120; shot 12-tactical-map
  menu 160 100; shot 13-tactical-menu
  click 118 128; click 119 128 120
  # The belt map and its menu: quick selection, the options
  menu 160 100; click 152 128 120; shot 14-belt-map; palettes 14-belt-map
  menu 160 100; shot 15-menu-belt-map
  click 152 111 30; shot 16-quick-selection
  click 248 68 30
  menu 160 100; click 118 111; shot 17-menu-options
  click 153 108; click 118 145 120
  # The engineering section (the building chooser): its exit puts the shown building in slot 0
  menu 160 100; click 118 145 30; shot 18-engineering
  click 248 156 20; shot 19-engineering-next
  click 248 188 30
  # The pause
  menu 160 100; click 152 145 40; shot 20-paused
  click 240 30 20
  # A building: the CPU (the green tower) opens the colony summary; its buttons: building counts, rename
  click 70 90 30; shot 21-colony-summary
  click 248 83 40; shot 22-building-counts
  click 234 180 30
  click 70 90 30; click 248 68 10; shot 23-rename
  click 248 68 10; click 248 98 30
  # Demolish mode, a building, abort; back to building mode
  menu 160 100; click 186 128; click 70 90 30; shot 24-demolish
  click 248 68 30; menu 160 100; click 186 128 30
  # The V key: the version
  key 34 10; shot 25-version
  click 240 30 20
  # The setup screen: FX twice, the alien choice (NEXT, then END), back to the game
  menu 160 100; click 118 111 400; shot 26-setup; palettes 26-setup
  click 152 187 60; shot 27-setup-fx
  click 152 187 60
  click 114 187 600; shot 28-alien-choice; palettes 28-alien-choice
  click 27 176 300; shot 29-alien-next
  click 110 176 120; shot 30-continue-mission
  printf 'run 400\n'
  # Sci-Tek (disk 3): NEXT, then END
  menu 160 100; click 152 111; click 153 128 700; shot 31-scitek; palettes 31-scitek
  click 92 187 60; shot 32-scitek-next
  click 244 187 300; shot 33-back
}

if [ -n "$PRINT" ]; then ui; exit 0; fi

KIT=$HERE/../../tools/amiga/native/a500
ROM="$HOME/Amiga/Kickstart 1.3.rom"
A=$HERE/build/a500
mkdir -p "$OUT" "$A"
for n in 1 2 3; do ln -sf "$HERE/original/K240 (1994)(Gremlin)(M3)[cr PDX](Disk $n of 3).adf" "$A/k240-$n.adf"; done
{
  sh "$HERE/tools/checks/original-commands.sh"
  ui
  printf 'quit\n'
} | "$KIT/a500" "$ROM" "$A/k240-1.adf" "$A/k240-2.adf" >/dev/null
echo "saved $OUT/ui-*.png"
