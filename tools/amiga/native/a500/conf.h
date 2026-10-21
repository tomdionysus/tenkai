/* Musashi configuration for a500: a 68000 with an instruction hook for the trapped OS entries. */
#ifndef A500_CONF_H
#define A500_CONF_H
#define M68K_INSTRUCTION_HOOK M68K_OPT_SPECIFY_HANDLER
#define M68K_INSTRUCTION_CALLBACK(pc) a500_instr_hook(pc)
void a500_instr_hook(unsigned int pc);
#include "m68kconf.h"
#endif
