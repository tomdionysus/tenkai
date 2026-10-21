// A piece of the deck's furniture: made when its row of the deck comes into view, it claims a group of overlays of its
// kind (its look on the map and, when solid, its walls) and lays them, watches for what it reacts to, and packs up
// (its overlays lifted, its group given back, made again when its row next comes into view) once it is far above or
// below the screen. Most kinds are this and a reaction; a door is its own (see Door).

import { Thing } from './Thing.ts'
import type { Deck } from './Deck.ts'
import type { FurnitureGroup, Overlay } from './FurnitureGroups.ts'
import type { FurnitureKind } from './FurnitureMaker.ts'
import type { Turns } from './types.ts'

/** What a piece of furniture is made with. */
export interface FixtureOptions {
  kind: FurnitureKind
  entry: number
  x: number
  y: number
  deck: Deck
}

const HALF_CELL = 4 // an overlay's place is measured to the middle of its cell
const DECK_WIDTH = 0x140
const DECK_HEIGHT = 0x600
const OFF_ABOVE = -128 // how far off the screen a piece may go before it packs up
const OFF_BELOW = 328

export class Fixture extends Thing {
  declare kind: FurnitureKind
  declare entry: number
  declare deck: Deck
  declare group: FurnitureGroup | null
  declare screenY: number

  /**
   * @param options
   * @param options.kind its kind: { code (its group's kind), box, watch (the contact kinds it reacts to),
   *   group (whether it has overlays), lays ('all', or the overlays' numbers), stays (never packs up), look (see
   *   FurnitureMaker) }
   * @param options.entry the listing it was made from
   * @param options.x its place on the deck, in pixels
   * @param options.y
   * @param options.deck
   */
  constructor ({ kind, entry, x, y, deck }: FixtureOptions) {
    super({ x: x << 16, y: y << 16 })
    this.kind = kind
    this.entry = entry
    this.deck = deck
    this.group = null
    this.screenY = 0
    // A door, a console, the trap and the touch light are unseen until touched
    this.hidden = !!kind.unseen
    this.onDeck = true
    const look = kind.look || {}
    this.draw = look.draw || 0
    this.frameBase = look.frameBase || 0
    this.offset = look.offset || 0
    this.depth = look.depth || 0
  }

  * life (): Turns {
    const look = this.kind.look || {}
    if (look.idle) this.animate(look.idle)
    if (this.kind.group && !this.claim()) {
      this.notVisited()
      return
    }
    // A piece with pictures of its own has a group (claimed above)
    if (look.pictures !== undefined) this.deck.groups.picture(this.group as FurnitureGroup, look.pictures)
    this.lay()
    this.deck.contacts.give(this, 0, this.kind.box)
    this.watching = this.kind.watch || 0
    yield * this.idle()
  }

  // Waiting, packing up when far off the screen
  * idle (): Turns {
    this.toScreen()
    yield
    for (;;) {
      if (!this.kind.stays && (this.screenY < OFF_ABOVE || this.screenY > OFF_BELOW)) {
        this.packUp()
        return
      }
      this.toScreen()
      yield
    }
  }

  claim (): boolean {
    this.group = this.deck.groups.claim(this.kind.code, this)
    return this.group !== null
  }

  // Its overlays laid on the map (those its kind lays)
  lay (which = this.kind.lays): void {
    if (!this.group) return
    this.group.overlays.forEach((o, i) => {
      if (which === 'all' || (which && which.includes(i))) this.layOverlay(o)
    })
  }

  layOverlay (o: Overlay): void {
    const x = o.across + this.px + HALF_CELL
    const y = o.down + this.py + HALF_CELL
    if (x < 0 || x >= DECK_WIDTH || y < 0 || y >= DECK_HEIGHT) return
    const cell = this.deck.map.cellAt(x, y)
    if (!o.laid) this.deck.map.lay(cell, o)
    o.laid = true
    o.cell = cell
    o.hidden = false
  }

  /** Its overlays lifted off the map. */
  liftOverlays (): void {
    if (!this.group) return
    for (const o of this.group.overlays) {
      const was = o.laid
      o.laid = false
      if (was) this.deck.map.lift(o.cell, o)
      o.hidden = false
    }
  }

  /** Its laid overlays hidden (they stop nothing). */
  hideOverlays (): void {
    if (!this.group) return
    for (const o of this.group.overlays) if (o.laid) o.hidden = true
  }

  /** Gone until its row next comes into view. */
  packUp (): void {
    this.liftOverlays()
    if (this.group) this.deck.groups.release(this.group)
    this.group = null
    this.notVisited()
  }

  // Not made on this visit, so its row makes it again
  notVisited (): void {
    this.deck.unvisit(this.entry)
  }

  toScreen (): void {
    this.screenY = Fixture.signed16(this.deck.screenY(this.py))
  }

  static signed16 (v: number): number { return (v << 16) >> 16 }
}
