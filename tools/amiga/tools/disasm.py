# Disassemble part of a file (such as a disk image) as 68000 code, linearly.
#   python tools/disasm.py <file> <offset hex> <length hex> [load address hex]
# Linear disassembly goes wrong across data; use rd.py for whole programs.
import sys
from capstone import Cs, CS_ARCH_M68K, CS_MODE_M68K_000
d = open(sys.argv[1], 'rb').read()
off, n = int(sys.argv[2], 16), int(sys.argv[3], 16)
base = int(sys.argv[4], 16) if len(sys.argv) > 4 else off
md = Cs(CS_ARCH_M68K, CS_MODE_M68K_000)
code = d[off:off + n]
pos = 0
while pos < len(code):
    for i in md.disasm(code[pos:], base + pos):
        print('%06x  %-20s %s %s' % (i.address, i.bytes.hex(), i.mnemonic, i.op_str))
        pos = i.address - base + i.size
    if pos < len(code):
        print('%06x  dc.w $%s' % (base + pos, code[pos:pos + 2].hex()))
        pos += 2
