# A small Amiga for watching a game's own code run: a 68000 (Musashi, built by native/build.sh into
# native/libmachine.dylib or .so), 512 KB of chip memory, the custom chips and CIAs as registers, interrupts, a copper
# and bitplane display run line by line with the CPU, a blitter (area mode), and the disk: a game's sector
# loader can be trapped and served straight from the disk image. Also save states, coverage and profiling.
#
#   from amiga import Amiga
#   m = Amiga('game.adf')
#   m.load_image(0x440, program)          # place code, as a bootblock or loader would
#   m.start(0x440, d0=0x7c000)            # registers to set; supervisor mode, interrupts open
#   m.serve_sector_loader(0x7d16)         # d1 = first sector, d2 = count, a0 = destination
#   m.run_frames(100)
#   m.screenshot('shot.png')
#
# Not emulated: sprites, blitter line mode, audio output (Paula registers are kept), the disk hardware itself
# (games' loaders are trapped instead), extra memory beyond 512 KB of chip.
import os, struct, sys, zlib, ctypes

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.join(HERE, '..')
CHIP = 0x80000
FAST_BASE = 0x200000   # fast memory: programs under AmigaOS (emu/amigaos.py) run here
FAST_SIZE = 0x800000
CYCLES_PER_LINE = 454       # 7.09 MHz, 64 microseconds a line
LINES = 313

REGS = ['d%d' % i for i in range(8)] + ['a%d' % i for i in range(8)]
REG_IDS = dict((r, i) for i, r in enumerate(REGS + ['pc', 'sr', 'sp', 'usp', 'isp']))

_lib = ctypes.CDLL(os.path.join(KIT, 'native', 'libmachine.dylib' if sys.platform == 'darwin' else 'libmachine.so'))
IO_READ = ctypes.CFUNCTYPE(ctypes.c_uint, ctypes.c_uint, ctypes.c_int)
IO_WRITE = ctypes.CFUNCTYPE(None, ctypes.c_uint, ctypes.c_uint, ctypes.c_int)
TRAP = ctypes.CFUNCTYPE(None, ctypes.c_uint)
_lib.machine_memory.restype = ctypes.POINTER(ctypes.c_uint8)
_lib.machine_fast.restype = ctypes.POINTER(ctypes.c_uint8)
_lib.machine_coverage.restype = ctypes.POINTER(ctypes.c_uint8)
_lib.machine_counts.restype = ctypes.POINTER(ctypes.c_uint32)


class Access(ctypes.Structure):
    _fields_ = [('pc', ctypes.c_uint32), ('addr', ctypes.c_uint32), ('size', ctypes.c_uint8), ('write', ctypes.c_uint8)]


_lib.machine_watch_log.restype = ctypes.POINTER(Access)
_lib.m68k_get_reg.restype = ctypes.c_uint
_lib.m68k_get_reg.argtypes = [ctypes.c_void_p, ctypes.c_int]
_lib.m68k_set_reg.argtypes = [ctypes.c_int, ctypes.c_uint]
_lib.m68k_execute.argtypes = [ctypes.c_int]
_lib.m68k_execute.restype = ctypes.c_int
_lib.m68k_disassemble.argtypes = [ctypes.c_char_p, ctypes.c_uint, ctypes.c_uint]
_lib.m68k_context_size.restype = ctypes.c_uint
_lib.m68k_get_context.argtypes = [ctypes.c_void_p]
_lib.m68k_set_context.argtypes = [ctypes.c_void_p]


class Sprite:
    """One hardware sprite's DMA state through a frame: fetching its position ('pos'), waiting for its first line
    ('wait'), showing ('on', its two data words for this line in data), or done for the frame ('off')."""

    def __init__(self):
        self.state = 'pos'
        self.vstart = self.vstop = self.h = 0
        self.attached = False
        self.data = None


