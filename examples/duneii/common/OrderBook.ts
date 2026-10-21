// The players' orders, checked against the house each plays and turned into what its units and structures do. The
// page only says what the player clicked; whether that is allowed, and what it means, is decided here:
//
//   { order: 'go', units, tile }          the default order on a tile: attack what is there, harvest spice, or move
//   { order: 'action', units, action, tile }   an explicit action (Attack, Move, Retreat, Guard) on a tile; a
//                                          group moved or retreating keeps its shape (Formation)
//   { order: 'choose', structure, item }   the factory window's Build This: what the structure builds next (item,
//                                          not type: a message's type is the protocol's)
//   { order: 'build', structure }          the panel's Build it: start building it
//   { order: 'hold', structure }           the panel while building: on hold
//   { order: 'resume', structure }         the panel on hold: go on
//   { order: 'cancel', structure }
//   { order: 'repair', structure }         the panel's Repair: a damaged structure repaired, or the repair stopped
//   { order: 'upgrade', structure }        the panel's Upgrade: the structure upgraded, or the upgrade stopped
//   { order: 'place', structure, tile }    put down the yard's finished structure
//   { order: 'pause', why }                the player's window or hint is open (why) or closed (null)
//   { order: 'hinted', message }           the page showed a hint itself (selecting a thing): once a game
//   { order: 'deploy', unit }              an MCV becomes a construction yard
//   { order: 'special', structure }        the palace's button: its special weapon fired
//   { order: 'missile', structure, tile }  the Death Hand's target
//   { order: 'purchase', structure, items }  the starport window's Send Order: items [{ item, amount }]

import { UnitBrain } from './UnitBrain.ts'
import { UnitMover } from './UnitMover.ts'
import { Formation } from './Formation.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { Palace } from './Palace.ts'
import type { Production } from './Production.ts'
import type { RepairFacility } from './RepairFacility.ts'
import type { Starport } from './Starport.ts'
import type { StructureRepair } from './StructureRepair.ts'
import type { StructureUpgrade } from './StructureUpgrade.ts'
import type { BattleOrder, Target } from './types.ts'
import type { Unit } from './Unit.ts'

/** The options of an {@link OrderBook}. */
export interface OrderBookOptions {
  catalogue: Catalogue
  mover: UnitMover
  production: Production
  repair: StructureRepair
  upgrade: StructureUpgrade
  formation?: Formation
  repairs?: RepairFacility | null
  palace?: Palace | null
  starport?: Starport | null
}

export class OrderBook {
  declare starport: Starport | null
  declare repairs: RepairFacility | null
  declare palace: Palace | null
  declare formation: Formation
  declare upgrade: StructureUpgrade
  declare catalogue: Catalogue
  declare mover: UnitMover
  declare production: Production
  declare repair: StructureRepair

  /**
   * @param options
   * @param options.catalogue
   * @param options.mover
   * @param options.production
   * @param options.repair
   * @param options.upgrade
   * @param options.formation Where a group's units go
   * @param options.repairs Sends a unit into its house's repair facility
   * @param options.palace Fires a palace's special weapon
   * @param options.starport Takes a starport's orders
   */
  constructor ({ catalogue, mover, production, repair, upgrade, formation = new Formation(), repairs = null, palace = null, starport = null }: OrderBookOptions) {
    this.starport = starport
    this.repairs = repairs
    this.palace = palace
    this.formation = formation
    this.upgrade = upgrade
    this.catalogue = catalogue
    this.mover = mover
    this.production = production
    this.repair = repair
  }

