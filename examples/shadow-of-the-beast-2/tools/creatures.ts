// Shadow of the Beast II's creatures: what each place spawns, the memory their scripts run in and the pictures they
// show, read from the game's memory in each place (the save states of the Amiga kit's emulator, build/states/;
// notes/creatures.md has the rules).
//
// A place's table (its address, count, kill flags and group header patched into the spawner at $5B04 by the
// place's set-up, from the table at $4626) holds a chain of groups: two camera triggers each (x, and y from lo up to
// hi), a count, the first creature slot, playfield 2's colours 10 to 15 (with $2C8 negative, the pit and the keep,
// colour 9 first), then each creature's 60-byte definition (with $2C8 negative two bytes on). Creatures run scripts
// of word commands (the interpreter at $5E82: a command's word is the distance from $5E82 to its handler) and show
// frames: a header (width in bytes, height, foot) then three planes of playfield 2's colours and a mask, each width
// x height bytes. Every command reachable from the place's creatures is decoded once, to find the frames they show (at
// most 32 different ones carried to any command).
//
// Writes:
//
//   data/creatures/<place>.png   the place's creature frames packed in rows, playfield 2's colour numbers (8 to 15;
//                                0 where the mask is clear)
//   data/creatures/<place>.json  the place's creatures as the game spawns them, in decimal, named (the names from
//                                tools/creature-names.ts): { frames, groups }
//     frames   { <name>: { x, y, w, h, foot, address } }: each frame's place in the place's picture (w in pixels) and
//              its foot line; address is where the frame is in the original (for the scripts not yet written again)
//     groups   [{ triggers: [{ x, y: [lo, hi] }], slot, colours, creatures }]: a group spawns when the camera's x is a
//              trigger's and its y is from lo up to (not including) hi; its creatures go into the slots from slot on;
//              colours are playfield 2's 10 to 15 (9 to 15 in the pit and the keep) as [r, g, b] of 0 to 15
//     spawns   { <name>: a creature }: the definitions the creatures' command spawn puts into a slot, by name, their x
//              and y relative to the spawner
//     things   { <name>: address }: the sprite object's definitions the creatures' command object starts, by name
//     a creature  { kind, kill, x, y, width, height, damage, mode, energy, drawn, frame, box, remove, removeAt, legacy }:
//              its kind (the class in src/creatures/), its kill flag's number in the place's, where it starts (the
//              original's world values: on the screen at x - camera x - 256, y - camera y), its size, the damage it
//              does by touch, its mode (0 hittable, 1 not, -1 raw frames), its energy, its drawing flag, its first
//              frame's name, its box for talking [wide, high] ([0, 0] none), where it is removed (camera points and
//              its own x); legacy: the addresses of its scripts (script, death, touch: -1 harmful once with none),
//              its message, talk and offer lists and its frame, for a kind not yet written again as a class
//   data/creatures/<place>.bin   the memory the place's creatures run in: from region[0] to region[1] (the files of its
//                                people and creatures at their addresses: tables, scripts, data)
//   data/creatures.json          { commands, places }: what the scripts not yet written again run on
//     commands   { <code>: [name, args] }: the script language; args "w" a signed word, "l" a long, "r" a word giving
//                an address relative to the command, "b" a byte
//     places     { <place>: { killed, region, routines, objects } }:
//       killed   the address of the place's kill flags (a creature's flag n is the byte at killed + n)
//       region   [first, end): the memory in <place>.bin
//       routines the addresses of the 68000 routines its creatures' scripts call (src/<Place>Routines.ts)
//       objects  the addresses of the sprite object's definitions its creatures' command object starts ($6154: the
//                entry's number, x and y relative to the creature, then a place table's definition from its +$12)
//
//   npx tsx tools/creatures.ts

import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import PNG from '../../../lib/PNG.ts'
import { Memory } from './memory.ts'
import { NAMES } from './creature-names.ts'

const GAME = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const DATA = path.join(GAME, 'data')

