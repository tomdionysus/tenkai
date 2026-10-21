/**
 * The SCUMM v5 instruction set. Each opcode's high bits say whether its first three parameters are
 * variables (bit set) or immediate values; ScummVM's names are kept so the two can be read side by side.
 */
import type { Actor } from './actor.ts'
import type { Engine } from './engine.ts'

const P1 = 0x80
const P2 = 0x40
const P3 = 0x20

// The opcode table, as in ScummVM's ScummEngine_v5::setupOpcodes
const TABLE = {
  0x00: 'stopObjectCode', 0x01: 'putActor', 0x02: 'startMusic', 0x03: 'getActorRoom',
  0x04: 'isGreaterEqual', 0x05: 'drawObject', 0x06: 'getActorElevation', 0x07: 'setState',
  0x08: 'isNotEqual', 0x09: 'faceActor', 0x0a: 'startScript', 0x0b: 'getVerbEntrypoint',
  0x0c: 'resourceRoutines', 0x0d: 'walkActorToActor', 0x0e: 'putActorAtObject', 0x0f: 'getObjectState',
  0x10: 'getObjectOwner', 0x11: 'animateActor', 0x12: 'panCameraTo', 0x13: 'actorOps',
  0x14: 'print', 0x15: 'actorFromPos', 0x16: 'getRandomNr', 0x17: 'and',
  0x18: 'jumpRelative', 0x19: 'doSentence', 0x1a: 'move', 0x1b: 'multiply',
  0x1c: 'startSound', 0x1d: 'ifClassOfIs', 0x1e: 'walkActorTo', 0x1f: 'isActorInBox',
  0x20: 'stopMusic', 0x21: 'putActor', 0x22: 'getAnimCounter', 0x23: 'getActorY',
  0x24: 'loadRoomWithEgo', 0x25: 'pickupObject', 0x26: 'setVarRange', 0x27: 'stringOps',
  0x28: 'equalZero', 0x29: 'setOwnerOf', 0x2a: 'startScript', 0x2b: 'delayVariable',
  0x2c: 'cursorCommand', 0x2d: 'putActorInRoom', 0x2e: 'delay',
  0x30: 'matrixOps', 0x31: 'getInventoryCount', 0x32: 'setCameraAt', 0x33: 'roomOps',
  0x34: 'getDist', 0x35: 'findObject', 0x36: 'walkActorToObject', 0x37: 'startObject',
  0x38: 'isLessEqual', 0x39: 'doSentence', 0x3a: 'subtract', 0x3b: 'getActorScale',
  0x3c: 'stopSound', 0x3d: 'findInventory', 0x3e: 'walkActorTo', 0x3f: 'drawBox',
  0x40: 'cutscene', 0x41: 'putActor', 0x42: 'chainScript', 0x43: 'getActorX',
  0x44: 'isLess', 0x46: 'increment', 0x47: 'setState',
  0x48: 'isEqual', 0x49: 'faceActor', 0x4a: 'startScript', 0x4b: 'getVerbEntrypoint',
  0x4c: 'soundKludge', 0x4d: 'walkActorToActor', 0x4e: 'putActorAtObject',
  0x51: 'animateActor', 0x52: 'actorFollowCamera', 0x53: 'actorOps',
  0x54: 'setObjectName', 0x55: 'actorFromPos', 0x56: 'getActorMoving', 0x57: 'or',
  0x58: 'beginOverride', 0x59: 'doSentence', 0x5a: 'add', 0x5b: 'divide',
  0x5d: 'setClass', 0x5e: 'walkActorTo', 0x5f: 'isActorInBox',
  0x60: 'freezeScripts', 0x61: 'putActor', 0x62: 'stopScript', 0x63: 'getActorFacing',
  0x64: 'loadRoomWithEgo', 0x65: 'pickupObject', 0x66: 'getClosestObjActor', 0x67: 'getStringWidth',
  0x68: 'isScriptRunning', 0x69: 'setOwnerOf', 0x6a: 'startScript', 0x6b: 'debug',
  0x6c: 'getActorWidth', 0x6d: 'putActorInRoom', 0x6e: 'stopObjectScript',
  0x70: 'lights', 0x71: 'getActorCostume', 0x72: 'loadRoom', 0x73: 'roomOps',
  0x74: 'getDist', 0x75: 'findObject', 0x76: 'walkActorToObject', 0x77: 'startObject',
  0x78: 'isGreater', 0x79: 'doSentence', 0x7a: 'verbOps', 0x7b: 'getActorWalkBox',
  0x7c: 'isSoundRunning', 0x7d: 'findInventory', 0x7e: 'walkActorTo', 0x7f: 'drawBox',
  0x80: 'breakHere', 0x81: 'putActor', 0x82: 'startMusic', 0x83: 'getActorRoom',
  0x84: 'isGreaterEqual', 0x85: 'drawObject', 0x86: 'getActorElevation', 0x87: 'setState',
  0x88: 'isNotEqual', 0x89: 'faceActor', 0x8a: 'startScript', 0x8b: 'getVerbEntrypoint',
  0x8c: 'resourceRoutines', 0x8d: 'walkActorToActor', 0x8e: 'putActorAtObject', 0x8f: 'getObjectState',
  0x90: 'getObjectOwner', 0x91: 'animateActor', 0x92: 'panCameraTo', 0x93: 'actorOps',
  0x94: 'print', 0x95: 'actorFromPos', 0x96: 'getRandomNr', 0x97: 'and',
  0x98: 'systemOps', 0x99: 'doSentence', 0x9a: 'move', 0x9b: 'multiply',
  0x9c: 'startSound', 0x9d: 'ifClassOfIs', 0x9e: 'walkActorTo', 0x9f: 'isActorInBox',
  0xa0: 'stopObjectCode', 0xa1: 'putActor', 0xa2: 'getAnimCounter', 0xa3: 'getActorY',
  0xa4: 'loadRoomWithEgo', 0xa5: 'pickupObject', 0xa6: 'setVarRange', 0xa7: 'dummy',
  0xa8: 'notEqualZero', 0xa9: 'setOwnerOf', 0xaa: 'startScript', 0xab: 'saveRestoreVerbs',
  0xac: 'expression', 0xad: 'putActorInRoom', 0xae: 'wait',
  0xb0: 'matrixOps', 0xb1: 'getInventoryCount', 0xb2: 'setCameraAt', 0xb3: 'roomOps',
  0xb4: 'getDist', 0xb5: 'findObject', 0xb6: 'walkActorToObject', 0xb7: 'startObject',
  0xb8: 'isLessEqual', 0xb9: 'doSentence', 0xba: 'subtract', 0xbb: 'getActorScale',
  0xbc: 'stopSound', 0xbd: 'findInventory', 0xbe: 'walkActorTo', 0xbf: 'drawBox',
  0xc0: 'endCutscene', 0xc1: 'putActor', 0xc2: 'chainScript', 0xc3: 'getActorX',
  0xc4: 'isLess', 0xc6: 'decrement', 0xc7: 'setState',
  0xc8: 'isEqual', 0xc9: 'faceActor', 0xca: 'startScript', 0xcb: 'getVerbEntrypoint',
  0xcc: 'pseudoRoom', 0xcd: 'walkActorToActor', 0xce: 'putActorAtObject',
  0xd1: 'animateActor', 0xd2: 'actorFollowCamera', 0xd3: 'actorOps',
  0xd4: 'setObjectName', 0xd5: 'actorFromPos', 0xd6: 'getActorMoving', 0xd7: 'or',
  0xd8: 'printEgo', 0xd9: 'doSentence', 0xda: 'add', 0xdb: 'divide',
  0xdd: 'setClass', 0xde: 'walkActorTo', 0xdf: 'isActorInBox',
  0xe0: 'freezeScripts', 0xe1: 'putActor', 0xe2: 'stopScript', 0xe3: 'getActorFacing',
  0xe4: 'loadRoomWithEgo', 0xe5: 'pickupObject', 0xe6: 'getClosestObjActor', 0xe7: 'getStringWidth',
  0xe8: 'isScriptRunning', 0xe9: 'setOwnerOf', 0xea: 'startScript', 0xeb: 'debug',
  0xec: 'getActorWidth', 0xed: 'putActorInRoom', 0xee: 'stopObjectScript',
  0xf0: 'lights', 0xf1: 'getActorCostume', 0xf2: 'loadRoom', 0xf3: 'roomOps',
  0xf4: 'getDist', 0xf5: 'findObject', 0xf6: 'walkActorToObject', 0xf7: 'startObject',
  0xf8: 'isGreater', 0xf9: 'doSentence', 0xfa: 'verbOps', 0xfb: 'getActorWalkBox',
  0xfc: 'isSoundRunning', 0xfd: 'findInventory', 0xfe: 'walkActorTo', 0xff: 'drawBox'
} as const

