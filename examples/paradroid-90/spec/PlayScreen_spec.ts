import { describe, it, expect } from 'vitest'
import { IndexedSurface } from '../../../index.ts'
import { PlayScreen } from '../src/PlayScreen.ts'
import type { DeckPicture } from '../src/DeckPicture.ts'
import type { ObjectPainter } from '../src/ObjectPainter.ts'
import type { PanelPainter } from '../src/PanelPainter.ts'
import type { LetterPainter } from '../src/LetterPainter.ts'
import type { Star, VoyageView } from '../common/types.ts'

// Two deck palettes: 16 greys (colour n is n n n), and 16 reds; the sprites' colours all blue
const GREYS = Array.from({ length: 16 }, (_, n) => n.toString(16).repeat(3))
const REDS = Array.from({ length: 16 }, (_, n) => n.toString(16) + '00')
const SPRITES = new Array(16).fill('00f')

// The deck's picture: each line's pixels the line's number (wrapping at 256)
function deckPicture () {
  const surface = new IndexedSurface({ width: 320, height: 40 })
  for (let y = 0; y < 40; y++) surface.fill(0, y, 320, 1, y)
  return { surface, updates: [] as unknown[][], update (deck: number, cells: unknown) { this.updates.push([deck, cells]) } }
}

function setup (state: unknown, stars: Star[] = []) {
  const surface = new IndexedSurface({ width: 320, height: 20 })
  const calls: unknown[][] = []
  const objects = { object: (out: IndexedSurface, what: unknown) => calls.push(['object', what]), paint: (out: IndexedSurface, list: unknown) => calls.push(['objects', list]) }
  const panel = { paint: (out: IndexedSurface, p: unknown) => calls.push(['panel', p]), colours: {} }
  const letters = { paint: (out: IndexedSurface, list: unknown, inks: unknown, waves: unknown) => calls.push(['letters', list, inks, waves]) }
  const deck = deckPicture()
  // The state as given (the parts a case looks at)
  const client = { state: state as VoyageView | null }
  // The fakes stand in for the painters
  const screen = new PlayScreen({ surface, client, deck: deck as unknown as DeckPicture, objects: objects as unknown as ObjectPainter, panel: panel as unknown as PanelPainter, letters: letters as unknown as LetterPainter, stars, deckPalettes: [GREYS, REDS], spriteColours: SPRITES })
  return { screen, surface, calls, deck, client }
}