class Amiga:
    def __init__(self, disk=None, log=None):
        """disk: path to an ADF image (or its bytes), for sector loads."""
        self.disk = (open(disk, 'rb').read() if isinstance(disk, str) else disk) or b''
        # Keep the callbacks referenced, or ctypes frees them
        self._cbs = (IO_READ(self._io_read), IO_WRITE(self._io_write), TRAP(self._on_trap))
        _lib.machine_init(*self._cbs)
        self.mem = (ctypes.c_uint8 * CHIP).from_address(ctypes.addressof(_lib.machine_memory().contents))
        self.fast = (ctypes.c_uint8 * FAST_SIZE).from_address(ctypes.addressof(_lib.machine_fast().contents))
        _lib.m68k_pulse_reset()
        self.custom = [0] * 0x100          # word registers by offset / 2
        self.intena = 0
        self.intreq = 0
        self.dmacon = 0
        self.cia = {}
        self.frame = 0
        self.rows = []
        self.sprites = [Sprite() for _ in range(8)]
        self.line_palettes = []
        self.cop_pc, self.cop_wait, self.cop_done = 0, None, True
        self.line = 0
        self.insns = 0
        self.traps = {}                    # address -> function(m), returning True to skip the instruction (rts)
        self.loads = []
        self.log = log or (lambda m: None)
        self.joy = 0                       # JOY1DAT
        self.fire = False
        # A game that drives the disk hardware itself (motor, steps, ready) around a read the profile answers sees a
        # drive that is ready and at track 0 when this is True
        self.drive_ready = False
        self.mouse_button = False
        self.key_code = 0
        self.palette = [0] * 32
        self.last_screen = None

    # ---- registers and memory ----

    def reg(self, name, value=None):
        rid = REG_IDS[name]
        if value is None:
            return _lib.m68k_get_reg(None, rid)
        _lib.m68k_set_reg(rid, value & 0xffffffff)

    def _region(self, addr):
        """The memory holding addr and the offset into it: chip from 0, fast from FAST_BASE."""
        if FAST_BASE <= addr < FAST_BASE + FAST_SIZE:
            return self.fast, addr - FAST_BASE
        return self.mem, addr

    def read(self, addr, n):
        m, o = self._region(addr)
        return bytes(m[o:o + n])

    def write(self, addr, data):
        m, o = self._region(addr)
        m[o:o + len(data)] = bytes(data)

    def word(self, addr):
        return struct.unpack('>H', self.read(addr, 2))[0]

    def long(self, addr):
        return struct.unpack('>I', self.read(addr, 4))[0]

    def coverage(self):
        """Addresses of every instruction executed since the last clear_coverage()."""
        cov = (ctypes.c_uint8 * (CHIP // 2)).from_address(ctypes.addressof(_lib.machine_coverage().contents))
        data = bytes(cov)
        return [i * 2 for i in range(len(data)) if data[i]]

    def counts(self):
        """Executions per instruction address since the last clear_coverage(), as {address: count}."""
        arr = (ctypes.c_uint32 * (CHIP // 2)).from_address(ctypes.addressof(_lib.machine_counts().contents))
        return {i * 2: n for i, n in enumerate(arr) if n}

    def watch(self, lo, hi):
        """Log every access to [lo, hi) from now on (one range at a time; watch(0, 0) stops)."""
        _lib.machine_watch(lo, hi)

    def accesses(self, clear=True):
        """The accesses logged since watch() or the last call: [(pc, address, size, is_write)]."""
        n = _lib.machine_watch_count()
        log = _lib.machine_watch_log()
        out = [(log[i].pc, log[i].addr, log[i].size, bool(log[i].write)) for i in range(n)]
        if clear:
            _lib.machine_watch_clear()
        return out

    def clear_coverage(self):
        _lib.machine_clear_coverage()

    def disassemble(self, pc):
        buf = ctypes.create_string_buffer(256)
        n = _lib.m68k_disassemble(buf, pc, 1)
        return n, buf.value.decode()

    def push(self, value):
        sp = self.reg('a7') - 4
        self.write(sp, struct.pack('>I', value))
        self.reg('a7', sp)

    def pop(self):
        sp = self.reg('a7')
        v = self.long(sp)
        self.reg('a7', sp + 4)
        return v

    # ---- custom chips ----

    def _beam(self):
        return self.line

    def _io_read(self, addr, size):
        if addr >= 0xdff000:
            return self._custom_read(addr - 0xdff000, size)
        return self._cia_read(addr - 0xbe0000, size)

    def _io_write(self, addr, value, size):
        if addr >= 0xdff000:
            self._custom_write(addr - 0xdff000, size, value)
        else:
            self._cia_write(addr - 0xbe0000, size, value)

    def _custom_read(self, offset, size):
        r = offset & 0xffe
        if r == 0x002:   # DMACONR: blitter never busy
            v = self.dmacon & 0x3ff
        elif r == 0x004:  # VPOSR
            v = (self._beam() >> 8) & 1
        elif r == 0x006:  # VHPOSR
            v = (self._beam() & 0xff) << 8
        elif r == 0x00a:  # JOY0DAT (mouse)
            v = 0
        elif r == 0x00c:  # JOY1DAT
            v = self.joy
        elif r == 0x016:  # POTGOR: buttons up
            v = 0xff00
        elif r == 0x01c:  # INTENAR
            v = self.intena
        elif r == 0x01e:  # INTREQR
            v = self.intreq
        else:
            v = self.custom[r >> 1]
        if size == 1:
            return (v >> 8) & 0xff if not (offset & 1) else v & 0xff
        return v

    def _custom_write(self, offset, size, value):
        r = offset & 0xffe
        if size == 1:
            value = (value << 8) | value
        value &= 0xffff
        if r == 0x096:
            self.dmacon = self._setclr(self.dmacon, value)
        elif r == 0x09a:
            self.intena = self._setclr(self.intena, value)
            self._update_irq()
        elif r == 0x09c:
            self.intreq = self._setclr(self.intreq, value)
            self._update_irq()
        elif r == 0x088:
            self._copper_restart(self.custom[0x80 >> 1], self.custom[0x82 >> 1])
        elif r == 0x08a:
            self._copper_restart(self.custom[0x84 >> 1], self.custom[0x86 >> 1])
        else:
            self.custom[r >> 1] = value
            if r == 0x058:
                self.blit()
            elif 0x180 <= r < 0x1c0:
                self.palette[(r - 0x180) >> 1] = value & 0xfff

    @staticmethod
    def _setclr(reg, value):
        return reg | (value & 0x7fff) if value & 0x8000 else reg & ~value

    def _cia_read(self, offset, size):
        """CIA-A answers when address bit 12 is low (odd bytes, $bfe001), CIA-B when bit 13 is low (even bytes,
        $bfd000). The register is address bits 8 to 11."""
        addr = 0xbe0000 + offset
        reg = (addr >> 8) & 0xf
        if not addr & 0x1000:                 # CIA-A
            if reg == 0x0:                    # PRA: fire buttons (active low), disk signals high
                v = 0xff
                if self.fire:
                    v &= ~0x80
                if self.mouse_button:
                    v &= ~0x40
                if self.drive_ready:          # /RDY and /TK0 low: a drive spun up, its head at track 0
                    v &= ~0x30
                return v
            if reg == 0xd:                    # ICR: nothing pending
                return 0
            if reg == 0xc:                    # SDR: keyboard data
                return self.key_code
            return self.cia.get(('a', reg), 0xff)
        if not addr & 0x2000:                 # CIA-B
            return self.cia.get(('b', reg), 0xff)
        return 0xff

    def _cia_write(self, offset, size, value):
        addr = 0xbe0000 + offset
        reg = (addr >> 8) & 0xf
        if not addr & 0x1000:
            self.cia[('a', reg)] = value
        elif not addr & 0x2000:
            self.cia[('b', reg)] = value

    # ---- blitter (area mode) ----

    def blit(self):
        c = self.custom
        con0, con1 = c[0x40 >> 1], c[0x42 >> 1]
        if con1 & 1:
            self.log('line mode blit at pc $%x (not emulated)' % self.reg('pc'))
            return
        size = c[0x58 >> 1]
        h = size >> 6 or 1024
        w = size & 0x3f or 64
        ptr = lambda i: ((c[(0x48 + i * 4) >> 1] << 16) | c[(0x4a + i * 4) >> 1]) & 0x7fffe   # C, B, A, D
        cpt, bpt, apt, dpt = ptr(0), ptr(1), ptr(2), ptr(3)
        mod = lambda off: c[off >> 1] - 0x10000 if c[off >> 1] & 0x8000 else c[off >> 1]
        cmod, bmod, amod, dmod = mod(0x60), mod(0x62), mod(0x64), mod(0x66)
        use = con0 >> 8
        minterm = con0 & 0xff
        ashift = con0 >> 12
        bshift = con1 >> 12
        desc = bool(con1 & 2)
        afwm, alwm = c[0x44 >> 1], c[0x46 >> 1]
        adat, bdat, cdat = c[0x74 >> 1], c[0x72 >> 1], c[0x70 >> 1]
        step = -2 if desc else 2
        mem = self.mem
        rd = lambda a: (mem[a & 0x7ffff] << 8) | mem[(a + 1) & 0x7ffff]
        aprev = bprev = 0
        fill = (con1 >> 3) & 3
        for y in range(h):
            fc = (con1 >> 2) & 1
            for x in range(w):
                if use & 8:
                    adat = rd(apt); apt += step
                if use & 4:
                    bdat = rd(bpt); bpt += step
                if use & 2:
                    cdat = rd(cpt); cpt += step
                a = adat
                if x == 0:
                    a &= afwm
                if x == w - 1:
                    a &= alwm
                if desc:
                    ash = ((a << 16 | aprev) >> (16 - ashift)) & 0xffff if ashift else a
                    bsh = ((bdat << 16 | bprev) >> (16 - bshift)) & 0xffff if bshift else bdat
                else:
                    ash = ((aprev << 16 | a) >> ashift) & 0xffff
                    bsh = ((bprev << 16 | bdat) >> bshift) & 0xffff
                aprev, bprev = a, bdat
                d = 0
                for bit in range(8):
                    if minterm & (1 << bit):
                        d |= (ash if bit & 4 else ~ash) & (bsh if bit & 2 else ~bsh) & (cdat if bit & 1 else ~cdat)
                d &= 0xffff
                if fill:
                    out = 0
                    for b in (range(16) if not desc else range(16)):
                        bitv = (d >> b) & 1
                        if fill == 1:      # inclusive
                            fc ^= bitv
                            out |= ((fc | bitv) & 1) << b
                        else:              # exclusive
                            fc ^= bitv
                            out |= (fc & 1) << b
                    d = out
                if use & 1:
                    mem[dpt & 0x7ffff] = d >> 8
                    mem[(dpt + 1) & 0x7ffff] = d & 0xff
                    dpt += step
            if use & 8: apt += amod * (-1 if desc else 1)
            if use & 4: bpt += bmod * (-1 if desc else 1)
            if use & 2: cpt += cmod * (-1 if desc else 1)
            if use & 1: dpt += dmod * (-1 if desc else 1)
        # The pointers are left where the blit ended, as the hardware leaves them: a run of blits can set the
        # destination once and go on from it
        for i, p in enumerate((cpt, bpt, apt, dpt)):
            reg = (0x48 + i * 4) >> 1
            c[reg], c[reg + 1] = (p >> 16) & 0x7, p & 0xffff
        self.intreq |= 0x40
        self._update_irq()

    # ---- running ----

    def load_image(self, addr, data):
        """Place bytes in chip memory."""
        self.write(addr, data)

    def start(self, pc, sr=0x2000, sp=0x7fff0, **regs):
        """Start the CPU at pc in supervisor mode with interrupts open (as games run after taking over the
        machine), with any registers given, such as d0=0x7c000."""
        self.reg('sr', sr)
        self.reg('a7', sp)
        for r, v in regs.items():
            self.reg(r, v)
        self.reg('pc', pc)

    def serve_sector_loader(self, addr, sector='d1', count='d2', dest='a0', result='d0'):
        """Trap a game's sector loader at addr: copy `count` 512-byte sectors from `sector` of the disk image to
        `dest` (register names), set `result` to 0 for success, and return to the caller."""
        def load(m):
            first, n, to = self.reg(sector) & 0xffff, self.reg(count) & 0xffff, self.reg(dest)
            self.write(to, self.disk[first * 512:(first + n) * 512])
            self.loads.append((self.frame, first, n, to))
            self.log('load sectors %d-%d to $%x' % (first, first + n - 1, to))
            self.reg(result, 0)
            return True
        self.trap(addr, load)

    def replace(self, addr, fn):
        """Replace the routine at addr with fn(m), a Python version, returning as rts."""
        self.trap(addr, lambda m: (fn(m), True)[1])

    def trap(self, addr, fn):
        """Call fn(m) before the instruction at addr runs. If it returns True, return from the routine there
        (pop the PC, as rts)."""
        self.traps[addr] = fn
        _lib.machine_set_trap(addr, 1)

    def _on_trap(self, pc):
        fn = self.traps.get(pc)
        if fn and fn(self):
            self.reg('pc', self.pop())

    def _update_irq(self):
        """Raise the CPU's interrupt line to the highest enabled, requested level."""
        level = 0
        if self.intena & 0x4000:
            active = self.intena & self.intreq & 0x3fff
            for lvl, bits in ((6, 0x2000), (5, 0x1800), (4, 0x0780), (3, 0x0070), (2, 0x0008), (1, 0x0007)):
                if active & bits:
                    level = lvl
                    break
        _lib.m68k_set_irq(level)

    def run_frames(self, n=1):
        for _ in range(n):
            self.rows = []
            self.line_palettes = []
            self.sprites = [Sprite() for _ in range(8)]
            self._copper_restart(self.custom[0x80 >> 1], self.custom[0x82 >> 1])
            for self.line in range(LINES):
                if self.line == 0:
                    # Vertical blank
                    self.intreq |= 0x20
                    self._update_irq()
                self._copper(start=True)
                _lib.m68k_execute(CYCLES_PER_LINE)
                self._draw_line()
                self._copper(start=False)
            self.frame += 1
            self.last_screen = self.rows

    # ---- save states ----

    STATE_FIELDS = ('custom', 'intena', 'intreq', 'dmacon', 'cia', 'frame', 'palette', 'joy', 'fire',
                    'mouse_button', 'key_code', 'cop_pc', 'cop_wait', 'cop_done', 'loads')

    def save_state(self, path):
        """Save the whole machine: CPU context, chip memory, chips and copper."""
        import pickle
        state = {k: getattr(self, k) for k in self.STATE_FIELDS}
        # Registers rather than Musashi's context block, which holds pointers valid only in this process
        state['cpu'] = {r: self.reg(r) for r in REGS + ['pc', 'sr', 'usp', 'isp']}
        state['mem'] = self.read(0, CHIP)
        os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
        pickle.dump(state, open(path, 'wb'))

    def load_state(self, path):
        import pickle
        state = pickle.load(open(path, 'rb'))
        for k in self.STATE_FIELDS:
            setattr(self, k, state[k])
        self.write(0, state['mem'])
        cpu = state['cpu']
        # Stack pointers first, then SR (which picks the active one), then the rest
        self.reg('usp', cpu['usp'])
        self.reg('isp', cpu['isp'])
        self.reg('sr', cpu['sr'])
        for r in REGS:
            self.reg(r, cpu[r])
        self.reg('pc', cpu['pc'])
        self._update_irq()

    # ---- copper ----

    def _copper_restart(self, hi, lo):
        self.cop_pc = ((hi << 16) | lo) & 0x7fffe
        self.cop_wait = None
        self.cop_done = False

    def _copper(self, start):
        """Run the copper as far as the beam allows: at the start of a line, waits for this line at its very
        beginning are passed; at the end, every wait for this line or earlier is."""
        if not self.dmacon & 0x200 or not self.dmacon & 0x80:
            return
        v = self.line & 0xff
        mem = self.mem
        for _ in range(512):
            if self.cop_done:
                return
            if self.cop_wait is not None:
                vp, hp, vmask = self.cop_wait
                vb = v & vmask
                if vb < vp or (vb == vp and start and hp > 0x10):
                    return
                self.cop_wait = None
            pc = self.cop_pc
            w1 = (mem[pc & 0x7ffff] << 8) | mem[(pc + 1) & 0x7ffff]
            w2 = (mem[(pc + 2) & 0x7ffff] << 8) | mem[(pc + 3) & 0x7ffff]
            self.cop_pc = (pc + 4) & 0x7fffe
            if not w1 & 1:
                r = w1 & 0x1fe
                if r == 0x88:
                    self._copper_restart(self.custom[0x80 >> 1], self.custom[0x82 >> 1])
                elif r == 0x8a:
                    self._copper_restart(self.custom[0x84 >> 1], self.custom[0x86 >> 1])
                else:
                    self._custom_write(r, 2, w2)
            elif w1 == 0xffff and w2 == 0xfffe:
                self.cop_done = True
            else:
                vmask = 0x80 | ((w2 >> 8) & 0x7f)
                vp = (w1 >> 8) & vmask
                hp = w1 & 0xfe
                if not w2 & 1:
                    self.cop_wait = (vp, hp, vmask)
                else:
                    # SKIP: jump over the next instruction if the beam is already past the position
                    if (v & vmask) > vp or ((v & vmask) == vp and not start):
                        self.cop_pc = (self.cop_pc + 4) & 0x7fffe

    # ---- display ----

    def _sprite_dma(self):
        """The sprites' DMA for this line, as the hardware does it: from the end of vertical blank each sprite fetches
        its position and control words from its SPRxPT, waits for its first line, fetches two data words a line
        until its last line, and there fetches the next position and control words (two zero words end it for the
        frame). The pointers advance in the custom registers, so a copper that moves them is followed."""
        c = self.custom
        line = self.line
        mem = self.mem
        for i, sp in enumerate(self.sprites):
            sp.data = None
            if sp.state == 'off' or line < 0x19:
                continue
            reg = (0x120 + i * 4) >> 1
            ptr = ((c[reg] << 16) | c[reg + 1]) & 0x7fffe
            if sp.state == 'on' and line == sp.vstop:
                sp.state = 'pos'
            if sp.state == 'pos':
                pos = (mem[ptr] << 8) | mem[ptr + 1]
                ctl = (mem[ptr + 2] << 8) | mem[ptr + 3]
                ptr += 4
                if pos == 0 and ctl == 0:
                    sp.state = 'off'
                else:
                    sp.vstart = ((ctl & 4) << 6) | (pos >> 8)
                    sp.vstop = ((ctl & 2) << 7) | (ctl >> 8)
                    sp.h = ((pos & 0xff) << 1) | (ctl & 1)
                    sp.attached = bool(ctl & 0x80)
                    sp.state = 'wait'
            elif sp.state == 'wait' and line >= sp.vstart and line < sp.vstop:
                sp.state = 'on'
            if sp.state == 'on':
                sp.data = ((mem[ptr] << 8) | mem[ptr + 1], (mem[ptr + 2] << 8) | mem[ptr + 3])
                ptr += 4
            ptr &= 0x7fffe
            c[reg], c[reg + 1] = ptr >> 16, ptr & 0xffff

    def _sprite_pixel(self, h):
        """The sprite showing at beam position h (lores) on this line: (colour index, pair), or None. The lowest
        numbered sprite is in front; an odd sprite attached to its even partner makes one 15-colour sprite."""
        sps = self.sprites
        for pair in range(4):
            even, odd = sps[pair * 2], sps[pair * 2 + 1]
            ve = vo = 0
            for sp, which in ((even, 0), (odd, 1)):
                if sp.data is None or not 0 <= h - sp.h < 16:
                    continue
                bit = 15 - (h - sp.h)
                v = ((sp.data[0] >> bit) & 1) | (((sp.data[1] >> bit) & 1) << 1)
                if which:
                    vo = v
                else:
                    ve = v
            if odd.attached and (ve or vo):
                return 16 + (ve | (vo << 2)), pair
            if ve:
                return 16 + pair * 4 + ve, pair
            if vo:
                return 16 + pair * 4 + vo, pair
        return None

    def _draw_line(self):
        """Draw the current beam line into self.rows (lines $2c to $12b, the visible PAL area), fetching
        bitplanes from the BPLxPT registers and advancing them, as the hardware does: one playfield, or two (dual
        playfield: the odd planes one, the even planes the other, in front of it or behind as BPLCON2 says), and
        the sprites over or under them by BPLCON2's priorities."""
        c = self.custom
        line = self.line
        if self.dmacon & 0x220 == 0x220:
            self._sprite_dma()
        else:
            for sp in self.sprites:
                sp.data = None
        con0 = c[0x100 >> 1]
        planes = (con0 >> 12) & 7
        hires = con0 & 0x8000
        diwstrt = c[0x8e >> 1] or 0x2c81
        diwstop = c[0x90 >> 1] or 0x2cc1
        vstart = diwstrt >> 8
        vstop = (diwstop >> 8) | (0 if diwstop & 0x8000 else 0x100)
        visible = 0x2c <= line < 0x2c + 256
        if visible:
            self.line_palettes.append(tuple(self.palette))
        row = bytearray(320 * 3) if visible else None
        sprites_on = visible and any(sp.data is not None for sp in self.sprites)
        fetched = None
        words = 0
        if vstart <= line < vstop and planes and self.dmacon & 0x300 == 0x300:
            ddfstrt = c[0x92 >> 1] & 0xfc
            ddfstop = c[0x94 >> 1] & 0xfc
            step = 4 if hires else 8
            words = ((ddfstop - ddfstrt) // step + 1) * (2 if hires else 1)
            mem = self.mem
            fetched = []
            for p in range(planes):
                ptr = ((c[(0xe0 + p * 4) >> 1] << 16) | c[(0xe2 + p * 4) >> 1]) & 0x7fffe
                fetched.append(bytes(mem[ptr:ptr + words * 2]))
                mod = c[(0x108 if p % 2 == 0 else 0x10a) >> 1]
                if mod & 0x8000:
                    mod -= 0x10000
                ptr = (ptr + words * 2 + mod) & 0x7fffe
                c[(0xe0 + p * 4) >> 1], c[(0xe2 + p * 4) >> 1] = ptr >> 16, ptr & 0xffff
        if visible and (fetched is not None or sprites_on):
            pal = self.palette
            scroll = c[0x102 >> 1]
            con2 = c[0x104 >> 1]
            dual = bool(con0 & 0x400) and fetched is not None
            pf1p, pf2p, pf2pri = con2 & 7, (con2 >> 3) & 7, bool(con2 & 0x40)
            ddfstrt = c[0x92 >> 1] & 0xfc
            first = ddfstrt * 2 + 17               # beam position of the first fetched pixel (lores)
            hstart, hstop = diwstrt & 0xff, (diwstop & 0xff) | 0x100
            nbits = words * 16
            nplanes = len(fetched) if fetched is not None else 0
            for x in range(320):
                h = 0x81 + x
                inside = hstart <= h < hstop
                ci = 0
                if inside:
                    for p in range(nplanes):
                        sh = (scroll >> 4) & 15 if p & 1 else scroll & 15
                        bit = (h - first - sh) * (2 if hires else 1)
                        if 0 <= bit < nbits and (fetched[p][bit >> 3] >> (7 - (bit & 7))) & 1:
                            ci |= 1 << p
                # The playfields at this pixel, front first: (colour index, priority code) where shown
                if dual:
                    i1 = (ci & 1) | ((ci >> 1) & 2) | ((ci >> 2) & 4)          # planes 1, 3, 5
                    i2 = ((ci >> 1) & 1) | ((ci >> 2) & 2) | ((ci >> 3) & 4)   # planes 2, 4, 6
                    layers = [(i2 + 8, pf2p) if i2 else None, (i1, pf1p) if i1 else None]
                    if not pf2pri:
                        layers.reverse()
                    layers = [l for l in layers if l]
                else:
                    layers = [(ci & 31, pf2p)] if ci else []
                spr = self._sprite_pixel(h) if sprites_on and inside else None
                index = 0
                if spr:
                    sc, pair = spr
                    index = sc
                    for li, code in layers:
                        if pair >= code:               # this playfield is in front of the sprite's pair
                            index = li
                            break
                elif layers:
                    index = layers[0][0]
                col = pal[index & 31]
                row[x * 3:x * 3 + 3] = bytes((((col >> 8) & 15) * 17, ((col >> 4) & 15) * 17, (col & 15) * 17))
        if visible:
            self.rows.append(bytes(row))

    def screenshot(self, path):
        rows = self.last_screen or []
        h = len(rows)
        raw = b''.join(b'\x00' + r for r in rows)
        def chunk(t, d):
            return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 320, h, 8, 2, 0, 0, 0))
                               + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))
