/* The custom chips at the level the OS and games see them: the registers, the interrupt levels (INTENA/INTREQ to
   the 68000's IPL), DMACON, the copper (restarted at COP1LC each frame, MOVE/WAIT/SKIP by line, a wait for a
   position within a line released at the line's end), the bitplanes drawn a line at a time (lores or hires, both
   scroll values, modulos, the display window), the eight sprites (attached pairs too, each DMA list's blocks in turn), the mouse counters and
   buttons, and the beam position. Blits start on writes to BLTSIZE (blitter.c). The audio channels' DMA is timed but
   not heard: a channel's interrupt comes as its DMA starts (its location and length latched) and again each time it
   has played its buffer (LEN words of two samples, each sample PER colour clocks), as the HRM's audio state machine
   has it, so audio.device and games that wait on a sample's end run on. */
#include <string.h>
#include "a500.h"
#include "m68k.h"

Custom custom;
FILE *audio_log;

#define R(off) custom.regs[(off) >> 1]

void custom_reset(void) {
    memset(&custom, 0, sizeof custom);
    custom.cop_done = 1;
}

void custom_update_irq(void) {
    int level = 0;
    if (custom.intena & 0x4000) {
        uint16_t active = custom.intena & custom.intreq & 0x3fff;
        if (active & 0x2000) level = 6;
        else if (active & 0x1800) level = 5;
        else if (active & 0x0780) level = 4;
        else if (active & 0x0070) level = 3;
        else if (active & 0x0008) level = 2;
        else if (active & 0x0007) level = 1;
    }
    m68k_set_irq(level);
}

void custom_raise(uint16_t bits) {
    custom.intreq |= bits;
    custom_update_irq();
}

static uint16_t setclr(uint16_t reg, uint16_t v) {
    return (v & 0x8000) ? (reg | (v & 0x7fff)) : (reg & ~v);
}

static int hpos(void) {
    int h = m68k_cycles_run() / 2;
    return h > 226 ? 226 : h;
}

unsigned int custom_read(unsigned int offset, int size) {
    unsigned int r = offset & 0x1fe, v;
    switch (r) {
    case 0x002: v = custom.dmacon & 0x3ff; break;                                  /* DMACONR (blitter never busy) */
    case 0x004: v = (custom.line >> 8) & 1; break;                                 /* VPOSR: PAL OCS Agnus, V8 */
    case 0x006: v = ((custom.line & 0xff) << 8) | (hpos() & 0xff); break;          /* VHPOSR */
    case 0x00a: v = ((custom.mouse_y & 0xff) << 8) | (custom.mouse_x & 0xff); break;  /* JOY0DAT: the mouse */
    case 0x00c: v = custom.joy1; break;                                             /* JOY1DAT: the joystick */
    case 0x010: v = custom.adkcon; break;                                           /* ADKCONR */
    case 0x016: v = 0xff00 & ~(custom.right_button ? 0x0400 : 0); break;            /* POTGOR: right button */
    case 0x018: v = 0x3000; break;                                                  /* SERDATR: transmit empty */
    case 0x01a: v = 0; break;                                                       /* DSKBYTR */
    case 0x01c: v = custom.intena; break;
    case 0x01e: v = custom.intreq; break;
    default: v = R(r);
    }
    if (size == 1) return (offset & 1) ? (v & 0xff) : (v >> 8);
    return v;
}

static void copper_restart(uint32_t at) {
    custom.cop_pc = at & 0x7fffe;
    custom.cop_waiting = 0;
    custom.cop_done = 0;
}

void custom_write(unsigned int offset, unsigned int value, int size) {
    unsigned int r = offset & 0x1fe;
    if (size == 1) value = (value << 8) | (value & 0xff);       /* byte writes reach the register as both halves */
    value &= 0xffff;
    if (audio_log && (r == 0x096 || (r >= 0x0a0 && r < 0x0e0)))
        fprintf(audio_log, "%ld %d %x %x %x\n", custom.frame, custom.line, r, value, m68k_get_reg(NULL, M68K_REG_PPC));
    switch (r) {
    case 0x096: custom.dmacon = setclr(custom.dmacon, value); return;
    case 0x09a: custom.intena = setclr(custom.intena, value); custom_update_irq(); return;
    case 0x09c: custom.intreq = setclr(custom.intreq, value); custom_update_irq(); return;
    case 0x09e: custom.adkcon = setclr(custom.adkcon, value); return;
    case 0x088: copper_restart(((uint32_t)R(0x080) << 16) | R(0x082)); return;
    case 0x08a: copper_restart(((uint32_t)R(0x084) << 16) | R(0x086)); return;
    }
    R(r) = value;
    if (r == 0x058) blitter_start();
    else if (r >= 0x180 && r < 0x1c0) custom.palette[(r - 0x180) >> 1] = value & 0xfff;
}

/* ---- the copper */

static int beam_reached(int v, int h, int vmask, int hmask, int line, int at_h) {
    int bv = line & vmask, wv = v & vmask;
    if (bv > wv) return 1;
    if (bv < wv) return 0;
    return (at_h & hmask) >= (h & hmask);
}

