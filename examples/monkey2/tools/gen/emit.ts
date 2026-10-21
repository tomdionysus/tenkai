// Emit JavaScript from structured SCUMM scripts.
//
// A script becomes a generator function over the game runtime (`game`) and its locals (`L`):
//   - `yield` gives up the rest of the frame, as SCUMM's breakHere does
//   - waits become `while (...) yield`, re-checked every frame as SCUMM re-runs them
//   - operations that can start, stop or freeze scripts are generators run with `yield*`, so a caller is
//     suspended or stopped exactly when the interpreter would be
//   - globals are V[n] (an Int32Array, so arithmetic wraps as SCUMM's does), bit variables bit(n), locals L[n]
//   - comparisons are made on 16-bit values, as SCUMM makes them
//   - a cutscene override is a labelled try block; skipping the cutscene throws into it
import { simplify, unlabel } from './simplify.ts'
import type { Cond, Expr, Instruction, StmtIns, Sub, SubList, VarExpr, WaitIns } from './decode.ts'
import type { Node } from './structure.ts'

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
  54: 'TALK_STRING_Y', 56: 'SOUNDRESULT', 57: 'TALKSTOP_KEY', 59: 'FADE_DELAY', 60: 'NOSUBTITLES',
  67: 'INPUTMODE', 68: 'MEMORY_PERFORMANCE', 69: 'VIDEO_PERFORMANCE', 70: 'ROOM_FLAG', 71: 'GAME_LOADED', 72: 'NEW_ROOM'
}

// Operations that can start, stop or freeze scripts, and so must be able to suspend or end their caller
const REENTRANT = new Set([
  'startScript', 'chainScript', 'startObject', 'stopScript', 'stopObjectScript', 'freezeScripts', 'cutscene',
  'endCutscene', 'loadRoom', 'loadRoomWithEgo', 'setOwnerOf', 'pickupObject', 'setObjectName', 'actorFollowCamera',
  'setCameraAt', 'print', 'printEgo', 'putActor', 'putActorInRoom', 'putActorAtObject', 'actorOps', 'animateActor',
  'stopSentence', 'expression', 'delay'
])

// Arithmetic that SCUMM does in place on its result variable
const ASSIGN: Record<string, string> = { move: '=', add: '+=', subtract: '-=', multiply: '*=', and: '&=', or: '|=' }

class Emitter {
  declare lines: string[]
  declare depth: number

  constructor () {
    this.lines = []
    this.depth = 1
  }

  line (s: string): void { this.lines.push('  '.repeat(this.depth) + s) }

  /** A variable as an expression, read (with Monkey Island 2's copy-protection remap) or as a target. */
  varRef (ref: VarExpr, read: boolean): string | { bit: string } {
    var v = ref.v
    var index = ref.index ? ' + ' + this.expr(ref.index) : ''
    if (!(v & 0xF000)) {
      if (read && v === 490 && !ref.index) v = 518
      var name = VAR_NAMES[v] ? VAR_NAMES[v] : String(v)
      return 'V[' + name + index + ']'
    }
    if (v & 0x8000) return { bit: (v & 0x7FFF) + index }
    if (v & 0x4000) return 'L[' + (v & 0xFFF) + index + ']'
    throw new Error('bad variable ' + v)
  }

  read (ref: VarExpr): string {
    var r = this.varRef(ref, true)
    return typeof r === 'string' ? r : 'bit(' + r.bit + ')'
  }

  assign (ref: VarExpr, valueJs: string): string {
    var r = this.varRef(ref, false)
    if (typeof r === 'string') return r + ' = ' + valueJs
    return 'setBit(' + r.bit + ', ' + valueJs + ')'
  }

  expr (e: Expr | Sub): string {
    switch (e.k) {
      case 'num': return String(e.v)
      case 'var': return this.read(e)
      case 'str': return jsString(e.bytes)
      case 'list': return '[' + e.items.map((x) => this.expr(x)).join(', ') + ']'
      // SCUMM divides integers, truncating, and treats division by zero as 0
      case 'op': return e.op === '/' ? 'game.divide(' + this.expr(e.a) + ', ' + this.expr(e.b) + ')' : '(' + this.expr(e.a) + ' ' + e.op + ' ' + this.expr(e.b) + ')'
      case 'call': return this.callExpr(e.ins)
    }
    throw new Error('bad expression ' + e.k)
  }

  /** A comparison, on 16-bit values as SCUMM compares. */
  cond (c: Cond): string {
    switch (c.k) {
      case 'and': return this.cond(c.a) + ' && ' + this.cond(c.b)
      case 'not': return '!(' + this.cond(c.a) + ')'
      case 'call': return this.callExpr(c.ins)
      case 'op': {
        var a = c.a.k === 'var' ? 'i16(' + this.read(c.a) + ')' : this.expr(c.a)
        var b = c.b.k === 'var' ? 'i16(' + this.read(c.b) + ')' : this.expr(c.b)
        return a + ' ' + (c.op === '==' ? '===' : c.op === '!=' ? '!==' : c.op) + ' ' + b
      }
    }
    // Only reached by a malformed tree
    throw new Error('bad condition ' + (c as Cond).k)
  }

