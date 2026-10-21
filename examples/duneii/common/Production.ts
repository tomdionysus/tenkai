// Building, as the original does it (OpenDUNE's Structure_BuildObject, Structure_CancelBuild, the building part of
// GameLoop_Structure and Structure_Place, checked against the Amiga program's own: its structure loop at $28178,
// its build routine at $1fc7e, the panel's button at $1e682). A yard or factory has an objectType, what it will build
// next, chosen in the factory window; Build it starts it: the countdown is set to the build time << 8, and every
// structure step (every 7 game ticks at speed 4) it falls by the build speed (256, less when the structure is
// damaged, capped for the computer's houses by campaign) while the cost is paid in 8.8 steps of
// buildCredits * 256 / buildTime (the program's FixedPoint routines), the 256ths carried over. Out of money, the
// player's production goes on hold with a message. Done, it is ready: a yard's structure waits to be placed, a
// factory's unit is delivered by the structure's script (BUILD.EMC). The computer chooses, builds and places through
// the same orders as a person (ComputerPlayer). Messages and hints go to the house's player as events.

import { FixedPoint } from './FixedPoint.ts'
import { Structure } from './Structure.ts'
import { StructureLayout } from './StructureLayout.ts'
import { Buildable } from './Buildable.ts'
import type { Airlift } from './Airlift.ts'
import type { Battle } from './Battle.ts'
import type { BuildLocation } from './BuildLocation.ts'
import type { Catalogue } from './Catalogue.ts'
import type { Starport } from './Starport.ts'
import type { BuildOptions, EventTo, StructureInfo, UnitInfo } from './types.ts'

/** The options of a {@link Production}. */
export interface ProductionOptions {
  catalogue: Catalogue
  buildable: Buildable
  location: BuildLocation
  campaign: number
  airlift?: Airlift | null
  starport?: Starport | null
}

export class Production {
  declare airlift: Airlift | null
  declare starport: Starport | null
  declare catalogue: Catalogue
  declare buildable: Buildable
  declare location: BuildLocation
  declare campaign: number

  /**
   * @param options
   * @param options.catalogue
   * @param options.buildable
   * @param options.location
   * @param options.campaign The original's campaign number (0 for the first mission)
   * @param options.airlift Brings a placed refinery its harvester
   * @param options.starport What a starport offers
   */
  constructor ({ catalogue, buildable, location, campaign, airlift = null, starport = null }: ProductionOptions) {
    this.airlift = airlift
    this.starport = starport
    this.catalogue = catalogue
    this.buildable = buildable
    this.location = location
    this.campaign = campaign
  }

  static get CONSTRUCTION_YARD () { return 8 }
  // Game ticks from placing a refinery to its harvester docking: just after the placing flash, whose last change
  // comes 137-140 ticks after placing (the script's turn falls every 5), and which would leave it inside
  static get REFINERY () { return 12 }
  static get REPAIR () { return 13 }
  static get BARRACKS () { return 10 }
  static get WOR () { return 7 }
  static get HIGH_TECH () { return 5 }
  static get STARPORT () { return 11 }
  static get HARVESTER () { return 16 }
  static get FACTORY () { return 2 }

  // DUNE.ENG's messages, and MESSAGE.ENG's hint about concrete
  // The refinery's pad: the top of its right-hand column
  static get PAD () { return 2 }
  static get IS_COMPLETE () { return 129 }
  static get READY_TO_PLACE () { return 130 }
  static get AWAITING_ORDERS () { return 131 }
  static get INSUFFICIENT_FUNDS () { return 132 }
  static get CAN_NOT_PLACE () { return 134 }
  static get CAN_NOT_PLACE_FOUNDATION () { return 135 }
  static get UNABLE_TO_CREATE () { return 136 }
  static get PRODUCTION_STARTED () { return 137 }
  static get HINT_NOT_ENOUGH_CONCRETE () { return 20 }

  isFactory (s: Structure): boolean {
    return !!(this.catalogue.structure(s.type).objectFlags & Production.FACTORY)
  }

  /** The info of a type a structure builds: a structure's for a yard, a unit's for the others. */
  infoOf (s: Structure, type: number): StructureInfo | UnitInfo {
    return s.type === Production.CONSTRUCTION_YARD ? this.catalogue.structure(type) : this.catalogue.unit(type)
  }

  /** Whether the structure's house is played under the original's computer rules. */
  computerRules (battle: Battle, s: Structure): boolean {
    return battle.houses.computerRules(s.house)
  }

  /** What a structure may build now: { mask, waiting } (Buildable; a starport's, what CHOAM has, Starport). */
  options (battle: Battle, s: Structure): BuildOptions {
    if (s.type === Production.STARPORT) return this.starport ? this.starport.offer(battle, s) : { mask: 0, waiting: 0 }
    return this.buildable.of(s, battle.houses.get(s.house)!.structuresBuilt, !this.computerRules(battle, s))
  }

