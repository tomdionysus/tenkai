import type { Palette } from '../../../index.ts'
import type { PaletteRegion } from '../../../lib/IndexedSurface.ts'
import { Colours } from './Colours.ts'
import type { Ram } from './Ram.ts'
import type { ScreenData } from './types.ts'

/**
 * The colours the Amiga's copper gives the screen row by row: the place's colours by screen row (the sky's gradient,
 * the sprites' colours), the foreground's colours changing at a line of the world (so at a row that follows the
 * camera), and the text strip's colour changing every line of its glyphs. As palette regions for the display, each
 * from its row down; each different set of colours is made into a palette once.
 *
 * The colours the game changes as it plays are taken where the original's copper lists keep them, in the original's
 * memory (the game writes both lists alike; the first is read): playfield 2's colours 10 to 15, a word every 4 bytes
 * from CREATURE_WORDS (a group's spawning and the creatures' routines change them), its colour 9 at NINE_WORD (a group
 * in a place whose mode is negative), and the hero's colours 17 to 19 in his rows from HERO_WORDS.
 */
export class Copper {
  /** The playfields' rows; the text strip is below them */
  static readonly PLAY_ROWS = 192
  /** The screen's rows */
  static readonly ROWS = 208
  /** The text strip's colour */
  static readonly TEXT = 1
  /** The hero's first colour */
  static readonly HERO = 17
  /** The first of the creatures' colours a group gives */
  static readonly CREATURES = 10
  /** The colours the sprite object's definition gives, in its order */
  static readonly OBJECT = [29, 30, 31, 20, 24, 28]
  /** The weapon's colours (sprites 2 to 5: 21 to 23, 25 to 27), from the row below the item slots */
  static readonly WEAPON = [21, 25]
  static readonly WEAPON_FROM = 21
  /** The copper words of the first list, in the original's memory: colours 10 to 15, colour 9 at the top, the hero's
   * colours 17 to 19 from row 72 (each a word every 4 bytes); the second list's are SECOND on */
  static readonly CREATURE_WORDS = 0xc78
  static readonly NINE_WORD = 0xd14
  static readonly HERO_WORDS = 0xdac
  static readonly SECOND = 0x3b8
  /** The hero's own colours, as a new game and the end of a hurt put them ($1D7E, $412C) */
  static readonly HERO_OWN = [0x840, 0x520, 0x300]

  declare data: ScreenData
  /** The screen rows the text strip's lines start at, and its lines' height */
  declare textRows: number[]
  declare textHeight: number
  declare palettes: Map<string, Palette>
  /** How far the foreground's split has been moved from the place's (the plains wrapping round move it with the
   * camera) */
  declare shift: number
  /** The original's memory, where its copper lists are (none: the place's colours as they are at its start) */
  declare ram: Ram | null
  /** The rows from the top that colour 9 is the copper's NINE_WORD in (the sky's gradient sets it below) */
  declare nineTo: number

  constructor ({ screen, textRows, textHeight, ram = null }: { screen: ScreenData, textRows: number[], textHeight: number, ram?: Ram | null }) {
    this.data = screen
    this.textRows = textRows
    this.textHeight = textHeight
    this.palettes = new Map()
    this.shift = 0
    this.ram = ram
    const nine = screen.rows[0][1][9]
    this.nineTo = screen.rows.find(([, c]) => c[9] !== nine)?.[0] ?? Copper.PLAY_ROWS
  }

  /** A word into both copper lists. */
  static set (ram: Ram, at: number, v: number): void {
    ram.setW(at, v)
    ram.setW(at + Copper.SECOND, v)
  }

  /** Going into the place: its creatures' colours (9 to 15) into the copper lists, as its set-up has them. */
  enter (): void {
    const r = this.ram
    if (!r) return
    const top = this.data.rows[0][1]
    Copper.set(r, Copper.NINE_WORD, top[9])
    for (let i = 0; i < 6; i++) Copper.set(r, Copper.CREATURE_WORDS + i * 4, top[Copper.CREATURES + i])
  }

  /** The words of the first copper list from an address, one every 4 bytes. */
  words (at: number, n: number): number[] {
    const r = this.ram!
    return Array.from({ length: n }, (_, i) => r.w(at + i * 4))
  }

  /** The screen's palettes by row for the camera's y, the text strip's lines in `text` (one colour a line of its
   * glyphs), the hero's colours (17 to 19) in his rows when not those of the copper (dying, hurt), the colours of the
   * copper's words, the sprite object's when it has some and the weapon's. */
  regions (cameraY: number, text: number[], hero: number[] | null = null, object: number[] | null = null, weapon: number[] | null = null): PaletteRegion[] {
    const rows = this.data.rows
    const fg = this.data.foreground
    const split = Math.max(0, Math.min(Copper.PLAY_ROWS, fg.split + this.shift - cameraY))
    const starts = new Set<number>(rows.map(([r]) => r))
    starts.add(split)
    for (const top of this.textRows) {
      for (let k = 0; k <= this.textHeight; k++) starts.add(top + k)
    }
    const [heroFrom, heroTo] = this.data.heroRows
    const ram = this.ram
    const heroes = hero ?? (ram ? this.words(Copper.HERO_WORDS, 3) : null)
    if (heroes) {
      starts.add(heroFrom)
      starts.add(heroTo)
    }
    const creatures = ram ? this.words(Copper.CREATURE_WORDS, 6) : null
    const nine = ram ? ram.w(Copper.NINE_WORD) : null
    if (nine !== null) starts.add(this.nineTo)
    const out: PaletteRegion[] = []
    let band = 0
    for (const from of [...starts].filter((r) => r < Copper.ROWS).sort((a, b) => a - b)) {
      while (band + 1 < rows.length && rows[band + 1][0] <= from) band++
      const colours = rows[band][1].slice()
      if (from < Copper.PLAY_ROWS) {
        colours.splice(1, fg.above.length, ...(from < split ? fg.above : fg.below))
        if (heroes && from >= heroFrom && from < heroTo) colours.splice(Copper.HERO, heroes.length, ...heroes)
        if (creatures) colours.splice(Copper.CREATURES, creatures.length, ...creatures)
        if (nine !== null && from < this.nineTo) colours[9] = nine
        if (object) Copper.OBJECT.forEach((n, i) => { colours[n] = object[i] })
        if (weapon && from >= Copper.WEAPON_FROM) {
          colours.splice(Copper.WEAPON[0], 3, ...weapon)
          colours.splice(Copper.WEAPON[1], 3, ...weapon)
        }
      } else {
        const top = this.textRows.find((t) => from >= t && from < t + this.textHeight)
        if (top !== undefined) colours[Copper.TEXT] = text[from - top]
      }
      out.push({ from, palette: this.palette(colours) })
    }
    return out
  }

  palette (colours: number[]): Palette {
    const key = colours.join()
    let p = this.palettes.get(key)
    if (!p) {
      p = Colours.palette(colours)
      this.palettes.set(key, p)
    }
    return p
  }
}
