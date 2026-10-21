// Decompile SCUMM v5 bytecode into readable pseudo-code, one instruction per line.
//
// Usage:
//   npx tsx tools/descumm.ts global <n>            a global script
//   npx tsx tools/descumm.ts local <room> <n>      a room's local script (200 and up)
//   npx tsx tools/descumm.ts entry|exit <room>     a room's entry or exit script
//   npx tsx tools/descumm.ts object <room> <obj>   every verb of an object
//   npx tsx tools/descumm.ts all                   everything, into build/scripts/
//
// Output stays local: it contains the game's text.
import fs from 'fs'
import path from 'path'
import { Resources, findBlock, u16 } from '../src/resources.ts'
import type { Room, RoomObject } from '../src/resources.ts'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const VAR_NAMES: Record<number, string> = {
  0: 'KEYPRESS', 1: 'EGO', 2: 'CAMERA_POS_X', 3: 'HAVE_MSG', 4: 'ROOM', 5: 'OVERRIDE', 6: 'MACHINE_SPEED', 7: 'ME',
  8: 'NUM_ACTOR', 9: 'CURRENT_LIGHTS', 10: 'CURRENTDRIVE', 11: 'TMR_1', 12: 'TMR_2', 13: 'TMR_3', 14: 'MUSIC_TIMER',
  15: 'ACTOR_RANGE_MIN', 16: 'ACTOR_RANGE_MAX', 17: 'CAMERA_MIN_X', 18: 'CAMERA_MAX_X', 19: 'TIMER_NEXT',
  20: 'VIRT_MOUSE_X', 21: 'VIRT_MOUSE_Y', 22: 'ROOM_RESOURCE', 23: 'LAST_SOUND', 24: 'CUTSCENEEXIT_KEY',
  25: 'TALK_ACTOR', 26: 'CAMERA_FAST_X', 27: 'SCROLL_SCRIPT', 28: 'ENTRY_SCRIPT', 29: 'ENTRY_SCRIPT2',
  30: 'EXIT_SCRIPT', 31: 'EXIT_SCRIPT2', 32: 'VERB_SCRIPT', 33: 'SENTENCE_SCRIPT', 34: 'INVENTORY_SCRIPT',
  35: 'CUTSCENE_START_SCRIPT', 36: 'CUTSCENE_END_SCRIPT', 37: 'CHARINC', 38: 'WALKTO_OBJ', 39: 'DEBUGMODE',
  40: 'HEAPSPACE', 42: 'RESTART_KEY', 43: 'PAUSE_KEY', 44: 'MOUSE_X', 45: 'MOUSE_Y', 46: 'TIMER', 47: 'TIMER_TOTAL',
  48: 'SOUNDCARD', 49: 'VIDEOMODE', 50: 'MAINMENU_KEY', 51: 'FIXEDDISK', 52: 'CURSORSTATE', 53: 'USERPUT',
  54: 'V5_TALK_STRING_Y', 56: 'SOUNDRESULT', 57: 'TALKSTOP_KEY', 59: 'FADE_DELAY', 60: 'NOSUBTITLES',
  67: 'INPUTMODE', 68: 'MEMORY_PERFORMANCE', 69: 'VIDEO_PERFORMANCE', 70: 'ROOM_FLAG', 71: 'GAME_LOADED', 72: 'NEW_ROOM'
}

// Comparisons test the immediate against the variable ("jump unless value <= var" for isLessEqual), so they are
// printed the right way round as "var >= value"
const P1 = 0x80
const P2 = 0x40
const P3 = 0x20

