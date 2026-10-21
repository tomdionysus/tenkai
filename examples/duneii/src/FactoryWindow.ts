// The factory window a yard or factory opens (a click on its picture in the panel), as the Amiga original shows it
// (reference/factory, the emulator's pictures): the window's art baked from the original's screen
// (tools/bake-factory.mjs), the chosen item's name and cost in the caption, its picture (frame 0 of its WSA) in its
// own colours (the band of lines 42-173 takes colours 1-15 from the picture's palette), a yard's footprint grid over
// the picture, and the strip of items along the bottom with the chosen one framed, scrolled by its arrows. Build
// This makes the chosen item what the structure builds next (the server's 'choose'); Resume Game closes. Buttons act
// on release over them, drawn held down while pressed. An item one upgrade away is shown as the original shows it:
// its picture in greys (and its icon in the strip, in sixteen true greys added after the strip band's own colours),
// NEED STRUCTURE UPGRADE and the upgrade's cost (half the structure's, when it can be upgraded
// now at full hit points) or Repair structure first, in red; Build This does nothing for it (the panel's Upgrade
// button upgrades). A ModalScreen (a Tenkai IndexedScreen centred over the play screen) the size of the original's
// screen. The game goes on while it shows (the original stops its timer, which would stop every player's game).
//
// A starport's window is CHOAM's (OpenDUNE's starport mode): its items are the units in stock (out of stock ones in
// greys, OUT OF STOCK), at today's prices, each with the number picked (Qty in the caption). + picks one more while
// there is stock and credits (shown spent at once), - one fewer; Send Order (in Build This's place) sends the order,
// and Resume Game closes and gives the credits back. The Amiga's starport buttons are not baked yet: +, - and Send
// Order are drawn as the window's own buttons (Build This's, its label wiped), + and - in the left column.

import { Palette } from '../../../index.ts'
import type { FontDrawOptions, GameEngine, Hotspot, IndexedFont, IndexedSheet, IndexedSurface, PaletteRegion } from '../../../index.ts'
import type { Box, FactoryLayout, StructureSnapshot } from '../common/types.ts'
import { ModalScreen } from './ModalScreen.ts'
import type { ScreenPalettes } from './ModalScreen.ts'
import type { CreditsCounter } from './CreditsCounter.ts'
import type { FactoryArt } from './FactoryArt.ts'
import type { FactoryOffer, OfferItem } from './FactoryOffer.ts'
import type { Layout } from './Layout.ts'
import type { Orders } from './Orders.ts'
import type { PictureStore } from './PictureStore.ts'

/** The window's buttons' hotspots, by name. */
export type FactorySpots = Record<'buildthis' | 'plus' | 'minus' | 'resume' | 'left' | 'right', Hotspot>

/** The options of a {@link FactoryWindow}. */
export interface FactoryWindowOptions {
  engine: GameEngine
  layout: Layout
  orders: Orders
  palettes: ScreenPalettes
  offer: FactoryOffer
  counter: CreditsCounter
  art: FactoryArt
  messageFont: IndexedFont
  sprites: IndexedSheet
  strings: string[]
  store: PictureStore
}

export class FactoryWindow extends ModalScreen {
  declare offer: FactoryOffer
  declare counter: CreditsCounter
  declare art: FactoryLayout
  declare backdrop: IndexedSurface
  declare down: Record<string, IndexedSurface>
  declare messageFont: IndexedFont
  declare sprites: IndexedSheet
  declare strings: string[]
  declare store: PictureStore
  declare spots: FactorySpots
  /** The palettes made for the last item shown, and what they were made for */
  declare cached?: PaletteRegion[]
  declare paletteKey?: string
  /** The strip band's colours as greys, once made */
  declare greyTable?: number[]