/** Each place and the save state that holds its memory. */
const PLACES: Record<string, string> = {
  karamoon: 'go600',
  crags: 'place-caves',
  hall: 'place-pm',
  barloom: 'place-p4',
  goblins: 'place-p2',
  plains: 'place-p6',
  'plains-east': 'place-p6e',
  pit: 'place-pq',
  lake: 'place-p7',
  keep: 'place-p10'
}

/** The script language: each command's code, name and arguments. */
export const COMMANDS: Record<number, [string, string]> = {
  0x000: ['call', 'r'],
  0x00c: ['flag0', ''],
  0x012: ['flag1', ''],
  0x01a: ['move', 'ww'],
  0x02c: ['frame+', 'w'],
  0x044: ['frame', 'l'],
  0x058: ['size', 'l'],
  0x05e: ['goto', 'r'],
  0x066: ['countA', 'w'],
  0x068: ['countB', 'w'],
  0x10c: ['waitA', 'w'],
  0x10e: ['waitB', 'w'],
  0x132: ['loopA', 'r'],
  0x134: ['loopB', 'r'],
  0x14e: ['ground1', ''],
  0x158: ['ground0', ''],
  0x160: ['damage', 'w'],
  0x16a: ['damage0', ''],
  0x172: ['mode1', ''],
  0x17c: ['mode0', ''],
  0x184: ['touch', 'r'],
  0x194: ['touch0', ''],
  0x19c: ['touchOnce', ''],
  0x1a6: ['mode-1', ''],
  0x1b0: ['energy', 'w'],
  0x1ba: ['talk', 'r'],
  0x1ca: ['special', 'r'],
  0x1da: ['score', 'w'],
  0x1ea: ['chase', ''],
  0x232: ['gosubA', 'r'],
  0x234: ['gosubB', 'r'],
  0x246: ['returnA', ''],
  0x248: ['returnB', ''],
  0x254: ['spawn', 'wr'],
  0x2d2: ['object', 'r'],
  0x332: ['messageNear', 'r'],
  0x336: ['message', 'r'],
  0x36e: ['sound', 'bb'],
  0x396: ['kill', ''],
  0x398: ['vanish', ''],
  0x3a2: ['killed', ''],
  0x3a8: ['yield', '']
}

/** Commands after which the script does not go on to the next. */
const ENDS = new Set(['goto', 'returnA', 'returnB', 'kill', 'vanish'])

/** At most this many different frames are followed at any one command (frame steps inside loops) */
const FRAMES_AT_A_COMMAND = 32

interface Trigger { x: number, y: [number, number] }

interface Creature {
  kill: number
  x: number
  y: number
  w: number
  h: number
  damage: number
  mode: number
  energy: number
  flag: number
  script: number
  frame: number
  death: number
  touch: number
  field1a: number
  message: number
  field22: number
  special: number
  remove: Trigger[]
  removeAt: number
}

interface Group {
  triggers: Trigger[]
  slot: number
  colours: number[]
  creatures: Creature[]
}

/** The memory a place's creatures run in, from the end of the play program to the music player: the files of its
 * people and creatures (their tables, scripts and data) at their addresses */
const REGION: [number, number] = [0xa000, 0xeb7e]

/** Where the place's set-up patches the spawner: its table's address, its count less one, its kill flags' address
 * and the group header's length it steps by (the moveq at $5B0E) */
const SPAWNER_TABLE = 0x5b06
const SPAWNER_COUNT = 0x5b0b
const SPAWNER_KILLED = 0x5b7a
const SPAWNER_HEADER = 0x5b0f
const GROUP_HEADER = 0x1e
const CREATURE_BYTES = 0x3c
/** A slot's length: the slots are at $466 on */
const SLOT_BYTES = 0x7a
/** The place's mode ($2C8): negative, each group has a colour more and its creatures start two bytes on ($5B6C) */
const MODE = 0x2c8

