// The play screen as the original's: 320 x 200, the deck's lines from row 8 down (screen row r shows deck line
// scrollY - 8 + r), the objects over it, the panel over the top. Drawn from the latest state the server sent, in
// the deck's colours as shown (faded, flashed, cleared; colours 2 and 3 the copper's, as the ship's palette has them)
// and its sprites' colours from 16 up.

import { Palette } from '../../../index.ts'
import type { IndexedSurface, PaletteRegion } from '../../../index.ts'
import type { PixelBlock, Star, BarLine, VoyageView } from '../common/types.ts'
import type { DeckPicture } from './DeckPicture.ts'
import type { ObjectPainter } from './ObjectPainter.ts'
import type { PanelPainter } from './PanelPainter.ts'
import type { LetterPainter } from './LetterPainter.ts'

/** A palette with a number of its own, by which the palettes made from it are kept. */
export type NumberedPalette = Palette & { id?: number }

/** Where the latest state comes from: the game's client (or a check's stand-in). */
export interface StateSource {
  state: VoyageView | null
}

/** The options of a {@link PlayScreen}. */
export interface PlayScreenOptions {
  surface: IndexedSurface
  client: StateSource
  deck: DeckPicture
  objects: ObjectPainter
  panel: PanelPainter
  letters: LetterPainter
  stars?: Star[]
  deckPalettes: string[][]
  spriteColours: string[]
}

const TOP = 8
const SPRITE_COLOURS = 16
const COPPER = [2, 3] // the deck's colours the copper sets each frame (not faded)

export class PlayScreen {
  declare stars: Star[]
  declare surface: IndexedSurface
  declare client: StateSource
  declare deck: DeckPicture
  declare objects: ObjectPainter
  declare panel: PanelPainter
  declare letters: LetterPainter
  declare spriteColours: string[]
  declare deckPalettes: string[][]
  declare shown: { key: string, palette: NumberedPalette } | null
  declare regions: PaletteRegion[]
  declare barPalettes: Map<string, NumberedPalette>
  declare palettes: NumberedPalette[]
  declare palette: NumberedPalette
  /** Palettes made so far: the next one's number. */
  declare static made?: number

  /**
   * @param options
   * @param options.surface the screen
   * @param options.client
   * @param options.deck
   * @param options.objects
   * @param options.panel
   * @param options.letters
   * @param options.stars the stars some screens sprinkle: [x, y, colour]
   * @param options.deckPalettes six palettes of 16 colours ($RGB)
   * @param options.spriteColours colours 16-31
   */
  constructor ({ surface, client, deck, objects, panel, letters, stars = [], deckPalettes, spriteColours }: PlayScreenOptions) {
    this.stars = stars
    this.surface = surface
    this.client = client
    this.deck = deck
    this.objects = objects
    this.panel = panel
    this.letters = letters
    this.spriteColours = spriteColours
    this.deckPalettes = deckPalettes
    this.shown = null
    this.regions = []
    this.barPalettes = new Map()
    this.palettes = deckPalettes.map((p) => PlayScreen.palette(p.concat(spriteColours)))
    this.palette = this.palettes[0]
  }

  // Colours come as the original's $RGB strings, a hex digit a level
  static levels (colours: string[]): number[] { return colours.flatMap((c) => [...c].map((d) => parseInt(d, 16))) }

  static palette (colours: string[]): NumberedPalette {
    const p: NumberedPalette = new Palette({ size: 32 })
    p.id = PlayScreen.made = (PlayScreen.made || 0) + 1
    p.setLevels(PlayScreen.levels(colours))
    return p
  }

  /** Draws the latest state; returns the palette to show it in. */
  draw (): NumberedPalette {
    const s = this.client.state
    const out = this.surface
    out.clear(0)
    if (!s) return this.palette
    // Off the play screen, the original fills its screens with colour 1 (its fill pattern 1: plane 0 set)
    if (s.mode !== 'play' && s.mode !== 'clear') out.clear(1)
    if (s.screenData && s.screenData.stars) this.sprinkle(out)
    if (s.mode === 'play') {
      // A play screen's state carries its deck
      this.deck.update(s.deck as number, s.cells)
      out.blit(this.deck.surface!, { sx: 0, sy: s.scrollY, w: 320, h: out.height - TOP, dx: 0, dy: TOP })
    }
    // What stays on the screen, in the order it was drawn, then the moving objects
    for (const [kind, what] of s.record || []) {
      switch (kind) {
        case 'b': this.objects.object(out, what); break
        case 'p': this.block(out, what); break
        default: this.letters.paint(out, [what], s.inks || [], s.waves || [])
      }
    }
    this.objects.paint(out, s.objects || [])
    if (s.mode === 'play') {
      this.panel.paint(out, s.panel)
      this.palette = s.deckColours ? this.deckColours(s) : this.palettes[s.palette as number] || this.palettes[0]
    } else if (s.colours) this.palette = this.coloursPalette(s.colours)
    this.regions = this.barRegions(s.bars || [], this.palette)
    if (s.mode === 'play') this.regions = this.spriteRegions(this.regions, this.palette, this.panel.colours)
    return this.palette
  }