  /** An instruction used for its value: a test, or an operation inside an expression. */
  callExpr (ins: StmtIns): string {
    var call = (ins.k === 'stmt' && REENTRANT.has(ins.name) ? 'yield * game.' : 'game.') + ins.name + '(' + this.args(ins.args) + ')'
    // An operation inside an expression stores its result as usual, and the expression takes variable 0
    if (ins.result) return '(' + this.assign(ins.result, call) + ', V[KEYPRESS])'
    return REENTRANT.has(ins.name) ? '(' + call + ')' : call
  }

  args (args: Expr[]): string { return args.map((a) => this.expr(a)).join(', ') }

  /** Chained sub-operations: game.actor(a).costume(1).talkColor(15) */
  chain (head: string, subs: Expr): string {
    return head + (subs as SubList).items.map((p) => '.' + p.name + '(' + this.args(p.args) + ')').join('')
  }

  stmt (ins: StmtIns | WaitIns | { k: 'endOverride' }): void {
    switch (ins.k) {
      case 'wait': return this.line('while (game.' + ins.name + '(' + this.args(ins.args) + ')) yield')
      case 'endOverride': return this.line('game.endOverride()')
    }
    var name = ins.name
    var a = ins.args
    if (ins.result && ASSIGN[name]) {
      var target = this.varRef(ins.result, false)
      if (typeof target === 'string' && ASSIGN[name] !== '=') {
        // Read and write the same variable, but through the copy-protection remap on the read
        var readJs = this.read(ins.result)
        if (readJs === target) return this.line(target + ' ' + ASSIGN[name] + ' ' + this.expr(a[0]))
        return this.line(target + ' = ' + readJs + ' ' + ASSIGN[name][0] + ' ' + this.expr(a[0]))
      }
      if (ASSIGN[name] === '=') return this.line(this.assign(ins.result, this.expr(a[0])))
      return this.line(this.assign(ins.result, this.read(ins.result) + ' ' + ASSIGN[name][0] + ' ' + this.expr(a[0])))
    }
    if (ins.result && name === 'increment') return this.line(this.assign(ins.result, this.read(ins.result) + ' + 1'))
    if (ins.result && name === 'decrement') return this.line(this.assign(ins.result, this.read(ins.result) + ' - 1'))
    if (ins.result && name === 'divide') return this.line(this.assign(ins.result, 'game.divide(' + this.read(ins.result) + ', ' + this.expr(a[0]) + ')'))
    if (ins.result && name === 'expression') return this.line(this.assign(ins.result, this.exprStatement(a[0])))
    if (ins.result && name === 'setVarRange') {
      var v = ins.result.v
      var kind = !(v & 0xF000) ? 'V' : (v & 0x8000) ? 'B' : 'L'
      var base = !(v & 0xF000) ? v : (v & 0x8000) ? v & 0x7FFF : v & 0xFFF
      var idx = ins.result.index ? ' + ' + this.expr(ins.result.index) : ''
      return this.line("game.setVarRange('" + kind + "', " + base + idx + ', ' + this.expr(a[0]) + ')')
    }
    if (ins.result) {
      var call = REENTRANT.has(name) ? 'yield * game.' + name : 'game.' + name
      return this.line(this.assign(ins.result, call + '(' + this.args(a) + ')'))
    }
    switch (name) {
      case 'actorOps': return this.line('yield * ' + this.chain('game.actor(' + this.expr(a[0]) + ')', a[1]) + '.done()')
      case 'verbOps': return this.line(this.chain('game.verb(' + this.expr(a[0]) + ')', a[1]) + '.done()')
      case 'print':
      case 'printEgo': {
        var head = name === 'print' ? 'game.print(' + this.expr(a[0]) + ')' : 'game.printEgo()'
        return this.line('yield * ' + this.chain(head, name === 'print' ? a[1] : a[0]) + '.done()')
      }
      case 'stopScript':
        if (a[0].k === 'num' && a[0].v === 0) return this.line('return')
        break
      case 'chainScript':
        this.line('yield * game.chainScript(' + this.args(a) + ')')
        return this.line('return')
    }
    if (REENTRANT.has(name)) return this.line('yield * game.' + name + '(' + this.args(a) + ')')
    return this.line('game.' + name + '(' + this.args(a) + ')')
  }

  exprStatement (e: Expr): string {
    if (e.k === 'call') return this.callExpr(e.ins)
    return this.expr(e)
  }

  // A variable reference passed to the runtime itself, for setVarRange
  quoteRef (ref: VarExpr): string {
    var r = this.varRef(ref, false)
    return typeof r === 'string' ? "'" + r + "'" : "'bit:" + r.bit + "'"
  }

  nodes (list: Node[]): void {
    for (var n of list) this.node(n)
  }