/** An instruction's address and text. */
interface Line {
  at: number
  text: string
}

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

  varName (v: number): string {
    if (v & 0x2000) {
      var a = this.word()
      var idx = (a & 0x2000) ? this.varName(a & ~0x2000) : String(a & 0xFFF)
      return this.varName(v & ~0x2000) + '[' + idx + ']'
    }
    if (!(v & 0xF000)) return VAR_NAMES[v] ? 'VAR_' + VAR_NAMES[v] : 'var' + v
    if (v & 0x8000) return 'bit' + (v & 0x7FFF)
    if (v & 0x4000) return 'local' + (v & 0xFFF)
    return '?' + v
  }

  getVar (): string { return this.varName(this.word()) }
  b (mask: number): string { return (this.op & mask) ? this.getVar() : String(this.byte()) }
  w (mask: number): string { return (this.op & mask) ? this.getVar() : String(this.sword()) }
  result (): string { return this.varName(this.word()) }

  vararg (): string {
    var out: string[] = []
    while ((this.op = this.byte()) !== 0xFF) out.push(this.w(P1))
    return '[' + out.join(', ') + ']'
  }

  string (): string {
    var s = ''
    var c
    while ((c = this.byte()) !== 0 && c !== undefined) {
      if (c === 0xFF) {
        var k = this.byte()
        if (k === 1) s += '\\n'
        else if (k === 2) s += '\\keep'
        else if (k === 3) s += '\\wait'
        else if (k === 8) s += '\\verbnl'
        else {
          var arg = this.word()
          var names: Record<number, string> = { 4: 'int', 5: 'verb', 6: 'name', 7: 'string', 9: 'anim', 10: 'voice', 12: 'color', 13: 'unk13', 14: 'charset' }
          s += '\\' + (names[k] || ('ff' + k)) + '(' + (k >= 4 && k <= 7 ? this.varName(arg) : arg) + ')'
        }
      } else if (c === 0x22) {
        s += '\\"'
      } else {
        s += String.fromCharCode(c)
      }
    }
    return '"' + s + '"'
  }

  jump (cond: string): string {
    var off = this.sword()
    return 'unless (' + cond + ') goto ' + (this.pc + off)
  }

  /** Decode one instruction; returns its text. */
  next (): Line {
    var at = this.pc
    var op = this.op = this.byte()
    var text = this.decode(op)
    return { at, text }
  }

  decode (op: number): string {
    var r, a, b
    switch (op & 0x1F) {
      default: break
    }
    switch (op) {
      case 0x00: case 0xA0: return 'stopObjectCode()'
      case 0x80: return 'breakHere()'
      case 0x18: return 'goto ' + (this.sword() + this.pc)
      case 0x01: case 0x21: case 0x41: case 0x61: case 0x81: case 0xA1: case 0xC1: case 0xE1:
        return 'putActor(' + [this.b(P1), this.w(P2), this.w(P3)].join(', ') + ')'
      case 0x02: case 0x82: return 'startMusic(' + this.b(P1) + ')'
      case 0x1C: case 0x9C: return 'startSound(' + this.b(P1) + ')'
      case 0x3C: case 0xBC: return 'stopSound(' + this.b(P1) + ')'
      case 0x20: return 'stopMusic()'
      case 0x03: case 0x83: r = this.result(); return r + ' = getActorRoom(' + this.b(P1) + ')'
      case 0x04: case 0x84: a = this.getVar(); return this.jump(a + ' <= ' + this.w(P1))
      case 0x08: case 0x88: a = this.getVar(); return this.jump(a + ' != ' + this.w(P1))
      case 0x38: case 0xB8: a = this.getVar(); return this.jump(a + ' >= ' + this.w(P1))
      case 0x44: case 0xC4: a = this.getVar(); return this.jump(a + ' > ' + this.w(P1))
      case 0x48: case 0xC8: a = this.getVar(); return this.jump(a + ' == ' + this.w(P1))
      case 0x78: case 0xF8: a = this.getVar(); return this.jump(a + ' < ' + this.w(P1))
      case 0x28: return this.jump(this.getVar() + ' == 0')
      case 0xA8: return this.jump(this.getVar() + ' != 0')
      case 0x05: case 0x85: {
        var obj = this.w(P1)
        this.op = this.byte()
        switch (this.op & 0x1F) {
          case 1: return 'drawObject(' + obj + ', at ' + this.w(P1) + ', ' + this.w(P2) + ')'
          case 2: return 'drawObject(' + obj + ', state ' + this.w(P1) + ')'
          default: return 'drawObject(' + obj + ')'
        }
      }
      case 0x06: case 0x86: r = this.result(); return r + ' = getActorElevation(' + this.b(P1) + ')'
      case 0x07: case 0x47: case 0x87: case 0xC7: return 'setState(' + this.w(P1) + ', ' + this.b(P2) + ')'
      case 0x09: case 0x49: case 0x89: case 0xC9: return 'faceActor(' + this.b(P1) + ', ' + this.w(P2) + ')'
      case 0x0A: case 0x2A: case 0x4A: case 0x6A: case 0x8A: case 0xAA: case 0xCA: case 0xEA: {
        var flags = (op & 0x20 ? 'freezeResistant ' : '') + (op & 0x40 ? 'recursive ' : '')
        var s = this.b(P1)
        return flags + 'startScript(' + s + ', ' + this.vararg() + ')'
      }
      case 0x0B: case 0x4B: case 0x8B: case 0xCB: r = this.result(); return r + ' = getVerbEntrypoint(' + this.w(P1) + ', ' + this.w(P2) + ')'
      case 0x0C: case 0x8C: {
        this.op = this.byte()
        var names: Record<number, string> = { 1: 'loadScript', 2: 'loadSound', 3: 'loadCostume', 4: 'loadRoom', 5: 'nukeScript', 6: 'nukeSound', 7: 'nukeCostume', 8: 'nukeRoom', 9: 'lockScript', 10: 'lockSound', 11: 'lockCostume', 12: 'lockRoom', 13: 'unlockScript', 14: 'unlockSound', 15: 'unlockCostume', 16: 'unlockRoom', 17: 'clearHeap', 18: 'loadCharset', 19: 'nukeCharset', 20: 'loadFlObject' }
        var sub = this.op & 0x3F
        if (this.op === 17) return 'clearHeap()'
        a = this.b(P1)
        if (sub === 20) return 'loadFlObject(room ' + a + ', ' + this.w(P2) + ')'
        if (sub === 36) { b = this.b(P2); return 'resource36(' + a + ', ' + b + ', ' + this.byte() + ')' }
        if (sub === 35 || sub === 37) return 'resource' + sub + '(' + a + ', ' + this.b(P2) + ')'
        return (names[sub] || 'resource' + sub) + '(' + a + ')'
      }
      case 0x0D: case 0x4D: case 0x8D: case 0xCD: return 'walkActorToActor(' + this.b(P1) + ', ' + this.b(P2) + ', ' + this.byte() + ')'
      case 0x0E: case 0x4E: case 0x8E: case 0xCE: return 'putActorAtObject(' + this.b(P1) + ', ' + this.w(P2) + ')'
      case 0x0F: case 0x8F: r = this.result(); return r + ' = getObjectState(' + this.w(P1) + ')'
      case 0x10: case 0x90: r = this.result(); return r + ' = getObjectOwner(' + this.w(P1) + ')'
      case 0x11: case 0x51: case 0x91: case 0xD1: return 'animateActor(' + this.b(P1) + ', ' + this.b(P2) + ')'
      case 0x12: case 0x92: return 'panCameraTo(' + this.w(P1) + ')'
      case 0x13: case 0x53: case 0x93: case 0xD3: return this.actorOps()
      case 0x14: case 0x94: return 'print(' + this.b(P1) + ', ' + this.parseString() + ')'
      case 0xD8: return 'printEgo(' + this.parseString() + ')'
      case 0x15: case 0x55: case 0x95: case 0xD5: r = this.result(); return r + ' = actorFromPos(' + this.w(P1) + ', ' + this.w(P2) + ')'
      case 0x16: case 0x96: r = this.result(); return r + ' = getRandomNr(' + this.b(P1) + ')'
      case 0x17: case 0x97: r = this.result(); return r + ' &= ' + this.w(P1)
      case 0x57: case 0xD7: r = this.result(); return r + ' |= ' + this.w(P1)
      case 0x19: case 0x39: case 0x59: case 0x79: case 0x99: case 0xB9: case 0xD9: case 0xF9: {
        a = this.b(P1)
        if (a === '254') return 'stopSentence()'
        return 'doSentence(' + a + ', ' + this.w(P2) + ', ' + this.w(P3) + ')'
      }
      case 0x1A: case 0x9A: r = this.result(); return r + ' = ' + this.w(P1)
      case 0x1B: case 0x9B: r = this.result(); return r + ' *= ' + this.w(P1)
      case 0x3A: case 0xBA: r = this.result(); return r + ' -= ' + this.w(P1)
      case 0x5A: case 0xDA: r = this.result(); return r + ' += ' + this.w(P1)
      case 0x5B: case 0xDB: r = this.result(); return r + ' /= ' + this.w(P1)
      case 0x46: return this.result() + '++'
      case 0xC6: return this.result() + '--'
      case 0x1D: case 0x9D: {
        a = this.w(P1)
        var cls: string[] = []
        while ((this.op = this.byte()) !== 0xFF) cls.push(this.w(P1))
        return this.jump('classOf(' + a + ') is ' + cls.join(', '))
      }
      case 0x5D: case 0xDD: {
        a = this.w(P1)
        var c2: string[] = []
        while ((this.op = this.byte()) !== 0xFF) c2.push(this.w(P1))
        return 'setClass(' + a + ', [' + c2.join(', ') + '])'
      }
      case 0x1E: case 0x3E: case 0x5E: case 0x7E: case 0x9E: case 0xBE: case 0xDE: case 0xFE:
        return 'walkActorTo(' + this.b(P1) + ', ' + this.w(P2) + ', ' + this.w(P3) + ')'
      case 0x1F: case 0x5F: case 0x9F: case 0xDF: a = this.b(P1); return this.jump('isActorInBox(' + a + ', ' + this.b(P2) + ')')
      case 0x22: case 0xA2: r = this.result(); return r + ' = getAnimCounter(' + this.b(P1) + ')'
      case 0x23: case 0xA3: r = this.result(); return r + ' = getActorY(' + this.w(P1) + ')'
      case 0x43: case 0xC3: r = this.result(); return r + ' = getActorX(' + this.w(P1) + ')'
      case 0x24: case 0x64: case 0xA4: case 0xE4:
        return 'loadRoomWithEgo(' + this.w(P1) + ', ' + this.b(P2) + ', ' + this.sword() + ', ' + this.sword() + ')'
      case 0x25: case 0x65: case 0xA5: case 0xE5: return 'pickupObject(' + this.w(P1) + ', ' + this.b(P2) + ')'
      case 0x26: case 0xA6: {
        r = this.result()
        var n = this.byte()
        var vals: number[] = []
        for (var i = 0; i < n; i++) vals.push(op & 0x80 ? this.sword() : this.byte())
        return r + '[0..' + (n - 1) + '] = [' + vals.join(', ') + ']'
      }
      case 0x27: return this.stringOps()
      case 0x29: case 0x69: case 0xA9: case 0xE9: return 'setOwnerOf(' + this.w(P1) + ', ' + this.b(P2) + ')'
      case 0x2B: return 'delay(' + this.getVar() + ')'
      case 0x2E: { var d = this.byte() | (this.byte() << 8) | (this.byte() << 16); return 'delay(' + d + ')' }
      case 0x2C: return this.cursorCommand()
      case 0x2D: case 0x6D: case 0xAD: case 0xED: return 'putActorInRoom(' + this.b(P1) + ', ' + this.b(P2) + ')'
      case 0x30: case 0xB0: {
        this.op = this.byte()
        switch (this.op & 0x1F) {
          case 1: return 'setBoxFlags(' + this.b(P1) + ', ' + this.b(P2) + ')'
          case 2: return 'setBoxScale(' + this.b(P1) + ', ' + this.b(P2) + ')'
          case 3: return 'setBoxScaleSlot(' + this.b(P1) + ', ' + this.b(P2) + ')'
          case 4: return 'createBoxMatrix()'
          default: return 'matrixOps' + (this.op & 0x1F) + '()'
        }
      }
      case 0x31: case 0xB1: r = this.result(); return r + ' = getInventoryCount(' + this.b(P1) + ')'
      case 0x32: case 0xB2: return 'setCameraAt(' + this.w(P1) + ')'
      case 0x33: case 0x73: case 0xB3: case 0xF3: return this.roomOps()
      case 0x34: case 0x74: case 0xB4: case 0xF4: r = this.result(); return r + ' = getDist(' + this.w(P1) + ', ' + this.w(P2) + ')'
      case 0x35: case 0x75: case 0xB5: case 0xF5: r = this.result(); return r + ' = findObject(' + this.b(P1) + ', ' + this.b(P2) + ')'
      case 0x36: case 0x76: case 0xB6: case 0xF6: return 'walkActorToObject(' + this.b(P1) + ', ' + this.w(P2) + ')'
      case 0x37: case 0x77: case 0xB7: case 0xF7: {
        a = this.w(P1)
        b = this.b(P2)
        return 'startObject(' + a + ', verb ' + b + ', ' + this.vararg() + ')'
      }
      case 0x3B: case 0xBB: r = this.result(); return r + ' = getActorScale(' + this.b(P1) + ')'
      case 0x3D: case 0x7D: case 0xBD: case 0xFD: r = this.result(); return r + ' = findInventory(' + this.b(P1) + ', ' + this.b(P2) + ')'
      case 0x3F: case 0x7F: case 0xBF: case 0xFF: {
        a = this.w(P1)
        b = this.w(P2)
        this.op = this.byte()
        return 'drawBox(' + [a, b, this.w(P1), this.w(P2), this.b(P3)].join(', ') + ')'
      }
      case 0x40: return 'cutscene(' + this.vararg() + ')'
      case 0xC0: return 'endCutscene()'
      case 0x42: case 0xC2: a = this.b(P1); return 'chainScript(' + a + ', ' + this.vararg() + ')'
      case 0x4C: return 'soundKludge(' + this.vararg() + ')'
      case 0x52: case 0xD2: return 'actorFollowCamera(' + this.b(P1) + ')'
      case 0x54: case 0xD4: a = this.w(P1); return 'setObjectName(' + a + ', ' + this.string() + ')'
      case 0x56: case 0xD6: r = this.result(); return r + ' = getActorMoving(' + this.b(P1) + ')'
      case 0x58: return this.byte() ? 'beginOverride()' + (this.pc += 3, '') : 'endOverride()'
      case 0x60: case 0xE0: return 'freezeScripts(' + this.b(P1) + ')'
      case 0x62: case 0xE2: return 'stopScript(' + this.b(P1) + ')'
      case 0x63: case 0xE3: r = this.result(); return r + ' = getActorFacing(' + this.b(P1) + ')'
      case 0x66: case 0xE6: r = this.result(); return r + ' = getClosestObjActor(' + this.w(P1) + ')'
      case 0x67: case 0xE7: r = this.result(); return r + ' = getStringWidth(' + this.b(P1) + ')'
      case 0x68: case 0xE8: r = this.result(); return r + ' = isScriptRunning(' + this.b(P1) + ')'
      case 0x6B: case 0xEB: return 'debug(' + this.w(P1) + ')'
      case 0x6C: case 0xEC: r = this.result(); return r + ' = getActorWidth(' + this.b(P1) + ')'
      case 0x6E: case 0xEE: return 'stopObjectScript(' + this.w(P1) + ')'
      case 0x70: case 0xF0: a = this.b(P1); return 'lights(' + a + ', ' + this.byte() + ', ' + this.byte() + ')'
      case 0x71: case 0xF1: r = this.result(); return r + ' = getActorCostume(' + this.b(P1) + ')'
      case 0x72: case 0xF2: return 'loadRoom(' + this.b(P1) + ')'
      case 0x7A: case 0xFA: return this.verbOps()
      case 0x7B: case 0xFB: r = this.result(); return r + ' = getActorWalkBox(' + this.b(P1) + ')'
      case 0x7C: case 0xFC: r = this.result(); return r + ' = isSoundRunning(' + this.b(P1) + ')'
      case 0x98: return ['?', 'restart()', 'pause()', 'quit()'][this.byte()] || 'systemOps()'
      case 0xA7: return 'dummy()'
      case 0xAB: {
        this.op = this.byte()
        var sub2 = this.op
        var args = [this.b(P1), this.b(P2), this.b(P3)].join(', ')
        return ['', 'saveVerbs', 'restoreVerbs', 'deleteVerbs'][sub2 & 0x1F] + '(' + args + ')'
      }
      case 0xAC: return this.expression()
      case 0xAE: {
        this.op = this.byte()
        switch (this.op & 0x1F) {
          case 1: return 'waitForActor(' + this.b(P1) + ')'
          case 2: return 'waitForMessage()'
          case 3: return 'waitForCamera()'
          case 4: return 'waitForSentence()'
          default: return 'wait' + (this.op & 0x1F) + '()'
        }
      }
      case 0xCC: {
        a = this.byte()
        var list: number[] = []
        while ((b = this.byte()) !== 0) list.push(b)
        return 'pseudoRoom(' + a + ', [' + list.join(', ') + '])'
      }
    }
    return 'UNKNOWN_0x' + op.toString(16)
  }

  parseString (): string {
    var parts: string[] = []
    while ((this.op = this.byte()) !== 0xFF) {
      switch (this.op & 0xF) {
        case 0: parts.push('at(' + this.w(P1) + ', ' + this.w(P2) + ')'); break
        case 1: parts.push('color(' + this.b(P1) + ')'); break
        case 2: parts.push('clipped(' + this.w(P1) + ')'); break
        case 3: parts.push('erase(' + this.w(P1) + ', ' + this.w(P2) + ')'); break
        case 4: parts.push('center'); break
        case 6: parts.push('left'); break
        case 7: parts.push('overhead'); break
        case 8: parts.push('voice(' + this.w(P1) + ', ' + this.w(P2) + ')'); break
        case 15: parts.push(this.string()); return parts.join(' ')
        default: parts.push('?' + this.op)
      }
    }
    return parts.join(' ')
  }

  actorOps (): string {
    var act = this.b(P1)
    var parts: string[] = []
    var names: Record<number, string> = { 1: 'costume', 2: 'walkSpeed', 3: 'sound', 4: 'walkAnim', 5: 'talkAnim', 6: 'standAnim', 7: 'animation', 8: 'init', 9: 'elevation', 10: 'defaultAnims', 11: 'palette', 12: 'talkColor', 13: 'name', 14: 'initAnim', 16: 'width', 17: 'scale', 18: 'neverZClip', 19: 'alwaysZClip', 20: 'ignoreBoxes', 21: 'followBoxes', 22: 'animSpeed', 23: 'shadow' }
    var counts: Record<number, string[]> = { 0: ['b'], 1: ['b'], 2: ['b', 'b'], 3: ['b'], 4: ['b'], 5: ['b', 'b'], 6: ['b'], 7: ['b', 'b', 'b'], 9: ['w'], 11: ['b', 'b'], 12: ['b'], 14: ['b'], 16: ['b'], 17: ['b', 'b'], 19: ['b'], 22: ['b'], 23: ['b'] }
    while ((this.op = this.byte()) !== 0xFF) {
      var sub = this.op & 0x1F
      if (sub === 13) { parts.push('name(' + this.string() + ')'); continue }
      var masks = [P1, P2, P3]
      var args = (counts[sub] || []).map((k, i) => k === 'b' ? this.b(masks[i]) : this.w(masks[i]))
      parts.push((names[sub] || 'op' + sub) + '(' + args.join(', ') + ')')
    }
    return 'actorOps(' + act + ', ' + parts.join(' ') + ')'
  }

  verbOps (): string {
    var verb = this.b(P1)
    var parts: string[] = []
    while ((this.op = this.byte()) !== 0xFF) {
      switch (this.op & 0x1F) {
        case 1: parts.push('image(' + this.w(P1) + ')'); break
        case 2: parts.push('name(' + this.string() + ')'); break
        case 3: parts.push('color(' + this.b(P1) + ')'); break
        case 4: parts.push('hicolor(' + this.b(P1) + ')'); break
        case 5: parts.push('at(' + this.w(P1) + ', ' + this.w(P2) + ')'); break
        case 6: parts.push('on'); break
        case 7: parts.push('off'); break
        case 8: parts.push('delete'); break
        case 9: parts.push('new'); break
        case 16: parts.push('dimcolor(' + this.b(P1) + ')'); break
        case 17: parts.push('dim'); break
        case 18: parts.push('key(' + this.b(P1) + ')'); break
        case 19: parts.push('center'); break
        case 20: parts.push('nameString(' + this.w(P1) + ')'); break
        case 22: parts.push('assignObject(' + this.w(P1) + ', room ' + this.b(P2) + ')'); break
        case 23: parts.push('backcolor(' + this.b(P1) + ')'); break
        default: parts.push('?' + (this.op & 0x1F))
      }
    }
    return 'verbOps(' + verb + ', ' + parts.join(' ') + ')'
  }

  cursorCommand (): string {
    this.op = this.byte()
    switch (this.op & 0x1F) {
      case 1: return 'cursorOn()'
      case 2: return 'cursorOff()'
      case 3: return 'userputOn()'
      case 4: return 'userputOff()'
      case 5: return 'cursorSoftOn()'
      case 6: return 'cursorSoftOff()'
      case 7: return 'userputSoftOn()'
      case 8: return 'userputSoftOff()'
      case 10: return 'setCursorImage(' + this.b(P1) + ', ' + this.b(P2) + ')'
      case 11: return 'setCursorHotspot(' + this.b(P1) + ', ' + this.b(P2) + ', ' + this.b(P3) + ')'
      case 12: return 'setCursor(' + this.b(P1) + ')'
      case 13: return 'initCharset(' + this.b(P1) + ')'
      case 14: return 'charsetColors(' + this.vararg() + ')'
    }
    return 'cursorCommand' + (this.op & 0x1F) + '()'
  }

  stringOps (): string {
    this.op = this.byte()
    var r
    switch (this.op & 0x1F) {
      case 1: { var s = this.b(P1); return 'string[' + s + '] = ' + this.string() }
      case 2: return 'copyString(' + this.b(P1) + ', ' + this.b(P2) + ')'
      case 3: return 'setStringChar(' + this.b(P1) + ', ' + this.b(P2) + ', ' + this.b(P3) + ')'
      case 4: r = this.result(); return r + ' = getStringChar(' + this.b(P1) + ', ' + this.b(P2) + ')'
      case 5: return 'createString(' + this.b(P1) + ', ' + this.b(P2) + ')'
    }
    return 'stringOps' + (this.op & 0x1F) + '()'
  }

  roomOps (): string {
    this.op = this.byte()
    var a, b, c, d, e
    switch (this.op & 0x1F) {
      case 1: return 'roomScroll(' + this.w(P1) + ', ' + this.w(P2) + ')'
      case 3: return 'setScreen(' + this.w(P1) + ', ' + this.w(P2) + ')'
      case 4:
        a = this.w(P1); b = this.w(P2); c = this.w(P3); this.op = this.byte()
        return 'setPalColor(' + this.b(P1) + ', ' + [a, b, c].join(', ') + ')'
      case 5: return 'shakeOn()'
      case 6: return 'shakeOff()'
      case 7:
        a = this.b(P1); b = this.b(P2); this.op = this.byte(); c = this.b(P1); d = this.b(P2); this.op = this.byte()
        return 'roomScale(' + [a, b, c, d, this.b(P2)].join(', ') + ')'
      case 8: return 'roomIntensity(' + [this.b(P1), this.b(P2), this.b(P3)].join(', ') + ')'
      case 9: return 'saveLoad(' + this.b(P1) + ', ' + this.b(P2) + ')'
      case 10: return 'screenEffect(' + this.w(P1) + ')'
      case 11:
        a = this.w(P1); b = this.w(P2); c = this.w(P3); this.op = this.byte()
        return 'rgbRoomIntensity(' + [a, b, c, this.b(P1), this.b(P2)].join(', ') + ')'
      case 12:
        a = this.w(P1); b = this.w(P2); c = this.w(P3); this.op = this.byte()
        return 'roomShadow(' + [a, b, c, this.b(P1), this.b(P2)].join(', ') + ')'
      case 13: case 14: {
        var sub = this.op & 0x1F
        a = this.b(P1)
        var name = ''
        var ch
        while ((ch = this.byte())) name += String.fromCharCode(ch)
        return (sub === 13 ? 'saveString(' : 'loadString(') + a + ', "' + name + '")'
      }
      case 15:
        a = this.b(P1); this.op = this.byte(); b = this.b(P1); c = this.b(P2); this.op = this.byte(); d = this.b(P1)
        return 'palManipulate(' + [a, b, c, d].join(', ') + ')'
      case 16: e = this.b(P1); return 'colorCycleDelay(' + e + ', ' + this.b(P2) + ')'
    }
    return 'roomOps' + (this.op & 0x1F) + '()'
  }

  expression (): string {
    var r = this.result()
    var stack: string[] = []
    while ((this.op = this.byte()) !== 0xFF) {
      var x, y
      switch (this.op & 0x1F) {
        case 1: stack.push(this.w(P1)); break
        case 2: y = stack.pop(); x = stack.pop(); stack.push('(' + x + ' + ' + y + ')'); break
        case 3: y = stack.pop(); x = stack.pop(); stack.push('(' + x + ' - ' + y + ')'); break
        case 4: y = stack.pop(); x = stack.pop(); stack.push('(' + x + ' * ' + y + ')'); break
        case 5: y = stack.pop(); x = stack.pop(); stack.push('(' + x + ' / ' + y + ')'); break
        case 6: {
          var inner = this.next()
          stack.push('{' + inner.text + '}')
          break
        }
      }
    }
    return r + ' = ' + (stack.pop() || '?')
  }
}