  /**
   * The regions with the sprites' colours the original sets on some rows (the panel's, `colours`: { row: colours 16-31 })
   * laid over whatever palette each of those rows has, the row after each going back to its own.
   */
  spriteRegions (regions: PaletteRegion[], base: NumberedPalette, colours: Record<string, string[]>): PaletteRegion[] {
    const rows = Object.keys(colours).map(Number)
    if (!rows.length) return regions
    const at = (row: number): NumberedPalette => {
      let p = base
      for (const r of regions) if (r.from <= row) p = r.palette
      return p
    }
    const from = new Set([...regions.map((r) => r.from), ...rows, ...rows.map((r) => r + 1)])
    return [...from].sort((a, b) => a - b).map((row) => ({ from: row, palette: colours[row] ? this.spritePalette(at(row), colours[row]) : at(row) }))
  }

  // A palette with its sprites' colours (16-31) replaced, kept by both
  spritePalette (base: NumberedPalette, colours: string[]): NumberedPalette {
    const key = base.id + ':' + colours.join('')
    let p = this.barPalettes.get(key)
    if (!p) {
      p = base.clone() as NumberedPalette
      p.id = PlayScreen.made = (PlayScreen.made || 0) + 1
      p.setLevels(PlayScreen.levels(colours), 15, SPRITE_COLOURS)
      this.barPalettes.set(key, p)
    }
    return p
  }

  /**
   * The colour bars as palettes from a line down: a bar line sets colour 2 or 3, and the colour stays down the screen
   * until another bar line sets it again (the original sets only what a line changes).
   */
  barRegions (bars: BarLine[], base: NumberedPalette): PaletteRegion[] {
    const out: PaletteRegion[] = []
    let c2: string | null = null
    let c3: string | null = null
    for (const [line, two, three] of bars) {
      if (two) c2 = two
      if (three) c3 = three
      out.push({ from: line, palette: this.barPalette(base, c2, c3) })
    }
    return out
  }

  barPalette (base: NumberedPalette, two: string | null, three: string | null): NumberedPalette {
    const key = base.id + ':' + two + ':' + three
    let p = this.barPalettes.get(key)
    if (!p) {
      p = base.clone() as NumberedPalette
      if (two) p.setLevels(PlayScreen.levels([two]), 15, 2)
      if (three) p.setLevels(PlayScreen.levels([three]), 15, 3)
      if (this.barPalettes.size > 2000) this.barPalettes.clear()
      this.barPalettes.set(key, p)
    }
    return p
  }

  // A block of pixels, a colour a hex digit
  block (out: IndexedSurface, { x, y, width, height, hex }: PixelBlock): void {
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) out.set(x + c, y + r, parseInt(hex[r * width + c], 16))
    }
  }

  // The stars, each where the screen shows colour 1
  sprinkle (out: IndexedSurface): void {
    for (const [x, y, colour] of this.stars) {
      const at = y * out.width + x
      if (y < out.height && out.pixels[at] === 1) out.pixels[at] = colour
    }
  }

  // The deck's colours as the server says they are shown, the copper's as the ship's palette has them
  deckColours (s: VoyageView): NumberedPalette {
    // Called for a state with its deck's colours
    const base = this.deckPalettes[s.palette as number] || this.deckPalettes[0]
    return this.coloursPalette((s.deckColours as string[]).map((c, i) => (COPPER.includes(i) ? base[i] : c)))
  }

  // The palette the server says is shown, made again only when it changes
  coloursPalette (colours: string[]): NumberedPalette {
    const key = colours.join('')
    if (!this.shown || this.shown.key !== key) this.shown = { key, palette: PlayScreen.palette(colours.concat(this.spriteColours)) }
    return this.shown.palette
  }
}
