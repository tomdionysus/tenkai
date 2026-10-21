// Runs EMC scripts one instruction at a time, as the original's interpreter does (the routine at $2780c; notes in
// notes/scripts.md). An instruction is a word: bit 15 set, a jump to the low 15 bits; otherwise the operation is
// bits 8-12, with its argument the sign-extended low byte (bit 14), the next word (bit 13), or 0. Arithmetic is on
// signed 16-bit words. Script functions (opcode 14) are given by the owner: a table of functions(engine, owner)
// returning a word.

import { ScriptEngine } from './ScriptEngine.ts'
import type { ScriptFunction } from './types.ts'

/** The options of a {@link ScriptMachine}. */
export interface ScriptMachineOptions<Owner> {
  code: number[]
  functions: ScriptFunction<Owner>[]
}

export class ScriptMachine<Owner = unknown> {
  declare code: number[]
  declare functions: ScriptFunction<Owner>[]

  /**
   * @param options
   * @param options.code The script's instruction words (DATA)
   * @param options.functions The script functions by number, each (engine, owner) to a word
   */
  constructor ({ code, functions }: ScriptMachineOptions<Owner>) {
    this.code = code
    this.functions = functions
  }

  /** Runs one instruction; whether the script still runs. */
  step (e: ScriptEngine, owner: Owner): boolean {
    if (e.ip < 0 || e.ip >= this.code.length) {
      e.ip = -1
      return false
    }
    const current = this.code[e.ip++]
    let op = (current >> 8) & 0x1f
    let p = 0
    if (current & 0x8000) {
      op = 0
      p = current & 0x7fff
    } else if (current & 0x4000) {
      p = ScriptEngine.word((current & 0xff) << 24 >> 24)
    } else if (current & 0x2000) {
      p = ScriptEngine.word(this.code[e.ip++])
    }
    switch (op) {
      case 0: e.ip = p; break                                                    // jump
      case 1: e.returnValue = p; break                                           // set return value
      case 2:                                                                    // push return value, or a frame
        if (p === 0) e.push(e.returnValue)
        else if (p === 1) {
          // The return skips the jump word that follows (the call's jump to the subroutine)
          e.push(e.ip + 1)
          e.push(e.framePointer)
          e.framePointer = e.stackPointer + 2
        } else e.ip = -1
        break
      case 3:
      case 4: e.push(p); break                                                   // push
      case 5: e.push(e.variables[p]); break                                      // push a variable
      case 6: e.push(e.stack[e.framePointer - p - 2]); break                     // push a local variable
      case 7: e.push(e.stack[e.framePointer + p - 1]); break                     // push a parameter
      case 8:                                                                    // pop the return value, or a frame
        if (p === 0) e.returnValue = e.pop()
        else if (p === 1) {
          if (e.stackPointer === 15) {
            e.ip = -1
            break
          }
          e.framePointer = e.pop()
          e.ip = e.pop()
        } else e.ip = -1
        break
      case 9: e.variables[p] = e.pop(); break                                    // pop a variable
      case 10: e.stack[e.framePointer - p - 2] = e.pop(); break                  // pop a local variable
      case 11: e.stack[e.framePointer + p - 1] = e.pop(); break                  // pop a parameter
      case 12: e.stackPointer += p; break                                        // rewind the stack
      case 13: e.stackPointer -= p; break                                        // forward the stack
      case 14: {                                                                 // call a script function
        const fn = this.functions[p & 0xff]
        e.returnValue = ScriptEngine.word(fn ? fn(e, owner) : 0)
        break
      }
      case 15:                                                                   // jump if zero
        if (e.pop() === 0) e.ip = p & 0x7fff
        break
      case 16: {                                                                 // unary
        const v = e.pop()
        if (p === 0) e.push(v === 0 ? 1 : 0)
        else if (p === 1) e.push(-v)
        else if (p === 2) e.push(~v)
        else e.ip = -1
        break
      }
      case 17: {                                                                 // binary
        const right = e.pop()
        const left = e.pop()
        e.push(ScriptMachine.binary(p & 0x1f, left, right))
        break
      }
      case 18:                                                                   // return
        if (e.stackPointer === 15) {
          e.ip = -1
          break
        }
        e.returnValue = e.pop()
        e.ip = e.pop()
        e.subroutine = false
        break
      default: e.ip = -1
    }
    return e.ip >= 0
  }

  /** The binary operations, as the original's table orders them (left and right signed words). */
  static binary (op: number, a: number, b: number): number {

    switch (op) {
      case 0: return a !== 0 && b !== 0 ? 1 : 0
      case 1: return a !== 0 || b !== 0 ? 1 : 0
      case 2: return a === b ? 1 : 0
      case 3: return a !== b ? 1 : 0
      case 4: return a < b ? 1 : 0
      case 5: return a <= b ? 1 : 0
      case 6: return a > b ? 1 : 0
      case 7: return a >= b ? 1 : 0
      case 8: return a + b
      case 9: return a - b
      case 10: return Math.imul(a, b)
      case 11: return b === 0 ? 0 : Math.trunc(a / b)
      case 12: return (b & 63) >= 16 ? (a < 0 ? -1 : 0) : a >> (b & 63)
      case 13: return (b & 63) >= 16 ? 0 : a << (b & 63)
      case 14: return a & b
      case 15: return a | b
      case 16: return b === 0 ? 0 : a % b
      case 17: return a ^ b
      default: return 0
    }
  }
}
