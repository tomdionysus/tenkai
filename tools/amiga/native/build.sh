#!/bin/sh
# Build libmachine.dylib: Musashi with the machine's memory, traps, coverage and watchpoints.
set -e
cd "$(dirname "$0")"
M=../vendor/Musashi
mkdir -p gen
cc -O2 -o gen/m68kmake $M/m68kmake.c
gen/m68kmake gen $M/m68k_in.c
cc -O2 -shared -fPIC -DMUSASHI_CNF='"conf.h"' -I. -I$M -Igen -o libmachine.dylib \
  machine.c $M/m68kcpu.c gen/m68kops.c $M/m68kdasm.c $M/softfloat/softfloat.c
echo built libmachine.dylib
