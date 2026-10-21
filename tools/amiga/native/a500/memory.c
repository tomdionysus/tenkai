/* The A500's memory map: chip memory, the trapdoor's slow memory, the ROM and its reset overlay, the CIAs and the
   custom chips. Unmapped space reads 0 (the empty autoconfig space all ones, so expansion.library finds no boards). */
#include <string.h>
#include "a500.h"
#include "m68k.h"

uint8_t chip[CHIP_SIZE];
uint8_t slow[SLOW_SIZE];
uint8_t rom[ROM_SIZE];
uint8_t scratch[SCRATCH_SIZE];
int overlay = 1;

uint8_t *mem_pointer(unsigned int a) {
    a &= 0xffffff;
    if (overlay && a < ROM_SIZE) return rom + a;
    if (a < CHIP_SIZE) return chip + a;
    if (a >= SLOW_BASE && a < SLOW_BASE + SLOW_SIZE) return slow + (a - SLOW_BASE);
    if (a >= ROM_BASE) return rom + (a - ROM_BASE);
    if (a >= SCRATCH_BASE && a < SCRATCH_BASE + SCRATCH_SIZE) return scratch + (a - SCRATCH_BASE);
    return 0;
}

unsigned int chip_word(unsigned int a) {
    a &= CHIP_SIZE - 2;
    return (chip[a] << 8) | chip[a + 1];
}

static unsigned int io_read(unsigned int a, int size) {
    if (a >= 0xdff000) return custom_read(a & 0x1ff, size);
    /* CIA-A answers on odd bytes ($BFE001), CIA-B on even ($BFD000); the register is address bits 8-11 */
    int reg = (a >> 8) & 0xf;
    if (size == 2) {
        unsigned int hi = !(a & 0x2000) ? cia_read(&ciab, reg) : 0xff;
        unsigned int lo = !(a & 0x1000) ? cia_read(&ciaa, reg) : 0xff;
        return (hi << 8) | lo;
    }
    if (!(a & 0x1000) && (a & 1)) return cia_read(&ciaa, reg);
    if (!(a & 0x2000) && !(a & 1)) return cia_read(&ciab, reg);
    return 0xff;
}

static void io_write(unsigned int a, unsigned int v, int size) {
    if (a >= 0xdff000) { custom_write(a & 0x1ff, v, size); return; }
    int reg = (a >> 8) & 0xf;
    if (size == 2) {
        if (!(a & 0x2000)) cia_write(&ciab, reg, (v >> 8) & 0xff);
        if (!(a & 0x1000)) cia_write(&ciaa, reg, v & 0xff);
        return;
    }
    if (!(a & 0x1000) && (a & 1)) cia_write(&ciaa, reg, v & 0xff);
    else if (!(a & 0x2000) && !(a & 1)) cia_write(&ciab, reg, v & 0xff);
}

static int is_io(unsigned int a) {
    return (a >= 0xdff000 && a < 0xe00000) || (a >= 0xbf0000 && a < 0xc00000);
}

unsigned int mem_read(unsigned int a, int size) {
    a &= 0xffffff;
    uint8_t *p = mem_pointer(a);
    if (p) {
        uint8_t *q = mem_pointer(a + size - 1);
        if (q == p + size - 1) {
            if (size == 1) return p[0];
            if (size == 2) return (p[0] << 8) | p[1];
            return ((unsigned)p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3];
        }
    }
    if (is_io(a)) {
        if (size == 4) return (io_read(a, 2) << 16) | io_read(a + 2, 2);
        return io_read(a, size);
    }
    if (a >= 0xe80000 && a < 0xf00000) return size == 1 ? 0xff : size == 2 ? 0xffff : 0xffffffff;
    return 0;
}

void mem_write(unsigned int a, unsigned int v, int size) {
    a &= 0xffffff;
    if (a >= ROM_BASE) return;
    int saved = overlay;
    overlay = 0;                    /* writes under the overlay go to chip memory */
    uint8_t *p = mem_pointer(a);
    overlay = saved;
    if (p && (a < CHIP_SIZE || (a >= SLOW_BASE && a < SLOW_BASE + SLOW_SIZE))) {
        if (size == 1) { p[0] = v; return; }
        if (size == 2) { p[0] = v >> 8; p[1] = v; return; }
        p[0] = v >> 24; p[1] = v >> 16; p[2] = v >> 8; p[3] = v;
        return;
    }
    if (is_io(a)) {
        if (size == 4) { io_write(a, v >> 16, 2); io_write(a + 2, v & 0xffff, 2); return; }
        io_write(a, v, size);
    }
}

/* The CPU's accesses also go past the watch (main.c); the disassembler's and the commands' do not */
static unsigned int cpu_read(unsigned int a, int size) { unsigned int v = mem_read(a, size); a500_cpu_read(a, v, size); return v; }
static void cpu_write(unsigned int a, unsigned int v, int size) { a500_cpu_write(a, v, size); mem_write(a, v, size); }

unsigned int m68k_read_memory_8(unsigned int a) { return cpu_read(a, 1); }
unsigned int m68k_read_memory_16(unsigned int a) { return cpu_read(a, 2); }
unsigned int m68k_read_memory_32(unsigned int a) { return cpu_read(a, 4); }
void m68k_write_memory_8(unsigned int a, unsigned int v) { cpu_write(a, v, 1); }
void m68k_write_memory_16(unsigned int a, unsigned int v) { cpu_write(a, v, 2); }
void m68k_write_memory_32(unsigned int a, unsigned int v) { cpu_write(a, v, 4); }
unsigned int m68k_read_disassembler_8(unsigned int a) { return mem_read(a, 1); }
unsigned int m68k_read_disassembler_16(unsigned int a) { return mem_read(a, 2); }
unsigned int m68k_read_disassembler_32(unsigned int a) { return mem_read(a, 4); }
