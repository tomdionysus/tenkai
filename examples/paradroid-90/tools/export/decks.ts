// Exports the original's decks and their tiles from the program image (build/image.bin, from tools/image.ts):
// data/decks.json (each deck's 192 rows of 40 tile numbers), data/tiles.json (each tile's 8 rows of
// palette numbers), data/deck-palettes.json (the six palettes a ship is drawn in), and build/export/deck-<n>.png
// to look at.
//
//   npx tsx tools/export/decks.ts
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { DeckReader } from './DeckReader.ts'
import { TileSet } from './TileSet.ts'
import { Png } from './Png.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const image = fs.readFileSync(path.join(root, 'build/image.bin'))
const decks = new DeckReader(image)
const tiles = new TileSet(image)
const word = (a: number): number => image.readUInt16BE(a - 0x1000)

const palettes: string[][] = []
for (let s = 0; s < 6; s++) {
  const p: string[] = []
  for (let i = 0; i < 16; i++) p.push(word(0x5618 + s * 32 + i * 2).toString(16).padStart(3, '0'))
  palettes.push(p)
}
// Colours 2 and 3 come from the copper in play (the play screen's 0b0 and 0f0)
for (const p of palettes) { p[2] = '0b0'; p[3] = '0f0' }

const maps: number[][][] = []
let most = 0
for (let d = 0; d < 16; d++) {
  const m = decks.map(d)
  if (!m) break
  maps.push(m)
  for (const row of m) for (const t of row) most = Math.max(most, t)
}
const sheet: number[][][] = []
for (let n = 0; n <= most; n++) sheet.push(tiles.tile(n))

const data = path.join(root, 'data')
fs.mkdirSync(data, { recursive: true })
fs.writeFileSync(path.join(data, 'decks.json'), JSON.stringify(maps))
fs.writeFileSync(path.join(data, 'tiles.json'), JSON.stringify(sheet))
fs.writeFileSync(path.join(data, 'deck-palettes.json'), JSON.stringify(palettes))

const out = path.join(root, 'build/export')
fs.mkdirSync(out, { recursive: true })
const rgb = (c: string): number[] => [0, 1, 2].map((i) => parseInt(c[i], 16) * 17)
maps.forEach((m, d) => {
  const pal = palettes[d % 6].map(rgb)
  const w = 320; const h = m.length * 8
  const px = new Uint8Array(w * h * 4)
  m.forEach((row, ty) => row.forEach((t, tx) => sheet[t].forEach((line, y) => line.forEach((c, x) => {
    const o = ((ty * 8 + y) * w + tx * 8 + x) * 4
    px.set([...pal[c], 255], o)
  }))))
  Png.write(path.join(out, 'deck-' + d + '.png'), w, h, px)
})
console.log(maps.length + ' decks, ' + sheet.length + ' tiles')
