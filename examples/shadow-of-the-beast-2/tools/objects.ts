// Shadow of the Beast II's sprite object: the one thing drawn as sprites 6 and 7 (the things lying about to be picked
// up, and some creatures), what each place and the game itself puts in the world, the scripts it runs and the
// pictures it shows, read from the game's memory in each place (the save states of the Amiga kit's emulator,
// build/states/; notes/objects.md has the rules).
//
// The object's spawner ($6A70) looks through the place's table (its address patched into the `lea` at $6A78, its count
// less one into the `moveq` at $6A80, its kill flags' address into the `lea`s at $6AD6 and $6C9C) and then the place's
// part of the game's own (the table of items at $44680, entry n at $44680 + (n - 1) x $40: its first entry patched into
// the `lea` at $6ABE, its count less one into the `moveq` at $6AC6; kill flags from $B9C): entries of $40 bytes,
// each two camera triggers and the object's definition. Its scripts are word commands of
// its own interpreter ($6B42: a command's word is the distance from $6B42 to its handler). A frame is sprite data: an
// item's two attached sprites (16 colours, one 16 pixels wide), anything else's two sprites side by side after a word
// (3 colours each, 32 pixels wide), as many lines as the object's height.
//
// Writes:
//
//   data/objects/<place>.png     the frames of the place's objects and the game's, packed in rows: colour numbers of
//                                the screen (an item's 16 to 31, anything else's 29 to 31 for each half; 0 clear)
//   data/objects/common.bin      the memory of the game's own tables, from common[0] to common[1] (file 62's tables,
//                                the item definitions, the mace, files 61 and 57), the same in every place
//   data/missiles.png, data/missiles.json   the thrown weapons' pictures (file 59's sprites, after the mace): one
//                                sprite each, 16 wide, colour numbers 1 to 3; { frames: { <address>: { x, y, w, h } } }
//   data/start.bin               the play's starting variables, put at $2A8 by a new game (file 53, as tools/files.py
//                                unpacks it into build/files/): the hero's energy, the panel's slots, the camera
//   data/objects/<place>.json    the place's things as the game spawns them, in decimal, named (tools/thing-names.ts):
//                                { entries, game, started, priorities }
//     entries  [{ name, kill, triggers, x, y, height, damage, guard, item, pickup, remove, removeAt, colours, legacy }]:
//              the place's table; each spawns when the camera's x is a trigger's and its y within its range (both
//              ends included), unless its kill flag (the place's) is set; guard is the weapon that cannot hit it (-1
//              none); item is its item number (pickup true) or its energy; colours are 29, 30, 31, 20, 24, 28 as
//              [r, g, b]; legacy the addresses of its script, its frame and its death script
//     game     the same for the place's part of the game's own table (the items lying about, named by item), whose
//              kill flags are the game's by entry number
//     started  { <name>: { entry, ...a definition } }: the definitions the place's creatures start, by the names in
//              data/creatures/<place>.json (entry is the game's entry number it counts as)
//   data/items.json              { items: [{ number, name, frame, colours }] }: the items' definitions (what an item
//                                put down looks like: its frame's address, its colours)
//   data/objects.json            { commands, common, places }:
//     commands   { <code>: [name, args] }: the object's script language, as data/creatures.json's
//     common     [first, end): the memory in common.bin
//     places     { <place>: { table, count, flags, game, routines, priorities, frames } }:
//       table, count   the address of the place's object table and how many entries it has
//       flags    the address of the place's objects' kill flags (an entry's flag n is the byte at flags + n)
//       game     [first, count]: the place's part of the game's own table, its first entry's address and how many
//       routines the addresses of the 68000 routines its objects' scripts call
//       priorities  BPLCON2 for the screen's rows 72 to 128 and 129 to 191 as the place sets them (the sprites and the
//                playfields in front of each other)
//       frames   { "<address>/<height>/<kind>": { x, y, w, h } }: each frame's place in the place's picture, by the
//                frame's address, the height it is shown at and its kind ("item" or "pair")
//       heights  { "<address>": height }: the height each frame the commands frame and frame+ step to gives the
//                object (its first word; the frames are in memory the remake does not keep)
//
// The objects the creatures start (their command object, $6154) are read from data/creatures.json's lists of their
// definitions (tools/creatures.ts writes it), so that tool runs first.
//
//   npx tsx tools/objects.ts

