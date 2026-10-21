// The original's data the game reads, decoded from the title snapshot's memory into remake/data/tables.json, so the
// game reads no memory: its small tables (each to the next named place, more than the game asks for), the robot
// classes, the weapons' shot table and shot places, the sine table, the database's picture and word list, the script
// globals the scripts name, and the things the scripts and records name by place, found where they name them: the
// contact boxes (the box table's every entry), the clip boxes (the makers' lists' clips), the bar frames (the bar
// frame table's), the animation lists (the scripts' animation operations, the parents' animation tables, and the
// lists their jumps go on in; written by the names names.json gives them, their entries in order, a jump by the name
// of the list it goes on in; one with no name is reached by nothing the game plays and is left out), the furniture
// groups' overlay places, and the palettes (the start's, the fade's and the script globals'); and the texts by name
// into remake/data/texts.json.
//
//   node tools/export/data.mjs
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Memory } from '../original/Memory.js'
import { Names } from '../../remake/src/Names.js'
import { Operation } from '../original/Operation.js'
import { OriginalState } from '../original/OriginalState.js'
import { LiftedRegions } from '../original/LiftedRegions.js'
import { TextReader } from '../../remake/src/TextReader.js'
import { ShipRecordReader } from '../original/ShipRecordReader.js'
import { OriginalTexts } from '../original/OriginalTexts.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const data = (file) => fs.readFileSync(path.join(root, 'remake/data', file))
const names = new Names(JSON.parse(data('names.json')))
const m = new Memory({ chip: data('start/chip.bin'), slow: data('start/slow.bin') })
const scripts = JSON.parse(data('scripts.json'))
const hex = (n) => n.toString(16)
const places = Object.entries(names.places).map(([k, v]) => [v, k]).sort((a, b) => a[0] - b[0])
// A named table's extent: to the next named place, at most `most` places
const extent = (name, most = 0x1000) => {
  const at = names.at(name)
  const next = places.find(([v]) => v > at)
  return Math.min(next ? next[0] - at : most, most)
}
// The tables' entry kinds, by size in bits and whether signed
const READ = { u8: (a) => m.byte(a), s8: (a) => m.sbyte(a), u16: (a) => m.word(a), s16: (a) => m.sword(a), u32: (a) => m.long(a) }
const SIZE = { u8: 1, s8: 1, u16: 2, s16: 2, u32: 4 }
const table = (at, kind, count) => Array.from({ length: count }, (_, i) => READ[kind](at + i * SIZE[kind]))

// The small tables, by name
const TABLES = {
  mapColours: 'u8',
  barFrames: 'u32',
  messageTexts: 'u32',
  entryLetterXs: 'u8',
  entryWaits: 'u16',
  deckObjectScripts: 'u32',
  alertColours: 'u16',
  robotPictures: 'u32',
  shotKinds: 'u32',
  textStrings: 'u16',
  robotDescriptions: 'u32'
}
const tables = {}
for (const [name, kind] of Object.entries(TABLES)) tables[name] = { kind, entries: table(names.at(name), kind, Math.floor(extent(name) / SIZE[kind])) }

// The robot classes: records of the class layout, as many as the 001's to the last with a number
const CLASS = 0x2e
const classFields = names.records.class
const BYTES = ['frameAdd', 'frameShift', 'aimOffset', 'drain']
const LONGS = ['body', 'shotPlaces']
const classes = []
for (let at = names.at('robotClasses'); ; at += CLASS) {
  const v = {}
  for (const [name, o] of Object.entries(classFields)) v[name] = BYTES.includes(name) ? m.byte(at + o) : LONGS.includes(name) ? m.long(at + o) : m.word(at + o)
  // The table runs on into other data: a class has a body script or none, a box, and a number in BCD
  if (classes.length && (v.number === 0 || v.number > 0x999 || (v.body && v.body < 0x1000))) break
  classes.push(v)
}
const DIRECTIONS = 8
const shotPlaces = {}
for (const c of classes) if (c.shotPlaces) shotPlaces[hex(c.shotPlaces)] = Array.from({ length: DIRECTIONS }, (_, d) => [m.word(c.shotPlaces + d * 4), m.word(c.shotPlaces + d * 4 + 2)])

