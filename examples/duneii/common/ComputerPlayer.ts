// The computer as just another player: seated at a house like a person, it sees only what a person's page is sent
// (its house's view of the battle) and acts only by sending the same orders a page sends (choose, build, place,
// cancel, repair). The game does not know it from a person. What it decides is the original's computer upkeep
// (OpenDUNE's GameLoop_Structure AI part, Structure_AI_PickNextToBuild, and the rebuilding of lost structures),
// run when its house's structures would have been stepped (every 15 game ticks):
//   - a structure below half its hit points is repaired;
//   - an idle yard builds again a structure it lost (it remembers the last five: type and place), and puts it back
//     where it stood, or gets its money back when it no longer fits;
//   - an idle factory builds by build priority with a random pick (no second carryall from a high-tech factory, no
//     harvester or MCV from a heavy factory; types 16 and up never, as the original keeps the choice in 16 bits).
// Nothing is done without credits, or before its house's computer has woken (Teams: it has seen an enemy unit or
// been seen), as the original. Its random numbers are its own, not the battle's (a person's
// choices do not draw on them either), so its picks differ from the original's sequence.

import { Random } from './Random.ts'
import type { Catalogue } from './Catalogue.ts'
import type { RandomSnapshot } from './Random.ts'
import type { BattleOrder, BattleSnapshot, StructureSnapshot } from './types.ts'

/** A structure remembered: its type and top-left tile. */
export interface Remembered {
  type: number
  tile: number
}

/** A ready yard's placing tried so far: the yard, the structure's type, the places tried. */
export interface Placing {
  yard: number
  type: number
  tried: number
}

/** A computer player as saved. */
export interface ComputerPlayerSnapshot {
  number: number
  house: number
  random: RandomSnapshot
  known: [number, Remembered][]
  memory: Remembered[]
  placing: Placing | null
  next: number
}

/** The options of a {@link ComputerPlayer}. */
export interface ComputerPlayerOptions {
  number: number
  house: number
  catalogue: Catalogue
  seed?: number
}

export class ComputerPlayer {
  declare number: number
  declare house: number
  declare catalogue: Catalogue
  declare random: Random
  /** Its structures as last seen, by id: { type, tile } */
  declare known: Map<number, Remembered>
  /** Structures it lost, to build again: [{ type, tile }], at most 5 */
  declare memory: Remembered[]
  /** A ready yard's placing tried so far: { yard, type, tried } */
  declare placing: Placing | null
  declare next: number

  /**
   * @param options
   * @param options.number Its player number
   * @param options.house The house it plays
   * @param options.catalogue
   * @param options.seed Its random numbers' seed
   */
  constructor ({ number, house, catalogue, seed = 1 }: ComputerPlayerOptions) {
    this.number = number
    this.house = house
    this.catalogue = catalogue
    this.random = new Random(seed)
    /** Its structures as last seen, by id: { type, tile } */
    this.known = new Map()
    /** Structures it lost, to build again: [{ type, tile }], at most 5 */
    this.memory = []
    /** A ready yard's placing tried so far: { yard, type, tried } */
    this.placing = null
    this.next = 0
  }

  // Player numbers for the computer's seats, clear of people's (numbered from 1)
  static get FIRST () { return 100 }
  static get EVERY () { return 15 }
  static get MEMORY () { return 5 }
  static get CONSTRUCTION_YARD () { return 8 }
  static get HIGH_TECH () { return 5 }
  static get HEAVY_VEHICLE () { return 4 }
  static get CARRYALL () { return 0 }
  static get HARVESTER () { return 16 }
  static get MCV () { return 17 }
  static get READY () { return 2 }
  static get FACTORY () { return 0x0002 }

  snapshot (): ComputerPlayerSnapshot {
    return { number: this.number, house: this.house, random: this.random.snapshot(), known: [...this.known], memory: this.memory.map((m) => Object.assign({}, m)), placing: this.placing && Object.assign({}, this.placing), next: this.next }
  }

  restore (s: ComputerPlayerSnapshot): void {
    this.random.restore(s.random)
    this.known = new Map(s.known.map(([id, m]) => [id, Object.assign({}, m)]))
    this.memory = s.memory.map((m) => Object.assign({}, m))
    this.placing = s.placing && Object.assign({}, s.placing)
    this.next = s.next
  }

