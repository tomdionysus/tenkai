"""Scripted input for an emulated game: what to press on which frame.

A script is a comma-separated list of <frame>:<action>, frames counted from the start of the run:

    fire, nofire          joystick (port 2) button
    up, down, left, right joystick directions; upleft, upright, downleft, downright diagonals; still
    mouse, nomouse        left mouse button
    key=<hex>             a raw keyboard code (as CIA-A's serial register gives it); key=none clears it
    shot                  save a screenshot now (<shots>/<frame>.png)
    save=<name>           save the machine (<states>/<name>.state)

    s = InputScript('10:right,50:fire,52:nofire,60:shot')
    for f in range(100):
        s.apply(m, f)          # the actions for frame f
        m.run_frames(1)

JOY1DAT encodes a direction as the hardware's quadrature counters do: right sets bit 1, left bit 9, down is bit 0
xor bit 1, up is bit 8 xor bit 9 (Hardware Reference Manual, the controller port data registers).
"""
import os

DIRECTIONS = ('up', 'down', 'left', 'right', 'upleft', 'upright', 'downleft', 'downright', 'still')


def joydat(direction):
    """The JOY1DAT word for a joystick direction ('up', 'downleft', 'still', ...)."""
    r, l = 'right' in direction, 'left' in direction
    d, u = direction.startswith('down'), direction.startswith('up')
    return (r << 1) | (l << 9) | ((d ^ r) << 0) | ((u ^ l) << 8)


class InputScript:
    def __init__(self, text='', shots='build/shots', states='build/states'):
        self.actions = {}
        self.shots, self.states = shots, states
        for item in (text.split(',') if text else []):
            f, a = item.split(':', 1)
            self.actions.setdefault(int(f), []).append(a.strip())

    def shifted(self, frames):
        """The same script starting `frames` later (for a machine resumed at frame `frames`)."""
        s = InputScript('', self.shots, self.states)
        s.actions = {f + frames: a for f, a in self.actions.items()}
        return s

    def last_frame(self):
        return max(self.actions) if self.actions else 0

    def apply(self, m, frame):
        for a in self.actions.get(frame, []):
            self.act(m, a)

    def act(self, m, a):
        if a == 'fire':
            m.fire = True
        elif a == 'nofire':
            m.fire = False
        elif a == 'mouse':
            m.mouse_button = True
        elif a == 'nomouse':
            m.mouse_button = False
        elif a.startswith('key='):
            v = a[4:]
            m.key_code = 0 if v == 'none' else int(v, 16)
        elif a == 'shot':
            os.makedirs(self.shots, exist_ok=True)
            m.screenshot(os.path.join(self.shots, '%05d.png' % m.frame))
        elif a.startswith('save='):
            os.makedirs(self.states, exist_ok=True)
            m.save_state(os.path.join(self.states, a[5:] + '.state'))
        elif a in DIRECTIONS:
            m.joy = joydat(a)
        else:
            raise ValueError('unknown action %r' % a)