  /** A player's order, as it came from the page: checked, then done. */
  apply (battle: Battle, player: number, order: BattleOrder): void {
    const house = battle.houses.ofPlayer(player)
    if (!house || !order || typeof order.order !== 'string') return
    const mine = (ids: number[]): Unit[] => (Array.isArray(ids) ? ids : []).slice(0, 64).map((id) => battle.units.get(id)).filter((u): u is Unit => !!u && u.house === house.number)
    // Not every order has a tile or a structure: undefined where it has none
    const fields: { order: string, tile?: number, structure?: number } = order
    const at = fields.tile
    const tile = at !== undefined && Number.isInteger(at) && at >= 0 && at < 4096 ? at : -1
    const structure = fields.structure === undefined ? undefined : battle.structures.get(fields.structure)

    switch (order.order) {
      case 'go':
        if (tile >= 0) for (const u of mine(order.units)) this.go(battle, u, tile)
        break
      case 'action': {
        if (tile < 0) break
        const units = mine(order.units)
        const moving = order.action === UnitBrain.MOVE || order.action === UnitBrain.RETREAT
        const places = moving ? this.formation.tiles(units, tile, battle.view && battle.view.limits) : null
        for (const u of units) this.act(battle, u, order.action, places ? places.get(u)! : tile)

        break
      }
      case 'choose':
        if (structure && structure.house === house.number && Number.isInteger(order.item)) this.production.choose(battle, structure, order.item)
        break
      case 'special':
        // The palace's button: its weapon fired when it is ready
        if (structure && structure.house === house.number && this.palace) this.palace.fire(battle, structure)
        break
      case 'missile':
        // The Death Hand's target, picked while the palace waits for it
        if (structure && structure.house === house.number && structure.missileUntil && tile >= 0 && this.palace) this.palace.launch(battle, structure, tile)
        break
      case 'purchase':
        // The starport's order: the units bought from CHOAM, for a frigate to bring
        if (structure && structure.house === house.number && Array.isArray(order.items) && this.starport) {
          const items = order.items.filter((i) => i && Number.isInteger(i.item) && Number.isInteger(i.amount) && i.amount > 0).map((i) => ({ type: i.item, amount: Math.min(i.amount, 99) }))
          this.starport.purchase(battle, structure, items)
        }
        break
      case 'build':
        if (structure && structure.house === house.number) this.production.buildObject(battle, structure, structure.objectType)
        break
      case 'hold':
        if (structure && structure.house === house.number) this.production.hold(battle, structure)
        break
      case 'resume':
        if (structure && structure.house === house.number) this.production.resume(battle, structure)
        break
      case 'hinted':
        if (Number.isInteger(order.message) && order.message > 0 && order.message < 64 && !house.hintsShown.includes(order.message)) house.hintsShown.push(order.message)
        break
      case 'pause':
        battle.clock.pause(player, typeof order.why === 'string' ? order.why.slice(0, 16) : null)
        break
      case 'cancel':
        if (structure && structure.house === house.number) this.production.cancelBuild(battle, structure)
        break
      case 'repair':
        if (structure && structure.house === house.number && !structure.notOnMap && !structure.dying) this.repair.toggle(battle, structure, house)
        break
      case 'upgrade':
        if (structure && structure.house === house.number && !structure.notOnMap && !structure.dying) this.upgrade.toggle(battle, structure, house)
        break
      case 'place':
        if (structure && structure.house === house.number && tile >= 0) this.production.place(battle, structure, tile)
        break
      case 'deploy': {
        const u = mine([order.unit])[0]
        if (u && u.type === 17) this.deploy(battle, u)
        break
      }
      default:
    }
  }

  /**
   * The default order on a tile, as the original's: an enemy there is attacked, spice harvested, its own repair
   * facility gone into, else a move.
   */
  go (battle: Battle, unit: Unit, tile: number): void {
    const info = this.catalogue.unit(unit.type)
    const enemyUnit = battle.units.at(tile)
    const enemyStructure = battle.structures.at(tile)
    if (info.fireDistance && enemyUnit && enemyUnit.house !== unit.house) return this.attack(unit, { unit: enemyUnit.id })
    if (info.fireDistance && enemyStructure && enemyStructure.house !== unit.house) return this.attack(unit, { structure: enemyStructure.id })
    if (unit.type === 16) {
      const k = battle.landscape.kind(tile)
      if (enemyStructure && enemyStructure.house === unit.house && enemyStructure.type === 12) {
        unit.action = UnitBrain.RETURN
        UnitMover.stop(unit)
        return
      }
      if (k === 8 || k === 9) {
        unit.action = UnitBrain.HARVEST
        this.mover.go(battle, unit, tile)
        return
      }
    }
    unit.action = UnitBrain.MOVE
    unit.target = null
    unit.dock = 0
    // Onto its house's repair facility: in, to be repaired (as the Move order there)
    if (this.repairs && this.repairs.takes(enemyStructure, unit)) this.repairs.send(battle, unit, enemyStructure!)
    else this.mover.go(battle, unit, tile)
  }

