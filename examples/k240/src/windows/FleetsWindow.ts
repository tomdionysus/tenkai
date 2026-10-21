// FLEETS: one of the player's eight fleets at a time. The panel: POSITION (its asteroid, IN SPACE, or for an empty
// fleet the asteroid watched) and DESTINATION (an asteroid, ENEMY FLEET, or none), FLEET n and the list's page n/m,
// RETREAT n % (a left click there 10 less, a right one 10 more: 10-100), and what its order does. The big icons give
// the order: DEPLOY, ATTACK (an asteroid clicked on the belt map), INTERCEPT (an enemy fleet clicked), GUARD (where
// it orbits). The list beside (13 ships a page): a left click marks a ship, a right one shows its status. 36/35 the
// fleet before and after, 24 the next page, 41 unmarks, 15 takes the marked ships out of the fleet (not in space), 34
// adds ships from over the asteroid (the ship inventory). Needs a command centre.

import type { IndexedSurface } from '../../../../index.ts'
import type { FleetState, FleetView } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WithGui } from '../types.ts'
import { ShipCatalogue } from '../ShipCatalogue.ts'

/** The orders the big icons give. */
export type FleetIconOrder = 'deploy' | 'attack' | 'intercept' | 'guard'

/** The fleet shown: the player's, or an empty one by its number. */
export type ShownFleet = Pick<FleetView, 'number' | 'state' | 'at' | 'destination' | 'retreat' | 'ships'>

