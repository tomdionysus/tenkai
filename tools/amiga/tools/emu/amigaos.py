"""A small AmigaOS for the machine: enough of exec, dos, graphics and intuition for an OS-friendly program (one
loaded with LoadSeg and started from the CLI, such as compiled C) to run in tools/amiga.py, its library calls
answered in Python.

    from amigaos import AmigaOS
    os_ = AmigaOS(Amiga(), volumes={'DuneII_1': 'build/disks/1'})
    os_.run_program('build/disks/1/DuneII', args='')
    os_.run(frames=500)

How it is laid out:
- Memory: chip from $10000 to $7f000 and fast ($200000 + 8 MB, less the stack) handed out by a first-fit
  allocator (AllocMem, FreeMem, AvailMem; MEMF_CHIP from chip, the rest from fast first). The program's hunks are
  loaded as LoadSeg does (chip hunks in chip), chained as a segment list, relocated, and started with the CLI's
  registers (a0 the arguments, d0 their length), ThisTask a process with a CLI.
- Libraries: each base has a jump table whose every vector is a trap into Python; a call this shim does not
  answer is logged once (library and offset) and returns 0, so the set grows as programs need it.
- Interrupts: level 3 (vertical blank) goes to a dispatcher in memory that calls the servers added with
  AddIntServer, as exec does; SetIntVector sets handlers for the other bits.
- Waiting: Wait, WaitTOF and Delay park the CPU in a spin loop that ends when the frame or signal it waits for
  comes, so interrupts keep running while the program waits.
- dos: files by name on host folders, one per volume (`Volume:path`, case-insensitive), and the current folder
  for names without a volume.

Calls answered are listed in LIBRARIES at the end; anything else is in `unhandled` after a run.
"""
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
sys.path.insert(0, os.path.join(HERE, '..', 'disk'))
import kitpath  # noqa: F401,E402
from amiga import FAST_BASE, FAST_SIZE  # noqa: E402
import hunk as hunkfile  # noqa: E402

MEMF_CHIP = 2
MEMF_FAST = 4
MEMF_CLEAR = 0x10000
MEMF_LARGEST = 0x20000


class Allocator:
    """First-fit allocation from one region of memory, in 8-byte units."""

    def __init__(self, lo, hi):
        self.free = [(lo, hi - lo)]
        self.used = {}

    def alloc(self, size):
        size = (size + 7) & ~7
        for i, (a, n) in enumerate(self.free):
            if n >= size:
                if n == size:
                    del self.free[i]
                else:
                    self.free[i] = (a + size, n - size)
                self.used[a] = size
                return a
        return 0

    def release(self, addr, size=None):
        size = self.used.pop(addr, None) or ((size or 0) + 7) & ~7
        if not size:
            return False
        self.free.append((addr, size))
        self.free.sort()
        merged = []
        for a, n in self.free:
            if merged and merged[-1][0] + merged[-1][1] == a:
                merged[-1] = (merged[-1][0], merged[-1][1] + n)
            else:
                merged.append((a, n))
        self.free = merged
        return True

    def owns(self, addr):
        return addr in self.used

    def available(self, largest=False):
        sizes = [n for a, n in self.free]
        return (max(sizes) if sizes else 0) if largest else sum(sizes)


class Console:
    """The CLI's window, as a file: what the program writes is logged, what it reads comes from `typed`."""

    def __init__(self, log):
        self.log = log
        self.typed = bytearray()

    def read(self, n):
        out = bytes(self.typed[:n])
        del self.typed[:n]
        return out

    def write(self, data):
        self.log('console: %r' % data.decode('latin-1'))

    def tell(self):
        return 0

    def seek(self, *a):
        pass

    def close(self):
        pass


class Library:
    """A library's base in memory and its jump table of traps: handlers by negative offset."""

    def __init__(self, name, base, handlers, version=34):
        self.name = name
        self.base = base
        self.handlers = handlers
        self.version = version


