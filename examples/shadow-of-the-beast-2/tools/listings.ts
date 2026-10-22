// Readable listings of everything the original runs as scripts and tables, for writing the game's parts again as
// Tenkai classes and data: each place's creatures (their groups, definitions, scripts command by command with the
// frames named and the messages written out, the definitions the command spawn uses, the people's talk and offers),
// the sprite object's tables and scripts, and the intro's script. Read from the data files as they are
// (data/program.bin, data/creatures/<place>.bin, data/objects/common.bin, data/creatures.json, data/objects.json,
// data/intro/*.bin); nothing of the original's disks is needed.
//
// Writes (git-ignored):
//
//   build/listings/creatures/<place>.txt   the place's creatures and its sprite object
//   build/listings/intro.txt               the intro's two parts' scripts
//
//   npx tsx tools/listings.ts

import fs from 'fs'
import path from 'path'
import { Memory, CHIP } from './memory.ts'

const GAME = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const DATA = path.join(GAME, 'data')
const OUT = path.join(GAME, 'build', 'listings')

/** Where the data files go in the original's memory */
const PROGRAM_AT = 0x256
const REGION_AT = 0xa000
/** The creature slots ($466 on, $7A each) and the sprite object's record */
const SLOTS = 0x466
const SLOT_BYTES = 0x7a
/** The group table's fields and a creature's definition, as tools/creatures.ts reads them */
const CREATURE_BYTES = 0x3c

interface Trigger { x: number, y: [number, number] }
interface Creature {
  kill: number, x: number, y: number, w: number, h: number, damage: number, mode: number, energy: number, flag: number
  script: number, frame: number, death: number, touch: number, field1a: number, message: number, field22: number
  special: number, remove: Trigger[], removeAt: number
}
interface Group { triggers: Trigger[], slot: number, colours: number[], creatures: Creature[] }
interface PlaceCreatures {
  table: number, count: number, killed: number, header: number, region: [number, number], routines: number[]
  objects: number[], groups: Group[], frames: Record<string, { x: number, y: number, w: number, h: number, foot: number }>
}
interface PlaceObjects {
  table: number, count: number, flags: number, game: [number, number], routines: number[], priorities: number[]
  frames: Record<string, { x: number, y: number, w: number, h: number }>, heights: Record<string, number>
}
type Commands = Record<string, [string, string]>

const hex = (v: number): string => '$' + v.toString(16).toUpperCase()
const rgb = (c: number): string => (c & 0xfff).toString(16).toUpperCase().padStart(3, '0')
const range = (t: Trigger): string => 'x ' + t.x + ' (y ' + t.y[0] + '..' + t.y[1] + ')'

/** The original's memory as the data files fill it. */
function memory (place: string, common: [number, number]): Memory {
  const bytes = new Uint8Array(CHIP)
  bytes.set(fs.readFileSync(path.join(DATA, 'program.bin')), PROGRAM_AT)
  bytes.set(fs.readFileSync(path.join(DATA, 'objects', 'common.bin')), common[0])
  bytes.set(fs.readFileSync(path.join(DATA, 'creatures', place + '.bin')), REGION_AT)
  return new Memory(bytes)
}

/** A message: its lines, with its first byte's meaning ($FF a question, $FD a question for digits, $FE a later
 * message) */
function message (m: Memory, at: number): string {
  if (!at || at >= CHIP) return '(none)'
  let kind = ''
  let a = at
  const first = m.b(a)
  if (first === 0xff) { kind = '[question] '; a++ } else if (first === 0xfd) { kind = '[digits] '; a++ } else if (first === 0xfe) { kind = '[later] '; a++ }
  const lines: string[] = ['']
  for (let i = 0; i < 120 && m.b(a); i++, a++) {
    const c = m.b(a)
    if (c === 0xff) lines.push('')
    else lines[lines.length - 1] += c >= 32 && c < 127 ? String.fromCharCode(c) : '\\x' + c.toString(16).padStart(2, '0')
  }
  return kind + lines.map((l) => '"' + l + '"').join(' / ')
}