import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import PNG from '../../../lib/PNG.ts'
import { Memory } from './memory.ts'
import { ITEM_NAMES, NAMES } from './thing-names.ts'

const GAME = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const DATA = path.join(GAME, 'data')

/** Each place and the save state that holds its memory (as tools/creatures.ts). */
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

/** The object's script language: each command's code, name and arguments (as tools/creatures.ts's). */
export const COMMANDS: Record<number, [string, string]> = {
  0x000: ['call', 'r'],
  0x00c: ['move', 'ww'],
  0x018: ['frame+', 'w'],
  0x02a: ['frame', 'l'],
  0x038: ['height', 'w'],
  0x03e: ['goto', 'r'],
  0x046: ['count', 'w'],
  0x048: ['count2', 'w'],
  0x052: ['wait', 'w'],
  0x054: ['wait2', 'w'],
  0x078: ['loop', 'r'],
  0x07a: ['loop2', 'r'],
  0x094: ['harmless', ''],
  0x09e: ['harmful', ''],
  0x0a6: ['damage', 'w'],
  0x0b0: ['damage0', ''],
  0x0b8: ['chase', ''],
  0x0f8: ['gosub', 'r'],
  0x10c: ['return', ''],
  0x11a: ['message', 'r'],
  0x144: ['sound', 'bb'],
  0x15a: ['kill', ''],
  0x16a: ['vanish', ''],
  0x17a: ['yield', '']
}

const ENDS = new Set(['goto', 'return', 'kill', 'vanish'])

/** The object's spawner's patches: the place's table and count less one */
const OBJECT_TABLE = 0x6a7a
const OBJECT_COUNT = 0x6a81
const OBJECT_FLAGS = 0x6ad8
/** Where the place's part of the game's own table is patched in: its first entry, and its count less one */
const GAME_TABLE = 0x6ac0
const GAME_COUNT = 0x6ac7
const ENTRY = 0x40
/** The copper's two moves of BPLCON2 the places set (rows 72 to 128, 129 to 191), in the copper list at $C22 */
const PRIORITIES = [0xdb8, 0xe6c]
/** The memory of the game's own tables, written as common.bin */
const COMMON: [number, number] = [0x42000, 0x46b00]
/** The thrown weapons' sprites: the first frame's address, the step to the next, how many, their height (item 2's
 * flying right, left and bursting; item 16's; item 14's, right and left) */
const MISSILES: Array<[number, number, number, number]> = [
  [0x42110, 0x48, 25, 16],
  [0x42c38, 0xac, 7, 41],
  [0x430ec, 0x2c, 4, 9],
  [0x4319c, 0x2c, 4, 9]
]

/** At most this many different frames and heights are followed at any one command */
const FRAMES_AT_A_COMMAND = 32
/** The most lines an object is shown on */
const MOST_HEIGHT = 160

interface Shown { frame: number, height: number, item: boolean }

function command (m: Memory, at: number): { name: string, args: number[], length: number } | null {
  const code = m.w(at)
  const c = COMMANDS[code]
  if (!c || (code === 0 && m.w(at + 2) === 0)) return null
  const args: number[] = []
  let q = at + 2
  for (const kind of c[1]) {
    if (kind === 'w') { args.push(m.sw(q)); q += 2 }
    else if (kind === 'l') { args.push(m.l(q)); q += 4 }
    else if (kind === 'r') { args.push(at + m.sw(q)); q += 2 }
    else { args.push(m.b(q)); q += 1 }
  }
  return { name: c[0], args, length: q - at }
}