function disassemble (code: Uint8Array, start: number, end: number, title: string): string {
  var d = new Decoder(code, start, end)
  var lines: string[] = []
  var targets = new Set<number>()
  var out: Line[] = []
  while (d.pc < end) {
    var ins
    try {
      ins = d.next()
    } catch (e) {
      out.push({ at: d.pc, text: '; decode error: ' + (e as Error).message })
      break
    }
    var m = /goto (\d+)/.exec(ins.text)
    if (m) targets.add(Number(m[1]))
    out.push(ins)
    if (d.pc > end) break
  }
  lines.push('; ' + title)
  for (var ins2 of out) {
    var label = targets.has(ins2.at) ? '[' + ins2.at + ']' : ''
    lines.push(label.padEnd(8) + String(ins2.at).padStart(6) + '  ' + ins2.text)
  }
  return lines.join('\n')
}

function objectVerbs (room: Room, def: RoomObject): string {
  var code = def.code
  var verb = findBlock(code, 8, code.length, 'VERB')
  if (!verb) return ''
  var entries: Array<{ verb: number, offs: number }> = []
  for (var at = verb.data; code[at]; at += 3) entries.push({ verb: code[at], offs: verb.start + u16(code, at + 1) })
  var sorted = [...new Set(entries.map((e) => e.offs))].sort((a, b) => a - b)
  var out: string[] = []
  for (var e of entries) {
    var next = sorted.find((o) => o > e.offs) || verb.end
    out.push(disassemble(code, e.offs, next, 'object ' + def.id + ' verb ' + e.verb))
  }
  return out.join('\n\n')
}

