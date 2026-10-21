// The remake's pictures as PNG sheets: the object frames, the deck tiles, the cell overlays (their four layers side
// by side: opaque, masked, shading, keep), the fonts' glyphs and the panel's art, each a sheet of palette numbers
// (NumberPng) in remake/data/pictures/, with JSON left only for what lays them out (sizes, offsets, places). Taken
// from the pictures as the exporters made them (frames.json, tiles.json, tables.json, fonts.json, panel.json) and
// written back without their pixels. Run it after any of those exporters. The client cuts them with Tenkai's IndexedSheet (a grid for the tiles and the
// overlays, an atlas for the rest: each picture's rectangle { x, y, w, h } on its sheet).
//
//   node tools/export/pictures.mjs
import fs from 'fs'
import path from 'path'
import { OriginalGame } from '../checks/OriginalGame.mjs'
import { NumberPng } from './NumberPng.mjs'
import { SheetPacker } from './SheetPacker.mjs'

const root = OriginalGame.root
const data = path.join(root, 'remake/data')
const out = path.join(data, 'pictures')
fs.mkdirSync(out, { recursive: true })
const json = (name) => JSON.parse(fs.readFileSync(path.join(data, name), 'utf8'))
const save = (name, value) => fs.writeFileSync(path.join(data, name), JSON.stringify(value) + '\n')
const SHEET = 512
const sheet = (name, pictures, width = SHEET) => {
  const s = SheetPacker.pack(pictures, width)
  NumberPng.write(path.join(out, name + '.index.png'), s.width, s.height, s.pixels)
  return s.places
}
const rows = (lines, digit) => Int16Array.from(lines.join(''), (c) => digit(c))

// The object frames: each its size and offset, its place on the sheet
const frames = json('frames.json')
if (frames[0].pixels) {
  const places = sheet('frames', frames.map((f) => ({ width: f.width, height: f.height, pixels: Int16Array.from(f.pixels.flat()) })))
  save('frames.json', frames.map(({ pixels, width, height, ...f }, i) => ({ ...f, x: places[i].x, y: places[i].y, w: width, h: height })))
}

// The deck tiles: 8 x 8 each, 32 to a row, the n-th at (n % 32, n / 32)
const tilesFile = path.join(data, 'tiles.json')
if (fs.existsSync(tilesFile)) {
  const tiles = json('tiles.json')
  sheet('tiles', tiles.map((t) => ({ width: 8, height: 8, pixels: Int16Array.from(t.flat()) })), 256)
  fs.unlinkSync(tilesFile)
}

// The cell overlays: four 8 x 8 layers each, side by side, a row a picture in the order of their places in the
// original, so a picture is known by its number (its row). overlays.json keeps the places in that order (state.mjs
// numbers the start state's pictures by them), and the runs of pictures the furniture kinds that have their own take
// (a picture every 8 places from their offset in the original's overlay pictures, as many as the sheet has)
const RUNS = { explosive: 0, lift: 32, energiser: 64 }
const RUN_STEP = 8
const tables = json('tables.json')
if (tables.overlayPictures) {
  const keys = Object.keys(tables.overlayPictures).sort((a, b) => parseInt(a, 16) - parseInt(b, 16))
  const layers = ['opaque', 'masked', 'shading', 'keep']
  const pictures = keys.map((k) => {
    const p = tables.overlayPictures[k]
    const pixels = new Int16Array(32 * 8)
    layers.forEach((l, n) => { for (let i = 0; i < 64; i++) pixels[(i >> 3) * 32 + n * 8 + (i & 7)] = p[l][i] })
    return { width: 32, height: 8, pixels }
  })
  sheet('overlays', pictures, 32)
  delete tables.overlayPictures
  save('tables.json', tables)
  const places = keys.map((k) => parseInt(k, 16))
  const base = parseInt(json('names.json').places.overlayPictures, 16)
  const runs = {}
  for (const [kind, offset] of Object.entries(RUNS)) {
    runs[kind] = []
    for (let n; (n = places.indexOf(base + offset + runs[kind].length * RUN_STEP)) >= 0;) runs[kind].push(n)
  }
  save('overlays.json', { about: 'The cell overlay pictures: their places in the original, in their order on the overlay sheet (a picture is known by its number there), and the runs of pictures the furniture kinds with their own take. Written by tools/export/pictures.mjs.', places, runs })
}

// The fonts: each its own sheet of glyphs, a glyph's place on it beside its layout; a blank glyph (one font's table
// gives a glyph a width of hundreds of thousands) keeps no place, only that it is blank
const fonts = json('fonts.json')
const blank = (g) => g.pixels.every((r) => /^0*$/.test(r))
if (Object.values(fonts.fonts[0].glyphs)[0].pixels) {
  for (const f of fonts.fonts) {
    const codes = Object.keys(f.glyphs).filter((c) => !(blank(f.glyphs[c]) && f.glyphs[c].pixels[0].length > SHEET))
    for (const c of Object.keys(f.glyphs)) {
      if (codes.includes(c)) continue
      const { pixels, ...g } = f.glyphs[c]
      f.glyphs[c] = { ...g, blank: pixels[0].length }
    }
    const places = sheet('font-' + f.name, codes.map((c) => {
      const g = f.glyphs[c]
      return { width: g.pixels[0].length, height: g.pixels.length, pixels: rows(g.pixels, (d) => parseInt(d, 16)) }
    }))
    codes.forEach((c, i) => {
      const { pixels, ...g } = f.glyphs[c]
      f.glyphs[c] = { ...g, sheet: { x: places[i].x, y: places[i].y, w: places[i].width, h: places[i].height } }
    })
  }
  save('fonts.json', fonts)
}

// The panel: its glyphs and its pictures on one sheet
const panel = json('panel.json')
if (panel.glyphs.length && typeof panel.glyphs[0][0] === 'string') {
  const all = panel.glyphs.map((g) => ({ width: g[0].length, height: g.length, pixels: rows(g, (d) => parseInt(d, 16)) }))
    .concat(panel.pictures.map((p) => ({ width: p.rows[0].length, height: p.rows.length, pixels: rows(p.rows, (d) => parseInt(d, 16)) })))
  const places = sheet('panel', all, 128)
  const rect = ({ x, y, width, height }) => ({ x, y, w: width, h: height })
  const glyphs = panel.glyphs.length
  panel.glyphs = panel.glyphs.map((_, i) => rect(places[i]))
  panel.pictures = panel.pictures.map(({ rows: r, ...p }, i) => ({ ...p, sheet: rect(places[glyphs + i]) }))
  save('panel.json', panel)
}
console.log('pictures written to remake/data/pictures/')