export class FleetsWindow extends GameWindow {
  declare ships: ShipCatalogue
  /** The fleet shown (1-8). */
  declare fleetNumber: number
  declare page: number
  declare marked: Set<number>
  declare said: number | null

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'fleets' })
    this.ships = new ShipCatalogue({ rules: gui.assets.rules })
    this.fleetNumber = 1
    this.page = 0
    this.marked = new Set()
    this.said = null
  }

  static get FLEETS (): number { return 8 }
  // The fleet's picture frame where the list is, and the list: 13 rows of 10 from y = 62, the name at 184, armour 284
  static get LIST (): { frame: string, frameX: number, frameY: number, x: number, armour: number, top: number, row: number, rows: number } { return { frame: 'fleetsPicture', frameX: 176, frameY: 56, x: 184, armour: 284, top: 62, row: 10, rows: 13 } }
  // The retreat's place (x >= 240, y < 32)
  static get RETREAT (): { x: number, y: number } { return { x: 240, y: 32 } }
  // The orders' icons and their texts (the order's description, 212 + state)
  static get ORDERS (): Record<number, FleetIconOrder> { return { 52: 'deploy', 53: 'attack', 54: 'intercept', 55: 'guard' } }
  static get TEXTS (): Partial<Record<FleetState, number>> { return { deploy: 213, attack: 214, intercept: 215, guard: 216 } }
  static get PROMPTS (): { asteroid: number, fleet: number } { return { asteroid: 103, fleet: 311 } }
  // How near (on the belt map) a click must be to an enemy fleet
  static get REACH (): number { return 12 }

  openWith ({ number = null }: { number?: number | null } = {}): void {
    if (!(this.state.colonies || []).some((c) => c.commandCentres)) {
      this.gui.say(426)
      return
    }
    if (number) this.fleetNumber = number
    this.page = 0
    this.marked.clear()
    this.said = null
    this.show()
  }

  get fleet (): ShownFleet {
    return (this.state.fleets || []).find((f) => f.number === this.fleetNumber) || { number: this.fleetNumber, state: 'idle', at: null, destination: null, retreat: 100, ships: [] }
  }

  get pages (): number {
    return Math.max(1, Math.ceil(this.fleet.ships.length / FleetsWindow.LIST.rows))
  }

  acts (): WindowActs {
    const acts: WindowActs = {
      36: () => this.turn(-1),
      35: () => this.turn(1),
      24: () => { this.page = (this.page + 1) % this.pages },
      41: () => this.marked.clear(),
      15: () => this.disband(),
      34: () => this.join()
    }
    for (const [icon, order] of Object.entries(FleetsWindow.ORDERS)) acts[Number(icon)] = () => this.order(order)
    return acts
  }

  turn (by: number): void {
    this.fleetNumber = ((this.fleetNumber - 1 + by + FleetsWindow.FLEETS) % FleetsWindow.FLEETS) + 1
    this.page = 0
    this.marked.clear()
    this.said = null
  }

  /** A big icon: the order, its place picked on the belt map (guard: where the fleet is). */
  order (order: FleetIconOrder): void {
    const f = this.fleet
    this.said = null
    if (order === 'guard') {
      if (f.at === null) {
        this.said = 134
        return
      }
      this.session.act({ type: 'fleet', number: f.number, order })
      return
    }
    this.close()
    if (order === 'intercept') {
      const back = (x: number, y: number): void => {
        const e = this.enemyAt(x, y)
        if (e) this.session.act({ type: 'fleet', number: f.number, order, target: e.id })
        this.openWith({ number: f.number })
      }
      const picker = this.gui.picker
      if (picker && picker.pickPoint) picker.pickPoint(FleetsWindow.PROMPTS.fleet, back)
      return
    }
    this.gui.pick(FleetsWindow.PROMPTS.asteroid, (slot) => {
      this.session.act({ type: 'fleet', number: f.number, order, target: slot })
      this.openWith({ number: f.number })
    })
  }

  /** The enemy fleet nearest a point of the belt map, within reach, or null. */
  enemyAt (x: number, y: number): { id: number, x: number, y: number } | null {
    let best = null
    let distance = FleetsWindow.REACH
    for (const e of this.state.enemyFleets || []) {
      const d = Math.abs(e.x - x) + Math.abs(e.y - y)
      if (d < distance) {
        distance = d
        best = e
      }
    }
    return best
  }

  /** 15: the marked ships leave the fleet (not while it is in space). */
  disband (): void {
    const f = this.fleet
    if (f.at === null && f.ships.length) return
    for (const id of this.marked) this.session.act({ type: 'leaveFleet', ship: id })
    this.marked.clear()
  }

  /** 34: ships from over the watched asteroid join, picked in the ship inventory (the fleet must be there or empty). */
  join (): void {
    const f = this.fleet
    const here = this.state.watching ? this.state.watching.slot : null
    if (f.ships.length && f.at !== here) {
      this.said = 554
      return
    }
    this.close()
    this.gui.windows!.open('shipInventory', { joining: f.number })
  }

  /** The list's ship at a point, or null. */
  shipAt (x: number, y: number): FleetView['ships'][number] | null {
    const L = FleetsWindow.LIST
    if (x < L.x || y < L.top) return null
    const row = Math.floor((y - L.top) / L.row)
    if (row >= L.rows) return null
    return this.fleet.ships[this.page * L.rows + row] || null
  }

  press (x: number, y: number): void {
    if (this.retreat(x, y, -10)) return
    const s = this.shipAt(x, y)
    if (!s) return
    if (this.marked.has(s.id)) this.marked.delete(s.id)
    else this.marked.add(s.id)
  }

  right (x: number, y: number): void {
    if (this.retreat(x, y, 10)) return
    const s = this.shipAt(x, y)
    if (!s) return
    const ship = (this.state.ships || []).find((x) => x.id === s.id) || s
    this.close()
    this.gui.windows!.open('shipStatus', { ship })
  }

  /** A click on the retreat: 10 less (0 is 100) or 10 more (110 is 10); a guarding fleet keeps 100. */
  retreat (x: number, y: number, by: number): boolean {
    const R = FleetsWindow.RETREAT
    if (x < R.x || y >= R.y) return false
    const f = this.fleet
    if (f.state === 'guard' || !f.ships.length) return true
    let r = f.retreat + by
    if (r <= 0) r = 100
    if (r >= 110) r = 10
    this.session.act({ type: 'fleet', number: f.number, order: 'retreat', retreat: r })
    return true
  }

  named (slot: number | null): string {
    const a = (this.state.asteroids || []).find((x) => x.slot === slot)
    return a ? a.name : ''
  }

  content (s: IndexedSurface): void {
    const L = FleetsWindow.LIST
    this.gui.art.frame(s, L.frame, L.frameX, L.frameY, this.gui.frame)
    const f = this.fleet
    const watched = this.state.watching ? this.state.watching.slot : null
    let position = this.named(watched)
    if (f.at !== null) position = this.named(f.at)
    else if (f.ships.length) position = this.text(555)
    let destination = GameWindow.NONE
    if (f.state === 'intercept') destination = this.text(556)
    else if ((f.state === 'deploy' || f.state === 'attack') && f.destination !== null) destination = this.named(f.destination)
    const said = this.said || FleetsWindow.TEXTS[f.state] || 0
    this.gui.blocks.draw(s, 'fleets', {
      param1: f.number,
      param2: said,
      param3: position,
      param4: destination,
      param5: f.state === 'guard' ? 100 : f.retreat,
      'rows[0]': Math.min(this.page + 1, this.pages),
      'rows[1]': this.pages
    })
    f.ships.slice(this.page * L.rows, (this.page + 1) * L.rows).forEach((ship, i) => {
      const y = L.top + i * L.row
      const colour = this.marked.has(ship.id) ? 6 : 12
      this.write(this.text(this.ships.nameText(ship.kind)), L.x, y, { colour })
      this.write(String(ship.armour), L.armour, y, { colour })
    })
  }
}