function main () {
  var base = path.join(__dirname, '..', 'build')
  var res = new Resources(fs.readFileSync(path.join(base, 'classic/monkey2.000')), fs.readFileSync(path.join(base, 'classic/monkey2.001')))
  var [kind, a, b] = process.argv.slice(2)
  var roomEnd = (room: Room, offs: number) => room.scriptEnds[offs] || room.bytes.length
  if (kind === 'global') {
    var s = res.script(Number(a))!
    console.log(disassemble(s, 0, s.length, 'global script ' + a))
  } else if (kind === 'local') {
    var room = res.room(Number(a))!
    var offs = room.localScripts[Number(b)]
    console.log(disassemble(room.bytes, offs, roomEnd(room, offs), 'room ' + a + ' local script ' + b))
  } else if (kind === 'entry' || kind === 'exit') {
    var r = res.room(Number(a))!
    var o = (kind === 'entry' ? r.entryScript : r.exitScript)!
    console.log(disassemble(r.bytes, o, roomEnd(r, o), 'room ' + a + ' ' + kind + ' script'))
  } else if (kind === 'object') {
    var rm = res.room(Number(a))!
    console.log(objectVerbs(rm, rm.objects.find((x) => x.id === Number(b))!))
  } else if (kind === 'all') {
    var dir = path.join(base, 'scripts')
    fs.mkdirSync(dir, { recursive: true })
    for (var i = 1; i < res.scripts.count; i++) {
      var sc = res.script(i)
      if (sc) fs.writeFileSync(path.join(dir, 'global-' + String(i).padStart(3, '0') + '.txt'), disassemble(sc, 0, sc.length, 'global script ' + i) + '\n')
    }
    for (var n of Object.keys(res.roomOffsets).map(Number)) {
      var rr = res.room(n)!
      var parts: string[] = []
      if (rr.entryScript) parts.push(disassemble(rr.bytes, rr.entryScript, roomEnd(rr, rr.entryScript), 'entry script'))
      if (rr.exitScript) parts.push(disassemble(rr.bytes, rr.exitScript, roomEnd(rr, rr.exitScript), 'exit script'))
      for (var ls of Object.keys(rr.localScripts).map(Number).sort((p, q) => p - q)) {
        parts.push(disassemble(rr.bytes, rr.localScripts[ls], roomEnd(rr, rr.localScripts[ls]), 'local script ' + ls))
      }
      for (var def of rr.objects) parts.push(objectVerbs(rr, def))
      fs.writeFileSync(path.join(dir, 'room-' + String(n).padStart(3, '0') + '-' + (res.roomNames[n] || '') + '.txt'), parts.filter(Boolean).join('\n\n') + '\n')
    }
    console.log('wrote', dir)
  } else {
    console.log('usage: descumm.ts global <n> | local <room> <n> | entry|exit <room> | object <room> <obj> | all')
  }
}

main()
