// Decode SCUMM v5 bytecode into instruction objects for the structurer and the JS emitter.
//
// Each instruction is { at, end, k, ... }:
//   k: 'stmt'    a call: { name, args, result }       result is a variable, or null
//   k: 'if'      jump to `target` unless `cond` holds  (SCUMM's conditional jumps all read "unless")
//   k: 'goto'    { target }
//   k: 'yield'   breakHere: the script gives up the rest of the frame
//   k: 'end'     stopObjectCode
//   k: 'wait'    { name, args }  re-runs itself next frame until its condition clears
//   k: 'override' beginOverride, with the jump an abort resumes at: { target }
//   k: 'endOverride'
//
// Expressions are { k: 'num', v } | { k: 'var', v } | { k: 'str', bytes } | { k: 'list', items } |
// { k: 'op', op, a, b } | { k: 'call', ins } (an instruction used as a value in an expression).
const P1 = 0x80
const P2 = 0x40
const P3 = 0x20

/** A number. */
export interface NumExpr {
  k: 'num'
  v: number
}

/** A variable, with SCUMM's index (another variable or a constant) added to its number. */
export interface VarExpr {
  k: 'var'
  v: number
  index?: Expr
}

/** A string's bytes, without the terminator. */
export interface StrExpr {
  k: 'str'
  bytes: number[]
}

/** A list of values. */
export interface ListExpr {
  k: 'list'
  items: Expr[]
}

/** A sub-operation of a chained instruction (actorOps, verbOps, print): its name and arguments. */
export interface Sub {
  k: 'sub'
  name: string
  args: Expr[]
}

/** The sub-operations of a chained instruction. */
export interface SubList {
  k: 'list'
  items: Sub[]
}

/** Arithmetic or a comparison of two values. */
export interface OpExpr {
  k: 'op'
  op: '+' | '-' | '*' | '/' | '<=' | '>=' | '<' | '>' | '==' | '!='
  a: Expr
  b: Expr
}

/** An instruction used as a value: a test, or an operation inside an expression. */
export interface CallExpr {
  k: 'call'
  ins: StmtIns
}

/** Two conditions joined by &&. */
export interface AndCond {
  k: 'and'
  a: Cond
  b: Cond
}

/** A condition negated. */
export interface NotCond {
  k: 'not'
  a: Cond
}

export type Expr = NumExpr | VarExpr | StrExpr | ListExpr | SubList | OpExpr | CallExpr

/** What a conditional jump tests. */
export type Cond = OpExpr | CallExpr | AndCond | NotCond

/** A call: an operation's name, its arguments, and the variable its result goes to, or null. */
export interface StmtIns {
  k: 'stmt'
  name: string
  args: Expr[]
  result: VarExpr | null
}

/** A jump to `target` unless `cond` holds. */
export interface IfIns {
  k: 'if'
  cond: Cond
  target: number
}

export interface GotoIns {
  k: 'goto'
  target: number
}

/** A wait that re-runs itself next frame until its condition clears. */
export interface WaitIns {
  k: 'wait'
  name: string
  args: Expr[]
}

/** beginOverride, with the address an aborted cutscene resumes at. */
export interface OverrideIns {
  k: 'override'
  target: number
}

/** An instruction as decoded, before its place in the code is added. */
export type Decoded = StmtIns | IfIns | GotoIns | WaitIns | OverrideIns | { k: 'yield' } | { k: 'end' } | { k: 'endOverride' }

/** Where an instruction is in the code, and its opcode; `target` is where a jump goes. */
export interface Place {
  at: number
  end: number
  opcode: number
  target?: number
}

/** A decoded instruction. */
export type Instruction = Decoded & Place

/** An instruction that does not jump: what a structured script's statements hold. */
export type PlainIns = (StmtIns | WaitIns | { k: 'endOverride' }) & Place

const num = (v: number): NumExpr => ({ k: 'num', v })

class Decoder {
  declare code: Uint8Array
  declare pc: number
  declare end: number
  declare op: number

  constructor (code: Uint8Array, start: number, end: number) {
    this.code = code
    this.pc = start
    this.end = end
  }

  byte (): number {
    if (this.pc >= this.code.length) throw new Error('ran off the end of the code')
    return this.code[this.pc++]
  }