  /**
   * The factory window's Build This: the thing becomes what the structure builds next (what was in production
   * is cancelled, refunded for the part not yet built). A yard choosing something it has not enough of its own
   * concrete for gets the hint about concrete. Whether it was allowed.
   */
  choose (battle: Battle, s: Structure, type: number): boolean {
    if (!this.isFactory(s) || s.upgrading || s.type === Production.STARPORT) return false
    if (!(this.options(battle, s).mask & (1 << type))) return false
    s.repairing = false
    if (s.objectType !== type) this.cancelBuild(battle, s)
    s.objectType = type
    if (s.type === Production.CONSTRUCTION_YARD && !this.location.concreteFor(battle, s.house, type)) {
      this.hint(battle, s.house, Production.HINT_NOT_ENOUGH_CONCRETE, this.catalogue.structure(type).spriteId)
    }
    return true
  }

  /**
   * Starts building what the structure builds next (Build it; the computer's houses too). The thing is held
   * (a structure for a yard; a unit's place counted against the house's limit), the countdown set. Whether it started.
   */
  buildObject (battle: Battle, s: Structure, type: number): boolean {
    if (!this.isFactory(s) || type < 0 || s.type === Production.STARPORT) return false
    s.repairing = false
    if (s.objectType !== type) this.cancelBuild(battle, s)
    if (s.linked) return false
    const house = battle.houses.get(s.house)!
    const info = this.infoOf(s, type)
    if (s.type !== Production.CONSTRUCTION_YARD && !battle.units.canCreate(battle, house, type)) {
      this.say(battle, s.house, this.text(battle, Production.UNABLE_TO_CREATE), 2)
      return false
    }
    s.onHold = false
    s.linked = { kind: s.type === Production.CONSTRUCTION_YARD ? 'structure' : 'unit', type }
    s.objectType = type
    s.countDown = info.buildTime << 8
    battle.structures.setState(battle, s, Structure.BUSY)
    this.say(battle, s.house, this.text(battle, Production.PRODUCTION_STARTED).replace('%s', this.text(battle, info.stringIdFull)), 2)
    return true
  }

  /** Stops production, refunding the part not yet built (OpenDUNE's Structure_CancelBuild). */
  cancelBuild (battle: Battle, s: Structure): void {
    if (!s.linked) return
    const info = this.infoOf(s, s.linked.type)
    const done = info.buildTime - (s.countDown >> 8)
    battle.houses.get(s.house)!.credits += Math.floor(Math.floor(done * 256 / info.buildTime) * info.buildCredits / 256)
    s.onHold = false
    s.countDown = 0
    s.linked = null
  }

  /** The panel's button while building: on hold, and again to go on (also ending a repair or upgrade). */
  hold (battle: Battle, s: Structure): void {
    if (s.linked && !s.onHold && s.countDown !== 0) s.onHold = true
  }

  resume (battle: Battle, s: Structure): void {
    s.repairing = false
    s.onHold = false
    s.upgrading = false
  }

  /** One structure step of production (the building part of the original's structure loop). */
  step (battle: Battle, s: Structure): void {
    const linked = s.linked
    if (s.onHold || s.countDown === 0 || !linked || s.state !== Structure.BUSY || !this.isFactory(s)) return
    const si = this.catalogue.structure(s.type)
    const oi = this.infoOf(s, linked.type)
    const house = battle.houses.get(s.house)!
    let speed = s.hp === si.hitpoints ? 256 : FixedPoint.div(si.hitpoints, s.hp)
    if (this.computerRules(battle, s)) speed = Math.min(speed, this.campaign * 20 + 95)
    let cost = FixedPoint.div(oi.buildTime, oi.buildCredits)
    if (speed !== 256) cost = FixedPoint.mul(cost, speed)
    if (s.type === Production.REPAIR) cost = Math.max(1, cost >> 2)
    const due = s.buildCostRemainder + cost
    if ((due >> 8) > house.credits) {
      if (!this.computerRules(battle, s)) {
        s.onHold = true
        this.say(battle, s.house, this.text(battle, Production.INSUFFICIENT_FUNDS))
      }
      return
    }
    s.buildCostRemainder = due & 0xff
    house.credits -= due >> 8
    s.countDown = Math.max(0, s.countDown - speed)
    if (s.countDown !== 0) return
    s.buildCostRemainder = 0
    battle.structures.setState(battle, s, Structure.READY)
    if (this.computerRules(battle, s) || s.type === Production.BARRACKS || s.type === Production.WOR) return
    const done = s.type === Production.HIGH_TECH ? Production.IS_COMPLETE : s.type === Production.CONSTRUCTION_YARD ? Production.READY_TO_PLACE : Production.AWAITING_ORDERS
    this.say(battle, s.house, this.text(battle, oi.stringIdFull) + ' ' + this.text(battle, done))
    battle.emit({ name: 'ready', data: { structure: s.id, type: linked.type }, to: this.to(battle, s.house) })
  }

