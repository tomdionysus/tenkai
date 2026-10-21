// SHIP ORDERS: a ship's status (as SHIP STATUS) and its orders typed in turn from the icons: PATROL ASTEROID, LAND ON
// SURFACE, LAND IN HANGER, GO TO (an asteroid clicked on the belt map), JOIN FLEET (pressed again: the next fleet);
// scouts have GEOLOGICAL SURVEY, SPY MISSION and EXPLORE SPACE (a sector clicked on the map) too, transporters START
// NEW COLONY and the ORE TRANSPORTATION window; destructors and terminators patrol, go and join, battleships go and
// join. A sequence the original does not know answers INVALID INSTRUCTION. EXIT sends the orders (to every ship of
// the selection when it was launched from the ship inventory); 41 clears them.

import type { IndexedSurface } from '../../../../index.ts'
import type { ShipOrder, WindowLayout } from '../../common/types.ts'
import type { WindowActs } from '../GameWindow.ts'
import { ShipStatusWindow } from './ShipStatusWindow.ts'
import { ShipOrderSequence } from '../ShipOrderSequence.ts'
import type { WindowShip, WithGui } from '../types.ts'

/** A kind's bar: its frame, where, and its buttons (icon, x, y). */
export interface OrdersBar {
  frame: string
  x: number
  y: number
  buttons: [number, number, number][]
}

/** The ships launched from the ship inventory, and the asteroid whose hangar they left. */
export interface LaunchedGroup {
  members: WindowShip[]
  slot: number | null
}