  word (): number { var lo = this.byte(); return lo | (this.byte() << 8) }
  sword (): number { var v = this.word(); return v >= 0x8000 ? v - 0x10000 : v }

  /** A variable reference, with SCUMM's indexed form (var + var or var + constant). */
  varRef (v: number): VarExpr {
    if (v & 0x2000) {
      var a = this.word()
      var index = (a & 0x2000) ? this.varRef(a & ~0x2000) : num(a & 0xFFF)
      return { k: 'var', v: v & ~0x2000, index }
    }
    return { k: 'var', v }
  }

  getVar (): VarExpr { return this.varRef(this.word()) }
  b (mask: number): Expr { return (this.op & mask) ? this.getVar() : num(this.byte()) }
  w (mask: number): Expr { return (this.op & mask) ? this.getVar() : num(this.sword()) }
  result (): VarExpr { return this.varRef(this.word()) }

  vararg (): ListExpr {
    var items: Expr[] = []
    while ((this.op = this.byte()) !== 0xFF) items.push(this.w(P1))
    return { k: 'list', items }
  }

  string (): StrExpr {
    var start = this.pc
    var c
    while ((c = this.byte()) !== 0) {
      if (c === 0xFF) {
        var k = this.byte()
        if (k !== 1 && k !== 2 && k !== 3 && k !== 8) this.pc += 2
      }
    }
    return { k: 'str', bytes: Array.from(this.code.subarray(start, this.pc - 1)) }
  }

  stmt (name: string, args: Expr[], result: VarExpr | null = null): StmtIns { return { k: 'stmt', name, args, result } }
  cond (op: OpExpr['op'], a: Expr, b: Expr): IfIns { return { k: 'if', cond: { k: 'op', op, a, b }, target: this.jumpTarget() } }
  jumpTarget (): number { var off = this.sword(); return this.pc + off }

  next (): Instruction {
    var at = this.pc
    var op = this.op = this.byte()
    var ins = this.decode(op)
    return Object.assign(ins, { at, end: this.pc, opcode: op })
  }