/** Every frame an object's script shows: each command decoded once, the frame and height carried along. */
function explore (m: Memory, starts: Array<{ script: number, frame: number, height: number, item: boolean }>): { shown: Shown[], routines: number[], heights: Record<string, number> } {
  const shown = new Map<string, Shown>()
  const heights: Record<string, number> = {}
  const routines = new Set<number>()
  const carried = new Map<number, Set<string>>()
  const work: Array<[number, number, number, boolean]> = []
  const visit = (at: number, frame: number, height: number, item: boolean): void => {
    if (!at || at >= 0x80000) return
    const key = frame + '/' + height
    let set = carried.get(at)
    if (!set) carried.set(at, set = new Set())
    if (set.has(key) || set.size >= FRAMES_AT_A_COMMAND) return
    set.add(key)
    work.push([at, frame, height, item])
  }
  const show = (frame: number, height: number, item: boolean): void => {
    if (frame >= 0x400 && frame < 0x7fff0 && height > 0 && height <= MOST_HEIGHT) shown.set(frame + '/' + height + '/' + item, { frame, height, item })
  }
  for (const s of starts) {
    show(s.frame, s.height, s.item)
    visit(s.script, s.frame, s.height, s.item)
  }
  while (work.length) {
    let [at, frame, height, item] = work.pop()!
    const c = command(m, at)
    if (!c) continue
    if (c.name === 'frame' || c.name === 'frame+') {
      frame = c.name === 'frame' ? c.args[0] : (frame + c.args[0]) >>> 0
      height = m.w(frame)
      // A frame gives the object its height: one that gives none or more than a screen is past the frames the
      // script steps through (it counts, the decoding does not)
      if (height <= 0 || height > MOST_HEIGHT) continue
      heights['$' + frame.toString(16)] = height
    } else if (c.name === 'height') height = c.args[0]
    if (c.name === 'yield' || c.name === 'wait' || c.name === 'wait2') show(frame, height, item)
    if (c.name === 'call') routines.add(c.args[0])
    if (['goto', 'loop', 'loop2', 'gosub'].includes(c.name)) visit(c.args[0], frame, height, item)
    if (!ENDS.has(c.name)) visit(at + c.length, frame, height, item)
  }
  return { shown: [...shown.values()], routines: [...routines].sort((a, b) => a - b), heights }
}

/** A table's entries as script starts: each entry's definition from +$E (x, y, height, damage, flag, script, frame,
 * ..., its item word at +$22). */
function entries (m: Memory, table: number, count: number): Array<{ script: number, frame: number, height: number, item: boolean }> {
  const out = []
  for (let k = 0; k < count; k++) {
    const e = table + k * ENTRY
    out.push({ script: m.l(e + 0x16), frame: m.l(e + 0x1a), height: m.w(e + 0x12), item: m.b(e + 0x23) !== 0 })
  }
  return out
}

/** The definitions the creatures' command object starts as script starts: each the entry's number, x and y, then a
 * definition laid out as a table entry's from +$12 (height, damage, flag, script, frame, ..., its item word at +$14). */
function started (m: Memory, definitions: number[]): Array<{ script: number, frame: number, height: number, item: boolean }> {
  return definitions.map((d) => ({ script: m.l(d + 0xa), frame: m.l(d + 0xe), height: m.w(d + 6), item: m.b(d + 0x17) !== 0 }))
}

/** A hardware sprite's lines of colour numbers 0 to 3 from its two data words a line. */
function spriteLines (m: Memory, at: number, h: number): number[][] {
  const lines = []
  for (let y = 0; y < h; y++) {
    const a = m.w(at + y * 4)
    const b = m.w(at + y * 4 + 2)
    lines.push(Array.from({ length: 16 }, (_, x) => ((a >> (15 - x)) & 1) | (((b >> (15 - x)) & 1) << 1)))
  }
  return lines
}

/** A frame's pixels, as $4324C makes the sprites of it: an item's attached pair (16 colours from 16), anything
 * else's pair side by side after a word (colours 29 to 31). */
function pixels (m: Memory, s: Shown): { w: number, h: number, data: Uint8Array } {
  const first = s.item ? s.frame : s.frame + 2
  const second = first + s.height * 4 + 8
  const a = spriteLines(m, first + 4, s.height)
  const b = spriteLines(m, second + 4, s.height)
  const w = s.item ? 16 : 32
  const data = new Uint8Array(w * s.height)
  for (let y = 0; y < s.height; y++) {
    for (let x = 0; x < 16; x++) {
      if (s.item) {
        const v = a[y][x] | (b[y][x] << 2)
        data[y * w + x] = v ? 16 + v : 0
      } else {
        data[y * w + x] = a[y][x] ? 28 + a[y][x] : 0
        data[y * w + 16 + x] = b[y][x] ? 28 + b[y][x] : 0
      }
    }
  }
  return { w, h: s.height, data }
}