/** A word of a person's list: its length byte and its characters */
function word (m: Memory, at: number): string {
  const n = m.b(at)
  let s = ''
  for (let i = 0; i < n && i < 40; i++) s += String.fromCharCode(m.b(at + 1 + i))
  return '"' + s + '"'
}

/** A command at an address, by a script language: its name, its arguments and its length; null where there is none */
function command (m: Memory, commands: Commands, at: number): { name: string, args: number[], kinds: string, length: number } | null {
  const code = m.w(at)
  const c = commands['$' + code.toString(16)]
  if (!c || (code === 0 && m.w(at + 2) === 0)) return null
  const args: number[] = []
  let q = at + 2
  for (const kind of c[1]) {
    if (kind === 'w') { args.push(m.sw(q)); q += 2 } else if (kind === 'l') { args.push(m.l(q)); q += 4 } else if (kind === 'r') { args.push(at + m.sw(q)); q += 2 } else { args.push(m.b(q)); q += 1 }
  }
  return { name: c[0], args, kinds: c[1], length: q - at }
}

/** A frame's name in the place's picture: F<n> by address order, with its size */
class Frames {
  declare names: Map<number, string>
  declare sizes: Map<number, string>
  constructor (frames: Record<string, { w: number, h: number, foot?: number }>) {
    const sorted = Object.keys(frames).map((k) => parseInt(k.slice(1), 16)).sort((a, b) => a - b)
    this.names = new Map(sorted.map((a, i) => [a, 'F' + i]))
    this.sizes = new Map(sorted.map((a) => {
      const f = frames['$' + a.toString(16)]
      return [a, f.w + 'x' + f.h + (f.foot !== undefined ? ' foot ' + f.foot : '')]
    }))
  }

  of (a: number): string { return this.names.has(a) ? this.names.get(a) + ' (' + this.sizes.get(a) + ')' : hex(a) + ' (no frame)' }
  list (): string[] { return [...this.names].map(([a, n]) => n + ' = ' + hex(a) + ' ' + this.sizes.get(a)) }
}

/** The scripts reachable from some starts, decoded once each, with the frame each command is reached with (the
 * first found), in address order; the starts and the jumps' targets labelled */
class Scripts {
  declare m: Memory
  declare commands: Commands
  declare ends: Set<string>
  declare jumps: Set<string>
  declare decoded: Map<number, { name: string, args: number[], kinds: string, length: number }>
  declare frameAt: Map<number, number>
  declare labels: Map<number, Set<string>>
  declare spawns: Map<number, number>
  declare region: [number, number]

  constructor (m: Memory, commands: Commands, region: [number, number], ends: string[], jumps: string[]) {
    this.m = m
    this.commands = commands
    this.region = region
    this.ends = new Set(ends)
    this.jumps = new Set(jumps)
    this.decoded = new Map()
    this.frameAt = new Map()
    this.labels = new Map()
    this.spawns = new Map()
  }

  label (at: number, text: string): void {
    if (!this.labels.has(at)) this.labels.set(at, new Set())
    this.labels.get(at)!.add(text)
  }

  inRegion (a: number): boolean { return a >= this.region[0] && a < this.region[1] }

  /** Where a routine (68000 code) may send a script, its own or another slot's: the addresses its first 128 bytes
   * put into A2 (lea $xxxxxxxx or lea d16(PC)) or into a script field (move.l #, +$0C/+$14/+$76; move.l #, a slot's
   * +$0C) */
  sends (routine: number): number[] {
    const out: number[] = []
    const m = this.m
    for (let a = routine; a < routine + 0x80; a += 2) {
      const op = m.w(a)
      if (op === 0x45f9) out.push(m.l(a + 2))
      else if (op === 0x45fa) out.push(a + 2 + m.sw(a + 2))
      else if (op === 0x2d7c && [0xc, 0x14, 0x76].includes(m.w(a + 6))) out.push(m.l(a + 2))
      else if (op === 0x21fc && (m.w(a + 6) - SLOTS) % SLOT_BYTES === 0xc) out.push(m.l(a + 2))
    }
    return out.filter((t) => this.inRegion(t) && command(m, this.commands, t) !== null)
  }