  decode (op: number): Decoded {
    var r: VarExpr
    var a: Expr | number
    switch (op) {
      case 0x00: case 0xA0: return { k: 'end' }
      case 0x80: return { k: 'yield' }
      case 0x18: return { k: 'goto', target: this.jumpTarget() }
      case 0x01: case 0x21: case 0x41: case 0x61: case 0x81: case 0xA1: case 0xC1: case 0xE1:
        return this.stmt('putActor', [this.b(P1), this.w(P2), this.w(P3)])
      case 0x02: case 0x82: return this.stmt('startMusic', [this.b(P1)])
      case 0x1C: case 0x9C: return this.stmt('startSound', [this.b(P1)])
      case 0x3C: case 0xBC: return this.stmt('stopSound', [this.b(P1)])
      case 0x20: return this.stmt('stopMusic', [])
      case 0x03: case 0x83: r = this.result(); return this.stmt('getActorRoom', [this.b(P1)], r)
      // Comparisons test the immediate against the variable: isGreaterEqual jumps unless value >= var
      case 0x04: case 0x84: a = this.getVar(); return this.cond('<=', a, this.w(P1))
      case 0x08: case 0x88: a = this.getVar(); return this.cond('!=', a, this.w(P1))
      case 0x38: case 0xB8: a = this.getVar(); return this.cond('>=', a, this.w(P1))
      case 0x44: case 0xC4: a = this.getVar(); return this.cond('>', a, this.w(P1))
      case 0x48: case 0xC8: a = this.getVar(); return this.cond('==', a, this.w(P1))
      case 0x78: case 0xF8: a = this.getVar(); return this.cond('<', a, this.w(P1))
      case 0x28: return this.cond('==', this.getVar(), num(0))
      case 0xA8: return this.cond('!=', this.getVar(), num(0))
      case 0x05: case 0x85: {
        var obj = this.w(P1)
        this.op = this.byte()
        switch (this.op & 0x1F) {
          case 1: return this.stmt('drawObjectAt', [obj, this.w(P1), this.w(P2)])
          case 2: return this.stmt('drawObjectState', [obj, this.w(P1)])
          default: return this.stmt('drawObject', [obj])
        }
      }
      case 0x06: case 0x86: r = this.result(); return this.stmt('getActorElevation', [this.b(P1)], r)
      case 0x07: case 0x47: case 0x87: case 0xC7: return this.stmt('setState', [this.w(P1), this.b(P2)])
      case 0x09: case 0x49: case 0x89: case 0xC9: return this.stmt('faceActor', [this.b(P1), this.w(P2)])
      case 0x0A: case 0x2A: case 0x4A: case 0x6A: case 0x8A: case 0xAA: case 0xCA: case 0xEA: {
        var s = this.b(P1)
        return this.stmt('startScript', [s, this.vararg(), num(op & 0x20 ? 1 : 0), num(op & 0x40 ? 1 : 0)])
      }
      case 0x0B: case 0x4B: case 0x8B: case 0xCB: r = this.result(); return this.stmt('getVerbEntrypoint', [this.w(P1), this.w(P2)], r)
      case 0x0C: case 0x8C: {
        this.op = this.byte()
        if (this.op === 17) return this.stmt('clearHeap', [])
        var sub = this.op & 0x3F
        a = this.b(P1)
        if (sub === 20) return this.stmt('loadFlObject', [this.w(P2), a])
        if (sub === 36) { var x = this.b(P2); return this.stmt('resource36', [a, x, num(this.byte())]) }
        if (sub === 35 || sub === 37) return this.stmt('resource' + sub, [a, this.b(P2)])
        if (sub === 18) return this.stmt('loadCharset', [a])
        return this.stmt('resource', [num(sub), a])
      }
      case 0x0D: case 0x4D: case 0x8D: case 0xCD: return this.stmt('walkActorToActor', [this.b(P1), this.b(P2), num(this.byte())])
      case 0x0E: case 0x4E: case 0x8E: case 0xCE: return this.stmt('putActorAtObject', [this.b(P1), this.w(P2)])
      case 0x0F: case 0x8F: r = this.result(); return this.stmt('getObjectState', [this.w(P1)], r)
      case 0x10: case 0x90: r = this.result(); return this.stmt('getObjectOwner', [this.w(P1)], r)
      case 0x11: case 0x51: case 0x91: case 0xD1: return this.stmt('animateActor', [this.b(P1), this.b(P2)])
      case 0x12: case 0x92: return this.stmt('panCameraTo', [this.w(P1)])
      case 0x13: case 0x53: case 0x93: case 0xD3: return this.actorOps()
      case 0x14: case 0x94: a = this.b(P1); return this.stmt('print', [a, this.parseString()])
      case 0xD8: return this.stmt('printEgo', [this.parseString()])
      case 0x15: case 0x55: case 0x95: case 0xD5: r = this.result(); return this.stmt('actorFromPos', [this.w(P1), this.w(P2)], r)
      case 0x16: case 0x96: r = this.result(); return this.stmt('getRandomNr', [this.b(P1)], r)
      case 0x17: case 0x97: r = this.result(); return this.stmt('and', [this.w(P1)], r)
      case 0x57: case 0xD7: r = this.result(); return this.stmt('or', [this.w(P1)], r)
      case 0x19: case 0x39: case 0x59: case 0x79: case 0x99: case 0xB9: case 0xD9: case 0xF9: {
        a = this.b(P1)
        if (a.k === 'num' && a.v === 0xFE) return this.stmt('stopSentence', [])
        return this.stmt('doSentence', [a, this.w(P2), this.w(P3)])
      }
      case 0x1A: case 0x9A: r = this.result(); return this.stmt('move', [this.w(P1)], r)
      case 0x1B: case 0x9B: r = this.result(); return this.stmt('multiply', [this.w(P1)], r)
      case 0x3A: case 0xBA: r = this.result(); return this.stmt('subtract', [this.w(P1)], r)
      case 0x5A: case 0xDA: r = this.result(); return this.stmt('add', [this.w(P1)], r)
      case 0x5B: case 0xDB: r = this.result(); return this.stmt('divide', [this.w(P1)], r)
      case 0x46: return this.stmt('increment', [], this.result())
      case 0xC6: return this.stmt('decrement', [], this.result())
      case 0x1D: case 0x9D: {
        a = this.w(P1)
        var cls: Expr[] = []
        while ((this.op = this.byte()) !== 0xFF) cls.push(this.w(P1))
        return { k: 'if', cond: { k: 'call', ins: this.stmt('classOfIs', [a, { k: 'list', items: cls }]) }, target: this.jumpTarget() }
      }
      case 0x5D: case 0xDD: {
        a = this.w(P1)
        var c2: Expr[] = []
        while ((this.op = this.byte()) !== 0xFF) c2.push(this.w(P1))
        return this.stmt('setClass', [a, { k: 'list', items: c2 }])
      }
      case 0x1E: case 0x3E: case 0x5E: case 0x7E: case 0x9E: case 0xBE: case 0xDE: case 0xFE:
        return this.stmt('walkActorTo', [this.b(P1), this.w(P2), this.w(P3)])
      case 0x1F: case 0x5F: case 0x9F: case 0xDF: {
        a = this.b(P1)
        var box = this.b(P2)
        return { k: 'if', cond: { k: 'call', ins: this.stmt('isActorInBox', [a, box]) }, target: this.jumpTarget() }
      }
      case 0x22: case 0xA2: r = this.result(); return this.stmt('getAnimCounter', [this.b(P1)], r)
      case 0x23: case 0xA3: r = this.result(); return this.stmt('getActorY', [this.w(P1)], r)
      case 0x43: case 0xC3: r = this.result(); return this.stmt('getActorX', [this.w(P1)], r)
      case 0x24: case 0x64: case 0xA4: case 0xE4:
        return this.stmt('loadRoomWithEgo', [this.w(P1), this.b(P2), num(this.sword()), num(this.sword())])
      case 0x25: case 0x65: case 0xA5: case 0xE5: return this.stmt('pickupObject', [this.w(P1), this.b(P2)])
      case 0x26: case 0xA6: {
        r = this.result()
        var n = this.byte()
        var vals: Expr[] = []
        for (var i = 0; i < n; i++) vals.push(num(op & 0x80 ? this.sword() : this.byte()))
        return this.stmt('setVarRange', [{ k: 'list', items: vals }], r)
      }
      case 0x27: return this.stringOps()
      case 0x29: case 0x69: case 0xA9: case 0xE9: return this.stmt('setOwnerOf', [this.w(P1), this.b(P2)])
      case 0x2B: return this.stmt('delay', [this.getVar()])
      case 0x2E: return this.stmt('delay', [num(this.byte() | (this.byte() << 8) | (this.byte() << 16))])
      case 0x2C: return this.cursorCommand()
      case 0x2D: case 0x6D: case 0xAD: case 0xED: return this.stmt('putActorInRoom', [this.b(P1), this.b(P2)])
      case 0x30: case 0xB0: {
        this.op = this.byte()
        switch (this.op & 0x1F) {
          case 1: return this.stmt('setBoxFlags', [this.b(P1), this.b(P2)])
          case 2: return this.stmt('setBoxScale', [this.b(P1), this.b(P2)])
          case 3: return this.stmt('setBoxScaleSlot', [this.b(P1), this.b(P2)])
          case 4: return this.stmt('createBoxMatrix', [])
        }
        return this.stmt('matrixOps', [num(this.op & 0x1F)])
      }
      case 0x31: case 0xB1: r = this.result(); return this.stmt('getInventoryCount', [this.b(P1)], r)
      case 0x32: case 0xB2: return this.stmt('setCameraAt', [this.w(P1)])
      case 0x33: case 0x73: case 0xB3: case 0xF3: return this.roomOps()
      case 0x34: case 0x74: case 0xB4: case 0xF4: r = this.result(); return this.stmt('getDist', [this.w(P1), this.w(P2)], r)
      case 0x35: case 0x75: case 0xB5: case 0xF5: r = this.result(); return this.stmt('findObject', [this.b(P1), this.b(P2)], r)
      case 0x36: case 0x76: case 0xB6: case 0xF6: return this.stmt('walkActorToObject', [this.b(P1), this.w(P2)])
      case 0x37: case 0x77: case 0xB7: case 0xF7: {
        a = this.w(P1)
        var verb = this.b(P2)
        return this.stmt('startObject', [a, verb, this.vararg()])
      }
      case 0x3B: case 0xBB: r = this.result(); return this.stmt('getActorScale', [this.b(P1)], r)
      case 0x3D: case 0x7D: case 0xBD: case 0xFD: r = this.result(); return this.stmt('findInventory', [this.b(P1), this.b(P2)], r)
      case 0x3F: case 0x7F: case 0xBF: case 0xFF: {
        a = this.w(P1)
        var y = this.w(P2)
        this.op = this.byte()
        return this.stmt('drawBox', [a, y, this.w(P1), this.w(P2), this.b(P3)])
      }
      case 0x40: return this.stmt('cutscene', [this.vararg()])
      case 0xC0: return this.stmt('endCutscene', [])
      case 0x42: case 0xC2: a = this.b(P1); return this.stmt('chainScript', [a, this.vararg()])
      case 0x4C: return this.stmt('soundKludge', [this.vararg()])
      case 0x52: case 0xD2: return this.stmt('actorFollowCamera', [this.b(P1)])
      case 0x54: case 0xD4: a = this.w(P1); return this.stmt('setObjectName', [a, this.string()])
      case 0x56: case 0xD6: r = this.result(); return this.stmt('getActorMoving', [this.b(P1)], r)
      case 0x58:
        if (this.byte()) {
          // beginOverride is always followed by a jump; an aborted cutscene resumes at that jump
          this.byte()
          var off = this.sword()
          return { k: 'override', target: this.pc + off }
        }
        return { k: 'endOverride' }
      case 0x60: case 0xE0: return this.stmt('freezeScripts', [this.b(P1)])
      case 0x62: case 0xE2: return this.stmt('stopScript', [this.b(P1)])
      case 0x63: case 0xE3: r = this.result(); return this.stmt('getActorFacing', [this.b(P1)], r)
      case 0x66: case 0xE6: r = this.result(); return this.stmt('getClosestObjActor', [this.w(P1)], r)
      case 0x67: case 0xE7: r = this.result(); return this.stmt('getStringWidth', [this.b(P1)], r)
      case 0x68: case 0xE8: r = this.result(); return this.stmt('isScriptRunning', [this.b(P1)], r)
      case 0x6B: case 0xEB: return this.stmt('debug', [this.w(P1)])
      case 0x6C: case 0xEC: r = this.result(); return this.stmt('getActorWidth', [this.b(P1)], r)
      case 0x6E: case 0xEE: return this.stmt('stopObjectScript', [this.w(P1)])
      case 0x70: case 0xF0: a = this.b(P1); return this.stmt('lights', [a, num(this.byte()), num(this.byte())])
      case 0x71: case 0xF1: r = this.result(); return this.stmt('getActorCostume', [this.b(P1)], r)
      case 0x72: case 0xF2: return this.stmt('loadRoom', [this.b(P1)])
      case 0x7A: case 0xFA: return this.verbOps()
      case 0x7B: case 0xFB: r = this.result(); return this.stmt('getActorWalkBox', [this.b(P1)], r)
      case 0x7C: case 0xFC: r = this.result(); return this.stmt('isSoundRunning', [this.b(P1)], r)
      case 0x98: return this.stmt('systemOps', [num(this.byte())])
      case 0xA7: return this.stmt('dummy', [])
      case 0xAB: {
        this.op = this.byte()
        var sub2 = this.op
        return this.stmt(['', 'saveVerbs', 'restoreVerbs', 'deleteVerbs'][sub2 & 0x1F] || 'saveRestoreVerbs', [this.b(P1), this.b(P2), this.b(P3)])
      }
      case 0xAC: return this.expression()
      case 0xAE: {
        this.op = this.byte()
        switch (this.op & 0x1F) {
          case 1: return { k: 'wait', name: 'waitForActor', args: [this.b(P1)] }
          case 2: return { k: 'wait', name: 'waitForMessage', args: [] }
          case 3: return { k: 'wait', name: 'waitForCamera', args: [] }
          case 4: return { k: 'wait', name: 'waitForSentence', args: [] }
        }
        throw new Error('unknown wait ' + (this.op & 0x1F))
      }
      case 0xCC: {
        a = this.byte()
        var list: Expr[] = []
        var bb
        while ((bb = this.byte()) !== 0) list.push(num(bb))
        return this.stmt('pseudoRoom', [num(a), { k: 'list', items: list }])
      }
    }
    throw new Error('unknown opcode 0x' + op.toString(16))
  }

