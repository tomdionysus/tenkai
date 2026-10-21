# The script machine (EMC)

Every unit, structure and team runs a script from UNIT.EMC, BUILD.EMC or TEAM.EMC (IFF FORM EMC2: ORDR, each type's
entry in words; DATA, the code; no TEXT in these three). Exported to `remake/data/scripts/*.json` by
`tools/export.py --only=scripts` (reader: `amiga-tools/tools/westwood/emc.py`). UNIT has 27 entries (unit types),
BUILD 19 (structure types), TEAM 6 (team AI kinds).

## Loading

- `F_dbfe(name, info, functions, buffer)` ($dbfe): formats "%s.EMC" and calls the loader `F_27524` (through
  `F_dc3c`). Called three times from the game's start-up:
  - $d354: "UNIT", info $3f96c, functions **$43cb4** (64 entries)
  - $d676: "BUILD", info $3f998, functions **$40cd8** (25 entries)
  - $d68c: "TEAM", info $3f982, functions **$40da0** (15 entries)
- Script info record: +0 TEXT, +4 DATA, +8 ORDR, +$c ORDR words, +$e DATA words, +$10 functions table, +$14 flag.
- `F_277b8(engine, info, type)` resets an engine and points it at the type's entry: ip = DATA + ORDR[type] * 2,
  stack pointer 15, frame pointer 17 ($11), subroutine flag clear.
- `F_277f8(engine)`: whether the engine is loaded (script pointer and info set).

## The engine record

+0 script pointer (absolute), +4 info, +8 return value (w), +$a frame pointer (b), +$b stack pointer (b),
+$c variables[5] (w), +$16 stack[15] (w), +$34 subroutine flag (b). Push: --sp, stack[sp] = v. Pop: stack[sp++].

## The interpreter ($2780c, one instruction a call)

An instruction word: bit 15 set, a jump to (word & $7fff); else the operation is bits 8-12 and the argument the
sign-extended low byte (bit 14), the next word (bit 13), or 0. Opcodes, by the jump table at $27860:

| # | Handler | Operation |
|---|---|---|
| 0 | $278aa | jump: ip = argument |
| 1 | $278be | return value = argument |
| 2 | $278ca | 0: push the return value; 1: push ip + 1 and the frame pointer, frame pointer = sp + 2 (a call; the return skips the jump word after it); else stop |
| 3, 4 | $27952 | push argument |
| 5 | $2796c | push variables[argument] |
| 6 | $2798c | push stack[fp - argument - 2] (a local) |
| 7 | $279ba | push stack[fp + argument - 1] (a parameter) |
| 8 | $279e2 | 0: return value = pop; 1: if sp = 15 stop, else fp = pop, ip = pop; else stop |
| 9 | $27a5e | variables[argument] = pop |
| 10 | $27a7a | stack[fp - argument - 2] = pop |
| 11 | $27aaa | stack[fp + argument - 1] = pop |
| 12 | $27ad0 | sp += argument |
| 13 | $27adc | sp -= argument |
| 14 | $27ae8 | return value = functions[argument & $ff](engine) |
| 15 | $27b0c | jump to (argument & $7fff) if pop = 0 |
| 16 | $27b3a | unary on pop: 0 !, 1 -, 2 ~; push |
| 17 | $27b8c | binary: right = pop, left = pop, push left op right: && || == != < <= > >= + - * / >> << & | % ^ (table $27bbc) |
| 18 | $27cbc | return: if sp = 15 stop, else return value = pop, ip = pop, subroutine flag clear |

Word arithmetic (68000 `.w` operations). The remake: `remake/src/ScriptMachine.js`, `ScriptEngine.js`.

## Script functions

Tables of absolute routine addresses; each is called with the engine on the stack and returns a word in d0. The
empty function is $2adc8 (units) and $2896c (structures). To translate, routine by routine (TODO/ACTIVE/03h step 4):

- Units ($43cb4): 2c13e 2c054 21160 212bc 2c698 2befc 2bea6 2bdc2 2b928 2ceac 2c0a8 2d042 2c392 215c4 2b842 2b788
  211bc 2157c 2b898 2b588 2ae66 2adc8 2b5be 2122a 21666 2c0c8 2b4ca 2b4f0 2ae3e 2add2 2c52e 2c67e 2c642 2c7cc 2b18a
  2c8d2 2c9a2 2c9e8 214f0 2ca54 2cb12 21514 2cb26 2adc8 214be 2147c 2143a 2cbdc 2ccc2 2cd50 213ee 2cde4 2adc8 2adc8
  2cf8a 2cfb8 213b8 2adc8 2bfa6 21356 211e0 2bdfe 2130e 2adc8
- Structures ($40cd8): 211bc 2896c 28988 289e6 28ae2 21160 2907a 28b36 28d38 28e26 28ffe 290e4 2896c 28976 291e6
  2921e 2896c 2896c 2896c 2896c 2896c 29258 293c0 2946a 2896c
- Teams ($40da0): 211bc 29faa 2a01a 2a050 2a17a 2a2a0 2a3f2 2a4b0 2a6b4 2a714 211e0 2125c 2a02c 2a03e 29fa0

Shared between tables: $211bc (delay?), $21160, $211e0 (the general functions: delay, random, ...).