  /** Every command from a start, following the jumps and the fall-throughs; the frame carried along */
  follow (start: number, frame: number, label: string): void {
    if (!this.inRegion(start)) return
    this.label(start, label)
    const work: Array<[number, number]> = [[start, frame]]
    while (work.length) {
      const [at, f] = work.pop()!
      if (this.decoded.has(at)) continue
      const c = command(this.m, this.commands, at)
      if (!c) { this.decoded.set(at, { name: '?', args: [this.m.w(at)], kinds: 'w', length: 2 }); continue }
      this.decoded.set(at, c)
      this.frameAt.set(at, f)
      let next = f
      if (c.name === 'frame') next = c.args[0]
      else if (c.name === 'frame+') next = (f + c.args[0]) >>> 0
      if (this.jumps.has(c.name)) {
        const t = c.args[c.name === 'spawn' ? 1 : 0]
        if (c.name === 'spawn') {
          this.spawns.set(t, at)
        } else if (this.inRegion(t)) {
          this.label(t, c.name + ' from ' + hex(at))
          work.push([t, next])
        }
      }
      // A routine may send the script on elsewhere: where its code puts an address into A2 or a script field
      if (c.name === 'call') {
        for (const t of this.sends(c.args[0])) {
          this.label(t, 'routine ' + hex(c.args[0]) + ' sends here')
          work.push([t, next])
        }
      }
      if (!this.ends.has(c.name)) work.push([at + c.length, next])
    }
  }
}

/** A creature's definition as the command spawn reads it (44 bytes) */
function spawnedDefinition (m: Memory, a: number): Creature {
  return {
    kill: m.w(a), x: m.w(a + 2), y: m.w(a + 4), w: m.w(a + 6), h: m.w(a + 8), damage: m.b(a + 10), mode: m.sb(a + 11), energy: m.b(a + 12), flag: m.b(a + 13),
    script: m.l(a + 14), frame: m.l(a + 18), death: m.l(a + 22), touch: m.l(a + 26), field1a: 0, message: 0, field22: 0, special: 0,
    remove: [{ x: m.w(a + 30), y: [m.w(a + 32), m.w(a + 34)] }, { x: m.w(a + 36), y: [m.w(a + 38), m.w(a + 40)] }], removeAt: m.w(a + 42)
  }
}

function creatureLines (c: Creature, frames: Frames, m: Memory, relative: boolean): string[] {
  const touch = c.touch === 0 ? 'none' : c.touch === 0xffffffff ? 'once (harmful once, no script)' : hex(c.touch)
  const out = [
    'kill flag ' + c.kill + ', ' + (relative ? 'at +' : 'x ') + (c.x << 16 >> 16) + ' ' + (relative ? '+' : 'y ') + (c.y << 16 >> 16) + ', ' + c.w * 8 + 'x' + c.h + ', damage ' + c.damage + ', mode ' + c.mode + ', energy ' + c.energy + ', drawing flag ' + c.flag,
    'script ' + hex(c.script) + ', frame ' + frames.of(c.frame) + ', death ' + hex(c.death) + ', touch ' + touch
  ]
  if (!relative) out.push('message ' + (c.message ? hex(c.message) + ' ' + message(m, c.message) : 'none') + ', talk ' + (c.field22 ? hex(c.field22) : 'none') + ', offers ' + (c.special ? hex(c.special) : 'none') + ', +$1A ' + hex(c.field1a))
  out.push('removed at camera ' + c.remove.map(range).join(' or ') + (c.removeAt ? ', or at its x ' + c.removeAt : ''))
  return out
}

/** A person's talk list walked: the greeting's answer, then the words and their answers (each a routine and a
 * message, more following a later message) */
