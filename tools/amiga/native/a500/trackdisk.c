/* The floppy drives and trackdisk.device. The drives' lines are emulated as UAE does: the
   motor latched when a drive is selected, the head stepped on STEP's rising edge, track 0, write protection, the
   ID with the motor off, and the change latch (set when a disk comes out, cleared by a step with a disk in), so
   Kickstart's own trackdisk task notices swaps and raises its change interrupts itself. Only the data is served
   from the ADF images: BeginIO's reads, writes and formats are trapped and answered from memory (no MFM or disk
   DMA); every other request (change interrupts, motor, change count, ...) goes to the real trackdisk.device.
   Open runs for real too; its return is watched to learn which unit each IORequest's unit pointer is. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "a500.h"
#include <strings.h>
#include "m68k.h"

#define ADF_SIZE 901120
#define UNIT_TAG 0xfffe00               /* fake unit pointers: UNIT_TAG + unit * 16 */

static uint8_t *images[4];
static unsigned int open_at, begin_at;

/* The drives */
typedef struct { int track, dskchange, motor; } Drive;
static Drive drives[4] = {{0, 1, 0}, {0, 1, 0}, {0, 1, 0}, {0, 1, 0}};
static uint8_t prev_select = 0xff;
int drive_count = 1;                     /* drives fitted: DF0 always, DF1-DF3 when configured */

/* Which unit each real unit pointer is (learnt as Open returns) */
static unsigned int unit_ptr[16], unit_num[16];
static int units_known;
static unsigned int open_return, open_io, open_unit;

static int in_drive[4] = {-1, -1, -1, -1};     /* the changer's volume in each drive, -1 unknown */
int trackdisk_insert(int unit, const char *path) {
    if (unit < 0 || unit > 3) return 0;
    in_drive[unit] = -1;
    free(images[unit]);
    images[unit] = 0;
    drives[unit].dskchange = 1;                      /* the disk came out: the change latch is set */
    if (!path || !*path || !strcmp(path, "-")) return 1;
    FILE *f = fopen(path, "rb");
    if (!f) return 0;
    images[unit] = calloc(1, ADF_SIZE);
    size_t n = fread(images[unit], 1, ADF_SIZE, f);
    fclose(f);
    return n == ADF_SIZE;
}

int trackdisk_present(int unit) { return unit >= 0 && unit < 4 && images[unit]; }

static unsigned int rd32(unsigned int a) { return mem_read(a, 4); }
static unsigned int rd16(unsigned int a) { return mem_read(a, 2); }

void trackdisk_find(void) {
    if (open_at) return;
    unsigned int sysbase = rd32(4);
    if (!((sysbase >= 0x400 && sysbase < CHIP_SIZE) || (sysbase >= SLOW_BASE && sysbase < SLOW_BASE + SLOW_SIZE))) return;
    unsigned int node = rd32(sysbase + 350);         /* DeviceList.lh_Head */
    for (int i = 0; i < 64 && node; i++) {
        unsigned int succ = rd32(node);
        if (!succ) return;
        unsigned int name = rd32(node + 10);
        char buf[17];
        for (int k = 0; k < 16; k++) buf[k] = (char)mem_read(name + k, 1);
        buf[16] = 0;
        if (!strcmp(buf, "trackdisk.device")) {
            open_at = rd32(node - 6 + 2);
            begin_at = rd32(node - 30 + 2);
            fprintf(stderr, "a500: trackdisk.device at $%x (Open $%x, BeginIO $%x)\n", node, open_at, begin_at);
            return;
        }
        node = succ;
    }
}

static void rts(void) {
    unsigned int sp = m68k_get_reg(NULL, M68K_REG_A7);
    m68k_set_reg(M68K_REG_PC, rd32(sp));
    m68k_set_reg(M68K_REG_A7, sp + 4);
}

static int unit_of(unsigned int ptr) {
    for (int i = 0; i < units_known; i++) if (unit_ptr[i] == ptr) return (int)unit_num[i];
    return -1;
}

