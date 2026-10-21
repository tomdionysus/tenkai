# Capture the bulb console screen (game mode 5) without its moving parts, for the remake: the original builds
# it each frame from blitted blocks, a list of lines and text (F_1D940); here the figures (F_1DA52), the slider
# knobs (F_1DB12) and the heat bar (the last lines of the list, F_1D9A0) are switched off and the screen is
# saved per bulb and per title (stable or unstable). Also exports the two knob images ($1DE64, $1DEB4).
#
#   python tools/bulbscreen.py
import sys, os, json, struct
sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'build', 'ui'))
from wreckers import resume
from pic import png
import drive

OUT = os.path.join(os.path.dirname(__file__), '..', 'remake', 'data')
TOP = 160
# The play display is lines 25-224 of the emulator's frame: the remake's line 0 is the frame's line 25
FIRST = 25
SHOTS = os.path.join(os.path.dirname(__file__), '..', 'build', 'shots')

def capture(bulb, unstable, frames=6, critical=False):
    m = resume('build/states/control.state')
    m.replace(0x1da52, lambda mm: None)
    m.replace(0x1db12, lambda mm: None)
    # Only the 9 fixed lines of the list: the frame of the two scopes
    def lines(mm):
        mm.write(0x1dbc6, b'\x00\x08')
        mm.write(0x26eb6, b'\x00\x31' if critical else b'\x00\x2a')
    m.replace(0x1d9a0, lines)
    # The bulb's own X frequency (+$A of its record) 2 against the player's 1 makes it unstable (F_FAF2)
    m.write(0x1d870 + 16 * bulb + 0xa, bytes([0, 2 if unstable else 1]))
    # The label's text (an entry of the text layout at $26EB4: text, colour, screen offset) is drawn as the
    # screen opens, so it is set first
    m.write(0x26eb6, b'\x00\x31' if critical else b'\x00\x2a')
    drive.call(m, 0x1d8c0, d1=bulb)
    m.run_frames(frames)
    return m

if __name__ == '__main__':
    # The top 160 lines of each screen (the console covers the view and the HUD down to the temperature label),
    # stacked: bulb 0 stable, bulb 0 unstable, bulb 1 ...
    sheet = bytearray()
    for bulb in range(4):
        for unstable in (0, 1):
            m = capture(bulb, unstable)
            assert drive.mode(m) == 5
            m.screenshot(os.path.join(SHOTS, 'bulb-%d-%d.png' % (bulb, unstable)))
            for y in range(FIRST, FIRST + TOP):
                row = m.last_screen[y]
                for x in range(320):
                    sheet += row[x * 3:x * 3 + 3] + b'\xff'
    png(os.path.join(OUT, 'bulb-screens.png'), 320, TOP * 8, sheet, rgba=True)
    # The knobs: 16 by 10, four plane words a line, masked by their OR ($1DE64 for X, $1DEB4 for Y)
    pal = m.line_palettes[100][:16]
    rgb = lambda c: bytes((((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17))
    knobs = bytearray(32 * 10 * 4)
    for k, a in enumerate((0x1de64, 0x1deb4)):
        for y in range(10):
            pw = [m.word(a + y * 8 + p * 2) for p in range(4)]
            for b in range(16):
                ci = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(4))
                if ci:
                    o = (y * 32 + k * 16 + b) * 4
                    knobs[o:o + 4] = rgb(pal[ci]) + b'\xff'
    png(os.path.join(OUT, 'bulb-knobs.png'), 32, 10, knobs, rgba=True)
    # "TEMP. CRITICAL": the label blinks while the heat is above 48 (text 49 in place of 42); the patch that
    # differs, with its place on the screen
    plain = [bytes(r) for r in capture(0, 0).last_screen]
    hot = [bytes(r) for r in capture(0, 0, critical=True).last_screen]
    diff = [(x, y) for y in range(FIRST, FIRST + TOP) for x in range(320) if plain[y][x * 3:x * 3 + 3] != hot[y][x * 3:x * 3 + 3]]
    x0, x1 = min(p[0] for p in diff), max(p[0] for p in diff) + 1
    y0, y1 = min(p[1] for p in diff), max(p[1] for p in diff) + 1
    patch = bytearray()
    for y in range(y0, y1):
        for x in range(x0, x1):
            patch += hot[y][x * 3:x * 3 + 3] + b'\xff'
    png(os.path.join(OUT, 'bulb-critical.png'), x1 - x0, y1 - y0, patch, rgba=True)
    json.dump({'height': TOP, 'critical': {'x': x0, 'y': y0 - FIRST}}, open(os.path.join(OUT, 'bulb-screens.json'), 'w'))
    print('exported bulb-screens.png, bulb-knobs.png, bulb-critical.png at', x0, y0, x1 - x0, y1 - y0)
