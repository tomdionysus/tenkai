# Run Wreckers to a frame with scripted input and save the whole machine: chip memory (build/state/mem.bin)
# and the custom registers, so it can be inspected without rerunning.
#   python tools/snapshot.py "<script>" <frames>
import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import machine, resume
from play import parse, apply
script = parse(sys.argv[1])
m = machine()
for f in range(int(sys.argv[2])):
    apply(m, script.get(f, []))
    m.run_frames(1)
os.makedirs('build/state', exist_ok=True)
open('build/state/mem.bin', 'wb').write(m.read(0, 0x80000))
json.dump({'custom': m.custom, 'intena': m.intena, 'intreq': m.intreq, 'dmacon': m.dmacon, 'frame': m.frame,
           'regs': {r: m.reg(r) for r in ['d%d' % i for i in range(8)] + ['a%d' % i for i in range(8)] + ['pc', 'sr']}},
          open('build/state/state.json', 'w'))
m.screenshot('build/state/screen.png')
print('saved frame', m.frame)