/** The name of an instruction's handler. */
export type OpName = typeof TABLE[keyof typeof TABLE]

/** An instruction's handler, run on the engine with the script pointer after the opcode. */
export type Opcode = (this: Engine) => void

/** The parameter helpers the handlers use, mixed into the engine. */
export interface OpcodeHelpers {
  getVar (): number
  getVarOrDirectByte (mask: number): number
  getVarOrDirectWord (mask: number): number
  getResultPos (): void
  setResult (value: number): void
  jumpRelative (cond: boolean): void
  getWordVararg (): number[]
  derefActor (n: number): Actor
  decodeParseString (): void
}

const s16 = (v: number) => (v << 16) >> 16

// Parameter helpers, mixed into the engine
const helpers: OpcodeHelpers & ThisType<Engine> = {
  getVar () { return this.readVar(this.fetchWord()) },
  getVarOrDirectByte (mask) { return (this.opcode & mask) ? this.getVar() : this.fetchByte() },
  getVarOrDirectWord (mask) { return (this.opcode & mask) ? this.getVar() : this.fetchWordSigned() },

  getResultPos () {
    var r = this.fetchWord()
    if (r & 0x2000) {
      var a = this.fetchWord()
      if (a & 0x2000) r += this.readVar(a & ~0x2000)
      else r += a & 0xFFF
      r &= ~0x2000
    }
    this.resultVar = r
  },

  setResult (value) { this.writeVar(this.resultVar, value) },

  jumpRelative (cond) {
    var offset = this.fetchWordSigned()
    if (!cond) this.pc += offset
  },

  getWordVararg () {
    var args = new Array(25).fill(0)
    var i = 0
    while ((this.opcode = this.fetchByte()) !== 0xFF) args[i++] = this.getVarOrDirectWord(P1)
    return args
  },

  derefActor (n) {
    var a = this.actors[n]
    if (!a) throw new Error('Invalid actor ' + n)
    return a
  },

  /** The text parameters of print and printEgo, then the text itself. */
  decodeParseString () {
    var slot
    switch (this.actorToPrintStrFor) {
      case 252: slot = 3; break
      case 253: slot = 2; break
      case 254: slot = 1; break
      default: slot = 0
    }
    var st = this.string[slot]
    Object.assign(st, st.default)
    while ((this.opcode = this.fetchByte()) !== 0xFF) {
      switch (this.opcode & 0xF) {
        case 0:
          st.xpos = this.getVarOrDirectWord(P1)
          st.ypos = this.getVarOrDirectWord(P2)
          st.overhead = false
          break
        case 1: st.color = this.getVarOrDirectByte(P1); break
        case 2: st.right = this.getVarOrDirectWord(P1); break
        case 3:
          this.getVarOrDirectWord(P1)
          this.getVarOrDirectWord(P2)
          break
        case 4:
          st.center = true
          st.overhead = false
          break
        case 6:
          st.center = false
          st.overhead = false
          break
        case 7: st.overhead = true; break
        case 8:
          this.getVarOrDirectWord(P1)
          this.getVarOrDirectWord(P2)
          break
        case 15: {
          var len = this.resStrLen(this.code!, this.pc)
          var msg = this.code!.subarray(this.pc, this.pc + len + 1)
          this.pc += len + 1
          this.printString(slot, msg)
          return
        }
        default:
          throw new Error('decodeParseString: case ' + (this.opcode & 0xF))
      }
    }
    var keep = st.default
    Object.assign(keep, { xpos: st.xpos, ypos: st.ypos, right: st.right, height: st.height, color: st.color, center: st.center, charset: st.charset, overhead: st.overhead })
  }
}

