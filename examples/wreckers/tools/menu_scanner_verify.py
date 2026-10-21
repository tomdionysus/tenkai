# Pictures of the game control menu (mode 6) and the battlepod long range scanner (mode 3) from the emulator,
# each with the state its drawing read, for checking the remake (remake/src/menu.js, remake/src/scanner.js) pixel
# for pixel:
#
#   ../amiga-tools/.venv/bin/python -I tools/menu_scanner_verify.py     # writes build/menu/verify/*.json
#
# A picture holds the screen's lines 0-134 as palette numbers (base64, 320 a line) and the state at the start of the
# mode's routine (F_1F7AC / F_DFD8) for the tick whose drawing was copied to the screen (F_16B0):
#   menu:    the monitor counter $1CD98, the text list $26E12, the icon list $C172, the error $25452, the group $B5EA,
#            and the actions taken since the menu opened (replayed by the remake)
#   scanner: the in-flight spore table $D786 (64 x side, direction, x, y), the battlepod $E0BE, the cross lines
#            $E118 (y) and $E11E (x), the target x $DEDE, the beep latch $DDEE, and whether the beep ($1E) sounded
# remake/menu.html?verify runs the check (tools/menu_scanner_probe.mjs drives it headless).
import sys, os, json, base64
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from screens import resume, drive, indices, STATE, OUT

DIR = os.path.join(OUT, '..', 'menu', 'verify')
os.makedirs(DIR, exist_ok=True)


class Rec:
    """The state at the start of the mode's routine, kept for the picture that routine's drawing becomes."""
    def __init__(self, m, routine, grab):
        self.grab = grab
        self.cur = self.pending = self.shown = None
        self.busy = False
        self.sounds = []
        m.trap(routine, self.start)
        m.trap(0x1c68, self.sound)
        m.trap(0x16b0, self.copy)
        m.trap(0x181c, self.commit)
        m.trap(0x18ca, self.commit)

    def start(self, mm):
        self.cur = dict(self.grab(mm), tick=mm.word(0x3807c), mode=mm.read(0xb5e8, 1)[0])
        self.sounds = []
        return False

    def sound(self, mm):
        if self.cur is not None:
            self.sounds.append([mm.reg('d0') & 0xff, mm.reg('d1') & 0xff])
        return False

    def copy(self, mm):
        self.busy = True
        if self.cur is not None:
            self.cur['sounds'] = self.sounds
        self.pending, self.cur = self.cur, None
        return False

    def commit(self, mm):
        if self.busy:
            self.busy = False
            if self.pending is not None:
                self.shown = self.pending
        return False

    def settle(self, m):
        while self.busy:
            m.run_frames(1)


def words(mm, a, n):
    return [mm.word(a + 2 * i) for i in range(n)]


def menu_state(mm):
    return {'counter': mm.word(0x1cd98), 'texts': words(mm, 0x26e12, 22), 'icons': words(mm, 0xc172, 26),
            'error': mm.read(0x25452, 1)[0], 'group': mm.read(0xb5ea, 1)[0], 'confirm': mm.read(0x1fd65, 1)[0]}


def scanner_state(mm):
    return {'table': list(mm.read(0xd786, 256)), 'pod': mm.word(0xe0be), 'crossY': mm.word(0xe118),
            'crossX': mm.word(0xe11e), 'target': mm.word(0xdede), 'latch': mm.read(0xddee, 1)[0]}


def record(name, routine, grab, steps, pictures, setup=None, actions=None):
    m = resume(STATE)
    if setup:
        setup(m)
    rec = Rec(m, routine, grab)
    for step in steps:
        step(m)
    out, seen = [], set()
    for i in range(pictures * 8):
        if len(out) >= pictures:
            break
        m.run_frames(1)
        rec.settle(m)
        s = rec.shown
        if s is None or s['tick'] in seen:
            continue
        seen.add(s['tick'])
        pic = dict(s)
        if actions is not None:
            pic['actions'] = actions
        pic['screen'] = base64.b64encode(bytes(v for row in indices(m)[:135] for v in row)).decode()
        out.append(pic)
    json.dump(out, open(os.path.join(DIR, name + '.json'), 'w'))
    print('%-16s %d pictures, ticks %s-%s, mode %s' % (name, len(out), out[0]['tick'] if out else '-',
                                                     out[-1]['tick'] if out else '-', out[-1]['mode'] if out else '-'))


# The menu: G, then the actions; the same actions are replayed by the remake
def menu(name, actions, pictures, setup=None):
    def act(a):
        kind, *args = a
        if kind == 'click':
            return lambda mm: drive.click(mm, args[0], args[1], 12)
        if kind == 'key':
            return lambda mm: drive.key(mm, args[0], 12)
        if kind == 'error':
            return lambda mm: (mm.write(0x25452, bytes([args[0]])), mm.run_frames(8))
    steps = [lambda mm: drive.key(mm, 'G', 20)] + [act(a) for a in actions]
    record(name, 0x1f7ac, menu_state, steps, pictures, setup, actions)


# Spores put into the in-flight table before the scanner opens (side, direction, x, y)
SPORES = [(0, 0, 40, 10), (0, 3, 120, 50), (0, 7, 200, 90), (0, 2, 250, 20), (0, 5, 128, 2), (2, 5, 100, 30),
          (2, 1, 30, 60), (2, 6, 180, 12), (1, 4, 128, 100), (3, 0, 60, 70)]


def spores(m):
    t = bytearray([0xff, 0, 0, 0] * 64)
    for i, s in enumerate(SPORES):
        t[4 * (2 * i + 1):4 * (2 * i + 1) + 4] = bytes(s)
    m.write(0xd786, bytes(t))


if __name__ == '__main__':
    which = sys.argv[1:] or ['menu', 'scanner']
    if 'menu' in which:
        menu('menu-open', [], 8)
        menu('menu-new', [('click', 224, 35)], 4)
        menu('menu-rs', [('click', 224, 57)], 3)
        menu('menu-rl', [('click', 248, 57)], 3)
        menu('menu-hs', [('click', 224, 101)], 3)
        menu('menu-hl', [('click', 248, 101)], 3)
        menu('menu-new-no', [('click', 224, 35), ('click', 232, 101)], 3)
        menu('menu-rs-nkey', [('click', 224, 57), ('key', 'N')], 3)
        menu('menu-error', [('error', 5)], 3)
        menu('menu-error-rl', [('error', 5), ('click', 248, 57)], 3)
        menu('menu-rs-yes', [('click', 224, 57), ('click', 264, 101)], 3)
    if 'scanner' in which:
        record('scanner-empty', 0xdfd8, scanner_state, [lambda mm: drive.key(mm, 'B', 4)], 40)
        record('scanner-spores', 0xdfd8, scanner_state, [lambda mm: drive.key(mm, 'B', 4)], 40, spores)
        record('scanner-pod2', 0xdfd8, scanner_state,
               [lambda mm: drive.key(mm, 'B', 8), lambda mm: drive.key(mm, 'B', 8), lambda mm: drive.key(mm, 'B', 4)], 40, spores)
