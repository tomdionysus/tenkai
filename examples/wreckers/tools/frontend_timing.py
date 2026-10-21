# Frame timings of the title program in the emulator: the animated title loop (iterations per frame) and every
# step of the credits (characters typed, hold, erase, page change), logged per frame.
#   python tools/frontend_timing.py [anim_frames]
# Log: build/frontend/timing.log. Saves build/frontend/title-anim.state (start of the animated title) and
# build/frontend/title-credits.state (start of the credits).
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import machine   # noqa: E402

anim_frames = int(sys.argv[1]) if len(sys.argv) > 1 else 400
logf = open('build/frontend/timing.log', 'w')


def log(s):
    logf.write('[%5d] %s\n' % (m.frame, s))
    logf.flush()


m = machine()
st = {'phase': 'load', 'saved': set(), 'credit_passes': 0}


def phase(p, save=None):
    def fn(mm):
        st['phase'] = p
        st['start'] = mm.frame
        log('phase ' + p)
        if save and save not in st['saved']:
            st['saved'].add(save)
            st['want_save'] = save
        return False
    return fn


m.trap(0x938, phase('anim', 'title-anim'))
m.trap(0xd10, phase('credits', 'title-credits'))
m.trap(0x8b6, phase('fade'))
m.trap(0x676, phase('main'))


def credit_pass(mm):
    st['credit_passes'] += 1
    return False


m.trap(0xd3c, credit_pass)
last = None
while st['phase'] != 'main' and m.frame < 8000:
    m.run_frames(1)
    if st.get('want_save'):
        m.save_state('build/frontend/%s.state' % st.pop('want_save'))
    if st['phase'] == 'anim':
        f = m.frame - st['start']
        log('anim f %d iter %d counter %d mask %08X' % (f, m.word(0x7d04), m.word(0xc8c), m.long(0x990)))
        if f == anim_frames:
            m.fire = True
            st['release'] = m.frame + 3
    if st.get('release') == m.frame:
        m.fire = False
    if st['phase'] == 'credits':
        cur = (m.word(0xdd0) // 4, m.word(0xdcc), m.read(0xdeb, 1)[0], m.read(0xdce, 1)[0])
        log('credits passes %d page %d chars %d hold %d erase %d' % ((st['credit_passes'],) + cur))
log('end')
