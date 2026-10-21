/*
 * a500 <kickstart.rom> [df0.adf [df1.adf [df2.adf [df3.adf]]]]
 *
 * Each disk given fits a drive ("-" an empty one); DF0 is always fitted. A stock A500 has DF0 and perhaps an
 * external DF1: fit no more drives than the game's machine had, as each costs the OS chip memory.
 *
 * Runs the machine (a500.h) and takes commands on stdin, one a line, answering each with a line starting "ok" (or
 * "error") on stdout:
 *
 *   run <frames>                   run that many frames (50 a second)
 *   type <text>                    type text on the keyboard (\n is Return, \e Escape)
 *   key <code>                     press and release a raw key code (hex, e.g. 45 Escape, 4c up)
 *   keydown <code> / keyup <code>  press or release a raw key code (hex), for a key held across frames
 *   mouse <dx> <dy>                move the mouse (in mouse counts: 1 a lores pixel)
 *   button <left|right> <0|1>      a mouse button up or down
 *   click [frames]                 left button down for a few frames (default 2), then up
 *   shot <path.png>                draw the next frame and save it (320 x 256, or 640 wide if hires was shown)
 *   palettes <path.json>           the 32 colours in force on each visible line of the last drawn frame
 *   peek <addr> <len>              memory as hex (addresses and lengths hex)
 *   poke <addr> <byte...>          write bytes to memory (all hex), as a cheat or a test; answers how many
 *   dump <addr> <len> <path>       memory to a file
 *   insert <unit> <path|->         put an ADF in a drive (or empty it)
 *   format <unit> <volume name>    put an empty formatted disk in a drive
 *   addfile <unit> <name> <text>   a small file (up to 488 bytes) in that disk's root directory
 *   saveadf <unit> <path>          a drive's disk image to a file
 *   volume <name> <adf>            the disk changer: when the program opens <name>:... and it is not in a drive,
 *                                  that ADF goes into DF1 (DF0 with one drive), as a person answering would
 *   joy <dir>                      the joystick in port 1: up, down, left, right, upleft ..., still
 *   fire <0|1>                     port 1's fire button
 *   cover on|off|clear             record every instruction address run
 *   coverage <path>                add the recorded addresses to a file (one hex a line, for rd.py --code)
 *   count on|off|clear             count executions per instruction address (chip memory)
 *   counts <path>                  the counts to a file, "<address> <count>" a line
 *   watch <lo> <hi> [r|w|rw]       record the CPU's reads and writes in a range (hex), and the blitter's writes (as b,
 *                                  against the instruction that started the blit); "watch" alone stops
 *   accesses                       the instructions that touched the watched range since, then clears the list
 *   audio <path>                   log every write to DMACON and the audio registers to a file, a line each:
 *                                  frame, line, register, value (hex), the writing instruction (hex); "audio"
 *                                  alone stops and closes it
 *   regs                           the 68000's registers
 *   custom <reg> [n]               n custom chip registers' words from offset reg (hex; SPR0PT is 120)
 *   trace <n>                      run n instructions, printing each
 *   history <n>                    the last n instructions run (up to 4096)
 *   runto <addr> <frames>          run until the instruction at addr is reached (or frames have run)
 *   calls <addr[,addr...]> <path> [longs] [mem]  log every time an instruction at addr (up to 8, by commas)
 *                                  runs, without stopping: a line each, "frame line d0 d1 sr" then [longs]
 *                                  (default 4) longs from a7 (the return addresses of a subroutine's callers), then
 *                                  "m" and the long at [mem] (hex) if given, then "p" and the address and "a" and a6
 *                                  when several are logged; "calls" alone stops and closes the log
 *   quit
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <zlib.h>
#include "a500.h"
#include "m68k.h"

#define ECLOCKS_PER_LINE (709379.0 / 15625.0)

/* ---- the instruction hook (traps) */

static unsigned int history[4096];
static unsigned int history_at;

static uint8_t *covered;                   /* coverage: a bit per even address of the 24-bit space */
static int covering;
static uint32_t counts[0x40000];           /* executions per instruction address in chip memory, while counting */
static int counting;

