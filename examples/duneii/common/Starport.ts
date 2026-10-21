// The starport, as the original's (OpenDUNE's GameLoop_House starport ticks, Structure_BuildObject for a starport,
// GUI_FactoryWindow's prices and Script_Unit_TransportDeliver): CHOAM's stock is the scenario's (a count of each unit
// type; none offered, or out of stock), and every 1800 game ticks one random type offered gains one (up to 10). Its
// prices change each minute of the battle: a tenth of the unit's cost times 4, plus a tenth times two random 0-6, at
// most 999. A house's order (the factory window's Send Order) is paid for at once, takes the units from the stock and
// starts the delivery countdown (the house's starportDeliveryTime, counted every 180 game ticks) if none runs. When it
// runs out, a frigate flies the units in from a random edge to the house's starport that took the order (or another
// of its starports); landed, it puts them inside, the starport is ready, and the frigate flies away off the map. The
// starport's script then puts them out beside it one at a time (or a carryall fetches each), as a factory's.

import { LinearRandom } from './LinearRandom.ts'
import { Structure } from './Structure.ts'
import type { Airlift } from './Airlift.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { GameClock } from './GameClock.ts'
import type { House } from './House.ts'
import type { Unit } from './Unit.ts'
import type { UnitMover } from './UnitMover.ts'
import type { BuildOptions, HouseInfo, ScenarioChoam } from './types.ts'

/** The options of a {@link Starport}. */
export interface StarportOptions {
  choam?: Record<string, ScenarioChoam>
  catalogue: Catalogue
  clock: GameClock
  mover: UnitMover
  airlift: Airlift
  scenario?: number
}

/** A house's order: the unit types bought and waiting, the delivery countdown, the starport that took it. */
export interface StarportOrder {
  pending: number[]
  timeLeft: number
  starport: number
}

/** Units of a type bought. */
export interface StarportItem {
  type: number
  amount: number
}

/** The starports as saved and sent. */
export interface StarportSnapshot {
  stock: number[]
  random: ReturnType<LinearRandom['snapshot']>
  orders: Record<string, StarportOrder>
  next: { restock: number, delivery: number }
}

export class Starport {
  declare key: 'starport'
  declare catalogue: Catalogue
  declare clock: GameClock
  declare mover: UnitMover
  declare airlift: Airlift
  declare scenario: number
  declare stock: number[]
  declare random: LinearRandom
  declare orders: Record<string, StarportOrder>
  declare next: { restock: number, delivery: number }

  /**
   * @param options
   * @param options.choam The scenario's CHOAM: { type: { unitType, count } }
   * @param options.catalogue
   * @param options.clock
   * @param options.mover
   * @param options.airlift For a random edge
   * @param options.scenario The scenario's number (for the prices' seed)
   */
  constructor ({ choam = {}, catalogue, clock, mover, airlift, scenario = 0 }: StarportOptions) {
    this.key = 'starport'
    this.catalogue = catalogue
    this.clock = clock
    this.mover = mover
    this.airlift = airlift
    this.scenario = scenario
    this.stock = new Array(Starport.TYPES).fill(0)
    for (const c of Object.values(choam)) this.stock[c.unitType] = c.count
    this.random = new LinearRandom()
    this.orders = {}
    this.next = { restock: 0, delivery: 0 }
  }

  static get TYPES () { return 27 }
  static get STARPORT () { return 11 }
  static get FRIGATE () { return 26 }
  static get RESTOCK_EVERY () { return 1800 }
  static get DELIVERY_EVERY () { return 180 }
  static get MOST () { return 10 }
  static get STOP () { return 7 }
  // DUNE.ENG's Frigate arrived, Unable to create more.
  static get FRIGATE_ARRIVED () { return 80 }
  static get UNABLE_TO_CREATE () { return 136 }
  static get TICKS_A_SECOND () { return 50 }
  // The voice a frigate's delivery plays (OpenDUNE's Voice_PlayAtTile(24))
  static get DELIVERED_VOICE () { return 24 }

  tick (battle: Battle): void {
    for (const t of this.clock.ticks()) {
      if (this.next.restock <= t) {
        this.next.restock = t + Starport.RESTOCK_EVERY
        this.restock()
      }
      if (this.next.delivery <= t) {
        this.next.delivery = t + Starport.DELIVERY_EVERY
        for (const house of Object.keys(this.orders)) this.countDown(battle, Number(house))
      }
    }
    for (const f of battle.units.all()) if (f.type === Starport.FRIGATE && f.frigate) this.fly(battle, f)
  }

  /** One random type offered (or out of stock) gains one, up to 10. */
  restock (): void {
    const type = this.random.range(0, Starport.TYPES - 1)
    const n = this.stock[type]
    if (n !== 0 && n < Starport.MOST) this.stock[type] = n === -1 ? 1 : n + 1
  }

  /** The prices for a house now: { type: price } for each type offered or out of stock. */
  prices (battle: Battle, house: number): Record<number, number> {
    const minutes = Math.floor(battle.clock.timer / Starport.TICKS_A_SECOND / 60)
    const seed = (minutes + this.scenario + house) & 0xffff
    this.random.seed((seed * seed) & 0xffff)
    const out: Record<number, number> = {}
    for (let type = 0; type < Starport.TYPES; type++) {
      if (this.stock[type] === 0) continue
      const tenth = Math.floor(this.catalogue.unit(type).buildCredits / 10)
      out[type] = Math.min(999, tenth * 4 + tenth * (this.random.range(0, 6) + this.random.range(0, 6)))
    }
    return out
  }