  /**
   * @param options
   * @param options.engine
   * @param options.layout
   * @param options.art The window's baked art
   * @param options.messageFont
   * @param options.sprites
   * @param options.strings DUNE.ENG
   * @param options.store The items' pictures
   * @param options.counter The top bar's credits counter, drawn here too
   * @param options.orders
   * @param options.palettes The play screen's palettes (replaced by its own while it shows)
   * @param options.offer What the window offers: its items, the one chosen, the starport's picks
   */
  constructor ({ engine, layout, orders, palettes, offer, counter, art, messageFont, sprites, strings, store }: FactoryWindowOptions) {
    super({ engine, layout, orders, width: FactoryWindow.WIDTH, height: FactoryWindow.HEIGHT, palettes, why: 'window', holds: false, border: true })
    this.offer = offer
    this.counter = counter
    this.art = art.layout
    this.backdrop = art.background
    this.down = art.down
    this.messageFont = messageFont
    this.sprites = sprites
    this.strings = strings
    this.store = store
    this.bind()
  }

  get structure (): StructureSnapshot | null { return this.offer.structure }
  get items (): OfferItem[] { return this.offer.items }
  get item (): OfferItem | undefined { return this.offer.item }
  get selected (): number { return this.offer.selected }
  get base (): number { return this.offer.base }
  get yard (): boolean { return this.offer.yard }
  get starport (): boolean { return this.offer.starport }
  /** What the starport's picks have spent so far (the top bar's counter shows it gone). */
  get spent (): number { return this.offer.spent }

  static get WIDTH () { return 320 }
  static get HEIGHT () { return 200 }

  // DUNE.ENG's Qty, OUT OF STOCK, Send Order
  static get QTY () { return 179 }
  static get QTY_WIDEST () { return 180 }
  static get OUT_OF_STOCK () { return 185 }
  static get SEND_ORDER () { return 190 }
  // The starport's buttons: the face and outline of Build This (its whole box), the label's colours, and where
  // + and - go in the left column
  static get BUTTON (): Box { return { x: 88, y: 162, width: 112, height: 13 } }
  static get FACE () { return 28 }
  static get INK () { return 31 }
  static get SHADE () { return 25 }
  static get PLUS (): Box { return { x: 10, y: 74, width: 40, height: 13 } }
  static get MINUS (): Box { return { x: 54, y: 74, width: 40, height: 13 } }
  static get COST () { return 177 }
  static get COST_WIDEST () { return 178 }
  static get GRID () { return 64 }
  static get CELL () { return 24 }
  static get CAPTION_RIGHT () { return 295 }
  // DUNE.ENG, and the red of the picture's band
  static get NEED_UPGRADE () { return 186 }
  static get UPGRADE_COST () { return 187 }
  static get REPAIR_FIRST () { return 333 }
  static get RED () { return 17 }

  /** Opens the window for a structure: its offer, with each item's picture loaded. */
  async show (structure?: StructureSnapshot | null): Promise<boolean> {
    // Opened for the selected structure
    if (!this.offer.open(structure!)) return false
    for (const item of this.items) item.picture = await this.store.picture(item.info.wsa)
    super.show()
    return true
  }

  close (): void {
    super.close()
    this.offer.close()
  }

  select (index: number): void {
    this.offer.select(index)
  }

  bind (): void {
    const b = this.art.buttons
    this.spots = {
      buildthis: this.hotspots.add({ box: b.buildthis.hit, onClick: () => (this.starport ? this.sendOrder() : this.buildThis()) }),
      plus: this.hotspots.add({ box: FactoryWindow.PLUS, enabled: () => this.starport, onClick: () => this.more(1) }),
      minus: this.hotspots.add({ box: FactoryWindow.MINUS, enabled: () => this.starport, onClick: () => this.more(-1) }),
      resume: this.hotspots.add({ box: b.resume.hit, onClick: () => this.close() }),
      left: this.hotspots.add({ box: b.left.hit, onClick: () => this.select(this.selected - 1) }),
      right: this.hotspots.add({ box: b.right.hit, onClick: () => this.select(this.selected + 1) })
    }
    const s = this.art.strip
    for (let k = 0; k < s.slots; k++) {
      this.hotspots.add({ rect: [s.x + k * s.step, s.y, s.x + k * s.step + 32, s.y + 24], onClick: () => this.select(this.base + k) })
    }
  }

  /** Build This: the chosen item made what the structure builds next, and the window closed. */
  buildThis (): void {
    const order = this.offer.choice()
    if (!order) return
    this.orders.send(order)
    this.close()
  }

