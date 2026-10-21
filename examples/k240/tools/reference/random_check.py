"""Runs the original's random routine (F_c095b4, copied out of build/image/slow.bin with its three state bytes moved
to low memory) in the kit's 68000 machine, writing the draws to build/random-check.json for
tools/reference/belt.ts --check-random to compare OriginalRandom against.

    ../amiga-tools/.venv/bin/python -I tools/reference/random_check.py && npx tsx tools/reference/belt.ts --check-random build/random-check.json
"""
import json
import os
import sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
sys.path.insert(0, os.path.join(ROOT, '../amiga-tools/tools'))
import kitpath, amiga
m=amiga.Amiga()
slow=open(os.path.join(ROOT, 'build/image/slow.bin'),'rb').read()
code=bytearray(slow[0xC095B4-0xC089A8:0xC09600-0xC089A8])
for a in (0xc09604,0xc09605,0xc09606,0xc09607):
    code=code.replace(a.to_bytes(4,'big'),(a-0xc09604+0x3004).to_bytes(4,'big'))
m.load_image(0x2000, bytes(code))
m.load_image(0x400, b'\x60\xfe')
def call(n):
    m.start(0x2000, sr=0x2700, sp=0x1000-4)
    m.write(0x1000-4,(0x400).to_bytes(4,'big'))
    m.reg('d0', n)
    for _ in range(100):
        amiga._lib.m68k_execute(1000)
        if m.reg('pc')==0x400: return m.reg('d0')&0xffff
    raise Exception('no return')
m.write(0x3004, bytes([0x12,0x34,0x56,0x78]))
ns=[100,24,3,7,1,2,140,65535,17,10,0xfe71,0xff0a]*20
out=[call(n) for n in ns]
json.dump({'seed':'12345678','ns':ns,'out':out,'state':bytes(m.read(0x3004,4)).hex()},open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'build/random-check.json'),'w'))
print(out[:24], bytes(m.read(0x3004,4)).hex())