function talkLines (m: Memory, at: number, seen: Set<number>, depth = 0): string[] {
  const out: string[] = []
  const pad = '  '.repeat(depth + 1)
  const answer = (a: number, d: number): void => {
    if (d > 10) return
    if (seen.has(a)) { out.push('  '.repeat(d + 1) + 'answer ' + hex(a) + ' (listed above)'); return }
    seen.add(a)
    const r = m.l(a)
    const msg = m.l(a + 4)
    out.push('  '.repeat(d + 1) + 'answer ' + hex(a) + ': routine ' + (r > 1 ? hex(r) : 'none') + ', message ' + hex(msg) + ' ' + message(m, msg))
    const flag = m.b(msg)
    if (flag === 0xfe) answer(a + 8, d + 1)
    if (flag === 0xff || flag === 0xfd) {
      const n = m.w(a + 8)
      out.push('  '.repeat(d + 1) + n + ' words:')
      for (let i = 0; i < n && i < 40; i++) {
        const e = a + 10 + i * 8
        out.push('  '.repeat(d + 2) + word(m, m.l(e)) + ' ->')
        answer(m.l(e + 4), d + 2)
      }
    }
  }
  out.push(pad + 'talk ' + hex(at) + ':')
  answer(at, depth + 1)
  return out
}

/** A person's offer list: a routine (1: the message after it is all they say), then the items taken and their answers */
function offerLines (m: Memory, at: number, seen: Set<number>): string[] {
  const out: string[] = ['  offers ' + hex(at) + ':']
  const r = m.l(at)
  if (r === 1) {
    out.push('    always: message ' + hex(m.l(at + 4)) + ' ' + message(m, m.l(at + 4)))
    return out
  }
  if (r > 1) out.push('    routine ' + hex(r))
  const n = m.w(at + 4)
  for (let i = 0; i < n && i < 20; i++) {
    const e = at + 6 + i * 6
    const a = m.l(e + 2)
    out.push('    item ' + m.w(e) + ' -> answer ' + hex(a) + ': routine ' + (m.l(a) > 1 ? hex(m.l(a)) : 'none') + ', message ' + hex(m.l(a + 4)) + ' ' + message(m, m.l(a + 4)))
    seen.add(a)
  }
  return out
}

/** The lines of a decoded script, in address order, labels before the commands they mark */
function scriptLines (s: Scripts, describe: (name: string, args: number[], at: number) => string): string[] {
  const out: string[] = []
  const ats = [...s.decoded.keys()].sort((a, b) => a - b)
  let last = -1
  for (const at of ats) {
    if (last >= 0 && at !== last) out.push('')
    const labels = s.labels.get(at)
    if (labels) out.push(hex(at) + ':  ; ' + [...labels].join('; '))
    const c = s.decoded.get(at)!
    out.push('  ' + hex(at).padEnd(7) + ' ' + describe(c.name, c.args, at))
    last = at + c.length
  }
  return out
}

