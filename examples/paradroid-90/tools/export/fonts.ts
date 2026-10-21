// The original's fonts and inks, read from the title snapshot's memory into data/fonts.json. A font: its
// name (its four codes as letters), first and last codes, height, fixed width, and per letter its x offset, advance and pixels (4-bit
// colour numbers, one hex digit each, rows of the letter's width in 16-pixel columns, each column from its own first
// row). An ink: its name (a word), whether it has a colour table per row, and its tables (16 bytes each, a colour for
// each of the letter's colour numbers; a first byte from $10 means a plane set or cleared under the letter instead).
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Memory } from '../original/Memory.ts'
import { Names } from '../../common/Names.ts'
import type { ExportedFont, ExportedGlyph, ExportedInk, NamesData } from '../../common/types.ts'

/** A glyph as this export writes it: with its pixels, a hex digit each (pictures.ts puts them on a sheet). */
export type GlyphPixels = ExportedGlyph & { pixels: string[] }

/** A font as this export writes it. */
export type FontPixels = Omit<ExportedFont, 'glyphs'> & { glyphs: Record<string, GlyphPixels> }

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const names = new Names(JSON.parse(fs.readFileSync(path.join(root, 'data/names.json'), 'utf8')) as NamesData)
const m = new Memory({ chip: fs.readFileSync(path.join(root, 'data/start/chip.bin')), slow: fs.readFileSync(path.join(root, 'data/start/slow.bin')) })
const hex = (n: number): string => n.toString(16)

const fonts: FontPixels[] = []
for (let f = m.long(names.at('textFonts')); f; f = m.long(f + 4)) {
  const first = m.sword(f + 8)
  const last = m.sword(f + 0xa)
  const height = m.word(f + 0xc)
  const glyphs: Record<string, GlyphPixels> = {}
  for (let c = first; c <= last; c++) {
    const g = f + m.word(f + 0x12 + (c - first) * 2)
    const columns = m.word(g) + 1
    const pixels = Array.from({ length: height }, () => new Array<number>(columns * 16).fill(0))
    let at = g + 6
    for (let col = 0; col < columns; col++) {
      const rows = m.word(at) + 1
      const top = m.word(at + 2)
      at += 4
      for (let r = 0; r < rows; r++) {
        const planes = [0, 1, 2, 3].map((p) => m.word(at + p * 2))
        at += 8
        const y = top + r
        if (y >= height) continue
        for (let x = 0; x < 16; x++) {
          let v = 0
          for (let p = 0; p < 4; p++) v |= ((planes[p] >> (15 - x)) & 1) << p
          pixels[y][col * 16 + x] = v
        }
      }
    }
    glyphs[c] = { x: m.sword(g + 2), advance: m.word(g + 4), width: columns * 16, pixels: pixels.map((row) => row.map(hex).join('')) }
  }
  fonts.push({ place: hex(f), name: String.fromCharCode(m.byte(f), m.byte(f + 1), m.byte(f + 2), m.byte(f + 3)), first, last, height, fixed: m.word(f + 0xe), glyphs })
}

const inks: ExportedInk[] = []
for (let k = m.long(names.at('textInks')); k; k = m.long(k + 2)) {
  const perRow = m.word(k + 6) !== 0
  const rows = perRow ? 32 : 1
  const tables: string[] = []
  for (let r = 0; r < rows; r++) tables.push(Array.from({ length: 16 }, (_, i) => m.byte(k + 8 + r * 16 + i).toString(16).padStart(2, '0')).join(''))
  inks.push({ place: hex(k), name: hex(m.word(k)), perRow, tables })
}

fs.writeFileSync(path.join(root, 'data/fonts.json'), JSON.stringify({ fonts, inks }))
console.log(`${fonts.length} fonts (${fonts.map((f) => `${f.name} ${f.first}-${f.last} h${f.height}`).join(', ')}), ${inks.length} inks`)