  parseString (): SubList {
    var parts: Sub[] = []
    while ((this.op = this.byte()) !== 0xFF) {
      switch (this.op & 0xF) {
        case 0: parts.push({ k: 'sub', name: 'at', args: [this.w(P1), this.w(P2)] }); break
        case 1: parts.push({ k: 'sub', name: 'color', args: [this.b(P1)] }); break
        case 2: parts.push({ k: 'sub', name: 'clipped', args: [this.w(P1)] }); break
        case 3: parts.push({ k: 'sub', name: 'erase', args: [this.w(P1), this.w(P2)] }); break
        case 4: parts.push({ k: 'sub', name: 'center', args: [] }); break
        case 6: parts.push({ k: 'sub', name: 'left', args: [] }); break
        case 7: parts.push({ k: 'sub', name: 'overhead', args: [] }); break
        case 8: parts.push({ k: 'sub', name: 'voice', args: [this.w(P1), this.w(P2)] }); break
        case 15: parts.push({ k: 'sub', name: 'text', args: [this.string()] }); return { k: 'list', items: parts }
        default: throw new Error('unknown print part ' + (this.op & 0xF))
      }
    }
    return { k: 'list', items: parts }
  }

  subs (table: Record<number, string[]>): SubList {
    var parts: Sub[] = []
    while ((this.op = this.byte()) !== 0xFF) {
      var sub = this.op & 0x1F
      var spec = table[sub]
      if (!spec) throw new Error('unknown sub-op ' + sub)
      var masks = [P1, P2, P3]
      var args = spec.slice(1).map((t, i) => t === 'b' ? this.b(masks[i]) : t === 'w' ? this.w(masks[i]) : this.string())
      parts.push({ k: 'sub', name: spec[0], args })
    }
    return { k: 'list', items: parts }
  }