function creatureListing (place: string, p: PlaceCreatures, commands: Commands, o: PlaceObjects, objectCommands: Commands, common: [number, number]): string {
  const m = memory(place, common)
  const frames = new Frames(p.frames)
  const out: string[] = []
  out.push('# ' + place + ': the creatures', '')
  out.push('Group table ' + hex(p.table) + ', ' + p.count + ' groups, kill flags at ' + hex(p.killed) + ' (a creature\'s flag n is the byte at ' + hex(p.killed) + ' + n). Routines: ' + hex(p.table) + ' is in the place\'s file; the routines the scripts call are src/' + place.replace(/-.*/, '').replace(/^./, (c) => c.toUpperCase()) + 'Routines.ts by address.', '')
  out.push('Camera values are the original\'s (world pixels + 16384); a creature on the screen is at x - camera x - 256, y - camera y. Frames are data/creatures/' + place + '.png (the index at the end).', '')
  const scripts = new Scripts(m, commands, p.region, ['goto', 'returnA', 'returnB', 'kill', 'vanish'], ['goto', 'loopA', 'loopB', 'gosubA', 'gosubB', 'touch', 'spawn'])
  const talks = new Map<number, string>()
  const offers = new Map<number, string>()
  p.groups.forEach((g, gi) => {
    const slot = (g.slot - SLOTS) / SLOT_BYTES
    out.push('## Group ' + gi + ': spawns when the camera is at ' + g.triggers.map(range).join(' or ') + '; slots ' + slot + ' to ' + (slot + g.creatures.length - 1) + '; playfield 2 colours ' + (g.colours.length === 7 ? '9 to 15' : '10 to 15') + ': ' + g.colours.map(rgb).join(' '))
    g.creatures.forEach((c, ci) => {
      out.push('', '### Creature ' + gi + '.' + ci + ' (slot ' + (slot + ci) + ')')
      for (const l of creatureLines(c, frames, m, false)) out.push('    ' + l)
      scripts.follow(c.script, c.frame, 'creature ' + gi + '.' + ci + ' script')
      scripts.follow(c.death, c.frame, 'creature ' + gi + '.' + ci + ' death')
      if (c.touch && c.touch !== 0xffffffff) scripts.follow(c.touch, c.frame, 'creature ' + gi + '.' + ci + ' touch')
      if (c.field22) talks.set(c.field22, 'creature ' + gi + '.' + ci)
      if (c.special) offers.set(c.special, 'creature ' + gi + '.' + ci)
    })
    out.push('')
  })
  // Definitions the command spawn uses: their scripts followed too, as many times as new ones turn up
  const spawned = new Map<number, Creature>()
  for (let pass = 0; pass < 8; pass++) {
    const before = spawned.size
    for (const [d] of scripts.spawns) {
      if (spawned.has(d)) continue
      const c = spawnedDefinition(m, d)
      spawned.set(d, c)
      scripts.follow(c.script, c.frame, 'spawned ' + hex(d) + ' script')
      scripts.follow(c.death, c.frame, 'spawned ' + hex(d) + ' death')
      if (c.touch && c.touch !== 0xffffffff) scripts.follow(c.touch, c.frame, 'spawned ' + hex(d) + ' touch')
    }
    if (spawned.size === before) break
  }
  // The talk and offer lists the scripts set too
  for (const [at, c] of scripts.decoded) {
    if (c.name === 'talk') talks.set(c.args[0], 'script at ' + hex(at))
    if (c.name === 'special') offers.set(c.args[0], 'script at ' + hex(at))
  }
  if (spawned.size) {
    out.push('## Definitions the command spawn puts into a slot', '')
    for (const [d, c] of [...spawned].sort((a, b) => a[0] - b[0])) {
      out.push('### ' + hex(d) + ' (by the spawn at ' + hex(scripts.spawns.get(d)!) + ')')
      for (const l of creatureLines(c, frames, m, true)) out.push('    ' + l)
      out.push('')
    }
  }
  out.push('## Scripts', '')
  const objectDefinition = (d: number): string => 'entry ' + m.w(d) + ', at +' + m.sw(d + 2) + ' +' + m.sw(d + 4) + ', height ' + m.w(d + 6) + ', damage ' + m.b(d + 8) + ', guard ' + m.sb(d + 9) + ', script ' + hex(m.l(d + 10)) + ', frame ' + hex(m.l(d + 14)) + ', death ' + hex(m.l(d + 18)) + ', item/energy ' + m.b(d + 22) + ', pickup ' + m.b(d + 23)
  const describe = (name: string, args: number[], at: number): string => {
    switch (name) {
      case 'call': return 'call ' + hex(args[0]) + '  ; routine'
      case 'frame': return 'frame ' + frames.of(args[0])
      case 'frame+': return 'frame+ ' + args[0] + '  ; -> ' + frames.of(((scripts.frameAt.get(at) ?? 0) + args[0]) >>> 0)
      case 'move': return 'move ' + args[0] + ', ' + args[1]
      case 'size': return 'size ' + (args[0] >>> 16) * 8 + 'x' + (args[0] & 0xffff)
      case 'spawn': return 'spawn slot ' + (args[0] / SLOT_BYTES) + ' <- ' + hex(args[1])
      case 'object': return 'object ' + hex(args[0]) + '  ; ' + objectDefinition(args[0])
      case 'message': case 'messageNear': return name + ' ' + hex(args[0]) + ' ' + message(m, args[0])
      case 'sound': return 'sound channel ' + args[0] + ' <- ' + args[1] + (args[1] >= 0x80 ? ' (effect ' + (args[1] - 0x80) + ')' : '')
      case 'talk': return 'talk ' + hex(args[0]) + '  ; the person\'s talk list'
      case 'special': return 'special ' + hex(args[0]) + '  ; the person\'s offer list'
      case '?': return '?? word ' + hex(args[0]) + ' (not a command)'
      default: return name + (args.length ? ' ' + args.map((a, i) => (scripts.decoded.get(at)!.kinds[i] === 'r' ? hex(a) : String(a))).join(', ') : '')
    }
  }
  out.push(...scriptLines(scripts, describe), '')
  if (talks.size || offers.size) {
    out.push('## Talking', '')
    const seen = new Set<number>()
    for (const [at, who] of [...talks].sort((a, b) => a[0] - b[0])) out.push('### ' + who, ...talkLines(m, at, seen), '')
    for (const [at, who] of [...offers].sort((a, b) => a[0] - b[0])) out.push('### ' + who, ...offerLines(m, at, seen), '')
  }
  // The sprite object: the place's table, the game's part, the definitions the creatures' command object starts
  out.push('# ' + place + ': the sprite object', '')
  out.push('Place table ' + hex(o.table) + ', ' + o.count + ' entries, kill flags at ' + hex(o.flags) + '; the game\'s table from ' + hex(o.game[0]) + ', ' + o.game[1] + ' entries (kill flags at $B9C by entry number). Routines in src/ObjectRoutines.ts by address. BPLCON2 rows 72-128, 129-191: ' + o.priorities.map(hex).join(' ') + '.', '')
  const oscripts = new Scripts(m, objectCommands, [0, CHIP], ['goto', 'return', 'kill', 'vanish'], ['goto', 'loop', 'loop2', 'gosub'])
  const entry = (e: number, label: string): void => {
    out.push('### ' + label + ' at ' + hex(e))
    out.push('    kill flag ' + m.w(e) + ', spawns when the camera is at x ' + m.w(e + 2) + ' (y ' + m.w(e + 4) + '..' + m.w(e + 6) + ') or x ' + m.w(e + 8) + ' (y ' + m.w(e + 10) + '..' + m.w(e + 12) + ')')
    out.push('    x ' + m.w(e + 14) + ' y ' + m.w(e + 16) + ', height ' + m.w(e + 18) + ', damage ' + m.b(e + 20) + ', guard ' + m.sb(e + 21) + ', script ' + hex(m.l(e + 22)) + ', frame ' + hex(m.l(e + 26)) + ', death ' + hex(m.l(e + 30)) + ', item/energy ' + m.b(e + 34) + ', pickup ' + m.b(e + 35))
    out.push('    colours 29 30 31 20 24 28: ' + [0, 1, 2, 3, 4, 5].map((i) => rgb(m.w(e + 52 + i * 2))).join(' '))
    oscripts.follow(m.l(e + 22), m.l(e + 26), label + ' script')
    oscripts.follow(m.l(e + 30), m.l(e + 26), label + ' death')
    out.push('')
  }
  for (let k = 0; k < o.count; k++) entry(o.table + k * 0x40, 'Place entry ' + k)
  for (let k = 0; k < o.game[1]; k++) entry(o.game[0] + k * 0x40, 'Game entry ' + (((o.game[0] - 0x44680) / 0x40) + k + 1))
  for (const d of p.objects) {
    out.push('### Definition ' + hex(d) + ' (a creature\'s command object)', '    ' + objectDefinition(d), '')
    oscripts.follow(m.l(d + 10), m.l(d + 14), 'definition ' + hex(d) + ' script')
    oscripts.follow(m.l(d + 18), m.l(d + 14), 'definition ' + hex(d) + ' death')
  }
  out.push('## The object\'s scripts', '')
  const odescribe = (name: string, args: number[], at: number): string => {
    switch (name) {
      case 'call': return 'call ' + hex(args[0]) + '  ; routine'
      case 'frame': return 'frame ' + hex(args[0]) + (o.heights['$' + args[0].toString(16)] !== undefined ? ' (height ' + o.heights['$' + args[0].toString(16)] + ')' : '')
      case 'frame+': return 'frame+ ' + args[0]
      case 'move': return 'move ' + args[0] + ', ' + args[1]
      case 'message': return 'message ' + hex(args[0]) + ' ' + message(m, args[0])
      case 'sound': return 'sound channel ' + args[0] + ' <- ' + args[1] + (args[1] >= 0x80 ? ' (effect ' + (args[1] - 0x80) + ')' : '')
      case '?': return '?? word ' + hex(args[0]) + ' (not a command)'
      default: return name + (args.length ? ' ' + args.map((a, i) => (oscripts.decoded.get(at)!.kinds[i] === 'r' ? hex(a) : String(a))).join(', ') : '')
    }
  }
  out.push(...scriptLines(oscripts, odescribe), '')
  out.push('# Frames of data/creatures/' + place + '.png', '', ...frames.list(), '')
  return out.join('\n')
}

