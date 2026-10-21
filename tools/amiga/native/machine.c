/*
 * The C side of the machine (tools/amiga.py): 512 KB of chip memory, 8 MB of fast memory at $200000 (for programs
 * that run under AmigaOS and want more than chip), a trap table checked before every instruction anywhere in the
 * 24-bit space, and calls out to Python for the custom chips and CIAs. Built with Musashi as libmachine.dylib.
 */
#include <stdint.h>
#include <string.h>
#include "m68k.h"

#define CHIP 0x80000
#define FAST_BASE 0x200000
#define FAST_SIZE 0x800000
#define SLOW_BASE 0xc00000
#define SLOW_SIZE 0x80000
#define ROM_BASE 0xf80000
#define ROM_SIZE 0x80000

uint8_t machine_mem[CHIP];
uint8_t machine_fast_mem[FAST_SIZE];
/* Kickstart mode (machine_rom_enable): a ROM at $F80000, shown at $0 too while the overlay is on (as after a
   reset, until CIA-A's OVL bit is cleared), and the A500's 512 KB of slow memory at $C00000 */
uint8_t machine_rom_mem[ROM_SIZE];
uint8_t machine_slow_mem[SLOW_SIZE];
static int rom_on, overlay, slow_on;
static uint8_t traps[0x1000000 / 2];
static uint8_t covered[CHIP / 2];      /* instructions executed, for coverage */
static uint32_t counts[CHIP / 2];      /* executions per instruction, for profiling */
typedef unsigned int (*io_read_fn)(unsigned int addr, int size);
typedef void (*io_write_fn)(unsigned int addr, unsigned int value, int size);
typedef void (*trap_fn)(unsigned int pc);
static io_read_fn io_read;
static io_write_fn io_write;
static trap_fn trap_cb;
static unsigned int unmapped_count, unmapped_last;

/* Watchpoints: accesses to [watch_lo, watch_hi) are logged with the instruction's address */
#define WATCH_MAX 1000000
typedef struct { uint32_t pc, addr; uint8_t size, write; } access_t;
static access_t watch_log[WATCH_MAX];
static unsigned int watch_count, watch_lo, watch_hi;

void machine_watch(unsigned int lo, unsigned int hi) { watch_lo = lo; watch_hi = hi; watch_count = 0; }
unsigned int machine_watch_count(void) { return watch_count; }
access_t *machine_watch_log(void) { return watch_log; }
void machine_watch_clear(void) { watch_count = 0; }

static void watch(unsigned int a, int size, int write) {
    if (a >= watch_lo && a < watch_hi && watch_count < WATCH_MAX) {
        access_t *e = &watch_log[watch_count++];
        e->pc = m68k_get_reg(NULL, M68K_REG_PPC); e->addr = a; e->size = size; e->write = write;
    }
}

void machine_init(io_read_fn r, io_write_fn w, trap_fn t) {
    io_read = r; io_write = w; trap_cb = t;
    memset(machine_mem, 0, sizeof machine_mem);
    memset(machine_fast_mem, 0, sizeof machine_fast_mem);
    memset(traps, 0, sizeof traps);
    m68k_init();
    m68k_set_cpu_type(M68K_CPU_TYPE_68000);
}

uint8_t *machine_memory(void) { return machine_mem; }
uint8_t *machine_rom(void) { return machine_rom_mem; }
uint8_t *machine_slow(void) { return machine_slow_mem; }
void machine_rom_enable(int rom, int slow) { rom_on = rom; overlay = rom; slow_on = slow; memset(machine_slow_mem, 0, sizeof machine_slow_mem); }
void machine_set_overlay(int on) { overlay = on; }
uint8_t *machine_fast(void) { return machine_fast_mem; }
void machine_set_trap(unsigned int addr, int on) { traps[(addr & 0xffffff) >> 1] = (uint8_t)on; }
unsigned int machine_unmapped(void) { return unmapped_count; }
unsigned int machine_unmapped_last(void) { return unmapped_last; }

uint8_t *machine_coverage(void) { return covered; }
void machine_clear_coverage(void) { memset(covered, 0, sizeof covered); memset(counts, 0, sizeof counts); }
uint32_t *machine_counts(void) { return counts; }

void machine_instr_hook(unsigned int pc) {
    pc &= 0xffffff;
    if (pc < CHIP) {
        covered[pc >> 1] = 1;
        counts[pc >> 1]++;
    }
    if (traps[pc >> 1]) trap_cb(pc);
}

static int is_fast(unsigned int a) { return a >= FAST_BASE && a < FAST_BASE + FAST_SIZE; }


static int is_io(unsigned int a) { return (a >= 0xdff000 && a < 0xe00000) || (a >= 0xbe0000 && a < 0xc00000); }

