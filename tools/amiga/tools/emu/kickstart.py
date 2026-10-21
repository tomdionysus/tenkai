"""The machine running a real Kickstart ROM, so programs that need AmigaOS (dos.library files, intuition screens,
the console) run as on an A500: the ROM at $F80000 with its reset overlay, 512 KB chip and 512 KB slow memory,
both CIAs (timers, time of day, interrupts, keyboard), the mouse, and up to four floppy drives. The drives are not
emulated at the MFM level: trackdisk.device's Open and BeginIO (found in the ROM by its resident tag) are trapped
and its requests answered from ADF images, as Wreckers' trackloader was served. Swapping a disk is changing the
image behind a drive.

    m = Kickstart('Kickstart 1.3.rom', drives=['disk1.adf', 'disk2.adf'])
    m.run_frames(500)                 # boots from DF0
    m.type_text('2\\n')               # the keyboard
    m.click(160, 100)                 # the mouse (screen coordinates, lores)
    m.screenshot('shot.png')
"""
import ctypes
import os
import struct
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import amiga as amiga_module  # noqa: E402
from amiga import Amiga, _lib, LINES, CYCLES_PER_LINE  # noqa: E402
from cia import Cia  # noqa: E402

_lib.machine_rom.restype = ctypes.POINTER(ctypes.c_uint8)
_lib.machine_slow.restype = ctypes.POINTER(ctypes.c_uint8)

ROM_SIZE = 0x80000
ECLOCKS_PER_LINE = 709379 / 15625

# Amiga raw key codes for typing
KEYS = {'`': 0x00, '1': 0x01, '2': 0x02, '3': 0x03, '4': 0x04, '5': 0x05, '6': 0x06, '7': 0x07, '8': 0x08, '9': 0x09,
        '0': 0x0a, '-': 0x0b, '=': 0x0c, 'q': 0x10, 'w': 0x11, 'e': 0x12, 'r': 0x13, 't': 0x14, 'y': 0x15, 'u': 0x16,
        'i': 0x17, 'o': 0x18, 'p': 0x19, 'a': 0x20, 's': 0x21, 'd': 0x22, 'f': 0x23, 'g': 0x24, 'h': 0x25, 'j': 0x26,
        'k': 0x27, 'l': 0x28, 'z': 0x31, 'x': 0x32, 'c': 0x33, 'v': 0x34, 'b': 0x35, 'n': 0x36, 'm': 0x37, ',': 0x38,
        '.': 0x39, '/': 0x3a, ' ': 0x40, '\b': 0x41, '\t': 0x42, '\n': 0x44, '\x1b': 0x45, 'del': 0x46,
        'up': 0x4c, 'down': 0x4d, 'right': 0x4e, 'left': 0x4f, 'f1': 0x50, 'f2': 0x51, 'f3': 0x52, 'f4': 0x53,
        'f5': 0x54, 'f6': 0x55, 'f7': 0x56, 'f8': 0x57, 'f9': 0x58, 'f10': 0x59, 'shift': 0x60}


class FloppyImages:
    """The ADF images behind the four drives (None: empty), held in memory (writes stay there)."""

    def __init__(self, paths):
        self.images = [None] * 4
        self.changes = [0] * 4
        for i, p in enumerate(paths[:4]):
            self.insert(i, p)

    def insert(self, unit, path):
        self.images[unit] = bytearray(open(path, 'rb').read()) if path else None
        self.changes[unit] += 1