export class ShipOrdersWindow extends ShipStatusWindow {
  declare base: WindowLayout
  declare sequence: ShipOrderSequence
  declare group: LaunchedGroup | null
  declare destination: number | null
  declare home: number | null
  declare changed: boolean

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'shipOrders' })
    // Its descriptor is screens.json's
    this.base = this.descriptor!
    this.sequence = new ShipOrderSequence()
    this.group = null
    this.destination = null
    this.home = null
    this.changed = false
    const frames = gui.layout.frames
    if (!frames[ShipOrdersWindow.SCOUT_FRAME]) frames[ShipOrdersWindow.SCOUT_FRAME] = ShipOrdersWindow.scoutFrame()
  }

  // Each kind's bar (the original patches the descriptor): its frame, where, and its buttons (icon, x, y)
  static get BARS (): Record<string, OrdersBar> {
    const exit: [number, number, number][] = [[41, 150, 162], [10, 218, 162]]
    const common: [number, number, number][] = [[40, 150, 128], [42, 184, 128], [47, 218, 128], [31, 150, 145], [34, 218, 145]]
    const scout: [number, number, number][] = [[28, 150, 110], [23, 184, 110], [30, 218, 110]]
    return {
      default: { frame: 'frame7by8', x: 144, y: 120, buttons: exit.concat(common) },
      scout: { frame: ShipOrdersWindow.SCOUT_FRAME, x: 144, y: 104, buttons: scout.concat(exit, common) },
      warship: { frame: 'frame5by8', x: 144, y: 120, buttons: [[41, 150, 162], [10, 184, 162], [40, 150, 128], [34, 184, 128], [31, 150, 145]] },
      transporter: { frame: 'frame5by8', x: 144, y: 120, buttons: [[13, 150, 128], [33, 184, 128], [41, 150, 162], [10, 184, 162], [31, 150, 145], [34, 184, 145]] },
      battleship: { frame: 'frame5by5', x: 144, y: 120, buttons: [[41, 151, 141], [10, 185, 141], [31, 151, 124], [34, 185, 124]] }
    }
  }

  static get KIND_BARS (): Record<string, string> {
    return { SCOUTSHIP: 'scout', DESTRUCTOR: 'warship', TERMINATOR: 'warship', TRANSPORTER: 'transporter', 'FLEET BATTLESHIP': 'battleship' }
  }

  static get SCOUT_FRAME (): string { return 'shipOrdersScoutBar' }

  /** The scouts' taller bar: 7 tiles by 10. */
  static scoutFrame (): number[][] {
    const middle = [7, 25, 25, 25, 25, 25, 8]
    return [[1, 3, 3, 3, 3, 3, 2]].concat(Array.from({ length: 8 }, () => middle.slice()), [[5, 4, 4, 4, 4, 4, 6]])
  }

  // The frame the orders are written in
  static get PANEL (): { frame: string, x: number, y: number } { return { frame: 'engineeringPicture', x: 144, y: 32 } }
  // Where the orders are written, and what follows them on their lines
  static get ORDERS (): { x: number, y: number, destination: number, home: number, homeY: number, sector: number, fleet: number } { return { x: 155, y: 50, destination: 198, home: 218, homeY: 70, sector: 248, fleet: 260 } }
  static get SECTORS (): { size: number, columns: number, rows: number } { return { size: 40, columns: 8, rows: 5 } }
  static get PROMPTS (): { asteroid: number, sector: number } { return { asteroid: 103, sector: 71 } }

  /**
   * A ship's orders: `{ ship }` (a ship over an asteroid or in space), or `{ group, slot }` from the ship inventory:
   * the ships launched ({ id } or { hangar: kind, armour, weapons }), the first shown.
   */
  openWith ({ ship = null, group = null, slot = null }: { ship?: WindowShip | null, group?: WindowShip[] | null, slot?: number | null } = {}): void {
    this.group = group ? { members: group, slot } : null
    const shown = ship || (group && group[0])
    if (!shown) return
    this.ship = shown
    // The ship shown is set: the current one is it, or the state's of its id
    const s = this.current!
    this.sequence.read(s.orders || null, this.fleetOf(s))
    this.destination = s.orders ? s.orders.target : null
    this.home = s.orders && s.orders.home !== null && s.orders.home !== undefined ? s.orders.home : (s.at ?? (this.state.watching ? this.state.watching.slot : null))
    this.changed = false
    const bar = ShipOrdersWindow.BARS[ShipOrdersWindow.KIND_BARS[s.kind] || 'default']
    this.descriptor = Object.assign({}, this.base, {
      bar: Object.assign({}, this.base.bar, { frame: bar.frame, frameX: bar.x, frameY: bar.y }),
      buttons: bar.buttons.map(([icon, x, y]) => ({ icon, x, y, w: 32, h: 15 }))
    })
    this.show()
  }

  acts (): WindowActs {
    const acts: WindowActs = {
      41: () => {
        this.sequence.clear()
        this.destination = null
        this.changed = true
      },
      10: () => {
        if (this.changed) this.send()
        this.close()
      },
      33: () => this.transport()
    }
    for (const icon of Object.keys(ShipOrderSequence.ICONS)) acts[Number(icon)] = () => this.add(Number(icon))
    return acts
  }

  /** An order icon: the code added, the belt map opened if it needs a place. */
  add (icon: number): void {
    const r = this.sequence.add(icon)
    if (!r) {
      this.gui.say(185)
      return
    }
    this.changed = true
    if (r.pick === 'asteroid') {
      this.close()
      this.gui.pick(ShipOrdersWindow.PROMPTS.asteroid, (slot) => {
        this.destination = slot
        this.show()
      })
    } else if (r.pick === 'sector') {
      this.close()
      const picker = this.gui.picker
      const back = (x: number, y: number): void => {
        this.sequence.sector = ShipOrdersWindow.sector(x, y)
        this.show()
      }
      if (picker && picker.pickPoint) picker.pickPoint(ShipOrdersWindow.PROMPTS.sector, back)
      else {
        this.gui.pick(ShipOrdersWindow.PROMPTS.sector, (slot) => {
          const a = (this.state.asteroids || []).find((x) => x.slot === slot)
          back(a ? a.x : 0, a ? a.y : 0)
        })
      }
    }
  }

  /** The sector (1-40) of a point of the belt map: eight columns of 40 pixels, five rows. */
  static sector (x: number, y: number): number {
    const S = ShipOrdersWindow.SECTORS
    const c = Math.max(0, Math.min(S.columns - 1, Math.floor(x / S.size)))
    const r = Math.max(0, Math.min(S.rows - 1, Math.floor(y / S.size)))
    return r * S.columns + c + 1
  }

  /** The transporter's cargo: the ore transportation window (at an asteroid). */
  transport (): void {
    const s = this.current
    if (!s || s.id === undefined || s.at === null || s.at === undefined) {
      this.gui.say(70)
      return
    }
    this.close()
    this.gui.windows!.open('oreTransportation', { ship: s })
  }

  /** The orders sent: to the ship, or to each ship of the selection launched. */
  send (): void {
    const order = this.sequence.order(this.destination)
    if (!order) return
    // A window open on a ship has it; a ship with no id is a hangar's, launched as one of a group
    const members = this.group ? this.group.members : [this.ship!]
    for (const m of members) {
      const target = m.id !== undefined ? { ship: m.id } : { hangar: m.hangar, slot: this.group!.slot, index: 0 }
      const act: ShipOrder = Object.assign({ type: 'ship' as const }, target, order)
      this.session.act(act)
    }
  }

  /** An asteroid's name by its slot. */
  named (slot: number): string {
    const a = (this.state.asteroids || []).find((x) => x.slot === slot)
    return a ? a.name : ''
  }

  content (s: IndexedSurface): void {
    const P = ShipOrdersWindow.PANEL
    this.gui.art.frame(s, P.frame, P.x, P.y, this.gui.frame)
    super.content(s)
    const O = ShipOrdersWindow.ORDERS
    const q = this.sequence
    // In white: the status block leaves the text colour at its default
    q.texts().forEach((t, i) => this.write(this.text(t), O.x, O.y + i * 10, { colour: 12 }))
    if (q.goes && this.destination !== null) this.write(this.named(this.destination), O.destination, O.y, { colour: 12 })
    if (q.returns && this.home !== null) this.write(this.named(this.home), O.home, O.homeY, { colour: 12 })
    if (q.codes[0] === ShipOrderSequence.SECTOR && q.sector) this.write(String(q.sector), O.sector, O.y, { colour: 12 })
    if (q.codes[0] === 4 && q.fleet) this.write(String(q.fleet), O.fleet, O.y, { colour: 12 })
  }
}