// The sines: a turn of 256 angles and a quarter more (the cosines read on)
const sines = table(names.at('sines'), 's16', 256 + 64)

// The database's picture: its boxes (to a negative place), then its two frames
const database = { boxes: [], frames: [] }
let at = names.at('databaseBoxes')
for (; m.sword(at) >= 0; at += 6) database.boxes.push({ x: m.word(at), y: m.word(at + 2), step: m.word(at + 4) })
at += 2
for (let k = 0; k < 2; k++, at += 6) database.frames.push({ x: m.sword(at), y: m.sword(at + 2), depth: m.sword(at + 4) })
// Its words: a table of offsets (as many as the first offset's place leaves room for), each to letters ended by 0
const wordsAt = names.at('databaseWords')
const words = []
for (let n = 0; n < m.word(wordsAt) / 2; n++) {
  const w = []
  for (let p = wordsAt + m.word(wordsAt + n * 2); m.byte(p); p++) w.push(m.byte(p))
  words.push(w)
}

// The instructions, decoded enough to find what they name
const instructions = Object.entries(scripts.instructions).map(([a, [head, x, y, z]]) => ({ at: parseInt(a, 16), head, name: Operation.name((head & 0x3fc) >> 2), a: x, b: y, c: z }))
const lists = Object.entries(scripts.lists).map(([a, l]) => ({ at: parseInt(a, 16), sets: l.slice(0, -1) }))
const s16 = (v) => (v << 16) >> 16

// The script globals the scripts name (their palette and text operations), but the ones the concepts hold
const globals = {}
const globalsAt = names.at('globals')
for (const i of instructions) {
  if (i.name !== 'palette' && i.name !== 'globalText') continue
  const a = globalsAt + i.a
  if (!LiftedRegions.overlaps(a, a + 4)) globals[i.a] = m.long(a)
}

// Contact boxes: the box table's every entry of four words
const boxes = {}
const boxesAt = names.at('boxes')
for (let k = 0; k + 8 <= extent('boxes'); k += 8) {
  const b = boxesAt + k
  boxes[hex(b)] = { across: m.word(b), acrossCount: m.word(b + 2), down: m.word(b + 4), downCount: m.word(b + 6) }
}

// Clip boxes: the clips the makers' lists set
const clips = {}
for (const l of lists) for (const [offset, value] of l.sets) if (offset === names.fields.clip && value) clips[hex(value)] = { top: m.sword(value), barTop: m.sword(value + 2), bottom: m.sword(value + 4), left: m.sword(value + 6), right: m.sword(value + 12) }

// Bar frames: each the bar frame table names
const barFrames = {}
for (const f of tables.barFrames.entries) {
  if (!f || f < 0x1000 || f >= 0x80000) continue
  const last = m.word(f)
  if (last > 0x100) continue
  barFrames[hex(f)] = { last, down: m.word(f + 2), colours: table(f + 4, 'u16', last + 1) }
}