const ops: Record<OpName, Opcode> = {
  stopObjectCode () { this.stopObjectCode() },

  putActor () {
    var a = this.derefActor(this.getVarOrDirectByte(P1))
    var x = this.getVarOrDirectWord(P2)
    var y = this.getVarOrDirectWord(P3)
    a.putActor(x, y, a.room)
  },

  startMusic () { this.sound.start(this.getVarOrDirectByte(P1)) },

  getActorRoom () {
    this.getResultPos()
    var act = this.getVarOrDirectByte(P1)
    this.setResult(this.actors[act] ? this.actors[act].room : 0)
  },

  isGreaterEqual () {
    var a = s16(this.getVar())
    var b = s16(this.getVarOrDirectWord(P1))
    this.jumpRelative(b >= a)
  },

  drawObject () {
    var state = 1
    var xpos = 255
    var ypos = 255
    var obj = this.getVarOrDirectWord(P1)
    this.opcode = this.fetchByte()
    switch (this.opcode & 0x1F) {
      case 1:
        xpos = this.getVarOrDirectWord(P1)
        ypos = this.getVarOrDirectWord(P2)
        break
      case 2: state = this.getVarOrDirectWord(P1); break
      case 0x1F: break
      default: throw new Error('drawObject: subopcode ' + (this.opcode & 0x1F))
    }
    var idx = this.getObjectIndex(obj)
    if (idx === -1) return
    var od = this.objs[idx]!
    if (xpos !== 0xFF) {
      od.walk_x += xpos * 8 - od.x_pos
      od.x_pos = xpos * 8
      od.walk_y += ypos * 8 - od.y_pos
      od.y_pos = ypos * 8
    }
    this.addObjectToDrawQue(idx)
    for (var i = this.objs.length - 1; i > 0; i--) {
      var o = this.objs[i]
      if (o && o.obj_nr && o.x_pos === od.x_pos && o.y_pos === od.y_pos && o.width === od.width && o.height === od.height) this.putState(o.obj_nr, 0)
    }
    this.putState(obj, state)
  },

  getActorElevation () {
    this.getResultPos()
    this.setResult(this.derefActor(this.getVarOrDirectByte(P1)).elevation)
  },

  setState () {
    var obj = this.getVarOrDirectWord(P1)
    var state = this.getVarOrDirectByte(P2)
    this.putState(obj, state)
    this.markObjectRectAsDirty(obj)
  },

  isNotEqual () {
    var a = s16(this.getVar())
    var b = s16(this.getVarOrDirectWord(P1))
    this.jumpRelative(b !== a)
  },

  faceActor () {
    var act = this.getVarOrDirectByte(P1)
    var obj = this.getVarOrDirectWord(P2)
    if (this.actors[act]) this.actors[act].faceToObject(obj)
  },

  startScript () {
    var op = this.opcode
    var script = this.getVarOrDirectByte(P1)
    var data = this.getWordVararg()
    this.runScript(script, (op & 0x20) !== 0, (op & 0x40) !== 0, data)
  },

  getVerbEntrypoint () {
    this.getResultPos()
    var a = this.getVarOrDirectWord(P1)
    var b = this.getVarOrDirectWord(P2)
    this.setResult(this.getVerbEntrypoint(a, b))
  },

  resourceRoutines () {
    this.opcode = this.fetchByte()
    var resid = 0
    if (this.opcode !== 17) resid = this.getVarOrDirectByte(P1)
    var op = this.opcode & 0x3F
    switch (op) {
      case 18: this.loadCharset(resid); break
      case 20: this.loadFlObject(this.getVarOrDirectWord(P2), resid); break
      case 36:
        this.getVarOrDirectByte(P2)
        this.fetchByte()
        break
      case 35: case 37: this.getVarOrDirectByte(P2); break
      default: break
    }
  },

  walkActorToActor () {
    var nr = this.getVarOrDirectByte(P1)
    var nr2 = this.getVarOrDirectByte(P2)
    var dist = this.fetchByte()
    var a = this.actors[nr]
    var to = this.actors[nr2]
    if (!a || !a.isInCurrentRoom() || !to || !to.isInCurrentRoom()) return
    if (dist === 0xFF) {
      dist = Math.trunc(a.scalex * a.width / 0xFF)
      dist += Math.trunc(Math.trunc(to.scalex * to.width / 0xFF) / 2)
    }
    var x = to.x
    var y = to.y
    if (x < a.x) x += dist
    else x -= dist
    a.startWalkActor(x, y, -1)
  },

  putActorAtObject () {
    var a = this.derefActor(this.getVarOrDirectByte(P1))
    var obj = this.getVarOrDirectWord(P2)
    var x = 240
    var y = 120
    if (this.whereIsObject(obj) !== -1) {
      var p = this.getObjectXYPos(obj)
      x = p.x
      y = p.y
    }
    a.putActor(x, y, a.room)
  },

  getObjectState () {
    this.getResultPos()
    this.setResult(this.getState(this.getVarOrDirectWord(P1)))
  },

  getObjectOwner () {
    this.getResultPos()
    this.setResult(this.getOwner(this.getVarOrDirectWord(P1)))
  },

  animateActor () {
    var act = this.getVarOrDirectByte(P1)
    var anim = this.getVarOrDirectByte(P2)
    if (this.actors[act]) this.actors[act].animateActor(anim)
  },

  panCameraTo () { this.panCameraTo(this.getVarOrDirectWord(P1)) },

  actorOps () {
    var act = this.getVarOrDirectByte(P1)
    var a = this.derefActor(act)
    var i, j
    while ((this.opcode = this.fetchByte()) !== 0xFF) {
      switch (this.opcode & 0x1F) {
        case 0: this.getVarOrDirectByte(P1); break
        case 1: a.setActorCostume(this.getVarOrDirectByte(P1)); break
        case 2:
          i = this.getVarOrDirectByte(P1)
          j = this.getVarOrDirectByte(P2)
          a.setActorWalkSpeed(i, j)
          break
        case 3: a.sound = this.getVarOrDirectByte(P1); break
        case 4: a.walkFrame = this.getVarOrDirectByte(P1); break
        case 5:
          a.talkStartFrame = this.getVarOrDirectByte(P1)
          a.talkStopFrame = this.getVarOrDirectByte(P2)
          break
        case 6: a.standFrame = this.getVarOrDirectByte(P1); break
        case 7:
          this.getVarOrDirectByte(P1)
          this.getVarOrDirectByte(P2)
          this.getVarOrDirectByte(P3)
          break
        case 8: a.initActor(0); break
        case 9: a.elevation = this.getVarOrDirectWord(P1); break
        case 10:
          a.initFrame = 1
          a.walkFrame = 2
          a.standFrame = 3
          a.talkStartFrame = 4
          a.talkStopFrame = 5
          break
        case 11:
          i = this.getVarOrDirectByte(P1)
          j = this.getVarOrDirectByte(P2)
          a.palette[i] = j
          break
        case 12: a.talkColor = this.getVarOrDirectByte(P1); break
        case 13: this.actorNames[act] = this.loadString(null); break
        case 14: a.initFrame = this.getVarOrDirectByte(P1); break
        case 16: a.width = this.getVarOrDirectByte(P1); break
        case 17:
          i = this.getVarOrDirectByte(P1)
          j = this.getVarOrDirectByte(P2)
          a.boxscale = i
          a.scalex = i
          a.scaley = j
          break
        case 18: a.forceClip = 0; break
        case 19: a.forceClip = this.getVarOrDirectByte(P1); break
        case 20:
        case 21:
          a.ignoreBoxes = !(this.opcode & 1)
          a.forceClip = 0
          if (a.isInCurrentRoom()) a.putActor()
          break
        case 22:
          a.animSpeed = this.getVarOrDirectByte(P1)
          a.animProgress = 0
          break
        case 23: a.shadowMode = this.getVarOrDirectByte(P1); break
        default: throw new Error('actorOps: case ' + (this.opcode & 0x1F))
      }
    }
  },

  print () {
    this.setSpeechContext()
    this.actorToPrintStrFor = this.getVarOrDirectByte(P1)
    this.decodeParseString()
  },

  printEgo () {
    this.setSpeechContext()
    this.actorToPrintStrFor = this.vars[this.VAR.EGO] & 0xFF
    this.decodeParseString()
  },

  actorFromPos () {
    this.getResultPos()
    var x = this.getVarOrDirectWord(P1)
    var y = this.getVarOrDirectWord(P2)
    this.setResult(this.getActorFromPos(x, y))
  },

  getRandomNr () {
    this.getResultPos()
    var max = this.getVarOrDirectByte(P1)
    this.setResult(Math.floor(this.random() * (max + 1)))
  },

  and () {
    this.getResultPos()
    var a = this.getVarOrDirectWord(P1)
    this.setResult(this.readVar(this.resultVar) & a)
  },

  or () {
    this.getResultPos()
    var a = this.getVarOrDirectWord(P1)
    this.setResult(this.readVar(this.resultVar) | a)
  },

  jumpRelative () { this.jumpRelative(false) },

  doSentence () {
    var verb = this.getVarOrDirectByte(P1)
    if (verb === 0xFE) {
      this.sentences = []
      this.stopScript(this.vars[this.VAR.SENTENCE_SCRIPT])
      return
    }
    var a = this.getVarOrDirectWord(P2)
    var b = this.getVarOrDirectWord(P3)
    this.doSentence(verb, a, b)
  },

  move () {
    this.getResultPos()
    this.setResult(this.getVarOrDirectWord(P1))
  },

  multiply () {
    this.getResultPos()
    var a = this.getVarOrDirectWord(P1)
    this.setResult(this.readVar(this.resultVar) * a)
  },

  add () {
    this.getResultPos()
    var a = this.getVarOrDirectWord(P1)
    this.setResult(this.readVar(this.resultVar) + a)
  },

  subtract () {
    this.getResultPos()
    var a = this.getVarOrDirectWord(P1)
    this.setResult(this.readVar(this.resultVar) - a)
  },

  divide () {
    this.getResultPos()
    var a = this.getVarOrDirectWord(P1)
    this.setResult(a === 0 ? 0 : Math.trunc(this.readVar(this.resultVar) / a))
  },

  increment () {
    this.getResultPos()
    this.setResult(this.readVar(this.resultVar) + 1)
  },

  decrement () {
    this.getResultPos()
    this.setResult(this.readVar(this.resultVar) - 1)
  },

  startSound () {
    var sound = this.getVarOrDirectByte(P1)
    this.vars[this.VAR.MUSIC_TIMER] = 0
    this.sound.start(sound)
  },

  stopSound () { this.sound.stop(this.getVarOrDirectByte(P1)) },
  stopMusic () { this.sound.stopAll() },

  isSoundRunning () {
    this.getResultPos()
    var snd = this.getVarOrDirectByte(P1)
    this.setResult(snd ? (this.sound.isRunning(snd) ? 1 : 0) : 0)
  },

  soundKludge () {
    var items = this.getWordVararg()
    if (this.sound.kludge) this.sound.kludge(items, this)
  },

  ifClassOfIs () {
    var obj = this.getVarOrDirectWord(P1)
    var cond = true
    while ((this.opcode = this.fetchByte()) !== 0xFF) {
      var cls = this.getVarOrDirectWord(P1)
      var b = this.getClass(obj, cls)
      if (((cls & 0x80) && !b) || (!(cls & 0x80) && b)) cond = false
    }
    this.jumpRelative(cond)
  },

  walkActorTo () {
    var a = this.derefActor(this.getVarOrDirectByte(P1))
    var x = this.getVarOrDirectWord(P2)
    var y = this.getVarOrDirectWord(P3)
    a.startWalkActor(x, y, -1)
  },

  isActorInBox () {
    var a = this.derefActor(this.getVarOrDirectByte(P1))
    var box = this.getVarOrDirectByte(P2)
    this.jumpRelative(this.boxes ? this.boxes.contains(box, a.x, a.y) : false)
  },

  getAnimCounter () {
    this.getResultPos()
    this.setResult(this.derefActor(this.getVarOrDirectByte(P1)).cost.animCounter)
  },

  getActorX () {
    this.getResultPos()
    this.setResult(this.getObjX(this.getVarOrDirectWord(P1)))
  },

  getActorY () {
    this.getResultPos()
    this.setResult(this.getObjY(this.getVarOrDirectWord(P1)))
  },

  loadRoomWithEgo () {
    var obj = this.getVarOrDirectWord(P1)
    var room = this.getVarOrDirectByte(P2)
    var a = this.derefActor(this.vars[this.VAR.EGO])
    a.putActor(a.x, a.y, room)
    this.egoPositioned = false
    var x = this.fetchWordSigned()
    var y = this.fetchWordSigned()
    this.vars[this.VAR.WALKTO_OBJ] = obj
    this.startScene(a.room, a, obj)
    this.vars[this.VAR.WALKTO_OBJ] = 0
    this.camera.cur.x = this.camera.dest.x = a.x
    this.setCameraFollows(a)
    this.fullRedraw = true
    if (x !== -1) a.startWalkActor(x, y, -1)
  },

  pickupObject () {
    var obj = this.getVarOrDirectWord(P1)
    var room = this.getVarOrDirectByte(P2)
    if (room === 0) room = this.roomResource
    this.addObjectToInventory(obj, room)
    this.putOwner(obj, this.vars[this.VAR.EGO])
    this.putClass(obj, 32, true)
    this.putState(obj, 1)
    this.markObjectRectAsDirty(obj)
    this.runInventoryScript(1)
  },

  setVarRange () {
    this.getResultPos()
    var a = this.fetchByte()
    do {
      var b = (this.opcode & 0x80) ? this.fetchWordSigned() : this.fetchByte()
      this.setResult(b)
      this.resultVar++
    } while (--a)
  },

  stringOps () {
    this.opcode = this.fetchByte()
    var a, b, c, s
    switch (this.opcode & 0x1F) {
      case 1:
        a = this.getVarOrDirectByte(P1)
        this.strings[a] = this.loadString(null)
        break
      case 2:
        a = this.getVarOrDirectByte(P1)
        b = this.getVarOrDirectByte(P2)
        this.strings[a] = this.strings[b] ? this.loadString(this.strings[b]) : null
        break
      case 3:
        a = this.getVarOrDirectByte(P1)
        b = this.getVarOrDirectByte(P2)
        c = this.getVarOrDirectByte(P3)
        s = this.strings[a]
        if (!s) throw new Error('String ' + a + ' does not exist')
        if (b >= 0 && b < s.length) s[b] = c
        break
      case 4:
        this.getResultPos()
        a = this.getVarOrDirectByte(P1)
        b = this.getVarOrDirectByte(P2)
        s = this.strings[a]
        this.setResult(s && b >= 0 && b < s.length ? s[b] : 0)
        break
      case 5:
        a = this.getVarOrDirectByte(P1)
        b = this.getVarOrDirectByte(P2)
        this.strings[a] = b ? new Uint8Array(b) : null
        break
    }
  },

  equalZero () { this.jumpRelative(this.getVar() === 0) },
  notEqualZero () { this.jumpRelative(this.getVar() !== 0) },

  setOwnerOf () {
    var obj = this.getVarOrDirectWord(P1)
    var owner = this.getVarOrDirectByte(P2)
    this.setOwnerOf(obj, owner)
  },

  delayVariable () {
    var s = this.slots[this.cur]
    s.delay = this.getVar()
    s.status = 1
    this.breakHere()
  },

  delay () {
    var d = this.fetchByte()
    d |= this.fetchByte() << 8
    d |= this.fetchByte() << 16
    var s = this.slots[this.cur]
    s.delay = d
    s.status = 1
    this.breakHere()
  },

  cursorCommand () {
    this.opcode = this.fetchByte()
    switch (this.opcode & 0x1F) {
      case 1:
        this.cursor.state = 1
        this.verbMouseOverTo(0)
        break
      case 2:
        this.cursor.state = 0
        this.verbMouseOverTo(0)
        break
      case 3: this.userPut = 1; break
      case 4: this.userPut = 0; break
      case 5:
        this.cursor.state++
        this.verbMouseOverTo(0)
        break
      case 6:
        this.cursor.state--
        this.verbMouseOverTo(0)
        break
      case 7: this.userPut++; break
      case 8: this.userPut--; break
      case 10:
        this.getVarOrDirectByte(P1)
        this.getVarOrDirectByte(P2)
        break
      case 11:
        this.getVarOrDirectByte(P1)
        this.getVarOrDirectByte(P2)
        this.getVarOrDirectByte(P3)
        break
      case 12: {
        var i = this.getVarOrDirectByte(P1)
        if (i >= 0 && i <= 3) this.currentCursor = i
        break
      }
      case 13: this.initCharset(this.getVarOrDirectByte(P1)); break
      case 14: {
        var table = this.getWordVararg()
        var cs = this.string[1].default.charset
        for (var k = 0; k < 16; k++) this.charsetColorMap[k] = this.charsetData[cs][k] = table[k] & 0xFF
        break
      }
    }
    this.vars[this.VAR.CURSORSTATE] = this.cursor.state
    this.vars[this.VAR.USERPUT] = this.userPut
  },

  putActorInRoom () {
    var act = this.getVarOrDirectByte(P1)
    var room = this.getVarOrDirectByte(P2)
    var a = this.derefActor(act)
    if (a.visible && this.currentRoom !== room && this.getTalkingActor() === a.number) this.stopTalk()
    a.room = room
    if (!room) a.putActor(0, 0, 0)
  },

  matrixOps () {
    this.opcode = this.fetchByte()
    var a, b
    switch (this.opcode & 0x1F) {
      case 1:
        a = this.getVarOrDirectByte(P1)
        b = this.getVarOrDirectByte(P2)
        if (this.boxes) this.boxes.setFlags(a, b)
        break
      case 2:
        a = this.getVarOrDirectByte(P1)
        b = this.getVarOrDirectByte(P2)
        if (this.boxes) this.boxes.setScale(a, b)
        break
      case 3:
        a = this.getVarOrDirectByte(P1)
        b = this.getVarOrDirectByte(P2)
        if (this.boxes) this.boxes.setScale(a, (b - 1) | 0x8000)
        break
      case 4:
        if (this.boxes) this.boxes.createMatrix()
        break
    }
  },

  getInventoryCount () {
    this.getResultPos()
    this.setResult(this.getInventoryCount(this.getVarOrDirectByte(P1)))
  },

  setCameraAt () { this.setCameraAtEx(this.getVarOrDirectWord(P1)) },

  roomOps () {
    this.opcode = this.fetchByte()
    var a, b, c, d, e
    switch (this.opcode & 0x1F) {
      case 1:
        a = this.getVarOrDirectWord(P1)
        b = this.getVarOrDirectWord(P2)
        a = Math.max(160, Math.min(this.roomWidth - 160, a))
        b = Math.max(160, Math.min(this.roomWidth - 160, b))
        this.vars[this.VAR.CAMERA_MIN_X] = a
        this.vars[this.VAR.CAMERA_MAX_X] = b
        break
      case 3:
        a = this.getVarOrDirectWord(P1)
        b = this.getVarOrDirectWord(P2)
        this.initScreens(a, b)
        break
      case 4:
        a = this.getVarOrDirectWord(P1)
        b = this.getVarOrDirectWord(P2)
        c = this.getVarOrDirectWord(P3)
        this.opcode = this.fetchByte()
        d = this.getVarOrDirectByte(P1)
        this.setPalColor(d, a, b, c)
        break
      case 5: this.shakeOn = true; break
      case 6: this.shakeOn = false; break
      case 7:
        a = this.getVarOrDirectByte(P1)
        b = this.getVarOrDirectByte(P2)
        this.opcode = this.fetchByte()
        c = this.getVarOrDirectByte(P1)
        d = this.getVarOrDirectByte(P2)
        this.opcode = this.fetchByte()
        e = this.getVarOrDirectByte(P2)
        if (this.boxes) this.boxes.setScaleSlot(e, 0, b, a, 0, d, c)
        break
      case 8:
        a = this.getVarOrDirectByte(P1)
        b = this.getVarOrDirectByte(P2)
        c = this.getVarOrDirectByte(P3)
        this.darkenPalette(a, a, a, b, c)
        break
      case 9:
        this.getVarOrDirectByte(P1)
        this.getVarOrDirectByte(P2)
        break
      case 10:
        a = this.getVarOrDirectWord(P1)
        if (a) {
          this.switchRoomEffect = a & 0xFF
          this.switchRoomEffect2 = a >> 8
        } else {
          this.fadeIn(this.newEffect)
        }
        break
      case 11:
        a = this.getVarOrDirectWord(P1)
        b = this.getVarOrDirectWord(P2)
        c = this.getVarOrDirectWord(P3)
        this.opcode = this.fetchByte()
        d = this.getVarOrDirectByte(P1)
        e = this.getVarOrDirectByte(P2)
        this.darkenPalette(a, b, c, d, e)
        break
      case 12:
        a = this.getVarOrDirectWord(P1)
        b = this.getVarOrDirectWord(P2)
        c = this.getVarOrDirectWord(P3)
        this.opcode = this.fetchByte()
        d = this.getVarOrDirectByte(P1)
        e = this.getVarOrDirectByte(P2)
        this.setShadowPalette(a, b, c, d, e, 0, 256)
        break
      case 13:
      case 14: {
        a = this.getVarOrDirectByte(P1)
        while (this.fetchByte()) {}
        var key = 'monkey2-string-' + a
        if ((this.opcode & 0x1F) === 13) {
          if (this.storage && this.strings[a]) this.storage.set(key, Array.from(this.strings[a]!))
          this.vars[this.VAR.SOUNDRESULT] = 0
        } else if (this.storage) {
          var saved = this.storage.get(key)
          if (saved) this.strings[a] = Uint8Array.from(saved)
        }
        break
      }
      case 15:
        a = this.getVarOrDirectByte(P1)
        this.opcode = this.fetchByte()
        b = this.getVarOrDirectByte(P1)
        c = this.getVarOrDirectByte(P2)
        this.opcode = this.fetchByte()
        d = this.getVarOrDirectByte(P1)
        this.palManipulateInit(a, b, c, d)
        break
      case 16:
        a = this.getVarOrDirectByte(P1)
        b = this.getVarOrDirectByte(P2)
        if (this.colorCycles[a - 1]) this.colorCycles[a - 1].delay = b ? Math.floor(0x4000 / (b * 0x4C)) : 0
        break
      default:
        throw new Error('roomOps: subopcode ' + (this.opcode & 0x1F))
    }
  },

  getDist () {
    this.getResultPos()
    var o1 = this.getVarOrDirectWord(P1)
    var o2 = this.getVarOrDirectWord(P2)
    this.setResult(this.getObjActToObjActDist(o1, o2))
  },

  findObject () {
    this.getResultPos()
    var x = this.getVarOrDirectByte(P1)
    var y = this.getVarOrDirectByte(P2)
    this.setResult(this.findObject(x, y))
  },

  walkActorToObject () {
    var a = this.derefActor(this.getVarOrDirectByte(P1))
    var obj = this.getVarOrDirectWord(P2)
    if (this.whereIsObject(obj) !== -1) {
      var p = this.getObjectXYPos(obj)
      a.startWalkActor(p.x, p.y, p.dir)
    }
  },

  startObject () {
    var obj = this.getVarOrDirectWord(P1)
    var script = this.getVarOrDirectByte(P2)
    var data = this.getWordVararg()
    this.runObjectScript(obj, script, false, false, data)
  },

  isLessEqual () {
    var a = s16(this.getVar())
    var b = s16(this.getVarOrDirectWord(P1))
    this.jumpRelative(b <= a)
  },

  isLess () {
    var a = s16(this.getVar())
    var b = s16(this.getVarOrDirectWord(P1))
    this.jumpRelative(b < a)
  },

  isGreater () {
    var a = s16(this.getVar())
    var b = s16(this.getVarOrDirectWord(P1))
    this.jumpRelative(b > a)
  },

  isEqual () {
    var v = this.fetchWord()
    var a = s16(this.readVar(v))
    var b = s16(this.getVarOrDirectWord(P1))
    // The game checks for a sound card it does not know; ScummVM treats it as a match
    if (v === this.VAR.SOUNDCARD && b === 5) b = a
    this.jumpRelative(b === a)
  },

  getActorScale () {
    this.getResultPos()
    this.setResult(this.derefActor(this.getVarOrDirectByte(P1)).scalex)
  },

  findInventory () {
    this.getResultPos()
    var x = this.getVarOrDirectByte(P1)
    var y = this.getVarOrDirectByte(P2)
    this.setResult(this.findInventory(x, y))
  },

  drawBox () {
    var x = this.getVarOrDirectWord(P1)
    var y = this.getVarOrDirectWord(P2)
    this.opcode = this.fetchByte()
    var x2 = this.getVarOrDirectWord(P1)
    var y2 = this.getVarOrDirectWord(P2)
    var color = this.getVarOrDirectByte(P3)
    this.drawBox(x, y, x2, y2, color)
  },

  cutscene () { this.beginCutscene(this.getWordVararg()) },
  endCutscene () { this.endCutscene() },

  chainScript () {
    var script = this.getVarOrDirectByte(P1)
    var vars = this.getWordVararg()
    var cur = this.cur
    var s = this.slots[cur]
    s.number = 0
    s.status = 0
    this.cur = 0xFF
    this.runScript(script, s.freezeResistant, s.recursive, vars)
  },

  actorFollowCamera () { this.actorFollowCamera(this.getVarOrDirectByte(P1)) },

  setObjectName () {
    var obj = this.getVarOrDirectWord(P1)
    this.newNames.set(obj, this.loadString(null))
    this.runInventoryScript(0)
  },

  getActorMoving () {
    this.getResultPos()
    this.setResult(this.derefActor(this.getVarOrDirectByte(P1)).moving)
  },

  beginOverride () {
    if (this.fetchByte() !== 0) this.beginOverride()
    else this.endOverride()
  },

  setClass () {
    var obj = this.getVarOrDirectWord(P1)
    while ((this.opcode = this.fetchByte()) !== 0xFF) {
      var cls = this.getVarOrDirectWord(P1)
      if (cls === 0) this.classData[obj] = 0
      else this.putClass(obj, cls, (cls & 0x80) !== 0)
    }
  },

  freezeScripts () {
    var scr = this.getVarOrDirectByte(P1)
    if (scr !== 0) this.freezeScripts(scr)
    else this.unfreezeScripts()
  },

  stopScript () {
    var script = this.getVarOrDirectByte(P1)
    if (!script) this.stopObjectCode()
    else this.stopScript(script)
  },

  getActorFacing () {
    this.getResultPos()
    var f = this.derefActor(this.getVarOrDirectByte(P1)).facing
    var old = (f >= 71 && f <= 109) ? 1 : (f >= 109 && f <= 251) ? 2 : (f >= 251 && f <= 289) ? 0 : 3
    this.setResult(old)
  },

  getClosestObjActor () {
    this.getResultPos()
    var act = this.getVarOrDirectWord(P1)
    var obj = this.vars[this.VAR.ACTOR_RANGE_MAX]
    var closestObj = 0xFF
    var closestDist = 0xFF
    do {
      var dist = this.getObjActToObjActDist(act, obj)
      if (dist < closestDist) {
        closestDist = dist
        closestObj = obj
      }
    } while (--obj >= this.vars[this.VAR.ACTOR_RANGE_MIN])
    this.setResult(closestObj)
  },

  getStringWidth () {
    this.getResultPos()
    var s = this.strings[this.getVarOrDirectByte(P1)]
    this.setCurID(this.charset.curId || 1)
    this.setResult(s ? this.getStringWidth(0, s) : 0)
  },

  isScriptRunning () {
    this.getResultPos()
    this.setResult(this.isScriptRunning(this.getVarOrDirectByte(P1)) ? 1 : 0)
  },

  debug () { this.getVarOrDirectWord(P1) },

  getActorWidth () {
    this.getResultPos()
    this.setResult(this.derefActor(this.getVarOrDirectByte(P1)).width)
  },

  stopObjectScript () { this.stopObjectScript(this.getVarOrDirectWord(P1)) },

  lights () {
    var a = this.getVarOrDirectByte(P1)
    this.fetchByte()
    var c = this.fetchByte()
    if (c === 0) this.vars[this.VAR.CURRENT_LIGHTS] = a
    this.fullRedraw = true
  },

  getActorCostume () {
    this.getResultPos()
    this.setResult(this.derefActor(this.getVarOrDirectByte(P1)).costume)
  },

  loadRoom () {
    var room = this.getVarOrDirectByte(P1)
    this.startScene(room, null, 0)
    this.fullRedraw = true
  },

  verbOps () {
    var verb = this.getVarOrDirectByte(P1)
    var slot = this.getVerbSlot(verb, 0)
    var vs = this.verbs[slot]
    vs.verbid = verb
    var a, b
    while ((this.opcode = this.fetchByte()) !== 0xFF) {
      switch (this.opcode & 0x1F) {
        case 1:
          a = this.getVarOrDirectWord(P1)
          if (slot) {
            this.setVerbObject(this.roomResource, a, slot)
            vs.type = 1
          }
          break
        case 2:
          vs.name = this.loadString(null)
          if (slot === 0) vs.name = null
          vs.type = 0
          vs.imgindex = 0
          break
        case 3: vs.color = this.getVarOrDirectByte(P1); break
        case 4: vs.hicolor = this.getVarOrDirectByte(P1); break
        case 5:
          vs.curRect.left = this.getVarOrDirectWord(P1)
          vs.curRect.top = this.getVarOrDirectWord(P2)
          break
        case 6: vs.curmode = 1; break
        case 7: vs.curmode = 0; break
        case 8: this.killVerb(slot); break
        case 9:
          slot = this.getVerbSlot(verb, 0)
          if (slot === 0) {
            for (slot = 1; slot < this.verbs.length; slot++) if (this.verbs[slot].verbid === 0) break
            if (slot === this.verbs.length) throw new Error('Too many verbs')
          }
          vs = this.verbs[slot]
          vs.verbid = verb
          vs.color = 2
          vs.hicolor = 0
          vs.dimcolor = 8
          vs.type = 0
          vs.charsetNr = this.string[0].default.charset
          vs.curmode = 0
          vs.saveid = 0
          vs.key = 0
          vs.center = false
          vs.imgindex = 0
          break
        case 16: vs.dimcolor = this.getVarOrDirectByte(P1); break
        case 17: vs.curmode = 2; break
        case 18: vs.key = this.getVarOrDirectByte(P1); break
        case 19: vs.center = true; break
        case 20: {
          var s = this.strings[this.getVarOrDirectWord(P1)]
          vs.name = s ? this.loadString(s) : null
          if (slot === 0) vs.name = null
          vs.type = 0
          vs.imgindex = 0
          break
        }
        case 22:
          a = this.getVarOrDirectWord(P1)
          b = this.getVarOrDirectByte(P2)
          if (slot && vs.imgindex !== a) {
            this.setVerbObject(b, a, slot)
            vs.type = 1
            vs.imgindex = a
          }
          break
        case 23: vs.bkcolor = this.getVarOrDirectByte(P1); break
        default: throw new Error('verbOps: subopcode ' + (this.opcode & 0x1F))
      }
    }
    this.drawVerb(slot, 0)
    this.verbMouseOverTo(0)
  },

  getActorWalkBox () {
    this.getResultPos()
    this.setResult(this.derefActor(this.getVarOrDirectByte(P1)).walkbox)
  },

  breakHere () { this.breakHere() },

  systemOps () {
    var sub = this.fetchByte()
    if (sub === 1) this.log('restart requested')
    else if (sub === 3) this.log('quit requested')
  },

  dummy () {},

  saveRestoreVerbs () {
    this.opcode = this.fetchByte()
    var a = this.getVarOrDirectByte(P1)
    var b = this.getVarOrDirectByte(P2)
    var c = this.getVarOrDirectByte(P3)
    var slot, slot2
    switch (this.opcode) {
      case 1:
        for (; a <= b; a++) {
          slot = this.getVerbSlot(a, 0)
          if (slot && this.verbs[slot].saveid === 0) {
            this.verbs[slot].saveid = c
            this.drawVerb(slot, 0)
            this.verbMouseOverTo(0)
          }
        }
        break
      case 2:
        for (; a <= b; a++) {
          slot = this.getVerbSlot(a, c)
          if (slot) {
            slot2 = this.getVerbSlot(a, 0)
            if (slot2) this.killVerb(slot2)
            slot = this.getVerbSlot(a, c)
            this.verbs[slot].saveid = 0
            this.drawVerb(slot, 0)
            this.verbMouseOverTo(0)
          }
        }
        break
      case 3:
        for (; a <= b; a++) {
          slot = this.getVerbSlot(a, c)
          if (slot) this.killVerb(slot)
        }
        break
    }
  },

  expression () {
    var stack: number[] = []
    this.getResultPos()
    var dst = this.resultVar
    var i: number
    while ((this.opcode = this.fetchByte()) !== 0xFF) {
      switch (this.opcode & 0x1F) {
        case 1: stack.push(this.getVarOrDirectWord(P1)); break
        case 2: i = stack.pop()!; stack.push(i + stack.pop()!); break
        case 3: i = stack.pop()!; stack.push(stack.pop()! - i); break
        case 4: i = stack.pop()!; stack.push(i * stack.pop()!); break
        case 5: i = stack.pop()!; stack.push(i === 0 ? 0 : Math.trunc(stack.pop()! / i)); break
        case 6:
          this.opcode = this.fetchByte()
          this.ops[this.opcode]!.call(this)
          stack.push(this.vars[0])
          break
      }
    }
    this.resultVar = dst
    this.setResult(stack.pop()!)
  },

  wait () {
    var oldPc = this.pc - 1
    this.opcode = this.fetchByte()
    switch (this.opcode & 0x1F) {
      case 1: {
        var a = this.actors[this.getVarOrDirectByte(P1)]
        if (a && a.moving) break
        return
      }
      case 2:
        if (this.vars[this.VAR.HAVE_MSG]) break
        return
      case 3:
        if ((this.camera.cur.x >> 3) !== (this.camera.dest.x >> 3)) break
        return
      case 4: {
        var script = this.vars[this.VAR.SENTENCE_SCRIPT]
        if (this.sentences.length) {
          if (this.sentences[this.sentences.length - 1].freezeCount && !this.isScriptInUse(script)) return
        } else if (!this.isScriptInUse(script)) {
          return
        }
        break
      }
      default:
        throw new Error('wait: subopcode ' + (this.opcode & 0x1F))
    }
    this.pc = oldPc
    this.breakHere()
  },

  pseudoRoom () {
    this.fetchByte()
    while (this.fetchByte() !== 0) {}
  }
}

/** Put the instruction set onto an engine: `engine.ops[opcode]` is the handler. */
function install (engine: Engine): void {
  Object.assign(engine, helpers)
  engine.ops = new Array(256).fill(null)
  for (var code in TABLE) {
    var name = TABLE[Number(code) as keyof typeof TABLE]
    var fn = ops[name]
    if (!fn) throw new Error('No handler for ' + name)
    engine.ops[Number(code)] = fn
  }
}

export { install }
