# Digest of a droidlift log: only ticks where the queue, car 0's flags, a droid's state/zone/E/F or record state
# or +3 change, or an elevator routine other than the per-tick riding/queue ones ran.
import sys, re
prev = None
for line in open(sys.argv[1]):
    t = line.split(' q ')[0]
    q = re.search(r' q (\w+)', line).group(1)
    car = re.search(r'car (\w+)', line).group(1)
    ds = re.findall(r'(d\d) E\[st(\w+) z(\d+) [-\d,]+ E(\d+) F(\w+)\]( R\d+\[st(\w+) \+2=\d+ \+3=(\w+))?', line)
    ev = line.split('||')[1].strip()
    ev = ' '.join(e for e in ev.split() if not e.startswith(('F_1C1C8(car fl 0', 'F_1C1C8(car fl 8', 'F_7E4A', 'F_9FA2(2', 'F_9FA2(3', 'F_8B44', 'F_7D70', 'RND<-00d4', 'RND<-00d5', 'st0', 'st8')))
    key = (q, car, tuple(d[:5] + (d[6], d[7]) for d in ds))
    if key != prev or ev:
        pos = re.findall(r'(\d+,\d+,\d+)', line)
        print(t, 'q', q[:8], 'car', car, re.search(r'car \w+ ([-\d]+ [-\d]+ [-\d]+)', line).group(1), '|',
              ' '.join('%s st%s z%s E%s F%s%s' % (d[0], d[1], d[2], d[3], d[4], (' R st%s +3=%s' % (d[6], d[7])) if d[5] else '') for d in ds),
              '| pos', ' '.join(pos[1:]), '||', ev)
    prev = key
