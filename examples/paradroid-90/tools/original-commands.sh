#!/bin/sh
# Prints the a500 commands that take the original from boot to the first deck of the first ship: the cracker's
# text and intro (a click), the title (fire on port 1), "Get Ready", play. Ends a few frames into play with the
# Influence Device standing on its start. Used by original-play.sh and the checks.
#
#   sh tools/original-commands.sh | ../../tools/amiga/native/a500/a500 <rom> original/<adf>
#
# Timings found by shooting (2026-10-15): the intro is up by frame 900, the title by 2,400, play by 2,900.
printf 'run 900\nclick\nrun 1500\nfire 1\nrun 3\nfire 0\nrun 500\n'
