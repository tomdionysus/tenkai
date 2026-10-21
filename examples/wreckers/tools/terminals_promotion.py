# Promotion and the letter, in the emulator: from build/states/control.state clear the latch $1F734, call
# F_1F62C (promotion) from the main loop, walk the officer to the cryogenics terminal, and record the letter
# (mode 10): every routine on the way with its frame, the palettes, the score, screenshots; then leave with Space
# and record the way back to play.
#   python -I tools/terminals_promotion.py [rank-before] -> build/terminals/promotion<-r>.log,
#   build/shots/terminals-letter*.png
import sys, struct
sys.path.insert(0, 'tools'); sys.path.insert(0, 'build/ui')
from wreckers import resume
from play import joydat
import drive

rank0 = int(sys.argv[1]) if len(sys.argv) > 1 else 0
tag = '' if rank0 == 0 else '-r%d' % rank0
m = resume('build/states/control.state')
log = open('build/terminals/promotion%s.log' % tag, 'w')
T = {'t': 0}
def W(a): return struct.unpack('>h', m.read(a, 2))[0]
def ev(s): log.write('    t%d f%d %s\n' % (T['t'], m.frame, s)); log.flush()
def tick(mm):
    T['t'] += 1
m.trap(0x1d72, tick)
for a, n in ((0x1e822, 'F_1E822 terminal'), (0x1ebb8, 'L_1EBB8 letter'),
             (0x23952, 'F_23952 fade out (both palettes)'), (0x2392c, 'F_2392C fade palette A to a0'),
             (0x1ec7e, 'F_1EC7E draw letter'), (0x1e68e, 'F_1E68E reset ticker'), (0x1ef4c, 'F_1EF4C leave letter'),
             (0x1f038, 'F_1F038 silent tick'), (0x25014, 'F_25014'), (0x1ed5a, 'F_1ED5A rank texts'),
             (0x4c17e, 'driver: fade tune'), (0x4c146, 'driver: stop all'), (0x16b0, None)):
    if n: m.trap(a, (lambda n: lambda mm: ev('%s  mode %02x A0 %03x' % (n, mm.read(0xb5e8, 1)[0], mm.word(0x1a46 + 2 * 15)))) (n))
m.trap(0x1ec68, lambda mm: ev('score step: %s' % mm.read(0x10281, 3).hex()))
m.trap(0x1ec6c, lambda mm: ev('score after: %s' % mm.read(0x10281, 3).hex()))
m.trap(0x1e2f6, lambda mm: ev('message %d' % (mm.reg('d7') & 0xffff)))
m.trap(0x1c68, lambda mm: ev('sound %02x ch%d' % (mm.reg('d0') & 0xff, mm.reg('d1') & 0xff)))
m.trap(0x4c12a, lambda mm: ev('tune %d' % (mm.reg('d0') & 0xff)))

if rank0:
    m.write(0x1f72c, bytes([rank0]))
m.write(0x1f734, b'\x00')
m.write(0x10281, b'\x00\x01\x00')   # a score of 100, so the additions show
drive.call(m, 0x1f62c)
m.run_frames(10)
ev('after F_1F62C: rank %d, $1F734-$1F737 %s, text 61 token $%02x, letter rank token $%02x' % (
    m.read(0x1f72c, 1)[0], m.read(0x1f734, 4).hex(), m.read(0x27971, 1)[0], m.read(0x27ef2, 1)[0]))
m.joy = joydat('up')
while W(0x25f3a) < 1044: m.run_frames(1)
m.joy = joydat('right')
shots = {}
n = 0
start = {}
m.trap(0x1ebb8, lambda mm: (start.setdefault('f', mm.frame), ev('L_1EBB8 letter'))[1])   # must return None, or the trap skips
while m.read(0xb5e8, 1)[0] != 0x0a and n < 2000:
    m.run_frames(1); n += 1
    if 'f' in start and m.frame == start['f'] + 32:
        m.screenshot('build/shots/terminals-letter-fadeout%s.png' % tag)
ev('mode 10 reached (the fades ran inside the tick)')
m.joy = joydat('still')
m.run_frames(30)
m.screenshot('build/shots/terminals-letter-fadein%s.png' % tag)
m.run_frames(60)
m.screenshot('build/shots/terminals-letter%s.png' % tag)
ev('palette A %s' % m.read(0x1a46, 32).hex(' '))
ev('palette B %s' % m.read(0x1a86, 32).hex(' '))
for i in range(3):
    m.run_frames(100)
ev('still in mode %02x after 300 frames; score %s' % (m.read(0xb5e8, 1)[0], m.read(0x10281, 3).hex()))
t0 = T['t']
drive.key(m, 'SPACE', 1)
n = 0
while T['t'] < t0 + 3 and n < 600:
    m.run_frames(1); n += 1
    if n == 30: m.screenshot('build/shots/terminals-letter-leaving%s.png' % tag)
ev('third tick of play (mode %02x) %d frames after Space' % (m.read(0xb5e8, 1)[0], n))
m.run_frames(20)
m.screenshot('build/shots/terminals-letter-after%s.png' % tag)
