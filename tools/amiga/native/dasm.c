/* dasm: disassemble 68000 code in a raw memory image with Musashi's disassembler.
 *
 *   dasm <image> <start> <end>     start and end in hex; prints "address  words  instruction" a line
 *
 * Built by build.sh beside libmachine. */
#include <stdio.h>
#include <stdlib.h>
#include "m68k.h"

static unsigned char *mem;
static long size;

static unsigned int at (unsigned int a) { return a < (unsigned long)size ? mem[a] : 0; }
unsigned int m68k_read_disassembler_8 (unsigned int a) { return at(a); }
unsigned int m68k_read_disassembler_16 (unsigned int a) { return (at(a) << 8) | at(a + 1); }
unsigned int m68k_read_disassembler_32 (unsigned int a) { return (m68k_read_disassembler_16(a) << 16) | m68k_read_disassembler_16(a + 2); }

/* The CPU core is not linked; the disassembler asks for nothing else of it */
unsigned int m68k_read_memory_8 (unsigned int a) { return at(a); }
unsigned int m68k_read_memory_16 (unsigned int a) { return m68k_read_disassembler_16(a); }
unsigned int m68k_read_memory_32 (unsigned int a) { return m68k_read_disassembler_32(a); }

int main (int argc, char **argv) {
  if (argc != 4) { fprintf(stderr, "usage: dasm <image> <start hex> <end hex>\n"); return 1; }
  FILE *f = fopen(argv[1], "rb");
  if (!f) { perror(argv[1]); return 1; }
  fseek(f, 0, SEEK_END); size = ftell(f); fseek(f, 0, SEEK_SET);
  mem = malloc(size);
  if (fread(mem, 1, size, f) != (size_t)size) { perror("read"); return 1; }
  fclose(f);
  unsigned int pc = strtoul(argv[2], 0, 16), end = strtoul(argv[3], 0, 16);
  char text[256];
  while (pc < end) {
    unsigned int n = m68k_disassemble(text, pc, M68K_CPU_TYPE_68000);
    printf("%06X  ", pc);
    for (unsigned int i = 0; i < 10; i += 2) {
      if (i < n) printf("%04X", m68k_read_disassembler_16(pc + i)); else printf("    ");
    }
    printf("  %s\n", text);
    pc += n ? n : 2;
  }
  return 0;
}