  /** Whether it is time to decide again (its house's structure step, by the game timer). */
  due (timer: number): boolean {
    return timer >= this.next
  }

  /**
   * Its orders for this moment, from its house's view of the battle (what a page of that house is sent).
   * @returns Orders, as a page sends them
   */
  decide (view: Partial<BattleSnapshot>): BattleOrder[] {
    const timer = view.clock ? view.clock.timer : 0
    this.next = timer + ComputerPlayer.EVERY
    // A structure on its way out is no longer the house's to keep (the original's allocated flag)
    const mine = Object.values(view.structures || {}).filter((s) => s.house === this.house && !s.dying)
    this.remember(mine)
    const orders: BattleOrder[] = []
    for (const s of mine) this.place(s, mine, orders)
    const house = view.houses && view.houses[this.house]
    // Nothing until its house has woken (seen its enemy, or been seen), as the original's isAIActive
    if (!house || house.credits === 0 || !house.aiActive) return orders
    for (const s of mine) {
      const info = this.catalogue.structure(s.type)
      if (s.hp < info.hitpoints >> 1 && !s.repairing) orders.push({ order: 'repair', structure: s.id })
      if (!(info.objectFlags & ComputerPlayer.FACTORY) || s.countDown !== 0 || s.linked || !s.options) continue
      const type = this.pick(s, view)
      if (type < 0) continue
      orders.push({ order: 'choose', structure: s.id, item: type }, { order: 'build', structure: s.id })
    }
    return orders
  }

  /** Structures gone since last time are remembered (the last five); one standing where a memory was, forgotten. */
  remember (mine: StructureSnapshot[]): void {
    const now = new Map(mine.map((s) => [s.id, { type: s.type, tile: s.tile }]))
    for (const [id, s] of this.known) {
      if (!now.has(id) && this.memory.length < ComputerPlayer.MEMORY) this.memory.push(s)
    }
    for (const s of now.values()) this.memory = this.memory.filter((m) => m.type !== s.type || m.tile !== s.tile)
    this.known = now
  }

  /** A yard's finished structure put where one of its type stood, trying each such place in turn, else cancelled. */
  place (s: StructureSnapshot, mine: StructureSnapshot[], orders: BattleOrder[]): void {
    const ready = s.type === ComputerPlayer.CONSTRUCTION_YARD && s.linked && s.countDown === 0 && s.state === ComputerPlayer.READY
    if (!ready) {
      if (this.placing && this.placing.yard === s.id) this.placing = null
      return
    }
    // Ready: it has its finished structure
    const type = s.linked!.type

    if (!this.placing || this.placing.yard !== s.id || this.placing.type !== type) this.placing = { yard: s.id, type, tried: 0 }
    const places = this.memory.filter((m) => m.type === type)
    const m = places[this.placing.tried++]
    if (m) orders.push({ order: 'place', structure: s.id, tile: m.tile })
    else orders.push({ order: 'cancel', structure: s.id })
  }

  /** What a yard or factory builds next (OpenDUNE's Structure_AI_PickNextToBuild), -1 for nothing. */
  pick (s: StructureSnapshot, view: Partial<BattleSnapshot>): number {
    // A factory's offer: only one with one is asked
    let mask = s.options!.mask & 0xffff

    if (s.type === ComputerPlayer.CONSTRUCTION_YARD) {
      for (const m of this.memory) if (m.type && (mask & (1 << m.type))) return m.type
      return -1
    }
    const units = Object.values(view.units || {})
    if (s.type === ComputerPlayer.HIGH_TECH && units.some((u) => u.house === this.house && u.type === ComputerPlayer.CARRYALL)) mask &= ~(1 << ComputerPlayer.CARRYALL)
    if (s.type === ComputerPlayer.HEAVY_VEHICLE) mask &= ~((1 << ComputerPlayer.HARVESTER) | (1 << ComputerPlayer.MCV))
    let type = -1
    for (let i = 0; i < 27; i++) {
      if (!(mask & (1 << i))) continue
      if (this.random.next() % 4 === 0) type = i
      if (type >= 0 && this.catalogue.unit(i).priorityBuild <= this.catalogue.unit(type).priorityBuild) continue
      type = i
    }
    return type
  }
}