/** A creature's definition (60 bytes), as the spawner ($5B04) and the command "spawn" copy it into a slot. */
function creature (m: Memory, a: number): Creature {
  return {
    kill: m.w(a),
    x: m.w(a + 2),
    y: m.w(a + 4),
    w: m.w(a + 6),
    h: m.w(a + 8),
    damage: m.b(a + 10),
    mode: m.sb(a + 11),
    energy: m.b(a + 12),
    flag: m.b(a + 13),
    script: m.l(a + 14),
    frame: m.l(a + 18),
    death: m.l(a + 22),
    touch: m.l(a + 26),
    field1a: m.l(a + 30),
    message: m.l(a + 34),
    field22: m.l(a + 38),
    special: m.l(a + 42),
    remove: [{ x: m.w(a + 46), y: [m.w(a + 48), m.w(a + 50)] }, { x: m.w(a + 52), y: [m.w(a + 54), m.w(a + 56)] }],
    removeAt: m.w(a + 58)
  }
}

/** A spawn command's definition (44 bytes, $60D6): as a group creature's up to its touch script, then its removal
 * points; the message and the scripts that follow in a group creature's are cleared. */
function spawned (m: Memory, a: number): Creature {
  const c = creature(m, a)
  return {
    ...c,
    field1a: 0,
    message: 0,
    field22: 0,
    special: 0,
    remove: [{ x: m.w(a + 30), y: [m.w(a + 32), m.w(a + 34)] }, { x: m.w(a + 36), y: [m.w(a + 38), m.w(a + 40)] }],
    removeAt: m.w(a + 42)
  }
}

/** The place's groups, read as the spawner reads them: the table, its count and the group header's length are
 * patched into the spawner by the place's set-up (the `lea` at $5B04, the `moveq`s at $5B0A and $5B0E). */
function groups (m: Memory): Group[] {
  const out: Group[] = []
  let a = m.l(SPAWNER_TABLE)
  const count = m.sb(SPAWNER_COUNT) + 1
  const nine = m.sb(MODE) < 0
  const first = GROUP_HEADER + (nine ? 2 : 0)
  for (let g = 0; g < count; g++) {
    const n = m.w(a + 0xc)
    if (n > 12) break
    out.push({
      triggers: [{ x: m.w(a), y: [m.w(a + 2), m.w(a + 4)] }, { x: m.w(a + 6), y: [m.w(a + 8), m.w(a + 0xa)] }],
      slot: m.l(a + 0xe),
      colours: Array.from({ length: nine ? 7 : 6 }, (_, i) => m.w(a + 0x12 + i * 2)),
      creatures: Array.from({ length: n }, (_, k) => creature(m, a + first + k * CREATURE_BYTES))
    })
    a += n * CREATURE_BYTES + m.b(SPAWNER_HEADER)
  }
  return out
}

/** One command at an address: its code and arguments (relative ones as the address they point to), and its length. */
function command (m: Memory, at: number): { code: number, name: string, args: number[], length: number } | null {
  const code = m.w(at)
  const c = COMMANDS[code]
  // A call to itself is no command: it is zeroed memory, where a script has ended without a word to say so
  if (!c || (code === 0 && m.w(at + 2) === 0)) return null
  const args: number[] = []
  let q = at + 2
  for (const kind of c[1]) {
    if (kind === 'w') { args.push(m.sw(q)); q += 2 }
    else if (kind === 'l') { args.push(m.l(q)); q += 4 }
    else if (kind === 'r') { args.push(at + m.sw(q)); q += 2 }
    else { args.push(m.b(q)); q += 1 }
  }
  return { code, name: c[0], args, length: q - at }
}

/** A frame's header, when it looks like one: width in bytes, height, foot. */
function header (m: Memory, f: number): { w: number, h: number, foot: number } | null {
  const w = m.w(f)
  const h = m.w(f + 2)
  return w > 0 && w <= 24 && h > 0 && h <= 200 && f >= 0x400 && f < 0x7fff0 ? { w, h, foot: m.sw(f + 4) } : null
}

/** Every command reachable from some scripts, and the frames they show. Each command is decoded once; the frames are
 * carried along the commands, at most FRAMES_AT_A_COMMAND different ones at each. A routine that sends another slot's
 * script on carries that slot's frames there (slots: the frames the creatures put in each slot start with). */
