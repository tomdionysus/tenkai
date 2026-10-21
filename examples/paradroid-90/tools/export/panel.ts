// The panel's art, read from the title snapshot's memory into data/panel.json: the twenty glyphs the panel
// routine draws its sprites with (eight pixels by nine lines, two bits a pixel: the score's digits, the energy bar's
// full, part and empty columns, its arrow, a blank), where its eight sprites stand, the sprite each entry of the table
// it goes through names, the pictures the play screen's
// sprite lists hold besides (the logo at the foot), and the sprites' colours on the lines the copper changes them, from
// a palettes capture of the original at play (flowcheck with SEND='["palettes <file>"]'). Rows are the remake's
// screen rows.
//
//   npx tsx tools/export/panel.ts <palettes.json>
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Memory } from '../original/Memory.ts'
import type { ScreenColours } from '../../common/types.ts'

/** A picture the play screen's sprites hold, as this export writes it: its pixels' rows (pictures.ts puts them on a sheet). */
export interface PanelPicturePixels {
  sprite: number
  x: number
  y: number
  rows: string[]
}

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const data = (file: string): Buffer => fs.readFileSync(path.join(root, 'data', file))
const memory = new Memory({ chip: data('start/chip.bin') })
const [palettesFile] = process.argv.slice(2)
if (!palettesFile) throw new Error('usage: panel.ts <palettes.json>')
// The capture's palettes: a line's 32 colours ($RGB as hex) each
const palettes = JSON.parse(fs.readFileSync(palettesFile, 'utf8')) as string[][]

// The panel routine's glyphs: twenty of nine lines, a byte of each plane a line
const GLYPHS = 0x3ceb6
const GLYPH_COUNT = 20
const LINES = 9
// The play screen's eight sprite lists, a long each
const PLAY_SPRITES = 0xa3d2
const SPRITES = 8
// A sprite's first line and column as the display counts them, against the screen's: the emulator's capture line,
// then the remake's row (its screen starts four lines lower); the column as the kit's emulator places sprites against
// the playfield (one more than the window's start), which the frame check's captures go by
const FIRST_LINE = 0x2c
const FIRST_COLUMN = 0x82
const CAPTURE_TO_ROW = 4
// The panel routine's blocks (the ones it draws into) start on this line; the others are pictures of their own
const PANEL_LINE = 0x31
const SPRITE_COLOURS = 16

const pixels = (a: number, b: number, bits: number): string => Array.from({ length: bits }, (_, x) => ((a >> (bits - 1 - x)) & 1) | (((b >> (bits - 1 - x)) & 1) << 1)).join('')

const glyphs: string[][] = []
for (let g = 0; g < GLYPH_COUNT; g++) {
  const rows: string[] = []
  for (let l = 0; l < LINES; l++) rows.push(pixels(memory.byte(GLYPHS + g * 18 + l * 2), memory.byte(GLYPHS + g * 18 + l * 2 + 1), 8))
  glyphs.push(rows)
}

const columns: number[] = []
const pictures: PanelPicturePixels[] = []
let top: number | null = null
for (let s = 0; s < SPRITES; s++) {
  for (let at = memory.long(PLAY_SPRITES + s * 4); ;) {
    const pos = memory.word(at)
    const ctl = memory.word(at + 2)
    if (!pos && !ctl) break
    const start = (pos >> 8) | ((ctl & 4) << 6)
    const stop = (ctl >> 8) | ((ctl & 2) << 7)
    const x = (((pos & 0xff) << 1) | (ctl & 1)) - FIRST_COLUMN
    const row = start - FIRST_LINE + CAPTURE_TO_ROW
    if (start === PANEL_LINE) {
      columns.push(x)
      top = row
    } else {
      const rows: string[] = []
      for (let l = 0; l < stop - start; l++) rows.push(pixels(memory.word(at + 4 + l * 4), memory.word(at + 6 + l * 4), 16))
      pictures.push({ sprite: s, x, y: row, rows })
    }
    at += 4 + (stop - start) * 4
  }
}

// The panel routine's columns go through the play screen's sprite table, two a long, and on past its eight (an energy
// far over its most): each entry as the sprite it names, while it names one of the eight
const lists = Array.from({ length: SPRITES }, (_, s) => memory.long(PLAY_SPRITES + s * 4))
const entries: number[] = []
for (let e = 0; lists.includes(memory.long(PLAY_SPRITES + e * 4)); e++) entries.push(lists.indexOf(memory.long(PLAY_SPRITES + e * 4)))

// The sprites' colours on each line the panel or a picture covers, where they differ from the screen's own
const base = (JSON.parse(data('screen-colours.json').toString()) as ScreenColours).sprites
const colours: Record<string, string[]> = {}
// The panel's sprites are found on their line
const panelTop = top as number
const covered = [[panelTop, panelTop + LINES], ...pictures.map((p) => [p.y, p.y + p.rows.length])]
for (const [from, to] of covered) {
  for (let row = from; row < to; row++) {
    const line = palettes[row - CAPTURE_TO_ROW].slice(SPRITE_COLOURS)
    if (line.some((c, i) => c !== base[i])) colours[row] = line
  }
}

fs.writeFileSync(path.join(root, 'data/panel.json'), JSON.stringify({ glyphs, top, columns, entries, pictures, colours }))
console.log(`panel: ${glyphs.length} glyphs, sprites at ${columns.join(' ')} from row ${top}, table entries ${entries.join(' ')}, ${pictures.length} pictures, colours on ${Object.keys(colours).length} rows`)
