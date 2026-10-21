# Run Wreckers in the small Amiga for some frames, saving screenshots.
#   python tools/run.py <frames> [every]
import sys, os, time
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import machine, resume

frames = int(sys.argv[1]) if len(sys.argv) > 1 else 100
every = int(sys.argv[2]) if len(sys.argv) > 2 else 25
m = machine(log=lambda s: print('[%d] %s' % (m.frame, s)))
t = time.time()
for f in range(frames):
    m.run_frames(1)
    if (f + 1) % every == 0:
        m.screenshot('build/shots/%05d.png' % (f + 1))
        print('frame %d pc $%x  %.1fs' % (f + 1, m.reg('pc'), time.time() - t))