/* BeginIO: reads, writes and formats served from the images; anything else to the real device */
static int begin_io(void) {
    unsigned int io = m68k_get_reg(NULL, M68K_REG_A1);
    int unit = unit_of(rd32(io + 24));
    unsigned int command = rd16(io + 28) & 0x7fff, flags = mem_read(io + 30, 1);
    if (unit < 0 || (command != 2 && command != 3 && command != 11)) return 0;
    unsigned int length = rd32(io + 36), data = rd32(io + 40), offset = rd32(io + 44);
    uint8_t *image = images[unit];
    unsigned int error = 0, actual = 0;
    /* A real read seeks first, and a step with a disk in clears the change latch */
    if (image) drives[unit].dskchange = 0;
    if (!image) error = 29;                                           /* TDERR_DiskChanged */
    else if (command == 2) {
        for (unsigned int k = 0; k < length && offset + k < ADF_SIZE; k++) mem_write(data + k, image[offset + k], 1);
        actual = length;
    } else {
        for (unsigned int k = 0; k < length && offset + k < ADF_SIZE; k++) image[offset + k] = (uint8_t)mem_read(data + k, 1);
        actual = length;
    }
    mem_write(io + 31, error, 1);
    mem_write(io + 32, actual, 4);
    if (flags & 1) { rts(); return 1; }
    /* Not quick: reply through ReplyMsg, which returns to BeginIO's caller */
    unsigned int sysbase = rd32(4);
    m68k_set_reg(M68K_REG_A6, sysbase);
    m68k_set_reg(M68K_REG_PC, sysbase - 378);
    return 1;
}

int trackdisk_trap(unsigned int pc) {
    if (!open_at) return 0;
    if (pc == open_at) {
        /* Let the real Open run; note where it returns, to read the unit pointer it set */
        open_io = m68k_get_reg(NULL, M68K_REG_A1);
        open_unit = m68k_get_reg(NULL, M68K_REG_D0) & 0xff;
        open_return = rd32(m68k_get_reg(NULL, M68K_REG_A7));
        return 0;
    }
    if (open_return && pc == open_return) {
        unsigned int ptr = rd32(open_io + 24);
        if (ptr && unit_of(ptr) < 0 && units_known < 16 && open_unit < 4) {
            unit_ptr[units_known] = ptr; unit_num[units_known] = open_unit; units_known++;
        }
        open_return = 0;
        return 0;
    }
    if (pc == begin_at) return begin_io();
    return 0;
}

int trackdisk_watching(unsigned int pc) {
    return open_at && (pc == open_at || pc == begin_at || (open_return && pc == open_return));
}

/* CIA-B port B (the drive select lines): /MTR /SEL3 /SEL2 /SEL1 /SEL0 SIDE DIR /STEP */
void disk_select(uint8_t data) {
    uint8_t prev = prev_select;
    for (int u = 0; u < 4; u++) {
        int sel_mask = 0x08 << u;
        /* the motor is latched as the drive is selected */
        if ((prev & sel_mask) && !(data & sel_mask)) drives[u].motor = !(data & 0x80);
    }
    /* the head steps on STEP's rising edge, in the selected drives */
    if (!(prev & 1) && (data & 1)) {
        for (int u = 0; u < 4; u++) {
            if (prev & (0x08 << u)) continue;
            if (data & 2) { if (drives[u].track > 0) drives[u].track--; }
            else if (drives[u].track < 79) drives[u].track++;
            if (images[u]) drives[u].dskchange = 0;  /* a step with a disk in clears the change latch */
        }
    }
    prev_select = data;
}

/* CIA-A port A's drive bits: /RDY (5), /TK0 (4), /WPRO (3), /CHNG (2), for the selected drives */
unsigned int disk_status(void) {
    unsigned int st = 0x3c;
    for (int u = 0; u < 4; u++) {
        if (prev_select & (0x08 << u)) continue;
        if (u >= drive_count) continue;              /* no drive there: nothing answers */
        if (drives[u].motor) { if (images[u]) st &= ~0x20; }
        else if (u > 0) st &= ~0x20;                 /* the ID of a 3.5" drive: all ones */
        else if (images[u]) st &= ~0x20;             /* DF0 has no ID: it mirrors ready */
        if (drives[u].track == 0) st &= ~0x10;
        if (drives[u].dskchange) st &= ~0x04;
    }
    return st;
}

/* An empty OFS disk: the boot block, the root block (880) with the volume's name, and the bitmap (881). */
static void put32(uint8_t *b, int off, uint32_t v) { b[off] = v >> 24; b[off + 1] = v >> 16; b[off + 2] = v >> 8; b[off + 3] = v; }
static uint32_t get32(uint8_t *b, int off) { return ((uint32_t)b[off] << 24) | (b[off + 1] << 16) | (b[off + 2] << 8) | b[off + 3]; }

