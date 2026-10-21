/* The blitter, done at once when BLTSIZE is written, then its interrupt (INTREQ bit 6) raised. Area mode follows
   UAE's blitter_dofast / blitter_dofast_desc: the first and last word masks on A, the
   held previous A and B words carried between blits, the minterm, inclusive and exclusive fill (descending), and
   the pointers and data registers left where the blit ended, as the hardware leaves them. Line mode follows UAE's
   classic line routine: the error term in BLTAPT stepped by BLTAMOD/BLTBMOD, the octant from BLTCON1, one dot per
   line with SING, the texture from BLTBDAT, C read and D written at the dot's word (C must be enabled). */
#include "a500.h"

#define R(off) custom.regs[(off) >> 1]

static uint16_t aold, bold;          /* the previous A and B words, for the shifts (persist between blits) */
static uint8_t filltable[256][4][2]; /* fill results per byte: [data][mode * 2 + carry] = { out, carry out } */
static int fill_built;

static void build_filltable(void) {
    for (int d = 0; d < 256; d++) {
        for (int i = 0; i < 4; i++) {
            int fc = i & 1;
            uint8_t data = d;
            for (unsigned int m = 1; m != 0x100; m <<= 1) {
                uint8_t tmp = data;
                if (fc) {
                    if (i & 2) data |= m; else data ^= m;
                }
                if (tmp & m) fc = !fc;
            }
            filltable[d][i][0] = data;
            filltable[d][i][1] = fc;
        }
    }
    fill_built = 1;
}

static uint16_t minterm(uint16_t a, uint16_t b, uint16_t c, uint8_t mt) {
    uint16_t d = 0;
    if (mt & 0x01) d |= ~a & ~b & ~c;
    if (mt & 0x02) d |= ~a & ~b & c;
    if (mt & 0x04) d |= ~a & b & ~c;
    if (mt & 0x08) d |= ~a & b & c;
    if (mt & 0x10) d |= a & ~b & ~c;
    if (mt & 0x20) d |= a & ~b & c;
    if (mt & 0x40) d |= a & b & ~c;
    if (mt & 0x80) d |= a & b & c;
    return d;
}

static uint32_t reg_ptr(int off) { return (((uint32_t)R(off) << 16) | R(off + 2)) & 0x7fffe; }
static void set_ptr(int off, uint32_t v) { v &= 0x7fffe; R(off) = v >> 16; R(off + 2) = v & 0xffff; }
static void chip_put(uint32_t a, uint16_t v) { a &= CHIP_SIZE - 2; a500_blit_write(a, v); chip[a] = v >> 8; chip[a + 1] = v; }

static void blit_area(int w, int h) {
    uint16_t con0 = R(0x040), con1 = R(0x042);
    int desc = (con1 & 2) != 0;
    int step = desc ? -2 : 2;
    int ashift = con0 >> 12, bshift = con1 >> 12;
    uint8_t mt = con0 & 0xff;
    int fill = (con1 & 0x18) != 0, ife = (con1 & 8) != 0 && (con1 & 0x18) != 0x18;
    int usea = con0 & 0x800, useb = con0 & 0x400, usec = con0 & 0x200, used = con0 & 0x100;
    uint32_t apt = reg_ptr(0x050), bpt = reg_ptr(0x04c), cpt = reg_ptr(0x048), dpt = reg_ptr(0x054);
    int16_t amod = R(0x064), bmod = R(0x062), cmod = R(0x060), dmod = R(0x066);
    uint16_t afwm = R(0x044), alwm = R(0x046);
    uint16_t adat = R(0x074), bdat = R(0x072), cdat = R(0x070);
    uint32_t bhold = 0;
    int zero = 1;
    if (!fill_built) build_filltable();
    for (int j = 0; j < h; j++) {
        int fc = (con1 & 4) != 0;
        for (int i = 0; i < w; i++) {
            if (usea) { adat = chip_word(apt); apt += step; }
            uint16_t a = adat;
            if (i == 0) a &= afwm;
            if (i == w - 1) a &= alwm;
            uint16_t ahold;
            if (desc) ahold = (uint16_t)((((uint32_t)a << 16) | aold) >> (16 - ashift));
            else ahold = (uint16_t)((((uint32_t)aold << 16) | a) >> ashift);
            aold = a;
            if (useb) {
                bdat = chip_word(bpt); bpt += step;
                if (desc) bhold = (((uint32_t)bdat << 16) | bold) >> (16 - bshift);
                else bhold = (((uint32_t)bold << 16) | bdat) >> bshift;
                bold = bdat;
            } else if (j == 0 && i == 0) {
                bhold = desc ? ((((uint32_t)bdat << 16) | bold) >> (16 - bshift)) : ((((uint32_t)bold << 16) | bdat) >> bshift);
            }
            if (usec) { cdat = chip_word(cpt); cpt += step; }
            uint16_t d = minterm(ahold, (uint16_t)bhold, cdat, mt);
            if (fill) {
                int mode = ife ? 2 : 0;
                int fc1 = filltable[d & 255][mode + fc][1];
                uint16_t out = filltable[d & 255][mode + fc][0] | (filltable[d >> 8][mode + fc1][0] << 8);
                fc = filltable[d >> 8][mode + fc1][1];
                d = out;
            }
            if (d) zero = 0;
            if (used) { chip_put(dpt, d); dpt += step; }
            R(0x000) = d;     /* BLTDDAT */
        }
        if (usea) apt += desc ? -amod : amod;
        if (useb) bpt += desc ? -bmod : bmod;
        if (usec) cpt += desc ? -cmod : cmod;
        if (used) dpt += desc ? -dmod : dmod;
    }
    if (usea) set_ptr(0x050, apt);
    if (useb) set_ptr(0x04c, bpt);
    if (usec) set_ptr(0x048, cpt);
    if (used) set_ptr(0x054, dpt);
    R(0x074) = adat; R(0x072) = bdat; R(0x070) = cdat;
    /* BZERO (DMACONR bit 13) */
    custom.dmacon = zero ? (custom.dmacon | 0x2000) : (custom.dmacon & ~0x2000);
}

