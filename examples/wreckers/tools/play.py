# Run Wreckers with scripted input, saving screenshots.
#   python tools/play.py "<frame>:<action>,..." <total frames> [shot every]
# Actions: fire, nofire (joystick button), up, down, left, right, still (joystick), shot (screenshot now),
# save=<name> (save the machine to build/states/<name>.state). FROM=<state file> resumes from a saved machine.
import sys, os, time
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import machine, resume


def joydat(direction):
    """JOY1DAT for a joystick direction: right sets bit 1, left bit 9; down is bit 0 xor bit 1, up is bit 8 xor
    bit 9 (Hardware Reference Manual, the controller port data registers)."""
    r, l = direction == 'right', direction == 'left'
    d, u = direction == 'down', direction == 'up'
    return (r << 1) | (l << 9) | ((d ^ r) << 0) | ((u ^ l) << 8)


def parse(text):
    script = {}
    for item in (text.split(',') if text else []):
        f, a = item.split(':')
        script.setdefault(int(f), []).append(a)
    return script


def apply(m, actions, shot_dir='build/shots'):
    for a in actions:
        if a == 'fire':
            m.fire = True
        elif a == 'nofire':
            m.fire = False
        elif a == 'shot':
            m.screenshot('%s/%05d.png' % (shot_dir, m.frame))
        elif a.startswith('save='):
            m.save_state('build/states/%s.state' % a[5:])
        else:
            m.joy = joydat(a)


if __name__ == '__main__':
    script = parse(sys.argv[1] if len(sys.argv) > 1 else '')
    total = int(sys.argv[2]) if len(sys.argv) > 2 else 600
    every = int(sys.argv[3]) if len(sys.argv) > 3 else 100
    m = machine(log=lambda s: print('[%d] %s' % (m.frame, s)))
    start = os.environ.get('FROM')         # FROM=build/states/x.state resumes a saved machine
    if start:
        m.load_state(start)
        script = {f + m.frame: a for f, a in script.items()}
        total += m.frame
    t = time.time()
    for f in range(m.frame, total):
        apply(m, script.get(f, []))
        m.run_frames(1)
        if (f + 1) % every == 0:
            m.screenshot('build/shots/%05d.png' % (f + 1))
            print('frame %d pc $%x  %.1fs' % (f + 1, m.reg('pc'), time.time() - t))