function explore (m: Memory, starts: Array<{ script: number, frame: number }>, slots: Map<number, Set<number>>): { scripts: Map<number, number[]>, frames: Set<number>, spawns: Map<number, Creature>, objects: Set<number> } {
  const scripts = new Map<number, number[]>()
  const spawns = new Map<number, Creature>()
  const unknown = new Set<string>()
  const frames = new Set<number>()
  const objects = new Set<number>()
  const carried = new Map<number, Set<number>>()
  const work: Array<[number, number]> = []
  const visit = (at: number, frame: number): void => {
    if (!at || at >= 0x80000) return
    let set = carried.get(at)
    if (!set) carried.set(at, set = new Set())
    if (set.has(frame) || set.size >= FRAMES_AT_A_COMMAND) return
    set.add(frame)
    work.push([at, frame])
  }
  for (const s of starts) {
    if (header(m, s.frame)) frames.add(s.frame)
    visit(s.script, s.frame)
  }
  while (work.length) {
    const [at, frame] = work.pop()!
    const c = command(m, at)
    if (!c) {
      if (m.w(at) < 0x400 && m.w(at) % 2 === 0) unknown.add('$' + m.w(at).toString(16) + ' at $' + at.toString(16))
      continue
    }
    scripts.set(at, [c.code, ...c.args])
    let next = frame
    if (c.name === 'frame') next = c.args[0]
    else if (c.name === 'frame+') next = (frame + c.args[0]) >>> 0
    if (next !== frame && header(m, next)) frames.add(next)
    else if (next !== frame) next = frame
    const targets: number[] = []
    if (['goto', 'loopA', 'loopB', 'gosubA', 'gosubB', 'touch'].includes(c.name)) targets.push(c.args[0])
    if (c.name === 'spawn') {
      const d = spawned(m, c.args[1])
      spawns.set(c.args[1], d)
      if (header(m, d.frame)) frames.add(d.frame)
      for (const s of [d.script, d.death, d.touch]) targets.push(s)
    }
    if (c.name === 'call') {
      for (const s of sends(m, c.args[0])) {
        targets.push(s.at)
        for (const f of slots.get(s.slot ?? -1) ?? []) visit(s.at, f)
      }
    }
    if (c.name === 'object') objects.add(c.args[0])
    for (const t of targets) visit(t, next)
    if (!ENDS.has(c.name)) visit(at + c.length, next)
  }
  if (unknown.size) console.log('  words that look like commands but are not known: ' + [...unknown].join(', '))
  return { scripts, frames, spawns, objects }
}

/** Where a routine (68000 code) may send a creature's script, or another's: the addresses it puts into A2 (lea
 * $xxxxxxxx or lea d16(PC)), into a script field of the creature's (+$0C, +$14, +$76) or of a slot (move.l #, $xxxx:
 * with the slot's address). Looked for in the routine's first ROUTINE_BYTES. */
function sends (m: Memory, routine: number): Array<{ at: number, slot?: number }> {
  const out: Array<{ at: number, slot?: number }> = []
  for (let a = routine; a < routine + ROUTINE_BYTES; a += 2) {
    const op = m.w(a)
    if (op === 0x45f9) out.push({ at: m.l(a + 2) })
    else if (op === 0x45fa) out.push({ at: a + 2 + m.sw(a + 2) })
    else if (op === 0x2d7c && [0xc, 0x14, 0x76].includes(m.w(a + 6))) out.push({ at: m.l(a + 2) })
    else if (op === 0x21fc && (m.w(a + 6) - 0x466) % 0x7a === 0xc) out.push({ at: m.l(a + 2), slot: m.w(a + 6) - 0xc })
  }
  return out.filter((t) => t.at >= REGION[0] && t.at < REGION[1] && command(m, t.at) !== null)
}

/** How much of a routine is looked through for where it sends scripts */
const ROUTINE_BYTES = 0x80