  actorOps (): StmtIns {
    var act = this.b(P1)
    return this.stmt('actorOps', [act, this.subs({
      0: ['dummy', 'b'],
      1: ['costume', 'b'],
      2: ['walkSpeed', 'b', 'b'],
      3: ['sound', 'b'],
      4: ['walkAnimation', 'b'],
      5: ['talkAnimation', 'b', 'b'],
      6: ['standAnimation', 'b'],
      7: ['animation', 'b', 'b', 'b'],
      8: ['init'],
      9: ['elevation', 'w'],
      10: ['defaultAnimations'],
      11: ['palette', 'b', 'b'],
      12: ['talkColor', 'b'],
      13: ['name', 's'],
      14: ['initAnimation', 'b'],
      16: ['width', 'b'],
      17: ['scale', 'b', 'b'],
      18: ['neverZClip'],
      19: ['alwaysZClip', 'b'],
      20: ['ignoreBoxes'],
      21: ['followBoxes'],
      22: ['animationSpeed', 'b'],
      23: ['shadow', 'b']
    })])
  }

  verbOps (): StmtIns {
    var verb = this.b(P1)
    return this.stmt('verbOps', [verb, this.subs({
      1: ['image', 'w'],
      2: ['name', 's'],
      3: ['color', 'b'],
      4: ['hicolor', 'b'],
      5: ['at', 'w', 'w'],
      6: ['on'],
      7: ['off'],
      8: ['delete'],
      9: ['new'],
      16: ['dimColor', 'b'],
      17: ['dim'],
      18: ['key', 'b'],
      19: ['center'],
      20: ['nameString', 'w'],
      22: ['assignObject', 'w', 'b'],
      23: ['backColor', 'b']
    })])
  }

