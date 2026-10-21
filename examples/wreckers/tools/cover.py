# Collect code coverage while playing from a saved state, adding to build/coverage.txt (one address per line).
#   python tools/cover.py <state> "<script>" <frames>
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import machine, resume
from play import parse, apply
m = resume(sys.argv[1])
script = {f + m.frame: a for f, a in parse(sys.argv[2]).items()}
end = m.frame + int(sys.argv[3])
m.clear_coverage()
while m.frame < end:
    apply(m, script.get(m.frame, []))
    m.run_frames(1)
path = 'build/coverage.txt'
seen = set(int(l, 16) for l in open(path)) if os.path.exists(path) else set()
new = set(m.coverage()) - seen
open(path, 'w').write(''.join('%x\n' % a for a in sorted(seen | new)))
print('%d addresses covered, %d new, %d in total' % (len(m.coverage()), len(new), len(seen | new)))
m.screenshot('build/shots/cover-%d.png' % m.frame)