describe('PlayScreen', () => {
  it('should make a palette of 32 from the deck\'s colours and the sprites\'', () => {
    const p = PlayScreen.palette(GREYS.concat(SPRITES))
    expect(p.size).toEqual(32)
    expect(p.get(1)).toEqual([17, 17, 17])
    expect(p.get(15)).toEqual([255, 255, 255])
    expect(p.get(16)).toEqual([0, 0, 255])
  })

  it('should give each palette made its own id', () => {
    const a = PlayScreen.palette(GREYS)
    const b = PlayScreen.palette(GREYS)
    expect(a.id).not.toEqual(b.id)
  })

  it('should clear the screen and keep the first palette before any state', () => {
    const { screen, surface, calls } = setup(null)
    surface.fill(0, 0, 10, 10, 9)
    expect(screen.draw()).toBe(screen.palettes[0])
    expect(surface.get(0, 0)).toEqual(0)
    expect(calls).toEqual([])
  })

  it('should show the deck from row 8 down at its scroll, with the objects and the panel over it', () => {
    const state = { mode: 'play', deck: 2, cells: { 5: 'x' }, scrollY: 10, objects: [[4]], panel: { score: '1' }, palette: 1 }
    const { screen, surface, calls, deck } = setup(state)
    const palette = screen.draw()
    expect(deck.updates).toEqual([[2, { 5: 'x' }]])
    expect(surface.get(0, 7)).toEqual(0)
    expect(surface.get(0, 8)).toEqual(10)
    expect(surface.get(319, 19)).toEqual(21)
    expect(calls).toEqual([['objects', [[4]]], ['panel', { score: '1' }]])
    expect(palette).toBe(screen.palettes[1])
  })

  it('should fall back to the first deck palette for one it does not have', () => {
    const { screen } = setup({ mode: 'play', scrollY: 0, palette: 9 })
    expect(screen.draw()).toBe(screen.palettes[0])
  })

  it('should fill a screen of the game\'s own with colour 1, without the deck or panel', () => {
    const { screen, surface, calls, deck } = setup({ mode: 'title' })
    screen.draw()
    expect(surface.get(0, 0)).toEqual(1)
    expect(surface.get(319, 19)).toEqual(1)
    expect(deck.updates).toEqual([])
    expect(calls).toEqual([['objects', []]])
  })

  it('should leave the clear screen in colour 0', () => {
    const { screen, surface } = setup({ mode: 'clear' })
    screen.draw()
    expect(surface.get(5, 5)).toEqual(0)
  })

  it('should draw the record in order: kept objects, blocks and letters', () => {
    const block = { x: 1, y: 2, width: 2, height: 1, hex: 'ab' }
    const record = [['b', [4, 0]], ['p', block], ['t', [65, 0, 0]]]
    const { screen, surface, calls } = setup({ mode: 'title', record, inks: ['00'], waves: [[1]] })
    screen.draw()
    expect(calls[0]).toEqual(['object', [4, 0]])
    expect(calls[1]).toEqual(['letters', [[65, 0, 0]], ['00'], [[1]]])
    expect(calls[2]).toEqual(['objects', []])
    expect(surface.get(1, 2)).toEqual(10)
    expect(surface.get(2, 2)).toEqual(11)
  })

  it('should leave out the rows of a block off the screen', () => {
    const { screen, surface } = setup({ mode: 'title' })
    screen.draw()
    screen.block(surface, { x: 0, y: 18, width: 1, height: 4, hex: '2345' })
    expect(surface.get(0, 18)).toEqual(2)
    expect(surface.get(0, 19)).toEqual(3)
    expect(surface.pixels.length).toEqual(320 * 20)
  })

  it('should leave out the columns of a block off the screen', () => {
    const { screen, surface } = setup({ mode: 'title' })
    screen.draw()
    screen.block(surface, { x: 319, y: 0, width: 2, height: 1, hex: '23' })
    expect(surface.get(319, 0)).toEqual(2)
    expect(surface.get(0, 1)).toEqual(1)
  })

  it('should sprinkle the stars only where the screen shows colour 1', () => {
    const stars: Star[] = [[0, 0, 5], [1, 0, 6], [0, 30, 7]]
    const block = { x: 1, y: 0, width: 1, height: 1, hex: '3' }
    const { screen, surface } = setup({ mode: 'title', screenData: { stars: true } }, stars)
    screen.draw()
    expect(surface.get(0, 0)).toEqual(5)
    screen.block(surface, block)
    screen.sprinkle(surface)
    expect(surface.get(1, 0)).toEqual(3)
  })

  it('should show a screen of the game\'s own in the colours the server says, made again only when they change', () => {
    const { screen, client } = setup({ mode: 'title', colours: GREYS })
    const first = screen.draw()
    expect(first.get(2)).toEqual([34, 34, 34])
    expect(first.get(16)).toEqual([0, 0, 255])
    expect(screen.draw()).toBe(first)
    client.state = { mode: 'title', colours: REDS } as VoyageView
    const second = screen.draw()
    expect(second).not.toBe(first)
    expect(second.get(2)).toEqual([34, 0, 0])
  })

  it('should keep the palette it had when a screen of its own sends no colours', () => {
    const { screen } = setup({ mode: 'title' })
    expect(screen.draw()).toBe(screen.palettes[0])
  })

  it('should give the colour bars as palettes from their lines, a colour kept until set again', () => {
    const { screen } = setup(null)
    const base = screen.palettes[0]
    const regions = screen.barRegions([[10, 'f00', null], [20, null, '0f0'], [30, '00f', null]], base)
    expect(regions.map((r) => r.from)).toEqual([10, 20, 30])
    expect(regions[0].palette.get(2)).toEqual([255, 0, 0])
    expect(regions[0].palette.get(3)).toEqual([51, 51, 51])
    expect(regions[1].palette.get(2)).toEqual([255, 0, 0])
    expect(regions[1].palette.get(3)).toEqual([0, 255, 0])
    expect(regions[2].palette.get(2)).toEqual([0, 0, 255])
    expect(regions[2].palette.get(3)).toEqual([0, 255, 0])
    expect(base.get(2)).toEqual([34, 34, 34])
  })

  it('should make a bar palette once for the same colours', () => {
    const { screen } = setup(null)
    const base = screen.palettes[0]
    expect(screen.barPalette(base, 'f00', null)).toBe(screen.barPalette(base, 'f00', null))
    expect(screen.barPalette(base, 'f00', null)).not.toBe(screen.barPalette(base, '0f0', null))
  })

  it('should keep the bar regions of the state drawn', () => {
    const { screen } = setup({ mode: 'title', bars: [[50, 'fff', null]] })
    screen.draw()
    expect(screen.regions.length).toEqual(1)
    expect(screen.regions[0].from).toEqual(50)
    expect(screen.regions[0].palette.get(2)).toEqual([255, 255, 255])
  })

  describe('spriteRegions', () => {
    const SPRITE_ROWS = { 3: new Array(16).fill('f00'), 4: new Array(16).fill('0f0') }

    it('should keep the regions when no row changes the sprites\' colours', () => {
      const { screen } = setup(null)
      const regions = [{ from: 2, palette: screen.palettes[1] }]
      expect(screen.spriteRegions(regions, screen.palettes[0], {})).toBe(regions)
    })

    it('should lay a row\'s sprite colours over its palette, the row after going back', () => {
      const { screen } = setup(null)
      const base = screen.palettes[0]
      const out = screen.spriteRegions([], base, SPRITE_ROWS)
      expect(out.map((r) => r.from)).toEqual([3, 4, 5])
      expect(out[0].palette.get(16)).toEqual([255, 0, 0])
      expect(out[0].palette.get(1)).toEqual(base.get(1))
      expect(out[1].palette.get(31)).toEqual([0, 255, 0])
      expect(out[2].palette).toBe(base)
    })

    it('should lay them over a colour bar\'s palette that reaches the row', () => {
      const { screen } = setup(null)
      const bar = screen.palettes[1]
      const out = screen.spriteRegions([{ from: 1, palette: bar }], screen.palettes[0], { 3: SPRITE_ROWS[3] })
      expect(out.map((r) => r.from)).toEqual([1, 3, 4])
      expect(out[1].palette.get(2)).toEqual(bar.get(2))
      expect(out[1].palette.get(20)).toEqual([255, 0, 0])
      expect(out[2].palette).toBe(bar)
    })

    it('should make each mix once', () => {
      const { screen } = setup(null)
      const a = screen.spriteRegions([], screen.palettes[0], { 3: SPRITE_ROWS[3] })
      const b = screen.spriteRegions([], screen.palettes[0], { 3: SPRITE_ROWS[3] })
      expect(a[0].palette).toBe(b[0].palette)
    })
  })
})