function pack (m: Memory, shown: Shown[], width = 256): { png: Uint8Array, places: Record<string, { x: number, y: number, w: number, h: number }> } {
  const pictures = shown.map((s) => ({ key: '$' + s.frame.toString(16) + '/' + s.height + '/' + (s.item ? 'item' : 'pair'), ...pixels(m, s) }))
  const places: Record<string, { x: number, y: number, w: number, h: number }> = {}
  let x = 0
  let y = 0
  let row = 0
  for (const p of pictures) {
    if (x + p.w > width) { x = 0; y += row; row = 0 }
    places[p.key] = { x, y, w: p.w, h: p.h }
    x += p.w
    row = Math.max(row, p.h)
  }
  const height = Math.max(1, y + row)
  const data = new Uint8Array(width * height)
  for (const p of pictures) {
    const at = places[p.key]
    for (let r = 0; r < p.h; r++) data.set(p.data.subarray(r * p.w, (r + 1) * p.w), (at.y + r) * width + at.x)
  }
  // A grey ramp for a look at the picture; the game shows it through the screen's colours
  const palette = new Array(32 * 3).fill(0).map((_, i) => Math.floor(i / 3) >= 16 ? (Math.floor(i / 3) - 15) * 15 : 0)
  return { png: PNG.encode({ width, height, data, palette, transparency: 0 }, (b: Uint8Array) => new Uint8Array(zlib.deflateSync(b))), places }
}

/** The thrown weapons' pictures, one sprite each, packed in a row by address. */
function missiles (m: Memory): void {
  const frames: Record<string, { x: number, y: number, w: number, h: number }> = {}
  const pictures: Array<{ at: number, lines: number[][] }> = []
  for (const [first, step, count, h] of MISSILES) {
    for (let k = 0; k < count; k++) pictures.push({ at: first + k * step, lines: spriteLines(m, first + k * step + 4, h) })
  }
  const width = pictures.length * 16
  const height = Math.max(...pictures.map((p) => p.lines.length))
  const data = new Uint8Array(width * height)
  pictures.forEach((p, i) => {
    frames['$' + p.at.toString(16)] = { x: i * 16, y: 0, w: 16, h: p.lines.length }
    p.lines.forEach((line, y) => line.forEach((v, x) => { data[y * width + i * 16 + x] = v }))
  })
  const palette = [0, 0, 0, 0x55, 0x55, 0x55, 0xaa, 0xaa, 0xaa, 0xff, 0xff, 0xff]
  fs.writeFileSync(path.join(DATA, 'missiles.png'), PNG.encode({ width, height, data, palette, transparency: 0 }, (b: Uint8Array) => new Uint8Array(zlib.deflateSync(b))))
  fs.writeFileSync(path.join(DATA, 'missiles.json'), JSON.stringify({ frames }))
}

/** A 12-bit colour as [r, g, b] of 0 to 15. */
const rgb = (c: number): number[] => [(c >> 8) & 15, (c >> 4) & 15, c & 15]
/** A word as a signed number. */
const signed = (v: number): number => (v << 16) >> 16

/** The items' definitions ($44B80, $12 bytes each: the frame, the item word, the colours), by number. */
const ITEMS = 0x44b80
const ITEM_BYTES = 0x12
const ITEM_COUNT = 20

/** A thing's definition as a table entry holds it from its +$E, or a creature's command object from its +2: where
 * it is, its height, the damage it does, the weapon that cannot hit it (-1 none), its item or its energy, whether
 * it is picked up, where it is removed, its colours (29, 30, 31, 20, 24, 28), and the addresses its scripts run at. */
function definition (m: Memory, d: number): unknown {
  return {
    x: signed(m.w(d)),
    y: signed(m.w(d + 2)),
    height: m.w(d + 4),
    damage: m.b(d + 6),
    guard: m.sb(d + 7),
    item: m.b(d + 0x14),
    pickup: m.b(d + 0x15) !== 0,
    remove: [{ x: m.w(d + 0x18), y: [m.w(d + 0x1a), m.w(d + 0x1c)] }, { x: m.w(d + 0x1e), y: [m.w(d + 0x20), m.w(d + 0x22)] }],
    removeAt: m.w(d + 0x24),
    colours: [0, 1, 2, 3, 4, 5].map((i) => rgb(m.w(d + 0x26 + i * 2))),
    legacy: { script: m.l(d + 8), frame: m.l(d + 0xc), death: m.l(d + 0x10) }
  }
}

