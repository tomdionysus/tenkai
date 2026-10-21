/*
 * a500: an Amiga 500 (OCS, 68000 at 7.09 MHz, PAL) with the standard 512 KB trapdoor expansion, running a real
 * Kickstart ROM, for running and studying AmigaOS games: 512 KB chip memory at $000000, 512 KB slow memory at
 * $C00000, the ROM at $F80000 (shown at $000000 after reset until CIA-A's OVL is cleared), the CIAs at $BFxxxx and
 * the custom chips at $DFF000. The 68000 is Musashi; the chipset is here, modelled on the hardware's
 * behaviour (the Hardware Reference Manual, as UAE models it) at the level games and the OS see: per-line timing, instant blits.
 * trackdisk.device is served from ADF images (its Open and BeginIO trapped), not at the MFM level.
 *
 * Driven by commands on stdin (see main.c).
 */
#ifndef A500_H
#define A500_H
#include <stdint.h>
#include <stdio.h>

#define CHIP_SIZE 0x80000
#define SLOW_BASE 0xc00000
#define SLOW_SIZE 0x80000
#define ROM_BASE 0xf80000
#define ROM_SIZE 0x80000

#define LINES 313              /* PAL lines a frame */
#define CYCLES_PER_LINE 454    /* 68000 cycles a line (227 colour clocks) */
#define VISIBLE_FIRST 0x2c     /* the first line shown */
#define VISIBLE_LINES 256
#define FRAME_WIDTH 640        /* frames are kept at hires width; lores pixels are doubled */

#define SCRATCH_BASE 0xf00000  /* the emulator's own code (trampolines), where a cartridge ROM would be */
#define SCRATCH_SIZE 0x1000

extern uint8_t chip[CHIP_SIZE];
extern uint8_t scratch[SCRATCH_SIZE];
extern uint8_t slow[SLOW_SIZE];
extern uint8_t rom[ROM_SIZE];
extern int overlay;

/* memory.c */
unsigned int mem_read(unsigned int a, int size);
void mem_write(unsigned int a, unsigned int v, int size);
uint8_t *mem_pointer(unsigned int a);       /* a byte of RAM or ROM, or 0 */
unsigned int chip_word(unsigned int a);
void a500_blit_write(unsigned int a, unsigned int v);            /* main.c: the watch, for the blitter's writes */
void a500_cpu_read(unsigned int a, unsigned int v, int size);    /* main.c: the watch */
void a500_cpu_write(unsigned int a, unsigned int v, int size);

/* custom.c */
typedef struct {
    uint16_t regs[256];        /* the custom registers by offset / 2, as last written */
    uint16_t intena, intreq, dmacon, adkcon;
    uint16_t palette[32];
    int line;                  /* the beam's line */
    long frame;
    uint32_t cop_pc;
    int cop_waiting, cop_wait_v, cop_wait_h, cop_wait_vmask, cop_wait_hmask, cop_done;
    uint8_t pixels[VISIBLE_LINES][FRAME_WIDTH];   /* colour numbers of the last drawn frame */
    uint16_t line_palette[VISIBLE_LINES][32];
    int hires_seen;
    int drawing;
    int keep_drawing;          /* draw every frame (the drawing command), so the frame on screen can be read at any time */
    uint8_t shown[VISIBLE_LINES][FRAME_WIDTH];    /* the last whole frame drawn, as it shows until the next is done */
    uint16_t shown_palette[VISIBLE_LINES][32];
    int shown_hires;
    int mouse_x, mouse_y, left_button, right_button;
    uint16_t joy1;             /* JOY1DAT for the joystick in port 1 (inputscript.joydat's layout) */
    int fire1;                 /* port 1's fire button, CIA-A PRA bit 7 low */
    int hide_sprites;          /* leave the sprites out of drawn frames (captures without the pointer) */
    int aud_on[4];             /* each audio channel's DMA running (DMAEN and AUDxEN) */
    double aud_left[4];        /* colour clocks until it has played its buffer and reloads (and interrupts) */
} Custom;
extern Custom custom;
void custom_reset(void);
unsigned int custom_read(unsigned int offset, int size);
void custom_write(unsigned int offset, unsigned int value, int size);
void custom_update_irq(void);
void custom_raise(uint16_t bits);
void custom_line_start(void);
void custom_line_end(void);
void custom_frame_start(void);
extern FILE *audio_log;      /* when set, every write to DMACON and the audio registers: frame line register value pc */

/* blitter.c */
void blitter_start(void);

/* cia.c */
typedef struct {
    uint8_t pra, prb, ddra, ddrb, cra, crb, icr, mask, sdr;
    int ta, tb, ta_latch, tb_latch;
    uint32_t tod, tod_latched, alarm;
    int tod_latch_on, tod_stopped;
    double fraction;
    int is_a;
} Cia;
extern Cia ciaa, ciab;
void cia_reset(Cia *c, int is_a);
unsigned int cia_read(Cia *c, int reg);
void cia_write(Cia *c, int reg, unsigned int value);
void cia_tick(Cia *c, double eclocks);
void cia_tod(Cia *c);
void cia_serial_in(Cia *c, uint8_t byte);
unsigned int cia_port_a(void);   /* CIA-A port A's inputs (machine-specific) */

/* trackdisk.c */
extern int drive_count;                 /* floppy drives fitted (1-4) */
int trackdisk_insert(int unit, const char *path);
int trackdisk_present(int unit);
void trackdisk_find(void);
int trackdisk_trap(unsigned int pc);    /* whether the instruction at pc was a trapped entry (handled) */
int trackdisk_format(int unit, const char *name);   /* an empty formatted (OFS) disk in a drive */
int trackdisk_addfile(int unit, const char *name, const uint8_t *data, int size);   /* a small file in its root */
int trackdisk_save(int unit, const char *path);   /* a drive's image to a file */
int changer_add(const char *volume, const char *path);   /* the disk changer's volumes */
void changer_find(void);
void changer_frame(void);                /* a frame passed: delayed inserts */
int changer_trap(unsigned int pc);
void disk_select(uint8_t data);         /* CIA-B port B written: the drives' select, motor, step lines */
unsigned int disk_status(void);         /* CIA-A port A's drive bits for the selected drives */

/* keyboard (main.c) */
void keyboard_line(void);
#endif