  /** The starport's + and -: one more of the chosen unit, or one fewer. */
  more (step: number): void {
    this.offer.more(step)
  }

  /** The starport's Send Order: the units picked bought (the server takes the credits), and the window closed. */
  sendOrder (): void {
    const order = this.offer.purchase()
    if (!order) return
    this.orders.send(order)
    this.close()
  }

  /**
   * One of the starport's buttons: Build This's box (its face and outline, from both its ends for a narrower one),
   * the label wiped and another written in its place, a pixel down and right while held.
   */
  button (frame: IndexedSurface, r: Box, text: string, down: boolean): void {
    const b = FactoryWindow.BUTTON
    const half = r.width >> 1
    const bg = this.backdrop
    frame.blit(bg, { sx: b.x, sy: b.y, w: half, h: b.height, dx: r.x, dy: r.y })
    frame.blit(bg, { sx: b.x + b.width - (r.width - half), sy: b.y, w: r.width - half, h: b.height, dx: r.x + half, dy: r.y })
    frame.fill(r.x + 2, r.y + 2, r.width - 4, b.height - 3, FactoryWindow.FACE)
    const font = this.messageFont
    const x = r.x + (r.width >> 1) + (down ? 1 : 0)
    const y = r.y + 3 + (down ? 1 : 0)
    font.draw(frame, text, x + 1, y + 1, { colours: { 1: FactoryWindow.SHADE }, align: 'center' })
    font.draw(frame, text, x, y, { colours: { 1: FactoryWindow.INK }, align: 'center' })
  }

  /** The scene's palettes while the window shows: the gold bands, the picture's band with the item's colours, the game's. */
  palettes (): PaletteRegion[] {
    const p = this.art.palettes
    const band = p[2].colours.slice()
    const own = this.item && this.item.picture ? this.item.picture.colours : null
    const grey = !!this.item && this.item.available === -1
    if (own) for (let i = p[2].itemColours[0]; i <= p[2].itemColours[1]; i++) band[i] = grey ? FactoryWindow.greyOf(own[i]) : own[i]
    const key = this.selected + ':' + grey + ':' + (own ? own.join('') : '')
    if (this.paletteKey !== key || !this.cached) {
      this.paletteKey = key
      this.cached = [
        { from: 0, palette: Palette.fromCSS(p[0].colours) },
        { from: p[1].from, palette: Palette.fromCSS(p[1].colours) },
        { from: p[2].from, palette: Palette.fromCSS(band) },
        { from: p[3].from, palette: Palette.fromCSS(p[3].colours.concat(FactoryWindow.GREYS)) }
      ]
    }
    return this.cached
  }

  /**
   * A colour table for the strip's band: each of its colours drawn as the true grey (the greys added after its own
   * colours) of its brightness. Made once.
   */
  greys (): number[] {
    if (this.greyTable) return this.greyTable
    const colours = this.art.palettes[3].colours
    const last = FactoryWindow.GREYS.length - 1
    this.greyTable = colours.map((c) => colours.length + Math.round(parseInt(FactoryWindow.greyOf(c).slice(1, 3), 16) * last / 255))
    return this.greyTable
  }

  /** Sixteen greys from black to white, added after the strip band's colours for the greyed icons. */
  static get GREYS (): string[] {
    const out: string[] = []
    for (let i = 0; i < 16; i++) {
      const h = (i * 17).toString(16).padStart(2, '0')
      out.push('#' + h + h + h)
    }
    return out
  }

