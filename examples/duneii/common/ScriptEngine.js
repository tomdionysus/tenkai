// One running EMC script's state, as the original keeps it per unit, structure or team: where it is (a word offset
// into the script's code, or -1 when stopped), its return value, its five variables, and a stack of 15 words with
// its stack and frame pointers. Plain data, so it snapshots with its owner. ScriptMachine runs it.

export class ScriptEngine {
  constructor () {
    this.reset(-1)
  }

  /** Starts the script at a word offset (a type's entry in the script's ORDR), clearing the stack. */
  reset (at) {
    this.ip = at
    this.returnValue = 0
    this.framePointer = 17
    this.stackPointer = 15
    this.variables = [0, 0, 0, 0, 0]
    this.stack = new Array(15).fill(0)
    this.subroutine = false
    /** Ticks the owner waits before running more instructions (set by script functions) */
    this.delay = 0
  }

  get running () {
    return this.ip >= 0
  }

  push (value) {
    this.stack[--this.stackPointer] = ScriptEngine.word(value)
  }

  pop () {
    return this.stack[this.stackPointer++]
  }

  /** The value `n` places up the stack from the top (0 the top), as script functions read their arguments. */
  peek (n) {
    return this.stack[this.stackPointer + n]
  }

  /** A value as the 68000 keeps a word: signed 16 bits. */
  static word (v) {
    return ((v & 0xffff) ^ 0x8000) - 0x8000
  }

  snapshot () {
    return { ip: this.ip, returnValue: this.returnValue, framePointer: this.framePointer, stackPointer: this.stackPointer, variables: this.variables.slice(), stack: this.stack.slice(), subroutine: this.subroutine, delay: this.delay }
  }

  static from (s) {
    const e = new ScriptEngine()
    Object.assign(e, s)
    e.variables = s.variables.slice()
    e.stack = s.stack.slice()
    return e
  }
}
