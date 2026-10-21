/* The two 8520 CIAs, as UAE models them, at the level the OS and games use: timers A and B
   (continuous or one-shot, B optionally counting A's underflows), the time-of-day counter with its read latch and
   alarm, the serial register, the interrupt control register, and the ports. CIA-A interrupts are level 2 (INTREQ
   bit 3, PORTS), CIA-B level 6 (bit 13, EXTER). */
#include "a500.h"

Cia ciaa, ciab;

void cia_reset(Cia *c, int is_a) {
    *c = (Cia){0};
    c->is_a = is_a;
    c->pra = c->prb = 0xff;
    c->ta = c->tb = c->ta_latch = c->tb_latch = 0xffff;
}

static void cia_check(Cia *c) {
    if (c->icr & c->mask) custom_raise(c->is_a ? 0x0008 : 0x2000);
}

static void cia_flag(Cia *c, uint8_t flag) {
    c->icr |= flag;
    cia_check(c);
}

static void timer_b_count(Cia *c, int n) {
    c->tb -= n;
    while (c->tb <= 0) {
        cia_flag(c, 2);
        if (c->crb & 8) { c->crb &= ~1; c->tb = c->tb_latch; break; }
        c->tb += c->tb_latch ? c->tb_latch : 0x10000;
    }
}

void cia_tick(Cia *c, double eclocks) {
    c->fraction += eclocks;
    int n = (int)c->fraction;
    c->fraction -= n;
    if (!n) return;
    if (c->cra & 1) {
        c->ta -= n;
        while (c->ta <= 0) {
            cia_flag(c, 1);
            if ((c->crb & 0x61) == 0x41) timer_b_count(c, 1);     /* B counts A's underflows */
            if (c->cra & 8) { c->cra &= ~1; c->ta = c->ta_latch; break; }
            c->ta += c->ta_latch ? c->ta_latch : 0x10000;
        }
    }
    if ((c->crb & 1) && !(c->crb & 0x60)) timer_b_count(c, n);
}

void cia_tod(Cia *c) {
    if (c->tod_stopped) return;
    c->tod = (c->tod + 1) & 0xffffff;
    if (c->tod == c->alarm) cia_flag(c, 4);
}

void cia_serial_in(Cia *c, uint8_t byte) {
    c->sdr = byte;
    cia_flag(c, 8);
}

unsigned int cia_read(Cia *c, int reg) {
    uint32_t t;
    switch (reg) {
    case 0x0: return c->is_a ? ((c->pra & c->ddra) | (cia_port_a() & ~c->ddra)) & 0xff : (c->pra | ~c->ddra) & 0xff;
    case 0x1: return (c->prb | ~c->ddrb) & 0xff;
    case 0x2: return c->ddra;
    case 0x3: return c->ddrb;
    case 0x4: return c->ta & 0xff;
    case 0x5: return (c->ta >> 8) & 0xff;
    case 0x6: return c->tb & 0xff;
    case 0x7: return (c->tb >> 8) & 0xff;
    case 0x8: case 0x9: case 0xa:
        if (reg == 0xa) { c->tod_latched = c->tod; c->tod_latch_on = 1; }
        t = c->tod_latch_on ? c->tod_latched : c->tod;
        if (reg == 0x8) c->tod_latch_on = 0;
        return (t >> ((reg - 8) * 8)) & 0xff;
    case 0xc: return c->sdr;
    case 0xd: {
        unsigned int v = c->icr | ((c->icr & c->mask) ? 0x80 : 0);
        c->icr = 0;
        return v;
    }
    case 0xe: return c->cra;
    case 0xf: return c->crb;
    }
    return 0xff;
}

void cia_write(Cia *c, int reg, unsigned int v) {
    v &= 0xff;
    switch (reg) {
    case 0x0:
        c->pra = v;
        if (c->is_a) overlay = (c->ddra & 1) ? (c->pra & 1) : 1;   /* OVL: port A bit 0 as an output; pulled high */
        break;
    case 0x1:
        c->prb = v;
        if (!c->is_a) disk_select((uint8_t)(c->prb | ~c->ddrb));
        break;
    case 0x2:
        c->ddra = v;
        if (c->is_a) overlay = (c->ddra & 1) ? (c->pra & 1) : 1;
        break;
    case 0x3:
        c->ddrb = v;
        if (!c->is_a) disk_select((uint8_t)(c->prb | ~c->ddrb));
        break;
    case 0x4: c->ta_latch = (c->ta_latch & 0xff00) | v; break;
    case 0x5:
        c->ta_latch = (c->ta_latch & 0xff) | (v << 8);
        if (!(c->cra & 1)) c->ta = c->ta_latch;
        if (c->cra & 8) { c->ta = c->ta_latch; c->cra |= 1; }
        break;
    case 0x6: c->tb_latch = (c->tb_latch & 0xff00) | v; break;
    case 0x7:
        c->tb_latch = (c->tb_latch & 0xff) | (v << 8);
        if (!(c->crb & 1)) c->tb = c->tb_latch;
        if (c->crb & 8) { c->tb = c->tb_latch; c->crb |= 1; }
        break;
    case 0x8: case 0x9: case 0xa: {
        int shift = (reg - 8) * 8;
        if (c->crb & 0x80) c->alarm = (c->alarm & ~(0xffu << shift)) | (v << shift);
        else {
            c->tod = (c->tod & ~(0xffu << shift)) | (v << shift);
            if (reg == 0xa) c->tod_stopped = 1;
            if (reg == 0x8) c->tod_stopped = 0;
        }
        break;
    }
    case 0xc: c->sdr = v; break;
    case 0xd:
        if (v & 0x80) c->mask |= v & 0x1f; else c->mask &= ~v & 0x1f;
        cia_check(c);
        break;
    case 0xe:
        if (v & 0x10) c->ta = c->ta_latch;
        c->cra = v & ~0x10;
        break;
    case 0xf:
        if (v & 0x10) c->tb = c->tb_latch;
        c->crb = v & ~0x10;
        break;
    }
}
