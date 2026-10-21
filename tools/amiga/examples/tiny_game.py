"""A minimal game profile (see tools/emu/game.py), with a tiny hand-assembled "game" so the emulator tools can be
tried and tested without any real game's disk.

The program: main at $400 installs a vertical blank handler ($500) and loops. Each frame the handler calls the
"logic tick" at $600, which adds 1 to the word at $2000 while the joystick is held right, and calls the "input
routine" at $700 (which returns a command in d1, always 0 here) and adds d1 to the word at $2002. The display is
one bitplane of stripes at $8000, set up by a copper list at $3800.

A real profile does the same for a real game: put the boot code where the bootblock would, start it with the
registers the bootblock leaves, and trap the game's sector loader (m.serve_sector_loader) so it reads from the
disk image. local/wreckers/tools/wreckers.py is one.

    python -I tools/emu/play.py --game=examples/tiny_game.py --script=0:right 100 --every=50
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from amiga import Amiga  # noqa: E402

COUNTER, SUM, TICK, INPUT = 0x2000, 0x2002, 0x600, 0x700

CODE = {
    # move.l #$500,$6c; move.w #$c020,INTENA; bra.s *
    0x400: '23fc00000500 0000006c' '33fcc02000dff09a' '60fe',
    # jsr $600; move.w #$20,INTREQ; rte
    0x500: '4eb900000600' '33fc002000dff09c' '4e73',
    # move.w JOY1DAT,d0; btst #1,d0; beq.s +6; addq.w #1,$2000; jsr $700; add.w d1,$2002; rts
    0x600: '303900dff00c' '08000001' '6706' '527900002000' '4eb900000700' 'd37900002002' '4e75',
    # moveq #0,d1; rts
    0x700: '7200' '4e75',
    # copper: BPL1PTH = 0, BPL1PTL = $8000, end
    0x3800: '00e00000' '00e28000' 'fffffffe',
}


def machine(log=None):
    m = Amiga(None, log)
    for addr, hexcode in CODE.items():
        m.load_image(addr, bytes.fromhex(hexcode.replace(' ', '')))
    m.load_image(0x8000, (b'\xff\x00' * 20 + b'\x0f\xf0' * 20) * 100)      # 200 lines of stripes
    m.custom[0x80 >> 1], m.custom[0x82 >> 1] = 0, 0x3800                   # COP1LC
    m.custom[0x100 >> 1] = 0x1200                                          # BPLCON0: 1 plane, colour on
    m.custom[0x92 >> 1], m.custom[0x94 >> 1] = 0x38, 0xd0                  # DDFSTRT, DDFSTOP
    m.dmacon = 0x0380                                                      # DMA on: bitplanes, copper
    m.palette[0], m.palette[1] = 0x024, 0xfc8
    m.start(0x400)
    return m