static void copper_run(int at_h) {
    int guard = 0;
    while (!custom.cop_done && guard++ < 2000) {
        if (custom.cop_waiting) {
            if (!beam_reached(custom.cop_wait_v, custom.cop_wait_h, custom.cop_wait_vmask, custom.cop_wait_hmask, custom.line & 0xff, at_h)) return;
            custom.cop_waiting = 0;
        }
        uint16_t w1 = chip_word(custom.cop_pc), w2 = chip_word(custom.cop_pc + 2);
        custom.cop_pc = (custom.cop_pc + 4) & 0x7fffe;
        if (!(w1 & 1)) {                                         /* MOVE */
            unsigned int reg = w1 & 0x1fe;
            if (reg < 0x40 || (reg < 0x80 && !(R(0x02e) & 2))) { custom.cop_done = 1; return; }
            custom_write(reg, w2, 2);
            continue;
        }
        int vmask = 0x80 | ((w2 >> 8) & 0x7f), hmask = w2 & 0xfe;
        int v = (w1 >> 8) & 0xff, h = w1 & 0xfe;
        if (!(w2 & 1)) {                                         /* WAIT */
            if (w1 == 0xffff && w2 == 0xfffe) { custom.cop_done = 1; return; }
            custom.cop_waiting = 1;
            custom.cop_wait_v = v; custom.cop_wait_h = h; custom.cop_wait_vmask = vmask; custom.cop_wait_hmask = hmask;
        } else {                                                 /* SKIP */
            if (beam_reached(v, h, vmask, hmask, custom.line & 0xff, at_h)) custom.cop_pc = (custom.cop_pc + 4) & 0x7fffe;
        }
    }
}

void custom_frame_start(void) {
    /* The frame just finished is the one on screen until this one is done */
    if (custom.drawing) {
        memcpy(custom.shown, custom.pixels, sizeof custom.shown);
        memcpy(custom.shown_palette, custom.line_palette, sizeof custom.shown_palette);
        custom.shown_hires = custom.hires_seen;
    }
    custom.drawing = custom.keep_drawing;
    copper_restart(((uint32_t)R(0x080) << 16) | R(0x082));
    custom.hires_seen = 0;
}

void custom_line_start(void) {
    if (custom.line == 0) custom_raise(0x0020);                 /* vertical blank */
    if (custom.dmacon & 0x0080 && custom.dmacon & 0x0200) copper_run(0);
}

/* ---- drawing */

/* A sprite's block for a line: its DMA list walked from the pointer register, block by block (a POS and CTL word, then
   two words a line, the next block's POS and CTL after the last line; two words of 0 end the list), as the hardware's
   sprite DMA goes on after a block ends so a sprite is used again lower down. Gives the block's first line's data, its
   CTL and its first line, or 0 when no block covers the line. */
static uint32_t sprite_block(int s, int line, uint16_t *ctl_out, int *vstart_out, int *hstart_out) {
    uint32_t pt = ((uint32_t)R(0x120 + s * 4) << 16) | R(0x122 + s * 4);
    for (int blocks = 0; pt && blocks < 64; blocks++) {
        uint16_t pos = chip_word(pt), ctl = chip_word(pt + 2);
        if (!pos && !ctl) return 0;
        int vstart = (pos >> 8) | ((ctl & 4) << 6);
        int vstop = (ctl >> 8) | ((ctl & 2) << 7);
        if (vstop <= vstart) return 0;
        if (line >= vstart && line < vstop) {
            *ctl_out = ctl;
            *vstart_out = vstart;
            *hstart_out = ((pos & 0xff) << 1) | (ctl & 1);
            return pt + 4;
        }
        if (line < vstart) return 0;
        pt += 4 + (vstop - vstart) * 4;
    }
    return 0;
}

static void draw_sprites(int vis) {
    if (custom.hide_sprites) return;
    if (!((custom.dmacon & 0x0220) == 0x0220)) return;
    uint8_t *row = custom.pixels[vis];
    for (int s = 7; s >= 0; s--) {
        uint16_t ctl;
        int vstart, hstart;
        uint32_t data = sprite_block(s, custom.line, &ctl, &vstart, &hstart);
        if (!data) continue;
        int k = custom.line - vstart;
        uint16_t a = chip_word(data + k * 4), b = chip_word(data + 2 + k * 4);
        uint16_t c = 0, d = 0;
        int attached = (s & 1) && (ctl & 0x80);
        if (attached) {
            /* the odd sprite of a pair is drawn with its even partner's bits below */
            uint16_t ectl;
            int ev, eh;
            uint32_t edata = sprite_block(s - 1, custom.line, &ectl, &ev, &eh);
            if (edata) { c = chip_word(edata + (custom.line - ev) * 4); d = chip_word(edata + 2 + (custom.line - ev) * 4); }
        }
        for (int x = 0; x < 16; x++) {
            int bit = 15 - x;
            int ci = ((a >> bit) & 1) | (((b >> bit) & 1) << 1);
            int px = hstart - 0x81 + x - 1;
            if (px < 0 || px >= 320) continue;
            if (attached) {
                int lo = ((c >> bit) & 1) | (((d >> bit) & 1) << 1);
                int all = lo | (ci << 2);
                if (!all) continue;
                row[px * 2] = row[px * 2 + 1] = 16 + all;
            } else if (ci) {
                row[px * 2] = row[px * 2 + 1] = 16 + (s >> 1) * 4 + ci;
            }
        }
        if (attached) s--;
    }
}