static unsigned int stop_at = 0xffffffff;
static int stopped;

/* calls: every run of one instruction logged with the registers and the stack's top longs */
static FILE *calls_log;
static unsigned int calls_at[8] = {0xffffffff};
static int calls_count;
static int calls_longs = 4;
static unsigned int calls_mem = 0xffffffff;

static void log_call(unsigned int pc) {
    unsigned int a7 = m68k_get_reg(NULL, M68K_REG_A7);
    fprintf(calls_log, "%ld %d %x %x %x", custom.frame, custom.line, m68k_get_reg(NULL, M68K_REG_D0),
            m68k_get_reg(NULL, M68K_REG_D1), m68k_get_reg(NULL, M68K_REG_SR));
    for (int k = 0; k < calls_longs; k++) fprintf(calls_log, " %x", mem_read(a7 + 4 * k, 4));
    if (calls_mem != 0xffffffff) fprintf(calls_log, " m %08x", mem_read(calls_mem, 4));
    if (calls_count > 1) fprintf(calls_log, " p %x a %x", pc, m68k_get_reg(NULL, M68K_REG_A6));
    fputc('\n', calls_log);
}

void a500_instr_hook(unsigned int pc) {
    pc &= 0xffffff;
    if (calls_log) for (int k = 0; k < calls_count; k++) if (pc == calls_at[k]) log_call(pc);
    history[history_at++ & 4095] = pc;
    if (covering) covered[pc >> 4] |= (uint8_t)(1 << ((pc >> 1) & 7));
    if (counting && pc < 0x80000) counts[pc >> 1]++;
    if (pc == stop_at) { stopped = 1; m68k_end_timeslice(); }
    changer_trap(pc);
    trackdisk_trap(pc);
}

/* ---- CIA-A port A: /FIR1 /FIR0 /RDY /TK0 /WPRO /CHNG LED OVL */

unsigned int cia_port_a(void) {
    unsigned int v = 0xc3 | disk_status();
    if (custom.left_button) v &= ~0x40;
    if (custom.fire1) v &= ~0x80;
    return v;
}

/* JOY1DAT for a direction: right is bit 1, left bit 9; down is bit 0 xor bit 1, up bit 8 xor bit 9 (HRM) */
static uint16_t joydat(const char *d) {
    int r = strstr(d, "right") != 0, l = strstr(d, "left") != 0;
    int u = strstr(d, "up") != 0, dn = strstr(d, "down") != 0;
    int b1 = r, b9 = l, b0 = dn ^ b1, b8 = u ^ b9;
    return (uint16_t)((b9 << 9) | (b8 << 8) | (b1 << 1) | b0);
}

/* ---- coverage (every instruction address run, while on) and a watched range (reads and writes by the CPU) */

static unsigned int watch_lo = 1, watch_hi = 0;
static int watch_reads, watch_writes;
typedef struct { unsigned int pc, addr, value, count; long frame; char rw; uint8_t size; } Access;
static Access accesses[4096];
static int access_count;

static void watched(unsigned int a, unsigned int v, int size, char rw) {
    a &= 0xffffff;
    if (a + size - 1 < watch_lo || a > watch_hi) return;
    if ((rw == 'r' && !watch_reads) || (rw != 'r' && !watch_writes)) return;
    unsigned int pc = m68k_get_reg(NULL, M68K_REG_PPC) & 0xffffff;
    for (int k = 0; k < access_count; k++) {
        Access *x = &accesses[k];
        if (x->pc == pc && x->addr == a && x->rw == rw) { x->count++; x->value = v; return; }
    }
    if (access_count < 4096) accesses[access_count++] = (Access){pc, a, v, 1, custom.frame, rw, (uint8_t)size};
}

void a500_cpu_read(unsigned int a, unsigned int v, int size) { if (watch_lo <= watch_hi) watched(a, v, size, 'r'); }
void a500_cpu_write(unsigned int a, unsigned int v, int size) { if (watch_lo <= watch_hi) watched(a, v, size, 'w'); }
/* The blitter's writes, as 'b' against the instruction that started the blit (the BLTSIZE write: blits run at once) */
void a500_blit_write(unsigned int a, unsigned int v) { if (watch_lo <= watch_hi && watch_writes) watched(a, v, 2, 'b'); }