static unsigned int rd_bytes(uint8_t *m, int size) {
    if (size == 1) return m[0];
    if (size == 2) return (m[0] << 8) | m[1];
    return ((unsigned)m[0] << 24) | (m[1] << 16) | (m[2] << 8) | m[3];
}

static void wr_bytes(uint8_t *m, unsigned int v, int size) {
    if (size == 1) { m[0] = v; return; }
    if (size == 2) { m[0] = v >> 8; m[1] = v; return; }
    m[0] = v >> 24; m[1] = v >> 16; m[2] = v >> 8; m[3] = v;
}

static unsigned int rd(unsigned int a, int size) {
    a &= 0xffffff;
    if (watch_hi) watch(a, size, 0);
    if (rom_on) {
        if (overlay && a + size <= ROM_SIZE) return rd_bytes(machine_rom_mem + a, size);
        if (a >= ROM_BASE) return rd_bytes(machine_rom_mem + (a - ROM_BASE), size);
        if (slow_on && a >= SLOW_BASE && a + size <= SLOW_BASE + SLOW_SIZE) return rd_bytes(machine_slow_mem + (a - SLOW_BASE), size);
        /* No expansion boards: the autoconfig space reads all ones */
        if (a >= 0xe80000 && a < 0xf00000) return size == 1 ? 0xff : size == 2 ? 0xffff : 0xffffffff;
    }
    if (a < CHIP) {
        if (size == 1) return machine_mem[a];
        if (size == 2) return (machine_mem[a] << 8) | machine_mem[(a + 1) & (CHIP - 1)];
        return ((unsigned)machine_mem[a] << 24) | (machine_mem[(a + 1) & (CHIP - 1)] << 16) | (machine_mem[(a + 2) & (CHIP - 1)] << 8) | machine_mem[(a + 3) & (CHIP - 1)];
    }
    if (is_fast(a) && is_fast(a + size - 1)) {
        uint8_t *m = machine_fast_mem + (a - FAST_BASE);
        if (size == 1) return m[0];
        if (size == 2) return (m[0] << 8) | m[1];
        return ((unsigned)m[0] << 24) | (m[1] << 16) | (m[2] << 8) | m[3];
    }
    if (is_io(a)) {
        if (size == 4) return (io_read(a, 2) << 16) | io_read(a + 2, 2);
        return io_read(a, size);
    }
    unmapped_count++; unmapped_last = a;
    return 0;
}

static void wr(unsigned int a, unsigned int v, int size) {
    a &= 0xffffff;
    if (watch_hi) watch(a, size, 1);
    if (rom_on) {
        if (a >= ROM_BASE) return;
        if (slow_on && a >= SLOW_BASE && a + size <= SLOW_BASE + SLOW_SIZE) { wr_bytes(machine_slow_mem + (a - SLOW_BASE), v, size); return; }
    }
    if (a < CHIP) {
        if (size == 1) { machine_mem[a] = v; return; }
        if (size == 2) { machine_mem[a] = v >> 8; machine_mem[(a + 1) & (CHIP - 1)] = v; return; }
        machine_mem[a] = v >> 24; machine_mem[(a + 1) & (CHIP - 1)] = v >> 16;
        machine_mem[(a + 2) & (CHIP - 1)] = v >> 8; machine_mem[(a + 3) & (CHIP - 1)] = v;
        return;
    }
    if (is_fast(a) && is_fast(a + size - 1)) {
        uint8_t *m = machine_fast_mem + (a - FAST_BASE);
        if (size == 1) { m[0] = v; return; }
        if (size == 2) { m[0] = v >> 8; m[1] = v; return; }
        m[0] = v >> 24; m[1] = v >> 16; m[2] = v >> 8; m[3] = v;
        return;
    }
    if (is_io(a)) {
        if (size == 4) { io_write(a, v >> 16, 2); io_write(a + 2, v & 0xffff, 2); return; }
        io_write(a, v, size);
        return;
    }
    unmapped_count++; unmapped_last = a;
}

unsigned int m68k_read_memory_8(unsigned int a) { return rd(a, 1); }
unsigned int m68k_read_memory_16(unsigned int a) { return rd(a, 2); }
unsigned int m68k_read_memory_32(unsigned int a) { return rd(a, 4); }
void m68k_write_memory_8(unsigned int a, unsigned int v) { wr(a, v, 1); }
void m68k_write_memory_16(unsigned int a, unsigned int v) { wr(a, v, 2); }
void m68k_write_memory_32(unsigned int a, unsigned int v) { wr(a, v, 4); }
unsigned int m68k_read_disassembler_8(unsigned int a) { return rd(a, 1); }
unsigned int m68k_read_disassembler_16(unsigned int a) { return rd(a, 2); }
unsigned int m68k_read_disassembler_32(unsigned int a) { return rd(a, 4); }
