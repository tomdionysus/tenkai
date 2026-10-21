// The herald's "Select your House", as the original shows it (OpenDUNE's GUI_PickHouse; HERALD.ENG in its own colours,
// checked against the emulator's capture build/shots/mentat/choice-*): a click on a house's crest and name plate (96 x
// 104 from (16, 56), (112, 56) and (208, 56): Atreides, Ordos, Harkonnen) chooses it. A full-screen ModalScreen
// between battles.

import { Palette } from '../../../index.ts'
import type { GameEngine, IndexedSurface } from '../../../index.ts'
import { ModalScreen } from './ModalScreen.ts'
import type { Layout } from './Layout.ts'
import type { Orders } from './Orders.ts'
import type { ColouredPicture } from './CampaignArt.ts'

/** The options of a {@link HouseScreen}. */
export interface HouseScreenOptions {
  engine: GameEngine
  layout: Layout
  orders: Orders
  herald: ColouredPicture
}

export class HouseScreen extends ModalScreen {
  declare herald: ColouredPicture
  declare chosen: ((house: number) => void) | null

  /**
   * @param options
   * @param options.engine
   * @param options.layout
   * @param options.herald HERALD.ENG: `{ surface, colours }`
   * @param options.orders
   */
  constructor ({ engine, layout, orders, herald }: HouseScreenOptions) {
    super({ engine, layout, orders, width: 320, height: 200, palettes: { palette: Palette.fromCSS(herald.colours), regions: [] }, holds: false })
    this.herald = herald
    this.chosen = null
    for (const c of HouseScreen.CRESTS) {
      this.hotspots.add({ rect: [c.x, c.y, c.x + HouseScreen.WIDTH, c.y + HouseScreen.HEIGHT], onClick: () => this.choose(c.house) })
    }
  }

  // The crests, left to right, and the house each is (Atreides 1, Ordos 2, Harkonnen 0)
  static get CRESTS () { return [{ x: 16, y: 56, house: 1 }, { x: 112, y: 56, house: 2 }, { x: 208, y: 56, house: 0 }] }
  static get WIDTH () { return 96 }
  static get HEIGHT () { return 104 }

  /** Shows the choice; `chosen` is called with the house. `from`: the colours shown before, to fade from. */
  ask (chosen: (house: number) => void, from: string[] | null = null): void {
    this.chosen = chosen
    this.colour(this.herald.colours, from || new Array(32).fill('#000000'))
    this.show()
  }

  /** A house chosen: the screen stays until the campaign moves on (the next screen fades from its colours). */
  choose (house: number): void {
    const chosen = this.chosen
    this.chosen = null
    if (chosen) chosen(house)
  }

  paint (frame: IndexedSurface): void {
    frame.clear(0)
    frame.blit(this.herald.surface, { dx: 0, dy: 0 })
  }
}