  /**
   * The player's Place it, then a tile: the yard's finished structure is put down there if it may be (else a
   * message and, for a structure, the hint about where structures go). Whether it went down.
   */
  place (battle: Battle, yard: Structure, tile: number): boolean {
    if (yard.type !== Production.CONSTRUCTION_YARD || !yard.linked || yard.countDown !== 0 || yard.state !== Structure.READY) return false
    const type = yard.linked.type
    const info = this.catalogue.structure(type)
    // The computer puts its structures down anywhere they fit (the original's computer places without the rules)
    const s = this.put(battle, yard.house, type, tile, !this.computerRules(battle, yard))
    if (!s) {
      if (type === 0 || type === 1) this.say(battle, yard.house, this.text(battle, Production.CAN_NOT_PLACE_FOUNDATION), 2)
      else this.say(battle, yard.house, this.text(battle, Production.CAN_NOT_PLACE).replace('%s', this.text(battle, info.stringIdAbbrev)), 2)
      return false
    }
    yard.linked = null
    battle.structures.setState(battle, yard, Structure.IDLE)
    if (!(this.options(battle, yard).mask & (1 << yard.objectType))) yard.objectType = Buildable.types(this.options(battle, yard).mask)[0] ?? -1
    // The page selects the yard again (its own hint first, as the original's selection change), then this one's
    battle.emit({ name: 'placed', data: { structure: s === true ? null : s.id, yard: yard.id, type, tile }, to: this.to(battle, yard.house) })
    this.hint(battle, yard.house, info.hintStringId, info.spriteId)
    // A refinery comes with its harvester, brought by a carryall from the map's edge (owed, when there can be none)
    if (type === Production.REFINERY && s !== true && this.airlift && !this.airlift.harvester(battle, s)) {
      const h = battle.houses.get(yard.house)!
      if (!h.harvestersIncoming) h.harvestersIncoming = 1
    }
    return true
  }

  /**
   * Puts a structure of a type down at a top-left tile (OpenDUNE's Structure_Place): slabs tile by tile (twice
   * for the 2 x 2, as the original), others where the location allows (the computer's anywhere), losing a share of
   * hit points for tiles without concrete. The structure (true for slabs), or null.
   */
  put (battle: Battle, house: number, type: number, tile: number, strict: boolean): Structure | true | null {
    const info = this.catalogue.structure(type)
    if (type === 0 || type === 1) {
      let any = false
      for (let pass = 0; pass < (type === 1 ? 2 : 1); pass++) {
        for (const t of StructureLayout.tiles(info.layout, tile)) {
          if (t < 0 || t >= 4096 || this.location.check(battle, house, 0, t, strict) === 0) continue
          battle.structures.lay(battle, 0, t, house)
          any = true
        }
      }
      if (any) battle.houses.get(house)!.structuresBuilt = battle.structures.builtBy(house)
      return any ? true : null
    }
    const valid = this.location.check(battle, house, type, tile, strict)
    if (valid === 0 && strict) return null
    const s = battle.structures.create(battle, { type, house, tile })
    if (!s) return null
    if (valid < 0) {
      const count = StructureLayout.TILES[info.layout].length
      s.hp -= Math.floor(Math.floor(info.hitpoints / 2) * -valid / count)
    }
    s.degrades = true
    return s
  }

  /** A hint for a house's player, each at most once a game (the original's hints, MESSAGE.ENG). */
  hint (battle: Battle, house: number, message: number, sprite: number): void {
    const h = battle.houses.get(house)
    if (!h || !h.player || !message) return
    if (h.hintsShown.includes(message)) return
    h.hintsShown.push(message)
    battle.emit({ name: 'hint', data: { message, sprite }, to: { player: h.player } })
  }

  /** A message on the house's player's message line, with the original's importance (higher shows sooner). */
  say (battle: Battle, house: number, text: string, importance = 0): void {
    const to = this.to(battle, house)
    if (to) battle.emit({ name: 'message', data: { text, importance }, to })
  }

  to (battle: Battle, house: number): EventTo | undefined {
    const h = battle.houses.get(house)
    return h && h.player ? { player: h.player } : undefined
  }

  text (battle: Battle, index: number): string {

    return (battle.strings && battle.strings[index]) || ''
  }
}