// Animation lists: an entry a word, a frame from 0, else a command (restart, jump with its offset, stop)
const animations = {}
const animate = (list) => {
  if (animations[hex(list)]) return
  const entries = []
  animations[hex(list)] = entries
  for (let offset = 0; entries.length < 400; offset += 2) {
    const w = m.sword(list + offset)
    if (w >= 0) { entries.push([offset, { frame: true, step: (w >> 8) & 0xff, wait: w & 0xff }]); continue }
    const command = ~w
    if (command === 0) entries.push([offset, { restart: true }])
    else if (command === 1) {
      const jump = m.sword(list + offset + 2)
      entries.push([offset, { jump }])
      animate(list + s16(offset + 2 + jump))
    } else if (command === 2) entries.push([offset, { stop: true }])
    else { delete animations[hex(list)]; return }
    return
  }
}
const TABLE_ENTRIES = 128
for (const i of instructions) {
  if (i.name === 'animation' && (i.head & 3) >= 2) animate(i.at + i.a)
  if (i.name === 'parentsAnimation') {
    const t = i.at + i.a
    for (const o of table(t, 's16', TABLE_ENTRIES)) if (o >= 0 && o < 0x2000) animate(t + o)
  }
}
// By name: each list's entries in order, a jump by the name of the list it goes on in
const animationNames = new Map(Object.entries(JSON.parse(data('names.json')).animations).map(([name, place]) => [parseInt(place, 16), name]))
const named = {}
for (const [place, entries] of Object.entries(animations)) {
  const at = parseInt(place, 16)
  const name = animationNames.get(at)
  if (!name) continue
  named[name] = entries.map(([offset, e]) => {
    if (e.jump === undefined) return e
    const to = animationNames.get(at + s16(offset + 2 + e.jump))
    if (!to) throw new Error(`the animation ${name} goes on in a list with no name`)
    return { jump: to }
  })
}

// The furniture groups' overlay places: a signed byte across and one down for each overlay
const overlayPlaces = {}
for (const g of new OriginalState({ memory: m, names }).furniture.read().groups) {
  if (g.places) overlayPlaces[hex(g.places)] = table(g.places, 's8', 2 * (g.count + 1))
}

// Palettes: each the start's palettes, fade or script globals name, its sixteen $RGB colours through its pointer
const palettes = {}
const original = new OriginalState({ memory: m, names })
const palettePlaces = [...Object.values(original.palettes.read()), original.fade.read().palette, ...Object.values(globals)]
for (const p of palettePlaces) {
  if (!p) continue
  const colours = m.long(p + 6)
  if (colours) palettes[hex(p)] = table(colours, 'u16', 16)
}

// The deck cells' pictures, as palette numbers a pixel (four planes a row, a byte a plane, high bit first): the
// tiles (checked against tiles.json, which the clients draw), and each overlay picture the furniture scripts name (a
// group's pictures from the overlay picture table, as many as a group can have), read three ways: opaque (32 bytes),
// a shading (a row's byte: a clear bit darkens the pixel, clearing its plane 0) and masked (a row's mask, a set bit
// keeping what is under, then its four planes)
const planes = (at, row, rows, first) => Array.from({ length: rows * 8 }, (_, k) => {
  const y = k >> 3
  const x = k & 7
  let c = 0
  for (let p = 0; p < 4; p++) c |= ((m.byte(at + y * row + first + p) >> (7 - x)) & 1) << p
  return c
})
const tileTable = m.long(names.at('tileTable'))
// The tiles checked against tiles.json where decks.mjs has written it (pictures.mjs makes their sheet from it)
const clientTiles = fs.existsSync(path.join(root, 'remake/data/tiles.json')) ? JSON.parse(data('tiles.json')) : []
let tileDiffers = 0
clientTiles.forEach((t, n) => { const mine = planes(tileTable + n * 32, 4, 8, 0); if (mine.join() !== t.flat().join()) tileDiffers++ })
if (tileDiffers) throw new Error(tileDiffers + ' tiles differ from tiles.json')
const overlayPictures = {}
const mostPictures = Math.max(...new OriginalState({ memory: m, names }).furniture.read().groups.map((g) => g.count)) + 1
const pictureAt = new Set(Object.values(new OriginalState({ memory: m, names }).deck.read().overlays).map((o) => o.picture).filter((p) => p))
for (const i of instructions) if (i.name === 'groupPictures') for (let k = 0; k < mostPictures; k++) pictureAt.add(names.at('overlayPictures') + i.a + k * 8)
for (const p of pictureAt) {
  overlayPictures[hex(p)] = {
    opaque: planes(p, 4, 8, 0),
    shading: Array.from({ length: 64 }, (_, k) => (m.byte(p + (k >> 3)) >> (7 - (k & 7))) & 1),
    keep: Array.from({ length: 64 }, (_, k) => (m.byte(p + (k >> 3) * 5) >> (7 - (k & 7))) & 1),
    masked: planes(p, 5, 8, 1)
  }
}