class AmigaOS:
    LIB_AREA = 0x1000        # library bases, their jump tables, ExecBase, the task (chip, below the heap)
    STUBS = 0xc000           # small routines: the interrupt dispatcher, the wait loop, the exit trap
    CHIP_HEAP = (0x10000, 0x7f000)
    STACK_SIZE = 0x10000

    def __init__(self, machine, volumes=None, log=None, cwd='.'):
        self.m = machine
        self.volumes = {k.lower(): v for k, v in (volumes or {}).items()}
        self.cwd = cwd
        self.log = log or (lambda s: None)
        self.chip = Allocator(*self.CHIP_HEAP)
        self.fastheap = Allocator(FAST_BASE, FAST_BASE + FAST_SIZE - self.STACK_SIZE)
        self.stack_top = FAST_BASE + FAST_SIZE - 16
        self.unhandled = {}
        self.recent = []          # the last library calls: (library, offset, return address, frame)
        self.calls = {}
        self.libraries = {}
        self.files = {}
        self.locks = {}
        self.next_handle = 1
        self.io_error = 0
        self.servers = []         # (code, data) of vertical blank servers
        self.int_vectors = {}
        self.waiting = None       # ('frames', n) / ('signals', mask) while the program waits
        self.signals = 0
        self.exited = None
        self.frame = 0
        self.lib_next = self.LIB_AREA
        self.screens = []
        self.windows = []
        self.windows_ports = {}
        self.view = 0
        self.display = []
        self.own_copper = False
        self.devices = {}
        self.io_requests = []
        self.io_logged = set()
        self.input_handlers = []
        self.copper_at = 0
        self.console = Console(self.log)
        self._build()
        self.console_handle = self.alloc(64, MEMF_CLEAR) >> 2
        self.files[self.console_handle] = self.console

    # ---- memory helpers
    def long(self, a):
        return self.m.long(a)

    def put_long(self, a, v):
        self.m.write(a, struct.pack('>I', v & 0xffffffff))

    def put_word(self, a, v):
        self.m.write(a, struct.pack('>H', v & 0xffff))

    def cstring(self, a, limit=256):
        out = bytearray()
        while a and len(out) < limit:
            c = self.m.read(a, 1)[0]
            if not c:
                break
            out.append(c)
            a += 1
        return out.decode('latin-1')

    def alloc(self, size, flags=0):
        a = 0
        if not flags & MEMF_CHIP:
            a = self.fastheap.alloc(size)
        if not a:
            a = self.chip.alloc(size)
        if a and flags & MEMF_CLEAR:
            self.m.write(a, bytes((size + 7) & ~7))
        return a

    def free(self, addr, size=None):
        return self.fastheap.release(addr, size) if self.fastheap.owns(addr) else self.chip.release(addr, size)

    # ---- set-up
    def _area(self, size):
        a = self.lib_next
        self.lib_next = (a + size + 7) & ~7
        return a

    def _library(self, name, handlers, top=0x400, version=34, size=0x300):
        """A library base with `top` bytes of jump table below it, every vector a trap."""
        lo = self._area(top + size)
        base = lo + top
        lib = Library(name, base, handlers, version)
        for off in range(6, top + 1, 6):
            vec = base - off
            self.m.write(vec, b'\x4e\x75\x4e\x71\x4e\x71')
            self.m.trap(vec, self._vector(lib, off))
        self.put_word(base + 0x14, version)         # lib_Version
        name_at = self._area(len(name) + 1)
        self.m.write(name_at, name.encode() + b'\0')
        self.put_long(base + 0x0a, name_at)          # ln_Name
        self.libraries[name.lower()] = lib
        return lib

    def _vector(self, lib, off):
        def call(m):
            key = (lib.name, off)
            self.calls[key] = self.calls.get(key, 0) + 1
            self.recent.append((lib.name, off, self.m.long(self.m.reg('a7')), self.frame))
            if len(self.recent) > 64:
                del self.recent[0]
            fn = lib.handlers.get(off)
            if fn is None:
                if key not in self.unhandled:
                    self.log('unhandled %s -$%x from $%x' % (lib.name, off, self.m.long(self.m.reg('a7'))))
                self.unhandled[key] = self.unhandled.get(key, 0) + 1
                self.m.reg('d0', 0)
                return True
            r = fn()
            return r is not False
        return call

    def _build(self):
        m = self.m
        self.exec = self._library('exec.library', self._exec_handlers(), top=0x400, size=0x280)
        m.write(4, struct.pack('>I', self.exec.base))
        self.dos = self._library('dos.library', self._dos_handlers(), top=0x300)
        self.gfx = self._library('graphics.library', self._gfx_handlers(), top=0x400, size=0x200)
        self.intuition = self._library('intuition.library', self._intuition_handlers(), top=0x400, size=0x100)
        # The task: a process with a CLI whose command name is the program's
        self.task = self._area(0x100)
        self.cli = self._area(0x40)
        self.command_name = self._area(64)
        self.put_long(self.exec.base + 0x114, self.task)          # ThisTask
        self.put_long(self.task + 0xac, self.cli >> 2)            # pr_CLI
        self.put_long(self.cli + 0x10, self.command_name >> 2)    # cli_CommandName (a BSTR)
        self.put_word(self.exec.base + 0x128, 0)                  # AttnFlags: a plain 68000
        self.m.write(self.exec.base + 0x212, b'\x32\x32')        # VBlankFrequency, PowerSupplyFrequency: 50 Hz (PAL)
        self.put_word(self.gfx.base + 0xce, 4)                    # GfxBase DisplayFlags: PAL
        # The vertical blank dispatcher: each server's code called with a1 its data, a0 the custom chips
        self.server_list = self._area(8 * 32)
        d = self.STUBS
        code = bytes.fromhex('48E7FFFE') + bytes.fromhex('45F9') + struct.pack('>I', self.server_list)
        loop = len(code)
        code += bytes.fromhex('201A')                 # move.l (a2)+, d0
        code += bytes.fromhex('6718')                 # beq.s done (+24)
        code += bytes.fromhex('2A40')                 # movea.l d0, a5
        code += bytes.fromhex('225A')                 # movea.l (a2)+, a1
        code += bytes.fromhex('41F900DFF000')         # lea $dff000, a0
        code += bytes.fromhex('2C780004')             # movea.l 4.w, a6: servers get ExecBase
        code += bytes.fromhex('2F0A')                 # move.l a2, -(a7)
        code += bytes.fromhex('4E95')                 # jsr (a5)
        code += bytes.fromhex('245F')                 # movea.l (a7)+, a2
        code += bytes([0x60, (loop - (len(code) + 2)) & 0xff])   # bra.s loop
        done = d + len(code)
        code += bytes.fromhex('4E71')                 # nop: a trap acknowledges the interrupt
        code += bytes.fromhex('4CDF7FFF')             # movem.l (a7)+, d0-d7/a0-a6
        code += bytes.fromhex('4E73')                 # rte
        m.write(d, code)
        m.trap(done, lambda mm: self._ack_vertb())
        m.write(0x6c, struct.pack('>I', d))
        self.dispatcher = d
        # Other levels: a plain rte that acknowledges whatever is pending
        other = d + 0x80
        m.write(other, bytes.fromhex('4E714E73'))
        m.trap(other, lambda mm: self._ack_other())
        for vec in (0x64, 0x68, 0x70, 0x74, 0x78):
            m.write(vec, struct.pack('>I', other))
        # The wait loop: spins until the flag is set, then returns to the caller of Wait/WaitTOF/Delay
        self.wait_flag = d + 0x100
        self.spin = d + 0x110
        m.write(self.spin, bytes.fromhex('4A79') + struct.pack('>I', self.wait_flag) + bytes.fromhex('67F84E75'))
        # Input: at each vertical blank, a chain of InputEvents (when there is one) goes to the input handlers
        self.events_ptr = d + 0x180          # the chain's first event, or 0
        self.handler_code = d + 0x184
        self.handler_data = d + 0x188
        self.events_buf = d + 0x200          # room for 32 events of 22 bytes (rounded to 24)
        self.input_stub = d + 0x1a0
        stub = (bytes.fromhex('4AB9') + struct.pack('>I', self.events_ptr) + bytes.fromhex('671A')
                + bytes.fromhex('2079') + struct.pack('>I', self.events_ptr)
                + bytes.fromhex('2279') + struct.pack('>I', self.handler_data)
                + bytes.fromhex('2479') + struct.pack('>I', self.handler_code)
                + bytes.fromhex('4E92')
                + bytes.fromhex('42B9') + struct.pack('>I', self.events_ptr)
                + bytes.fromhex('4E75'))
        m.write(self.input_stub, stub)
        self.pending_events = []
        # The exit: where the program returns to
        self.exit_at = d + 0x140
        m.write(self.exit_at, b'\x4e\x71\x60\xfe')
        m.trap(self.exit_at, lambda mm: self._exit())
        m.intena = 0x4020 | 0x0008
        m._update_irq()

    def _ack_vertb(self):
        self.m.intreq &= ~0x0020
        self.m._update_irq()
        return False

    def _ack_other(self):
        self.m.intreq &= 0x0020
        self.m._update_irq()
        return False

    def _exit(self):
        if self.exited is None:
            self.exited = self.m.reg('d0')
            self.log('program exited with %d' % self.exited)
        return False

    def _publish_servers(self):
        data = b''.join(struct.pack('>II', c, d) for c, d in self.servers[:31]) + b'\0' * 8
        self.m.write(self.server_list, data)

    # ---- loading and running
    def load_seg(self, path):
        """Loads an executable as LoadSeg does; returns the BPTR of its segment list and the hunk addresses."""
        hunks = hunkfile.parse(open(path, 'rb').read())
        addrs = []
        for h in hunks:
            seg = self.alloc(h['size'] + 8, (MEMF_CHIP if h['memory'] == 'chip' else 0) | MEMF_CLEAR)
            if not seg:
                raise MemoryError('no memory for a hunk of %d bytes' % h['size'])
            self.put_long(seg, h['size'] + 8)
            addrs.append(seg + 8)
        for i, h in enumerate(hunks):
            self.put_long(addrs[i] - 4, ((addrs[i + 1] - 4) >> 2) if i + 1 < len(addrs) else 0)
            if h['data']:
                self.m.write(addrs[i], h['data'])
        for i, h in enumerate(hunks):
            for target, offs in h['relocs'].items():
                for o in offs:
                    a = addrs[i] + o
                    self.put_long(a, self.long(a) + addrs[target])
        return (addrs[0] - 4) >> 2, addrs

    def run_program(self, path, args='', name=None):
        seglist, addrs = self.load_seg(path)
        self.hunks = addrs
        name = name or os.path.basename(path)
        self.m.write(self.command_name, bytes([len(name)]) + name.encode())
        line = (args + '\n').encode()
        argp = self.alloc(len(line) + 1)
        self.m.write(argp, line + b'\0')
        sp = self.stack_top
        self.put_long(sp - 4, self.exit_at)
        self.put_long(self.task + 0x3a, self.stack_top - self.STACK_SIZE)   # tc_SPLower
        self.put_long(self.task + 0x3e, self.stack_top)                     # tc_SPUpper
        self.m.start(addrs[0], sr=0x2000, sp=sp - 4, a0=argp, d0=len(line))
        return addrs

    def run(self, frames=1, until=None):
        """Runs frames of the machine, waking the program from its waits; stops early when `until()` is true."""
        for _ in range(frames):
            self.build_copper()
            self._deliver_events()
            self.m.run_frames(1)
            self.frame += 1
            self._wake()
            if self.exited is not None or (until and until()):
                break

    # ---- input: events for the program's input handler, delivered at the next vertical blank
    IECLASS_RAWKEY, IECLASS_RAWMOUSE = 1, 2
    IECODE_LBUTTON, IECODE_RBUTTON, IECODE_NOBUTTON, IECODE_UP = 0x68, 0x69, 0xff, 0x80

    def event(self, cls, code, x=0, y=0, qualifier=0):
        self.pending_events.append((cls, code, x, y, qualifier))

    def mouse_move(self, dx, dy):
        self.event(self.IECLASS_RAWMOUSE, self.IECODE_NOBUTTON, dx, dy, 0x8000)

    def mouse_button(self, down=True, right=False):
        code = self.IECODE_RBUTTON if right else self.IECODE_LBUTTON
        self.event(self.IECLASS_RAWMOUSE, code | (0 if down else self.IECODE_UP), 0, 0, 0x8000)

    def key(self, raw, down=True):
        self.event(self.IECLASS_RAWKEY, raw | (0 if down else self.IECODE_UP))

    def _deliver_events(self):
        if not self.pending_events or self.long(self.events_ptr):
            return
        batch, self.pending_events = self.pending_events[:32], self.pending_events[32:]
        for i, (cls, code, x, y, q) in enumerate(batch):
            a = self.events_buf + 24 * i
            nxt = a + 24 if i + 1 < len(batch) else 0
            self.m.write(a, struct.pack('>IBBHHhh', nxt, cls, 0, code, q, x, y) + struct.pack('>II', self.frame // 50, (self.frame % 50) * 20000))
        self.put_long(self.events_ptr, self.events_buf)

    def _wake(self):
        w = self.waiting
        if not w:
            return
        if w[0] == 'frames':
            if self.frame >= w[1]:
                self._resume(0)
        elif w[0] == 'signals' and self.signals & w[1]:
            got = self.signals & w[1]
            self.signals &= ~got
            self._resume(got)

    def _resume(self, d0):
        self.waiting = None
        self.m.reg('d0', d0)
        self.put_word(self.wait_flag, 1)

    def _park(self, condition):
        """The call does not return yet: the CPU spins until `condition` is met at a frame."""
        self.waiting = condition
        self.put_word(self.wait_flag, 0)
        self.m.reg('pc', self.spin)
        return False

    # ---- exec
    def _exec_handlers(self):
        r = lambda n: self.m.reg(n)
        def setd0(v):
            self.m.reg('d0', v & 0xffffffff)

        def alloc_mem():
            size, flags = r('d0'), r('d1')
            setd0(self.alloc(size, flags))

        def free_mem():
            self.free(r('a1'), r('d0'))

        def avail_mem():
            flags = r('d1')
            heaps = [self.chip] if flags & MEMF_CHIP else ([self.fastheap] if flags & MEMF_FAST else [self.chip, self.fastheap])
            largest = bool(flags & MEMF_LARGEST)
            vals = [h.available(largest) for h in heaps]
            setd0(max(vals) if largest else sum(vals))

        def open_library():
            name = self.cstring(r('a1')).lower()
            lib = self.libraries.get(name)
            if not lib:
                self.log('OpenLibrary %s: not provided' % name)
            setd0(lib.base if lib else 0)

        def set_signal():
            new, mask = r('d0'), r('d1')
            old = self.signals
            self.signals = (self.signals & ~mask) | (new & mask)
            setd0(old)

        def wait():
            mask = r('d0')
            if self.signals & mask:
                got = self.signals & mask
                self.signals &= ~got
                setd0(got)
                return
            return self._park(('signals', mask))

        def add_int_server():
            num, node = r('d0'), r('a1')
            if num == 5:
                self.servers.append((self.long(node + 0x12), self.long(node + 0x0e)))   # is_Code, is_Data
                self._publish_servers()
            else:
                self.log('AddIntServer %d (ignored)' % num)

        def rem_int_server():
            num, node = r('d0'), r('a1')
            pair = (self.long(node + 0x12), self.long(node + 0x0e))
            if pair in self.servers:
                self.servers.remove(pair)
                self._publish_servers()

        def set_int_vector():
            num, node = r('d0'), r('a1')
            self.int_vectors[num] = node
            setd0(0)

        def alloc_signal():
            setd0(16 + len(self.calls) % 16)

        def copy_mem():
            src, dst, n = r('a0'), r('a1'), r('d0')
            self.m.write(dst, self.m.read(src, n))

        def find_task():
            setd0(self.task)

        def get_msg():
            setd0(0)

        def disable():
            pass

        def alloc_vec():
            size = r('d0')
            a = self.alloc(size + 4, r('d1'))
            if a:
                self.put_long(a, size + 4)
            setd0(a + 4 if a else 0)

        def open_device():
            name, unit, req = self.cstring(r('a0')), r('d0'), r('a1')
            self.log('OpenDevice %s unit %d' % (name, unit))
            self.devices[req] = name
            dev = self._area(0x40) if False else self.alloc(0x40, MEMF_CLEAR)
            self.put_long(req + 0x14, dev)     # io_Device
            self.m.write(req + 0x1f, b'\0')   # io_Error
            setd0(0)

        def do_io():
            req = r('a1')
            name = self.devices.get(req, '?')
            cmd = self.m.word(req + 0x1c)
            self.io_requests.append((name, cmd))
            if name == 'input.device' and cmd == 9:      # IND_ADDHANDLER
                node = self.long(req + 0x28)            # io_Data: the handler's Interrupt
                self.input_handlers.append((self.long(node + 0x12), self.long(node + 0x0e)))
                self.put_long(self.handler_code, self.input_handlers[-1][0])
                self.put_long(self.handler_data, self.input_handlers[-1][1])
                if (self.input_stub, 0) not in self.servers:
                    self.servers.append((self.input_stub, 0))
                    self._publish_servers()
                self.log('input handler at $%x' % self.input_handlers[-1][0])
            elif (name, cmd) not in self.io_logged:
                self.io_logged.add((name, cmd))
                self.log('DoIO %s command %d' % (name, cmd))
            self.m.write(req + 0x1f, b'\0')
            setd0(0)

        def cause():
            # A software interrupt, run at once: its code is called with a1 its data, returning to Cause's caller
            node = r('a1')
            code, data = self.long(node + 0x12), self.long(node + 0x0e)
            if not code:
                return
            self.m.reg('a1', data)
            self.m.reg('a5', code)
            self.m.reg('pc', code)
            return False

        nothing = lambda: setd0(0)
        return {
            0xb4: cause,
            0x1bc: open_device, 0x1c2: nothing, 0x1c8: do_io, 0x1ce: do_io,   # OpenDevice, CloseDevice, DoIO, SendIO
            0x78: disable, 0x7e: disable,       # Disable, Enable
            0x84: nothing, 0x8a: nothing,       # Forbid, Permit
            0x96: lambda: setd0(0),             # SuperState
            0xa2: set_int_vector, 0xa8: add_int_server, 0xae: rem_int_server,
            0xc6: alloc_mem, 0xd2: free_mem, 0xd8: avail_mem,
            0x126: find_task, 0x132: set_signal, 0x13e: wait,
            0x14a: alloc_signal, 0x150: nothing,  # AllocSignal, FreeSignal
            0x174: get_msg, 0x17a: nothing, 0x180: nothing,
            0x19e: nothing,                     # CloseLibrary
            0x228: open_library, 0x198: open_library,   # OpenLibrary, OldOpenLibrary
            0x270: copy_mem, 0x276: copy_mem,   # CopyMem, CopyMemQuick
            0x27c: nothing,                     # CacheClearU
            0x2ac: alloc_vec, 0x2b2: lambda: self.free(r('a1') - 4) if r('a1') else None,
        }

    # ---- dos
    def _host_path(self, name):
        if ':' in name:
            vol, rest = name.split(':', 1)
            folder = self.volumes.get(vol.lower())
            if folder is None:
                return None
        else:
            # The current folder: one host folder, or several searched in turn (disks installed as one folder)
            folders = self.cwd if isinstance(self.cwd, (list, tuple)) else [self.cwd]
            for folder in folders:
                found = self._host_path_in(folder, name)
                if found and os.path.exists(found):
                    return found
            folder, rest = folders[0], name
        rest = rest.lstrip('/')
        here = folder
        for part in [p for p in rest.split('/') if p]:
            if not os.path.isdir(here):
                return None
            match = [e for e in os.listdir(here) if e.lower() == part.lower()]
            here = os.path.join(here, match[0] if match else part)
        return here

    def _host_path_in(self, folder, rest):
        here = folder
        for part in [p for p in rest.lstrip('/').split('/') if p]:
            if not os.path.isdir(here):
                return None
            match = [e for e in os.listdir(here) if e.lower() == part.lower()]
            here = os.path.join(here, match[0] if match else part)
        return here

    def _dos_handlers(self):
        r = lambda n: self.m.reg(n)
        def setd0(v):
            self.m.reg('d0', v & 0xffffffff)

        def open_():
            name, mode = self.cstring(r('d1')), r('d2')
            path = self._host_path(name)
            if path is None or (mode == 1005 and not os.path.isfile(path)):
                self.io_error = 205
                self.log('Open %s: not found' % name)
                return setd0(0)
            try:
                f = open(path, 'rb' if mode == 1005 else ('r+b' if mode == 1004 and os.path.exists(path) else 'w+b'))
            except OSError:
                self.io_error = 205
                return setd0(0)
            fh = self.alloc(64, MEMF_CLEAR)
            self.files[fh >> 2] = f
            self.calls_open = getattr(self, 'calls_open', []) + [name]
            setd0(fh >> 2)

        def close():
            if r('d1') == self.console_handle:
                return setd0(-1)
            f = self.files.pop(r('d1'), None)
            if f:
                f.close()
            setd0(-1 & 0xffffffff)

        def read():
            f = self.files.get(r('d1'))
            if not f:
                return setd0(-1)
            if f is self.console and not self.console.typed:
                # Nothing typed yet: wait a frame and ask again
                self.m.reg('pc', self.m.reg('pc'))
                return self._park(('frames', self.frame + 1)) if False else setd0(0)
            data = f.read(r('d3'))
            self.m.write(r('d2'), data)
            setd0(len(data))

        def write():
            fh, buf, n = r('d1'), r('d2'), r('d3')
            data = self.m.read(buf, n)
            f = self.files.get(fh)
            if f:
                f.write(data)
            else:
                self.log('output: %r' % data.decode('latin-1'))
            setd0(n)

        def seek():
            f = self.files.get(r('d1'))
            if not f:
                return setd0(-1)
            pos, mode = struct.unpack('>i', struct.pack('>I', r('d2')))[0], struct.unpack('>i', struct.pack('>I', r('d3')))[0]
            old = f.tell()
            f.seek(pos, {-1: 0, 0: 1, 1: 2}[mode])
            setd0(old)

        def lock():
            name = self.cstring(r('d1'))
            path = self._host_path(name)
            if path is None or not os.path.exists(path):
                self.io_error = 205
                return setd0(0)
            lk = self.alloc(32, MEMF_CLEAR)
            self.locks[lk >> 2] = path
            setd0(lk >> 2)

        def unlock():
            self.locks.pop(r('d1'), None)

        def examine():
            path = self.locks.get(r('d1'))
            fib = r('d2')
            if not path:
                return setd0(0)
            isdir = os.path.isdir(path)
            self.put_long(fib + 4, 2 if isdir else -3 & 0xffffffff)
            nm = os.path.basename(path).encode()[:107]
            self.m.write(fib + 8, nm + b'\0')
            self.put_long(fib + 0x78, 2 if isdir else -3 & 0xffffffff)
            self.put_long(fib + 0x7c, 0 if isdir else os.path.getsize(path))
            setd0(-1)

        def delay():
            ticks = r('d1')
            return self._park(('frames', self.frame + max(1, ticks // 1)))

        def current_dir():
            setd0(0)

        def io_err():
            setd0(self.io_error)

        return {
            0x1e: open_, 0x24: close, 0x2a: read, 0x30: write,
            0x36: lambda: setd0(self.console_handle), 0x3c: lambda: setd0(self.console_handle),   # Input, Output
            0x42: seek, 0x48: lambda: setd0(-1), 0x4e: lambda: setd0(0), 0x54: lock, 0x5a: unlock,
            0x60: lambda: setd0(r('d1')), 0x66: examine, 0x6c: lambda: setd0(0), 0x72: lambda: setd0(0),
            0x7e: current_dir, 0x84: io_err, 0xc6: delay, 0xd8: lambda: setd0(0),
        }

    # ---- graphics and intuition
    # Structure offsets (graphics/view.h, graphics/gfx.h, intuition/screens.h, intuition/intuition.h)
    VP_COLORMAP, VP_DWIDTH, VP_DHEIGHT, VP_DXOFFSET, VP_DYOFFSET, VP_MODES, VP_RASINFO = 4, 24, 26, 28, 30, 32, 36
    SCREEN_VIEWPORT, SCREEN_RASTPORT, SCREEN_BITMAP = 0x2c, 0x54, 0xb8

    def init_bitmap(self, bm, depth, width, height):
        self.put_word(bm, ((width + 15) >> 4) << 1)
        self.put_word(bm + 2, height)
        self.m.write(bm + 4, bytes((0, depth, 0, 0)))

    def new_colormap(self, count):
        cm = self.alloc(8, MEMF_CLEAR)
        table = self.alloc(count * 2, MEMF_CLEAR)
        self.put_word(cm + 2, count)
        self.put_long(cm + 4, table)
        return cm

    def set_colour(self, vp, n, rgb):
        cm = self.long(vp + self.VP_COLORMAP) if vp else 0
        if cm and n < self.m.word(cm + 2):
            self.put_word(self.long(cm + 4) + 2 * n, rgb)

    def _gfx_handlers(self):
        r = lambda n: self.m.reg(n)

        def setd0(v):
            self.m.reg('d0', v & 0xffffffff)

        def wait_tof():
            return self._park(('frames', self.frame + 1))

        def init_bitmap():
            self.init_bitmap(r('a0'), r('d0') & 0xff, r('d1') & 0xffff, r('d2') & 0xffff)

        def alloc_raster():
            w, h = r('d0') & 0xffff, r('d1') & 0xffff
            setd0(self.alloc(((w + 15) >> 4 << 1) * h, MEMF_CHIP | MEMF_CLEAR))

        def free_raster():
            self.free(r('a0'))

        def init_rastport():
            self.m.write(r('a1'), bytes(100))
            self.m.write(r('a1') + 0x18, b'\xff')      # Mask

        def get_colormap():
            setd0(self.new_colormap(r('d0') & 0xffff))

        def load_rgb4():
            vp, table, n = r('a0'), r('a1'), r('d0') & 0xffff
            for i in range(n):
                self.set_colour(vp, i, self.m.word(table + 2 * i))

        def set_rgb4():
            self.set_colour(r('a0'), r('d0') & 0xff, ((r('d1') & 15) << 8) | ((r('d2') & 15) << 4) | (r('d3') & 15))

        def get_rgb4():
            cm, n = r('a0'), r('d0') & 0xffff
            setd0(self.m.word(self.long(cm + 4) + 2 * n) if cm and n < self.m.word(cm + 2) else -1)

        def init_vport():
            self.m.write(r('a0'), bytes(40))

        def init_view():
            self.m.write(r('a1'), bytes(18))

        def load_view():
            view = r('a1')
            self.view = view
            self.display = self._viewports_of(view) if view else []

        def blt_bitmap():
            setd0(self.blt_bitmap(r('a0'), r('d0') & 0xffff, r('d1') & 0xffff, r('a1'), r('d2') & 0xffff, r('d3') & 0xffff,
                                  r('d4') & 0xffff, r('d5') & 0xffff, r('d6') & 0xff, r('d7') & 0xff))

        def vbeam():
            setd0(self.m.line)

        nothing = lambda: setd0(0)
        return {
            0x10e: wait_tof, 0xe4: nothing, 0x1c8: nothing, 0x1ce: nothing, 0x1e: blt_bitmap,
            0xc0: load_rgb4, 0xc6: init_rastport, 0xcc: init_vport, 0xd2: nothing, 0xd8: nothing,   # MrgCop, MakeVPort
            0xde: load_view, 0x120: set_rgb4, 0x168: init_view, 0x180: vbeam, 0x186: init_bitmap,
            0x1ec: alloc_raster, 0x1f2: free_raster, 0x23a: get_colormap, 0x240: nothing, 0x246: get_rgb4,
            0x21c: nothing, 0x222: nothing, 0x234: nothing, 0x19e: nothing, 0x198: lambda: setd0(-1),
            0x156: nothing, 0x15c: nothing, 0x162: nothing,   # SetAPen, SetBPen, SetDrMd
            0xea: nothing, 0x132: nothing,                     # SetRast, RectFill
        }

    def blt_bitmap(self, src, sx, sy, dst, dx, dy, w, h, minterm, mask):
        """BltBitMap for the minterms games use: copy ($c0), clear ($00), set ($f0), invert ($30, $50).
        Returns the number of planes done."""
        def planes(bm):
            return self.m.word(bm), self.m.read(bm + 5, 1)[0], [self.long(bm + 8 + 4 * i) for i in range(8)]
        sbpr, sdepth, sp = planes(src)
        dbpr, ddepth, dp = planes(dst)
        n = 0
        for p in range(min(sdepth, ddepth)):
            if not (mask >> p) & 1:
                continue
            n += 1
            for y in range(h):
                srow = self.m.read(sp[p] + (sy + y) * sbpr, sbpr)
                daddr = dp[p] + (dy + y) * dbpr
                drow = bytearray(self.m.read(daddr, dbpr))
                for x in range(w):
                    sb = (srow[(sx + x) >> 3] >> (7 - ((sx + x) & 7))) & 1
                    di = (dx + x) >> 3
                    bit = 7 - ((dx + x) & 7)
                    db = (drow[di] >> bit) & 1
                    if minterm == 0x00:
                        v = 0
                    elif minterm == 0xf0:
                        v = 1
                    elif minterm in (0x30, 0x50):
                        v = db ^ 1 if minterm == 0x50 else sb ^ 1
                    else:
                        v = sb
                    drow[di] = (drow[di] & ~(1 << bit)) | (v << bit)
                self.m.write(daddr, bytes(drow))
        return n

    def _viewports_of(self, view):
        out = []
        vp = self.long(view)
        while vp and len(out) < 8:
            out.append(vp)
            vp = self.long(vp)
        return out

    def _intuition_handlers(self):
        r = lambda n: self.m.reg(n)

        def setd0(v):
            self.m.reg('d0', v & 0xffffffff)

        def open_screen():
            ns = r('a0')
            w, h, depth = self.m.word(ns + 4), self.m.word(ns + 6), self.m.read(ns + 8, 1)[0]
            modes = self.m.word(ns + 12)
            custom = self.long(ns + 28) if self.m.word(ns + 14) & 0x40 else 0
            sc = self.alloc(0x160, MEMF_CLEAR)
            self.put_word(sc + 12, w)
            self.put_word(sc + 14, h)
            vp = sc + self.SCREEN_VIEWPORT
            bm = custom or sc + self.SCREEN_BITMAP
            if not custom:
                self.init_bitmap(bm, depth, w, h)
                for p in range(depth):
                    self.put_long(bm + 8 + 4 * p, self.alloc(((w + 15) >> 4 << 1) * h, MEMF_CHIP | MEMF_CLEAR))
            ri = self.alloc(12, MEMF_CLEAR)
            self.put_long(ri + 4, bm)
            self.put_long(vp + self.VP_RASINFO, ri)
            self.put_long(vp + self.VP_COLORMAP, self.new_colormap(32))
            self.put_word(vp + self.VP_DWIDTH, w)
            self.put_word(vp + self.VP_DHEIGHT, h)
            self.put_word(vp + self.VP_MODES, modes)
            self.put_long(sc + self.SCREEN_RASTPORT + 4, bm)
            self.screens.insert(0, sc)
            self.display = [s + self.SCREEN_VIEWPORT for s in self.screens[:1]]
            self.log('OpenScreen %dx%dx%d modes $%x -> $%x' % (w, h, depth, modes, sc))
            setd0(sc)

        def close_screen():
            sc = r('a0')
            if sc in self.screens:
                self.screens.remove(sc)
            self.display = [s + self.SCREEN_VIEWPORT for s in self.screens[:1]]

        def open_window():
            nw = r('a0')
            win = self.alloc(0x100, MEMF_CLEAR)
            sc = self.long(nw + 0x1e) or (self.screens[0] if self.screens else 0)
            for off, size in ((0, 2), (2, 2), (4, 2), (6, 2)):
                self.m.write(win + 4 + off, self.m.read(nw + off, size))
            self.put_long(win + 0x2e, sc)                                 # WScreen
            self.put_long(win + 0x32, sc + self.SCREEN_RASTPORT if sc else 0)   # RPort
            self.put_long(win + 0x18, self.long(nw + 0x0e))               # Flags
            if self.long(nw + 0x0a):                                      # IDCMPFlags: a port for messages
                port = self.alloc(0x22, MEMF_CLEAR)
                self.put_long(win + 0x56, port)
                self.windows_ports[win] = port
            self.windows.append(win)
            self.log('OpenWindow $%x on screen $%x, IDCMP $%x' % (win, sc, self.long(nw + 0x0a)))
            setd0(win)

        def viewport_address():
            win = r('a0')
            sc = self.long(win + 0x2e)
            setd0(sc + self.SCREEN_VIEWPORT if sc else 0)

        def view_address():
            if not self.view:
                self.view = self.alloc(18, MEMF_CLEAR)
            setd0(self.view)

        nothing = lambda: setd0(0)
        return {
            0xc6: open_screen, 0x42: close_screen, 0xcc: open_window, 0x48: nothing,   # CloseWindow
            0x3c: nothing, 0x10e: nothing, 0x1c2: nothing, 0xfc: nothing, 0xf6: nothing,  # ClearPointer, SetPointer, ActivateWindow, ScreenToFront/Back
            0x11a: nothing, 0x12c: viewport_address, 0x126: view_address,   # ShowTitle
            0x17a: nothing, 0x180: nothing, 0x186: nothing,                 # MakeScreen, RemakeDisplay, RethinkDisplay
            0x96: nothing, 0x60: nothing,                                   # ModifyIDCMP, DisplayBeep
        }

    # ---- the display: a copper list made each frame from the viewports in force
    def build_copper(self):
        """A copper list for the viewports shown (the front screen, or the View last loaded), each from its line
        with its colours and bitplanes, set going in the machine. Not when the program runs its own copper."""
        if self.own_copper or not self.display:
            return
        cl = []
        def move(reg, val):
            cl.append(struct.pack('>HH', reg, val & 0xffff))
        def wait(line):
            cl.append(struct.pack('>HH', ((line & 0xff) << 8) | 0x01, 0xff00))
        move(0x8e, 0x2c81)
        move(0x90, 0x2cc1)
        for vp in sorted(self.display, key=lambda v: self.m.word(v + self.VP_DYOFFSET)):
            ri = self.long(vp + self.VP_RASINFO)
            bm = self.long(ri + 4) if ri else 0
            if not bm:
                continue
            y = 0x2c + struct.unpack('>h', struct.pack('>H', self.m.word(vp + self.VP_DYOFFSET)))[0]
            if y > 0x2c:
                if y > 0xff and not getattr(self, '_past255', False):
                    cl.append(struct.pack('>HH', 0xffdf, 0xfffe))
                wait(y)
            depth = self.m.read(bm + 5, 1)[0]
            bpr = self.m.word(bm)
            width = self.m.word(vp + self.VP_DWIDTH) or 320
            hires = self.m.word(vp + self.VP_MODES) & 0x8000
            rx = struct.unpack('>h', struct.pack('>H', self.m.word(ri + 8)))[0]
            ry = struct.unpack('>h', struct.pack('>H', self.m.word(ri + 10)))[0]
            cm = self.long(vp + self.VP_COLORMAP)
            if cm:
                table = self.long(cm + 4)
                for i in range(min(32, self.m.word(cm + 2))):
                    move(0x180 + 2 * i, self.m.word(table + 2 * i))
            move(0x100, (depth << 12) | 0x200 | (0x8000 if hires else 0))
            move(0x102, 0)
            move(0x092, 0x3c if hires else 0x38)
            move(0x094, 0xd4 if hires else 0xd0)
            mod = bpr - (width >> 3)
            move(0x108, mod)
            move(0x10a, mod)
            for p in range(depth):
                a = self.long(bm + 8 + 4 * p) + ry * bpr + (rx >> 3)
                move(0xe0 + 4 * p, a >> 16)
                move(0xe2 + 4 * p, a)
        cl.append(struct.pack('>HH', 0xffff, 0xfffe))
        data = b''.join(cl)
        if not self.copper_at:
            self.copper_at = self.chip.alloc(4096)
        self.m.write(self.copper_at, data)
        self.m.custom[0x80 >> 1] = self.copper_at >> 16
        self.m.custom[0x82 >> 1] = self.copper_at & 0xffff
        self.m.dmacon |= 0x0380

    def report(self):
        """The calls made, most first, and those not answered."""
        lines = ['%-20s -$%-4x %d' % (lib, off, n) for (lib, off), n in sorted(self.calls.items(), key=lambda kv: -kv[1])]
        lines += ['unhandled: ' + ', '.join('%s -$%x (%d)' % (lib, off, n) for (lib, off), n in self.unhandled.items())]
        return '\n'.join(lines)