/** A table's entries, named: its kill flag's number, its camera triggers, and its definition. */
function named (m: Memory, table: number, count: number, names: Record<number, string>, placeholder: (k: number, kill: number) => string): unknown[] {
  return Array.from({ length: count }, (_, k) => {
    const e = table + k * ENTRY
    const kill = m.w(e)
    return {
      name: names[k] ?? placeholder(k, kill),
      kill,
      triggers: [{ x: m.w(e + 2), y: [signed(m.w(e + 4)), signed(m.w(e + 6))] }, { x: m.w(e + 8), y: [signed(m.w(e + 0xa)), signed(m.w(e + 0xc))] }],
      ...(definition(m, e + 0xe) as object)
    }
  })
}

/** The definitions the place's creatures start, by their names in data/creatures/<place>.json. */
function startedNamed (m: Memory, things: Record<string, number>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [name, d] of Object.entries(things)) out[name] = { entry: m.w(d), ...(definition(m, d + 2) as object) }
  return out
}

/** The items by number: their names, frames (addresses) and colours. */
function items (m: Memory): unknown[] {
  return Array.from({ length: ITEM_COUNT }, (_, i) => {
    const a = ITEMS + i * ITEM_BYTES
    return { number: i + 1, name: ITEM_NAMES[i + 1] ?? 'item-' + (i + 1), frame: m.l(a), colours: [0, 1, 2, 3, 4, 5].map((k) => rgb(m.w(a + 6 + k * 2))) }
  })
}

function main (): void {
  const out: { commands: Record<string, [string, string]>, common: [number, number], places: Record<string, unknown> } = {
    commands: Object.fromEntries(Object.entries(COMMANDS).map(([k, v]) => ['$' + Number(k).toString(16), v])),
    common: COMMON,
    places: {}
  }
  fs.mkdirSync(path.join(DATA, 'objects'), { recursive: true })
  let common: Uint8Array | null = null
  const creatures = JSON.parse(fs.readFileSync(path.join(DATA, 'creatures.json'), 'utf8')) as { places: Record<string, { objects?: number[] }> }
  for (const [place, state] of Object.entries(PLACES)) {
    const m = Memory.fromState(path.join(GAME, 'build', 'states', state + '.state'))
    if (!common) common = m.bytes.slice(COMMON[0], COMMON[1])
    const table = m.l(OBJECT_TABLE)
    const count = m.sb(OBJECT_COUNT) + 1
    const game = [m.l(GAME_TABLE), m.sb(GAME_COUNT) + 1]
    const { shown, routines, heights } = explore(m, [...entries(m, table, count), ...entries(m, game[0], game[1]), ...started(m, creatures.places[place]?.objects ?? [])])
    const { png, places } = pack(m, shown)
    fs.writeFileSync(path.join(DATA, 'objects', place + '.png'), png)
    out.places[place] = { table, count, flags: m.w(OBJECT_FLAGS), game, routines, priorities: PRIORITIES.map((a) => m.w(a)), frames: places, heights }
    const things = (JSON.parse(fs.readFileSync(path.join(DATA, 'creatures', place + '.json'), 'utf8')) as { things: Record<string, number> }).things
    const first = (game[0] - 0x44680) / ENTRY + 1
    fs.writeFileSync(path.join(DATA, 'objects', place + '.json'), JSON.stringify({
      entries: named(m, table, count, NAMES[place]?.entries ?? {}, (k) => 'thing-' + k),
      game: named(m, game[0], game[1], {}, (k) => ITEM_NAMES[first + k] ?? 'item-' + (first + k)),
      started: startedNamed(m, things),
      priorities: PRIORITIES.map((a) => m.w(a))
    }))
    if (place === 'karamoon') fs.writeFileSync(path.join(DATA, 'items.json'), JSON.stringify({ items: items(m) }))
    console.log(place + ': table $' + table.toString(16) + ', ' + count + ' entries, ' + shown.length + ' frames, routines ' + routines.map((r) => '$' + r.toString(16)).join(' '))
  }
  fs.writeFileSync(path.join(DATA, 'objects', 'common.bin'), common!)
  fs.copyFileSync(path.join(GAME, 'build', 'files', '53.unpacked.bin'), path.join(DATA, 'start.bin'))
  missiles(Memory.fromState(path.join(GAME, 'build', 'states', PLACES.karamoon + '.state')))
  fs.writeFileSync(path.join(DATA, 'objects.json'), JSON.stringify(out))
}

main()