static void blit_line(int length) {
    uint16_t con0 = R(0x040), con1 = R(0x042);
    uint8_t mt = con0 & 0xff;
    int usec = con0 & 0x200;
    uint32_t cpt = reg_ptr(0x048), dpt = reg_ptr(0x054);
    int16_t amod = R(0x064), bmod = R(0x062), cmod = R(0x060);
    int32_t apt = (int32_t)(((uint32_t)R(0x050) << 16) | R(0x052));
    apt = (int16_t)(apt & 0xffff) | (apt & 0xffff0000);
    int16_t err = (int16_t)R(0x052);
    uint16_t adat = R(0x074), bdat = R(0x072), cdat = R(0x070);
    int ashift = con0 >> 12;
    int bshift = con1 >> 12;
    uint16_t texture = (uint16_t)((bdat >> bshift) | (bdat << (16 - bshift)));
    int sign = (con1 & 0x40) != 0;
    int sing = (con1 & 2) != 0;
    int sud = con1 & 0x10, sul = con1 & 0x08, aul = con1 & 0x04;
    int onedot = 0;
    (void)apt;
    for (int n = 0; n < length; n++) {
        if (usec) cdat = chip_word(cpt);
        uint16_t a = (uint16_t)(adat >> ashift);
        uint16_t b = (texture & 1) ? 0xffff : 0;
        if (sing && onedot) a = 0;
        onedot = 1;
        uint16_t d = minterm(a, b, cdat, mt);
        if (usec) chip_put(dpt, d);
        R(0x000) = d;
        /* step: the error term, then the minor axis when it is not negative, then the major axis */
        /* As UAE's classic routine: SUD set, the minor axis is Y (SUL: up) and the major X (AUL: left); clear, the
           minor axis is X (SUL: left) and the major Y (AUL: up). A move in Y allows the next dot (SING). */
        if (!sign) {
            err += amod;
            if (sud) { if (sul) cpt -= cmod; else cpt += cmod; onedot = 0; }
            else if (sul) { if (ashift-- == 0) { ashift = 15; cpt -= 2; } }
            else { if (++ashift == 16) { ashift = 0; cpt += 2; } }
        } else err += bmod;
        if (sud) {
            if (aul) { if (ashift-- == 0) { ashift = 15; cpt -= 2; } }
            else { if (++ashift == 16) { ashift = 0; cpt += 2; } }
        } else { if (aul) cpt -= cmod; else cpt += cmod; onedot = 0; }
        sign = err < 0;
        texture = (uint16_t)((texture << 1) | (texture >> 15));
        dpt = cpt;
    }
    R(0x052) = (uint16_t)err;
    set_ptr(0x048, cpt);
    set_ptr(0x054, dpt);
    R(0x040) = (R(0x040) & 0x0fff) | (ashift << 12);
    R(0x042) = (R(0x042) & ~0x40) | (sign ? 0x40 : 0);
    R(0x070) = cdat;
}

void blitter_start(void) {
    uint16_t size = R(0x058);
    int h = (size >> 6) & 1023;
    int w = size & 63;
    if (!h) h = 1024;
    if (!w) w = 64;
    if (!(custom.dmacon & 0x0040) || !(custom.dmacon & 0x0200)) {
        /* blitter DMA off: the blit waits (rare); done here regardless, as the OS turns it on before blitting */
    }
    if (R(0x042) & 1) blit_line(h);
    else blit_area(w, h);
    custom_raise(0x0040);
}
