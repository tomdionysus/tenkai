// What a player sees, as the clients draw it (src/PlayScreen): the screen it is at, and on a deck the
// deck and its palette (which of the ship's six, and its colours as shown: faded, flashed, cleared), its view's top line, every cell with furniture laid on it (its tile and its overlays, the
// one on top first, which the clients compose: see src/CellPainter), the things to draw in drawing order
// on its view, and the panel's values. Off its deck at once (its droid's end), the player's screen keeps the deck as it
// last saw it, as the original's stays on the screen once it stops.

import { ShipColours } from '../../common/ShipColours.ts'
import type { ShipPaletteName } from '../../common/ShipColours.ts'
import type { Player } from '../../common/Player.ts'
import type { DeckScene, FurnishedCell, PanelValues, SceneSnapshot } from '../../common/types.ts'
import type { Voyager } from './Voyager.ts'
import type { Fade, PaletteName } from './Fade.ts'
import type { DeckMap } from './DeckMap.ts'
import type { Deck } from './Deck.ts'
import type { ViewLine } from './types.ts'

const DECK_NUMBER = 0xf
const SCORE_DIGITS = 8
const TILE_SHIFT = 5 // a cell's tile code: the tile's number times 32
const TILE_NUMBER = 0x3ff // the tile's number, its wall bits left out

export class Scene {
  declare voyager: Voyager
  declare last: DeckScene | null

  /** @param voyager the player */
  constructor (voyager: Voyager) {
    this.voyager = voyager
    /** The deck as the player last saw it. */
    this.last = null
  }

  snapshot (): SceneSnapshot {
    const v = this.voyager
    const out: SceneSnapshot = Object.assign({ mode: v.mode, screenData: v.screenData, tune: v.sounds.playing, objects: v.display.pictures(), colours: this.colours(v.fade) }, v.display.snapshot(v.fade.level))
    if (v.mode === 'play' && v.deck && v.view) {
      this.last = this.deck()
      Object.assign(out, this.last)
    } else if (v.mode === 'play' && this.last) Object.assign(out, this.last)
    return out
  }

  // The deck the player is on, on its view
  deck (): DeckScene {
    const v = this.voyager
    const p = v.player
    // Seen while the player plays on its deck, on its view
    const deck = v.deck as Deck
    const view = v.view as ViewLine
    return {
      deck: p.deck,
      palette: deck.ship.palette,
      deckColours: this.deckColours(v.fade, deck.ship.palette),
      cleared: deck.ship.robots[p.deck & DECK_NUMBER] === 0,
      scrollY: view.y,
      cells: this.cells(deck.map),
      panel: this.panel(p)
    }
  }

  // The deck's 16 colours as shown (12-bit RGB as hex): the ship's palette the fade names (the deck's own, the flash's or
  // the cleared deck's) at its level
  deckColours (fade: Fade, index: number): string[] {
    return ShipColours.shown(this.voyager.voyage.shipColours.of(index, Scene.shipPalette(fade.palette)), fade.level, fade.toward)
  }

  // The screen's 16 colours (12-bit RGB as hex) at the fade's level: the palette as loaded, its shades the ship's
  // once a ship has been begun (the original makes its palettes then)
  colours (fade: Fade): string[] | null {
    const v = this.voyager
    const place = typeof fade.palette === 'number' ? fade.palette : v.palettes[fade.palette]
    if (!place) return null
    let colours = v.data.tables.palettes.of(place).colours
    const ship = v.voyage.ship
    if (typeof fade.palette !== 'number' && ship.coloured) colours = v.voyage.shipColours.onto(colours, ship.palette, Scene.shipPalette(fade.palette))
    return ShipColours.shown(colours, fade.level, fade.toward)
  }

  /** Which of the ship's palettes a screen's palette is ('other', 'cleared'; the rest the deck's). */
  static shipPalette (name: PaletteName | number): ShipPaletteName {
    return name === 'other' || name === 'cleared' ? name : 'deck'
  }

  /** Every cell with overlays laid on it: { cell: [tile number, [[overlay picture, flags], ...]] }, the top one first. */
  cells (map: DeckMap): Record<string, FurnishedCell> {
    const out: Record<string, FurnishedCell> = {}
    for (const [cell, list] of map.overlays) {
      if (!list.length) continue
      out[cell] = [(map.tiles[cell] >> TILE_SHIFT) & TILE_NUMBER, list.map((o) => [o.picture, o.flags])]
    }
    return out
  }

  panel (p: Player): PanelValues {
    return {
      score: String(p.score).padStart(SCORE_DIGITS, '0'),
      energy: p.shownEnergy,
      most: p.shownMax,
      form: p.form,
      alert: p.alert & 0xff
    }
  }
}