/** A frame's pixels: playfield 2's colour numbers (8 to 15) where its mask is set, else 0. */
function pixels (m: Memory, f: number, raw?: [number, number]): { w: number, h: number, data: Uint8Array } {
  const { w, h } = raw ? { w: raw[0] / 8, h: raw[1] } : header(m, f)!
  const plane = w * h
  const at = raw ? f : f + 6
  const data = new Uint8Array(w * 8 * h)
  for (let y = 0; y < h; y++) {
    for (let bx = 0; bx < w; bx++) {
      const o = y * w + bx
      const p0 = m.b(at + o)
      const p1 = m.b(at + plane + o)
      const p2 = m.b(at + 2 * plane + o)
      const mask = m.b(at + 3 * plane + o)
      for (let bit = 0; bit < 8; bit++) {
        const s = 7 - bit
        if (!((mask >> s) & 1)) continue
        data[y * w * 8 + bx * 8 + bit] = 8 + ((p0 >> s) & 1) + 2 * ((p1 >> s) & 1) + 4 * ((p2 >> s) & 1)
      }
    }
  }
  return { w: w * 8, h, data }
}

/** The frames packed in rows of a picture this wide: the picture and each frame's place in it. */
function pack (m: Memory, frames: number[], raw: Record<number, [number, number]>, width = 512): { png: Uint8Array, places: Record<string, { x: number, y: number, w: number, h: number, foot: number }> } {
  const pictures = frames.map((f) => ({ f, ...pixels(m, f, raw[f]), foot: raw[f] ? 0 : header(m, f)!.foot }))
  const places: Record<string, { x: number, y: number, w: number, h: number, foot: number }> = {}
  let x = 0
  let y = 0
  let row = 0
  for (const p of pictures) {
    if (x + p.w > width) { x = 0; y += row; row = 0 }
    places['$' + p.f.toString(16)] = { x, y, w: p.w, h: p.h, foot: p.foot }
    x += p.w
    row = Math.max(row, p.h)
  }
  const height = Math.max(1, y + row)
  const data = new Uint8Array(width * height)
  for (const p of pictures) {
    const at = places['$' + p.f.toString(16)]
    for (let r = 0; r < p.h; r++) data.set(p.data.subarray(r * p.w, (r + 1) * p.w), (at.y + r) * width + at.x)
  }
  // A grey ramp for a look at the picture; the game shows it through the place's colours
  const palette = new Array(16 * 3).fill(0).map((_, i) => Math.floor(i / 3) >= 8 ? (Math.floor(i / 3) - 7) * 30 : 0)
  const png = PNG.encode({ width, height, data, palette, transparency: 0 }, (b: Uint8Array) => new Uint8Array(zlib.deflateSync(b)))
  return { png, places }
}

/** A 12-bit colour as [r, g, b] of 0 to 15. */
const rgb = (c: number): number[] => [(c >> 8) & 15, (c >> 4) & 15, c & 15]

/** The place's groups and frames as the game reads them: named, in decimal, the scripts' addresses kept under
 * `legacy` for the kinds not yet written again. */
function named (place: string, gs: Group[], frames: Record<string, { x: number, y: number, w: number, h: number, foot: number }>, spawns: Map<number, Creature>, objects: Set<number>): unknown {
  const names = NAMES[place] ?? { kinds: {}, frames: {} }
  const frameNames = new Map<number, string>()
  const out: Record<string, unknown> = {}
  Object.entries(frames).forEach(([key, f], i) => {
    const address = parseInt(key.slice(1), 16)
    const name = names.frames[address] ?? 'frame-' + i
    frameNames.set(address, name)
    out[name] = { ...f, address }
  })
  const kinds = new Map<number, string>()
  const kind = (script: number): string => {
    let k = kinds.get(script)
    if (!k) {
      k = names.kinds[script] ?? 'creature-' + kinds.size
      kinds.set(script, k)
    }
    return k
  }
  const definition = (c: Creature): unknown => ({
    kind: kind(c.script),
    kill: c.kill,
    x: signed(c.x),
    y: signed(c.y),
    width: c.w * 8,
    height: c.h,
    damage: c.damage,
    mode: c.mode,
    energy: c.energy,
    drawn: c.flag,
    frame: frameNames.get(c.frame) ?? null,
    box: [c.field1a >>> 16, c.field1a & 0xffff],
    remove: c.remove,
    removeAt: c.removeAt,
    legacy: { script: c.script, death: c.death, touch: c.touch === 0xffffffff ? -1 : c.touch, frame: c.frame, message: c.message, talk: c.field22, offers: c.special }
  })
  const groups = gs.map((g) => ({
    triggers: g.triggers,
    slot: (g.slot - 0x466) / SLOT_BYTES,
    colours: g.colours.map(rgb),
    creatures: g.creatures.map(definition)
  }))
  const spawnNames: Record<string, unknown> = {}
  let n = 0
  for (const [at, c] of [...spawns].sort((a, b) => a[0] - b[0])) spawnNames[names.spawns?.[at] ?? 'spawn-' + n++] = definition(c)
  const things: Record<string, number> = {}
  n = 0
  for (const at of [...objects].sort((a, b) => a - b)) things[names.things?.[at] ?? 'thing-' + n++] = at
  return { frames: out, groups, spawns: spawnNames, things }
}

