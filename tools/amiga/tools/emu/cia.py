"""One 8520 CIA as Kickstart needs it: two 16-bit timers (continuous or one-shot, counting E-clock ticks), the
24-bit time-of-day counter (vertical blanks on CIA-A, horizontal on CIA-B) with its alarm, the serial data register
(CIA-A: the keyboard), the interrupt control register, and the two ports (read through hooks, so the machine
decides what the drive and the fire buttons say).

    cia = Cia('a', port_a=lambda: 0xff, port_b=lambda: 0xff, interrupt=lambda: machine.cia_interrupt('a'))
"""


class Cia:
    TA, TB, ALARM, SP, FLAG = 1, 2, 4, 8, 16

    def __init__(self, name, port_a=None, port_b=None, interrupt=None):
        self.name = name
        self.port_a = port_a or (lambda: 0xff)
        self.port_b = port_b or (lambda: 0xff)
        self.on_interrupt = interrupt or (lambda: None)
        self.pra = self.prb = 0xff
        self.ddra = self.ddrb = 0
        self.ta = self.tb = 0xffff
        self.ta_latch = self.tb_latch = 0xffff
        self.cra = self.crb = 0
        self.icr = 0          # flags raised
        self.mask = 0         # flags enabled
        self.tod = 0
        self.tod_latched = None
        self.tod_stopped = False
        self.alarm = 0
        self.sdr = 0
        self.fraction = 0.0

    def raise_flag(self, flag):
        self.icr |= flag
        if self.icr & self.mask:
            self.on_interrupt()

    def tick(self, eclocks):
        """Counts the timers down by a number of E-clock ticks (fractions kept)."""
        self.fraction += eclocks
        n = int(self.fraction)
        self.fraction -= n
        if not n:
            return
        if self.cra & 1:
            self.ta -= n
            while self.ta <= 0:
                self.raise_flag(self.TA)
                if self.cra & 8:              # one-shot: stop
                    self.cra &= ~1
                    self.ta = self.ta_latch
                    break
                self.ta += self.ta_latch or 0x10000
        if self.crb & 1 and not (self.crb & 0x40):  # counting E clocks (not timer A underflows)
            self.tb -= n
            while self.tb <= 0:
                self.raise_flag(self.TB)
                if self.crb & 8:
                    self.crb &= ~1
                    self.tb = self.tb_latch
                    break
                self.tb += self.tb_latch or 0x10000

    def tod_tick(self):
        if self.tod_stopped:
            return
        self.tod = (self.tod + 1) & 0xffffff
        if self.tod == self.alarm:
            self.raise_flag(self.ALARM)

    def serial_in(self, byte):
        """A byte arrives in the serial register (the keyboard's next code)."""
        self.sdr = byte & 0xff
        self.raise_flag(self.SP)

    def read(self, reg):
        if reg == 0x0:
            return (self.pra & self.ddra) | (self.port_a() & ~self.ddra & 0xff)
        if reg == 0x1:
            return (self.prb & self.ddrb) | (self.port_b() & ~self.ddrb & 0xff)
        if reg == 0x2:
            return self.ddra
        if reg == 0x3:
            return self.ddrb
        if reg == 0x4:
            return self.ta & 0xff
        if reg == 0x5:
            return (self.ta >> 8) & 0xff
        if reg == 0x6:
            return self.tb & 0xff
        if reg == 0x7:
            return (self.tb >> 8) & 0xff
        if reg in (0x8, 0x9, 0xa):
            # Reading the high byte latches the count until the low byte is read
            if reg == 0xa:
                self.tod_latched = self.tod
            value = self.tod_latched if self.tod_latched is not None else self.tod
            if reg == 0x8:
                self.tod_latched = None
            return (value >> ((reg - 8) * 8)) & 0xff
        if reg == 0xc:
            return self.sdr
        if reg == 0xd:
            v = self.icr | (0x80 if self.icr & self.mask else 0)
            self.icr = 0
            return v
        if reg == 0xe:
            return self.cra
        if reg == 0xf:
            return self.crb
        return 0xff

    def write(self, reg, value):
        value &= 0xff
        if reg == 0x0:
            self.pra = value
        elif reg == 0x1:
            self.prb = value
        elif reg == 0x2:
            self.ddra = value
        elif reg == 0x3:
            self.ddrb = value
        elif reg == 0x4:
            self.ta_latch = (self.ta_latch & 0xff00) | value
        elif reg == 0x5:
            self.ta_latch = (self.ta_latch & 0xff) | (value << 8)
            if not (self.cra & 1):
                self.ta = self.ta_latch
            if self.cra & 8:                  # one-shot starts on loading the high byte
                self.ta = self.ta_latch
                self.cra |= 1
        elif reg == 0x6:
            self.tb_latch = (self.tb_latch & 0xff00) | value
        elif reg == 0x7:
            self.tb_latch = (self.tb_latch & 0xff) | (value << 8)
            if not (self.crb & 1):
                self.tb = self.tb_latch
            if self.crb & 8:
                self.tb = self.tb_latch
                self.crb |= 1
        elif reg in (0x8, 0x9, 0xa):
            shift = (reg - 8) * 8
            if self.crb & 0x80:
                self.alarm = (self.alarm & ~(0xff << shift)) | (value << shift)
            else:
                self.tod = (self.tod & ~(0xff << shift)) | (value << shift)
                self.tod_stopped = reg == 0xa
                if reg == 0x8:
                    self.tod_stopped = False
        elif reg == 0xc:
            self.sdr = value
        elif reg == 0xd:
            if value & 0x80:
                self.mask |= value & 0x1f
            else:
                self.mask &= ~value & 0x1f
            if self.icr & self.mask:
                self.on_interrupt()
        elif reg == 0xe:
            if value & 0x10:                  # force load
                self.ta = self.ta_latch
            self.cra = value & ~0x10
        elif reg == 0xf:
            if value & 0x10:
                self.tb = self.tb_latch
            self.crb = value & ~0x10