/** The intro's scripts: the first part's from the first stage, the second's from its own file */
function introListing (): string {
  const NAMES = ['play', 'deltas', 'level', 'fadeIn', 'fadeOut', 'wait', 'still', 'waitAnim', 'flash', 'sample', 'until', 'module', 'mask', 'speed', 'line', 'merge', 'slide', 'slide2', 'colour']
  const ARGS: Record<string, string> = { play: 'lww', deltas: '', level: 'w', fadeIn: '', fadeOut: '', wait: 'w', still: 'lw', waitAnim: 'w', flash: 'ww', sample: 'lwww', until: 'w', module: 'l', mask: 'l', speed: 'w', line: 'w', merge: '', slide: 'ww', slide2: 'ww', colour: 'ww' }
  const STAGE_AT = 0x2b0
  const PART_AT = 0x16c04
  const out: string[] = ['# The intro\'s scripts (notes/intro.md has each command)', '']
  const parts: Array<[string, Buffer, number]> = [
    ['part 1 (in the first stage at ' + hex(PART_AT) + ')', fs.readFileSync(path.join(DATA, 'intro', 'stage.bin')), PART_AT - STAGE_AT],
    ['part 2', fs.readFileSync(path.join(DATA, 'intro', 'part2.bin')), 0]
  ]
  for (const [name, b, base] of parts) {
    out.push('## ' + name, '')
    let a = base + 4
    for (let n = 0; n < 2000; n++) {
      const c = b.readInt16BE(a)
      const at = a - base + PART_AT
      a += 2
      if (c < 0) { out.push('  ' + hex(at).padEnd(8) + ' end'); break }
      const cmd = NAMES[c / 4]
      if (!cmd) { out.push('  ' + hex(at).padEnd(8) + ' ?? ' + c); break }
      const args: string[] = []
      for (const t of ARGS[cmd]) {
        if (t === 'l') { args.push(hex(b.readUInt32BE(a))); a += 4 } else { args.push(String(b.readInt16BE(a))); a += 2 }
      }
      out.push('  ' + hex(at).padEnd(8) + ' ' + cmd + ' ' + args.join(', '))
    }
    out.push('')
  }
  return out.join('\n')
}

function main (): void {
  const creatures = JSON.parse(fs.readFileSync(path.join(DATA, 'creatures.json'), 'utf8')) as { commands: Commands, places: Record<string, PlaceCreatures> }
  const objects = JSON.parse(fs.readFileSync(path.join(DATA, 'objects.json'), 'utf8')) as { commands: Commands, common: [number, number], places: Record<string, PlaceObjects> }
  fs.mkdirSync(path.join(OUT, 'creatures'), { recursive: true })
  for (const [place, p] of Object.entries(creatures.places)) {
    const text = creatureListing(place, p, creatures.commands, objects.places[place], objects.commands, objects.common)
    fs.writeFileSync(path.join(OUT, 'creatures', place + '.txt'), text)
    console.log(place + ': ' + text.split('\n').length + ' lines')
  }
  fs.writeFileSync(path.join(OUT, 'intro.txt'), introListing())
  console.log('intro: written')
}

main()
