// The play screen as the original's: 320 x 200, the deck's lines from row 8 down (screen row r shows deck line
// scrollY - 8 + r), the objects over it, the panel over the top. Drawn from the latest state the server sent, in
// the deck's colours as shown (faded, flashed, cleared; colours 2 and 3 the copper's, as the ship's palette has them)
// and its sprites' colours from 16 up.

import { Palette } from '../../../../index.js'

const TOP = 8
const SPRITE_COLOURS = 16
const COPPER = [2, 3] // the deck's colours the copper sets each frame (not faded)

export class PlayScreen {
  /**
   * @param {object} options
   * @param {IndexedSurface} options.surface the screen
   * @param {GameClient} options.client
   * @param {DeckPicture} options.deck
   * @param {ObjectPainter} options.objects
   * @param {PanelPainter} options.panel
   * @param {LetterPainter} options.letters
   * @param {number[][]} options.stars the stars some screens sprinkle: [x, y, colour]
   * @param {string[][]} options.deckPalettes six palettes of 16 colours ($RGB)
   * @param {string[]} options.spriteColours colours 16-31
   */
  constructor ({ surface, client, deck, objects, panel, letters, stars = [], deckPalettes, spriteColours }) {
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

  static palette (colours) {
    const p = new Palette({ size: 32 })
    p.id = PlayScreen.made = (PlayScreen.made || 0) + 1
    colours.forEach((c, i) => p.set(i, ...[0, 1, 2].map((k) => parseInt(c[k], 16) * 17)))
    return p
  }

  /** Draws the latest state; returns the palette to show it in. */
  draw () {
    const s = this.client.state
    const out = this.surface
    out.clear(0)
    if (!s) return this.palette
    // Off the play screen, the original fills its screens with colour 1 (its fill pattern 1: plane 0 set)
    if (s.mode !== 'play' && s.mode !== 'clear') out.clear(1)
    if (s.screenData && s.screenData.stars) this.sprinkle(out)
    if (s.mode === 'play') {
      this.deck.update(s.deck, s.cells)
      out.blit(this.deck.surface, { sx: 0, sy: s.scrollY, w: 320, h: out.height - TOP, dx: 0, dy: TOP })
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
      this.palette = s.deckColours ? this.deckColours(s) : this.palettes[s.palette] || this.palettes[0]
    } else if (s.colours) this.palette = this.coloursPalette(s.colours)
    this.regions = this.barRegions(s.bars || [], this.palette)
    if (s.mode === 'play') this.regions = this.spriteRegions(this.regions, this.palette, this.panel.colours)
    return this.palette
  }

  /**
   * The regions with the sprites' colours the original sets on some rows (the panel's, `colours`: { row: colours 16-31 })
   * laid over whatever palette each of those rows has, the row after each going back to its own.
   */
  spriteRegions (regions, base, colours) {
    const rows = Object.keys(colours).map(Number)
    if (!rows.length) return regions
    const at = (row) => {
      let p = base
      for (const r of regions) if (r.from <= row) p = r.palette
      return p
    }
    const from = new Set([...regions.map((r) => r.from), ...rows, ...rows.map((r) => r + 1)])
    return [...from].sort((a, b) => a - b).map((row) => ({ from: row, palette: colours[row] ? this.spritePalette(at(row), colours[row]) : at(row) }))
  }

  // A palette with its sprites' colours (16-31) replaced, kept by both
  spritePalette (base, colours) {
    const key = base.id + ':' + colours.join('')
    let p = this.barPalettes.get(key)
    if (!p) {
      p = base.clone()
      p.id = PlayScreen.made = (PlayScreen.made || 0) + 1
      colours.forEach((c, i) => p.set(SPRITE_COLOURS + i, ...[0, 1, 2].map((k) => parseInt(c[k], 16) * 17)))
      this.barPalettes.set(key, p)
    }
    return p
  }

  /**
   * The colour bars as palettes from a line down: a bar line sets colour 2 or 3, and the colour stays down the screen
   * until another bar line sets it again (the original sets only what a line changes).
   */
  barRegions (bars, base) {
    const out = []
    let c2 = null
    let c3 = null
    for (const [line, two, three] of bars) {
      if (two) c2 = two
      if (three) c3 = three
      out.push({ from: line, palette: this.barPalette(base, c2, c3) })
    }
    return out
  }

  barPalette (base, two, three) {
    const key = base.id + ':' + two + ':' + three
    let p = this.barPalettes.get(key)
    if (!p) {
      p = base.clone()
      if (two) p.set(2, ...[0, 1, 2].map((k) => parseInt(two[k], 16) * 17))
      if (three) p.set(3, ...[0, 1, 2].map((k) => parseInt(three[k], 16) * 17))
      if (this.barPalettes.size > 2000) this.barPalettes.clear()
      this.barPalettes.set(key, p)
    }
    return p
  }

  // A block of pixels, a colour a hex digit
  block (out, { x, y, width, height, hex }) {
    for (let r = 0; r < height; r++) {
      const ty = y + r
      if (ty < 0 || ty >= out.height) continue
      for (let c = 0; c < width; c++) {
        const tx = x + c
        if (tx >= 0 && tx < out.width) out.pixels[ty * out.width + tx] = parseInt(hex[r * width + c], 16)
      }
    }
  }

  // The stars, each where the screen shows colour 1
  sprinkle (out) {
    for (const [x, y, colour] of this.stars) {
      const at = y * out.width + x
      if (y < out.height && out.pixels[at] === 1) out.pixels[at] = colour
    }
  }

  // The deck's colours as the server says they are shown, the copper's as the ship's palette has them
  deckColours (s) {
    const base = this.deckPalettes[s.palette] || this.deckPalettes[0]
    return this.coloursPalette(s.deckColours.map((c, i) => (COPPER.includes(i) ? base[i] : c)))
  }

  // The palette the server says is shown, made again only when it changes
  coloursPalette (colours) {
    const key = colours.join('')
    if (!this.shown || this.shown.key !== key) this.shown = { key, palette: PlayScreen.palette(colours.concat(this.spriteColours)) }
    return this.shown.palette
  }
}