  cursorCommand (): StmtIns {
    this.op = this.byte()
    var names: Record<number, string> = { 1: 'cursorOn', 2: 'cursorOff', 3: 'userputOn', 4: 'userputOff', 5: 'cursorSoftOn', 6: 'cursorSoftOff', 7: 'userputSoftOn', 8: 'userputSoftOff' }
    var sub = this.op & 0x1F
    if (names[sub]) return this.stmt(names[sub], [])
    switch (sub) {
      case 10: return this.stmt('setCursorImage', [this.b(P1), this.b(P2)])
      case 11: return this.stmt('setCursorHotspot', [this.b(P1), this.b(P2), this.b(P3)])
      case 12: return this.stmt('setCursor', [this.b(P1)])
      case 13: return this.stmt('initCharset', [this.b(P1)])
      case 14: return this.stmt('charsetColors', [this.vararg()])
    }
    throw new Error('unknown cursor command ' + sub)
  }

  stringOps (): StmtIns {
    this.op = this.byte()
    var a
    switch (this.op & 0x1F) {
      case 1: a = this.b(P1); return this.stmt('loadString', [a, this.string()])
      case 2: return this.stmt('copyString', [this.b(P1), this.b(P2)])
      case 3: return this.stmt('setStringChar', [this.b(P1), this.b(P2), this.b(P3)])
      case 4: { var r = this.result(); return this.stmt('getStringChar', [this.b(P1), this.b(P2)], r) }
      case 5: return this.stmt('createString', [this.b(P1), this.b(P2)])
    }
    throw new Error('unknown string op ' + (this.op & 0x1F))
  }