  act (battle: Battle, unit: Unit, action: number, tile: number): void {
    switch (action) {
      case UnitBrain.ATTACK:
        this.attackAt(battle, unit, tile)
        break
      case UnitBrain.HARVEST:
        this.harvestAt(battle, unit, tile)
        break
      case UnitBrain.MOVE:
      case UnitBrain.RETREAT: {
        unit.action = action
        unit.target = null
        unit.dock = 0
        // Onto its house's repair facility: in, to be repaired
        const s = battle.structures.at(tile)
        if (action === UnitBrain.MOVE && this.repairs && this.repairs.takes(s, unit)) this.repairs.send(battle, unit, s!)
        else this.mover.go(battle, unit, tile)
        break
      }
      case UnitBrain.RETURN:
        // A harvester back to its refinery, as the default order on the refinery does
        if (unit.type !== UnitBrain.HARVESTER) break
        unit.action = action
        UnitMover.stop(unit)
        unit.target = null
        break
      case UnitBrain.DESTRUCT:
        // Only a unit that has the order (the Devastator) may destroy itself
        if (!this.catalogue.unit(unit.type).actionsPlayer.includes(UnitBrain.DESTRUCT)) break
        unit.action = action
        break
      case UnitBrain.GUARD:
      case UnitBrain.STOP:
        unit.action = action
        UnitMover.stop(unit)
        unit.target = null
        break
      default:
    }
  }

  /**
   * The Harvest order on a tile (a harvester's): back to its refinery when that is the house's refinery, else there
   * to harvest (the harvesting loop looks for spice from where it stops, as the original's).
   */
  harvestAt (battle: Battle, unit: Unit, tile: number): void {
    if (unit.type !== OrderBook.HARVESTER) return
    const structure = battle.structures.at(tile)
    if (structure && structure.house === unit.house && structure.type === OrderBook.REFINERY) {
      unit.action = UnitBrain.RETURN
      UnitMover.stop(unit)
      return
    }
    unit.action = UnitBrain.HARVEST
    unit.target = null
    this.mover.go(battle, unit, tile)
  }

  static get HARVESTER () { return 16 }
  static get REFINERY () { return 12 }

  /**
   * The Attack order on a tile: whatever unit or structure is there, the house's own as well (OpenDUNE's
   * Unit_FindTargetAround and Unit_SetTarget: friendly fire is allowed), else the ground itself (fired on until
   * another order); a unit without a gun moves there.
   */
  attackAt (battle: Battle, unit: Unit, tile: number): void {
    const info = this.catalogue.unit(unit.type)
    const other = battle.units.at(tile)
    const structure = battle.structures.at(tile)
    if (info.fireDistance && other && other !== unit && !other.inside) return this.attack(unit, { unit: other.id })
    if (info.fireDistance && structure) return this.attack(unit, { structure: structure.id })
    if (info.fireDistance) return this.attack(unit, { tile })
    return this.go(battle, unit, tile)
  }

  attack (unit: Unit, target: Target): void {
    unit.action = UnitBrain.ATTACK
    unit.target = target
    UnitMover.stop(unit)
  }

  deploy (battle: Battle, unit: Unit): void {

    if (!battle.location.canPlaceYard(battle, unit)) return
    const tile = unit.tile
    battle.units.remove(battle, unit)
    battle.structures.create(battle, { type: 8, house: unit.house, tile })
  }
}