#define COLOUR_CLOCKS_A_LINE 227.5
#define LEAST_PERIOD 124

/* A channel's buffer in colour clocks: LEN words (0 is 65536) of two samples, each PER colour clocks */
static double audio_buffer(int n) {
    unsigned int len = R(0x0a4 + n * 16), per = R(0x0a6 + n * 16);
    if (!len) len = 0x10000;
    if (per < LEAST_PERIOD) per = LEAST_PERIOD;
    return (double)len * 2 * per;
}

/* The audio channels: an interrupt as a channel's DMA starts, and each time it has played its buffer */
static void audio_line(void) {
    for (int n = 0; n < 4; n++) {
        int on = (custom.dmacon & 0x0200) && (custom.dmacon & (1 << n));
        if (!on) { custom.aud_on[n] = 0; continue; }
        if (!custom.aud_on[n]) {
            custom.aud_on[n] = 1;
            custom.aud_left[n] = audio_buffer(n);
            custom_raise(0x0080 << n);
            continue;
        }
        custom.aud_left[n] -= COLOUR_CLOCKS_A_LINE;
        if (custom.aud_left[n] <= 0) {
            custom.aud_left[n] += audio_buffer(n);
            custom_raise(0x0080 << n);
        }
    }
}

void custom_line_end(void) {
    audio_line();
    if (custom.dmacon & 0x0080 && custom.dmacon & 0x0200) copper_run(227);
    uint16_t con0 = R(0x100);
    int planes = (con0 >> 12) & 7;
    int hires = con0 & 0x8000;
    uint16_t diwstrt = R(0x08e) ? R(0x08e) : 0x2c81, diwstop = R(0x090) ? R(0x090) : 0x2cc1;
    int vstart = diwstrt >> 8, vstop = (diwstop >> 8) | ((diwstop & 0x8000) ? 0 : 0x100);
    int line = custom.line;
    int vis = line - VISIBLE_FIRST;
    int visible = vis >= 0 && vis < VISIBLE_LINES;
    if (visible) {
        memcpy(custom.line_palette[vis], custom.palette, sizeof custom.palette);
        memset(custom.pixels[vis], 0, FRAME_WIDTH);
    }
    if (line >= vstart && line < vstop && planes && (custom.dmacon & 0x0300) == 0x0300) {
        int ddfstrt = R(0x092) & 0xfc, ddfstop = R(0x094) & 0xfc;
        /* Words a line (HRM): lores (stop - start) / 8 + 1, hires (stop - start) / 4 + 2 */
        int words = hires ? (ddfstop - ddfstrt) / 4 + 2 : (ddfstop - ddfstrt) / 8 + 1;
        if (words < 0) words = 0;
        if (words > 64) words = 64;
        uint32_t ptr[6];
        for (int p = 0; p < planes; p++) ptr[p] = ((uint32_t)R(0x0e0 + p * 4) << 16) | R(0x0e2 + p * 4);
        if (visible && custom.drawing) {
            if (hires) custom.hires_seen = 1;
            uint8_t *row = custom.pixels[vis];
            uint16_t scroll = R(0x102);
            /* the lores beam position of the first fetched pixel: DDFSTRT $38 lores and $3C hires both start at $81 */
            int first = ddfstrt * 2 + (hires ? 9 : 17);
            int hstart = diwstrt & 0xff, hstop = (diwstop & 0xff) | 0x100;
            int nbits = words * 16;
            for (int x = 0; x < FRAME_WIDTH; x++) {
                int h = 0x81 + (x >> 1);                  /* lores beam position of this half-pixel */
                if (h < hstart || h >= hstop) continue;
                int ci = 0;
                for (int p = 0; p < planes; p++) {
                    int sh = (p & 1) ? ((scroll >> 4) & 15) : (scroll & 15);
                    int bit = hires ? ((h - first - sh) * 2 + (x & 1)) : (h - first - sh);
                    if (bit < 0 || bit >= nbits) continue;
                    uint16_t w = chip_word(ptr[p] + (bit >> 4) * 2);
                    if ((w >> (15 - (bit & 15))) & 1) ci |= 1 << p;
                }
                row[x] = ci & 31;
            }
        }
        for (int p = 0; p < planes; p++) {
            int16_t mod = (int16_t)R((p & 1) ? 0x10a : 0x108);
            uint32_t np = (ptr[p] + words * 2 + mod) & 0x7fffe;
            R(0x0e0 + p * 4) = np >> 16;
            R(0x0e2 + p * 4) = np & 0xffff;
        }
    }
    if (visible && custom.drawing) draw_sprites(vis);
}