  node (n: Node): void {
    switch (n.t) {
      case 'ins': return this.stmt(n.ins)
      case 'yield': return this.line('yield')
      case 'return': return this.line('return')
      case 'break': return this.line('break ' + n.label)
      case 'continue': return this.line(n.bare ? 'continue' : 'continue ' + n.label)
      case 'while':
        this.line((n.label ? n.label + ': ' : '') + 'while (' + this.cond(n.cond) + ') {')
        this.indent(n.body)
        return this.line('}')
      case 'if': {
        this.line('if (' + this.cond(n.cond) + ') {')
        this.indent(n.then)
        if (n.else.length) {
          if (n.else.length === 1 && n.else[0].t === 'if') {
            this.lines[this.lines.length] = '  '.repeat(this.depth) + '} else '
            var start = this.lines.length - 1
            var before = this.lines.length
            this.node(n.else[0])
            this.lines[start] = this.lines[start] + this.lines[before].trimStart()
            this.lines.splice(before, 1)
            return
          }
          this.line('} else {')
          this.indent(n.else)
        }
        return this.line('}')
      }
      case 'loop':
        this.line((n.label ? n.label + ': ' : '') + 'while (true) {')
        this.indent(n.body)
        return this.line('}')
      case 'block':
        this.line(n.label + ': {')
        this.indent(n.body)
        return this.line('}')
      case 'override':
        this.line(n.label + ': try {')
        this.depth++
        this.line('game.beginOverride()')
        this.nodes(n.body)
        this.depth--
        this.line('} catch (skip) {')
        this.depth++
        this.line('game.skipped(skip)')
        this.depth--
        return this.line('}')
    }
    // Only reached by a malformed tree
    throw new Error('bad node ' + (n as Node).t)
  }

  indent (list: Node[]): void {
    this.depth++
    this.nodes(list)
    this.depth--
  }
}

function jsString (bytes: number[]): string {
  var s = "'"
  for (var b of bytes) {
    if (b === 0x27) s += "\\'"
    else if (b === 0x5C) s += '\\\\'
    else if (b >= 0x20 && b < 0x7F) s += String.fromCharCode(b)
    else s += '\\x' + b.toString(16).padStart(2, '0')
  }
  return s + "'"
}

/**
 * A script whose jumps do not structure, as a resumable state machine: a switch on the address of each block,
 * in a loop. Any shape of control flow works, and a skipped cutscene resumes at its block. Only a few scripts
 * need this.
 */
function emitStateMachine (name: string, list: Instruction[], endAt: number): string {
  var e = new Emitter()
  var targets = new Set([list.length ? list[0].at : endAt])
  for (var ins of list) {
    if (ins.target !== undefined) targets.add(ins.target)
    if (ins.k === 'if' || ins.k === 'goto' || ins.k === 'override') targets.add(ins.end)
  }
  e.line('let pc = ' + (list.length ? list[0].at : endAt))
  e.line('let resume = 0')
  e.line('while (true) {')
  e.depth++
  e.line('try {')
  e.depth++
  e.line('switch (pc) {')
  e.depth++
  for (var i = 0; i < list.length; i++) {
    ins = list[i]
    if (targets.has(ins.at)) {
      // Falling into a new block is a jump to it
      if (i > 0 && !['if', 'goto', 'end', 'override'].includes(list[i - 1].k)) {
        e.line('pc = ' + ins.at)
        e.line('continue')
      }
      e.depth--
      e.line('case ' + ins.at + ':')
      e.depth++
    }
    switch (ins.k) {
      case 'if':
        e.line('pc = (' + e.cond(ins.cond) + ') ? ' + ins.end + ' : ' + ins.target)
        e.line('continue')
        break
      case 'goto':
        e.line('pc = ' + ins.target)
        e.line('continue')
        break
      case 'end':
        e.line('return')
        break
      case 'yield':
        e.line('yield')
        break
      case 'override':
        e.line('game.beginOverride()')
        e.line('resume = ' + ins.target)
        e.line('pc = ' + ins.end)
        e.line('continue')
        break
      case 'endOverride':
        e.line('resume = 0')
        e.line('game.endOverride()')
        break
      default:
        e.stmt(ins)
    }
  }
  if (!list.length || ['if', 'goto', 'end', 'override'].indexOf(list[list.length - 1].k) < 0) e.line('return')
  e.depth--
  e.line('case ' + endAt + ':')
  e.line('  return')
  e.line('}')
  e.depth--
  e.line('} catch (skip) {')
  e.line('  // A skipped cutscene resumes where its override said')
  e.line('  if (skip !== game.SKIP || !resume) throw skip')
  e.line('  pc = resume')
  e.line('  resume = 0')
  e.line('}')
  e.depth--
  e.line('}')
  return 'function * ' + name + ' (game, L) {\n' + e.lines.join('\n') + '\n}'
}

/** The source of one script as a generator function. */
function emitFunction (name: string, tree: Node[]): string {
  var e = new Emitter()
  e.nodes(unlabel(simplify(tree, null), null))
  return 'function * ' + name + ' (game, L) {\n' + e.lines.join('\n') + '\n}'
}

export { emitFunction, emitStateMachine, Emitter, VAR_NAMES, REENTRANT, jsString }