/** A word as a signed number. */
const signed = (v: number): number => (v << 16) >> 16

function main (): void {
  const out: { commands: Record<string, [string, string]>, places: Record<string, unknown> } = {
    commands: Object.fromEntries(Object.entries(COMMANDS).map(([k, v]) => ['$' + Number(k).toString(16), v])),
    places: {}
  }
  fs.mkdirSync(path.join(DATA, 'creatures'), { recursive: true })
  for (const [place, state] of Object.entries(PLACES)) {
    const file = path.join(GAME, 'build', 'states', state + '.state')
    if (!fs.existsSync(file)) { console.log(place + ': no state ' + state); continue }
    const m = Memory.fromState(file)
    const gs = groups(m)
    // Scripts are in the place's files; a definition giving one elsewhere is no creature (the pit reads the plains'
    // table with its creatures two bytes on, and only its last group is right so)
    const starts = gs.flatMap((g) => g.creatures.flatMap((c) => [c.script, c.death, c.touch].map((script) => ({ script, frame: c.frame })))).filter((s) => s.script >= REGION[0] && s.script < REGION[1])
    // The frames each slot's creatures start with, for the routines that send another slot's script on
    const slots = new Map<number, Set<number>>()
    for (const g of gs) {
      g.creatures.forEach((c, k) => {
        const at = g.slot + k * SLOT_BYTES
        if (!slots.has(at)) slots.set(at, new Set())
        if (header(m, c.frame)) slots.get(at)!.add(c.frame)
      })
    }
    const { scripts, frames, spawns, objects } = explore(m, starts, slots)
    // The frames named that the scripts do not reach (the routines set them): those with a header, and the raw ones
    // whose size the names give
    const names = NAMES[place]
    const raw = names?.raw ?? {}
    for (const a of Object.keys(names?.frames ?? {}).map(Number)) {
      if (!frames.has(a) && (raw[a] || header(m, a))) frames.add(a)
    }
    const sorted = [...frames].sort((a, b) => a - b)
    const { png, places } = pack(m, sorted, raw)
    fs.writeFileSync(path.join(DATA, 'creatures', place + '.png'), png)
    fs.writeFileSync(path.join(DATA, 'creatures', place + '.bin'), m.bytes.subarray(REGION[0], REGION[1]))
    fs.writeFileSync(path.join(DATA, 'creatures', place + '.json'), JSON.stringify(named(place, gs, places, spawns, objects)))
    out.places[place] = {
      killed: m.w(SPAWNER_KILLED),
      region: REGION,
      routines: [...new Set([...scripts.values()].filter((c) => c[0] === 0).map((c) => c[1]))].sort((a, b) => a - b),
      objects: [...objects].sort((a, b) => a - b)
    }
    console.log(place + ': ' + gs.length + ' groups, ' + gs.reduce((n, g) => n + g.creatures.length, 0) + ' creatures, ' + scripts.size + ' commands, ' + spawns.size + ' spawned, ' + sorted.length + ' frames')
  }
  fs.writeFileSync(path.join(DATA, 'creatures.json'), JSON.stringify(out))
}

main()