// The texts, by name: strings of letters and control codes, each from its start to its 0, the ones the game names
// (names.json's texts), the lines messages are printed between, the robots' descriptions, the ship's texts and each
// deck's name, note and title, and the strings any of them prints (by their number in the strings' table). Texts
// that touch or run close are one block, kept whole (a text may start inside another, or run on past a 0 into the
// next, and the game writes into some, which every text over the same codes shows): a text is its block and where
// in it it starts. The texts the game writes into are listed.
const MESSAGE_LINES = 10
// The places the game writes texts into (see OriginalTexts)
const WRITTEN = OriginalTexts.SPANS
const reader = new TextReader()
const source = { code: (a) => m.byte(a) }
// Each text's place by name (a place may have more than one), and the name the others go by
const textPlaces = new Map()
const textNames = new Map()
const nameText = (place, name) => {
  if (!textNames.has(place)) textNames.set(place, name)
  if (!textPlaces.has(name)) textPlaces.set(name, place)
  return textNames.get(place)
}
for (const [name, place] of Object.entries(JSON.parse(data('names.json')).texts)) {
  textPlaces.set(name, parseInt(place, 16))
  nameText(parseInt(place, 16), name)
}
const messageLines = tables.messageTexts.entries.slice(0, MESSAGE_LINES).map((p, i) => nameText(p, 'messageLine' + i))
const describing = names.at('robotDescriptions')
const descriptions = classes.map((_, n) => nameText(m.long(describing + n * 4), 'robotDescription' + n))
const shipAt = new OriginalState({ memory: m, names }).flowState.read().shipRecord
const ship = ShipRecordReader.read(m, shipAt)
const SHIP_TEXTS = { 1: 'shipText1', 2: 'shipText2', 3: 'shipName' }
const DECK_TITLE = 2 // the deck's list holding its title
const shipTexts = Object.fromEntries(Object.entries(SHIP_TEXTS).map(([k, name]) => [k, nameText(ship.tables[k], name)]))
const deckTexts = ship.decks.map((d, n) => ({ name: nameText(d.name, `deck${n}Name`), note: nameText(d.note, `deck${n}Note`), title: nameText(d.lists[DECK_TITLE], `deck${n}Title`) }))
const stringsAt = names.at('textStrings')
const strings = {}
const intervals = WRITTEN.map(([from, to]) => [from, to])
const decoded = new Set()
const decode = (at) => {
  if (decoded.has(at) || !at || at >= 0x80000) return
  decoded.add(at)
  let p = at
  for (let n = 0; n < 4096; n++) {
    const i = reader.next(source, p)
    if (i.op === 'string') {
      const k = i.values[0]
      strings[k] = nameText(stringsAt + m.word(stringsAt + k * 2), 'string' + k)
      decode(stringsAt + m.word(stringsAt + k * 2))
    }
    p = i.next
    if (i.op === 'end') break
  }
  intervals.push([at, p])
}
for (const place of [...textNames.keys()]) decode(place)
intervals.sort((a, b) => a[0] - b[0])
const GAP = 16
const spans = []
for (const [from, to] of intervals) {
  const last = spans[spans.length - 1]
  if (last && from <= last[1] + GAP) last[1] = Math.max(last[1], to)
  else spans.push([from, to])
}
const blocks = spans.map(([from, to]) => String.fromCharCode(...Array.from({ length: to - from }, (_, i) => m.byte(from + i))))
const placed = (place) => {
  const b = spans.findIndex(([from, to]) => place >= from && place < to)
  if (b < 0) throw new Error('no text block at ' + hex(place))
  return [b, place - spans[b][0]]
}
const texts = {
  about: 'The texts by name (see remake/src/Texts): the blocks of codes the texts lie in, each text its block and where in it it starts; the strings by their number, the lines messages are printed between, the robots\' descriptions by class, the ship\'s texts and its decks\', and the texts the game writes into. Written by tools/export/data.mjs.',
  blocks,
  texts: Object.fromEntries([...textPlaces].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([name, place]) => [name, placed(place)])),
  strings,
  messageLines,
  descriptions,
  ship: { texts: shipTexts, decks: deckTexts },
  written: [...textPlaces].filter(([, place]) => WRITTEN.some(([from, to]) => place >= from && place < to)).map(([name]) => name).sort()
}
// The remake's own texts in place of the original's, each a block of its own: the byline without the crack's
// copyright line, and in place of the crack's page, the remake's credit (centred by the title font's widths)
const CODES = { setPlace: 4, setX: 2, newLine: 9, hook: 28, space: 0x2a }
const titleFont = JSON.parse(data('fonts.json')).fonts.find((f) => f.name === 'MODA')
const TITLE_SPACING = 2
const SCREEN_WIDTH = 320
const letters = (words) => Array.from(words, (c) => (c === ' ' ? CODES.space : c.charCodeAt(0)))
const centred = (words) => (SCREEN_WIDTH - letters(words).reduce((w, c) => w + titleFont.glyphs[c].advance + TITLE_SPACING, -TITLE_SPACING)) >> 1
const line = (words, y, hook) => [CODES.setPlace, centred(words) >> 8, centred(words) & 0xff, y, CODES.hook, hook, ...letters(words), CODES.newLine]
const ownText = (name, codes) => {
  texts.blocks.push(String.fromCharCode(...codes, 0))
  texts.texts[name] = [texts.blocks.length - 1, 0]
}
const codesOf = (name) => {
  const [b, at] = texts.texts[name]
  const block = Array.from(texts.blocks[b], (c) => c.charCodeAt(0))
  return block.slice(at, at + reader.read({ code: (i) => block[at + i] }, 0).end - 1)
}
const without = (codes, cut) => {
  const k = codes.findIndex((_, i) => cut.every((c, j) => codes[i + j] === c))
  if (k < 0) throw new Error('the byline\'s copyright line is not where it was')
  return [...codes.slice(0, k), ...codes.slice(k + cut.length)]
}
const BYLINE_COPYRIGHT = [CODES.setX, 0, 0x38, CODES.hook, 2, ...letters('@   Angels  1990')]
ownText('textTitleByline', without(codesOf('textTitleByline'), BYLINE_COPYRIGHT))
const REMAKE_TOP = 0x2e
const REMAKE_LINE = 22
ownText('textTitleRemake', [...line('Tenkai Remake:', REMAKE_TOP, 3), ...line('Tom Cully', REMAKE_TOP + REMAKE_LINE, 3)])
// The crack's words blanked where they lie in the original's texts (nothing prints them now), and its page's name gone
const CRACK = ['@***Angels**1990', 'Cracked*by*Malzam', '*****ANGELS*****']
texts.blocks = texts.blocks.map((b) => CRACK.reduce((t, words) => t.split(words).join('*'.repeat(words.length)), b))
delete texts.texts.textTitleCracked
texts.written = texts.written.filter((name) => name !== 'textTitleCracked')
fs.writeFileSync(path.join(root, 'remake/data/texts.json'), JSON.stringify(texts) + '\n')

const out = { tables, palettes, overlayPictures, classes, shotPlaces, sines, database, words, globals, boxes, clips, barFrames, animations: named, overlayPlaces }
fs.writeFileSync(path.join(root, 'remake/data/tables.json'), JSON.stringify(out))
console.log(`tables: ${Object.keys(tables).length} tables, ${classes.length} classes, ${Object.keys(shotPlaces).length} shot places, ${words.length} words, ${Object.keys(globals).length} globals, ${Object.keys(boxes).length} boxes, ${Object.keys(clips).length} clips, ${Object.keys(barFrames).length} bar frames, ${Object.keys(named).length} animations, ${Object.keys(overlayPlaces).length} overlay places, ${Object.keys(palettes).length} palettes, ${Object.keys(overlayPictures).length} overlay pictures, ${Object.keys(texts.texts).length} texts in ${blocks.length} blocks`)