  /** What a starport offers its player now, for the factory window: { mask, waiting, prices, stock, order }. */
  offer (battle: Battle, s: Structure): BuildOptions {
    let mask = 0
    let waiting = 0
    for (let type = 0; type < Starport.TYPES; type++) {
      if (this.stock[type] > 0) mask |= 1 << type
      else if (this.stock[type] < 0) waiting |= 1 << type
    }
    const order = this.orders[s.house]
    return { mask, waiting, prices: this.prices(battle, s.house), stock: this.stock.slice(), pending: order ? order.pending.length : 0, timeLeft: order ? order.timeLeft : 0 }
  }

  /**
   * A house's order at a starport (Send Order): each item's units bought while there is stock, the credits and room
   * under the house's unit limit (the original's unlimited by default; here its limit holds), paid at today's price.
   * The number bought.
   */
  purchase (battle: Battle, s: Structure, items: StarportItem[]): number {
    if (!s || s.type !== Starport.STARPORT || s.dying) return 0
    const house = battle.houses.get(s.house)!
    const prices = this.prices(battle, s.house)
    const order = this.orders[s.house] || (this.orders[s.house] = { pending: [], timeLeft: 0, starport: 0 })
    let bought = 0
    for (const { type, amount } of items || []) {
      for (let n = 0; n < amount; n++) {
        if (!(this.stock[type] > 0) || prices[type] === undefined || prices[type] > house.credits) break
        if (!this.room(battle, house, type, order.pending.length)) {
          battle.emit({ name: 'message', data: { text: battle.strings[Starport.UNABLE_TO_CREATE] || '', importance: 2 }, to: house.player ? { player: house.player } : undefined })
          break
        }
        house.credits -= prices[type]
        order.pending.push(type)
        if (--this.stock[type] <= 0) this.stock[type] = -1
        bought++
      }
    }
    if (!bought) return 0
    if (order.timeLeft === 0) order.timeLeft = (this.catalogue.houses[s.house] || {} as Partial<HouseInfo>).starportDeliveryTime || 10
    order.starport = s.id
    battle.structures.setState(battle, s, Structure.BUSY)
    return bought
  }

  /** Whether a house has room for one more unit of a type, with those on order counted (aircraft never count). */
  room (battle: Battle, house: House, type: number, onOrder: number): boolean {
    if (this.catalogue.unit(type).movementType === 4) return true
    const count = battle.units.all().filter((u) => u.house === house.number && this.catalogue.unit(u.type).movementType !== 4).length
    return !house.maxUnits || count + onOrder < house.maxUnits
  }

  /** A delivery tick for a house's order: when its countdown runs out, the frigate sets off. */
  countDown (battle: Battle, house: number): void {
    const order = this.orders[house]
    if (!order || !order.pending.length) return
    if (order.timeLeft > 0) order.timeLeft--
    if (order.timeLeft !== 0) return
    const mine = battle.structures.all().filter((s) => s.house === house && s.type === Starport.STARPORT && !s.dying)
    const s = mine.find((m) => m.id === order.starport) || mine.find((m) => !m.linked)
    const f = s ? battle.units.create(battle, { type: Starport.FRIGATE, house, tile: this.airlift.edge(battle, battle.random.next() & 3), action: Starport.STOP }) : null
    if (!f || !s) {
      order.timeLeft = 1
      return
    }
    f.frigate = { starport: s.id, cargo: order.pending, exit: f.tile }
    order.pending = []
    order.timeLeft = (this.catalogue.houses[house] || {} as Partial<HouseInfo>).starportDeliveryTime || 10
    this.mover.go(battle, f, s.tile)
    const h = battle.houses.get(house)!
    if (h.player) battle.emit({ name: 'message', data: { text: battle.strings[Starport.FRIGATE_ARRIVED] || '', importance: 2 }, to: { player: h.player } })
  }

  /** A frigate's tick: to its starport, the units put in, then away off the map where it came from. */
  fly (battle: Battle, f: Unit): void {
    const job = f.frigate
    if (!job) return
    if (job.cargo.length) {
      const s = battle.structures.get(job.starport)
      if (!s || s.dying) {
        job.cargo = []
        return
      }
      if (!s.tiles.includes(f.tile)) {
        if (!f.route.length || !s.tiles.includes(f.goal)) this.mover.go(battle, f, s.tile)
        return
      }
      s.cargo = (s.cargo || []).concat(job.cargo)
      job.cargo = []
      if (!s.linked) s.linked = { kind: 'unit', type: s.cargo.shift() as number }
      battle.structures.setState(battle, s, Structure.READY)
      const player = battle.houses.get(f.house)!.player
      battle.emit({ name: 'voice', data: { voice: Starport.DELIVERED_VOICE, tile: f.tile }, to: player ? { player } : undefined })
      this.mover.go(battle, f, job.exit)
      return
    }
    if (f.tile === job.exit && !f.route.length) battle.units.vanish(f)
    else if (!f.route.length || f.goal !== job.exit) this.mover.go(battle, f, job.exit)
  }

  snapshot (): StarportSnapshot {
    const orders: Record<string, StarportOrder> = {}
    for (const [h, o] of Object.entries(this.orders)) orders[h] = { pending: o.pending.slice(), timeLeft: o.timeLeft, starport: o.starport }
    return { stock: this.stock.slice(), random: this.random.snapshot(), orders, next: Object.assign({}, this.next) }
  }

  restore (s: StarportSnapshot): void {

    this.stock = s.stock.slice()
    this.random.restore(s.random)
    this.orders = {}
    for (const [h, o] of Object.entries(s.orders || {})) this.orders[h] = { pending: o.pending.slice(), timeLeft: o.timeLeft, starport: o.starport }
    this.next = Object.assign({}, s.next)
  }
}
