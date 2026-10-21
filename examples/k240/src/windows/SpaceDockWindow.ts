// The orbital space dock's window (the ship yard's layout): the deep-space ships (DESTRUCTOR, TERMINATOR and FLEET
// BATTLESHIP with their blueprints, TRANSPORTER) with their equipment, 1-3 at a time (1-6 with the construction
// droids), no warp generator on the two big ones; EXIT gives the dock the job. The original opens it from the space
// view, clicking the dock in orbit; a dock at work shows its queue instead. Opened with `{ order: true }` (or by the
// command centre's 48 with its `{ building }`) it is the order for the dock itself (ORBITAL SPACE DOCK, one, no
// surface weapons and no warp generator).

import { ShipDesignWindow } from './ShipDesignWindow.ts'
import type { WindowLayout } from '../../common/types.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WindowOptions, WithGui } from '../types.ts'

export class SpaceDockWindow extends ShipDesignWindow {
  declare ordering: boolean
  declare base: WindowLayout | null

  constructor ({ gui }: WithGui) {
    super({ gui })
    this.ordering = false
    this.base = this.descriptor
  }

  static get KINDS (): string[] { return ['DESTRUCTOR', 'TERMINATOR', 'TRANSPORTER', 'FLEET BATTLESHIP'] }
  // The kinds that need their blueprint
  static get BLUEPRINTS (): string[] { return ['TERMINATOR', 'FLEET BATTLESHIP'] }
  // The command centre's order for the dock: its bar without the kind's arrows
  static get ORDER_BUTTONS (): number[][] { return [[25, 248, 141], [24, 214, 157], [41, 248, 157], [10, 282, 157]] }
  // Equipment never fitted to the dock (the surface weapons: ion cannon to vortex mine)
  static get SURFACE (): number[] { return [0, 1, 2, 3, 4] }
  static get WARP (): number { return 9 }

  get kinds (): string[] {
    if (this.ordering) return ['ORBITAL SPACE DOCK']
    const owned = this.state.corporation.blueprints
    return SpaceDockWindow.KINDS.filter((k) => !SpaceDockWindow.BLUEPRINTS.includes(k) || owned.includes(k))
  }

  get most (): number {
    return this.ordering ? 1 : super.most
  }

  offered (n: number): boolean {
    if (!super.offered(n)) return false
    if (this.ordering) return !SpaceDockWindow.SURFACE.includes(n) && n !== SpaceDockWindow.WARP
    const k = this.ships.kind(this.kind)
    return !(n === SpaceDockWindow.WARP && k && k.index >= 6)
  }

  /** `{ order: true }` or the command centre's `{ building }`: the order for the dock itself; else the dock's ships. */
  openWith ({ order = false, building = null }: WindowOptions = {}): void {
    order = order || !!building
    const a = this.state.watching
    if (!a || !a.colony) return
    if (!order && a.colony.dockJob) {
      if (this.gui.windows) this.gui.windows.open('shipYardQueue', { dock: true })
      return
    }
    this.ordering = !!order
    this.descriptor = order
      ? Object.assign({}, this.base, { buttons: SpaceDockWindow.ORDER_BUTTONS.map(([icon, x, y]) => ({ icon, x, y, w: 32, h: 15 })) })
      : this.base
    this.kindAt = 0
    this.reset()
    this.show()
  }

  acts (): WindowActs {
    const acts = super.acts()
    if (this.ordering) acts[25] = () => { this.count = this.count ? 0 : 1 }
    return acts
  }

  order (): void {
    const a = this.state.watching
    if (!a) return
    // The dock always offers a kind (two need no blueprint)
    this.session.act({ type: 'dock', slot: a.slot, ship: this.kind!, weapons: this.weapons, count: this.count })
  }
}