/* ---- the keyboard: raw codes sent through CIA-A's serial register, one every 40 lines */

static uint8_t keys[4096];
static int key_head, key_tail, key_wait;

static void key_push(uint8_t code) { keys[key_tail++ & 4095] = code; }

void keyboard_line(void) {
    if (key_wait > 0) { key_wait--; return; }
    if (key_head == key_tail) return;
    uint8_t code = keys[key_head++ & 4095];
    cia_serial_in(&ciaa, (uint8_t)~((code << 1) | (code >> 7)));
    key_wait = 40;
}

static int raw_code(char ch, int *shift) {
    static const char *row1 = "1234567890-=";
    static const char *qrow = "qwertyuiop";
    static const char *arow = "asdfghjkl";
    static const char *zrow = "zxcvbnm,./";
    *shift = 0;
    if (ch >= 'A' && ch <= 'Z') { *shift = 1; ch = ch - 'A' + 'a'; }
    const char *p;
    if ((p = strchr(row1, ch)) && ch) return 0x01 + (int)(p - row1);
    if ((p = strchr(qrow, ch)) && ch) return 0x10 + (int)(p - qrow);
    if ((p = strchr(arow, ch)) && ch) return 0x20 + (int)(p - arow);
    if ((p = strchr(zrow, ch)) && ch) return 0x31 + (int)(p - zrow);
    if (ch == ' ') return 0x40;
    if (ch == '\n') return 0x44;
    if (ch == 27) return 0x45;
    if (ch == '\b') return 0x41;
    return -1;
}

static void type_text(const char *s) {
    for (; *s; s++) {
        char ch = *s;
        if (ch == '\\' && s[1] == 'n') { ch = '\n'; s++; }
        else if (ch == '\\' && s[1] == 'e') { ch = 27; s++; }
        int shift, code = raw_code(ch, &shift);
        if (code < 0) continue;
        if (shift) key_push(0x60);
        key_push(code); key_push(code | 0x80);
        if (shift) key_push(0x60 | 0x80);
    }
}

/* ---- running */

static int click_frames;

static void run_frame(void) {
    custom_frame_start();
    cia_tod(&ciaa);                                  /* CIA-A counts vertical blanks */
    int over = 0;
    for (int line = 0; line < LINES; line++) {
        custom.line = line;
        custom_line_start();
        over = m68k_execute(CYCLES_PER_LINE - over) - (CYCLES_PER_LINE - over);
        if (stopped) return;
        if (over < 0) over = 0;
        custom_line_end();
        cia_tick(&ciaa, ECLOCKS_PER_LINE);
        cia_tick(&ciab, ECLOCKS_PER_LINE);
        cia_tod(&ciab);                              /* CIA-B counts horizontal syncs */
        keyboard_line();
    }
    custom.frame++;
    trackdisk_find();
    changer_find();
    changer_frame();
    if (click_frames > 0 && --click_frames == 0) custom.left_button = 0;
}

/* ---- pictures */