  /** A colour ('#rrggbb') as the grey of its brightness. */
  static greyOf (colour: string): string {
    const v = parseInt(colour.slice(1), 16)
    const l = Math.round(0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255))
    const h = l.toString(16).padStart(2, '0')
    return '#' + h + h + h
  }

  paint (frame: IndexedSurface): void {
    // The pointer in the screen's own coordinates (from the moves the engine passes the Screen)
    const pointer = this.pointer
    const art = this.art
    frame.clear(0)
    frame.blit(this.backdrop, { dx: 0, dy: 0 })
    // The window's credits widget sits a pixel right of the play screen's
    this.counter.draw(frame, this.sprites, 1)
    const item = this.item
    if (item) {
      const font = this.messageFont
      const strings = this.strings
      const c = art.caption
      font.draw(frame, strings[item.info.stringIdFull] || item.info.name, c.x + 2, c.y + 2, { colours: { 1: 0 } })
      const widest = font.measure(strings[FactoryWindow.COST_WIDEST])
      font.draw(frame, strings[FactoryWindow.COST].replace('%3d', String(item.cost).padStart(3, ' ')), FactoryWindow.CAPTION_RIGHT - widest, c.y + 2, { colours: { 1: 0 } })
      if (this.starport) {
        const qty = widest + font.measure(strings[FactoryWindow.QTY_WIDEST]) + 2
        font.draw(frame, strings[FactoryWindow.QTY].replace('%2d', String(item.amount).padStart(2, ' ')), FactoryWindow.CAPTION_RIGHT - qty, c.y + 2, { colours: { 1: 0 } })
      }
      const pic = art.picture
      if (item.picture) frame.blit(item.picture.surface, { sx: 0, sy: 0, w: pic.width, h: pic.height, dx: pic.x, dy: pic.y })
      if (this.yard) {
        const sprites = this.sprites
        const gx = pic.x + pic.width - 24
        const gy = pic.y + pic.height - 24
        sprites.draw(frame, FactoryWindow.GRID, gx, gy)
        const [w, h] = ('size' in item.info && item.info.size) || [1, 1]
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sprites.draw(frame, FactoryWindow.CELL, gx + 1 + x * 6, gy + 1 + y * 6)
      }
      if (item.available === -1) {
        const mid = pic.x + (pic.width >> 1)
        const red: FontDrawOptions = { colours: { 1: FactoryWindow.RED }, align: 'center' }
        const cost = this.offer.upgradeCost()
        if (this.starport) font.draw(frame, strings[FactoryWindow.OUT_OF_STOCK] || '', mid, pic.y + 51, red)
        else {
          font.draw(frame, strings[FactoryWindow.NEED_UPGRADE] || '', mid, pic.y + 46, red)
          font.draw(frame, cost ? (strings[FactoryWindow.UPGRADE_COST] || '').replace('%d', String(cost)) : strings[FactoryWindow.REPAIR_FIRST] || '', mid, pic.y + 56, red)
        }
      }
    }
    const s = art.strip
    for (let k = 0; k < s.slots; k++) {
      const it = this.items[this.base + k]
      if (!it) continue
      const x = s.x + k * s.step
      this.sprites.draw(frame, it.info.spriteId, x, s.y, it.available === -1 ? { map: this.greys() } : {})
      // A light line along the top joins an icon to the next
      if (this.items[this.base + k + 1] && k + 1 < s.slots) frame.fill(x + 32, s.y, s.step - 32, 1, 1)
      if (this.base + k === this.selected) {
        frame.outline(x, s.y, 32, 24, s.frame)
        frame.outline(x + 1, s.y + 1, 30, 22, s.frame)
      }
    }
    // A button held down while the pointer is still over it
    const held = (name: keyof FactorySpots) => this.hotspots.held(this.spots[name], pointer.x, pointer.y)
    if (this.starport) {
      const strings = this.strings
      const send = art.buttons.buildthis
      this.button(frame, { x: send.hit.x, y: send.hit.y + 1, width: FactoryWindow.BUTTON.width, height: FactoryWindow.BUTTON.height }, strings[FactoryWindow.SEND_ORDER] || 'Send Order', held('buildthis'))
      this.button(frame, FactoryWindow.PLUS, '+', held('plus'))
      this.button(frame, FactoryWindow.MINUS, '-', held('minus'))
    }
    for (const name of ['buildthis', 'resume', 'left', 'right'] as const) {
      const spot = this.spots[name]
      if (this.starport && name === 'buildthis') continue
      if (!held(name)) continue
      const o = art.buttons[name]
      frame.blit(this.down[name], { dx: o.x, dy: o.y })
    }
  }
}