int trackdisk_format(int unit, const char *name) {
    if (unit < 0 || unit > 3) return 0;
    free(images[unit]);
    images[unit] = calloc(1, ADF_SIZE);
    uint8_t *d = images[unit];
    memcpy(d, "DOS\0", 4);
    put32(d, 8, 880);
    uint8_t *root = d + 880 * 512;
    put32(root, 0, 2);                       /* T_HEADER */
    put32(root, 12, 72);                     /* hash table size */
    put32(root, 312, 0xffffffff);            /* bitmap valid */
    put32(root, 316, 881);                   /* bitmap block */
    int n = (int)strlen(name);
    if (n > 30) n = 30;
    root[432] = (uint8_t)n;
    memcpy(root + 433, name, n);
    put32(root, 508, 1);                     /* ST_ROOT */
    uint32_t sum = 0;
    for (int o = 0; o < 512; o += 4) sum += get32(root, o);
    put32(root, 20, (uint32_t)-sum);
    uint8_t *bm = d + 881 * 512;
    for (int blk = 2; blk < 1760; blk++) {
        if (blk == 880 || blk == 881) continue;
        int bit = blk - 2;
        bm[4 + (bit / 32) * 4 + (3 - (bit % 32) / 8)] |= 1 << (bit % 8);
    }
    sum = 0;
    for (int o = 4; o < 512; o += 4) sum += get32(bm, o);
    put32(bm, 0, (uint32_t)-sum);
    drives[unit].dskchange = 1;
    return 1;
}

/* A small file (up to 488 bytes: one data block) in an OFS disk's root directory: its header block, its data
   block, the root's hash table and the bitmap updated, the checksums made. Blocks from 882 up. */
static void block_checksum(uint8_t *b, int at) {
    put32(b, at, 0);
    uint32_t sum = 0;
    for (int o = 0; o < 512; o += 4) sum += get32(b, o);
    put32(b, at, (uint32_t)-sum);
}

static int ofs_hash(const char *name) {
    uint32_t h = (uint32_t)strlen(name);
    for (const char *c = name; *c; c++) {
        int u = (*c >= 'a' && *c <= 'z') ? *c - 32 : *c;
        h = (h * 13 + u) & 0x7ff;
    }
    return (int)(h % 72);
}

static int free_block(uint8_t *d) {
    uint8_t *bm = d + 881 * 512;
    for (int blk = 882; blk < 1760; blk++) {
        int bit = blk - 2;
        uint8_t *byte = &bm[4 + (bit / 32) * 4 + (3 - (bit % 32) / 8)];
        if (*byte & (1 << (bit % 8))) { *byte &= ~(1 << (bit % 8)); return blk; }
    }
    return -1;
}

int trackdisk_addfile(int unit, const char *name, const uint8_t *data, int size) {
    if (unit < 0 || unit > 3 || !images[unit] || size > 488) return 0;
    uint8_t *d = images[unit];
    int header = free_block(d), block = size ? free_block(d) : 0;
    if (header < 0 || block < 0) return 0;
    uint8_t *h = d + header * 512, *root = d + 880 * 512;
    memset(h, 0, 512);
    put32(h, 0, 2);                                  /* T_HEADER */
    put32(h, 4, header);
    put32(h, 8, size ? 1 : 0);                       /* high_seq */
    put32(h, 16, block);                             /* first data block */
    if (size) put32(h, 308, block);                  /* the data block table, from its end */
    put32(h, 324, size);
    int n = (int)strlen(name);
    h[432] = (uint8_t)n;
    memcpy(h + 433, name, n);
    int slot = ofs_hash(name);
    put32(h, 496, get32(root, 24 + slot * 4));       /* the hash chain: whatever was in the slot */
    put32(h, 500, 880);                              /* parent */
    put32(h, 508, 0xfffffffd);                       /* ST_FILE */
    block_checksum(h, 20);
    if (size) {
        uint8_t *b = d + block * 512;
        memset(b, 0, 512);
        put32(b, 0, 8);                              /* T_DATA */
        put32(b, 4, header);
        put32(b, 8, 1);
        put32(b, 12, size);
        memcpy(b + 24, data, size);
        block_checksum(b, 20);
    }
    put32(root, 24 + slot * 4, header);
    block_checksum(root, 20);
    block_checksum(d + 881 * 512, 0);
    return 1;
}