class Trackdisk:
    """trackdisk.device's Open and BeginIO answered from the floppy images."""

    CMD_READ, CMD_WRITE, CMD_UPDATE, CMD_CLEAR = 2, 3, 4, 5
    TD_MOTOR, TD_SEEK, TD_FORMAT, TD_REMOVE, TD_CHANGENUM, TD_CHANGESTATE, TD_PROTSTATUS = 9, 10, 11, 12, 13, 14, 15
    TD_GETDRIVETYPE, TD_GETNUMTRACKS, TD_ADDCHANGEINT, TD_REMCHANGEINT = 18, 19, 20, 21
    IOF_QUICK = 1
    UNIT_TAG = 0xfffe00          # fake unit pointers (in the ROM's space): UNIT_TAG + unit * 16

    def __init__(self, machine, floppies):
        self.m = machine
        self.floppies = floppies
        self.motor = [0] * 4
        self.change_ints = []

        self.installed = False

    def install(self):
        """Once trackdisk.device is in exec's device list, traps its Open (-6) and BeginIO (-30) entries (the
        jump table's JMP targets). Called each line until it is there; whether it is now."""
        m = self.m
        sysbase = m.long(4)
        # ExecBase lives in chip memory, or in slow memory when there is some
        if not (0x400 <= sysbase < 0x80000 or 0xc00000 <= sysbase < 0xc80000):
            return False
        node = m.long(sysbase + 350)          # DeviceList.lh_Head
        for _ in range(64):
            if not node or node >= 0x1000000:
                return False
            succ = m.long(node)
            if not succ:
                return False
            name = m.long(node + 10)
            if name and m.mem_read(name, 16) == b'trackdisk.device':
                open_at = m.long(node - 6 + 2)
                begin_at = m.long(node - 30 + 2)
                m.trap(open_at, self.open)
                m.trap(begin_at, self.begin_io)
                m.log('trackdisk.device at $%x: Open $%x, BeginIO $%x' % (node, open_at, begin_at))
                self.installed = True
                return True
            node = succ
        return False

    def open(self, m):
        io, unit = m.reg('a1'), m.reg('d0') & 0xff
        if unit < 4 and self.floppies.images[unit] is not None or unit == 0:
            m.write(io + 24, struct.pack('>I', self.UNIT_TAG + unit * 16))
            m.write(io + 31, b'\x00')
            dev = m.reg('a6')
            m.write(dev + 32, struct.pack('>H', (m.word(dev + 32) + 1) & 0xffff))
        else:
            m.write(io + 31, bytes([32]))      # TDERR_BadUnitNum
        return True

    def begin_io(self, m):
        io = m.reg('a1')
        unit = (m.long(io + 24) - self.UNIT_TAG) // 16
        command = m.word(io + 28) & 0x7fff
        flags = m.mem_read(io + 30, 1)[0]
        length, data, offset = m.long(io + 36), m.long(io + 40), m.long(io + 44)
        image = self.floppies.images[unit] if 0 <= unit < 4 else None
        error, actual = 0, 0
        if command == self.CMD_READ:
            if image is None:
                error = 29                        # TDERR_DiskChanged
            else:
                m.mem_write(data, bytes(image[offset:offset + length]))
                actual = length
        elif command in (self.CMD_WRITE, self.TD_FORMAT):
            if image is None:
                error = 29
            else:
                image[offset:offset + length] = m.mem_read(data, length)
                actual = length
        elif command == self.TD_MOTOR:
            actual = self.motor[unit]
            self.motor[unit] = length
        elif command == self.TD_CHANGENUM:
            actual = self.floppies.changes[unit]
        elif command == self.TD_CHANGESTATE:
            actual = 0 if image is not None else 1
        elif command == self.TD_PROTSTATUS:
            actual = 0
        elif command == self.TD_GETDRIVETYPE:
            actual = 1
        elif command == self.TD_GETNUMTRACKS:
            actual = 160
        elif command == self.TD_ADDCHANGEINT:
            # Kept, never replied until removed: called on each disk change
            self.change_ints.append((io, data))
            m.mem_write(io + 30, bytes([flags & ~self.IOF_QUICK]))
            return True
        elif command == self.TD_REMCHANGEINT:
            self.change_ints = [c for c in self.change_ints if c[1] != data]
        m.write(io + 31, bytes([error]))
        m.write(io + 32, struct.pack('>I', actual))
        if flags & self.IOF_QUICK:
            return True
        # Not quick: reply through exec's ReplyMsg, which returns to BeginIO's caller
        sysbase = m.long(4)
        m.reg('a1', io)
        m.reg('a6', sysbase)
        m.reg('pc', sysbase - 378)
        return False


