#!/bin/sh
# Build libmachine: Musashi with the machine's memory, traps, coverage and watchpoints (libmachine.dylib on macOS,
# libmachine.so elsewhere).
set -e
cd "$(dirname "$0")"
M=../vendor/Musashi
mkdir -p gen
cc -O2 -o gen/m68kmake $M/m68kmake.c
gen/m68kmake gen $M/m68k_in.c
LIB=libmachine.so
[ "$(uname)" = Darwin ] && LIB=libmachine.dylib
cc -O2 -shared -fPIC -DMUSASHI_CNF='"conf.h"' -I. -I$M -Igen -o $LIB \
  machine.c $M/m68kcpu.c gen/m68kops.c $M/m68kdasm.c $M/softfloat/softfloat.c
echo built $LIB
cc -O2 -DMUSASHI_CNF='"conf.h"' -I. -I$M -Igen -o dasm dasm.c $M/m68kdasm.c
echo built dasm
