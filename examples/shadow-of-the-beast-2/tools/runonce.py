"""Shadow of the Beast II's files that are run once loaded (21, 45, 49, 50 and 62): how they unpack themselves.

The game's second loader ($19C8) reads a file whose table entry has its top byte $FF, then calls it: it jumps to
the file's address plus its first long. What is there is the same 290-byte tail in all five files: it copies its
second part to the buffer whose address is in $C1A (a free display buffer), jumps there, and that code unpacks the
file in place, over itself, then returns to the loader's caller. Nothing else runs; the file is data afterwards
(file 62, loaded to $4324C, holds the play's tables: the sky's gradients, the foreground's colour sets; file 21, at
$AC00, the first place's people and creatures).

The packed data lies between the first long and the tail. It is read backwards from its end, the tail's start:

- The last long: its low byte the number of bits to skip in the next long, its top three bytes the unpacked length.
  The output is written backwards from the load address plus that length down to the load address.
- Bits are taken from the low end of each long, read backwards (a long runs out after 32 bits).
- Repeatedly: one bit; 0 is a run of literal bytes: a count from 2-bit groups added up while each group is 3, then
  count + 1 bytes of 8 bits each, and a copy always follows it; 1 goes straight to a copy.
- A copy: 2 bits k. For k 0 to 2: an offset of 9, 10 or 11 bits (the table of widths at the tail's $11A: 9 10 11
  11) and k + 2 bytes; for k 3: one bit choosing an offset of 7 bits (0) or 11 bits (1), then a count of 4 plus
  3-bit groups added while each group is 7, and count + 1 bytes. Each byte is the one `offset` bytes above the
  output pointer, written one below it.
- It ends when the output pointer reaches the load address (checked after each literal run and each copy).

The game's tail also blinks the power light (bit 1 of $BFE001) as it goes; nothing else differs.

    ../../tools/amiga/.venv/bin/python -I tools/runonce.py [build/files] [--check=build/go600.bin]

writes NN.unpacked.bin for the five files into the folder (default build/files), and with --check compares files 21
and 62 with a chip memory dump taken in play in the first place (where they are at $AC00 and $4324C).
"""
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import files  # noqa: E402

TAIL = 0x122                # the tail's length
WIDTHS = 0x11A              # where in the tail the four offset widths are
IN_PLAY = {21: 0xAC00, 62: 0x4324C}     # where the first place has them in memory


def unpack(data):
    """A run-once file's unpacked contents, as its own tail unpacks it."""
    tail = struct.unpack('>I', data[:4])[0]
    if data[tail:tail + 4] != bytes.fromhex('48e7fffe') or len(data) < tail + TAIL:
        raise ValueError('not a self-unpacking file')
    widths = data[tail + WIDTHS:tail + WIDTHS + 4]
    state = {'r': tail}

    def long():
        state['r'] -= 4
        return struct.unpack('>I', data[state['r']:state['r'] + 4])[0]

    first = long()
    skip, size = first & 0xFF, first >> 8
    out = bytearray(size)
    w = size
    state['bits'], state['left'] = long() >> skip, 32 - skip

    def bits(n):
        v = 0
        for _ in range(n):
            v = (v << 1) | (state['bits'] & 1)
            state['bits'] >>= 1
            state['left'] -= 1
            if state['left'] == 0:
                state['left'] = 32
                state['bits'] = long()
        return v

    while w > 0:
        if bits(1) == 0:
            n = 0
            while True:
                b = bits(2)
                n += b
                if b != 3:
                    break
            for _ in range(n + 1):
                w -= 1
                out[w] = bits(8)
            if w <= 0:
                break
        k = bits(2)
        count = k + 1
        if count == 4:
            offset = bits(7 if bits(1) == 0 else widths[3])
            while True:
                b = bits(3)
                count += b
                if b != 7:
                    break
        else:
            offset = bits(widths[k])
        for _ in range(count + 1):
            value = out[w + offset] if w + offset < size else 0
            w -= 1
            out[w] = value
    return bytes(out)


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    folder = args[0] if args else os.path.join(GAME, 'build', 'files')
    os.makedirs(folder, exist_ok=True)
    disks = [open(p, 'rb').read() for p in files.DISKS]
    dump = open(opts['check'], 'rb').read() if 'check' in opts else None
    for n, disk, offset, size, run in files.table():
        if not run:
            continue
        out = unpack(disks[disk][offset:offset + size])
        open(os.path.join(folder, '%02d.unpacked.bin' % n), 'wb').write(out)
        note = ''
        if dump is not None and n in IN_PLAY:
            at = IN_PLAY[n]
            same = sum(1 for i, b in enumerate(out) if dump[at + i] == b)
            note = ', %d of %d bytes as in memory at $%X' % (same, len(out), at)
        print('%2d: $%05x packed, $%05x unpacked%s' % (n, size, len(out), note))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
