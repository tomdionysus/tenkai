/* Musashi configuration for the machine (tools/amiga.py): a 68000 with an instruction hook for traps. */
#ifndef AMIGA_MACHINE_CONF_H
#define AMIGA_MACHINE_CONF_H
#define M68K_INSTRUCTION_HOOK M68K_OPT_SPECIFY_HANDLER
#define M68K_INSTRUCTION_CALLBACK(pc) machine_instr_hook(pc)
void machine_instr_hook(unsigned int pc);
#include "m68kconf.h"
#endif