class Kickstart(Amiga):
    def __init__(self, rom, drives=(), log=None):
        super().__init__(log=log)
        data = open(rom, 'rb').read()
        rom_mem = (ctypes.c_uint8 * ROM_SIZE).from_address(ctypes.addressof(_lib.machine_rom().contents))
        image = data * (ROM_SIZE // len(data))
        rom_mem[:] = image[:ROM_SIZE]
        self.rom = bytes(image[:ROM_SIZE])
        self.slow = (ctypes.c_uint8 * 0x80000).from_address(ctypes.addressof(_lib.machine_slow().contents))
        _lib.machine_rom_enable(1, 1)
        self.floppies = FloppyImages(list(drives))
        self.trackdisk = Trackdisk(self, self.floppies)
        self.ciaa = Cia('a', port_a=self._port_a, interrupt=lambda: self._cia_interrupt(0x0008))
        self.ciab = Cia('b', interrupt=lambda: self._cia_interrupt(0x2000))
        self.mouse_x = self.mouse_y = 0
        self.right_button = False
        self.keys = []                     # raw codes waiting to be sent
        self.key_wait = 0
        # Drawing the picture is the slow part: only frames with drawing on make a picture (screenshot needs one)
        self.drawing = False
        _lib.m68k_pulse_reset()

    # ---- the ROM

    def find_resident(self, name):
        """The ROM address of the resident tag whose name is `name`, or None."""
        base = 0xf80000
        rom = self.rom
        for o in range(0, len(rom) - 26, 2):
            if rom[o:o + 2] != b'\x4a\xfc':
                continue
            if struct.unpack('>I', rom[o + 2:o + 6])[0] != base + o:
                continue
            p = struct.unpack('>I', rom[o + 14:o + 18])[0]
            if base <= p < base + len(rom) and rom[p - base:p - base + len(name)] == name:
                return base + o
        return None

    def resident_vectors(self, tag):
        """An auto-initialising resident's function vectors (Open, Close, Expunge, Null, then its own)."""
        rom, base = self.rom, 0xf80000
        o = tag - base
        flags = rom[o + 10]
        init = struct.unpack('>I', rom[o + 22:o + 26])[0]
        assert flags & 0x80, 'not auto-initialising'
        vec = struct.unpack('>I', rom[init - base + 4:init - base + 8])[0] - base
        out = []
        if struct.unpack('>H', rom[vec:vec + 2])[0] == 0xffff:
            p = vec + 2
            while True:
                w = struct.unpack('>h', rom[p:p + 2])[0]
                if w == -1:
                    break
                out.append(base + vec + w)
                p += 2
        else:
            p = vec
            while True:
                v = struct.unpack('>I', rom[p:p + 4])[0]
                if v == 0xffffffff:
                    break
                out.append(v)
                p += 4
        return out

    # ---- memory anywhere (chip, slow, fast)

    def mem_read(self, addr, n):
        out = bytearray()
        for a in range(addr, addr + n):
            a &= 0xffffff
            if a < 0x80000:
                out.append(self.mem[a])
            elif 0xc00000 <= a < 0xc80000:
                out.append(self.slow[a - 0xc00000])
            elif 0x200000 <= a < 0xa00000:
                out.append(self.fast[a - 0x200000])
            elif a >= 0xf80000:
                out.append(self.rom[a - 0xf80000])
            else:
                out.append(0)
        return bytes(out)

    def mem_write(self, addr, data):
        addr &= 0xffffff
        if addr + len(data) <= 0x80000:
            self.mem[addr:addr + len(data)] = bytes(data)
            return
        if 0xc00000 <= addr and addr + len(data) <= 0xc80000:
            self.slow[addr - 0xc00000:addr - 0xc00000 + len(data)] = bytes(data)
            return
        for i, b in enumerate(data):
            a = addr + i
            if a < 0x80000:
                self.mem[a] = b
            elif 0xc00000 <= a < 0xc80000:
                self.slow[a - 0xc00000] = b
            elif 0x200000 <= a < 0xa00000:
                self.fast[a - 0x200000] = b

    def write(self, addr, data):
        self.mem_write(addr, data)

    def read(self, addr, n):
        return self.mem_read(addr, n)

    def word(self, addr):
        return struct.unpack('>H', self.mem_read(addr, 2))[0]

    def long(self, addr):
        return struct.unpack('>I', self.mem_read(addr, 4))[0]

    # ---- the CIAs and the ports

    def _port_a(self):
        """CIA-A port A: /FIR1 /FIR0 /RDY /TK0 /WPRO /CHNG LED OVL (the drive's lines active low)."""
        v = 0xff
        if self.mouse_button:
            v &= ~0x40
        selected = [u for u in range(4) if not (self.ciab.prb & (0x08 << u))]
        if any(self.floppies.images[u] is not None for u in selected):
            v &= ~0x20                       # ready (a drive is there)
        return v

    def _cia_interrupt(self, bit):
        self.intreq |= bit
        self._update_irq()

    def _cia_read(self, offset, size):
        addr = 0xbe0000 + offset
        reg = (addr >> 8) & 0xf
        if not addr & 0x1000:
            return self.ciaa.read(reg)
        if not addr & 0x2000:
            return self.ciab.read(reg)
        return 0xff

    def _cia_write(self, offset, size, value):
        addr = 0xbe0000 + offset
        reg = (addr >> 8) & 0xf
        if not addr & 0x1000:
            if size == 2:
                value &= 0xff
            self.ciaa.write(reg, value)
            if reg in (0, 2):
                # OVL (port A bit 0, as an output) switches the ROM overlay off
                out = self.ciaa.pra | ~self.ciaa.ddra
                _lib.machine_set_overlay(1 if (out & 1) else 0)
        elif not addr & 0x2000:
            self.ciab.write(reg, (value >> 8) & 0xff if size == 2 else value)

    def _custom_read(self, offset, size):
        r = offset & 0xffe
        if r == 0x00a:                       # JOY0DAT: the mouse counters
            v = ((self.mouse_y & 0xff) << 8) | (self.mouse_x & 0xff)
        elif r == 0x016:                     # POTGOR: right button on bit 10 (active low)
            v = 0xff00 & ~(0x0400 if self.right_button else 0)
        elif r == 0x018:                     # SERDATR: transmit buffer empty
            v = 0x3000
        elif r == 0x01a:                     # DSKBYTR
            v = 0
        else:
            return super()._custom_read(offset, size)
        if size == 1:
            return (v >> 8) & 0xff if not (offset & 1) else v & 0xff
        return v

    # ---- input

    def type_text(self, text):
        for ch in text:
            self.press(ch)

    def press(self, key):
        code = KEYS[key.lower()] if len(key) > 1 else KEYS.get(key.lower())
        if code is None:
            raise KeyError(key)
        shifted = len(key) == 1 and key != key.lower()
        if shifted:
            self.keys.append(KEYS['shift'])
        self.keys += [code, code | 0x80]
        if shifted:
            self.keys.append(KEYS['shift'] | 0x80)

    def move_mouse(self, dx, dy):
        self.mouse_x = (self.mouse_x + dx) & 0xff
        self.mouse_y = (self.mouse_y + dy) & 0xff

    def _send_key(self):
        if self.key_wait > 0:
            self.key_wait -= 1
            return
        if not self.keys:
            return
        code = self.keys.pop(0)
        # Sent with the bits rotated left (bit 7 last) and inverted, as the keyboard does
        byte = (~((code << 1) | (code >> 7))) & 0xff
        self.ciaa.serial_in(byte)
        self.key_wait = 40                   # lines until the next (the handshake takes about one)

    # ---- the frame loop, with the CIAs ticking each line

    def run_frames(self, n=1):
        for _ in range(n):
            self.rows = []
            self.line_palettes = []
            self._copper_restart(self.custom[0x80 >> 1], self.custom[0x82 >> 1])
            self.ciaa.tod_tick()             # CIA-A counts vertical blanks
            for self.line in range(LINES):
                if self.line == 0:
                    self.intreq |= 0x20
                    self._update_irq()
                self._copper(start=True)
                _lib.m68k_execute(CYCLES_PER_LINE)
                if self.drawing:
                    self._draw_line()
                self._copper(start=False)
                self.ciaa.tick(ECLOCKS_PER_LINE)
                self.ciab.tick(ECLOCKS_PER_LINE)
                self.ciab.tod_tick()         # CIA-B counts horizontal syncs
                self._send_key()
            self.frame += 1
            if not self.trackdisk.installed:
                self.trackdisk.install()
            if self.drawing:
                self.last_screen = self.rows

    def picture(self, path):
        """Draws the next frame and saves it."""
        self.drawing = True
        self.run_frames(1)
        self.drawing = False
        self.screenshot(path)