static int write_png(const char *path, int w, int h, const uint8_t *rgb) {
    FILE *f = fopen(path, "wb");
    if (!f) return 0;
    size_t rawlen = (size_t)(w * 3 + 1) * h;
    uint8_t *raw = malloc(rawlen);
    for (int y = 0; y < h; y++) {
        raw[y * (w * 3 + 1)] = 0;
        memcpy(raw + y * (w * 3 + 1) + 1, rgb + (size_t)y * w * 3, w * 3);
    }
    uLongf zlen = compressBound(rawlen);
    uint8_t *z = malloc(zlen);
    compress2(z, &zlen, raw, rawlen, 6);
    static const uint8_t sig[8] = {0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'};
    fwrite(sig, 1, 8, f);
    uint8_t ihdr[13] = {w >> 24, w >> 16, w >> 8, w, h >> 24, h >> 16, h >> 8, h, 8, 2, 0, 0, 0};
    const char *types[3] = {"IHDR", "IDAT", "IEND"};
    const uint8_t *datas[3] = {ihdr, z, 0};
    uLong lens[3] = {13, zlen, 0};
    for (int k = 0; k < 3; k++) {
        uint8_t be[4] = {lens[k] >> 24, lens[k] >> 16, lens[k] >> 8, lens[k]};
        fwrite(be, 1, 4, f);
        fwrite(types[k], 1, 4, f);
        if (lens[k]) fwrite(datas[k], 1, lens[k], f);
        uLong crc = crc32(0, (const Bytef *)types[k], 4);
        if (lens[k]) crc = crc32(crc, datas[k], lens[k]);
        uint8_t c[4] = {crc >> 24, crc >> 16, crc >> 8, crc};
        fwrite(c, 1, 4, f);
    }
    fclose(f);
    free(raw); free(z);
    return 1;
}

/* A frame's colour numbers through its lines' palettes, as a PNG */
static int write_frame(const char *path, uint8_t pixels[VISIBLE_LINES][FRAME_WIDTH], uint16_t palette[VISIBLE_LINES][32], int hires) {
    int w = hires ? 640 : 320, h = VISIBLE_LINES;
    uint8_t *rgb = malloc((size_t)w * h * 3);
    for (int y = 0; y < h; y++) {
        for (int x = 0; x < w; x++) {
            uint8_t ci = pixels[y][hires ? x : x * 2];
            uint16_t c = palette[y][ci & 31];
            uint8_t *o = rgb + ((size_t)y * w + x) * 3;
            o[0] = ((c >> 8) & 15) * 17; o[1] = ((c >> 4) & 15) * 17; o[2] = (c & 15) * 17;
        }
    }
    int ok = write_png(path, w, h, rgb);
    free(rgb);
    return ok;
}

/* The next frame, drawn and written (the machine runs a frame) */
static int shot(const char *path) {
    int keep = custom.keep_drawing;
    custom.keep_drawing = custom.drawing = 1;
    run_frame();
    custom.keep_drawing = custom.drawing = keep;
    return write_frame(path, custom.pixels, custom.line_palette, custom.hires_seen);
}

/* The frame on screen now, written without running the machine (needs drawing on since before that frame) */
static int frame(const char *path) {
    if (!custom.keep_drawing) return 0;
    return write_frame(path, custom.shown, custom.shown_palette, custom.shown_hires);
}

static int palettes(const char *path) {
    FILE *f = fopen(path, "w");
    if (!f) return 0;
    fprintf(f, "[\n");
    for (int y = 0; y < VISIBLE_LINES; y++) {
        fprintf(f, " [");
        for (int i = 0; i < 32; i++) fprintf(f, "%s\"%03x\"", i ? "," : "", custom.line_palette[y][i]);
        fprintf(f, "]%s\n", y < VISIBLE_LINES - 1 ? "," : "");
    }
    fprintf(f, "]\n");
    fclose(f);
    return 1;
}

int main(int argc, char **argv) {
    if (argc < 2) {
        fprintf(stderr, "usage: a500 <kickstart.rom> [df0.adf [df1.adf [df2.adf [df3.adf]]]]\n");
        return 2;
    }
    FILE *f = fopen(argv[1], "rb");
    if (!f) { fprintf(stderr, "a500: cannot read %s\n", argv[1]); return 1; }
    size_t n = fread(rom, 1, ROM_SIZE, f);
    fclose(f);
    if (n == 0x40000) memcpy(rom + 0x40000, rom, 0x40000);      /* a 256 KB ROM shows twice */
    /* Each disk argument fits a drive (DF0 always); "-" fits an empty drive */
    for (int u = 0; u < 4 && u + 2 < argc; u++) {
        if (!trackdisk_insert(u, argv[u + 2])) { fprintf(stderr, "a500: cannot read %s\n", argv[u + 2]); return 1; }
        drive_count = u + 1;
    }
    custom_reset();
    cia_reset(&ciaa, 1);
    cia_reset(&ciab, 0);
    overlay = 1;
    m68k_init();
    m68k_set_cpu_type(M68K_CPU_TYPE_68000);
    m68k_pulse_reset();
    setvbuf(stdout, 0, _IOLBF, 0);

    char line[8192];
    while ((calls_log ? fflush(calls_log) : 0, fgets(line, sizeof line, stdin))) {
        line[strcspn(line, "\r\n")] = 0;
        char cmd[32] = {0};
        sscanf(line, "%31s", cmd);
        const char *rest = line + strlen(cmd);
        while (*rest == ' ') rest++;
        if (!strcmp(cmd, "run")) {
            long frames = atol(rest);
            for (long k = 0; k < frames; k++) run_frame();
            printf("ok frame %ld pc %x\n", custom.frame, m68k_get_reg(NULL, M68K_REG_PC));
        } else if (!strcmp(cmd, "type")) {
            type_text(rest);
            printf("ok\n");
        } else if (!strcmp(cmd, "key")) {
            int code = (int)strtol(rest, 0, 16);
            key_push(code); key_push(code | 0x80);
            printf("ok\n");
        } else if (!strcmp(cmd, "keydown") || !strcmp(cmd, "keyup")) {
            int code = (int)strtol(rest, 0, 16) & 0x7f;
            key_push(cmd[3] == 'u' ? code | 0x80 : code);
            printf("ok\n");
        } else if (!strcmp(cmd, "mouse")) {
            int dx = 0, dy = 0;
            sscanf(rest, "%d %d", &dx, &dy);
            custom.mouse_x = (custom.mouse_x + dx) & 0xff;
            custom.mouse_y = (custom.mouse_y + dy) & 0xff;
            printf("ok\n");
        } else if (!strcmp(cmd, "button")) {
            char which[16] = {0}; int down = 0;
            sscanf(rest, "%15s %d", which, &down);
            if (!strcmp(which, "right")) custom.right_button = down; else custom.left_button = down;
            printf("ok\n");
        } else if (!strcmp(cmd, "click")) {
            int frames = atoi(rest);
            custom.left_button = 1;
            click_frames = frames > 0 ? frames : 2;
            printf("ok\n");
        } else if (!strcmp(cmd, "joy")) {
            custom.joy1 = joydat(rest);
            printf("ok %04x\n", custom.joy1);
        } else if (!strcmp(cmd, "fire")) {
            custom.fire1 = atoi(rest) != 0;
            printf("ok\n");
        } else if (!strcmp(cmd, "cover")) {
            if (!covered) covered = calloc(1 << 20, 1);
            if (!strcmp(rest, "clear")) memset(covered, 0, 1 << 20);
            else covering = strcmp(rest, "off") != 0;
            printf("ok\n");
        } else if (!strcmp(cmd, "count")) {
            if (!strcmp(rest, "clear")) memset(counts, 0, sizeof counts);
            else counting = strcmp(rest, "off") != 0;
            printf("ok\n");
        } else if (!strcmp(cmd, "counts")) {
            /* executions per instruction address (chip memory) to a file: "<address hex> <count>" a line */
            FILE *o = fopen(rest, "w");
            if (!o) { printf("error %s\n", rest); continue; }
            long n = 0;
            for (unsigned int k = 0; k < 0x40000; k++) if (counts[k]) { fprintf(o, "%x %u\n", k << 1, counts[k]); n++; }
            fclose(o);
            printf("ok %ld addresses\n", n);
        } else if (!strcmp(cmd, "coverage")) {
            /* the covered addresses added to a file, one hex address a line (rd.py --code) */
            static uint8_t seen[1 << 20];
            memset(seen, 0, sizeof seen);
            FILE *in = fopen(rest, "r");
            unsigned int a; long before = 0, total = 0;
            if (in) { while (fscanf(in, "%x", &a) == 1) { seen[(a & 0xffffff) >> 4] |= 1 << ((a >> 1) & 7); before++; } fclose(in); }
            if (covered) for (int k = 0; k < (1 << 20); k++) seen[k] |= covered[k];
            FILE *o = fopen(rest, "w");
            if (!o) { printf("error %s\n", rest); continue; }
            for (unsigned int k = 0; k < (1u << 20); k++)
                for (int b = 0; b < 8; b++) if (seen[k] & (1 << b)) { fprintf(o, "%x\n", (k << 4) | (b << 1)); total++; }
            fclose(o);
            printf("ok %ld addresses, %ld new\n", total, total - before);
        } else if (!strcmp(cmd, "watch")) {
            char mode[8] = "rw";
            watch_lo = 1; watch_hi = 0;
            sscanf(rest, "%x %x %7s", &watch_lo, &watch_hi, mode);
            watch_reads = strchr(mode, 'r') != 0; watch_writes = strchr(mode, 'w') != 0;
            access_count = 0;
            printf("ok\n");
        } else if (!strcmp(cmd, "accesses")) {
            /* each instruction that touched the watched range: pc, r/w, address, size, count, last value, first frame */
            char buf[256];
            for (int k = 0; k < access_count; k++) {
                Access *x = &accesses[k];
                m68k_disassemble(buf, x->pc, M68K_CPU_TYPE_68000);
                printf("  %06x %c %06x.%d x%u last %x frame %ld  %s\n", x->pc, x->rw, x->addr, x->size, x->count, x->value, x->frame, buf);
            }
            access_count = 0;
            printf("ok\n");
        } else if (!strcmp(cmd, "sprites")) {
            custom.hide_sprites = atoi(rest) == 0;
            printf("ok\n");
        } else if (!strcmp(cmd, "shot")) {
            printf(shot(rest) ? "ok %s\n" : "error %s\n", rest);
        } else if (!strcmp(cmd, "drawing")) {
            custom.keep_drawing = atoi(rest) != 0;
            printf("ok\n");
        } else if (!strcmp(cmd, "frame")) {
            printf(frame(rest) ? "ok %s\n" : "error %s (drawing off)\n", rest);
        } else if (!strcmp(cmd, "palettes")) {
            printf(palettes(rest) ? "ok %s\n" : "error %s\n", rest);
        } else if (!strcmp(cmd, "peek")) {
            unsigned int a = 0, len = 0;
            sscanf(rest, "%x %x", &a, &len);
            printf("ok ");
            for (unsigned int k = 0; k < len && k < 4096; k++) printf("%02x", mem_read(a + k, 1));
            printf("\n");
        } else if (!strcmp(cmd, "poke")) {
            char *p = (char *)rest;
            unsigned int a = (unsigned int)strtoul(p, &p, 16), k = 0;
            for (char *q; ; k++) {
                unsigned int v = (unsigned int)strtoul(p, &q, 16);
                if (q == p) break;
                mem_write(a + k, v & 0xff, 1);
                p = q;
            }
            printf("ok %u\n", k);
        } else if (!strcmp(cmd, "dump")) {
            unsigned int a = 0, len = 0; char path[4096] = {0};
            sscanf(rest, "%x %x %4095s", &a, &len, path);
            FILE *o = fopen(path, "wb");
            if (!o) { printf("error %s\n", path); continue; }
            for (unsigned int k = 0; k < len; k++) fputc(mem_read(a + k, 1), o);
            fclose(o);
            printf("ok %s\n", path);
        } else if (!strcmp(cmd, "insert")) {
            int unit = -1; char path[4096] = {0};
            sscanf(rest, "%d %4095s", &unit, path);
            printf(trackdisk_insert(unit, path) ? "ok\n" : "error\n");
        } else if (!strcmp(cmd, "runto")) {
            unsigned int addr = 0; long frames = 0;
            sscanf(rest, "%x %ld", &addr, &frames);
            stop_at = addr; stopped = 0;
            long k = 0;
            for (; k < frames && !stopped; k++) run_frame();
            stop_at = 0xffffffff;
            printf("ok %s frame %ld pc %x\n", stopped ? "reached" : "not reached", custom.frame, m68k_get_reg(NULL, M68K_REG_PC));
            stopped = 0;
        } else if (!strcmp(cmd, "calls")) {
            unsigned int mem = 0xffffffff; char addrs[256] = {0}, path[4096] = {0}; int longs = 4;
            int got = sscanf(rest, "%255s %4095s %d %x", addrs, path, &longs, &mem);
            calls_mem = mem;
            if (calls_log) { fclose(calls_log); calls_log = 0; }
            calls_count = 0;
            if (got >= 2) {
                calls_log = fopen(path, "w");
                if (!calls_log) { printf("error %s\n", path); continue; }
                for (char *a = addrs; *a && calls_count < 8; ) {
                    calls_at[calls_count++] = (unsigned int)strtoul(a, &a, 16) & 0xffffff;
                    if (*a == ',') a++; else break;
                }
                calls_longs = longs < 0 ? 0 : longs > 16 ? 16 : longs;
            }
            printf("ok\n");
        } else if (!strcmp(cmd, "history")) {
            int count = atoi(rest);
            char buf[256];
            if (count > 4096) count = 4096;
            for (int k = count; k > 0; k--) {
                unsigned int pc = history[(history_at - k) & 4095];
                m68k_disassemble(buf, pc, M68K_CPU_TYPE_68000);
                printf("  %06x  %s\n", pc, buf);
            }
            printf("ok\n");
        } else if (!strcmp(cmd, "trace")) {
            int count = atoi(rest);
            char buf[256];
            for (int k = 0; k < count; k++) {
                unsigned int pc = m68k_get_reg(NULL, M68K_REG_PC);
                m68k_disassemble(buf, pc, M68K_CPU_TYPE_68000);
                printf("  %06x  %-40s a7 %x sr %x a1 %x a6 %x\n", pc, buf, m68k_get_reg(NULL, M68K_REG_A7), m68k_get_reg(NULL, M68K_REG_SR), m68k_get_reg(NULL, M68K_REG_A1), m68k_get_reg(NULL, M68K_REG_A6));
                m68k_execute(1);
            }
            printf("ok\n");
        } else if (!strcmp(cmd, "format")) {
            int unit = -1; char name[64] = {0};
            sscanf(rest, "%d %63s", &unit, name);
            printf(trackdisk_format(unit, name) ? "ok\n" : "error\n");
        } else if (!strcmp(cmd, "saveadf")) {
            int unit = -1; char path[4096] = {0};
            sscanf(rest, "%d %4095s", &unit, path);
            printf(trackdisk_save(unit, path) ? "ok\n" : "error\n");
        } else if (!strcmp(cmd, "volume")) {
            char name[64] = {0}, path[4096] = {0};
            sscanf(rest, "%63s %4095s", name, path);
            printf(changer_add(name, path) ? "ok\n" : "error\n");
        } else if (!strcmp(cmd, "addfile")) {
            int unit = -1; char name[64] = {0}, text[512] = {0};
            sscanf(rest, "%d %63s %511[^\n]", &unit, name, text);
            printf(trackdisk_addfile(unit, name, (const uint8_t *)text, (int)strlen(text)) ? "ok\n" : "error\n");
        } else if (!strcmp(cmd, "audio")) {
            char path[4096] = {0};
            sscanf(rest, "%4095s", path);
            if (audio_log) { fclose(audio_log); audio_log = 0; }
            if (path[0]) audio_log = fopen(path, "w");
            printf(!path[0] || audio_log ? "ok\n" : "error\n");
        } else if (!strcmp(cmd, "custom")) {
            unsigned int off = 0, n = 1;
            sscanf(rest, "%x %x", &off, &n);
            printf("ok");
            for (unsigned int k = 0; k < n && off + k * 2 < 0x200; k++) printf(" %04x", custom.regs[(off >> 1) + k]);
            printf("\n");
        } else if (!strcmp(cmd, "regs")) {
            printf("ok pc %x sr %x", m68k_get_reg(NULL, M68K_REG_PC), m68k_get_reg(NULL, M68K_REG_SR));
            for (int r = 0; r < 16; r++) printf(" %c%d %x", r < 8 ? 'd' : 'a', r & 7, m68k_get_reg(NULL, M68K_REG_D0 + r));
            printf("\n");
        } else if (!strcmp(cmd, "quit")) {
            printf("ok\n");
            break;
        } else if (cmd[0]) {
            printf("error unknown command %s\n", cmd);
        }
    }
    return 0;
}
