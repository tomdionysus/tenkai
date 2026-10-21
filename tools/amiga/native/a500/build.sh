#!/bin/sh
# Build a500: the Amiga 500 emulator (native/a500/*.c) with Musashi.
set -e
cd "$(dirname "$0")"
M=../../vendor/Musashi
G=../gen
cc -O2 -Wall -Wno-unused-function -DMUSASHI_CNF='"conf.h"' -I. -I$M -I$G -o a500 \
  main.c memory.c custom.c blitter.c cia.c trackdisk.c $M/m68kcpu.c $G/m68kops.c $M/m68kdasm.c $M/softfloat/softfloat.c -lz
echo built a500