/* ---- the disk changer: volume names and their images; when dos.library's Open or Lock names a volume that is
   not in a drive, its disk goes into the drive that is not holding the boot disk (DF1 when fitted), as a person
   answering the request would. */

static char vol_name[16][32];
static char vol_path[16][1024];
static int vol_count;
/* in_drive (above): which volume (index) each drive holds, -1 unknown */
static unsigned int dos_open_at, dos_lock_at;
static int pending_vol[4] = {-1, -1, -1, -1}, pending_frames[4];   /* a disk on its way into a drive */

int changer_add(const char *volume, const char *path) {
    if (vol_count >= 16) return 0;
    snprintf(vol_name[vol_count], sizeof vol_name[0], "%s", volume);
    snprintf(vol_path[vol_count], sizeof vol_path[0], "%s", path);
    for (int u = 0; u < 4; u++) if (images[u] && in_drive[u] < 0) {
        /* a drive already holding this image (by the volume name in its root block) */
        uint8_t *root = images[u] + 880 * 512;
        if (root[432] == strlen(volume) && !strncasecmp((char *)root + 433, volume, root[432])) in_drive[u] = vol_count;
    }
    vol_count++;
    return 1;
}

static void changer_name(unsigned int ptr) {
    char name[64];
    int n = 0;
    for (; n < 63; n++) { name[n] = (char)mem_read(ptr + n, 1); if (!name[n] || name[n] == ':') break; }
    if (n >= 63 || name[n] != ':') return;
    name[n] = 0;
    int v = -1;
    for (int i = 0; i < vol_count; i++) if (!strcasecmp(vol_name[i], name)) v = i;
    if (v < 0) return;
    for (int u = 0; u < drive_count; u++) if (in_drive[u] == v || pending_vol[u] == v) return;   /* already in */
    int u = drive_count > 1 ? 1 : 0;
    /* as UAE does (DISK_reinsert): the old disk out now, the drive empty for two seconds so the trackdisk task's
       poll sees it go, then the new one in */
    trackdisk_insert(u, 0);
    pending_vol[u] = v;
    pending_frames[u] = 100;
    fprintf(stderr, "a500: changer: %s into DF%d\n", vol_name[v], u);
}

void changer_frame(void) {
    for (int u = 0; u < 4; u++) {
        if (pending_vol[u] < 0 || --pending_frames[u] > 0) continue;
        trackdisk_insert(u, vol_path[pending_vol[u]]);
        in_drive[u] = pending_vol[u];
        pending_vol[u] = -1;
    }
}

void changer_find(void) {
    if (dos_open_at || !vol_count) return;
    unsigned int sysbase = rd32(4);
    if (!((sysbase >= 0x400 && sysbase < CHIP_SIZE) || (sysbase >= SLOW_BASE && sysbase < SLOW_BASE + SLOW_SIZE))) return;
    unsigned int node = rd32(sysbase + 378);         /* LibList.lh_Head */
    for (int i = 0; i < 64 && node; i++) {
        unsigned int succ = rd32(node);
        if (!succ) return;
        unsigned int name = rd32(node + 10);
        char buf[12];
        for (int k = 0; k < 11; k++) buf[k] = (char)mem_read(name + k, 1);
        buf[11] = 0;
        if (!strcmp(buf, "dos.library")) {
            /* the vectors themselves: callers jsr -30(a6), and 1.3's slots are not all jmp abs.l */
            dos_open_at = node - 30;
            dos_lock_at = node - 84;
            fprintf(stderr, "a500: dos.library Open $%x, Lock $%x\n", dos_open_at, dos_lock_at);
            return;
        }
        node = succ;
    }
}

int changer_trap(unsigned int pc) {
    if (dos_open_at && (pc == dos_open_at || pc == dos_lock_at)) changer_name(m68k_get_reg(NULL, M68K_REG_D1));
    return 0;
}

int trackdisk_save(int unit, const char *path) {
    if (unit < 0 || unit > 3 || !images[unit]) return 0;
    FILE *f = fopen(path, "wb");
    if (!f) return 0;
    size_t n = fwrite(images[unit], 1, ADF_SIZE, f);
    fclose(f);
    return n == ADF_SIZE;
}