  roomOps (): StmtIns {
    this.op = this.byte()
    var a: Expr, b: Expr, c: Expr, d: Expr
    switch (this.op & 0x1F) {
      case 1: return this.stmt('roomScroll', [this.w(P1), this.w(P2)])
      case 3: return this.stmt('setScreen', [this.w(P1), this.w(P2)])
      case 4:
        a = this.w(P1); b = this.w(P2); c = this.w(P3); this.op = this.byte()
        return this.stmt('setPalColor', [this.b(P1), a, b, c])
      case 5: return this.stmt('shakeOn', [])
      case 6: return this.stmt('shakeOff', [])
      case 7:
        a = this.b(P1); b = this.b(P2); this.op = this.byte(); c = this.b(P1); d = this.b(P2); this.op = this.byte()
        return this.stmt('roomScale', [a, b, c, d, this.b(P2)])
      case 8: return this.stmt('roomIntensity', [this.b(P1), this.b(P2), this.b(P3)])
      case 9: return this.stmt('saveLoad', [this.b(P1), this.b(P2)])
      case 10: return this.stmt('screenEffect', [this.w(P1)])
      case 11:
        a = this.w(P1); b = this.w(P2); c = this.w(P3); this.op = this.byte()
        return this.stmt('rgbRoomIntensity', [a, b, c, this.b(P1), this.b(P2)])
      case 12:
        a = this.w(P1); b = this.w(P2); c = this.w(P3); this.op = this.byte()
        return this.stmt('roomShadow', [a, b, c, this.b(P1), this.b(P2)])
      case 13: case 14: {
        var sub = this.op & 0x1F
        a = this.b(P1)
        var name: number[] = []
        var ch
        while ((ch = this.byte())) name.push(ch)
        return this.stmt(sub === 13 ? 'saveString' : 'loadStringFile', [a, { k: 'str', bytes: name }])
      }
      case 15:
        a = this.b(P1); this.op = this.byte(); b = this.b(P1); c = this.b(P2); this.op = this.byte()
        return this.stmt('palManipulate', [a, b, c, this.b(P1)])
      case 16: a = this.b(P1); return this.stmt('colorCycleDelay', [a, this.b(P2)])
    }
    throw new Error('unknown room op ' + (this.op & 0x1F))
  }

  expression (): StmtIns {
    var r = this.result()
    var stack: Expr[] = []
    while ((this.op = this.byte()) !== 0xFF) {
      var x: Expr, y: Expr
      switch (this.op & 0x1F) {
        case 1: stack.push(this.w(P1)); break
        case 2: y = stack.pop()!; x = stack.pop()!; stack.push({ k: 'op', op: '+', a: x, b: y }); break
        case 3: y = stack.pop()!; x = stack.pop()!; stack.push({ k: 'op', op: '-', a: x, b: y }); break
        case 4: y = stack.pop()!; x = stack.pop()!; stack.push({ k: 'op', op: '*', a: x, b: y }); break
        case 5: y = stack.pop()!; x = stack.pop()!; stack.push({ k: 'op', op: '/', a: x, b: y }); break
        case 6: stack.push({ k: 'call', ins: this.next() as StmtIns & Place }); break
        default: throw new Error('unknown expression op ' + (this.op & 0x1F))
      }
    }
    return this.stmt('expression', [stack.pop()!], r)
  }
}

/** Decode a whole script into instructions. */
function decodeScript (code: Uint8Array, start: number, end: number): Instruction[] {
  var d = new Decoder(code, start, end)
  var list: Instruction[] = []
  while (d.pc < end) list.push(d.next())
  return list
}

export { Decoder, decodeScript }
