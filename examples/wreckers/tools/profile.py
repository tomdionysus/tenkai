# Profile Wreckers from a saved state: instructions executed per routine (by the listing's F_ labels).
#   python tools/profile.py <state> "<script>" <frames> [listing]
import sys, os, re, bisect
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
listing = sys.argv[4] if len(sys.argv) > 4 else 'build/game.s'
starts, names = [], []
label = None
for line in open(listing):
    head = re.match(r'; ---- (\S+)', line)
    if head:
        label = head.group(1)
        continue
    insn = re.match(r'^  ([0-9a-f]{6})  ', line)
    if insn and label:
        starts.append(int(insn.group(1), 16))
        names.append(label)
        label = None
order = sorted(range(len(starts)), key=lambda i: starts[i])
starts = [starts[i] for i in order]; names = [names[i] for i in order]
total = {}
for a, n in m.counts().items():
    i = bisect.bisect_right(starts, a) - 1
    k = names[i] if i >= 0 else '?'
    total[k] = total.get(k, 0) + n
all_n = sum(total.values())
print('%d instructions over %s frames' % (all_n, sys.argv[3]))
for k, n in sorted(total.items(), key=lambda kv: -kv[1])[:40]:
    print('%6.2f%%  %10d  %s' % (100.0 * n / all_n, n, k))
